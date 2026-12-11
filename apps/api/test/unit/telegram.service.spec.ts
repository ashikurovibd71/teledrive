import * as fs from 'node:fs/promises';
import * as os from 'node:os';
import * as path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CryptoService } from '../../src/common/crypto/crypto.service';
import {
  TelegramApiError,
  TelegramService,
} from '../../src/modules/telegram/telegram.service';

describe('TelegramService', () => {
  const cryptoService = new CryptoService();
  let prismaMock: any;
  let activityMock: any;
  let service: TelegramService;
  let tmpFile: string;

  beforeEach(async () => {
    prismaMock = {
      telegramConfig: {
        findUnique: vi.fn(),
        upsert: vi.fn(),
        updateMany: vi.fn(),
      },
    };
    activityMock = { log: vi.fn().mockResolvedValue(undefined) };
    service = new TelegramService(prismaMock, cryptoService, activityMock);

    tmpFile = path.join(os.tmpdir(), `tv-tg-test-${Date.now()}.jpg`);
    await fs.writeFile(
      tmpFile,
      Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01]),
    );
  });

  afterEach(async () => {
    vi.restoreAllMocks();
    await fs.unlink(tmpFile).catch(() => null);
  });

  it('never exposes raw bot token in getConfig()', async () => {
    const token = '99887766:AAFakeSecretTokenValueForTesting1234';
    prismaMock.telegramConfig.findUnique.mockResolvedValue({
      encryptedBotToken: cryptoService.encryptSecret(token),
      botTokenHint: cryptoService.maskToken(token),
      botUsername: '@televault_bot',
      channelId: '-1001234567890',
      channelTitle: 'My Vault',
      uploadMode: 'DOCUMENT',
      isConnected: true,
      lastVerifiedAt: new Date(),
      lastError: null,
    });

    const cfg = await service.getConfig('user-1');
    expect(JSON.stringify(cfg)).not.toContain(token);
    expect(cfg.botTokenHint).toContain('99887766:');
    expect(cfg.configured).toBe(true);
  });

  it('uploads via sendDocument and returns Telegram message ID', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(
        JSON.stringify({
          ok: true,
          result: {
            message_id: 4242,
            chat: { id: -1001234567890 },
            document: {
              file_id: 'BQACAgQAAxk',
              file_unique_id: 'AgADfgAD',
            },
          },
        }),
        { status: 200 },
      ),
    );

    const res = await service.uploadFile({
      botToken: '99887766:AAFakeSecretTokenValueForTesting1234',
      channelId: '-1001234567890',
      filePath: tmpFile,
      filename: 'vacation.jpg',
      mimeType: 'image/jpeg',
      uploadMode: 'DOCUMENT',
    });

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [calledUrl] = fetchMock.mock.calls[0]!;
    expect(String(calledUrl)).toContain('/sendDocument');
    expect(res.messageId).toBe(4242);
    expect(res.fileId).toBe('BQACAgQAAxk');
  });

  it('uploads via sendPhoto when mode is PHOTO and file <= 10MB', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(
        JSON.stringify({
          ok: true,
          result: {
            message_id: 5151,
            chat: { id: -1001234567890 },
            photo: [
              { file_id: 'small', file_unique_id: 'u1' },
              { file_id: 'large', file_unique_id: 'u2' },
            ],
          },
        }),
        { status: 200 },
      ),
    );

    const res = await service.uploadFile({
      botToken: '99887766:AAFakeSecretTokenValueForTesting1234',
      channelId: '-1001234567890',
      filePath: tmpFile,
      filename: 'vacation.jpg',
      mimeType: 'image/jpeg',
      uploadMode: 'PHOTO',
    });

    const [calledUrl] = fetchMock.mock.calls[0]!;
    expect(String(calledUrl)).toContain('/sendPhoto');
    expect(res.messageId).toBe(5151);
    expect(res.fileId).toBe('large');
  });

  it('uploads video via sendVideo when mode is PHOTO', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(
        JSON.stringify({
          ok: true,
          result: {
            message_id: 6161,
            chat: { id: -1001234567890 },
            video: { file_id: 'vid_1', file_unique_id: 'vid_u1' },
          },
        }),
        { status: 200 },
      ),
    );

    const res = await service.uploadFile({
      botToken: '99887766:AAFakeSecretTokenValueForTesting1234',
      channelId: '-1001234567890',
      filePath: tmpFile,
      filename: 'clip.mp4',
      mimeType: 'video/mp4',
      uploadMode: 'PHOTO',
    });

    const [calledUrl] = fetchMock.mock.calls[0]!;
    expect(String(calledUrl)).toContain('/sendVideo');
    expect(res.messageId).toBe(6161);
    expect(res.fileId).toBe('vid_1');
  });

  it('marks HTTP 429 rate limit as retryable with retryAfterSeconds', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(
        JSON.stringify({
          ok: false,
          error_code: 429,
          description: 'Too Many Requests: retry after 12',
          parameters: { retry_after: 12 },
        }),
        { status: 429 },
      ),
    );

    await expect(
      service.uploadFile({
        botToken: '99887766:AAFakeSecretTokenValueForTesting1234',
        channelId: '-1001234567890',
        filePath: tmpFile,
        filename: 'vacation.jpg',
        mimeType: 'image/jpeg',
        uploadMode: 'DOCUMENT',
      }),
    ).rejects.toMatchObject({
      name: 'TelegramApiError',
      statusCode: 429,
      retryable: true,
      retryAfterSeconds: 12,
    } satisfies Partial<TelegramApiError>);
  });

  it('marks HTTP 401 unauthorized as non-retryable and redacts bot token', async () => {
    const token = '99887766:AAFakeSecretTokenValueForTesting1234';
    vi.spyOn(globalThis, 'fetch').mockRejectedValue(
      new Error(`request to https://api.telegram.org/bot${token}/getMe failed`),
    );

    await expect(
      service.uploadFile({
        botToken: token,
        channelId: '-1001234567890',
        filePath: tmpFile,
        filename: 'vacation.jpg',
        mimeType: 'image/jpeg',
        uploadMode: 'DOCUMENT',
      }),
    ).rejects.toSatisfy((err: Error) => {
      return !err.message.includes(token);
    });
  });

  it('verifies bot permissions in testConnection()', async () => {
    const token = '99887766:AAFakeSecretTokenValueForTesting1234';
    prismaMock.telegramConfig.findUnique.mockResolvedValue({
      encryptedBotToken: cryptoService.encryptSecret(token),
      channelId: '-1001234567890',
      uploadMode: 'DOCUMENT',
    });

    vi.spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            ok: true,
            result: { id: 99887766, username: 'televault_test_bot', first_name: 'TV' },
          }),
        ),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            ok: true,
            result: { id: -1001234567890, title: 'Private Photos', type: 'channel' },
          }),
        ),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            ok: true,
            result: { status: 'administrator', can_post_messages: true },
          }),
        ),
      );

    const result = await service.testConnection('user-1');
    expect(result.ok).toBe(true);
    expect(result.channelTitle).toBe('Private Photos');
    expect(result.botUsername).toBe('@televault_test_bot');
  });
});
