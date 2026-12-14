import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Pool } from 'pg';
import { sanitizeDatabaseError, withDbClient, type DbExecutor } from './pool.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DEFAULT_MIGRATIONS_DIR = path.resolve(__dirname, 'migrations');

export interface MigrationRecord {
  version: string;
  name: string;
  checksum_sha256: string;
  applied_at?: string;
}

export interface MigrationRunSummary {
  applied: string[];
  skipped: string[];
}

export interface SchemaVerificationResult {
  migrationsTablePresent: boolean;
  appliedVersions: string[];
  tablesPresent: string[];
  rlsEnabledTables: string[];
  missingTables: string[];
}

const REQUIRED_FOUNDATION_TABLES = [
  'tenants',
  'users',
  'tenant_memberships',
  'immutable_audit_logs',
];

function sha256Hex(content: string): string {
  return crypto.createHash('sha256').update(content, 'utf8').digest('hex');
}

export async function ensureMigrationsTable(executorOrPool: DbExecutor | Pool): Promise<void> {
  await withDbClient(executorOrPool, async (client) => {
    try {
      await client.query(`
        CREATE TABLE IF NOT EXISTS schema_migrations (
          version TEXT PRIMARY KEY,
          name TEXT NOT NULL,
          checksum_sha256 TEXT NOT NULL,
          applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );
      `);
    } catch (err) {
      throw sanitizeDatabaseError(err);
    }
  });
}

export function listMigrationFiles(migrationsDir = DEFAULT_MIGRATIONS_DIR): Array<{
  version: string;
  name: string;
  upPath: string;
  downPath: string;
}> {
  if (!fs.existsSync(migrationsDir)) return [];
  const entries = fs.readdirSync(migrationsDir);
  const upFiles = entries
    .filter((f) => /^\d{4}_.+\.sql$/.test(f) && !f.endsWith('.down.sql'))
    .sort();

  return upFiles.map((fileName) => {
    const version = fileName.slice(0, 4);
    const name = fileName.replace(/\.sql$/, '');
    const upPath = path.join(migrationsDir, fileName);
    const downPath = path.join(migrationsDir, `${name}.down.sql`);
    return { version, name, upPath, downPath };
  });
}

export async function getAppliedMigrations(executorOrPool: DbExecutor | Pool): Promise<MigrationRecord[]> {
  await ensureMigrationsTable(executorOrPool);
  return withDbClient(executorOrPool, async (client) => {
    const res = await client.query<{
      version: string;
      name: string;
      checksum_sha256: string;
      applied_at: string;
    }>('SELECT version, name, checksum_sha256, applied_at::text FROM schema_migrations ORDER BY version ASC');
    return res.rows;
  });
}

export async function runMigrationsUp(
  executorOrPool: DbExecutor | Pool,
  migrationsDir = DEFAULT_MIGRATIONS_DIR
): Promise<MigrationRunSummary> {
  await ensureMigrationsTable(executorOrPool);
  const files = listMigrationFiles(migrationsDir);
  const appliedRecords = await getAppliedMigrations(executorOrPool);
  const appliedMap = new Map(appliedRecords.map((r) => [r.version, r]));

  const applied: string[] = [];
  const skipped: string[] = [];

  for (const mig of files) {
    const sql = fs.readFileSync(mig.upPath, 'utf8');
    const checksum = sha256Hex(sql);
    const existing = appliedMap.get(mig.version);

    if (existing) {
      if (existing.checksum_sha256 !== checksum) {
        throw new Error(
          `Migration checksum mismatch for version ${mig.version} (${mig.name}). Refusing to mutate applied history.`
        );
      }
      skipped.push(mig.version);
      continue;
    }

    await withDbClient(executorOrPool, async (client) => {
      try {
        await client.query('BEGIN');
        await client.query(sql);
        await client.query(
          'INSERT INTO schema_migrations (version, name, checksum_sha256) VALUES ($1, $2, $3)',
          [mig.version, mig.name, checksum]
        );
        await client.query('COMMIT');
      } catch (err) {
        try {
          await client.query('ROLLBACK');
        } catch {
          // ignore
        }
        throw sanitizeDatabaseError(err);
      }
    });

    applied.push(mig.version);
  }

  return { applied, skipped };
}

export async function rollbackMigration(
  executorOrPool: DbExecutor | Pool,
  version: string,
  migrationsDir = DEFAULT_MIGRATIONS_DIR
): Promise<boolean> {
  await ensureMigrationsTable(executorOrPool);
  const files = listMigrationFiles(migrationsDir);
  const target = files.find((f) => f.version === version);
  if (!target) {
    throw new Error(`Migration version ${version} not found.`);
  }
  if (!fs.existsSync(target.downPath)) {
    throw new Error(`Rollback SQL file missing for migration version ${version}.`);
  }

  const appliedRecords = await getAppliedMigrations(executorOrPool);
  if (!appliedRecords.some((r) => r.version === version)) {
    return false;
  }

  const downSql = fs.readFileSync(target.downPath, 'utf8');
  await withDbClient(executorOrPool, async (client) => {
    try {
      await client.query('BEGIN');
      await client.query(downSql);
      await client.query('DELETE FROM schema_migrations WHERE version = $1', [version]);
      await client.query('COMMIT');
    } catch (err) {
      try {
        await client.query('ROLLBACK');
      } catch {
        // ignore
      }
      throw sanitizeDatabaseError(err);
    }
  });

  return true;
}

