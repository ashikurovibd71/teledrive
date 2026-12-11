import { Controller, Get, HttpStatus, Res } from '@nestjs/common';
import type { Response } from 'express';
import { PrismaService } from '../../common/prisma/prisma.module';
import { RedisService } from '../../common/redis/redis.module';

@Controller('health')
export class HealthController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
  ) {}

  @Get()
  async check(@Res() res: Response) {
    let dbOk = false;
    let redisOk = false;

    try {
      await Promise.race([
        this.prisma.$queryRaw`SELECT 1`,
        new Promise((_, reject) =>
          setTimeout(() => reject(new Error('DB health timeout')), 2000),
        ),
      ]);
      dbOk = true;
    } catch {
      dbOk = false;
    }

    try {
      if (this.redis.client.status === 'ready') {
        const pong = await Promise.race([
          this.redis.client.ping(),
          new Promise<string>((_, reject) =>
            setTimeout(() => reject(new Error('Redis health timeout')), 1500),
          ),
        ]);
        redisOk = pong === 'PONG';
      }
    } catch {
      redisOk = false;
    }

    const healthy = dbOk && redisOk;
    return res
      .status(healthy ? HttpStatus.OK : HttpStatus.SERVICE_UNAVAILABLE)
      .json({
        status: healthy ? 'ok' : 'degraded',
        timestamp: new Date().toISOString(),
        services: {
          database: dbOk ? 'up' : 'down',
          redis: redisOk ? 'up' : 'down',
        },
      });
  }
}
