import { IsIn, IsOptional, IsString, Matches, MaxLength, MinLength } from 'class-validator';
import { TELEGRAM_UPLOAD_MODES, type TelegramUploadMode } from '@televault/shared';

export class UpsertTelegramConfigDto {
  @IsOptional()
  @IsString()
  @Matches(/^$|^\d{6,15}:[A-Za-z0-9_-]{20,}$/, {
    message: 'Invalid Telegram bot token format',
  })
  botToken?: string;

  @IsString()
  @MinLength(2)
  @MaxLength(128)
  @Matches(/^(-100\d{5,}|-\d{5,}|@[A-Za-z0-9_]{4,})$/, {
    message: 'Channel ID must be like -1001234567890 or @channelname',
  })
  channelId!: string;

  @IsIn(TELEGRAM_UPLOAD_MODES)
  uploadMode!: TelegramUploadMode;
}
