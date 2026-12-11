import 'dotenv/config';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import cookieParser from 'cookie-parser';
import * as http from 'node:http';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PrismaClient } from '@prisma/client';
import { AppModule } from '../../dist/app.module';
import { AllExceptionsFilter } from '../../dist/common/filters/all-exceptions.filter';

const VALID_JPEG = Buffer.from([
  0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01,
  0x01, 0x01, 0x00, 0x48, 0x00, 0x48, 0x00, 0x00, 0xff, 0xdb, 0x00, 0x43,
  0x00, 0xff, 0xd9,
]);

const VALID_PNG = Buffer.from([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d,
  0x49, 0x48, 0x44, 0x52, 0x00, 0x00, 0x00, 0x01, 0x00, 0x00, 0x00, 0x01,
]);

describe('TeleVault E2E Integration', () => {
  let app: INestApplication;
  let prisma: PrismaClient;
  let mockTgServer: http.Server;
  let messageCounter = 1000;

  const testEmail = `e2e-${Date.now()}@televault.local`;
  const testPassword = 'StrongPassword123!';
  let testUserId = '';
  let sessionCookie = '';
  let csrfToken = '';
  let deviceKey = '';
  let deviceId = '';
  let uploadedFileId = '';

  beforeAll(async () => {
    // Local mock Telegram Bot API server
    mockTgServer = http.createServer((req, res) => {
      const chunks: Buffer[] = [];
      req.on('data', (c) => chunks.push(c));
      req.on('end', () => {
        const url = req.url || '';
        res.setHeader('Content-Type', 'application/json');

        if (url.endsWith('/getMe')) {
          res.end(
            JSON.stringify({
              ok: true,
              result: {
                id: 12345678,
                username: 'televault_e2e_bot',
                first_name: 'TeleVault E2E',
              },
            }),
          );
          return;
        }

        if (url.endsWith('/getChat')) {
          res.end(
            JSON.stringify({
              ok: true,
              result: {
                id: -1009988776655,
                title: 'TeleVault E2E Private Channel',
                type: 'channel',
              },
            }),
          );
          return;
        }

        if (url.endsWith('/getChatMember')) {
          res.end(
            JSON.stringify({
              ok: true,
              result: {
                status: 'administrator',
                can_post_messages: true,
              },
            }),
          );
          return;
        }

        if (url.endsWith('/sendDocument') || url.endsWith('/sendPhoto')) {
          messageCounter += 1;
          res.end(
            JSON.stringify({
              ok: true,
              result: {
                message_id: messageCounter,
                chat: { id: -1009988776655 },
                document: {
                  file_id: `tg_file_${messageCounter}`,
                  file_unique_id: `tg_uniq_${messageCounter}`,
                },
              },
            }),
          );
          return;
        }

        if (url.endsWith('/getFile')) {
          res.end(
            JSON.stringify({
              ok: true,
              result: {
                file_id: 'tg_file_1001',
                file_path: 'documents/test.jpg',
              },
            }),
          );
          return;
        }

        if (url.includes('/file/bot')) {
          res.setHeader('Content-Type', 'image/jpeg');
          res.end(VALID_JPEG);
          return;
        }

        res.statusCode = 404;
        res.end(JSON.stringify({ ok: false, description: 'Not found' }));
      });
    });

    await new Promise<void>((resolve) => {
      mockTgServer.listen(0, '127.0.0.1', () => resolve());
    });
    const addr = mockTgServer.address() as { port: number };
    process.env.TELEGRAM_API_BASE_URL = `http://127.0.0.1:${addr.port}`;
    process.env.BULLMQ_QUEUE_NAME = `televault-e2e-${Date.now()}`;
    process.env.ENABLE_EMBEDDED_WORKER = 'true';

    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleRef.createNestApplication();
    app.setGlobalPrefix('api/v1');
    app.use(cookieParser());
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
      }),
    );
    app.useGlobalFilters(new AllExceptionsFilter());
    await app.init();

    prisma = new PrismaClient();
  });

  afterAll(async () => {
    if (testUserId && prisma) {
      await prisma.user.delete({ where: { id: testUserId } }).catch(() => null);
      await prisma.$disconnect();
    }
    if (app) {
      await app.close();
    }
    if (mockTgServer) {
      await new Promise<void>((resolve) => mockTgServer.close(() => resolve()));
    }
  });

  it('rejects unauthenticated access to uploads and dashboard', async () => {
    await request(app.getHttpServer())
      .get('/api/v1/dashboard')
      .expect(401);

    await request(app.getHttpServer())
      .post('/api/v1/uploads/manual')
      .expect(401);
  });

  it('registers a user, logs in, verifies session and enforces CSRF', async () => {
    const regRes = await request(app.getHttpServer())
      .post('/api/v1/auth/register')
      .send({
        name: 'E2E Tester',
        email: testEmail,
        password: testPassword,
      })
      .expect(201);

    testUserId = regRes.body.user.id;
    csrfToken = regRes.body.csrfToken;
    const setCookies = regRes.headers['set-cookie'] as unknown as string[];
    expect(setCookies?.length).toBeGreaterThan(0);
    sessionCookie = setCookies[0]!.split(';')[0]!;

    // Wrong password rejected
    await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ email: testEmail, password: 'WrongPassword123' })
      .expect(401);

    // Mutating request without CSRF header rejected
    await request(app.getHttpServer())
      .put('/api/v1/telegram/config')
      .set('Cookie', sessionCookie)
      .send({ channelId: '-1009988776655', uploadMode: 'DOCUMENT' })
      .expect(403);
  });

  it('configures Telegram bot safely without exposing token and passes connection test', async () => {
    const rawToken = '12345678:AAFakeBotTokenForE2ETests12345678';
    const putRes = await request(app.getHttpServer())
      .put('/api/v1/telegram/config')
      .set('Cookie', sessionCookie)
      .set('X-CSRF-Token', csrfToken)
      .send({
        botToken: rawToken,
        channelId: '-1009988776655',
        uploadMode: 'DOCUMENT',
      })
      .expect(200);

    expect(putRes.body.configured).toBe(true);
    expect(JSON.stringify(putRes.body)).not.toContain(rawToken);

    const testRes = await request(app.getHttpServer())
      .post('/api/v1/telegram/test')
      .set('Cookie', sessionCookie)
      .set('X-CSRF-Token', csrfToken)
      .expect(201);

    expect(testRes.body.ok).toBe(true);
    expect(testRes.body.channelTitle).toBe('TeleVault E2E Private Channel');
  });

  it('uploads photo manually, rejects spoofed file, detects duplicates, and delivers via BullMQ worker', async () => {
    // Reject spoofed file
    await request(app.getHttpServer())
      .post('/api/v1/uploads/manual')
      .set('Cookie', sessionCookie)
      .set('X-CSRF-Token', csrfToken)
      .attach('files', Buffer.from('<html>not an image</html>'), 'bad.jpg')
      .expect(400);

    // Valid JPEG upload
    const uploadRes = await request(app.getHttpServer())
      .post('/api/v1/uploads/manual')
      .set('Cookie', sessionCookie)
      .set('X-CSRF-Token', csrfToken)
      .attach('files', VALID_JPEG, 'vacation.jpg')
      .expect(201);

    expect(uploadRes.body.items[0].duplicate).toBe(false);
    uploadedFileId = uploadRes.body.items[0].file.id;

    // Duplicate upload skipped
    const dupRes = await request(app.getHttpServer())
      .post('/api/v1/uploads/manual')
      .set('Cookie', sessionCookie)
      .set('X-CSRF-Token', csrfToken)
      .attach('files', VALID_JPEG, 'vacation-copy.jpg')
      .expect(201);

    expect(dupRes.body.items[0].duplicate).toBe(true);

    // Wait for BullMQ worker to finish delivering to mock Telegram server
    let completed = false;
    for (let i = 0; i < 30; i++) {
      const detail = await request(app.getHttpServer())
        .get(`/api/v1/uploads/${uploadedFileId}`)
        .set('Cookie', sessionCookie)
        .expect(200);
      if (detail.body.status === 'COMPLETED') {
        expect(detail.body.telegramMessageId).toBeGreaterThan(1000);
        completed = true;
        break;
      }
      await new Promise((r) => setTimeout(r, 200));
    }
    expect(completed).toBe(true);

    // Preview proxy streams image without exposing bot token
    const previewRes = await request(app.getHttpServer())
      .get(`/api/v1/uploads/${uploadedFileId}/preview`)
      .set('Cookie', sessionCookie)
      .expect(200);
    expect(previewRes.headers['content-type']).toContain('image/jpeg');
  });

  it('registers Android device, authenticates automatic upload with idempotency, and handles revocation', async () => {
    const devRes = await request(app.getHttpServer())
      .post('/api/v1/devices')
      .set('Cookie', sessionCookie)
      .set('X-CSRF-Token', csrfToken)
      .send({
        name: 'Pixel Test Phone',
        automationTool: 'MACRODROID',
      })
      .expect(201);

    deviceKey = devRes.body.apiKey;
    deviceId = devRes.body.device.id;
    expect(deviceKey.startsWith('tv_dev_')).toBe(true);

    // Reject missing/invalid device key
    await request(app.getHttpServer())
      .post('/api/v1/uploads/automatic')
      .attach('file', VALID_PNG, 'phone.png')
      .expect(401);

    await request(app.getHttpServer())
      .post('/api/v1/uploads/automatic')
      .set('X-Device-Key', 'tv_dev_invalid_key')
      .attach('file', VALID_PNG, 'phone.png')
      .expect(401);

    // Valid automatic upload
    const autoRes = await request(app.getHttpServer())
      .post('/api/v1/uploads/automatic')
      .set('X-Device-Key', deviceKey)
      .field('source', 'ANDROID_MACRODROID')
      .field('deviceId', deviceId)
      .field('idempotencyKey', 'pixel-img-001')
      .attach('file', VALID_PNG, 'phone_camera.png')
      .expect(201);

    expect(autoRes.body.file.source).toBe('ANDROID_MACRODROID');

    // Idempotency key replay returns existing job without creating duplicate
    const replayRes = await request(app.getHttpServer())
      .post('/api/v1/uploads/automatic')
      .set('X-Device-Key', deviceKey)
      .field('source', 'ANDROID_MACRODROID')
      .field('deviceId', deviceId)
      .field('idempotencyKey', 'pixel-img-001')
      .attach('file', VALID_PNG, 'phone_camera.png')
      .expect(201);

    expect(replayRes.body.idempotentReplay).toBe(true);
    expect(replayRes.body.jobId).toBe(autoRes.body.jobId);

    // Revoke device and verify subsequent upload fails with 401
    await request(app.getHttpServer())
      .post(`/api/v1/devices/${deviceId}/revoke`)
      .set('Cookie', sessionCookie)
      .set('X-CSRF-Token', csrfToken)
      .expect(201);

    await request(app.getHttpServer())
      .post('/api/v1/uploads/automatic')
      .set('X-Device-Key', deviceKey)
      .attach('file', VALID_PNG, 'after_revoke.png')
      .expect(401);
  });
});
