import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { CryptoService } from '../crypto/crypto.service';
import type { AuthenticatedRequest } from '../auth/auth-types';

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

@Injectable()
export class CsrfGuard implements CanActivate {
  constructor(private readonly cryptoService: CryptoService) {}

  canActivate(context: ExecutionContext): boolean {
    const req = context.switchToHttp().getRequest<AuthenticatedRequest>();
    if (SAFE_METHODS.has(req.method.toUpperCase())) {
      return true;
    }

    // If request used Bearer auth rather than browser cookie, CSRF is not applicable
    const authHeader = req.headers.authorization;
    if (authHeader && authHeader.startsWith('Bearer ')) {
      return true;
    }

    const session = req.session;
    if (!session) {
      return false;
    }

    const headerToken = req.headers['x-csrf-token'];
    if (typeof headerToken !== 'string' || !headerToken) {
      throw new ForbiddenException('Missing CSRF token');
    }

    if (!this.cryptoService.timingSafeEqualStr(headerToken, session.csrfToken)) {
      throw new ForbiddenException('Invalid CSRF token');
    }

    return true;
  }
}
