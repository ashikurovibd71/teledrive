import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common';
import type { Session, User } from '@prisma/client';
import {
  CurrentSession,
  CurrentUser,
} from '../../common/decorators/current-user.decorator';
import { CsrfGuard } from '../../common/guards/csrf.guard';
import { SessionGuard } from '../../common/guards/session.guard';
import { ChangePasswordDto, UpdateProfileDto } from './users.dto';
import { UsersService } from './users.service';

@Controller('users')
@UseGuards(SessionGuard, CsrfGuard)
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  @Patch('profile')
  updateProfile(@CurrentUser() user: User, @Body() dto: UpdateProfileDto) {
    return this.usersService.updateProfile(user.id, dto);
  }

  @Post('change-password')
  changePassword(
    @CurrentUser() user: User,
    @CurrentSession() session: Session,
    @Body() dto: ChangePasswordDto,
  ) {
    return this.usersService.changePassword(user.id, session.id, dto);
  }

  @Get('sessions')
  listSessions(
    @CurrentUser() user: User,
    @CurrentSession() session: Session,
  ) {
    return this.usersService.listSessions(user.id, session.id);
  }

  @Delete('sessions/:id')
  async revokeSession(
    @CurrentUser() user: User,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    await this.usersService.revokeSession(user.id, id);
    return { success: true };
  }
}
