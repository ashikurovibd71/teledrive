import { Body, Controller, Get, Put, UseGuards } from '@nestjs/common';
import type { User } from '@prisma/client';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { CsrfGuard } from '../../common/guards/csrf.guard';
import { SessionGuard } from '../../common/guards/session.guard';
import { UpdateBackupSettingsDto } from './settings.dto';
import { SettingsService } from './settings.service';

@Controller('settings')
@UseGuards(SessionGuard, CsrfGuard)
export class SettingsController {
  constructor(private readonly settingsService: SettingsService) {}

  @Get()
  getSettings(@CurrentUser() user: User) {
    return this.settingsService.getSettings(user.id);
  }

  @Put()
  updateSettings(
    @CurrentUser() user: User,
    @Body() dto: UpdateBackupSettingsDto,
  ) {
    return this.settingsService.updateSettings(user.id, dto);
  }
}
