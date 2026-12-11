import {
  BadRequestException,
  Injectable,
  Logger,
} from '@nestjs/common';
import type { TelegramUploadMode } from '@prisma/client';
import type { TelegramConfigDto } from '@televault/shared';
import { openAsBlob } from 'node:fs';
import { ActivityService } from '../../common/activity/activity.module';
import { loadConfig } from '../../common/config/env.config';
import { CryptoService } from '../../common/crypto/crypto.service';
import { PrismaService } from '../../common/prisma/prisma.module';
import type { UpsertTelegramConfigDto } from './telegram.dto';

export class TelegramApiError extends Error {
  constructor(
    message: string,
    public readonly statusCode: number,
    public readonly retryable: boolean,
    public readonly retryAfterSeconds?: number,
  ) {
    super(message);
    this.name = 'TelegramApiError';
  }
}

export interface TelegramUploadResult {
  messageId: number;
  chatId: string;
  fileId: string;
  fileUniqueId: string;
}

interface TelegramApiResponse<T> {
  ok: boolean;
  result?: T;
  description?: string;
  error_code?: number;
  parameters?: {
    retry_after?: number;
  };
}

@Injectable()
export class TelegramService {
  private readonly logger = new Logger(TelegramService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly cryptoService: CryptoService,
    private readonly activityService: ActivityService,
  ) {}

  private getApiBaseUrl(): string {
    return loadConfig().telegramApiBaseUrl;
  }

  private redactErrorMessage(msg: string, token?: string): string {
    let cleaned = msg.replace(
      /\b\d{6,15}:[A-Za-z0-9_-]{20,}\b/g,
      '[REDACTED_TOKEN]',
    );
    if (token) {
      cleaned = cleaned.split(token).join('[REDACTED_TOKEN]');
    }
    return cleaned;
  }

  async getConfig(userId: string): Promise<TelegramConfigDto> {
    const cfg = await this.prisma.telegramConfig.findUnique({
      where: { userId },
    });
    const envCfg = loadConfig();

    if (!cfg) {
      const hasEnvFallback = Boolean(
        envCfg.defaultTelegramBotToken && envCfg.defaultTelegramChannelId,
      );
      return {
        configured: hasEnvFallback,
        botTokenHint: envCfg.defaultTelegramBotToken
          ? this.cryptoService.maskToken(envCfg.defaultTelegramBotToken)
          : null,
        botUsername: null,
        channelId: envCfg.defaultTelegramChannelId || '',
        channelTitle: null,
        uploadMode: 'DOCUMENT',
        isConnected: false,
        lastVerifiedAt: null,
        lastError: null,
      };
    }

    return {
      configured: Boolean(cfg.encryptedBotToken && cfg.channelId),
      botTokenHint: cfg.botTokenHint,
      botUsername: cfg.botUsername,
      channelId: cfg.channelId,
      channelTitle: cfg.channelTitle,
      uploadMode: cfg.uploadMode,
      isConnected: cfg.isConnected,
      lastVerifiedAt: cfg.lastVerifiedAt?.toISOString() ?? null,
      lastError: cfg.lastError,
    };
  }

  async upsertConfig(
    userId: string,
    dto: UpsertTelegramConfigDto,
  ): Promise<TelegramConfigDto> {
    const existing = await this.prisma.telegramConfig.findUnique({
      where: { userId },
    });

    const trimmedToken = dto.botToken?.trim();
    if (!existing && !trimmedToken) {
      throw new BadRequestException(
        'Telegram bot token is required for initial setup',
      );
    }

    const encryptedBotToken = trimmedToken
      ? this.cryptoService.encryptSecret(trimmedToken)
      : existing!.encryptedBotToken;

    const botTokenHint = trimmedToken
      ? this.cryptoService.maskToken(trimmedToken)
      : existing!.botTokenHint;

    await this.prisma.telegramConfig.upsert({
      where: { userId },
      create: {
        userId,
        encryptedBotToken,
        botTokenHint,
        channelId: dto.channelId.trim(),
        uploadMode: dto.uploadMode,
        isConnected: false,
      },
      update: {
        encryptedBotToken,
        botTokenHint,
        channelId: dto.channelId.trim(),
        uploadMode: dto.uploadMode,
        isConnected: false,
        lastError: null,
      },
    });

    await this.activityService.log({
      userId,
      action: 'TELEGRAM_CONFIG_UPDATED',
      message: `Updated Telegram destination (${dto.channelId.trim()}) and mode (${dto.uploadMode})`,
    });

    return this.getConfig(userId);
  }

