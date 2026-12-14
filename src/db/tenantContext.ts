import type { Pool } from 'pg';
import { sanitizeDatabaseError, withDbClient, type DbExecutor } from './pool.ts';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export interface TenantExecutionContext {
  tenantId: string;
  userId?: string;
  isPlatformAdmin?: boolean;
  /** Enforces `SET LOCAL ROLE bunyan_app` inside the transaction when running RLS verification */
  enforceAppRole?: boolean;
}

export class InvalidTenantContextError extends Error {
  readonly code = 'INVALID_TENANT_CONTEXT';
  readonly statusCode = 400;

  constructor(message: string) {
    super(message);
    this.name = 'InvalidTenantContextError';
  }
}

export function assertValidUuid(value: string, label: string): string {
  const trimmed = value.trim();
  if (!UUID_REGEX.test(trimmed)) {
    throw new InvalidTenantContextError(`${label} must be a valid UUID.`);
  }
  return trimmed.toLowerCase();
}

/**
 * Executes a callback inside a PostgreSQL transaction with transaction-local
 * tenant context (`set_config(..., true)`), preventing tenant bleed across pooled connections.
 */
export async function withTenantContext<T>(
  executorOrPool: DbExecutor | Pool,
  context: TenantExecutionContext,
  fn: (tx: DbExecutor) => Promise<T>
): Promise<T> {
  const safeTenantId = assertValidUuid(context.tenantId, 'tenantId');
  const safeUserId = context.userId ? assertValidUuid(context.userId, 'userId') : '';
  const isPlatformAdmin = context.isPlatformAdmin === true ? 'true' : 'false';

  return withDbClient(executorOrPool, async (client) => {
    try {
      await client.query('BEGIN');
      if (context.enforceAppRole) {
        await client.query('SET LOCAL ROLE bunyan_app');
      }
      await client.query("SELECT set_config('app.current_tenant_id', $1, true)", [safeTenantId]);
      await client.query("SELECT set_config('app.current_user_id', $1, true)", [safeUserId]);
      await client.query("SELECT set_config('app.is_platform_admin', $1, true)", [isPlatformAdmin]);

      const result = await fn(client);
      await client.query('COMMIT');
      return result;
    } catch (err) {
      try {
        await client.query('ROLLBACK');
      } catch {
        // Ignore rollback failure when underlying socket already closed
      }
      throw sanitizeDatabaseError(err);
    }
  });
}

/**
 * Runs a query inside a transaction as `bunyan_app` WITHOUT setting `app.current_tenant_id`,
 * useful for verifying fail-closed RLS behavior.
 */
export async function withEmptyTenantContext<T>(
  executorOrPool: DbExecutor | Pool,
  fn: (tx: DbExecutor) => Promise<T>,
  enforceAppRole = true
): Promise<T> {
  return withDbClient(executorOrPool, async (client) => {
    try {
      await client.query('BEGIN');
      if (enforceAppRole) {
        await client.query('SET LOCAL ROLE bunyan_app');
      }
      await client.query("SELECT set_config('app.current_tenant_id', '', true)");
      await client.query("SELECT set_config('app.current_user_id', '', true)");
      await client.query("SELECT set_config('app.is_platform_admin', 'false', true)");
      const result = await fn(client);
      await client.query('COMMIT');
      return result;
    } catch (err) {
      try {
        await client.query('ROLLBACK');
      } catch {
        // Ignore rollback error
      }
      throw sanitizeDatabaseError(err);
    }
  });
}
