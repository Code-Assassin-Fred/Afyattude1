import { Injectable, OnModuleDestroy } from '@nestjs/common';
import { Redis } from 'ioredis';

interface MemoryCacheEntry {
  value: string;
  expiresAtMs: number;
}

/**
 * Redis cache adapter with automatic in-memory TTL Map fallback when `REDIS_URL` is unset.
 */
@Injectable()
export class CacheService implements OnModuleDestroy {
  private redis: Redis | null = null;
  private readonly memory = new Map<string, MemoryCacheEntry>();

  constructor(redisUrl = process.env.REDIS_URL) {
    if (redisUrl) {
      this.redis = new Redis(redisUrl, {
        lazyConnect: true,
        maxRetriesPerRequest: 2,
      });
    }
  }

  async get<T = unknown>(key: string): Promise<T | null> {
    if (this.redis) {
      try {
        if (this.redis.status === 'wait') {
          await this.redis.connect();
        }
        const raw = await this.redis.get(key);
        return raw ? (JSON.parse(raw) as T) : null;
      } catch {
        // Fallback to in-memory cache if Redis is unavailable in local dev
      }
    }

    const entry = this.memory.get(key);
    if (!entry) {
      return null;
    }
    if (Date.now() > entry.expiresAtMs) {
      this.memory.delete(key);
      return null;
    }
    return JSON.parse(entry.value) as T;
  }

  async set(key: string, value: unknown, ttlSeconds = 3600): Promise<void> {
    const serialized = JSON.stringify(value);
    if (this.redis) {
      try {
        if (this.redis.status === 'wait') {
          await this.redis.connect();
        }
        await this.redis.set(key, serialized, 'EX', ttlSeconds);
        return;
      } catch {
        // Fallback to in-memory cache
      }
    }

    this.memory.set(key, {
      value: serialized,
      expiresAtMs: Date.now() + ttlSeconds * 1000,
    });
  }

  async del(key: string): Promise<void> {
    if (this.redis) {
      try {
        if (this.redis.status === 'wait') {
          await this.redis.connect();
        }
        await this.redis.del(key);
      } catch {
        // ignore
      }
    }
    this.memory.delete(key);
  }

  async onModuleDestroy(): Promise<void> {
    if (this.redis) {
      await this.redis.quit().catch(() => undefined);
      this.redis = null;
    }
    this.memory.clear();
  }
}
