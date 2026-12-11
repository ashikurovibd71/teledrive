import { z } from 'zod';
import {
  ALLOWED_MEDIA_MIME_TYPES,
  AUTOMATION_TOOLS,
  BACKUP_FILE_STATUSES,
  BACKUP_JOB_STATUSES,
  DUPLICATE_POLICIES,
  TELEGRAM_UPLOAD_MODES,
  UPLOAD_SOURCES,
} from './constants.js';

export const loginSchema = z.object({
  email: z.string().trim().email('Please enter a valid email address'),
  password: z.string().min(8, 'Password must be at least 8 characters'),
});

export const registerSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, 'Name must be at least 2 characters')
    .max(80, 'Name must be at most 80 characters'),
  email: z.string().trim().email('Please enter a valid email address'),
  password: z
    .string()
    .min(8, 'Password must be at least 8 characters')
    .max(128, 'Password must be at most 128 characters'),
});

export const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, 'Current password is required'),
  newPassword: z
    .string()
    .min(8, 'New password must be at least 8 characters')
    .max(128, 'New password must be at most 128 characters'),
});

export const updateProfileSchema = z.object({
  name: z.string().trim().min(2).max(80),
});

export const telegramConfigSchema = z.object({
  botToken: z
    .string()
    .trim()
    .regex(/^\d{6,15}:[A-Za-z0-9_-]{20,}$/, 'Invalid Telegram bot token format')
    .optional()
    .or(z.literal('')),
  channelId: z
    .string()
    .trim()
    .min(2, 'Channel ID or @username is required')
    .max(128)
    .refine(
      (val) => /^(-100\d{5,}|-\d{5,}|@[A-Za-z0-9_]{4,})$/.test(val),
      'Channel ID must look like -1001234567890 or @channelname',
    ),
  uploadMode: z.enum(TELEGRAM_UPLOAD_MODES),
});

export const backupSettingsSchema = z.object({
  autoBackupEnabled: z.boolean(),
  defaultUploadMode: z.enum(TELEGRAM_UPLOAD_MODES),
  // 0 = Unlimited inside TeleVault
  maxFileSizeMb: z.coerce.number().int().min(0).max(2048),
  allowedMimeTypes: z.array(z.enum(ALLOWED_MEDIA_MIME_TYPES)).min(1),
  wifiOnlyPreferred: z.boolean(),
  retryAttempts: z.coerce.number().int().min(1).max(10),
  retentionDaysTemp: z.coerce.number().int().min(1).max(30),
  duplicatePolicy: z.enum(DUPLICATE_POLICIES),
  autoDeleteTempFiles: z.boolean(),
});

export const createDeviceSchema = z.object({
  name: z.string().trim().min(2, 'Device name is required').max(80),
  deviceIdentifier: z.string().trim().min(2).max(120).optional(),
  automationTool: z.enum(AUTOMATION_TOOLS).default('MACRODROID'),
  // 0 = Unlimited
  dailyUploadLimit: z.coerce.number().int().min(0).max(1000000).default(0),
  maxFileSizeMb: z.coerce.number().int().min(0).max(2048).default(0),
  watchedFolders: z
    .array(z.string().trim().min(1).max(200))
    .min(1)
    .default(['/DCIM/Camera', '/Pictures/Screenshots']),
});

export const updateDeviceSchema = z.object({
  name: z.string().trim().min(2).max(80).optional(),
  automationTool: z.enum(AUTOMATION_TOOLS).optional(),
  isActive: z.boolean().optional(),
  dailyUploadLimit: z.coerce.number().int().min(0).max(1000000).optional(),
  maxFileSizeMb: z.coerce.number().int().min(0).max(2048).optional(),
  watchedFolders: z.array(z.string().trim().min(1).max(200)).min(1).optional(),
});

export const libraryQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(24),
  search: z.string().trim().max(120).optional(),
  source: z.enum(UPLOAD_SOURCES).optional(),
  status: z.enum(BACKUP_FILE_STATUSES).optional(),
  dateFrom: z.string().optional(),
  dateTo: z.string().optional(),
});

export const jobsQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  status: z.enum(BACKUP_JOB_STATUSES).optional(),
  source: z.enum(UPLOAD_SOURCES).optional(),
  search: z.string().trim().max(120).optional(),
});

export type LoginInput = z.infer<typeof loginSchema>;
export type RegisterInput = z.infer<typeof registerSchema>;
export type ChangePasswordInput = z.infer<typeof changePasswordSchema>;
export type UpdateProfileInput = z.infer<typeof updateProfileSchema>;
export type TelegramConfigInput = z.infer<typeof telegramConfigSchema>;
export type BackupSettingsInput = z.infer<typeof backupSettingsSchema>;
export type CreateDeviceInput = z.infer<typeof createDeviceSchema>;
export type UpdateDeviceInput = z.infer<typeof updateDeviceSchema>;

export const createAlbumSchema = z.object({
  name: z.string().trim().min(1, 'Album name is required').max(80),
  description: z.string().trim().max(300).optional(),
  fileIds: z.array(z.string().uuid()).optional(),
});

export const updateAlbumSchema = z.object({
  name: z.string().trim().min(1, 'Album name is required').max(80),
  description: z.string().trim().max(300).optional(),
});

export type CreateAlbumInput = z.infer<typeof createAlbumSchema>;
export type UpdateAlbumInput = z.infer<typeof updateAlbumSchema>;
