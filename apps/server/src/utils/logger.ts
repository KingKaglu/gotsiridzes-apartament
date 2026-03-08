type LogLevel = 'debug' | 'info' | 'warn' | 'error';

interface LogMeta {
  [key: string]: unknown;
}

export interface Logger {
  debug: (message: string, meta?: LogMeta) => void;
  info: (message: string, meta?: LogMeta) => void;
  warn: (message: string, meta?: LogMeta) => void;
  error: (message: string, meta?: LogMeta) => void;
}

function write(level: LogLevel, message: string, meta: LogMeta | undefined, pretty: boolean): void {
  if (pretty) {
    const suffix = meta ? ` ${JSON.stringify(meta)}` : '';
    console.log(`[${level.toUpperCase()}] ${message}${suffix}`);
    return;
  }

  const payload = {
    ts: new Date().toISOString(),
    level,
    message,
    ...(meta ?? {}),
  };
  console.log(JSON.stringify(payload));
}

export function createLogger(env: { NODE_ENV: string }): Logger {
  const pretty = env.NODE_ENV !== 'production';
  return {
    debug: (message, meta) => write('debug', message, meta, pretty),
    info: (message, meta) => write('info', message, meta, pretty),
    warn: (message, meta) => write('warn', message, meta, pretty),
    error: (message, meta) => write('error', message, meta, pretty),
  };
}
