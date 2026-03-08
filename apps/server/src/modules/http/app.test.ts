import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createHttpApp } from './app.js';
import { TableRegistry } from '../../state/tableRegistry.js';

const historyReader = {
  getTableHistory: async (): Promise<unknown[]> => [],
};

describe('http app', () => {
  it('returns health status', async () => {
    const app = createHttpApp('http://localhost:5173', new TableRegistry(), historyReader);
    const response = await request(app).get('/health');

    expect(response.status).toBe(200);
    expect(response.body.ok).toBe(true);
  });

  it('returns 404 for unknown table history', async () => {
    const app = createHttpApp('http://localhost:5173', new TableRegistry(), historyReader);
    const response = await request(app).get('/api/tables/missing/history?tableCode=ABC123');

    expect(response.status).toBe(404);
  });

  it('returns hand history payload', async () => {
    const registry = new TableRegistry();
    const table = registry.createTable('u1', {
      name: 'Test',
      maxPlayers: 6,
      startingStack: 1000,
      smallBlind: 5,
      bigBlind: 10,
      actionTimeoutSec: 20,
      allowSpectators: false,
      allowRebuys: true,
      blindIncreaseSchedule: null,
    });
    const response = await request(createHttpApp('http://localhost:5173', registry, {
      getTableHistory: async () => [{ handId: 'h1', potTotal: 100 }],
    })).get(`/api/tables/${table.state.tableId}/history?tableCode=${table.state.tableCode}`);
    expect(response.status).toBe(200);
    expect(response.body.history).toHaveLength(1);
  });

  it('returns 403 on history without matching table code', async () => {
    const registry = new TableRegistry();
    const table = registry.createTable('u1', {
      name: 'Test',
      maxPlayers: 6,
      startingStack: 1000,
      smallBlind: 5,
      bigBlind: 10,
      actionTimeoutSec: 20,
      allowSpectators: false,
      allowRebuys: true,
      blindIncreaseSchedule: null,
    });
    const app = createHttpApp('http://localhost:5173', registry, historyReader);
    const response = await request(app).get(`/api/tables/${table.state.tableId}/history?tableCode=WRONG1`);

    expect(response.status).toBe(403);
  });

  it('sanitizes history errors in production mode', async () => {
    const oldNodeEnv = process.env.NODE_ENV;
    process.env.NODE_ENV = 'production';
    const registry = new TableRegistry();
    const table = registry.createTable('u1', {
      name: 'Test',
      maxPlayers: 6,
      startingStack: 1000,
      smallBlind: 5,
      bigBlind: 10,
      actionTimeoutSec: 20,
      allowSpectators: false,
      allowRebuys: true,
      blindIncreaseSchedule: null,
    });
    const app = createHttpApp('http://localhost:5173', registry, {
      getTableHistory: async () => {
        throw new Error('db blew up with internal detail');
      },
    });

    const response = await request(app).get(`/api/tables/${table.state.tableId}/history?tableCode=${table.state.tableCode}`);
    expect(response.status).toBe(500);
    expect(response.body.error).toBe('Failed to load hand history');
    process.env.NODE_ENV = oldNodeEnv;
  });

  it('returns 404 for removed reconnect preflight endpoint', async () => {
    const app = createHttpApp('http://localhost:5173', new TableRegistry(), historyReader);
    const response = await request(app).post('/api/tables/table-1/reconnect').send({ token: 'token-1234567890' });
    expect(response.status).toBe(404);
  });
});
