import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Post,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import type { Session, User } from '@prisma/client';
import type { Request, Response } from 'express';
import { SESSION_COOKIE_NAME } from '../../common/auth/auth-types';
import { loadConfig } from '../../common/config/env.config';
import {
  CurrentSession,
  CurrentUser,
} from '../../common/decorators/current-user.decorator';
import { CsrfGuard } from '../../common/guards/csrf.guard';
import { SessionGuard } from '../../common/guards/session.guard';
import { LoginDto, RegisterDto } from './auth.dto';
import { AuthService } from './auth.service';

@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Get('registration-status')
  async registrationStatus() {
    return this.authService.getRegistrationStatus();
  }

  @Post('register')
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  async register(
    @Body() dto: RegisterDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    const { response, rawSessionToken } = await this.authService.register(dto, {
      userAgent: req.headers['user-agent'],
      ipAddress: req.ip,
    });
    this.setSessionCookie(res, rawSessionToken);
    return response;
  }

  @Post('login')
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { limit: 15, ttl: 60000 } })
  async login(
    @Body() dto: LoginDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    const { response, rawSessionToken } = await this.authService.login(dto, {
      userAgent: req.headers['user-agent'],
      ipAddress: req.ip,
    });
    this.setSessionCookie(res, rawSessionToken);
    return response;
  }

  @Post('logout')
  @HttpCode(HttpStatus.OK)
  @UseGuards(SessionGuard, CsrfGuard)
  async logout(
    @CurrentSession() session: Session,
    @CurrentUser() user: User,
    @Res({ passthrough: true }) res: Response,
  ) {
    await this.authService.logout(session.id, user.id);
    this.clearSessionCookie(res);
    return { success: true };
  }

  @Get('me')
  @UseGuards(SessionGuard)
  me(@CurrentUser() user: User, @CurrentSession() session: Session) {
    return {
      user: this.authService.toUserDto(user),
      csrfToken: session.csrfToken,
    };
  }

  private setSessionCookie(res: Response, token: string): void {
    const cfg = loadConfig();
    res.cookie(SESSION_COOKIE_NAME, token, {
      httpOnly: true,
      sameSite: 'lax',
      secure: cfg.cookieSecure,
      path: '/',
      maxAge: 1000 * 60 * 60 * 24 * 14,
    });
  }

  private clearSessionCookie(res: Response): void {
    const cfg = loadConfig();
    res.clearCookie(SESSION_COOKIE_NAME, {
      httpOnly: true,
      sameSite: 'lax',
      secure: cfg.cookieSecure,
      path: '/',
    });
  }
}
