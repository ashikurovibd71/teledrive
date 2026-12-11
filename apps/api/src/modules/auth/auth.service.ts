import {
  ConflictException,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import type { User } from '@prisma/client';
import type { AuthSessionResponse, UserDto } from '@televault/shared';
import { ActivityService } from '../../common/activity/activity.module';
import { loadConfig } from '../../common/config/env.config';
import { CryptoService } from '../../common/crypto/crypto.service';
import { PrismaService } from '../../common/prisma/prisma.module';
import type { LoginDto, RegisterDto } from './auth.dto';

const SESSION_TTL_MS = 1000 * 60 * 60 * 24 * 14; // 14 days

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly cryptoService: CryptoService,
    private readonly activityService: ActivityService,
  ) {}

  toUserDto(user: User): UserDto {
    return {
      id: user.id,
      email: user.email,
      name: user.name,
      role: user.role,
      createdAt: user.createdAt.toISOString(),
      updatedAt: user.updatedAt.toISOString(),
    };
  }

  async getRegistrationStatus(): Promise<{
    allowRegistration: boolean;
    hasUsers: boolean;
  }> {
    const cfg = loadConfig();
    const count = await this.prisma.user.count();
    return {
      allowRegistration: cfg.allowRegistration || count === 0,
      hasUsers: count > 0,
    };
  }

  async register(
    dto: RegisterDto,
    meta: { userAgent?: string; ipAddress?: string },
  ): Promise<{ response: AuthSessionResponse; rawSessionToken: string }> {
    const cfg = loadConfig();
    const userCount = await this.prisma.user.count();

    if (!cfg.allowRegistration && userCount > 0) {
      throw new ForbiddenException('Registration is currently disabled');
    }

    const email = dto.email.trim().toLowerCase();
    const existing = await this.prisma.user.findUnique({ where: { email } });
    if (existing) {
      throw new ConflictException('An account with this email already exists');
    }

    const passwordHash = await this.cryptoService.hashPassword(dto.password);

    const user = await this.prisma.user.create({
      data: {
        email,
        name: dto.name.trim(),
        passwordHash,
        role: userCount === 0 ? 'ADMIN' : 'USER',
        backupSetting: {
          create: {},
        },
      },
    });

    const { rawSessionToken, csrfToken } = await this.createSession(
      user.id,
      meta,
    );

    await this.activityService.log({
      userId: user.id,
      action: 'AUTH_REGISTER',
      message: 'Account registered and initial session created',
      ipAddress: meta.ipAddress,
    });

    return {
      response: {
        user: this.toUserDto(user),
        csrfToken,
      },
      rawSessionToken,
    };
  }

  async login(
    dto: LoginDto,
    meta: { userAgent?: string; ipAddress?: string },
  ): Promise<{ response: AuthSessionResponse; rawSessionToken: string }> {
    const email = dto.email.trim().toLowerCase();
    const user = await this.prisma.user.findUnique({ where: { email } });

    if (!user) {
      throw new UnauthorizedException('Invalid email or password');
    }

    const valid = await this.cryptoService.verifyPassword(
      dto.password,
      user.passwordHash,
    );
    if (!valid) {
      await this.activityService.log({
        userId: user.id,
        action: 'AUTH_LOGIN_FAILED',
        level: 'WARN',
        message: 'Failed login attempt with invalid password',
        ipAddress: meta.ipAddress,
      });
      throw new UnauthorizedException('Invalid email or password');
    }

    const { rawSessionToken, csrfToken } = await this.createSession(
      user.id,
      meta,
    );

    await this.activityService.log({
      userId: user.id,
      action: 'AUTH_LOGIN',
      message: 'Signed in to TeleVault dashboard',
      ipAddress: meta.ipAddress,
    });

    return {
      response: {
        user: this.toUserDto(user),
        csrfToken,
      },
      rawSessionToken,
    };
  }

  async logout(sessionId: string, userId: string): Promise<void> {
    await this.prisma.session.update({
      where: { id: sessionId },
      data: { revokedAt: new Date() },
    });

    await this.activityService.log({
      userId,
      action: 'AUTH_LOGOUT',
      message: 'Signed out of TeleVault session',
    });
  }

  private async createSession(
    userId: string,
    meta: { userAgent?: string; ipAddress?: string },
  ): Promise<{ rawSessionToken: string; csrfToken: string }> {
    const rawSessionToken = this.cryptoService.generateToken(32);
    const tokenHash = this.cryptoService.hashSessionToken(rawSessionToken);
    const csrfToken = this.cryptoService.generateToken(24);
    const expiresAt = new Date(Date.now() + SESSION_TTL_MS);

    await this.prisma.session.create({
      data: {
        userId,
        tokenHash,
        csrfToken,
        userAgent: meta.userAgent?.slice(0, 255),
        ipAddress: meta.ipAddress?.slice(0, 64),
        expiresAt,
      },
    });

    return { rawSessionToken, csrfToken };
  }
}
