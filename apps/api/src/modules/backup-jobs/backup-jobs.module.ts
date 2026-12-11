import { Module } from '@nestjs/common';
import { TelegramModule } from '../telegram/telegram.module';
import { BackupJobsController } from './backup-jobs.controller';
import { BackupJobsService } from './backup-jobs.service';
import { UploadQueueProcessor } from './upload-queue.processor';

@Module({
  imports: [TelegramModule],
  controllers: [BackupJobsController],
  providers: [BackupJobsService, UploadQueueProcessor],
  exports: [BackupJobsService, UploadQueueProcessor],
})
export class BackupJobsModule {}
