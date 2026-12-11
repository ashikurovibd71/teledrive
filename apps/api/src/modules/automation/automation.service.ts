import { Injectable } from '@nestjs/common';
import { ActivityService } from '../../common/activity/activity.module';
import { loadConfig } from '../../common/config/env.config';
import { PrismaService } from '../../common/prisma/prisma.module';
import { DevicesService } from '../devices/devices.service';
import { SettingsService } from '../settings/settings.service';

@Injectable()
export class AutomationService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly settingsService: SettingsService,
    private readonly devicesService: DevicesService,
    private readonly activityService: ActivityService,
  ) {}

  async getOverview(userId: string) {
    const [settings, devices] = await Promise.all([
      this.settingsService.getSettings(userId),
      this.devicesService.listDevices(userId),
    ]);
    const cfg = loadConfig();

    return {
      autoBackupEnabled: settings.autoBackupEnabled,
      wifiOnlyPreferred: settings.wifiOnlyPreferred,
      defaultUploadMode: settings.defaultUploadMode,
      maxFileSizeMb: settings.maxFileSizeMb,
      duplicatePolicy: settings.duplicatePolicy,
      endpointUrl: `${cfg.apiUrl}/api/v1/uploads/automatic`,
      devices,
    };
  }

  async toggleAutoBackup(userId: string, enabled: boolean) {
    await this.prisma.backupSetting.upsert({
      where: { userId },
      create: { userId, autoBackupEnabled: enabled },
      update: { autoBackupEnabled: enabled },
    });

    await this.activityService.log({
      userId,
      action: enabled ? 'AUTO_BACKUP_ENABLED' : 'AUTO_BACKUP_DISABLED',
      message: enabled
        ? 'Enabled automatic Android photo backups'
        : 'Paused automatic Android photo backups',
    });

    return { autoBackupEnabled: enabled };
  }
}
