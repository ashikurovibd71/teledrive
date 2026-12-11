export const ALLOWED_IMAGE_MIME_TYPES = [
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
  'image/heic',
  'image/heif',
  'image/avif',
  'image/bmp',
  'image/tiff',
] as const;

export const ALLOWED_VIDEO_MIME_TYPES = [
  'video/mp4',
  'video/quicktime',
  'video/webm',
  'video/x-matroska',
  'video/3gpp',
  'video/mpeg',
  'video/x-msvideo',
] as const;

export const ALLOWED_MEDIA_MIME_TYPES = [
  ...ALLOWED_IMAGE_MIME_TYPES,
  ...ALLOWED_VIDEO_MIME_TYPES,
] as const;

export type AllowedImageMimeType = (typeof ALLOWED_IMAGE_MIME_TYPES)[number];
export type AllowedVideoMimeType = (typeof ALLOWED_VIDEO_MIME_TYPES)[number];
export type AllowedMediaMimeType = (typeof ALLOWED_MEDIA_MIME_TYPES)[number];

export const ALLOWED_IMAGE_EXTENSIONS = [
  '.jpg',
  '.jpeg',
  '.png',
  '.webp',
  '.gif',
  '.heic',
  '.heif',
  '.avif',
  '.bmp',
  '.tiff',
  '.tif',
] as const;

export const ALLOWED_VIDEO_EXTENSIONS = [
  '.mp4',
  '.mov',
  '.m4v',
  '.webm',
  '.mkv',
  '.3gp',
  '.avi',
  '.mpeg',
  '.mpg',
] as const;

export const UPLOAD_SOURCES = [
  'MANUAL_WEB',
  'ANDROID_MACRODROID',
  'ANDROID_TASKER',
  'API',
] as const;

export type UploadSource = (typeof UPLOAD_SOURCES)[number];

export const BACKUP_FILE_STATUSES = [
  'PENDING',
  'UPLOADING',
  'COMPLETED',
  'FAILED',
  'CANCELLED',
  'DUPLICATE',
] as const;

export type BackupFileStatus = (typeof BACKUP_FILE_STATUSES)[number];

export const BACKUP_JOB_STATUSES = [
  'QUEUED',
  'PROCESSING',
  'COMPLETED',
  'FAILED',
  'CANCELLED',
] as const;

export type BackupJobStatus = (typeof BACKUP_JOB_STATUSES)[number];

export const TELEGRAM_UPLOAD_MODES = ['PHOTO', 'DOCUMENT'] as const;
export type TelegramUploadMode = (typeof TELEGRAM_UPLOAD_MODES)[number];

export const AUTOMATION_TOOLS = ['MACRODROID', 'TASKER', 'CUSTOM'] as const;
export type AutomationTool = (typeof AUTOMATION_TOOLS)[number];

export const DUPLICATE_POLICIES = ['SKIP', 'ALLOW'] as const;
export type DuplicatePolicy = (typeof DUPLICATE_POLICIES)[number];

// 0 means unlimited inside TeleVault (Telegram standard Bot API supports 50 MB; local Bot API server supports 2000 MB)
export const DEFAULT_MAX_FILE_SIZE_MB = 0;
export const TELEGRAM_PHOTO_MAX_MB = 10;
export const TELEGRAM_DOCUMENT_MAX_MB = 50;
