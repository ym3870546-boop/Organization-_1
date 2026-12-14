import assert from 'node:assert/strict';
import http from 'node:http';
import { after, before, describe, it } from 'node:test';
import { PGlite } from '@electric-sql/pglite';
import express from 'express';
import type { Pool, PoolClient } from 'pg';
import {
  rollbackMigration,
  runMigrationsUp,
  verifyAccountingSchema,
} from '../../src/db/migrator.ts';
import { DatabaseQueryError, type DbExecutor } from '../../src/db/pool.ts';
import { withEmptyTenantContext, withTenantContext } from '../../src/db/tenantContext.ts';
import {
  createCorsMiddleware,
  createSecurityHeadersMiddleware,
} from '../../src/middleware/security.middleware.ts';
import { UAE_STANDARD_CONSTRUCTION_COA } from '../../src/modules/accounting/constants/uaeStandardCoa.ts';
import { createAccountingRouter } from '../../src/modules/accounting/routes/accounting.routes.ts';
import {
  addDecimal4,
  divideAndRoundHalfUpScaled4,
  formatDecimal4,
  MonetaryPrecisionError,
  mulPercentDecimal4,
  parseDecimal4,
  subDecimal4,
  sumDecimal4,
} from '../../src/modules/accounting/utils/money.ts';

function createPgLitePoolAdapter(pg: PGlite): Pool {
  let lockChain: Promise<void> = Promise.resolve();

  const runSerializedQuery = async <T extends Record<string, unknown>>(
    sql: string,
    params?: unknown[]
  ) => {
    if (!params || params.length === 0) {
      const results = await pg.exec(sql);
      const last = results[results.length - 1];
      return {
        rows: ((last?.rows || []) as T[]),
        rowCount: last?.affectedRows ?? last?.rows?.length ?? 0,
      };
    }
    const res = await pg.query<T>(sql, params);
    return {
      rows: res.rows,
      rowCount: res.affectedRows ?? res.rows.length,
    };
  };

  return {
    async connect(): Promise<PoolClient> {
      let releaseLock!: () => void;
      const myTurn = lockChain;
      lockChain = new Promise<void>((resolve) => {
        releaseLock = resolve;
      });
      await myTurn;

      let released = false;
      return {
        query: runSerializedQuery as unknown as PoolClient['query'],
        release: () => {
          if (!released) {
            released = true;
            releaseLock();
          }
        },
      } as PoolClient;
    },
    async query<T extends Record<string, unknown>>(sql: string, params?: unknown[]) {
      let releaseLock!: () => void;
      const myTurn = lockChain;
      lockChain = new Promise<void>((resolve) => {
        releaseLock = resolve;
      });
      await myTurn;
      try {
        return await runSerializedQuery<T>(sql, params);
      } finally {
        releaseLock();
      }
    },
  } as unknown as Pool;
}

