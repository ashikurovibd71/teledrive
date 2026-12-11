import { Injectable } from '@nestjs/common';
import type { DashboardActivityPoint, DashboardStatsDto } from '@televault/shared';
import { PrismaService } from '../../common/prisma/prisma.module';
import { DevicesService } from '../devices/devices.service';
import { SettingsService } from '../settings/settings.service';
import { TelegramService } from '../telegram/telegram.service';
import { UploadsService } from '../uploads/uploads.service';

@Injectable()
export class DashboardService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly telegramService: TelegramService,
    private readonly devicesService: DevicesService,
    private readonly settingsService: SettingsService,
    private readonly uploadsService: UploadsService,
  ) {}

  async getDashboard(userId: string): Promise<DashboardStatsDto> {
    const fourteenDaysAgo = new Date();
    fourteenDaysAgo.setUTCDate(fourteenDaysAgo.getUTCDate() - 13);
    fourteenDaysAgo.setUTCHours(0, 0, 0, 0);

    const [
      completedAgg,
      pendingCount,
      failedCount,
      duplicatesCount,
      telegramCfg,
      devices,
      settings,
      recentLogs,
      recentFiles,
      chartFiles,
    ] = await Promise.all([
      this.prisma.backupFile.aggregate({
        where: { userId, status: 'COMPLETED' },
        _count: { id: true },
        _sum: { sizeBytes: true },
      }),
      this.prisma.backupFile.count({
        where: { userId, status: { in: ['PENDING', 'UPLOADING'] } },
      }),
      this.prisma.backupFile.count({
        where: { userId, status: 'FAILED' },
      }),
      this.prisma.activityLog.count({
        where: { userId, action: 'DUPLICATE_SKIPPED' },
      }),
      this.telegramService.getConfig(userId),
      this.devicesService.listDevices(userId),
      this.settingsService.getSettings(userId),
      this.prisma.activityLog.findMany({
        where: { userId },
        orderBy: { createdAt: 'desc' },
        take: 12,
      }),
      this.prisma.backupFile.findMany({
        where: { userId, status: { not: 'DUPLICATE' } },
        orderBy: { createdAt: 'desc' },
        take: 6,
        include: {
          device: { select: { name: true } },
          backupJobs: {
            select: { tempFilePath: true },
            orderBy: { createdAt: 'desc' },
            take: 1,
          },
        },
      }),
      this.prisma.backupFile.findMany({
        where: {
          userId,
          createdAt: { gte: fourteenDaysAgo },
          status: { in: ['COMPLETED', 'FAILED'] },
        },
        select: {
          createdAt: true,
          status: true,
          sizeBytes: true,
        },
      }),
    ]);

    // Build 14-day activity time series
    const buckets = new Map<string, DashboardActivityPoint>();
    for (let i = 0; i < 14; i++) {
      const d = new Date(fourteenDaysAgo);
      d.setUTCDate(fourteenDaysAgo.getUTCDate() + i);
      const key = d.toISOString().slice(0, 10);
      buckets.set(key, { date: key, completed: 0, failed: 0, bytes: 0 });
    }

    for (const f of chartFiles) {
      const key = f.createdAt.toISOString().slice(0, 10);
      const point = buckets.get(key);
      if (!point) continue;
      if (f.status === 'COMPLETED') {
        point.completed += 1;
        point.bytes += Number(f.sizeBytes);
      } else if (f.status === 'FAILED') {
        point.failed += 1;
      }
    }

    const recentThreshold = Date.now() - 24 * 60 * 60 * 1000;
    const activeDevices = devices.filter((d) => d.isActive && !d.revokedAt);
    const onlineRecently = activeDevices.filter(
      (d) => d.lastSeenAt && new Date(d.lastSeenAt).getTime() >= recentThreshold,
    ).length;

    return {
      summary: {
        totalFiles: completedAgg._count.id + pendingCount + failedCount,
        totalSizeBytes: Number(completedAgg._sum.sizeBytes ?? BigInt(0)),
        successfulUploads: completedAgg._count.id,
        pendingUploads: pendingCount,
        failedUploads: failedCount,
        duplicatesSkipped: duplicatesCount,
      },
      telegramStatus: {
        configured: telegramCfg.configured,
        isConnected: telegramCfg.isConnected,
        channelTitle: telegramCfg.channelTitle,
        channelId: telegramCfg.channelId || null,
        botUsername: telegramCfg.botUsername,
        uploadMode: telegramCfg.uploadMode,
        lastVerifiedAt: telegramCfg.lastVerifiedAt,
        lastError: telegramCfg.lastError,
      },
      devicesSummary: {
        totalDevices: devices.length,
        activeDevices: activeDevices.length,
        onlineRecently,
        autoBackupEnabled: settings.autoBackupEnabled,
        devices,
      },
      activityChart: Array.from(buckets.values()),
      recentActivity: recentLogs.map((a) => ({
        id: a.id,
        action: a.action,
        level: a.level,
        message: a.message,
        deviceId: a.deviceId,
        backupFileId: a.backupFileId,
        createdAt: a.createdAt.toISOString(),
      })),
      recentFiles: recentFiles.map((f) =>
        this.uploadsService.toFileDto(
          f,
          Boolean(f.backupJobs[0]?.tempFilePath),
        ),
      ),
    };
  }
}
