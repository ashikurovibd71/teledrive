import { Global, Injectable, Module } from '@nestjs/common';
import { ActivityLevel, Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.module';

@Injectable()
export class ActivityService {
  constructor(private readonly prisma: PrismaService) {}

  async log(params: {
    userId: string;
    action: string;
    message: string;
    level?: ActivityLevel;
    deviceId?: string;
    backupFileId?: string;
    metadata?: Prisma.InputJsonValue;
    ipAddress?: string;
  }): Promise<void> {
    try {
      await this.prisma.activityLog.create({
        data: {
          userId: params.userId,
          action: params.action,
          message: params.message,
          level: params.level ?? 'INFO',
          deviceId: params.deviceId,
          backupFileId: params.backupFileId,
          metadata: params.metadata,
          ipAddress: params.ipAddress,
        },
      });
    } catch {
      // Never fail primary request due to non-critical activity logging error
    }
  }
}

@Global()
@Module({
  providers: [ActivityService],
  exports: [ActivityService],
})
export class ActivityModule {}
