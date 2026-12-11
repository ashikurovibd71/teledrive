import { Module } from '@nestjs/common';
import { DevicesModule } from '../devices/devices.module';
import { SettingsModule } from '../settings/settings.module';
import { AutomationController } from './automation.controller';
import { AutomationService } from './automation.service';

@Module({
  imports: [SettingsModule, DevicesModule],
  controllers: [AutomationController],
  providers: [AutomationService],
})
export class AutomationModule {}
