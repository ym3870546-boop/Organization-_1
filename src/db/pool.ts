import { Pool, type PoolClient } from 'pg';
import {
  DatabaseConfigurationError,
  getDbConnectionConfig,
  isDatabaseConfigured,
} from './config.ts';

export interface QueryResultLike<T extends Record<string, unknown> = Record<string, unknown>> {
  rows: T[];
  rowCount: number | null;
}

export interface DbExecutor {
  query<T extends Record<string, unknown> = Record<string, unknown>>(
    sql: string,
    params?: unknown[]
  ): Promise<QueryResultLike<T>>;
}

export class DatabaseUnavailableError extends Error {
  readonly code = 'DATABASE_UNAVAILABLE';
  readonly statusCode = 503;

  constructor(message = 'PostgreSQL database is currently unavailable.') {
    super(message);
    this.name = 'DatabaseUnavailableError';
  }
}

export class DatabaseQueryError extends Error {
  readonly code: string;
  readonly statusCode: number;

  constructor(code = 'DATABASE_QUERY_ERROR', message = 'Database operation failed.', statusCode = 500) {
    super(message);
    this.name = 'DatabaseQueryError';
    this.code = code;
    this.statusCode = statusCode;
  }
}

let appPool: Pool | null = null;

export function sanitizeDatabaseError(err: unknown): Error {
  if (
    err instanceof DatabaseConfigurationError ||
    err instanceof DatabaseUnavailableError ||
    err instanceof DatabaseQueryError
  ) {
    return err;
  }

  // Preserve explicit application domain errors that do not carry raw PG driver internals
  if (
    err instanceof Error &&
    typeof (err as { code?: unknown }).code === 'string' &&
    typeof (err as { statusCode?: unknown }).statusCode === 'number' &&
    !(err as { severity?: unknown }).severity &&
    !(err as { routine?: unknown }).routine
  ) {
    return err;
  }

  const pgErr = err as { code?: string; message?: string; errno?: number } | null;
  const pgCode = pgErr?.code || '';
  const rawMsg = pgErr?.message || '';

  // Connection & network errors -> sanitized 503 without leaking credentials or host secrets
  if (
    pgCode === 'ECONNREFUSED' ||
    pgCode === 'ENOTFOUND' ||
    pgCode === 'ETIMEDOUT' ||
    pgCode === 'ECONNRESET' ||
    pgCode === '57P03' ||
    pgCode === '08001' ||
    pgCode === '08006' ||
    /ECONNREFUSED|ENOTFOUND|ETIMEDOUT|Connection terminated/i.test(rawMsg)
  ) {
    return new DatabaseUnavailableError(
      'Unable to establish PostgreSQL connection. Check database instance availability and network configuration.'
    );
  }

  if (pgCode === '28P01' || pgCode === '28000') {
    return new DatabaseUnavailableError(
      'PostgreSQL authentication rejected. Verify configured service credentials.'
    );
  }

  if (pgCode === '42501') {
    return new DatabaseQueryError(
      'RLS_OR_PERMISSION_DENIED',
      'Database access denied by Row-Level Security or privilege policy.',
      403
    );
  }

  if (pgCode === '23505') {
    return new DatabaseQueryError('DUPLICATE_RECORD', 'Record already exists.', 409);
  }

  if (pgCode === '23503') {
    return new DatabaseQueryError('FOREIGN_KEY_VIOLATION', 'Referenced record does not exist or is protected.', 409);
  }

  if (pgCode === '23514') {
    return new DatabaseQueryError('CHECK_CONSTRAINT_VIOLATION', 'Submitted data violated database integrity constraint.', 400);
  }

  return new DatabaseQueryError(
    pgCode ? `PG_${pgCode}` : 'DATABASE_QUERY_ERROR',
    'Database query failed safely.',
    500
  );
}

export function getDbPool(): Pool {
  if (!appPool) {
    const cfg = getDbConnectionConfig('app');
    appPool = new Pool({
      host: cfg.host,
      port: cfg.port,
      database: cfg.database,
      user: cfg.user,
      password: cfg.password,
      ssl: cfg.ssl,
      max: cfg.max,
      idleTimeoutMillis: cfg.idleTimeoutMillis,
      connectionTimeoutMillis: cfg.connectionTimeoutMillis,
    });
    appPool.on('error', (err) => {
      const sanitized = sanitizeDatabaseError(err);
      console.error('[BUNYAN DB POOL]', sanitized.message);
    });
  }
  return appPool;
}

export function getConfiguredDbPoolOrNull(): Pool | null {
  if (!isDatabaseConfigured()) return null;
  return getDbPool();
}

export async function closeDbPool(): Promise<void> {
  if (appPool) {
    const target = appPool;
    appPool = null;
    await target.end();
  }
}

export function isPoolLike(executor: DbExecutor | Pool): executor is Pool {
  return typeof (executor as Pool).connect === 'function';
}

export async function withDbClient<T>(
  executorOrPool: DbExecutor | Pool,
  fn: (client: DbExecutor) => Promise<T>
): Promise<T> {
  if (isPoolLike(executorOrPool)) {
    let client: PoolClient;
    try {
      client = await executorOrPool.connect();
    } catch (err) {
      throw sanitizeDatabaseError(err);
    }
    try {
      return await fn(client);
    } finally {
      client.release();
    }
  }
  return fn(executorOrPool);
}
