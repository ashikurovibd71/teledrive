import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { CryptoService } from '../crypto/crypto.service';
import { PrismaService } from '../prisma/prisma.module';
import {
  type AuthenticatedRequest,
  SESSION_COOKIE_NAME,
} from '../auth/auth-types';

@Injectable()
export class SessionGuard implements CanActivate {
  constructor(
    private readonly prisma: PrismaService,
    private readonly cryptoService: CryptoService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const req = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const rawToken = this.extractToken(req);

    if (!rawToken) {
      throw new UnauthorizedException('Authentication required');
    }

    const tokenHash = this.cryptoService.hashSessionToken(rawToken);
    const session = await this.prisma.session.findUnique({
      where: { tokenHash },
      include: { user: true },
    });

    if (
      !session ||
      session.revokedAt !== null ||
      session.expiresAt.getTime() <= Date.now()
    ) {
      throw new UnauthorizedException('Session expired or invalid');
    }

    req.user = session.user;
    req.session = session;
    return true;
  }

  private extractToken(req: AuthenticatedRequest): string | null {
    const cookies = req.cookies as Record<string, string> | undefined;
    const cookieToken = cookies?.[SESSION_COOKIE_NAME];
    if (cookieToken && typeof cookieToken === 'string') {
      return cookieToken;
    }

    const authHeader = req.headers.authorization;
    if (authHeader && authHeader.startsWith('Bearer ')) {
      return authHeader.slice(7).trim();
    }

    return null;
  }
}
