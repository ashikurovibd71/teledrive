import { createParamDecorator, ExecutionContext } from '@nestjs/common';
import type { AutomationDevice, Session, User } from '@prisma/client';
import type { AuthenticatedRequest } from '../auth/auth-types';

export const CurrentUser = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): User => {
    const req = ctx.switchToHttp().getRequest<AuthenticatedRequest>();
    if (!req.user) {
      throw new Error('CurrentUser decorator used without SessionGuard');
    }
    return req.user;
  },
);

export const CurrentSession = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): Session => {
    const req = ctx.switchToHttp().getRequest<AuthenticatedRequest>();
    if (!req.session) {
      throw new Error('CurrentSession decorator used without SessionGuard');
    }
    return req.session;
  },
);

export const CurrentDevice = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): AutomationDevice => {
    const req = ctx.switchToHttp().getRequest<AuthenticatedRequest>();
    if (!req.device) {
      throw new Error('CurrentDevice decorator used without DeviceAuthGuard');
    }
    return req.device;
  },
);
