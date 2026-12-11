import type {
  AutomationTool,
  BackupFileStatus,
  BackupJobStatus,
  DuplicatePolicy,
  TelegramUploadMode,
  UploadSource,
} from './constants.js';

export interface UserDto {
  id: string;
  email: string;
  name: string;
  role: 'ADMIN' | 'USER';
  createdAt: string;
  updatedAt: string;
}

export interface AuthSessionResponse {
  user: UserDto;
  csrfToken: string;
}

export interface SessionInfoDto {
  id: string;
  userAgent: string | null;
  ipAddress: string | null;
  expiresAt: string;
  createdAt: string;
  isCurrent: boolean;
}

export interface TelegramConfigDto {
  configured: boolean;
  botTokenHint: string | null;
  botUsername: string | null;
  channelId: string;
  channelTitle: string | null;
  uploadMode: TelegramUploadMode;
  isConnected: boolean;
  lastVerifiedAt: string | null;
  lastError: string | null;
}

export interface BackupSettingsDto {
  autoBackupEnabled: boolean;
  defaultUploadMode: TelegramUploadMode;
  maxFileSizeMb: number;
  allowedMimeTypes: string[];
  wifiOnlyPreferred: boolean;
  retryAttempts: number;
  retentionDaysTemp: number;
  duplicatePolicy: DuplicatePolicy;
  autoDeleteTempFiles: boolean;
}

export interface AutomationDeviceDto {
  id: string;
  name: string;
  deviceIdentifier: string | null;
  platform: 'ANDROID';
  automationTool: AutomationTool;
  apiKeyPrefix: string;
  isActive: boolean;
  dailyUploadLimit: number;
  maxFileSizeMb: number;
  watchedFolders: string[];
  uploadsToday: number;
  totalUploads: number;
  lastSeenAt: string | null;
  lastSyncAt: string | null;
  revokedAt: string | null;
  createdAt: string;
}

export interface CreatedDeviceResponse {
  device: AutomationDeviceDto;
  apiKey: string;
}

export interface BackupFileDto {
  id: string;
  originalFilename: string;
  sanitizedFilename: string;
  mimeType: string;
  sizeBytes: number;
  sha256Hash: string;
  source: UploadSource;
  uploadMode: TelegramUploadMode;
  status: BackupFileStatus;
  telegramMessageId: number | null;
  telegramChatId: string | null;
  telegramFileId: string | null;
  errorMessage: string | null;
  deviceId: string | null;
  deviceName: string | null;
  hasPreview: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface BackupJobDto {
  id: string;
  backupFileId: string;
  bullJobId: string | null;
  idempotencyKey: string | null;
  status: BackupJobStatus;
  attempts: number;
  maxAttempts: number;
  lastError: string | null;
  startedAt: string | null;
  completedAt: string | null;
  createdAt: string;
  updatedAt: string;
  backupFile: {
    id: string;
    originalFilename: string;
    mimeType: string;
    sizeBytes: number;
    source: UploadSource;
    uploadMode: TelegramUploadMode;
    status: BackupFileStatus;
    telegramMessageId: number | null;
    telegramChatId: string | null;
    deviceName: string | null;
  };
}

export interface ActivityLogDto {
  id: string;
  action: string;
  level: 'INFO' | 'WARN' | 'ERROR';
  message: string;
  deviceId: string | null;
  backupFileId: string | null;
  createdAt: string;
}

export interface DashboardActivityPoint {
  date: string;
  completed: number;
  failed: number;
  bytes: number;
}

export interface DashboardStatsDto {
  summary: {
    totalFiles: number;
    totalSizeBytes: number;
    successfulUploads: number;
    pendingUploads: number;
    failedUploads: number;
    duplicatesSkipped: number;
  };
  telegramStatus: {
    configured: boolean;
    isConnected: boolean;
    channelTitle: string | null;
    channelId: string | null;
    botUsername: string | null;
    uploadMode: TelegramUploadMode;
    lastVerifiedAt: string | null;
    lastError: string | null;
  };
  devicesSummary: {
    totalDevices: number;
    activeDevices: number;
    onlineRecently: number;
    autoBackupEnabled: boolean;
    devices: AutomationDeviceDto[];
  };
  activityChart: DashboardActivityPoint[];
  recentActivity: ActivityLogDto[];
  recentFiles: BackupFileDto[];
}

export interface PaginatedResponse<T> {
  items: T[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export interface AlbumDto {
  id: string;
  name: string;
  description: string | null;
  isAutoFace: boolean;
  coverFileId: string | null;
  fileCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface AlbumDetailDto extends AlbumDto {
  files: BackupFileDto[];
}

