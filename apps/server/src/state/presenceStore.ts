import { Redis } from 'ioredis';

export class PresenceStore {
  private readonly redis: Redis | null;
  private readonly memory = new Map<string, Set<string>>();

  constructor(redisUrl?: string) {
    this.redis = redisUrl ? new Redis(redisUrl, { lazyConnect: true }) : null;
    if (this.redis) {
      this.redis.connect().catch(() => {
        // Fall back to in-memory if redis is unavailable.
      });
    }
  }

  async markOnline(tableId: string, userId: string): Promise<void> {
    const set = this.memory.get(tableId) ?? new Set<string>();
    set.add(userId);
    this.memory.set(tableId, set);

    if (this.redis) {
      await this.redis.sadd(`presence:${tableId}`, userId);
    }
  }

  async markOffline(tableId: string, userId: string): Promise<void> {
    const set = this.memory.get(tableId);
    if (set) {
      set.delete(userId);
    }

    if (this.redis) {
      await this.redis.srem(`presence:${tableId}`, userId);
    }
  }

  async listOnline(tableId: string): Promise<string[]> {
    if (this.redis) {
      return this.redis.smembers(`presence:${tableId}`);
    }

    return [...(this.memory.get(tableId) ?? new Set<string>())];
  }
}
