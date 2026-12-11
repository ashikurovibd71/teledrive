import { Global, Injectable, Logger, Module, OnModuleDestroy } from '@nestjs/common';
import Redis from 'ioredis';
import { loadConfig } from '../config/env.config';

@Injectable()
export class RedisService implements OnModuleDestroy {
  private readonly logger = new Logger(RedisService.name);
  public readonly client: Redis;
  private lastErrorLoggedAt = 0;

  constructor() {
    const cfg = loadConfig();
    this.client = new Redis({
      host: cfg.redisHost,
      port: cfg.redisPort,
      password: cfg.redisPassword,
      maxRetriesPerRequest: null,
      enableReadyCheck: true,
      retryStrategy: (times) => Math.min(times * 500, 5000),
    });

    this.client.on('error', (err) => {
      const now = Date.now();
      if (now - this.lastErrorLoggedAt > 10_000) {
        this.lastErrorLoggedAt = now;
        this.logger.warn(
          `Redis connection error (${cfg.redisHost}:${cfg.redisPort}): ${err.message || 'ECONNREFUSED'}`,
        );
      }
    });
  }

  getBullConnectionOptions() {
    const cfg = loadConfig();
    return {
      host: cfg.redisHost,
      port: cfg.redisPort,
      password: cfg.redisPassword,
      maxRetriesPerRequest: null,
      retryStrategy: (times: number) => Math.min(times * 500, 5000),
    };
  }

  async onModuleDestroy(): Promise<void> {
    if (this.client.status === 'ready') {
      await this.client.quit().catch(() => this.client.disconnect());
    } else {
      this.client.disconnect();
    }
  }
}

@Global()
@Module({
  providers: [RedisService],
  exports: [RedisService],
})
export class RedisModule {}
