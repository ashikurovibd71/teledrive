-- CreateEnum
CREATE TYPE "UserRole" AS ENUM ('ADMIN', 'USER');

-- CreateEnum
CREATE TYPE "UploadSource" AS ENUM ('MANUAL_WEB', 'ANDROID_MACRODROID', 'ANDROID_TASKER', 'API');

-- CreateEnum
CREATE TYPE "TelegramUploadMode" AS ENUM ('PHOTO', 'DOCUMENT');

-- CreateEnum
CREATE TYPE "BackupFileStatus" AS ENUM ('PENDING', 'UPLOADING', 'COMPLETED', 'FAILED', 'CANCELLED', 'DUPLICATE');

-- CreateEnum
CREATE TYPE "BackupJobStatus" AS ENUM ('QUEUED', 'PROCESSING', 'COMPLETED', 'FAILED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "AutomationTool" AS ENUM ('MACRODROID', 'TASKER', 'CUSTOM');

-- CreateEnum
CREATE TYPE "DuplicatePolicy" AS ENUM ('SKIP', 'ALLOW');

-- CreateEnum
CREATE TYPE "ActivityLevel" AS ENUM ('INFO', 'WARN', 'ERROR');

-- CreateTable
CREATE TABLE "users" (
    "id" UUID NOT NULL,
    "email" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "password_hash" TEXT NOT NULL,
    "role" "UserRole" NOT NULL DEFAULT 'ADMIN',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "users_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "sessions" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "token_hash" TEXT NOT NULL,
    "csrf_token" TEXT NOT NULL,
    "user_agent" TEXT,
    "ip_address" TEXT,
    "expires_at" TIMESTAMP(3) NOT NULL,
    "revoked_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "sessions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "backup_files" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "device_id" UUID,
    "original_filename" TEXT NOT NULL,
    "sanitized_filename" TEXT NOT NULL,
    "mime_type" TEXT NOT NULL,
    "size_bytes" BIGINT NOT NULL,
    "sha256_hash" TEXT NOT NULL,
    "source" "UploadSource" NOT NULL,
    "upload_mode" "TelegramUploadMode" NOT NULL,
    "status" "BackupFileStatus" NOT NULL DEFAULT 'PENDING',
    "telegram_message_id" INTEGER,
    "telegram_chat_id" TEXT,
    "telegram_file_id" TEXT,
    "telegram_file_unique_id" TEXT,
    "error_message" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "backup_files_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "backup_jobs" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "backup_file_id" UUID NOT NULL,
    "device_id" UUID,
    "bull_job_id" TEXT,
    "idempotency_key" TEXT,
    "status" "BackupJobStatus" NOT NULL DEFAULT 'QUEUED',
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "max_attempts" INTEGER NOT NULL DEFAULT 5,
    "last_error" TEXT,
    "temp_file_path" TEXT,
    "started_at" TIMESTAMP(3),
    "completed_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "backup_jobs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "automation_devices" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "device_identifier" TEXT,
    "platform" TEXT NOT NULL DEFAULT 'ANDROID',
    "automation_tool" "AutomationTool" NOT NULL DEFAULT 'MACRODROID',
    "api_key_hash" TEXT NOT NULL,
    "api_key_prefix" TEXT NOT NULL,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "daily_upload_limit" INTEGER NOT NULL DEFAULT 500,
    "max_file_size_mb" INTEGER NOT NULL DEFAULT 25,
    "watched_folders" TEXT[] DEFAULT ARRAY['/DCIM/Camera', '/Pictures/Screenshots']::TEXT[],
    "last_seen_at" TIMESTAMP(3),
    "last_sync_at" TIMESTAMP(3),
    "revoked_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "automation_devices_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "backup_settings" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "auto_backup_enabled" BOOLEAN NOT NULL DEFAULT true,
    "default_upload_mode" "TelegramUploadMode" NOT NULL DEFAULT 'DOCUMENT',
    "max_file_size_mb" INTEGER NOT NULL DEFAULT 50,
    "allowed_mime_types" TEXT[] DEFAULT ARRAY['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif', 'image/gif', 'image/avif']::TEXT[],
    "wifi_only_preferred" BOOLEAN NOT NULL DEFAULT true,
    "retry_attempts" INTEGER NOT NULL DEFAULT 5,
    "retention_days_temp" INTEGER NOT NULL DEFAULT 1,
    "duplicate_policy" "DuplicatePolicy" NOT NULL DEFAULT 'SKIP',
    "auto_delete_temp_files" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "backup_settings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "telegram_configs" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "encrypted_bot_token" TEXT NOT NULL,
    "bot_token_hint" TEXT NOT NULL,
    "bot_username" TEXT,
    "channel_id" TEXT NOT NULL,
    "channel_title" TEXT,
    "upload_mode" "TelegramUploadMode" NOT NULL DEFAULT 'DOCUMENT',
    "is_connected" BOOLEAN NOT NULL DEFAULT false,
    "last_verified_at" TIMESTAMP(3),
    "last_error" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "telegram_configs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "activity_logs" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "device_id" UUID,
    "backup_file_id" UUID,
    "action" TEXT NOT NULL,
    "level" "ActivityLevel" NOT NULL DEFAULT 'INFO',
    "message" TEXT NOT NULL,
    "metadata" JSONB,
    "ip_address" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "activity_logs_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "users_email_key" ON "users"("email");

-- CreateIndex
CREATE UNIQUE INDEX "sessions_token_hash_key" ON "sessions"("token_hash");

-- CreateIndex
CREATE INDEX "sessions_user_id_idx" ON "sessions"("user_id");

-- CreateIndex
CREATE INDEX "sessions_expires_at_idx" ON "sessions"("expires_at");

-- CreateIndex
CREATE INDEX "backup_files_user_id_created_at_idx" ON "backup_files"("user_id", "created_at" DESC);

-- CreateIndex
CREATE INDEX "backup_files_user_id_sha256_hash_idx" ON "backup_files"("user_id", "sha256_hash");

-- CreateIndex
CREATE INDEX "backup_files_user_id_status_idx" ON "backup_files"("user_id", "status");

-- CreateIndex
CREATE INDEX "backup_files_user_id_source_idx" ON "backup_files"("user_id", "source");

-- CreateIndex
CREATE INDEX "backup_files_device_id_idx" ON "backup_files"("device_id");

-- CreateIndex
CREATE UNIQUE INDEX "backup_jobs_bull_job_id_key" ON "backup_jobs"("bull_job_id");

-- CreateIndex
CREATE INDEX "backup_jobs_user_id_status_created_at_idx" ON "backup_jobs"("user_id", "status", "created_at" DESC);

-- CreateIndex
CREATE INDEX "backup_jobs_backup_file_id_idx" ON "backup_jobs"("backup_file_id");

-- CreateIndex
CREATE UNIQUE INDEX "backup_jobs_user_id_idempotency_key_key" ON "backup_jobs"("user_id", "idempotency_key");

-- CreateIndex
CREATE UNIQUE INDEX "automation_devices_api_key_hash_key" ON "automation_devices"("api_key_hash");

-- CreateIndex
CREATE INDEX "automation_devices_user_id_is_active_idx" ON "automation_devices"("user_id", "is_active");

-- CreateIndex
CREATE UNIQUE INDEX "backup_settings_user_id_key" ON "backup_settings"("user_id");

-- CreateIndex
CREATE UNIQUE INDEX "telegram_configs_user_id_key" ON "telegram_configs"("user_id");

-- CreateIndex
CREATE INDEX "activity_logs_user_id_created_at_idx" ON "activity_logs"("user_id", "created_at" DESC);

-- AddForeignKey
ALTER TABLE "sessions" ADD CONSTRAINT "sessions_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "backup_files" ADD CONSTRAINT "backup_files_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "backup_files" ADD CONSTRAINT "backup_files_device_id_fkey" FOREIGN KEY ("device_id") REFERENCES "automation_devices"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "backup_jobs" ADD CONSTRAINT "backup_jobs_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "backup_jobs" ADD CONSTRAINT "backup_jobs_backup_file_id_fkey" FOREIGN KEY ("backup_file_id") REFERENCES "backup_files"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "backup_jobs" ADD CONSTRAINT "backup_jobs_device_id_fkey" FOREIGN KEY ("device_id") REFERENCES "automation_devices"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "automation_devices" ADD CONSTRAINT "automation_devices_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "backup_settings" ADD CONSTRAINT "backup_settings_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "telegram_configs" ADD CONSTRAINT "telegram_configs_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "activity_logs" ADD CONSTRAINT "activity_logs_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "activity_logs" ADD CONSTRAINT "activity_logs_device_id_fkey" FOREIGN KEY ("device_id") REFERENCES "automation_devices"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "activity_logs" ADD CONSTRAINT "activity_logs_backup_file_id_fkey" FOREIGN KEY ("backup_file_id") REFERENCES "backup_files"("id") ON DELETE SET NULL ON UPDATE CASCADE;
