import { describe, expect, it } from 'vitest';
import { DatabasePersistence } from './databasePersistence.js';

describe('DatabasePersistence reconnect token fallback', () => {
  it('issues and consumes reconnect token in memory when db is unavailable', async () => {
    const persistence = new DatabasePersistence();
    const token = await persistence.issueReconnectToken('table-1', 'user-1', 60);
    expect(typeof token).toBe('string');
    if (!token) {
      throw new Error('token missing');
    }

    const consumed = await persistence.consumeReconnectToken(token, 'table-1');
    expect(consumed).toEqual({ userId: 'user-1' });

    const consumedAgain = await persistence.consumeReconnectToken(token, 'table-1');
    expect(consumedAgain).toBeNull();
  });

  it('rejects token consumed against wrong table', async () => {
    const persistence = new DatabasePersistence();
    const token = await persistence.issueReconnectToken('table-a', 'user-x', 60);
    expect(token).toBeTruthy();
    if (!token) {
      throw new Error('token missing');
    }
    const consumed = await persistence.consumeReconnectToken(token, 'table-b');
    expect(consumed).toBeNull();
  });
});

