import {
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import type { User } from '@prisma/client';
import type { BackupJobStatus, UploadSource } from '@televault/shared';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { CsrfGuard } from '../../common/guards/csrf.guard';
import { SessionGuard } from '../../common/guards/session.guard';
import { BackupJobsService } from './backup-jobs.service';

@Controller('jobs')
@UseGuards(SessionGuard, CsrfGuard)
export class BackupJobsController {
  constructor(private readonly backupJobsService: BackupJobsService) {}

  @Get()
  listJobs(
    @CurrentUser() user: User,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
    @Query('status') status?: BackupJobStatus,
    @Query('source') source?: UploadSource,
    @Query('search') search?: string,
  ) {
    return this.backupJobsService.listJobs(user.id, {
      page: page ? Number(page) : undefined,
      limit: limit ? Number(limit) : undefined,
      status,
      source,
      search,
    });
  }

  @Post(':id/retry')
  retryJob(
    @CurrentUser() user: User,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.backupJobsService.retryJob(user.id, id);
  }

  @Post(':id/cancel')
  cancelJob(
    @CurrentUser() user: User,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.backupJobsService.cancelJob(user.id, id);
  }
}
