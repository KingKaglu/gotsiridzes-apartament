import { Redis } from 'ioredis';

interface PersistedSession {
  userId: string;
  displayName: string;
}

export class SessionStore {
  private readonly redis: Redis | null;
  private readonly memory = new Map<string, PersistedSession>();

  constructor(redisUrl?: string) {
    this.redis = redisUrl ? new Redis(redisUrl, { lazyConnect: true }) : null;
    if (this.redis) {
      this.redis.connect().catch(() => {
        // Fall back to in-memory if redis is unavailable.
      });
    }
  }

  async set(sessionToken: string, value: PersistedSession, ttlSec = 60 * 60 * 24 * 7): Promise<void> {
    this.memory.set(sessionToken, value);
    if (this.redis) {
      await this.redis.set(`session:${sessionToken}`, JSON.stringify(value), 'EX', ttlSec);
    }
  }

  async get(sessionToken: string): Promise<PersistedSession | null> {
    if (this.redis) {
      const raw = await this.redis.get(`session:${sessionToken}`);
      if (raw) {
        return JSON.parse(raw) as PersistedSession;
      }
    }
    return this.memory.get(sessionToken) ?? null;
  }
}
