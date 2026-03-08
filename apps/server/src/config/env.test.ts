import { describe, expect, it } from 'vitest';
import { loadEnv } from './env.js';

describe('loadEnv', () => {
  it('rejects default session secret in production', () => {
    const oldEnv = process.env;
    process.env = {
      ...oldEnv,
      NODE_ENV: 'production',
      SESSION_SECRET: 'change-me-in-production',
      DATABASE_URL: 'postgresql://postgres:postgres@localhost:5432/poker',
      CORS_ORIGIN: 'http://localhost:5173',
      PORT: '4000',
    };
    expect(() => loadEnv()).toThrowError(/SESSION_SECRET/);
    process.env = oldEnv;
  });
});

