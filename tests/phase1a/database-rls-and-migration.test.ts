import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { PGlite } from '@electric-sql/pglite';
import { Pool } from 'pg';
import {
  DatabaseConfigurationError,
  getDbConnectionConfig,
  isDatabaseConfigured,
} from '../../src/db/config.ts';
import {
  rollbackMigration,
  runMigrationsUp,
  verifyFoundationSchema,
} from '../../src/db/migrator.ts';
import {
  DatabaseQueryError,
  DatabaseUnavailableError,
  type DbExecutor,
  withDbClient,
} from '../../src/db/pool.ts';
import {
  appendImmutableAuditLog,
  listCurrentTenantMembers,
} from '../../src/db/repositories/tenantSecurity.repository.ts';
import {
  InvalidTenantContextError,
  withEmptyTenantContext,
  withTenantContext,
} from '../../src/db/tenantContext.ts';
import { createPgLiteExecutor } from './pglite-helper.ts';

describe('Phase 1A PostgreSQL Foundation, RLS Policies & Migration Rollback', () => {
  let pglite: PGlite;
  let db: DbExecutor;

  const tenantAId = '11111111-1111-4111-8111-111111111111';
  const tenantBId = '22222222-2222-4222-8222-222222222222';
  const userAId = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
  const userBId = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';

  before(async () => {
    pglite = new PGlite();
    db = createPgLiteExecutor(pglite);
    const result = await runMigrationsUp(db);
    assert.deepEqual(result.applied, ['0001', '0002', '0003']);

    // Seed two isolated UAE tenants and users
    await db.query(
      `INSERT INTO tenants (id, slug, name, name_ar, country_code, currency_code, trn_number, baseline_reserve_aed)
       VALUES
         ($1, 'alpha-contracting', 'Alpha Contracting LLC', 'ألفا للمقاولات ذ.م.م', 'AE', 'AED', '100000000000001', 1500000.2500),
         ($2, 'beta-builders', 'Beta Builders LLC', 'بيتا للبناء ذ.م.م', 'AE', 'AED', '100000000000002', 2750000.5000)`,
      [tenantAId, tenantBId]
    );

    await db.query(
      `INSERT INTO users (id, firebase_uid, email, display_name, email_verified, is_platform_admin)
       VALUES
         ($1, 'fb-uid-a', 'lead.a@alpha.ae', 'Lead Engineer A', true, false),
         ($2, 'fb-uid-b', 'lead.b@beta.ae', 'Director B', true, false)`,
      [userAId, userBId]
    );

    await db.query(
      `INSERT INTO tenant_memberships (tenant_id, user_id, org_role, structural_role, approval_limit_aed, status)
       VALUES
         ($1, $3, 'admin', 'structural_engineer', 500000.0000, 'active'),
         ($2, $4, 'owner', 'project_manager', 2000000.0000, 'active')`,
      [tenantAId, tenantBId, userAId, userBId]
    );

    await appendImmutableAuditLog(db, {
      tenantId: tenantAId,
      actorUserId: userAId,
      actorFirebaseUid: 'fb-uid-a',
      action: 'TENANT_SEEDED',
      entityType: 'tenant',
      entityId: tenantAId,
      payload: { emirate: 'Sharjah' },
      enforceAppRole: true,
    });

    await appendImmutableAuditLog(db, {
      tenantId: tenantBId,
      actorUserId: userBId,
      actorFirebaseUid: 'fb-uid-b',
      action: 'TENANT_SEEDED',
      entityType: 'tenant',
      entityId: tenantBId,
      payload: { emirate: 'Dubai' },
      enforceAppRole: true,
    });
  });

  after(async () => {
    await pglite.close();
  });

  it('Verifies schema tables, NUMERIC(18,4) monetary precision, UAE TRN constraint, and forced RLS', async () => {
    const schema = await verifyFoundationSchema(db);
    assert.equal(schema.migrationsTablePresent, true);
    assert.deepEqual(schema.appliedVersions, ['0001', '0002', '0003']);
    assert.equal(schema.missingTables.length, 0);
    assert.deepEqual(schema.rlsEnabledTables.sort(), [
      'immutable_audit_logs',
      'tenant_memberships',
      'tenants',
      'users',
    ]);

    const cols = await db.query<{
      table_name: string;
      column_name: string;
      data_type: string;
      numeric_precision: number;
      numeric_scale: number;
    }>(
      `SELECT table_name, column_name, data_type, numeric_precision, numeric_scale
       FROM information_schema.columns
       WHERE table_schema = 'public'
         AND (
           (table_name = 'tenants' AND column_name = 'baseline_reserve_aed') OR
           (table_name = 'tenant_memberships' AND column_name = 'approval_limit_aed')
         )
       ORDER BY table_name`
    );
    assert.equal(cols.rows.length, 2);
    for (const col of cols.rows) {
      assert.equal(col.data_type, 'numeric');
      assert.equal(col.numeric_precision, 18);
      assert.equal(col.numeric_scale, 4);
    }

    // Invalid UAE 15-digit TRN format rejected by CHECK constraint
    await assert.rejects(
      () =>
        db.query(
          `INSERT INTO tenants (slug, name, trn_number) VALUES ('bad-trn', 'Bad TRN Co', '12345')`
        ),
      /check constraint|trn_number/i
    );
  });

  it('Enforces fail-closed PostgreSQL RLS across Tenant A and Tenant B under non-superuser bunyan_app role', async () => {
    // Missing tenant context yields 0 rows across all tenant-scoped tables
    await withEmptyTenantContext(db, async (tx) => {
      const tenants = await tx.query('SELECT id FROM tenants');
      const memberships = await tx.query('SELECT id FROM tenant_memberships');
      const audits = await tx.query('SELECT id FROM immutable_audit_logs');
      assert.equal(tenants.rows.length, 0);
      assert.equal(memberships.rows.length, 0);
      assert.equal(audits.rows.length, 0);
    });

    // Tenant A sees ONLY Tenant A data
    const membersA = await listCurrentTenantMembers(db, {
      tenantId: tenantAId,
      userId: userAId,
      enforceAppRole: true,
    });
    assert.equal(membersA.length, 1);
    assert.equal(membersA[0].tenantId, tenantAId);
    assert.equal(membersA[0].email, 'lead.a@alpha.ae');

    await withTenantContext(
      db,
      { tenantId: tenantAId, userId: userAId, enforceAppRole: true },
      async (tx) => {
        const crossTenantAudit = await tx.query(
          'SELECT id FROM immutable_audit_logs WHERE tenant_id = $1',
          [tenantBId]
        );
        assert.equal(crossTenantAudit.rows.length, 0);

        const crossTenantRows = await tx.query('SELECT id FROM tenants');
        assert.equal(crossTenantRows.rows.length, 1);
        assert.equal(crossTenantRows.rows[0].id, tenantAId);
      }
    );

    // Tenant A attempting cross-tenant INSERT into Tenant B fails with RLS error (42501)
    await assert.rejects(
      () =>
        withTenantContext(
          db,
          { tenantId: tenantAId, userId: userAId, enforceAppRole: true },
          async (tx) => {
            await tx.query(
              `INSERT INTO immutable_audit_logs (
                 tenant_id, actor_user_id, action, entity_type, entity_id, payload_sha256
               ) VALUES ($1, $2, 'CROSS_TENANT_TAMPER', 'tenant', $3, repeat('a', 64))`,
              [tenantBId, userAId, tenantBId]
            );
          }
        ),
      (err: unknown) =>
        err instanceof DatabaseQueryError && err.code === 'RLS_OR_PERMISSION_DENIED'
    );

    // Invalid UUID in tenant context rejected before SQL runs
    await assert.rejects(
      () => withTenantContext(db, { tenantId: 'not-a-uuid' }, async () => 'nope'),
      InvalidTenantContextError
    );
  });

  it('Enforces append-only immutability on immutable_audit_logs against UPDATE and DELETE', async () => {
    await assert.rejects(
      () =>
        withTenantContext(
          db,
          { tenantId: tenantAId, userId: userAId, enforceAppRole: true },
          async (tx) => {
            await tx.query("UPDATE immutable_audit_logs SET action = 'TAMPERED'");
          }
        ),
      (err: unknown) =>
        err instanceof DatabaseQueryError && err.code === 'RLS_OR_PERMISSION_DENIED'
    );

    await assert.rejects(
      () =>
        withTenantContext(
          db,
          { tenantId: tenantAId, userId: userAId, enforceAppRole: true },
          async (tx) => {
            await tx.query('DELETE FROM immutable_audit_logs');
          }
        ),
      (err: unknown) =>
        err instanceof DatabaseQueryError && err.code === 'RLS_OR_PERMISSION_DENIED'
    );
  });

  it('Executes clean migration rollback (down) and idempotent re-application (up)', async () => {
    // Idempotent re-run when already applied skips cleanly
    const rerun = await runMigrationsUp(db);
    assert.deepEqual(rerun.applied, []);
    assert.deepEqual(rerun.skipped, ['0001', '0002', '0003']);

    // Rollback 0003 then 0002 then 0001 removes all subledger, accounting & foundation tables cleanly
    const rolledBack0003 = await rollbackMigration(db, '0003');
    assert.equal(rolledBack0003, true);
    const rolledBack0002 = await rollbackMigration(db, '0002');
    assert.equal(rolledBack0002, true);
    const rolledBack = await rollbackMigration(db, '0001');
    assert.equal(rolledBack, true);

    const afterDown = await verifyFoundationSchema(db);
    assert.deepEqual(afterDown.appliedVersions, []);
    assert.equal(afterDown.tablesPresent.length, 0);
    assert.equal(afterDown.missingTables.length, 4);

    // Re-apply 0001, 0002, and 0003 cleanly
    const reup = await runMigrationsUp(db);
    assert.deepEqual(reup.applied, ['0001', '0002', '0003']);
    const afterReup = await verifyFoundationSchema(db);
    assert.equal(afterReup.missingTables.length, 0);
    assert.equal(afterReup.rlsEnabledTables.length, 4);
  });

  it('Handles missing env config and unreachable database connections safely without leaking credentials', async () => {
    assert.equal(isDatabaseConfigured({}), false);
    assert.throws(() => getDbConnectionConfig('app', {}), DatabaseConfigurationError);

    const secretMarker = 'SuperSecretTestPass123!';
    const unreachablePool = new Pool({
      host: '127.0.0.1',
      port: 59999,
      database: 'bunyan_nonexistent',
      user: 'bunyan_app',
      password: secretMarker,
      connectionTimeoutMillis: 500,
    });

    try {
      await assert.rejects(
        () => withDbClient(unreachablePool, async (client) => client.query('SELECT 1')),
        (err: unknown) => {
          assert.ok(err instanceof DatabaseUnavailableError);
          assert.equal(err.statusCode, 503);
          assert.equal(err.message.includes(secretMarker), false);
          return true;
        }
      );
    } finally {
      await unreachablePool.end();
    }
  });
});
