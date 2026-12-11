export function getUploadQueueName(): string {
  return process.env.BULLMQ_QUEUE_NAME || 'televault-photo-uploads';
}

export const UPLOAD_QUEUE_NAME = 'televault-photo-uploads';
export const CLEANUP_JOB_NAME = 'cleanup-stale-temp-files';

export interface UploadJobPayload {
  backupJobId: string;
  backupFileId: string;
  userId: string;
}
