import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { CryptoService } from '../crypto/crypto.service';
import { PrismaService } from '../prisma/prisma.module';
import type { AuthenticatedRequest } from '../auth/auth-types';

@Injectable()
export class DeviceAuthGuard implements CanActivate {
  constructor(
    private readonly prisma: PrismaService,
    private readonly cryptoService: CryptoService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const req = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const rawKey = req.headers['x-device-key'];

    if (typeof rawKey !== 'string' || !rawKey.trim()) {
      throw new UnauthorizedException('Missing X-Device-Key header');
    }

    const apiKeyHash = this.cryptoService.hashDeviceApiKey(rawKey.trim());
    const device = await this.prisma.automationDevice.findUnique({
      where: { apiKeyHash },
      include: { user: true },
    });

    if (!device || device.revokedAt !== null || !device.isActive) {
      throw new UnauthorizedException('Invalid or revoked device API key');
    }

    req.device = device;
    req.user = device.user;

    await this.prisma.automationDevice.update({
      where: { id: device.id },
      data: { lastSeenAt: new Date() },
    });

    return true;
  }
}
