import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import type {
  BackupJobDto,
  BackupJobStatus,
  PaginatedResponse,
  UploadSource,
} from '@televault/shared';
import { Queue } from 'bullmq';
import * as fs from 'node:fs/promises';
import { ActivityService } from '../../common/activity/activity.module';
import { PrismaService } from '../../common/prisma/prisma.module';
import { RedisService } from '../../common/redis/redis.module';
import {
  CLEANUP_JOB_NAME,
  getUploadQueueName,
  type UploadJobPayload,
} from './backup-jobs.constants';

@Injectable()
export class BackupJobsService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(BackupJobsService.name);
  private readonly queue: Queue<UploadJobPayload>;
  private lastQueueErrorAt = 0;

  constructor(
    private readonly prisma: PrismaService,
    private readonly redisService: RedisService,
    private readonly activityService: ActivityService,
  ) {
    this.queue = new Queue<UploadJobPayload>(getUploadQueueName(), {
      connection: this.redisService.getBullConnectionOptions(),
      defaultJobOptions: {
        backoff: {
          type: 'exponential',
          delay: 5000,
        },
        removeOnComplete: { count: 500 },
        removeOnFail: { count: 500 },
      },
    });

    this.queue.on('error', (err) => {
      const now = Date.now();
      if (now - this.lastQueueErrorAt > 10_000) {
        this.lastQueueErrorAt = now;
        this.logger.warn(`BullMQ queue connection error: ${err.message || 'Redis unavailable'}`);
      }
    });
  }

  onModuleInit(): void {
    // Register repeatable cleanup job without blocking API HTTP port binding if Redis is starting up
    void this.registerCleanupJob();
  }

  private async registerCleanupJob(): Promise<void> {
    try {
      await Promise.race([
        this.queue.add(
          CLEANUP_JOB_NAME,
          {
            backupJobId: 'system-cleanup',
            backupFileId: 'system-cleanup',
            userId: 'system',
          },
          {
            jobId: CLEANUP_JOB_NAME,
            repeat: { every: 60 * 60 * 1000 }, // Hourly temp file cleanup
          },
        ),
        new Promise((_, reject) =>
          setTimeout(() => reject(new Error('Redis init timeout')), 3000),
        ),
      ]);
    } catch {
      this.logger.warn(
        'Skipped immediate cleanup job registration (Redis not ready yet)',
      );
    }
  }

  async onModuleDestroy(): Promise<void> {
    await this.queue.close();
  }

  async enqueueUploadJob(params: {
    backupJobId: string;
    backupFileId: string;
    userId: string;
    maxAttempts: number;
  }): Promise<string> {
    const bullJob = await this.queue.add(
      'upload-photo',
      {
        backupJobId: params.backupJobId,
        backupFileId: params.backupFileId,
        userId: params.userId,
      },
      {
        attempts: params.maxAttempts,
        jobId: `upload_${params.backupJobId}_${Date.now()}`,
      },
    );

    const bullJobId = String(bullJob.id);
    await this.prisma.backupJob.update({
      where: { id: params.backupJobId },
      data: { bullJobId },
    });

    return bullJobId;
  }

  async listJobs(
    userId: string,
    query: {
      page?: number;
      limit?: number;
      status?: BackupJobStatus;
      source?: UploadSource;
      search?: string;
    },
  ): Promise<PaginatedResponse<BackupJobDto>> {
    const page = Math.max(1, Number(query.page) || 1);
    const limit = Math.min(100, Math.max(1, Number(query.limit) || 20));
    const skip = (page - 1) * limit;

    const where: Prisma.BackupJobWhereInput = {
      userId,
      ...(query.status ? { status: query.status } : {}),
      ...(query.source || query.search
        ? {
            backupFile: {
              ...(query.source ? { source: query.source } : {}),
              ...(query.search
                ? {
                    originalFilename: {
                      contains: query.search,
                      mode: 'insensitive',
                    },
                  }
                : {}),
            },
          }
        : {}),
    };

    const [total, items] = await Promise.all([
      this.prisma.backupJob.count({ where }),
      this.prisma.backupJob.findMany({
        where,
        skip,
        take: limit,
        orderBy: { createdAt: 'desc' },
        include: {
          backupFile: {
            include: { device: { select: { name: true } } },
          },
        },
      }),
    ]);

    return {
      items: items.map((j) => ({
        id: j.id,
        backupFileId: j.backupFileId,
        bullJobId: j.bullJobId,
        idempotencyKey: j.idempotencyKey,
        status: j.status,
        attempts: j.attempts,
        maxAttempts: j.maxAttempts,
        lastError: j.lastError,
        startedAt: j.startedAt?.toISOString() ?? null,
        completedAt: j.completedAt?.toISOString() ?? null,
        createdAt: j.createdAt.toISOString(),
        updatedAt: j.updatedAt.toISOString(),
        backupFile: {
          id: j.backupFile.id,
          originalFilename: j.backupFile.originalFilename,
          mimeType: j.backupFile.mimeType,
          sizeBytes: Number(j.backupFile.sizeBytes),
          source: j.backupFile.source,
          uploadMode: j.backupFile.uploadMode,
          status: j.backupFile.status,
          telegramMessageId: j.backupFile.telegramMessageId,
          telegramChatId: j.backupFile.telegramChatId,
          deviceName: j.backupFile.device?.name ?? null,
        },
      })),
      total,
      page,
      limit,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    };
  }

  async retryJob(userId: string, jobId: string): Promise<{ queued: boolean }> {
    const job = await this.prisma.backupJob.findFirst({
      where: { id: jobId, userId },
      include: { backupFile: true },
    });

    if (!job) {
      throw new NotFoundException('Backup job not found');
    }

    if (job.status === 'COMPLETED') {
      throw new BadRequestException('Completed jobs cannot be retried');
    }

    if (!job.tempFilePath) {
      throw new BadRequestException(
        'Temporary upload file has already expired; please re-upload the photo',
      );
    }

    try {
      await fs.access(job.tempFilePath);
    } catch {
      throw new BadRequestException(
        'Temporary upload file is no longer on disk; please re-upload the photo',
      );
    }

    await this.prisma.$transaction([
      this.prisma.backupJob.update({
        where: { id: job.id },
        data: {
          status: 'QUEUED',
          lastError: null,
          attempts: 0,
        },
      }),
      this.prisma.backupFile.update({
        where: { id: job.backupFileId },
        data: {
          status: 'PENDING',
          errorMessage: null,
        },
      }),
    ]);

    await this.enqueueUploadJob({
      backupJobId: job.id,
      backupFileId: job.backupFileId,
      userId,
      maxAttempts: job.maxAttempts,
    });

    await this.activityService.log({
      userId,
      backupFileId: job.backupFileId,
      action: 'JOB_RETRIED',
      message: `Manually re-queued "${job.backupFile.originalFilename}" for Telegram upload`,
    });

    return { queued: true };
  }

  async cancelJob(
    userId: string,
    jobId: string,
  ): Promise<{ cancelled: boolean }> {
    const job = await this.prisma.backupJob.findFirst({
      where: { id: jobId, userId },
      include: { backupFile: true },
    });

    if (!job) {
      throw new NotFoundException('Backup job not found');
    }

    if (job.status === 'COMPLETED' || job.status === 'CANCELLED') {
      throw new BadRequestException(
        `Cannot cancel job with status ${job.status}`,
      );
    }

    if (job.bullJobId) {
      const bullJob = await this.queue.getJob(job.bullJobId).catch(() => null);
      if (bullJob) {
        await bullJob.remove().catch(() => null);
      }
    }

    if (job.tempFilePath) {
      await fs.unlink(job.tempFilePath).catch(() => null);
    }

    await this.prisma.$transaction([
      this.prisma.backupJob.update({
        where: { id: job.id },
        data: {
          status: 'CANCELLED',
          tempFilePath: null,
        },
      }),
      this.prisma.backupFile.update({
        where: { id: job.backupFileId },
        data: { status: 'CANCELLED' },
      }),
    ]);

    await this.activityService.log({
      userId,
      backupFileId: job.backupFileId,
      action: 'JOB_CANCELLED',
      message: `Cancelled queued upload "${job.backupFile.originalFilename}"`,
    });

    return { cancelled: true };
  }
}
