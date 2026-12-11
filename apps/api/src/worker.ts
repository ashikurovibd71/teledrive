import 'dotenv/config';
import { Logger, Module } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { ActivityModule } from './common/activity/activity.module';
import { CryptoModule } from './common/crypto/crypto.module';
import { PrismaModule } from './common/prisma/prisma.module';
import { RedisModule } from './common/redis/redis.module';
import { BackupJobsModule } from './modules/backup-jobs/backup-jobs.module';
import { UploadQueueProcessor } from './modules/backup-jobs/upload-queue.processor';
import { TelegramModule } from './modules/telegram/telegram.module';

@Module({
  imports: [
    PrismaModule,
    RedisModule,
    CryptoModule,
    ActivityModule,
    TelegramModule,
    BackupJobsModule,
  ],
})
class WorkerModule {}

async function bootstrapWorker() {
  const logger = new Logger('TeleVaultWorker');
  const app = await NestFactory.createApplicationContext(WorkerModule);
  app.enableShutdownHooks();

  const processor = app.get(UploadQueueProcessor);
  processor.startWorker();

  logger.log('TeleVault standalone BullMQ worker started');
}

void bootstrapWorker();
