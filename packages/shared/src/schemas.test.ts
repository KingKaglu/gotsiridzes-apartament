import { describe, expect, it } from 'vitest';
import { joinTableSchema } from './schemas.js';

describe('schemas', () => {
  it('accepts join table payload with optional reconnect token', () => {
    const withToken = joinTableSchema.safeParse({
      tableCode: 'ABC123',
      displayName: 'Alice',
      reconnectToken: 'token-1234567890',
    });
    expect(withToken.success).toBe(true);

    const withoutToken = joinTableSchema.safeParse({
      tableCode: 'ABC123',
      displayName: 'Bob',
    });
    expect(withoutToken.success).toBe(true);
  });

  it('rejects short reconnect token payloads', () => {
    const result = joinTableSchema.safeParse({
      tableCode: 'ABC123',
      displayName: 'Alice',
      reconnectToken: 'short',
    });
    expect(result.success).toBe(false);
  });
});


