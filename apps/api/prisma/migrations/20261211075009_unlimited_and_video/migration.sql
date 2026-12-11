-- AlterTable
ALTER TABLE "automation_devices" ALTER COLUMN "daily_upload_limit" SET DEFAULT 0,
ALTER COLUMN "max_file_size_mb" SET DEFAULT 0;

-- AlterTable
ALTER TABLE "backup_settings" ALTER COLUMN "max_file_size_mb" SET DEFAULT 0,
ALTER COLUMN "allowed_mime_types" SET DEFAULT ARRAY['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif', 'image/gif', 'image/avif', 'video/mp4', 'video/quicktime', 'video/webm', 'video/x-matroska', 'video/3gpp', 'video/mpeg', 'video/x-msvideo']::TEXT[];