  async resolveCredentials(userId: string): Promise<{
    botToken: string;
    channelId: string;
    uploadMode: TelegramUploadMode;
  }> {
    const cfg = await this.prisma.telegramConfig.findUnique({
      where: { userId },
    });

    if (cfg?.encryptedBotToken && cfg.channelId) {
      return {
        botToken: this.cryptoService.decryptSecret(cfg.encryptedBotToken),
        channelId: cfg.channelId,
        uploadMode: cfg.uploadMode,
      };
    }

    const envCfg = loadConfig();
    if (envCfg.defaultTelegramBotToken && envCfg.defaultTelegramChannelId) {
      return {
        botToken: envCfg.defaultTelegramBotToken,
        channelId: envCfg.defaultTelegramChannelId,
        uploadMode: 'DOCUMENT',
      };
    }

    throw new TelegramApiError(
      'Telegram bot token and channel are not configured',
      400,
      false,
    );
  }

  async testConnection(userId: string): Promise<{
    ok: boolean;
    botUsername: string | null;
    channelTitle: string | null;
    channelId: string;
    error: string | null;
  }> {
    const creds = await this.resolveCredentials(userId).catch((err) => {
      throw new BadRequestException(err.message);
    });

    try {
      const me = await this.callTelegramJson<{
        id: number;
        username?: string;
        first_name: string;
      }>(creds.botToken, 'getMe');

      const chat = await this.callTelegramJson<{
        id: number;
        title?: string;
        username?: string;
        type: string;
      }>(creds.botToken, 'getChat', { chat_id: creds.channelId });

      // Check bot permissions inside channel/supergroup
      if (chat.type === 'channel' || chat.type === 'supergroup') {
        const member = await this.callTelegramJson<{
          status: string;
          can_post_messages?: boolean;
        }>(creds.botToken, 'getChatMember', {
          chat_id: creds.channelId,
          user_id: me.id,
        });

        if (
          member.status !== 'administrator' &&
          member.status !== 'creator'
        ) {
          throw new TelegramApiError(
            'Bot must be added as an administrator in the private Telegram channel',
            403,
            false,
          );
        }

        if (chat.type === 'channel' && member.can_post_messages === false) {
          throw new TelegramApiError(
            'Bot lacks "Post Messages" permission in the channel',
            403,
            false,
          );
        }
      }

      const channelTitle = chat.title || chat.username || String(chat.id);
      const botUsername = me.username ? `@${me.username}` : me.first_name;

      await this.prisma.telegramConfig.updateMany({
        where: { userId },
        data: {
          botUsername,
          channelTitle,
          isConnected: true,
          lastVerifiedAt: new Date(),
          lastError: null,
        },
      });

      await this.activityService.log({
        userId,
        action: 'TELEGRAM_TEST_SUCCESS',
        message: `Verified Telegram connection to ${channelTitle} via ${botUsername}`,
      });

      return {
        ok: true,
        botUsername,
        channelTitle,
        channelId: creds.channelId,
        error: null,
      };
    } catch (error) {
      const rawMsg =
        error instanceof Error ? error.message : 'Telegram connection failed';
      const safeMsg = this.redactErrorMessage(rawMsg, creds.botToken);

      await this.prisma.telegramConfig.updateMany({
        where: { userId },
        data: {
          isConnected: false,
          lastError: safeMsg,
        },
      });

      await this.activityService.log({
        userId,
        action: 'TELEGRAM_TEST_FAILED',
        level: 'ERROR',
        message: `Telegram verification failed: ${safeMsg}`,
      });

      return {
        ok: false,
        botUsername: null,
        channelTitle: null,
        channelId: creds.channelId,
        error: safeMsg,
      };
    }
  }

