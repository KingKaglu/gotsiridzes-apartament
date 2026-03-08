import { createClient } from 'redis';
import type { Server } from 'socket.io';
import { createAdapter } from '@socket.io/redis-adapter';

export async function configureRedisAdapter(
  io: Server,
  redisUrl?: string,
): Promise<boolean> {
  if (!redisUrl) {
    return false;
  }

  const pubClient = createClient({
    url: redisUrl,
    socket: {
      connectTimeout: 1000,
      reconnectStrategy: false,
    },
  });
  const subClient = pubClient.duplicate();

  try {
    await Promise.race([
      Promise.all([pubClient.connect(), subClient.connect()]),
      new Promise((_, reject) => setTimeout(() => reject(new Error('redis adapter timeout')), 1500)),
    ]);
    io.adapter(createAdapter(pubClient, subClient));
    return true;
  } catch {
    await Promise.allSettled([pubClient.quit(), subClient.quit()]);
    return false;
  }
}
