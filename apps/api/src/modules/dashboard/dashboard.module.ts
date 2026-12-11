import { Module } from '@nestjs/common';
import { DevicesModule } from '../devices/devices.module';
import { SettingsModule } from '../settings/settings.module';
import { TelegramModule } from '../telegram/telegram.module';
import { UploadsModule } from '../uploads/uploads.module';
import { DashboardController } from './dashboard.controller';
import { DashboardService } from './dashboard.service';

@Module({
  imports: [TelegramModule, DevicesModule, SettingsModule, UploadsModule],
  controllers: [DashboardController],
  providers: [DashboardService],
})
export class DashboardModule {}
