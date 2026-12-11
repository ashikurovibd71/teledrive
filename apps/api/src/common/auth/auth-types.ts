import type { AutomationDevice, Session, User } from '@prisma/client';
import type { Request } from 'express';

export const SESSION_COOKIE_NAME = 'televault_session';

export interface AuthenticatedRequest extends Request {
  user?: User;
  session?: Session;
  device?: AutomationDevice;
}
