import { describe, expect, it } from 'vitest';
import { chatMessageSchema, joinTableSchema } from './schemas.js';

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

  it('accepts bounded chat payloads and rejects empty text', () => {
    const valid = chatMessageSchema.safeParse({
      tableId: '8f46bd04-8fd9-42ea-9478-61d13d0f72ca',
      text: 'gl hf',
    });
    expect(valid.success).toBe(true);

    const empty = chatMessageSchema.safeParse({
      tableId: '8f46bd04-8fd9-42ea-9478-61d13d0f72ca',
      text: '   ',
    });
    expect(empty.success).toBe(false);

    const tooLong = chatMessageSchema.safeParse({
      tableId: '8f46bd04-8fd9-42ea-9478-61d13d0f72ca',
      text: 'a'.repeat(241),
    });
    expect(tooLong.success).toBe(false);
  });
});


