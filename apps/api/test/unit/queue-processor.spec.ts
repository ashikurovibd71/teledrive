import { UnrecoverableError } from 'bullmq';
import * as fs from 'node:fs/promises';
import * as os from 'node:os';
import * as path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { UploadQueueProcessor } from '../../src/modules/backup-jobs/upload-queue.processor';
import { TelegramApiError } from '../../src/modules/telegram/telegram.service';

describe('UploadQueueProcessor', () => {
  let prismaMock: any;
  let redisMock: any;
  let telegramMock: any;
  let activityMock: any;
  let processor: UploadQueueProcessor;
  let tempPath: string;

  beforeEach(async () => {
    tempPath = path.join(os.tmpdir(), `tv-worker-test-${Date.now()}.jpg`);
    await fs.writeFile(
      tempPath,
      Buffer.from([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3, 4, 5, 6, 7, 8]),
    );

    prismaMock = {
      backupJob: {
        findUnique: vi.fn().mockResolvedValue({
          id: 'job-1',
          backupFileId: 'file-1',
          userId: 'user-1',
          deviceId: null,
          status: 'QUEUED',
          maxAttempts: 5,
          tempFilePath: tempPath,
          startedAt: null,
          backupFile: {
            id: 'file-1',
            originalFilename: 'IMG_001.jpg',
            sanitizedFilename: 'IMG_001.jpg',
            mimeType: 'image/jpeg',
            source: 'MANUAL_WEB',
            uploadMode: 'DOCUMENT',
          },
          user: {
            backupSetting: { autoDeleteTempFiles: true },
          },
        }),
        update: vi.fn().mockResolvedValue({}),
      },
      backupFile: {
        update: vi.fn().mockResolvedValue({}),
      },
      automationDevice: {
        update: vi.fn().mockResolvedValue({}),
      },
      $transaction: vi.fn().mockImplementation((ops) => Promise.all(ops)),
    };

    redisMock = {
      getBullConnectionOptions: vi.fn().mockReturnValue({}),
    };

    telegramMock = {
      resolveCredentials: vi.fn().mockResolvedValue({
        botToken: '123:abc',
        channelId: '-1001',
        uploadMode: 'DOCUMENT',
      }),
      uploadFile: vi.fn().mockResolvedValue({
        messageId: 9001,
        chatId: '-1001',
        fileId: 'tg-file-1',
        fileUniqueId: 'tg-uniq-1',
      }),
    };

    activityMock = { log: vi.fn().mockResolvedValue(undefined) };

    processor = new UploadQueueProcessor(
      prismaMock,
      redisMock,
      telegramMock,
      activityMock,
    );
  });

  afterEach(async () => {
    await fs.unlink(tempPath).catch(() => null);
  });

  it('marks job COMPLETED with telegramMessageId and removes temp file only after Telegram confirms', async () => {
    await processor.processUploadJob({
      data: { backupJobId: 'job-1', backupFileId: 'file-1', userId: 'user-1' },
      attemptsMade: 0,
    } as any);

    expect(telegramMock.uploadFile).toHaveBeenCalledTimes(1);
    expect(prismaMock.backupFile.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'file-1' },
        data: expect.objectContaining({
          status: 'COMPLETED',
          telegramMessageId: 9001,
          telegramFileId: 'tg-file-1',
        }),
      }),
    );
    await expect(fs.access(tempPath)).rejects.toThrow();
  });

  it('throws UnrecoverableError on permanent 403 Telegram failure and preserves temp file for manual retry', async () => {
    telegramMock.uploadFile.mockRejectedValue(
      new TelegramApiError('Forbidden: bot was kicked', 403, false),
    );

    await expect(
      processor.processUploadJob({
        data: {
          backupJobId: 'job-1',
          backupFileId: 'file-1',
          userId: 'user-1',
        },
        attemptsMade: 0,
      } as any),
    ).rejects.toThrow(UnrecoverableError);

    expect(prismaMock.backupFile.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          status: 'FAILED',
          errorMessage: 'Forbidden: bot was kicked',
        }),
      }),
    );
    await expect(fs.access(tempPath)).resolves.toBeUndefined();
  });
});
