import 'dotenv/config';
import http from 'node:http';
import { loadEnv } from './config/env.js';
import { createHttpApp } from './modules/http/app.js';
import { DatabasePersistence } from './modules/persistence/databasePersistence.js';
import { configureRedisAdapter } from './modules/socket/redisAdapter.js';
import { createSocketGateway } from './modules/socket/gateway.js';
import { TableRegistry } from './state/tableRegistry.js';
import { createLogger } from './utils/logger.js';

const env = loadEnv();
const logger = createLogger(env);
const tables = new TableRegistry();
const persistence = new DatabasePersistence();
await persistence.init();

const app = createHttpApp(env.CORS_ORIGIN, tables, persistence, logger);
const server = http.createServer(app);

const io = createSocketGateway(server, env.CORS_ORIGIN, tables, persistence, {
  isProduction: env.NODE_ENV === 'production',
});
const redisAdapterEnabled = await configureRedisAdapter(io, env.REDIS_URL);

server.listen(env.PORT, () => {
  logger.info('server_started', {
    port: env.PORT,
    persistenceEnabled: persistence.isEnabled(),
    redisAdapterEnabled,
    corsOrigin: env.CORS_ORIGIN,
  });
});
