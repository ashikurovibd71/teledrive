import { Body, Controller, Get, Patch, UseGuards } from '@nestjs/common';
import type { User } from '@prisma/client';
import { IsBoolean } from 'class-validator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { CsrfGuard } from '../../common/guards/csrf.guard';
import { SessionGuard } from '../../common/guards/session.guard';
import { AutomationService } from './automation.service';

class ToggleAutomationDto {
  @IsBoolean()
  enabled!: boolean;
}

@Controller('automation')
@UseGuards(SessionGuard, CsrfGuard)
export class AutomationController {
  constructor(private readonly automationService: AutomationService) {}

  @Get('overview')
  getOverview(@CurrentUser() user: User) {
    return this.automationService.getOverview(user.id);
  }

  @Patch('toggle')
  toggle(@CurrentUser() user: User, @Body() dto: ToggleAutomationDto) {
    return this.automationService.toggleAutoBackup(user.id, dto.enabled);
  }
}
