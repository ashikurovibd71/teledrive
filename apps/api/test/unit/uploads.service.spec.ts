import { BadRequestException, ForbiddenException } from '@nestjs/common';
import * as fs from 'node:fs/promises';
import * as os from 'node:os';
import * as path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { UploadsService } from '../../src/modules/uploads/uploads.service';

describe('UploadsService', () => {
  let prismaMock: any;
  let jobsMock: any;
  let telegramMock: any;
  let activityMock: any;
  let service: UploadsService;
  const createdFiles: string[] = [];

  beforeEach(() => {
    prismaMock = {
      backupSetting: {
        upsert: vi.fn().mockResolvedValue({
          autoBackupEnabled: true,
          defaultUploadMode: 'DOCUMENT',
          maxFileSizeMb: 10,
          allowedMimeTypes: ['image/jpeg', 'image/png'],
          duplicatePolicy: 'SKIP',
          retryAttempts: 5,
        }),
      },
      telegramConfig: {
        findUnique: vi.fn().mockResolvedValue({ uploadMode: 'DOCUMENT' }),
      },
      backupFile: {
        findFirst: vi.fn().mockResolvedValue(null),
        create: vi.fn().mockImplementation(({ data }) => ({
          id: 'file-uuid-1',
          ...data,
          createdAt: new Date(),
          updatedAt: new Date(),
          device: null,
        })),
        count: vi.fn().mockResolvedValue(0),
      },
      backupJob: {
        create: vi.fn().mockResolvedValue({ id: 'job-uuid-1' }),
        findFirst: vi.fn().mockResolvedValue(null),
      },
    };
    jobsMock = {
      enqueueUploadJob: vi.fn().mockResolvedValue('bull-1'),
    };
    telegramMock = {};
    activityMock = { log: vi.fn().mockResolvedValue(undefined) };

    service = new UploadsService(
      prismaMock,
      jobsMock,
      telegramMock,
      activityMock,
    );
  });

  afterEach(async () => {
    for (const f of createdFiles) {
      await fs.unlink(f).catch(() => null);
    }
    createdFiles.length = 0;
  });

  async function makeTempFile(name: string, content: Buffer) {
    const filePath = path.join(
      os.tmpdir(),
      `tv-upload-${Date.now()}-${Math.random().toString(36).slice(2)}-${name}`,
    );
    await fs.writeFile(filePath, content);
    createdFiles.push(filePath);
    return {
      originalname: name,
      mimetype: 'image/jpeg',
      size: content.length,
      path: filePath,
    } as Express.Multer.File;
  }

  it('rejects spoofed HTML disguised as .jpg by magic bytes and deletes temp file', async () => {
    const spoofed = await makeTempFile(
      'evil.jpg',
      Buffer.from('<html><script>alert(1)</script></html>'),
    );

    await expect(
      service.handleManualUploads('user-1', [spoofed]),
    ).rejects.toThrow(BadRequestException);

    await expect(fs.access(spoofed.path)).rejects.toThrow();
    expect(jobsMock.enqueueUploadJob).not.toHaveBeenCalled();
  });

  it('detects duplicate SHA-256 uploads when duplicatePolicy is SKIP', async () => {
    const validJpg = await makeTempFile(
      'holiday.jpg',
      Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 1, 2, 3, 4, 5, 6, 7, 8, 9]),
    );

    prismaMock.backupFile.findFirst.mockResolvedValue({
      id: 'existing-file-1',
      originalFilename: 'holiday.jpg',
      sanitizedFilename: 'holiday.jpg',
      mimeType: 'image/jpeg',
      sizeBytes: BigInt(14),
      sha256Hash: 'abc',
      source: 'MANUAL_WEB',
      uploadMode: 'DOCUMENT',
      status: 'COMPLETED',
      telegramMessageId: 777,
      telegramChatId: '-1001',
      telegramFileId: 'fid',
      errorMessage: null,
      deviceId: null,
      device: null,
      createdAt: new Date(),
      updatedAt: new Date(),
    });

    const result = await service.handleManualUploads('user-1', [validJpg]);
    expect(result.items).toHaveLength(1);
    expect(result.items[0]!.duplicate).toBe(true);
    expect(result.items[0]!.jobId).toBeNull();
    expect(jobsMock.enqueueUploadJob).not.toHaveBeenCalled();
  });

  it('enqueues valid image uploads and computes SHA-256 hash', async () => {
    const validPng = await makeTempFile(
      'screenshot.png',
      Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13]),
    );

    const result = await service.handleManualUploads('user-1', [validPng]);
    expect(result.items[0]!.duplicate).toBe(false);
    expect(result.items[0]!.jobId).toBe('job-uuid-1');
    expect(result.items[0]!.file.mimeType).toBe('image/png');
    expect(result.items[0]!.file.sha256Hash).toHaveLength(64);
    expect(jobsMock.enqueueUploadJob).toHaveBeenCalledTimes(1);
  });

  it('rejects automatic uploads when autoBackupEnabled is false', async () => {
    prismaMock.backupSetting.upsert.mockResolvedValue({
      autoBackupEnabled: false,
    });
    const validJpg = await makeTempFile(
      'auto.jpg',
      Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 1, 2, 3, 4, 5, 6, 7]),
    );

    await expect(
      service.handleAutomaticUpload({
        userId: 'user-1',
        device: {
          id: 'dev-1',
          automationTool: 'MACRODROID',
          dailyUploadLimit: 500,
          maxFileSizeMb: 25,
        } as any,
        file: validJpg,
      }),
    ).rejects.toThrow(ForbiddenException);
  });

  it('supports video uploads and unlimited maxFileSizeMb=0', async () => {
    prismaMock.backupSetting.upsert.mockResolvedValue({
      autoBackupEnabled: true,
      defaultUploadMode: 'DOCUMENT',
      maxFileSizeMb: 0,
      allowedMimeTypes: ['image/jpeg', 'video/mp4'],
      duplicatePolicy: 'SKIP',
      retryAttempts: 5,
    });

    const validMp4 = await makeTempFile(
      'clip.mp4',
      Buffer.from([0x00, 0x00, 0x00, 0x20, 0x66, 0x74, 0x79, 0x70, 0x69, 0x73, 0x6f, 0x6d]),
    );

    const result = await service.handleManualUploads('user-1', [validMp4]);
    expect(result.items[0]!.file.mimeType).toBe('video/mp4');
    expect(jobsMock.enqueueUploadJob).toHaveBeenCalledTimes(1);
  });
});
