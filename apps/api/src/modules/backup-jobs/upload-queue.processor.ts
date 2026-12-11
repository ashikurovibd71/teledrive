import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { DelayedError, Job, UnrecoverableError, Worker } from 'bullmq';
import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import { ActivityService } from '../../common/activity/activity.module';
import { loadConfig } from '../../common/config/env.config';
import { PrismaService } from '../../common/prisma/prisma.module';
import { RedisService } from '../../common/redis/redis.module';
import { TelegramApiError, TelegramService } from '../telegram/telegram.service';
import {
  CLEANUP_JOB_NAME,
  getUploadQueueName,
  type UploadJobPayload,
} from './backup-jobs.constants';

@Injectable()
export class UploadQueueProcessor implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(UploadQueueProcessor.name);
  private worker: Worker<UploadJobPayload> | null = null;

  constructor(
    private readonly prisma: PrismaService,
    private readonly redisService: RedisService,
    private readonly telegramService: TelegramService,
    private readonly activityService: ActivityService,
  ) {}

  onModuleInit(): void {
    const cfg = loadConfig();
    if (!cfg.enableEmbeddedWorker) {
      this.logger.log(
        'Embedded BullMQ worker disabled (ENABLE_EMBEDDED_WORKER=false); expecting standalone worker process',
      );
      return;
    }
    this.startWorker();
  }

  startWorker(): void {
    if (this.worker) return;
    const cfg = loadConfig();
    const queueName = getUploadQueueName();

    this.worker = new Worker<UploadJobPayload>(
      queueName,
      async (job, token) => {
        if (job.name === CLEANUP_JOB_NAME) {
          await this.cleanupStaleTempFiles();
          return;
        }
        await this.processUploadJob(job, token);
      },
      {
        connection: this.redisService.getBullConnectionOptions(),
        concurrency: cfg.workerConcurrency,
        limiter: {
          max: 18,
          duration: 60_000,
        },
      },
    );

    this.worker.on('failed', (job, err) => {
      this.logger.warn(
        `Job ${job?.id ?? 'unknown'} failed (attempt ${job?.attemptsMade ?? 0}): ${err.message}`,
      );
    });

    let lastWorkerErrAt = 0;
    this.worker.on('error', (err) => {
      const now = Date.now();
      if (now - lastWorkerErrAt > 10_000) {
        lastWorkerErrAt = now;
        this.logger.error(
          `BullMQ worker error: ${err.message || 'Redis connection error'}`,
        );
      }
    });

    this.logger.log(
      `BullMQ upload worker listening on queue "${queueName}" (concurrency=${cfg.workerConcurrency})`,
    );
  }

  async onModuleDestroy(): Promise<void> {
    if (this.worker) {
      await this.worker.close();
      this.worker = null;
    }
  }

  async processUploadJob(
    job: Job<UploadJobPayload>,
    token?: string,
  ): Promise<void> {
    const { backupJobId, backupFileId, userId } = job.data;

    const backupJob = await this.prisma.backupJob.findUnique({
      where: { id: backupJobId },
      include: {
        backupFile: true,
        user: { include: { backupSetting: true } },
      },
    });

    if (!backupJob) {
      throw new UnrecoverableError(`BackupJob ${backupJobId} does not exist`);
    }

    if (backupJob.status === 'CANCELLED') {
      this.logger.log(`Skipping cancelled job ${backupJobId}`);
      return;
    }

    const tempPath = backupJob.tempFilePath;
    if (!tempPath) {
      await this.markFailed(
        backupJobId,
        backupFileId,
        userId,
        'Missing temporary file path on job record',
        job.attemptsMade + 1,
      );
      throw new UnrecoverableError('Missing temporary file path');
    }

    try {
      await fs.access(tempPath);
    } catch {
      await this.markFailed(
        backupJobId,
        backupFileId,
        userId,
        'Temporary upload file is missing on disk',
        job.attemptsMade + 1,
      );
      throw new UnrecoverableError('Temporary upload file missing on disk');
    }

    await this.prisma.$transaction([
      this.prisma.backupJob.update({
        where: { id: backupJobId },
        data: {
          status: 'PROCESSING',
          attempts: job.attemptsMade + 1,
          startedAt: backupJob.startedAt ?? new Date(),
          lastError: null,
        },
      }),
      this.prisma.backupFile.update({
        where: { id: backupFileId },
        data: { status: 'UPLOADING', errorMessage: null },
      }),
    ]);

    try {
      const creds = await this.telegramService.resolveCredentials(userId);
      const caption = `TeleVault • ${backupJob.backupFile.originalFilename}`;

      const tgResult = await this.telegramService.uploadFile({
        botToken: creds.botToken,
        channelId: creds.channelId,
        filePath: tempPath,
        filename: backupJob.backupFile.sanitizedFilename,
        mimeType: backupJob.backupFile.mimeType,
        uploadMode: backupJob.backupFile.uploadMode,
        caption,
      });

      // Mark successful ONLY after receiving Telegram confirmation
      await this.prisma.$transaction([
        this.prisma.backupFile.update({
          where: { id: backupFileId },
          data: {
            status: 'COMPLETED',
            telegramMessageId: tgResult.messageId,
            telegramChatId: tgResult.chatId,
            telegramFileId: tgResult.fileId,
            telegramFileUniqueId: tgResult.fileUniqueId,
            errorMessage: null,
          },
        }),
        this.prisma.backupJob.update({
          where: { id: backupJobId },
          data: {
            status: 'COMPLETED',
            completedAt: new Date(),
            lastError: null,
          },
        }),
      ]);

      if (backupJob.deviceId) {
        await this.prisma.automationDevice.update({
          where: { id: backupJob.deviceId },
          data: { lastSyncAt: new Date() },
        });
      }

      // Clean up temporary file after confirmed Telegram delivery
      const autoDelete =
        backupJob.user.backupSetting?.autoDeleteTempFiles ?? true;
      if (autoDelete) {
        await this.safeUnlink(tempPath);
        await this.prisma.backupJob.update({
          where: { id: backupJobId },
          data: { tempFilePath: null },
        });
      }

      await this.activityService.log({
        userId,
        deviceId: backupJob.deviceId ?? undefined,
        backupFileId,
        action: 'BACKUP_COMPLETED',
        message: `Backed up "${backupJob.backupFile.originalFilename}" to Telegram (message #${tgResult.messageId})`,
      });
    } catch (error) {
      const msg =
        error instanceof Error ? error.message : 'Telegram upload failed';
      const maxAttempts = backupJob.maxAttempts;
      const attemptNum = job.attemptsMade + 1;
      const isPermanent =
        error instanceof TelegramApiError && !error.retryable;

      const isRateLimit =
        error instanceof TelegramApiError && error.statusCode === 429;

      if (isRateLimit && token) {
        const waitSec = (error.retryAfterSeconds ?? 30) + 1;
        this.logger.warn(
          `Telegram 429 rate limit hit; delaying job ${backupJobId} for ${waitSec}s without consuming retry attempt`,
        );
        await this.prisma.backupJob.update({
          where: { id: backupJobId },
          data: {
            status: 'QUEUED',
            lastError: `Rate limited by Telegram; retrying automatically in ${waitSec}s`,
          },
        });
        await job.moveToDelayed(Date.now() + waitSec * 1000, token);
        throw new DelayedError();
      }

      if (isPermanent || attemptNum >= maxAttempts) {
        await this.markFailed(
          backupJobId,
          backupFileId,
          userId,
          msg,
          attemptNum,
          backupJob.deviceId ?? undefined,
        );
        if (isPermanent) {
          throw new UnrecoverableError(msg);
        }
        throw error;
      }

      await this.prisma.backupJob.update({
        where: { id: backupJobId },
        data: {
          status: 'QUEUED',
          attempts: attemptNum,
          lastError: msg,
        },
      });

      if (error instanceof TelegramApiError && error.retryAfterSeconds) {
        this.logger.warn(
          `Telegram rate limit hit; retrying job ${backupJobId} after ${error.retryAfterSeconds}s`,
        );
      }

      throw error;
    }
  }

  private async markFailed(
    backupJobId: string,
    backupFileId: string,
    userId: string,
    errorMsg: string,
    attempts: number,
    deviceId?: string,
  ): Promise<void> {
    await this.prisma.$transaction([
      this.prisma.backupJob.update({
        where: { id: backupJobId },
        data: {
          status: 'FAILED',
          attempts,
          lastError: errorMsg,
        },
      }),
      this.prisma.backupFile.update({
        where: { id: backupFileId },
        data: {
          status: 'FAILED',
          errorMessage: errorMsg,
        },
      }),
    ]);

    await this.activityService.log({
      userId,
      deviceId,
      backupFileId,
      action: 'BACKUP_FAILED',
      level: 'ERROR',
      message: `Upload failed after ${attempts} attempt(s): ${errorMsg}`,
    });
  }

  async cleanupStaleTempFiles(): Promise<number> {
    const cfg = loadConfig();
    const cutoff = new Date(
      Date.now() - cfg.tempFileRetentionHours * 60 * 60 * 1000,
    );

    const staleJobs = await this.prisma.backupJob.findMany({
      where: {
        tempFilePath: { not: null },
        updatedAt: { lt: cutoff },
        status: { in: ['COMPLETED', 'CANCELLED', 'FAILED'] },
      },
      take: 200,
    });

    let removed = 0;
    for (const job of staleJobs) {
      if (job.tempFilePath) {
        await this.safeUnlink(job.tempFilePath);
        await this.prisma.backupJob.update({
          where: { id: job.id },
          data: { tempFilePath: null },
        });
        removed++;
      }
    }

    // Also sweep orphaned files in uploadTempDir older than retention window
    try {
      const entries = await fs.readdir(cfg.uploadTempDir);
      const activePaths = new Set(
        (
          await this.prisma.backupJob.findMany({
            where: { tempFilePath: { not: null } },
            select: { tempFilePath: true },
          })
        )
          .map((j) => j.tempFilePath)
          .filter((p): p is string => Boolean(p)),
      );

      for (const entry of entries) {
        const fullPath = path.join(cfg.uploadTempDir, entry);
        if (activePaths.has(fullPath)) continue;
        const stat = await fs.stat(fullPath).catch(() => null);
        if (stat && stat.isFile() && stat.mtime < cutoff) {
          await this.safeUnlink(fullPath);
          removed++;
        }
      }
    } catch {
      // Temp directory may not exist yet
    }

    if (removed > 0) {
      this.logger.log(`Cleaned up ${removed} expired temporary upload file(s)`);
    }
    return removed;
  }

  private async safeUnlink(filePath: string): Promise<void> {
    try {
      await fs.unlink(filePath);
    } catch {
      // Ignore ENOENT
    }
  }
}