describe('Phase 1B Financial Core: Double-Entry Accounting Engine', () => {
  let pglite: PGlite;
  let dbPool: Pool;
  let server: http.Server;
  let baseUrl = '';

  const tenantAId = '11111111-1111-4111-8111-111111111111';
  const tenantBId = '22222222-2222-4222-8222-222222222222';
  const userAAccountantId = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1';
  const userAViewerId = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa2';
  const userBAccountantId = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb1';

  const coaByCodeA = new Map<string, string>();
  const coaByCodeB = new Map<string, string>();
  let janPeriodAId = '';
  let febPeriodAId = '';
  let janPeriodBId = '';
  let firstPostedJournalId = '';
  let concurrentJournal1Id = '';
  let concurrentJournal2Id = '';

  async function apiJson<T = unknown>(
    path: string,
    options: {
      method?: string;
      token?: string;
      tenantId?: string;
      body?: unknown;
    }
  ): Promise<{ status: number; json: { ok: boolean; data?: T; error?: { code: string; message: string } } }> {
    const headers: Record<string, string> = {};
    if (options.token) headers.authorization = `Bearer ${options.token}`;
    if (options.tenantId) headers['x-tenant-id'] = options.tenantId;
    if (options.body !== undefined) headers['content-type'] = 'application/json';

    const res = await fetch(`${baseUrl}${path}`, {
      method: options.method || 'GET',
      headers,
      body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
    });
    const json = (await res.json()) as { ok: boolean; data?: T; error?: { code: string; message: string } };
    return { status: res.status, json };
  }

  before(async () => {
    pglite = new PGlite();
    dbPool = createPgLitePoolAdapter(pglite);
    const mig = await runMigrationsUp(dbPool);
    assert.deepEqual(mig.applied, ['0001', '0002', '0003']);

    await dbPool.query(
      `INSERT INTO tenants (id, slug, name, name_ar, country_code, currency_code)
       VALUES
         ($1, 'al-bunyan-alpha', 'Alpha Builders UAE LLC', 'ألفا للبناء الإمارات ذ.م.م', 'AE', 'AED'),
         ($2, 'al-bunyan-beta', 'Beta Contracting LLC', 'بيتا للمقاولات ذ.م.م', 'AE', 'AED')`,
      [tenantAId, tenantBId]
    );

    await dbPool.query(
      `INSERT INTO users (id, firebase_uid, email, display_name, email_verified, is_platform_admin)
       VALUES
         ($1, 'fb-a-acc', 'accountant@alpha.ae', 'Accountant Alpha', true, false),
         ($2, 'fb-a-view', 'viewer@alpha.ae', 'Viewer Alpha', true, false),
         ($3, 'fb-b-acc', 'accountant@beta.ae', 'Accountant Beta', true, false)`,
      [userAAccountantId, userAViewerId, userBAccountantId]
    );

    await dbPool.query(
      `INSERT INTO tenant_memberships (tenant_id, user_id, org_role, structural_role, approval_limit_aed, status)
       VALUES
         ($1, $3, 'accountant', 'project_manager', 250000.0000, 'active'),
         ($1, $4, 'viewer', 'readonly_reviewer', 0.0000, 'active'),
         ($2, $5, 'accountant', 'project_manager', 250000.0000, 'active')`,
      [tenantAId, tenantBId, userAAccountantId, userAViewerId, userBAccountantId]
    );

    const verifyToken = async (token: string) => {
      if (token === 'token-a-acc') {
        return { uid: 'fb-a-acc', email: 'accountant@alpha.ae', emailVerified: true };
      }
      if (token === 'token-a-viewer') {
        return { uid: 'fb-a-view', email: 'viewer@alpha.ae', emailVerified: true };
      }
      if (token === 'token-b-acc') {
        return { uid: 'fb-b-acc', email: 'accountant@beta.ae', emailVerified: true };
      }
      throw new Error('Unauthorized token');
    };

    const app = express();
    app.use(createSecurityHeadersMiddleware());
    app.use(
      '/api',
      createCorsMiddleware({
        NODE_ENV: 'production',
        APP_URL: 'https://app.bunyan.ae',
      })
    );
    app.use(express.json({ limit: '2mb' }));
    app.use(
      '/api/v1/accounting',
      createAccountingRouter({
        verifyToken,
        dbExecutor: dbPool,
        enforceAppRole: true,
      })
    );

    await new Promise<void>((resolve) => {
      server = app.listen(0, '127.0.0.1', () => {
        const addr = server.address();
        if (addr && typeof addr === 'object') {
          baseUrl = `http://127.0.0.1:${addr.port}`;
        }
        resolve();
      });
    });
  });

  after(async () => {
    await new Promise<void>((resolve) => server.close(() => resolve()));
    await pglite.close();
  });

  it('Verifies PostgreSQL Phase 1B schema, NUMERIC(18,4) columns, and forced RLS', async () => {
    const schema = await verifyAccountingSchema(dbPool);
    assert.equal(schema.migrationsTablePresent, true);
    assert.deepEqual(schema.appliedVersions, ['0001', '0002', '0003']);
    assert.equal(schema.missingTables.length, 0);
    assert.deepEqual(schema.rlsEnabledTables.sort(), [
      'chart_of_accounts',
      'fiscal_periods',
      'general_ledger_postings',
      'journal_entries',
      'journal_lines',
      'journal_sequences',
    ]);
    assert.deepEqual(schema.rlsForcedTables.sort(), [
      'chart_of_accounts',
      'fiscal_periods',
      'general_ledger_postings',
      'journal_entries',
      'journal_lines',
      'journal_sequences',
    ]);

    const cols = await dbPool.query<{
      table_name: string;
      column_name: string;
      data_type: string;
      numeric_precision: number;
      numeric_scale: number;
    }>(
      `SELECT table_name, column_name, data_type, numeric_precision, numeric_scale
       FROM information_schema.columns
       WHERE table_schema = 'public'
         AND table_name IN ('journal_lines', 'general_ledger_postings')
         AND column_name IN ('debit_aed', 'credit_aed')`
    );
    assert.equal(cols.rows.length, 4);
    for (const col of cols.rows) {
      assert.equal(col.data_type, 'numeric');
      assert.equal(col.numeric_precision, 18);
      assert.equal(col.numeric_scale, 4);
    }
  });

  it('Uses exact fixed-point BigInt math without JavaScript floating-point drift', () => {
    // Classic IEEE-754 hazard: 0.1 + 0.2 === 0.30000000000000004 in JS floats
    assert.equal(addDecimal4('0.1', '0.2'), '0.3000');
    assert.equal(addDecimal4('100000000.1234', '0.8766'), '100000001.0000');
    assert.equal(subDecimal4('1000.0000', '999.9999'), '0.0001');
    assert.equal(
      sumDecimal4(['125000.3333', '74999.6667', '0.0001']),
      '200000.0001'
    );
    assert.equal(formatDecimal4(parseDecimal4('42.5')), '42.5000');

    // Negative decimal strings & formatting
    assert.equal(formatDecimal4(parseDecimal4('-10.5')), '-10.5000');
    assert.equal(subDecimal4('100.0000', '150.2500'), '-50.2500');
    assert.equal(addDecimal4('-10.2500', '10.2500'), '0.0000');
    assert.equal(formatDecimal4(parseDecimal4('-0.0000')), '0.0000');

    // Pure-BigInt deterministic half-away-from-zero rounding & VAT percentage math
    assert.equal(mulPercentDecimal4('100000.0000', '5'), '5000.0000');
    assert.equal(mulPercentDecimal4('10.0050', '5'), '0.5003');
    assert.equal(formatDecimal4(divideAndRoundHalfUpScaled4(100005n, 2n)), '5.0003');
    assert.equal(formatDecimal4(divideAndRoundHalfUpScaled4(-100005n, 2n)), '-5.0003');

    // Reject IEEE-754 numbers and malformed strings
    assert.throws(() => parseDecimal4(0.1), MonetaryPrecisionError);
    assert.throws(() => parseDecimal4('10.12345'), MonetaryPrecisionError);
    assert.throws(() => parseDecimal4(Number.POSITIVE_INFINITY), MonetaryPrecisionError);
    assert.throws(() => parseDecimal4('12.34abc'), MonetaryPrecisionError);
  });

  it('Initializes standard UAE Construction COA with zero fabricated opening balances & protects control accounts', async () => {
    // Viewer cannot initialize or mutate COA
    const viewerAttempt = await apiJson('/api/v1/accounting/coa/initialize-uae', {
      method: 'POST',
      token: 'token-a-viewer',
      tenantId: tenantAId,
    });
    assert.equal(viewerAttempt.status, 403);

    const initA = await apiJson<{ insertedCount: number; totalCount: number }>(
      '/api/v1/accounting/coa/initialize-uae',
      {
        method: 'POST',
        token: 'token-a-acc',
        tenantId: tenantAId,
      }
    );
    assert.equal(initA.status, 201);
    assert.equal(initA.json.data?.insertedCount, UAE_STANDARD_CONSTRUCTION_COA.length);
    assert.equal(initA.json.data?.totalCount, 57);

    // Idempotent repeat call inserts 0 duplicates
    const initA2 = await apiJson<{ insertedCount: number; totalCount: number }>(
      '/api/v1/accounting/coa/initialize-uae',
      {
        method: 'POST',
        token: 'token-a-acc',
        tenantId: tenantAId,
      }
    );
    assert.equal(initA2.status, 201);
    assert.equal(initA2.json.data?.insertedCount, 0);
    assert.equal(initA2.json.data?.totalCount, 57);

    // Initialize Tenant B COA as well
    const initB = await apiJson<{ insertedCount: number; totalCount: number }>(
      '/api/v1/accounting/coa/initialize-uae',
      {
        method: 'POST',
        token: 'token-b-acc',
        tenantId: tenantBId,
      }
    );
    assert.equal(initB.status, 201);
    assert.equal(initB.json.data?.totalCount, 57);

    const listA = await apiJson<Array<{ id: string; accountCode: string; isControl: boolean }>>(
      '/api/v1/accounting/coa',
      { token: 'token-a-acc', tenantId: tenantAId }
    );
    assert.equal(listA.status, 200);
    for (const acc of listA.json.data || []) {
      coaByCodeA.set(acc.accountCode, acc.id);
    }

    const listB = await apiJson<Array<{ id: string; accountCode: string }>>(
      '/api/v1/accounting/coa',
      { token: 'token-b-acc', tenantId: tenantBId }
    );
    for (const acc of listB.json.data || []) {
      coaByCodeB.set(acc.accountCode, acc.id);
    }

    // Never fabricate opening balances: Trial Balance must start empty / zero
    const emptyTb = await apiJson<{ accounts: unknown[]; totals: { totalDebitAed: string; totalCreditAed: string; isBalanced: boolean } }>(
      '/api/v1/accounting/trial-balance',
      { token: 'token-a-acc', tenantId: tenantAId }
    );
    assert.equal(emptyTb.status, 200);
    assert.equal(emptyTb.json.data?.accounts.length, 0);
    assert.equal(emptyTb.json.data?.totals.totalDebitAed, '0.0000');
    assert.equal(emptyTb.json.data?.totals.totalCreditAed, '0.0000');
    assert.equal(emptyTb.json.data?.totals.isBalanced, true);

    // Core control accounts cannot be deactivated
    const controlId = coaByCodeA.get('1020')!;
    const deactivateCtrl = await apiJson(`/api/v1/accounting/coa/${controlId}`, {
      method: 'PATCH',
      token: 'token-a-acc',
      tenantId: tenantAId,
      body: { isActive: false },
    });
    assert.equal(deactivateCtrl.status, 409);
    assert.equal(deactivateCtrl.json.error?.code, 'CONTROL_ACCOUNT_PROTECTED');

    // Create & toggle a custom account
    const customCreate = await apiJson<{ id: string; accountCode: string }>('/api/v1/accounting/coa', {
      method: 'POST',
      token: 'token-a-acc',
      tenantId: tenantAId,
      body: {
        accountCode: '5015',
        nameAr: 'تكلفة فحوصات الخرسانة والتربة',
        nameEn: 'Concrete & Soil Testing Costs',
        accountType: 'COGS',
        normalBalance: 'DEBIT',
        parentAccountId: coaByCodeA.get('5010')!,
      },
    });
    assert.equal(customCreate.status, 201);
    assert.equal(customCreate.json.data?.accountCode, '5015');
  });

  it('Creates non-overlapping fiscal periods and enforces period date overlap guards', async () => {
    const pJan = await apiJson<{ id: string; periodCode: string; status: string }>(
      '/api/v1/accounting/periods',
      {
        method: 'POST',
        token: 'token-a-acc',
        tenantId: tenantAId,
        body: {
          periodCode: '2026-01',
          nameAr: 'يناير 2026',
          nameEn: 'January 2026',
          startDate: '2026-01-01',
          endDate: '2026-01-31',
        },
      }
    );
    assert.equal(pJan.status, 201);
    assert.equal(pJan.json.data?.status, 'OPEN');
    janPeriodAId = pJan.json.data!.id;

    const pFeb = await apiJson<{ id: string; periodCode: string }>(
      '/api/v1/accounting/periods',
      {
        method: 'POST',
        token: 'token-a-acc',
        tenantId: tenantAId,
        body: {
          periodCode: '2026-02',
          nameAr: 'فبراير 2026',
          nameEn: 'February 2026',
          startDate: '2026-02-01',
          endDate: '2026-02-28',
        },
      }
    );
    assert.equal(pFeb.status, 201);
    febPeriodAId = pFeb.json.data!.id;

    // Overlapping date range must fail PostgreSQL overlap trigger (CHECK_CONSTRAINT_VIOLATION -> 400)
    const pOverlap = await apiJson('/api/v1/accounting/periods', {
      method: 'POST',
      token: 'token-a-acc',
      tenantId: tenantAId,
      body: {
        periodCode: '2026-03',
        nameAr: 'فترة متداخلة',
        nameEn: 'Overlapping Period',
        startDate: '2026-01-15',
        endDate: '2026-02-15',
      },
    });
    assert.equal(pOverlap.status, 400);
    assert.equal(pOverlap.json.error?.code, 'CHECK_CONSTRAINT_VIOLATION');

    // Tenant B can create its own 2026-01 period independently
    const pBJan = await apiJson<{ id: string }>('/api/v1/accounting/periods', {
      method: 'POST',
      token: 'token-b-acc',
      tenantId: tenantBId,
      body: {
        periodCode: '2026-01',
        nameAr: 'يناير 2026 - بيتا',
        nameEn: 'January 2026 - Beta',
        startDate: '2026-01-01',
        endDate: '2026-01-31',
      },
    });
    assert.equal(pBJan.status, 201);
    janPeriodBId = pBJan.json.data!.id;
  });

  it('Enforces balanced SUM(debit) = SUM(credit), controlled draft editing, and posted immutability', async () => {
    const bankId = coaByCodeA.get('1020')!;
    const arId = coaByCodeA.get('1100')!;
    const revId = coaByCodeA.get('4010')!;
    const outVatId = coaByCodeA.get('2200')!;

    // Raw JSON numbers and negative monetary inputs must be rejected by API validator
    const rawNumberLine = await apiJson('/api/v1/accounting/journals', {
      method: 'POST',
      token: 'token-a-acc',
      tenantId: tenantAId,
      body: {
        entryDate: '2026-01-10',
        sourceType: 'MANUAL',
        sourceId: 'INV-NUM-FLOAT',
        referenceNo: 'REF-FLOAT-1',
        description: 'Reject raw float number',
        lines: [
          { accountId: bankId, debitAed: 100.1, creditAed: '0' },
          { accountId: revId, debitAed: '0', creditAed: 100.1 },
        ],
      },
    });
    assert.equal(rawNumberLine.status, 400);

    const negativeLine = await apiJson('/api/v1/accounting/journals', {
      method: 'POST',
      token: 'token-a-acc',
      tenantId: tenantAId,
      body: {
        entryDate: '2026-01-10',
        sourceType: 'MANUAL',
        sourceId: 'INV-NEG-LINE',
        referenceNo: 'REF-NEG-1',
        description: 'Reject negative line',
        lines: [
          { accountId: bankId, debitAed: '-100.0000', creditAed: '0' },
          { accountId: revId, debitAed: '0', creditAed: '100.0000' },
        ],
      },
    });
    assert.equal(negativeLine.status, 400);

    // Single-line and both-positive line validation
    const invalidLine = await apiJson('/api/v1/accounting/journals', {
      method: 'POST',
      token: 'token-a-acc',
      tenantId: tenantAId,
      body: {
        entryDate: '2026-01-10',
        sourceType: 'MANUAL',
        sourceId: 'INV-BAD-LINE',
        referenceNo: 'REF-BAD-1',
        description: 'Invalid dual-side line',
        lines: [
          { accountId: bankId, debitAed: '100', creditAed: '50' },
          { accountId: revId, debitAed: '0', creditAed: '100' },
        ],
      },
    });
    assert.equal(invalidLine.status, 400);

    // Create unbalanced draft (allowed while DRAFT), verify posting rejects it
    const unbalancedDraft = await apiJson<{ id: string }>('/api/v1/accounting/journals', {
      method: 'POST',
      token: 'token-a-acc',
      tenantId: tenantAId,
      body: {
        entryDate: '2026-01-10',
        sourceType: 'CERT',
        sourceId: 'CERT-2026-001',
        referenceNo: 'IPC-001',
        idempotencyKey: 'idem-ipc-001',
        description: 'Progress Billing Certificate #1',
        lines: [
          { accountId: arId, debitAed: '105000.0001', creditAed: '0', description: 'Client receivable' },
          { accountId: revId, debitAed: '0', creditAed: '100000.0000', description: 'Contract progress' },
          { accountId: outVatId, debitAed: '0', creditAed: '5000.0000', description: 'Output VAT' },
        ],
      },
    });
    assert.equal(unbalancedDraft.status, 201);
    const jId = unbalancedDraft.json.data!.id;

    const failPostUnbalanced = await apiJson(`/api/v1/accounting/journals/${jId}/post`, {
      method: 'POST',
      token: 'token-a-acc',
      tenantId: tenantAId,
      body: {},
    });
    assert.equal(failPostUnbalanced.status, 400);
    assert.equal(failPostUnbalanced.json.error?.code, 'UNBALANCED_JOURNAL');

    // Unauthorized role (viewer) cannot edit draft
    const viewerEditFail = await apiJson(`/api/v1/accounting/journals/${jId}`, {
      method: 'PUT',
      token: 'token-a-viewer',
      tenantId: tenantAId,
      body: {
        entryDate: '2026-01-10',
        referenceNo: 'IPC-001-EDIT',
        description: 'Unauthorized edit',
        lines: [
          { accountId: arId, debitAed: '105000.0000', creditAed: '0' },
          { accountId: revId, debitAed: '0', creditAed: '100000.0000' },
          { accountId: outVatId, debitAed: '0', creditAed: '5000.0000' },
        ],
      },
    });
    assert.equal(viewerEditFail.status, 403);

    // Authorized accountant fixes draft so SUM(debit) == SUM(credit) == 105000.0000
    const fixedDraft = await apiJson<{
      status: string;
      totalDebitAed: string;
      totalCreditAed: string;
    }>(`/api/v1/accounting/journals/${jId}`, {
      method: 'PUT',
      token: 'token-a-acc',
      tenantId: tenantAId,
      body: {
        entryDate: '2026-01-10',
        referenceNo: 'IPC-001',
        description: 'Progress Billing Certificate #1 (Balanced)',
        lines: [
          { accountId: arId, debitAed: '105000.0000', creditAed: '0', description: 'Client receivable', projectRef: 'PRJ-DXB-01' },
          { accountId: revId, debitAed: '0', creditAed: '100000.0000', description: 'Contract progress', projectRef: 'PRJ-DXB-01' },
          { accountId: outVatId, debitAed: '0', creditAed: '5000.0000', description: 'Output VAT', projectRef: 'PRJ-DXB-01' },
        ],
      },
    });
    assert.equal(fixedDraft.status, 200);
    assert.equal(fixedDraft.json.data?.status, 'DRAFT');
    assert.equal(fixedDraft.json.data?.totalDebitAed, '105000.0000');
    assert.equal(fixedDraft.json.data?.totalCreditAed, '105000.0000');

    // Attempting to post with mismatched idempotencyKey rejects cleanly (409 IDEMPOTENCY_KEY_MISMATCH)
    const mismatchPost = await apiJson(`/api/v1/accounting/journals/${jId}/post`, {
      method: 'POST',
      token: 'token-a-acc',
      tenantId: tenantAId,
      body: { idempotencyKey: 'different-key-attempt' },
    });
    assert.equal(mismatchPost.status, 409);
    assert.equal(mismatchPost.json.error?.code, 'IDEMPOTENCY_KEY_MISMATCH');

    // Post balanced journal
    const posted = await apiJson<{
      id: string;
      entryNumber: string;
      status: string;
      postedBy: string;
      postedAt: string;
      totalDebitAed: string;
      totalCreditAed: string;
    }>(`/api/v1/accounting/journals/${jId}/post`, {
      method: 'POST',
      token: 'token-a-acc',
      tenantId: tenantAId,
      body: {},
    });
    assert.equal(posted.status, 200);
    assert.equal(posted.json.data?.status, 'POSTED');
    assert.match(posted.json.data!.entryNumber, /^JE-2026-\d{6}$/);
    assert.equal(posted.json.data?.postedBy, userAAccountantId);
    assert.ok(posted.json.data?.postedAt);
    firstPostedJournalId = posted.json.data!.id;

    // Duplicate posting of same posted journal -> 409 DUPLICATE_POSTING
    const dupPost = await apiJson(`/api/v1/accounting/journals/${jId}/post`, {
      method: 'POST',
      token: 'token-a-acc',
      tenantId: tenantAId,
      body: {},
    });
    assert.equal(dupPost.status, 409);
    assert.equal(dupPost.json.error?.code, 'DUPLICATE_POSTING');

    // Duplicate sourceType + sourceId -> 409 DUPLICATE_POSTING
    const dupSource = await apiJson('/api/v1/accounting/journals', {
      method: 'POST',
      token: 'token-a-acc',
      tenantId: tenantAId,
      body: {
        entryDate: '2026-01-12',
        sourceType: 'CERT',
        sourceId: 'CERT-2026-001',
        referenceNo: 'IPC-001-DUP',
        description: 'Duplicate source test',
        lines: [
          { accountId: bankId, debitAed: '100', creditAed: '0' },
          { accountId: arId, debitAed: '0', creditAed: '100' },
        ],
      },
    });
    assert.equal(dupSource.status, 409);
    assert.equal(dupSource.json.error?.code, 'DUPLICATE_POSTING');

    // Duplicate idempotencyKey -> 409 DUPLICATE_POSTING
    const dupIdem = await apiJson('/api/v1/accounting/journals', {
      method: 'POST',
      token: 'token-a-acc',
      tenantId: tenantAId,
      body: {
        entryDate: '2026-01-12',
        sourceType: 'CERT',
        sourceId: 'CERT-2026-999',
        referenceNo: 'IPC-999',
        idempotencyKey: 'idem-ipc-001',
        description: 'Duplicate idempotency test',
        lines: [
          { accountId: bankId, debitAed: '100', creditAed: '0' },
          { accountId: arId, debitAed: '0', creditAed: '100' },
        ],
      },
    });
    assert.equal(dupIdem.status, 409);
    assert.equal(dupIdem.json.error?.code, 'DUPLICATE_POSTING');

    // Attempting to edit posted journal via API is rejected -> 409 POSTED_JOURNAL_IMMUTABLE
    const editPosted = await apiJson(`/api/v1/accounting/journals/${jId}`, {
      method: 'PUT',
      token: 'token-a-acc',
      tenantId: tenantAId,
      body: {
        entryDate: '2026-01-10',
        referenceNo: 'IPC-001-TAMPER',
        description: 'Tamper posted journal',
        lines: [
          { accountId: arId, debitAed: '100.0000', creditAed: '0' },
          { accountId: revId, debitAed: '0', creditAed: '100.0000' },
        ],
      },
    });
    assert.equal(editPosted.status, 409);
    assert.equal(editPosted.json.error?.code, 'POSTED_JOURNAL_IMMUTABLE');

    // Raw SQL trigger immutability enforcement on journal_entries, journal_lines, and general_ledger_postings
    await assert.rejects(
      () =>
        withTenantContext(dbPool, { tenantId: tenantAId, userId: userAAccountantId, enforceAppRole: true }, async (tx) => {
          await tx.query(`UPDATE journal_entries SET description = 'HACKED' WHERE id = $1`, [jId]);
        }),
      (err: unknown) => err instanceof DatabaseQueryError && err.code === 'RLS_OR_PERMISSION_DENIED'
    );

    await assert.rejects(
      () =>
        withTenantContext(dbPool, { tenantId: tenantAId, userId: userAAccountantId, enforceAppRole: true }, async (tx) => {
          await tx.query(`UPDATE journal_lines SET debit_aed = 1.0000 WHERE journal_entry_id = $1`, [jId]);
        }),
      (err: unknown) => err instanceof DatabaseQueryError && err.code === 'RLS_OR_PERMISSION_DENIED'
    );

    await assert.rejects(
      () =>
        withTenantContext(dbPool, { tenantId: tenantAId, userId: userAAccountantId, enforceAppRole: true }, async (tx) => {
          await tx.query(`DELETE FROM general_ledger_postings WHERE journal_entry_id = $1`, [jId]);
        }),
      (err: unknown) => err instanceof DatabaseQueryError && err.code === 'RLS_OR_PERMISSION_DENIED'
    );

    // Deferred SQL constraint trigger rejects direct unbalanced POSTED journal commit
    await assert.rejects(
      () =>
        withTenantContext(dbPool, { tenantId: tenantAId, userId: userAAccountantId, enforceAppRole: true }, async (tx) => {
          const fakeId = '99999999-9999-4999-8999-999999999999';
          await tx.query(
            `INSERT INTO journal_entries (
               id, tenant_id, entry_number, period_id, entry_date, entry_type, status,
               source_module, source_type, source_id, reference_no, description, created_by
             ) VALUES (
               $1, $2, 'DRF-BYPASS-0001', $3, '2026-01-15', 'STANDARD', 'DRAFT',
               'DIRECT', 'DIRECT_SQL', 'BYPASS-1', 'REF-BYPASS', 'Unbalanced SQL bypass', $4
             )`,
            [fakeId, tenantAId, janPeriodAId, userAAccountantId]
          );
          await tx.query(
            `INSERT INTO journal_lines (tenant_id, journal_entry_id, line_no, account_id, debit_aed, credit_aed)
             VALUES
               ($1, $2, 1, $3, 500.0000, 0.0000),
               ($1, $2, 2, $4, 0.0000, 499.9999)`,
            [tenantAId, fakeId, arId, revId]
          );
          await tx.query(
            `UPDATE journal_entries
             SET status = 'POSTED', posted_by = $2, posted_at = NOW()
             WHERE id = $1`,
            [fakeId, userAAccountantId]
          );
        }),
      (err: unknown) => err instanceof DatabaseQueryError && err.code === 'CHECK_CONSTRAINT_VIOLATION'
    );
  });

  it('Creates contra reversal entries, prevents double-reversal, and zeroes out net ledger effect', async () => {
    const bankId = coaByCodeA.get('1020')!;
    const subCogsId = coaByCodeA.get('5030')!;
    const apId = coaByCodeA.get('2010')!;

    // Post an accrual entry then reverse it cleanly
    const accrDraft = await apiJson<{ id: string }>('/api/v1/accounting/journals', {
      method: 'POST',
      token: 'token-a-acc',
      tenantId: tenantAId,
      body: {
        entryDate: '2026-01-18',
        sourceType: 'SUBCONTRACT_CERT',
        sourceId: 'SUB-001',
        referenceNo: 'SC-001',
        description: 'Wrongly coded subcontractor certificate',
        lines: [
          { accountId: subCogsId, debitAed: '25000.1234', creditAed: '0' },
          { accountId: apId, debitAed: '0', creditAed: '25000.1234' },
        ],
      },
    });
    assert.equal(accrDraft.status, 201);
    const subJournalId = accrDraft.json.data!.id;

    // Cannot reverse DRAFT
    const revDraftFail = await apiJson(`/api/v1/accounting/journals/${subJournalId}/reverse`, {
      method: 'POST',
      token: 'token-a-acc',
      tenantId: tenantAId,
      body: { reversalDate: '2026-01-19', reason: 'Draft reversal test' },
    });
    assert.equal(revDraftFail.status, 409);
    assert.equal(revDraftFail.json.error?.code, 'CANNOT_REVERSE_DRAFT');

    // Post then reverse
    const postSub = await apiJson(`/api/v1/accounting/journals/${subJournalId}/post`, {
      method: 'POST',
      token: 'token-a-acc',
      tenantId: tenantAId,
      body: {},
    });
    assert.equal(postSub.status, 200);

    const revRes = await apiJson<{
      original: { id: string; status: string; reversedByEntryId: string };
      reversal: { id: string; entryNumber: string; entryType: string; status: string; totalDebitAed: string; totalCreditAed: string };
    }>(`/api/v1/accounting/journals/${subJournalId}/reverse`, {
      method: 'POST',
      token: 'token-a-acc',
      tenantId: tenantAId,
      body: {
        reversalDate: '2026-01-20',
        reason: 'Entered under wrong subcontractor account',
        idempotencyKey: 'rev-sub-001',
      },
    });
    assert.equal(revRes.status, 201);
    assert.equal(revRes.json.data?.original.status, 'REVERSED');
    assert.equal(revRes.json.data?.original.reversedByEntryId, revRes.json.data?.reversal.id);
    assert.equal(revRes.json.data?.reversal.entryType, 'REVERSAL');
    assert.equal(revRes.json.data?.reversal.status, 'POSTED');
    assert.match(revRes.json.data!.reversal.entryNumber, /^REV-2026-\d{6}$/);
    assert.equal(revRes.json.data?.reversal.totalDebitAed, '25000.1234');
    assert.equal(revRes.json.data?.reversal.totalCreditAed, '25000.1234');

    // Duplicate reversal idempotencyKey -> consistent 409 DUPLICATE_POSTING
    const dupRevIdem = await apiJson(`/api/v1/accounting/journals/${subJournalId}/reverse`, {
      method: 'POST',
      token: 'token-a-acc',
      tenantId: tenantAId,
      body: {
        reversalDate: '2026-01-21',
        reason: 'Duplicate idempotency reversal attempt',
        idempotencyKey: 'rev-sub-001',
      },
    });
    assert.equal(dupRevIdem.status, 409);
    assert.equal(dupRevIdem.json.error?.code, 'DUPLICATE_POSTING');

    // Double-reversal without duplicate idempotencyKey blocked -> 409 JOURNAL_ALREADY_REVERSED
    const doubleRev = await apiJson(`/api/v1/accounting/journals/${subJournalId}/reverse`, {
      method: 'POST',
      token: 'token-a-acc',
      tenantId: tenantAId,
      body: { reversalDate: '2026-01-21', reason: 'Duplicate reversal attempt' },
    });
    assert.equal(doubleRev.status, 409);
    assert.equal(doubleRev.json.error?.code, 'JOURNAL_ALREADY_REVERSED');

    // Verify Subcontractor COGS account running balance returned to 0.0000 in GL
    const ledgerSub = await apiJson<Array<{ runningBalanceAed: string; debitAed: string; creditAed: string }>>(
      `/api/v1/accounting/ledger?accountId=${subCogsId}`,
      { token: 'token-a-acc', tenantId: tenantAId }
    );
    assert.equal(ledgerSub.status, 200);
    assert.equal(ledgerSub.json.data?.length, 2);
    assert.equal(ledgerSub.json.data?.[0].runningBalanceAed, '25000.1234');
    assert.equal(ledgerSub.json.data?.[1].runningBalanceAed, '0.0000');

    // Also post a payment with decimal precision hazard into Feb 2026:
    // 0.1000 + 0.2000 = 0.3000 & 123456789.1234 + 0.8766 = 123456790.0000
    const precisionDraft1 = await apiJson<{ id: string }>('/api/v1/accounting/journals', {
      method: 'POST',
      token: 'token-a-acc',
      tenantId: tenantAId,
      body: {
        entryDate: '2026-02-05',
        sourceType: 'BANK_FEE_ADJ',
        sourceId: 'PREC-001',
        referenceNo: 'PREC-1',
        description: 'Precision test entry 1',
        lines: [
          { accountId: bankId, debitAed: '123456789.1234', creditAed: '0' },
          { accountId: coaByCodeA.get('3010')!, debitAed: '0', creditAed: '123456789.1234' },
        ],
      },
    });
    assert.equal(precisionDraft1.status, 201);
    const p1Post = await apiJson(`/api/v1/accounting/journals/${precisionDraft1.json.data!.id}/post`, {
      method: 'POST',
      token: 'token-a-acc',
      tenantId: tenantAId,
      body: {},
    });
    assert.equal(p1Post.status, 200);

    const precisionDraft2 = await apiJson<{ id: string }>('/api/v1/accounting/journals', {
      method: 'POST',
      token: 'token-a-acc',
      tenantId: tenantAId,
      body: {
        entryDate: '2026-02-06',
        sourceType: 'BANK_FEE_ADJ',
        sourceId: 'PREC-002',
        referenceNo: 'PREC-2',
        description: 'Precision test entry 2',
        lines: [
          { accountId: bankId, debitAed: '0.8766', creditAed: '0' },
          { accountId: coaByCodeA.get('3010')!, debitAed: '0', creditAed: '0.8766' },
        ],
      },
    });
    assert.equal(precisionDraft2.status, 201);
    const p2Post = await apiJson(`/api/v1/accounting/journals/${precisionDraft2.json.data!.id}/post`, {
      method: 'POST',
      token: 'token-a-acc',
      tenantId: tenantAId,
      body: {},
    });
    assert.equal(p2Post.status, 200);

    const bankLedger = await apiJson<Array<{ runningBalanceAed: string }>>(
      `/api/v1/accounting/ledger?accountId=${bankId}`,
      { token: 'token-a-acc', tenantId: tenantAId }
    );
    assert.equal(bankLedger.status, 200);
    assert.equal(bankLedger.json.data?.length, 2);
    assert.equal(bankLedger.json.data?.[1].runningBalanceAed, '123456790.0000');
  });

  it('Handles concurrent posting safely (duplicate rejection on same draft & unique sequence on distinct drafts)', async () => {
    const rentId = coaByCodeA.get('6020')!;
    const bankId = coaByCodeA.get('1020')!;

    // Create two distinct balanced drafts in February 2026
    const d1 = await apiJson<{ id: string }>('/api/v1/accounting/journals', {
      method: 'POST',
      token: 'token-a-acc',
      tenantId: tenantAId,
      body: {
        entryDate: '2026-02-10',
        sourceType: 'RENT_EXP',
        sourceId: 'RENT-CONC-1',
        referenceNo: 'RENT-01',
        description: 'Concurrent Posting Test A',
        lines: [
          { accountId: rentId, debitAed: '15000.1000', creditAed: '0' },
          { accountId: bankId, debitAed: '0', creditAed: '15000.1000' },
        ],
      },
    });
    const d2 = await apiJson<{ id: string }>('/api/v1/accounting/journals', {
      method: 'POST',
      token: 'token-a-acc',
      tenantId: tenantAId,
      body: {
        entryDate: '2026-02-11',
        sourceType: 'RENT_EXP',
        sourceId: 'RENT_CONC-2',
        referenceNo: 'RENT-02',
        description: 'Concurrent Posting Test B',
        lines: [
          { accountId: rentId, debitAed: '25000.2000', creditAed: '0' },
          { accountId: bankId, debitAed: '0', creditAed: '25000.2000' },
        ],
      },
    });
    concurrentJournal1Id = d1.json.data!.id;
    concurrentJournal2Id = d2.json.data!.id;

    // Concurrent race on the SAME draft: strictly 1 wins (200), 1 gets 409 DUPLICATE_POSTING
    const [race1, race2] = await Promise.all([
      apiJson<{ entryNumber: string }>(`/api/v1/accounting/journals/${concurrentJournal1Id}/post`, {
        method: 'POST',
        token: 'token-a-acc',
        tenantId: tenantAId,
        body: { idempotencyKey: 'race-idem-1' },
      }),
      apiJson<{ entryNumber: string }>(`/api/v1/accounting/journals/${concurrentJournal1Id}/post`, {
        method: 'POST',
        token: 'token-a-acc',
        tenantId: tenantAId,
        body: { idempotencyKey: 'race-idem-2' },
      }),
    ]);

    const statuses = [race1.status, race2.status].sort((a, b) => a - b);
    assert.deepEqual(statuses, [200, 409]);
    const winner = race1.status === 200 ? race1 : race2;
    const loser = race1.status === 409 ? race1 : race2;
    assert.equal(loser.json.error?.code, 'DUPLICATE_POSTING');
    assert.match(winner.json.data!.entryNumber, /^JE-2026-\d{6}$/);

    // Post second distinct draft concurrently with a third draft
    const d3 = await apiJson<{ id: string }>('/api/v1/accounting/journals', {
      method: 'POST',
      token: 'token-a-acc',
      tenantId: tenantAId,
      body: {
        entryDate: '2026-02-12',
        sourceType: 'RENT_EXP',
        sourceId: 'RENT-CONC-3',
        referenceNo: 'RENT-03',
        description: 'Concurrent Posting Test C',
        lines: [
          { accountId: rentId, debitAed: '10000.0000', creditAed: '0' },
          { accountId: bankId, debitAed: '0', creditAed: '10000.0000' },
        ],
      },
    });
    const concurrentJournal3Id = d3.json.data!.id;

    const [pA, pB] = await Promise.all([
      apiJson<{ entryNumber: string }>(`/api/v1/accounting/journals/${concurrentJournal2Id}/post`, {
        method: 'POST',
        token: 'token-a-acc',
        tenantId: tenantAId,
        body: {},
      }),
      apiJson<{ entryNumber: string }>(`/api/v1/accounting/journals/${concurrentJournal3Id}/post`, {
        method: 'POST',
        token: 'token-a-acc',
        tenantId: tenantAId,
        body: {},
      }),
    ]);
    assert.equal(pA.status, 200);
    assert.equal(pB.status, 200);
    assert.notEqual(pA.json.data!.entryNumber, pB.json.data!.entryNumber);

    // Check rent running balance: 15000.1000 + 25000.2000 + 10000.0000 = 50000.3000
    const rentLedger = await apiJson<Array<{ runningBalanceAed: string }>>(
      `/api/v1/accounting/ledger?accountId=${rentId}`,
      { token: 'token-a-acc', tenantId: tenantAId }
    );
    assert.equal(rentLedger.status, 200);
    assert.equal(rentLedger.json.data?.length, 3);
    assert.equal(rentLedger.json.data?.[2].runningBalanceAed, '50000.3000');
  });

  it('Rejects posting or reversing into SOFT_CLOSED and LOCKED fiscal periods', async () => {
    const bankId = coaByCodeA.get('1020')!;
    const cashId = coaByCodeA.get('1010')!;

    // Create an unposted draft in January 2026 BEFORE closing Jan
    const openJanDraft = await apiJson<{ id: string }>('/api/v1/accounting/journals', {
      method: 'POST',
      token: 'token-a-acc',
      tenantId: tenantAId,
      body: {
        entryDate: '2026-01-25',
        sourceType: 'PETTY_CASH',
        sourceId: 'PC-JAN-OPEN',
        referenceNo: 'PC-01',
        description: 'Unposted January draft before period close',
        lines: [
          { accountId: cashId, debitAed: '500.0000', creditAed: '0' },
          { accountId: bankId, debitAed: '0', creditAed: '500.0000' },
        ],
      },
    });
    assert.equal(openJanDraft.status, 201);
    const janDraftId = openJanDraft.json.data!.id;

    // Cannot LOCK period while OPEN drafts remain -> 409 OPEN_DRAFTS_IN_PERIOD
    const lockBlocked = await apiJson(`/api/v1/accounting/periods/${janPeriodAId}/close`, {
      method: 'POST',
      token: 'token-a-acc',
      tenantId: tenantAId,
      body: { targetStatus: 'LOCKED', reason: 'Year-start lock attempt' },
    });
    assert.equal(lockBlocked.status, 409);
    assert.equal(lockBlocked.json.error?.code, 'OPEN_DRAFTS_IN_PERIOD');

    // Soft-close January 2026
    const softClose = await apiJson<{ status: string }>(
      `/api/v1/accounting/periods/${janPeriodAId}/close`,
      {
        method: 'POST',
        token: 'token-a-acc',
        tenantId: tenantAId,
        body: { targetStatus: 'SOFT_CLOSED', reason: 'January month-end close' },
      }
    );
    assert.equal(softClose.status, 200);
    assert.equal(softClose.json.data?.status, 'SOFT_CLOSED');

    // Creating a new journal inside SOFT_CLOSED period rejected
    const createInClosed = await apiJson('/api/v1/accounting/journals', {
      method: 'POST',
      token: 'token-a-acc',
      tenantId: tenantAId,
      body: {
        entryDate: '2026-01-26',
        sourceType: 'PETTY_CASH',
        sourceId: 'PC-JAN-CLOSED',
        referenceNo: 'PC-02',
        description: 'Should be rejected in closed period',
        lines: [
          { accountId: cashId, debitAed: '100.0000', creditAed: '0' },
          { accountId: bankId, debitAed: '0', creditAed: '100.0000' },
        ],
      },
    });
    assert.equal(createInClosed.status, 409);
    assert.equal(createInClosed.json.error?.code, 'PERIOD_CLOSED');

    // Posting existing January draft rejected
    const postInClosed = await apiJson(`/api/v1/accounting/journals/${janDraftId}/post`, {
      method: 'POST',
      token: 'token-a-acc',
      tenantId: tenantAId,
      body: {},
    });
    assert.equal(postInClosed.status, 409);
    assert.equal(postInClosed.json.error?.code, 'PERIOD_CLOSED');

    // Reversal dated in closed January period is rejected, whereas reversal in OPEN February succeeds
    const revInClosed = await apiJson(`/api/v1/accounting/journals/${firstPostedJournalId}/reverse`, {
      method: 'POST',
      token: 'token-a-acc',
      tenantId: tenantAId,
      body: { reversalDate: '2026-01-29', reason: 'Attempt reversal in closed Jan' },
    });
    assert.equal(revInClosed.status, 409);
    assert.equal(revInClosed.json.error?.code, 'PERIOD_CLOSED');

    // Direct SQL attempt to force DRAFT -> POSTED in SOFT_CLOSED period fails trigger
    await assert.rejects(
      () =>
        withTenantContext(dbPool, { tenantId: tenantAId, userId: userAAccountantId, enforceAppRole: true }, async (tx) => {
          await tx.query(
            `UPDATE journal_entries
             SET status = 'POSTED', posted_by = $2, posted_at = NOW()
             WHERE id = $1`,
            [janDraftId, userAAccountantId]
          );
        }),
      (err: unknown) => err instanceof DatabaseQueryError && err.code === 'CHECK_CONSTRAINT_VIOLATION'
    );

    // Move the draft to Feb 2026 & lock February cleanly after clearing drafts
    const moveDraftToFeb = await apiJson(`/api/v1/accounting/journals/${janDraftId}`, {
      method: 'PUT',
      token: 'token-a-acc',
      tenantId: tenantAId,
      body: {
        entryDate: '2026-02-20',
        referenceNo: 'PC-01-FEB',
        description: 'Moved petty cash draft to Feb',
        lines: [
          { accountId: cashId, debitAed: '500.0000', creditAed: '0' },
          { accountId: bankId, debitAed: '0', creditAed: '500.0000' },
        ],
      },
    });
    assert.equal(moveDraftToFeb.status, 200);
    await apiJson(`/api/v1/accounting/journals/${janDraftId}/post`, {
      method: 'POST',
      token: 'token-a-acc',
      tenantId: tenantAId,
      body: {},
    });

    // Now January has 0 drafts -> lock January permanently
    const lockJan = await apiJson<{ status: string }>(`/api/v1/accounting/periods/${janPeriodAId}/close`, {
      method: 'POST',
      token: 'token-a-acc',
      tenantId: tenantAId,
      body: { targetStatus: 'LOCKED', reason: 'January final audit lock' },
    });
    assert.equal(lockJan.status, 200);
    assert.equal(lockJan.json.data?.status, 'LOCKED');

    // Re-closing a LOCKED period is rejected
    const relockJan = await apiJson(`/api/v1/accounting/periods/${janPeriodAId}/close`, {
      method: 'POST',
      token: 'token-a-acc',
      tenantId: tenantAId,
      body: { targetStatus: 'LOCKED', reason: 'Already locked' },
    });
    assert.equal(relockJan.status, 409);
    assert.equal(relockJan.json.error?.code, 'FISCAL_PERIOD_ALREADY_LOCKED');
  });

  it('Verifies Trial Balance accuracy, General Ledger balance consistency, and Cross-Tenant isolation', async () => {
    // Check Tenant A Trial Balance across all posted entries
    const tbA = await apiJson<{
      currencyCode: string;
      accounts: Array<{
        accountCode: string;
        totalDebitAed: string;
        totalCreditAed: string;
        netDebitAed: string;
        netCreditAed: string;
      }>;
      totals: {
        totalDebitAed: string;
        totalCreditAed: string;
        netDebitAed: string;
        netCreditAed: string;
        isBalanced: boolean;
      };
    }>('/api/v1/accounting/trial-balance', {
      token: 'token-a-acc',
      tenantId: tenantAId,
    });
    assert.equal(tbA.status, 200);
    assert.equal(tbA.json.data?.currencyCode, 'AED');
    assert.equal(tbA.json.data?.totals.isBalanced, true);
    assert.equal(tbA.json.data?.totals.totalDebitAed, tbA.json.data?.totals.totalCreditAed);
    assert.equal(tbA.json.data?.totals.netDebitAed, tbA.json.data?.totals.netCreditAed);

    // Exact mathematical totals across posted entries:
    // J1: 105000.0000
    // Sub + Rev: 25000.1234 + 25000.1234 = 50000.2468
    // Prec1 + Prec2: 123456790.0000
    // Rent 1..3: 50000.3000
    // Petty cash (Feb): 500.0000
    // Expected Total Debit = Total Credit = 123662290.5468
    assert.equal(tbA.json.data?.totals.totalDebitAed, '123662290.5468');
    assert.equal(tbA.json.data?.totals.totalCreditAed, '123662290.5468');

    // Cross-tenant isolation:
    // 1) Tenant B accountant trying to use Tenant A's x-tenant-id receives 403
    const crossHeaderAttempt = await apiJson('/api/v1/accounting/trial-balance', {
      token: 'token-b-acc',
      tenantId: tenantAId,
    });
    assert.equal(crossHeaderAttempt.status, 403);

    // 2) Tenant B reading its own Trial Balance still sees ZERO rows (completely isolated from Tenant A's 123M AED)
    const tbB = await apiJson<{ accounts: unknown[]; totals: { totalDebitAed: string } }>(
      '/api/v1/accounting/trial-balance',
      { token: 'token-b-acc', tenantId: tenantBId }
    );
    assert.equal(tbB.status, 200);
    assert.equal(tbB.json.data?.accounts.length, 0);
    assert.equal(tbB.json.data?.totals.totalDebitAed, '0.0000');

    // 3) Tenant B reading Tenant A's specific journal ID receives 404 (RLS hides Tenant A rows)
    const crossJournalGet = await apiJson(`/api/v1/accounting/journals/${firstPostedJournalId}`, {
      token: 'token-b-acc',
      tenantId: tenantBId,
    });
    assert.equal(crossJournalGet.status, 404);

    // 4) Unauthenticated request rejected 401
    const unauth = await apiJson('/api/v1/accounting/coa', { tenantId: tenantAId });
    assert.equal(unauth.status, 401);

    // 5) Missing tenant context under SQL bunyan_app yields 0 accounting rows across all 6 Phase 1B tables
    await withEmptyTenantContext(dbPool as unknown as DbExecutor, async (tx) => {
      const coa = await tx.query('SELECT id FROM chart_of_accounts');
      const fp = await tx.query('SELECT id FROM fiscal_periods');
      const js = await tx.query('SELECT tenant_id FROM journal_sequences');
      const je = await tx.query('SELECT id FROM journal_entries');
      const jl = await tx.query('SELECT id FROM journal_lines');
      const gl = await tx.query('SELECT id FROM general_ledger_postings');
      assert.equal(coa.rows.length, 0);
      assert.equal(fp.rows.length, 0);
      assert.equal(js.rows.length, 0);
      assert.equal(je.rows.length, 0);
      assert.equal(jl.rows.length, 0);
      assert.equal(gl.rows.length, 0);
    });

    // 5b) GET /journals pagination works cleanly
    const page1 = await apiJson<Array<{ id: string }>>('/api/v1/accounting/journals?limit=2&offset=0', {
      token: 'token-a-acc',
      tenantId: tenantAId,
    });
    const page2 = await apiJson<Array<{ id: string }>>('/api/v1/accounting/journals?limit=2&offset=2', {
      token: 'token-a-acc',
      tenantId: tenantAId,
    });
    assert.equal(page1.status, 200);
    assert.equal(page2.status, 200);
    assert.equal(page1.json.data?.length, 2);
    assert.equal(page2.json.data?.length, 2);
    assert.notEqual(page1.json.data?.[0].id, page2.json.data?.[0].id);

    // 6) SQL RLS WITH CHECK rejects cross-tenant INSERT into Tenant A's chart_of_accounts while executing as Tenant B
    await assert.rejects(
      () =>
        withTenantContext(dbPool, { tenantId: tenantBId, userId: userBAccountantId, enforceAppRole: true }, async (tx) => {
          await tx.query(
            `INSERT INTO chart_of_accounts (
               tenant_id, account_code, name_ar, name_en, account_type, normal_balance, created_by
             ) VALUES ($1, '9999', 'اختراق', 'Hijack Account', 'ASSET', 'DEBIT', $2)`,
            [tenantAId, userBAccountantId]
          );
        }),
      (err: unknown) => err instanceof DatabaseQueryError && err.code === 'RLS_OR_PERMISSION_DENIED'
    );

    // 7) Composite tenant boundary / RLS hides Tenant A fiscal periods from Tenant B journal inserts
    await assert.rejects(
      () =>
        withTenantContext(dbPool, { tenantId: tenantBId, userId: userBAccountantId, enforceAppRole: true }, async (tx) => {
          await tx.query(
            `INSERT INTO journal_entries (
               tenant_id, entry_number, period_id, entry_date, entry_type, status,
               source_module, source_type, source_id, reference_no, description, created_by
             ) VALUES (
               $1, 'DRF-HIJACK-1', $2, '2026-01-10', 'STANDARD', 'DRAFT',
               'MANUAL', 'HIJACK', 'HIJ-1', 'REF-H', 'Cross-tenant insert attempt', $3
             )`,
            [tenantAId, janPeriodBId, userBAccountantId]
          );
        }),
      (err: unknown) => err instanceof DatabaseQueryError && err.code === 'FOREIGN_KEY_VIOLATION'
    );
  });

  it('Maintains an immutable financial audit trail and clean 0002 migration rollback', async () => {
    const auditRes = await apiJson<Array<{ action: string; payloadSha256: string; tenantId: string }>>(
      '/api/v1/accounting/audit-trail?limit=100',
      { token: 'token-a-acc', tenantId: tenantAId }
    );
    assert.equal(auditRes.status, 200);
    const actions = new Set((auditRes.json.data || []).map((a) => a.action));
    for (const expected of [
      'COA_UAE_STANDARD_INITIALIZED',
      'COA_ACCOUNT_CREATED',
      'FISCAL_PERIOD_CREATED',
      'FISCAL_PERIOD_SOFT_CLOSED',
      'FISCAL_PERIOD_LOCKED',
      'JOURNAL_DRAFT_CREATED',
      'JOURNAL_DRAFT_UPDATED',
      'JOURNAL_POSTED',
      'JOURNAL_REVERSED',
    ]) {
      assert.ok(actions.has(expected), `Expected audit action ${expected}`);
    }
    for (const row of auditRes.json.data || []) {
      assert.equal(row.tenantId, tenantAId);
      assert.match(row.payloadSha256, /^[0-9a-f]{64}$/);
    }

    // Verify clean Phase 1B migration rollback on isolated database instance (rollback 0003 -> 0002)
    const isolated = new PGlite();
    try {
      const isoPool = createPgLitePoolAdapter(isolated);
      await runMigrationsUp(isoPool);
      await rollbackMigration(isoPool, '0003');
      const rb = await rollbackMigration(isoPool, '0002');
      assert.equal(rb, true);
      const schemaAfterDown = await verifyAccountingSchema(isoPool);
      assert.deepEqual(schemaAfterDown.appliedVersions, ['0001']);
      assert.equal(schemaAfterDown.tablesPresent.length, 0);
      assert.equal(schemaAfterDown.missingTables.length, 6);

      const reup = await runMigrationsUp(isoPool);
      assert.deepEqual(reup.applied, ['0002', '0003']);
      const schemaAfterUp = await verifyAccountingSchema(isoPool);
      assert.equal(schemaAfterUp.missingTables.length, 0);
      assert.equal(schemaAfterUp.rlsEnabledTables.length, 6);
      assert.equal(schemaAfterUp.rlsForcedTables.length, 6);
    } finally {
      await isolated.close();
    }

    // Verify 503 ACCOUNTING_DB_UNAVAILABLE when DB is unconfigured (standalone mode fail-closed check)
    const standaloneApp = express();
    standaloneApp.use(express.json());
    standaloneApp.use(
      '/api/v1/accounting',
      createAccountingRouter({
        dbExecutor: null,
        verifyToken: async () => ({ uid: 'fb-standalone', email: 's@alpha.ae', emailVerified: true }),
        resolveMembership: async () => ({
          userId: '11111111-1111-4111-8111-111111111111',
          tenantId: tenantAId,
          firebaseUid: 'fb-standalone',
          email: 's@alpha.ae',
          displayName: 'Standalone User',
          orgRole: 'owner',
          structuralRole: 'administrator',
          approvalLimitAed: '0.0000',
          isPlatformAdmin: false,
        }),
      })
    );
    const standaloneServer = await new Promise<http.Server>((resolve) => {
      const s = standaloneApp.listen(0, '127.0.0.1', () => resolve(s));
    });
    try {
      const addr = standaloneServer.address() as { port: number };
      const resp = await fetch(`http://127.0.0.1:${addr.port}/api/v1/accounting/coa`, {
        headers: { authorization: 'Bearer ok', 'x-tenant-id': tenantAId },
      });
      const body = (await resp.json()) as { ok: boolean; error?: { code: string } };
      assert.equal(resp.status, 503);
      assert.equal(body.error?.code, 'ACCOUNTING_DB_UNAVAILABLE');
    } finally {
      await new Promise<void>((resolve) => standaloneServer.close(() => resolve()));
    }
  });
});
