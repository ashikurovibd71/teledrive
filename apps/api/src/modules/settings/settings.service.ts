import { Injectable } from '@nestjs/common';
import type { BackupSetting } from '@prisma/client';
import type { BackupSettingsDto } from '@televault/shared';
import { ActivityService } from '../../common/activity/activity.module';
import { PrismaService } from '../../common/prisma/prisma.module';
import type { UpdateBackupSettingsDto } from './settings.dto';

@Injectable()
export class SettingsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly activityService: ActivityService,
  ) {}

  private toDto(setting: BackupSetting): BackupSettingsDto {
    return {
      autoBackupEnabled: setting.autoBackupEnabled,
      defaultUploadMode: setting.defaultUploadMode,
      maxFileSizeMb: setting.maxFileSizeMb,
      allowedMimeTypes: setting.allowedMimeTypes,
      wifiOnlyPreferred: setting.wifiOnlyPreferred,
      retryAttempts: setting.retryAttempts,
      retentionDaysTemp: setting.retentionDaysTemp,
      duplicatePolicy: setting.duplicatePolicy,
      autoDeleteTempFiles: setting.autoDeleteTempFiles,
    };
  }

  async getSettings(userId: string): Promise<BackupSettingsDto> {
    const setting = await this.prisma.backupSetting.upsert({
      where: { userId },
      create: { userId },
      update: {},
    });
    return this.toDto(setting);
  }

  async updateSettings(
    userId: string,
    dto: UpdateBackupSettingsDto,
  ): Promise<BackupSettingsDto> {
    const setting = await this.prisma.backupSetting.upsert({
      where: { userId },
      create: {
        userId,
        ...dto,
      },
      update: {
        ...dto,
      },
    });

    await this.activityService.log({
      userId,
      action: 'SETTINGS_UPDATED',
      message: 'Updated backup upload & policy preferences',
    });

    return this.toDto(setting);
  }
}