export async function verifyFoundationSchema(
  executorOrPool: DbExecutor | Pool
): Promise<SchemaVerificationResult> {
  return withDbClient(executorOrPool, async (client) => {
    const migTableRes = await client.query<{ exists: boolean }>(
      `SELECT to_regclass('public.schema_migrations') IS NOT NULL AS exists`
    );
    const migrationsTablePresent = Boolean(migTableRes.rows[0]?.exists);

    let appliedVersions: string[] = [];
    if (migrationsTablePresent) {
      const verRes = await client.query<{ version: string }>(
        'SELECT version FROM schema_migrations ORDER BY version ASC'
      );
      appliedVersions = verRes.rows.map((r) => r.version);
    }

    const tablesRes = await client.query<{ relname: string; relrowsecurity: boolean }>(
      `SELECT c.relname, c.relrowsecurity
       FROM pg_class c
       JOIN pg_namespace n ON n.oid = c.relnamespace
       WHERE n.nspname = 'public'
         AND c.relkind = 'r'
         AND c.relname = ANY($1::text[])
       ORDER BY c.relname ASC`,
      [REQUIRED_FOUNDATION_TABLES]
    );

    const tablesPresent = tablesRes.rows.map((r) => r.relname);
    const rlsEnabledTables = tablesRes.rows.filter((r) => r.relrowsecurity).map((r) => r.relname);
    const missingTables = REQUIRED_FOUNDATION_TABLES.filter((t) => !tablesPresent.includes(t));

    return {
      migrationsTablePresent,
      appliedVersions,
      tablesPresent,
      rlsEnabledTables,
      missingTables,
    };
  });
}

const REQUIRED_ACCOUNTING_TABLES = [
  'chart_of_accounts',
  'fiscal_periods',
  'journal_sequences',
  'journal_entries',
  'journal_lines',
  'general_ledger_postings',
];

export interface AccountingSchemaVerificationResult extends SchemaVerificationResult {
  rlsForcedTables: string[];
}

export async function verifyAccountingSchema(
  executorOrPool: DbExecutor | Pool
): Promise<AccountingSchemaVerificationResult> {
  return withDbClient(executorOrPool, async (client) => {
    const migTableRes = await client.query<{ exists: boolean }>(
      `SELECT to_regclass('public.schema_migrations') IS NOT NULL AS exists`
    );
    const migrationsTablePresent = Boolean(migTableRes.rows[0]?.exists);

    let appliedVersions: string[] = [];
    if (migrationsTablePresent) {
      const verRes = await client.query<{ version: string }>(
        'SELECT version FROM schema_migrations ORDER BY version ASC'
      );
      appliedVersions = verRes.rows.map((r) => r.version);
    }

    const tablesRes = await client.query<{
      relname: string;
      relrowsecurity: boolean;
      relforcerowsecurity: boolean;
    }>(
      `SELECT c.relname, c.relrowsecurity, c.relforcerowsecurity
       FROM pg_class c
       JOIN pg_namespace n ON n.oid = c.relnamespace
       WHERE n.nspname = 'public'
         AND c.relkind = 'r'
         AND c.relname = ANY($1::text[])
       ORDER BY c.relname ASC`,
      [REQUIRED_ACCOUNTING_TABLES]
    );

    const tablesPresent = tablesRes.rows.map((r) => r.relname);
    const rlsEnabledTables = tablesRes.rows.filter((r) => r.relrowsecurity).map((r) => r.relname);
    const rlsForcedTables = tablesRes.rows.filter((r) => r.relforcerowsecurity).map((r) => r.relname);
    const missingTables = REQUIRED_ACCOUNTING_TABLES.filter((t) => !tablesPresent.includes(t));

    return {
      migrationsTablePresent,
      appliedVersions,
      tablesPresent,
      rlsEnabledTables,
      rlsForcedTables,
      missingTables,
    };
  });
}

const REQUIRED_SUBLEDGER_TABLES = [
  'counterparties',
  'ar_invoices',
  'ap_bills',
  'subledger_payments',
  'payment_allocations',
  'bank_statement_lines',
];

export async function verifySubledgerSchema(
  executorOrPool: DbExecutor | Pool
): Promise<AccountingSchemaVerificationResult> {
  return withDbClient(executorOrPool, async (client) => {
    const migTableRes = await client.query<{ exists: boolean }>(
      `SELECT to_regclass('public.schema_migrations') IS NOT NULL AS exists`
    );
    const migrationsTablePresent = Boolean(migTableRes.rows[0]?.exists);

    let appliedVersions: string[] = [];
    if (migrationsTablePresent) {
      const verRes = await client.query<{ version: string }>(
        'SELECT version FROM schema_migrations ORDER BY version ASC'
      );
      appliedVersions = verRes.rows.map((r) => r.version);
    }

    const tablesRes = await client.query<{
      relname: string;
      relrowsecurity: boolean;
      relforcerowsecurity: boolean;
    }>(
      `SELECT c.relname, c.relrowsecurity, c.relforcerowsecurity
       FROM pg_class c
       JOIN pg_namespace n ON n.oid = c.relnamespace
       WHERE n.nspname = 'public'
         AND c.relkind = 'r'
         AND c.relname = ANY($1::text[])
       ORDER BY c.relname ASC`,
      [REQUIRED_SUBLEDGER_TABLES]
    );

    const tablesPresent = tablesRes.rows.map((r) => r.relname);
    const rlsEnabledTables = tablesRes.rows.filter((r) => r.relrowsecurity).map((r) => r.relname);
    const rlsForcedTables = tablesRes.rows.filter((r) => r.relforcerowsecurity).map((r) => r.relname);
    const missingTables = REQUIRED_SUBLEDGER_TABLES.filter((t) => !tablesPresent.includes(t));

    return {
      migrationsTablePresent,
      appliedVersions,
      tablesPresent,
      rlsEnabledTables,
      rlsForcedTables,
      missingTables,
    };
  });
}
