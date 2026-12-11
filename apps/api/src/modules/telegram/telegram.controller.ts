import { Body, Controller, Get, Post, Put, UseGuards } from '@nestjs/common';
import type { User } from '@prisma/client';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { CsrfGuard } from '../../common/guards/csrf.guard';
import { SessionGuard } from '../../common/guards/session.guard';
import { UpsertTelegramConfigDto } from './telegram.dto';
import { TelegramService } from './telegram.service';

@Controller('telegram')
@UseGuards(SessionGuard, CsrfGuard)
export class TelegramController {
  constructor(private readonly telegramService: TelegramService) {}

  @Get('config')
  getConfig(@CurrentUser() user: User) {
    return this.telegramService.getConfig(user.id);
  }

  @Put('config')
  upsertConfig(
    @CurrentUser() user: User,
    @Body() dto: UpsertTelegramConfigDto,
  ) {
    return this.telegramService.upsertConfig(user.id, dto);
  }

  @Post('test')
  testConnection(@CurrentUser() user: User) {
    return this.telegramService.testConnection(user.id);
  }
}
