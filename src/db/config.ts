export type SqlSslMode = 'disable' | 'require' | 'verify-full';

export interface DbConnectionConfig {
  host: string;
  port: number;
  database: string;
  user: string;
  password: string;
  ssl: false | { rejectUnauthorized: boolean };
  max: number;
  idleTimeoutMillis: number;
  connectionTimeoutMillis: number;
}

export class DatabaseConfigurationError extends Error {
  readonly code = 'DB_CONFIG_MISSING';

  constructor(message: string) {
    super(message);
    this.name = 'DatabaseConfigurationError';
  }
}

function isNonPlaceholder(value: string | undefined): value is string {
  if (!value) return false;
  const trimmed = value.trim();
  if (!trimmed) return false;
  const upper = trimmed.toUpperCase();
  return !upper.startsWith('MY_') && !upper.includes('CHANGE_ME');
}

export function isDatabaseConfigured(env: NodeJS.ProcessEnv = process.env): boolean {
  return (
    isNonPlaceholder(env.SQL_HOST) &&
    isNonPlaceholder(env.SQL_DB_NAME) &&
    isNonPlaceholder(env.SQL_USER) &&
    typeof env.SQL_PASSWORD === 'string' &&
    env.SQL_PASSWORD.length > 0
  );
}

export function getDbConnectionConfig(
  role: 'app' | 'admin' = 'app',
  env: NodeJS.ProcessEnv = process.env
): DbConnectionConfig {
  const host = env.SQL_HOST?.trim();
  const database = env.SQL_DB_NAME?.trim();
  const user =
    role === 'admin'
      ? env.SQL_ADMIN_USER?.trim() || env.SQL_USER?.trim()
      : env.SQL_USER?.trim();
  const password =
    role === 'admin'
      ? env.SQL_ADMIN_PASSWORD ?? env.SQL_PASSWORD
      : env.SQL_PASSWORD;

  if (!isNonPlaceholder(host) || !isNonPlaceholder(database) || !isNonPlaceholder(user) || !password) {
    throw new DatabaseConfigurationError(
      'PostgreSQL connection configuration is incomplete. Verify SQL_HOST, SQL_DB_NAME, SQL_USER, and SQL_PASSWORD.'
    );
  }

  const portRaw = Number(env.SQL_PORT || '5432');
  const port = Number.isInteger(portRaw) && portRaw > 0 && portRaw <= 65535 ? portRaw : 5432;

  const sslMode = (env.SQL_SSL_MODE?.trim().toLowerCase() || 'disable') as SqlSslMode;
  const ssl =
    sslMode === 'verify-full'
      ? { rejectUnauthorized: true }
      : sslMode === 'require'
        ? { rejectUnauthorized: false }
        : false;

  return {
    host,
    port,
    database,
    user,
    password,
    ssl,
    max: Number(env.SQL_POOL_MAX) || 10,
    idleTimeoutMillis: Number(env.SQL_IDLE_TIMEOUT_MS) || 30_000,
    connectionTimeoutMillis: Number(env.SQL_CONNECT_TIMEOUT_MS) || 5_000,
  };
}
