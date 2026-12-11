import {
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  Max,
  Min,
} from 'class-validator';
import {
  ALLOWED_MEDIA_MIME_TYPES,
  DUPLICATE_POLICIES,
  TELEGRAM_UPLOAD_MODES,
  type DuplicatePolicy,
  type TelegramUploadMode,
} from '@televault/shared';

export class UpdateBackupSettingsDto {
  @IsBoolean()
  autoBackupEnabled!: boolean;

  @IsIn(TELEGRAM_UPLOAD_MODES)
  defaultUploadMode!: TelegramUploadMode;

  @IsInt()
  @Min(0)
  @Max(2048)
  maxFileSizeMb!: number;

  @IsArray()
  @ArrayMinSize(1)
  @IsIn(ALLOWED_MEDIA_MIME_TYPES, { each: true })
  allowedMimeTypes!: string[];

  @IsBoolean()
  wifiOnlyPreferred!: boolean;

  @IsInt()
  @Min(1)
  @Max(10)
  retryAttempts!: number;

  @IsInt()
  @Min(1)
  @Max(30)
  retentionDaysTemp!: number;

  @IsIn(DUPLICATE_POLICIES)
  duplicatePolicy!: DuplicatePolicy;

  @IsBoolean()
  autoDeleteTempFiles!: boolean;
}
