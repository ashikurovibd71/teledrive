import * as path from 'node:path';

export interface AppConfig {
  nodeEnv: string;
  port: number;
  appUrl: string;
  apiUrl: string;
  sessionSecret: string;
  appEncryptionKey: string;
  deviceKeyPepper: string;
  allowRegistration: boolean;
  cookieSecure: boolean;
  redisHost: string;
  redisPort: number;
  redisPassword?: string;
  enableEmbeddedWorker: boolean;
  workerConcurrency: number;
  uploadTempDir: string;
  thumbnailDir: string;
  maxFileSizeMb: number;
  maxFilesPerBatch: number;
  tempFileRetentionHours: number;
  telegramApiBaseUrl: string;
  defaultTelegramBotToken?: string;
  defaultTelegramChannelId?: string;
}

export function loadConfig(): AppConfig {
  const nodeEnv = process.env.NODE_ENV || 'development';
  const sessionSecret =
    process.env.SESSION_SECRET ||
    (nodeEnv === 'production'
      ? (() => {
          throw new Error('SESSION_SECRET must be set in production');
        })()
      : 'televault_dev_session_secret_change_in_prod_32chars');

  const appEncryptionKey =
    process.env.APP_ENCRYPTION_KEY ||
    (nodeEnv === 'production'
      ? (() => {
          throw new Error('APP_ENCRYPTION_KEY must be set in production');
        })()
      : 'televault_dev_encryption_key_change_in_prod_32ch');

  const deviceKeyPepper =
    process.env.DEVICE_KEY_PEPPER ||
    (nodeEnv === 'production'
      ? (() => {
          throw new Error('DEVICE_KEY_PEPPER must be set in production');
        })()
      : 'televault_dev_device_pepper_change_in_prod_32ch');

  return {
    nodeEnv,
    port: parseInt(process.env.PORT || '4000', 10),
    appUrl: process.env.APP_URL || 'http://localhost:3000',
    apiUrl: process.env.API_URL || 'http://localhost:4000',
    sessionSecret,
    appEncryptionKey,
    deviceKeyPepper,
    allowRegistration: process.env.ALLOW_REGISTRATION !== 'false',
    cookieSecure: process.env.COOKIE_SECURE === 'true',
    redisHost: process.env.REDIS_HOST || 'localhost',
    redisPort: parseInt(process.env.REDIS_PORT || '6379', 10),
    redisPassword: process.env.REDIS_PASSWORD || undefined,
    enableEmbeddedWorker: process.env.ENABLE_EMBEDDED_WORKER !== 'false',
    workerConcurrency: parseInt(process.env.WORKER_CONCURRENCY || '3', 10),
    uploadTempDir: path.resolve(
      process.env.UPLOAD_TEMP_DIR || './storage/tmp',
    ),
    thumbnailDir: path.resolve(
      process.env.THUMBNAIL_DIR || './storage/thumbnails',
    ),
    maxFileSizeMb: parseInt(process.env.MAX_FILE_SIZE_MB || '0', 10),
    maxFilesPerBatch: parseInt(process.env.MAX_FILES_PER_BATCH || '0', 10),
    tempFileRetentionHours: parseInt(
      process.env.TEMP_FILE_RETENTION_HOURS || '24',
      10,
    ),
    telegramApiBaseUrl: (
      process.env.TELEGRAM_API_BASE_URL || 'https://api.telegram.org'
    ).replace(/\/+$/, ''),
    defaultTelegramBotToken: process.env.TELEGRAM_BOT_TOKEN || undefined,
    defaultTelegramChannelId: process.env.TELEGRAM_CHANNEL_ID || undefined,
  };
}
