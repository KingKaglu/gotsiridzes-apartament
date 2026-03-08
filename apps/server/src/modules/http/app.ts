import cors from 'cors';
import express from 'express';
import type { TableRegistry } from '../../state/tableRegistry.js';
import type { Logger } from '../../utils/logger.js';

export interface HistoryReader {
  getTableHistory: (tableId: string, limit?: number) => Promise<unknown[]>;
}

export function createHttpApp(
  corsOrigin: string,
  tables: TableRegistry,
  historyReader: HistoryReader,
  logger?: Logger,
): express.Express {
  const app = express();
  const allowedOrigins = corsOrigin
    .split(',')
    .map((origin) => origin.trim())
    .filter((origin) => origin.length > 0);
  const isProduction = process.env.NODE_ENV === 'production';

  const safeError = (message: string): string => {
    if (isProduction) {
      return message;
    }
    return message;
  };

  app.disable('x-powered-by');
  app.set('trust proxy', 1);
  app.use((req, res, next) => {
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
    res.setHeader('Cross-Origin-Resource-Policy', 'same-site');
    res.setHeader(
      'Content-Security-Policy',
      "default-src 'self'; base-uri 'self'; frame-ancestors 'none'; object-src 'none'",
    );
    next();
  });
  app.use(
    cors({
      origin(origin, callback) {
        if (!origin || allowedOrigins.includes(origin)) {
          callback(null, true);
          return;
        }
        callback(new Error('Origin not allowed'));
      },
      credentials: true,
    }),
  );
  app.use(express.json({ limit: '32kb' }));
  app.use((req, res, next) => {
    const startedAt = Date.now();
    res.on('finish', () => {
      logger?.info('http_request', {
        method: req.method,
        path: req.path,
        statusCode: res.statusCode,
        durationMs: Date.now() - startedAt,
      });
    });
    next();
  });

  app.get('/health', (_req, res) => {
    res.json({ ok: true, now: new Date().toISOString() });
  });

  app.get('/api/tables/:tableId/history', async (req, res) => {
    const table = tables.getById(req.params.tableId);
    if (!table) {
      res.status(404).json({ error: 'Table not found' });
      return;
    }
    const providedCode = typeof req.query.tableCode === 'string' ? req.query.tableCode.trim().toUpperCase() : '';
    if (!providedCode || providedCode !== table.state.tableCode) {
      res.status(403).json({ error: 'Table history is private' });
      return;
    }
    try {
      const history = await historyReader.getTableHistory(req.params.tableId, 30);
      res.json({ history });
    } catch (error) {
      logger?.error('history_read_failed', {
        tableId: req.params.tableId,
        error: error instanceof Error ? error.message : 'Unknown error',
      });
      res.status(500).json({ error: safeError('Failed to load hand history') });
    }
  });

  app.use((_req, res) => {
    res.status(404).json({ error: 'Not found' });
  });

  app.use((error: unknown, _req: express.Request, res: express.Response) => {
    logger?.error('unhandled_http_error', {
      error: error instanceof Error ? error.message : 'Unknown error',
    });
    res.status(500).json({
      error: isProduction ? 'Internal server error' : error instanceof Error ? error.message : 'Internal server error',
    });
  });

  return app;
}