  async uploadFile(params: {
    botToken: string;
    channelId: string;
    filePath: string;
    filename: string;
    mimeType: string;
    uploadMode: TelegramUploadMode;
    caption?: string;
  }): Promise<TelegramUploadResult> {
    const fileBlob = await openAsBlob(params.filePath, {
      type: params.mimeType,
    });

    const isVideo = params.mimeType.startsWith('video/');
    let method: 'sendPhoto' | 'sendVideo' | 'sendDocument';
    let fieldName: 'photo' | 'video' | 'document';

    if (params.uploadMode === 'PHOTO') {
      if (isVideo && fileBlob.size <= 50 * 1024 * 1024) {
        method = 'sendVideo';
        fieldName = 'video';
      } else if (!isVideo && fileBlob.size <= 10 * 1024 * 1024) {
        method = 'sendPhoto';
        fieldName = 'photo';
      } else {
        method = 'sendDocument';
        fieldName = 'document';
      }
    } else {
      method = 'sendDocument';
      fieldName = 'document';
    }

    const formData = new FormData();
    formData.append('chat_id', params.channelId);
    formData.append(fieldName, fileBlob, params.filename);
    if (params.caption) {
      formData.append('caption', params.caption.slice(0, 1024));
    }

    const url = `${this.getApiBaseUrl()}/bot${params.botToken}/${method}`;

    let response: Response;
    try {
      response = await fetch(url, {
        method: 'POST',
        body: formData,
        signal: AbortSignal.timeout(600_000),
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Network error';
      throw new TelegramApiError(
        `Telegram request failed: ${this.redactErrorMessage(msg, params.botToken)}`,
        503,
        true,
      );
    }

    const payload = (await response.json().catch(() => null)) as
      | TelegramApiResponse<{
          message_id: number;
          chat: { id: number | string };
          photo?: Array<{ file_id: string; file_unique_id: string; file_size?: number }>;
          video?: { file_id: string; file_unique_id: string };
          document?: { file_id: string; file_unique_id: string };
        }>
      | null;

    if (!response.ok || !payload?.ok || !payload.result) {
      const status = payload?.error_code ?? response.status;
      const retryAfter = payload?.parameters?.retry_after;
      const retryable = status === 429 || status >= 500;
      const description = this.redactErrorMessage(
        payload?.description || `Telegram HTTP ${response.status}`,
        params.botToken,
      );
      this.logger.warn(
        `Telegram ${method} failed (${status}, retryable=${retryable}): ${description}`,
      );
      throw new TelegramApiError(description, status, retryable, retryAfter);
    }

    const result = payload.result;
    let fileId = '';
    let fileUniqueId = '';

    if (result.document) {
      fileId = result.document.file_id;
      fileUniqueId = result.document.file_unique_id;
    } else if (result.video) {
      fileId = result.video.file_id;
      fileUniqueId = result.video.file_unique_id;
    } else if (result.photo && result.photo.length > 0) {
      const largest = result.photo[result.photo.length - 1]!;
      fileId = largest.file_id;
      fileUniqueId = largest.file_unique_id;
    }

    return {
      messageId: result.message_id,
      chatId: String(result.chat.id),
      fileId,
      fileUniqueId,
    };
  }

  async downloadFileBytes(
    userId: string,
    telegramFileId: string,
  ): Promise<{ buffer: Buffer; contentType?: string }> {
    const creds = await this.resolveCredentials(userId);
    const fileInfo = await this.callTelegramJson<{
      file_id: string;
      file_path?: string;
    }>(creds.botToken, 'getFile', { file_id: telegramFileId });

    if (!fileInfo.file_path) {
      throw new TelegramApiError('Telegram file path unavailable', 404, false);
    }

    const fileUrl = `${this.getApiBaseUrl()}/file/bot${creds.botToken}/${fileInfo.file_path}`;
    const res = await fetch(fileUrl, {
      signal: AbortSignal.timeout(30_000),
    });

    if (!res.ok) {
      throw new TelegramApiError(
        `Failed to fetch Telegram file (${res.status})`,
        res.status,
        res.status >= 500,
      );
    }

    const arrayBuf = await res.arrayBuffer();
    return {
      buffer: Buffer.from(arrayBuf),
      contentType: res.headers.get('content-type') ?? undefined,
    };
  }

  private async callTelegramJson<T>(
    botToken: string,
    method: string,
    body?: Record<string, unknown>,
  ): Promise<T> {
    const url = `${this.getApiBaseUrl()}/bot${botToken}/${method}`;
    let res: Response;
    try {
      res = await fetch(url, {
        method: body ? 'POST' : 'GET',
        headers: body ? { 'Content-Type': 'application/json' } : undefined,
        body: body ? JSON.stringify(body) : undefined,
        signal: AbortSignal.timeout(15_000),
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Network error';
      throw new TelegramApiError(
        `Telegram ${method} network error: ${this.redactErrorMessage(msg, botToken)}`,
        503,
        true,
      );
    }

    const json = (await res.json().catch(() => null)) as
      | TelegramApiResponse<T>
      | null;

    if (!res.ok || !json?.ok || json.result === undefined) {
      const code = json?.error_code ?? res.status;
      const retryAfter = json?.parameters?.retry_after;
      const retryable = code === 429 || code >= 500;
      const desc = this.redactErrorMessage(
        json?.description || `Telegram ${method} failed (${res.status})`,
        botToken,
      );
      throw new TelegramApiError(desc, code, retryable, retryAfter);
    }

    return json.result;
  }
}
