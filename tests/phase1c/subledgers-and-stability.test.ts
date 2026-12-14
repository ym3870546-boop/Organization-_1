import assert from 'node:assert/strict';
import http from 'node:http';
import { after, before, describe, it } from 'node:test';
import { PGlite } from '@electric-sql/pglite';
import express from 'express';
import type { Pool, PoolClient } from 'pg';
import { createApiErrorMiddleware } from '../../server.ts';
import {
  rollbackMigration,
  runMigrationsUp,
  verifySubledgerSchema,
} from '../../src/db/migrator.ts';
import { DatabaseQueryError, type DbExecutor } from '../../src/db/pool.ts';
import { withEmptyTenantContext, withTenantContext } from '../../src/db/tenantContext.ts';
import {
  createCorsMiddleware,
  createSecurityHeadersMiddleware,
} from '../../src/middleware/security.middleware.ts';
import { createAccountingRouter } from '../../src/modules/accounting/routes/accounting.routes.ts';
import { createSubledgersRouter } from '../../src/modules/subledgers/routes/subledgers.routes.ts';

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

describe('Phase 1C AR/AP Sub-Ledgers, Bank Reconciliation & Operational Stability', () => {
  let pglite: PGlite;
  let dbPool: Pool;
  let server: http.Server;
  let baseUrl = '';

  const tenantAId = '11111111-1111-4111-8111-111111111111';
  const tenantBId = '22222222-2222-4222-8222-222222222222';
  const userAAccId = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1';
  const userAViewerId = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa2';
  const userBAccId = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb1';

  const coaA = new Map<string, string>();
  const coaB = new Map<string, string>();

  let clientAId = '';
  let subAId = '';
  let janPeriodAId = '';
  let arInvoice1Id = '';
  let arInvoice1JeId = '';
  let apBill1Id = '';
  let receipt1JeId = '';
  let disbursement1JeId = '';
  let stmtLineDepositId = '';
  let stmtLineWithdrawId = '';

  async function apiJson<T = unknown>(
    path: string,
    options?: {
      method?: string;
      token?: string;
      tenantId?: string;
      body?: unknown;
      rawBody?: string;
    }
  ): Promise<{ status: number; json: { ok: boolean; data?: T; error?: { code: string; message: string } } }> {
    const headers: Record<string, string> = {};
    if (options?.token) headers.authorization = `Bearer ${options.token}`;
    if (options?.tenantId) headers['x-tenant-id'] = options.tenantId;
    if (options?.body !== undefined || options?.rawBody !== undefined) {
      headers['content-type'] = 'application/json';
    }

    const res = await fetch(`${baseUrl}${path}`, {
      method: options?.method || 'GET',
      headers,
      body: options?.rawBody ?? (options?.body !== undefined ? JSON.stringify(options.body) : undefined),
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
         ($1, 'al-bunyan-alpha', 'Alpha Builders UAE LLC', 'ألفا للبناء', 'AE', 'AED'),
         ($2, 'al-bunyan-beta', 'Beta Builders UAE LLC', 'بيتا للبناء', 'AE', 'AED')`,
      [tenantAId, tenantBId]
    );

    await dbPool.query(
      `INSERT INTO users (id, firebase_uid, email, display_name, email_verified, is_platform_admin)
       VALUES
         ($1, 'fb-a-acc', 'acc@alpha.ae', 'Accountant A', true, false),
         ($2, 'fb-a-view', 'view@alpha.ae', 'Viewer A', true, false),
         ($3, 'fb-b-acc', 'acc@beta.ae', 'Accountant B', true, false)`,
      [userAAccId, userAViewerId, userBAccId]
    );

    await dbPool.query(
      `INSERT INTO tenant_memberships (tenant_id, user_id, org_role, structural_role, approval_limit_aed, status)
       VALUES
         ($1, $3, 'accountant', 'project_manager', 500000.0000, 'active'),
         ($1, $4, 'viewer', 'readonly_reviewer', 0.0000, 'active'),
         ($2, $5, 'accountant', 'project_manager', 500000.0000, 'active')`,
      [tenantAId, tenantBId, userAAccId, userAViewerId, userBAccId]
    );

    const verifyToken = async (token: string) => {
      if (token === 'token-a-acc') return { uid: 'fb-a-acc', email: 'acc@alpha.ae', emailVerified: true };
      if (token === 'token-a-view') return { uid: 'fb-a-view', email: 'view@alpha.ae', emailVerified: true };
      if (token === 'token-b-acc') return { uid: 'fb-b-acc', email: 'acc@beta.ae', emailVerified: true };
      throw new Error('Unauthorized');
    };

    const app = express();
    app.use(createSecurityHeadersMiddleware());
    app.use('/api', createCorsMiddleware({ NODE_ENV: 'production', APP_URL: 'https://app.bunyan.ae' }));
    app.get('/api/health', (_req, res) => {
      res.json({ ok: true, service: 'al-bunyan-api', databaseConfigured: true });
    });
    app.use(express.json({ limit: '2mb' }));
    app.use('/api/v1/accounting', createAccountingRouter({ verifyToken, dbExecutor: dbPool, enforceAppRole: true }));
    app.use('/api/v1/subledgers', createSubledgersRouter({ verifyToken, dbExecutor: dbPool, enforceAppRole: true }));
    app.use('/api', (_req, res) => {
      res.status(404).json({ ok: false, error: { code: 'API_ROUTE_NOT_FOUND', message: 'Not found' } });
    });
    app.use('/api', createApiErrorMiddleware());

    await new Promise<void>((resolve) => {
      server = app.listen(0, '127.0.0.1', () => {
        const addr = server.address();
        if (addr && typeof addr === 'object') {
          baseUrl = `http://127.0.0.1:${addr.port}`;
        }
        resolve();
      });
    });

    // Initialize COA + open Q1 fiscal periods for Tenant A & Tenant B
    await apiJson('/api/v1/accounting/coa/initialize-uae', {
      method: 'POST',
      token: 'token-a-acc',
      tenantId: tenantAId,
    });
    await apiJson('/api/v1/accounting/coa/initialize-uae', {
      method: 'POST',
      token: 'token-b-acc',
      tenantId: tenantBId,
    });

    const listCoaA = await apiJson<Array<{ id: string; accountCode: string }>>('/api/v1/accounting/coa', {
      token: 'token-a-acc',
      tenantId: tenantAId,
    });
    for (const acc of listCoaA.json.data || []) coaA.set(acc.accountCode, acc.id);

    const listCoaB = await apiJson<Array<{ id: string; accountCode: string }>>('/api/v1/accounting/coa', {
      token: 'token-b-acc',
      tenantId: tenantBId,
    });
    for (const acc of listCoaB.json.data || []) coaB.set(acc.accountCode, acc.id);

    const pJan = await apiJson<{ id: string }>('/api/v1/accounting/periods', {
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
    });
    janPeriodAId = pJan.json.data!.id;

    await apiJson('/api/v1/accounting/periods', {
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
    });

    await apiJson('/api/v1/accounting/periods', {
      method: 'POST',
      token: 'token-a-acc',
      tenantId: tenantAId,
      body: {
        periodCode: '2026-03',
        nameAr: 'مارس 2026',
        nameEn: 'March 2026',
        startDate: '2026-03-01',
        endDate: '2026-03-31',
      },
    });
  });

  after(async () => {
    await new Promise<void>((resolve) => server.close(() => resolve()));
    await pglite.close();
  });

  it('Verifies Phase 1C schema, NUMERIC(18,4) precision, and forced RLS across all 6 sub-ledger tables', async () => {
    const schema = await verifySubledgerSchema(dbPool);
    assert.equal(schema.migrationsTablePresent, true);
    assert.deepEqual(schema.appliedVersions, ['0001', '0002', '0003']);
    assert.equal(schema.missingTables.length, 0);
    assert.deepEqual(schema.rlsEnabledTables.sort(), [
      'ap_bills',
      'ar_invoices',
      'bank_statement_lines',
      'counterparties',
      'payment_allocations',
      'subledger_payments',
    ]);
    assert.deepEqual(schema.rlsForcedTables.sort(), [
      'ap_bills',
      'ar_invoices',
      'bank_statement_lines',
      'counterparties',
      'payment_allocations',
      'subledger_payments',
    ]);

    const numCols = await dbPool.query<{ table_name: string; column_name: string }>(
      `SELECT table_name, column_name
       FROM information_schema.columns
       WHERE table_schema = 'public'
         AND table_name IN ('ar_invoices', 'ap_bills', 'subledger_payments', 'bank_statement_lines')
         AND data_type = 'numeric'
         AND numeric_precision = 18
         AND numeric_scale = 4`
    );
    assert.ok(numCols.rows.length >= 20);
  });

  it('Manages counterparty sub-accounts with UAE TRN validation and control-account binding', async () => {
    // Viewer cannot create counterparty
    const viewerFail = await apiJson('/api/v1/subledgers/counterparties', {
      method: 'POST',
      token: 'token-a-view',
      tenantId: tenantAId,
      body: {
        counterpartyCode: 'CL-001',
        counterpartyType: 'CLIENT',
        nameAr: 'عميل',
        nameEn: 'Test Client',
        controlAccountId: coaA.get('1100')!,
      },
    });
    assert.equal(viewerFail.status, 403);

    // Bad 15-digit UAE TRN rejected
    const badTrn = await apiJson('/api/v1/subledgers/counterparties', {
      method: 'POST',
      token: 'token-a-acc',
      tenantId: tenantAId,
      body: {
        counterpartyCode: 'CL-001',
        counterpartyType: 'CLIENT',
        nameAr: 'إعمار العقارية',
        nameEn: 'Emaar Development PJSC',
        trnNumber: '12345',
        controlAccountId: coaA.get('1100')!,
      },
    });
    assert.equal(badTrn.status, 400);

    // Create Client sub-account (1100 + 1110)
    const cl = await apiJson<{ id: string; counterpartyCode: string }>('/api/v1/subledgers/counterparties', {
      method: 'POST',
      token: 'token-a-acc',
      tenantId: tenantAId,
      body: {
        counterpartyCode: 'CL-EMAAR-01',
        counterpartyType: 'CLIENT',
        nameAr: 'شركة تطوير دبي الرئيسية',
        nameEn: 'Dubai Master Developer PJSC',
        trnNumber: '100234567890003',
        controlAccountId: coaA.get('1100')!,
        retentionAccountId: coaA.get('1110')!,
        defaultRetentionPct: '10.0000',
        paymentTermsDays: 30,
      },
    });
    assert.equal(cl.status, 201);
    clientAId = cl.json.data!.id;

    // Create Subcontractor sub-account (2012 + 2020)
    const sub = await apiJson<{ id: string }>('/api/v1/subledgers/counterparties', {
      method: 'POST',
      token: 'token-a-acc',
      tenantId: tenantAId,
      body: {
        counterpartyCode: 'SC-MEP-01',
        counterpartyType: 'SUBCONTRACTOR',
        nameAr: 'مؤسسة الخليج للأعمال الكهروميكانيكية',
        nameEn: 'Gulf MEP Contracting LLC',
        trnNumber: '100555566660003',
        controlAccountId: coaA.get('2012')!,
        retentionAccountId: coaA.get('2020')!,
        defaultRetentionPct: '10.0000',
        paymentTermsDays: 45,
      },
    });
    assert.equal(sub.status, 201);
    subAId = sub.json.data!.id;
  });

  it('Posts AR IPC invoice with UAE VAT/advance/retention, collects partial receipt, rejects overpayment, releases retention, and reconciles 1100/1110 to 0.0000', async () => {
    // 1. Draft AR Invoice: Gross 200,000, Adv Recovery 20,000, Retention 20,000, VAT 5% on 180,000 = 9,000
    //    Net AR Receivable = 200,000 + 9,000 - 20,000 - 20,000 = 169,000.0000
    const draftInv = await apiJson<{
      id: string;
      status: string;
      netTaxableAed: string;
      vatAed: string;
      totalReceivableAed: string;
    }>('/api/v1/subledgers/ar/invoices', {
      method: 'POST',
      token: 'token-a-acc',
      tenantId: tenantAId,
      body: {
        clientId: clientAId,
        invoiceNumber: 'IPC-2026-001',
        projectRef: 'PRJ-MARINA-TOWER',
        issueDate: '2026-01-15',
        dueDate: '2026-02-14',
        grossCertifiedAed: '200000.0000',
        advanceRecoveryAed: '20000.0000',
        retentionHeldAed: '20000.0000',
        vatRatePct: '5.0000',
        description: 'Client Progress Certificate #1 - Substructure',
      },
    });
    assert.equal(draftInv.status, 201);
    assert.equal(draftInv.json.data?.status, 'DRAFT');
    assert.equal(draftInv.json.data?.netTaxableAed, '180000.0000');
    assert.equal(draftInv.json.data?.vatAed, '9000.0000');
    assert.equal(draftInv.json.data?.totalReceivableAed, '169000.0000');
    arInvoice1Id = draftInv.json.data!.id;

    // 2. Post AR Invoice -> atomically creates GL journal entry
    const postedInv = await apiJson<{
      status: string;
      journalEntryId: string;
      outstandingReceivableAed: string;
      outstandingRetentionAed: string;
    }>(`/api/v1/subledgers/ar/invoices/${arInvoice1Id}/post`, {
      method: 'POST',
      token: 'token-a-acc',
      tenantId: tenantAId,
      body: { idempotencyKey: 'post-ar-ipc-1' },
    });
    assert.equal(postedInv.status, 200);
    assert.equal(postedInv.json.data?.status, 'POSTED');
    assert.ok(postedInv.json.data?.journalEntryId);
    assert.equal(postedInv.json.data?.outstandingReceivableAed, '169000.0000');
    assert.equal(postedInv.json.data?.outstandingRetentionAed, '20000.0000');
    arInvoice1JeId = postedInv.json.data!.journalEntryId;

    // Duplicate posting rejected
    const dupPost = await apiJson(`/api/v1/subledgers/ar/invoices/${arInvoice1Id}/post`, {
      method: 'POST',
      token: 'token-a-acc',
      tenantId: tenantAId,
      body: {},
    });
    assert.equal(dupPost.status, 409);

    // 3. Collect partial receipt 100,000.0000 on 2026-02-20
    const rec = await apiJson<{
      id: string;
      amountAed: string;
      unallocatedAed: string;
      journalEntryId: string;
    }>('/api/v1/subledgers/payments', {
      method: 'POST',
      token: 'token-a-acc',
      tenantId: tenantAId,
      body: {
        direction: 'RECEIPT',
        paymentNumber: 'RCV-2026-001',
        counterpartyId: clientAId,
        bankAccountId: coaA.get('1020')!,
        paymentDate: '2026-02-20',
        paymentMethod: 'BANK_TRANSFER',
        referenceNo: 'FT-UAE-9001',
        amountAed: '100000.0000',
        idempotencyKey: 'pay-rcv-001',
        description: 'Partial settlement IPC-2026-001',
        allocations: [{ documentId: arInvoice1Id, allocatedAed: '100000.0000' }],
      },
    });
    assert.equal(rec.status, 201);
    assert.equal(rec.json.data?.unallocatedAed, '0.0000');
    receipt1JeId = rec.json.data!.journalEntryId;

    // Overpayment attempt (70,000 > 69,000 remaining) must fail 409 OVERPAYMENT_REJECTED
    const overpay = await apiJson('/api/v1/subledgers/payments', {
      method: 'POST',
      token: 'token-a-acc',
      tenantId: tenantAId,
      body: {
        direction: 'RECEIPT',
        paymentNumber: 'RCV-2026-OVER',
        counterpartyId: clientAId,
        bankAccountId: coaA.get('1020')!,
        paymentDate: '2026-02-22',
        paymentMethod: 'BANK_TRANSFER',
        referenceNo: 'FT-UAE-OVER',
        amountAed: '70000.0000',
        description: 'Overpayment test',
        allocations: [{ documentId: arInvoice1Id, allocatedAed: '70000.0000' }],
      },
    });
    assert.equal(overpay.status, 409);
    assert.equal(overpay.json.error?.code, 'OVERPAYMENT_REJECTED');

    // 4. Release 10,000.0000 AR retention on 2026-03-01 (moves 1110 -> 1100)
    const relOver = await apiJson(`/api/v1/subledgers/ar/invoices/${arInvoice1Id}/release-retention`, {
      method: 'POST',
      token: 'token-a-acc',
      tenantId: tenantAId,
      body: {
        releaseDate: '2026-03-01',
        releaseAmountAed: '25000.0000',
        referenceNo: 'TOC-OVER',
      },
    });
    assert.equal(relOver.status, 409);
    assert.equal(relOver.json.error?.code, 'RETENTION_EXCEEDS_HELD');

    const relOk = await apiJson<{
      invoice: {
        status: string;
        outstandingReceivableAed: string;
        outstandingRetentionAed: string;
      };
    }>(`/api/v1/subledgers/ar/invoices/${arInvoice1Id}/release-retention`, {
      method: 'POST',
      token: 'token-a-acc',
      tenantId: tenantAId,
      body: {
        releaseDate: '2026-03-01',
        releaseAmountAed: '10000.0000',
        referenceNo: 'TOC-2026-01',
        idempotencyKey: 'rel-ar-001',
      },
    });
    assert.equal(relOk.status, 201);
    assert.equal(relOk.json.data?.invoice.status, 'PARTIALLY_PAID');
    assert.equal(relOk.json.data?.invoice.outstandingReceivableAed, '79000.0000');
    assert.equal(relOk.json.data?.invoice.outstandingRetentionAed, '10000.0000');

    // 5. Verify AR Aging & 0.0000 GL Control Reconciliation as of 2026-03-10 (24 days past 2026-02-14 dueDate)
    const summary = await apiJson<{
      totals: { days1To30Aed: string; totalOpenAed: string; totalRetentionOpenAed: string };
      glReconciliation: Array<{
        controlAccountCode: string;
        subledgerOpenAed: string;
        glControlBalanceAed: string;
        varianceAed: string;
        isReconciled: boolean;
      }>;
    }>('/api/v1/subledgers/ar/summary?asOfDate=2026-03-10', {
      token: 'token-a-acc',
      tenantId: tenantAId,
    });
    assert.equal(summary.status, 200);
    assert.equal(summary.json.data?.totals.days1To30Aed, '79000.0000');
    assert.equal(summary.json.data?.totals.totalOpenAed, '79000.0000');
    assert.equal(summary.json.data?.totals.totalRetentionOpenAed, '10000.0000');
    assert.equal(summary.json.data?.glReconciliation.length, 2);
    for (const recRow of summary.json.data?.glReconciliation || []) {
      assert.equal(recRow.varianceAed, '0.0000');
      assert.equal(recRow.isReconciled, true);
    }
  });

  it('Posts AP Subcontractor Bill with Input VAT/retention, disburses payment, releases retention, and reconciles 2012/2020 to 0.0000', async () => {
    // Gross 100,000, Retention 10,000, Input VAT 5% = 5,000 -> Net Payable = 95,000.0000
    const draftBill = await apiJson<{
      id: string;
      vatRecoverableAed: string;
      totalPayableAed: string;
    }>('/api/v1/subledgers/ap/bills', {
      method: 'POST',
      token: 'token-a-acc',
      tenantId: tenantAId,
      body: {
        vendorId: subAId,
        billNumber: 'SCB-2026-001',
        supplierInvoiceNo: 'GULF-INV-881',
        projectRef: 'PRJ-MARINA-TOWER',
        billDate: '2026-02-05',
        dueDate: '2026-03-07',
        grossAmountAed: '100000.0000',
        retentionHeldAed: '10000.0000',
        vatRatePct: '5.0000',
        description: 'MEP First Fix Subcontractor Certificate #1',
      },
    });
    assert.equal(draftBill.status, 201);
    assert.equal(draftBill.json.data?.vatRecoverableAed, '5000.0000');
    assert.equal(draftBill.json.data?.totalPayableAed, '95000.0000');
    apBill1Id = draftBill.json.data!.id;

    const postedBill = await apiJson<{ status: string }>(`/api/v1/subledgers/ap/bills/${apBill1Id}/post`, {
      method: 'POST',
      token: 'token-a-acc',
      tenantId: tenantAId,
      body: { idempotencyKey: 'post-ap-bill-1' },
    });
    assert.equal(postedBill.status, 200);
    assert.equal(postedBill.json.data?.status, 'POSTED');

    // Payment direction mismatch rejected (DISBURSEMENT against CLIENT)
    const dirMismatch = await apiJson('/api/v1/subledgers/payments', {
      method: 'POST',
      token: 'token-a-acc',
      tenantId: tenantAId,
      body: {
        direction: 'DISBURSEMENT',
        paymentNumber: 'PAY-BAD-DIR',
        counterpartyId: clientAId,
        bankAccountId: coaA.get('1020')!,
        paymentDate: '2026-02-25',
        paymentMethod: 'BANK_TRANSFER',
        referenceNo: 'WT-BAD',
        amountAed: '1000.0000',
        description: 'Wrong counterparty type',
      },
    });
    assert.equal(dirMismatch.status, 400);
    assert.equal(dirMismatch.json.error?.code, 'PAYMENT_DIRECTION_MISMATCH');

    // Disburse 50,000.0000 toward SCB-2026-001
    const disb = await apiJson<{ journalEntryId: string }>('/api/v1/subledgers/payments', {
      method: 'POST',
      token: 'token-a-acc',
      tenantId: tenantAId,
      body: {
        direction: 'DISBURSEMENT',
        paymentNumber: 'PAY-2026-001',
        counterpartyId: subAId,
        bankAccountId: coaA.get('1020')!,
        paymentDate: '2026-02-25',
        paymentMethod: 'BANK_TRANSFER',
        referenceNo: 'WT-UAE-3001',
        amountAed: '50000.0000',
        idempotencyKey: 'pay-disb-001',
        description: 'Partial settlement MEP Cert #1',
        allocations: [{ documentId: apBill1Id, allocatedAed: '50000.0000' }],
      },
    });
    assert.equal(disb.status, 201);
    disbursement1JeId = disb.json.data!.journalEntryId;

    // Release 5,000.0000 subcontractor retention on 2026-03-10 -> open AP becomes 95k + 5k - 50k = 50,000.0000, retention = 5,000.0000
    const relAp = await apiJson<{
      bill: { outstandingPayableAed: string; outstandingRetentionAed: string };
    }>(`/api/v1/subledgers/ap/bills/${apBill1Id}/release-retention`, {
      method: 'POST',
      token: 'token-a-acc',
      tenantId: tenantAId,
      body: {
        releaseDate: '2026-03-10',
        releaseAmountAed: '5000.0000',
        referenceNo: 'SC-REL-01',
      },
    });
    assert.equal(relAp.status, 201);
    assert.equal(relAp.json.data?.bill.outstandingPayableAed, '50000.0000');
    assert.equal(relAp.json.data?.bill.outstandingRetentionAed, '5000.0000');

    const apSum = await apiJson<{
      totals: { totalOpenAed: string; totalRetentionOpenAed: string };
      glReconciliation: Array<{
        controlAccountCode: string;
        varianceAed: string;
        isReconciled: boolean;
      }>;
    }>('/api/v1/subledgers/ap/summary?asOfDate=2026-03-10', {
      token: 'token-a-acc',
      tenantId: tenantAId,
    });
    assert.equal(apSum.status, 200);
    assert.equal(apSum.json.data?.totals.totalOpenAed, '50000.0000');
    assert.equal(apSum.json.data?.totals.totalRetentionOpenAed, '5000.0000');
    assert.equal(apSum.json.data?.glReconciliation.length, 2);
    for (const r of apSum.json.data?.glReconciliation || []) {
      assert.equal(r.varianceAed, '0.0000');
      assert.equal(r.isReconciled, true);
    }

    // Whole Trial Balance remains strictly balanced across all AR + AP + Retention + VAT postings
    const tb = await apiJson<{ totals: { isBalanced: boolean; totalDebitAed: string; totalCreditAed: string } }>(
      '/api/v1/accounting/trial-balance',
      { token: 'token-a-acc', tenantId: tenantAId }
    );
    assert.equal(tb.status, 200);
    assert.equal(tb.json.data?.totals.isBalanced, true);
    assert.equal(tb.json.data?.totals.totalDebitAed, tb.json.data?.totals.totalCreditAed);
  });

  it('Imports bank statement lines, reconciles against GL bank lines, rejects mismatches, and proves reconciliation balance', async () => {
    const bankAccId = coaA.get('1020')!;

    // Import 3 bank statement lines: +100,000 receipt, -50,000 disbursement, -250 unbooked bank fee
    const imp = await apiJson<Array<{ id: string; bankRef: string }>>(
      '/api/v1/subledgers/bank/statements/import',
      {
        method: 'POST',
        token: 'token-a-acc',
        tenantId: tenantAId,
        body: {
          bankAccountId: bankAccId,
          lines: [
            {
              statementDate: '2026-02-20',
              bankRef: 'STMT-FT-9001',
              description: 'Inward Wire Dubai Master Dev',
              depositAed: '100000.0000',
              withdrawalAed: '0.0000',
              statementBalanceAed: '100000.0000',
            },
            {
              statementDate: '2026-02-25',
              bankRef: 'STMT-WT-3001',
              description: 'Outward Wire Gulf MEP',
              depositAed: '0.0000',
              withdrawalAed: '50000.0000',
              statementBalanceAed: '50000.0000',
            },
            {
              statementDate: '2026-02-28',
              bankRef: 'STMT-FEE-01',
              description: 'Monthly Corporate Banking Fee',
              depositAed: '0.0000',
              withdrawalAed: '250.0000',
              statementBalanceAed: '49750.0000',
            },
          ],
        },
      }
    );
    assert.equal(imp.status, 201);
    assert.equal(imp.json.data?.length, 3);
    stmtLineDepositId = imp.json.data![0].id;
    stmtLineWithdrawId = imp.json.data![1].id;

    // Fetch posted GL bank lines for 1020
    const ledger = await apiJson<Array<{ journalEntryId: string; journalLineId: string; debitAed: string; creditAed: string }>>(
      `/api/v1/accounting/ledger?accountId=${bankAccId}`,
      { token: 'token-a-acc', tenantId: tenantAId }
    );
    assert.equal(ledger.status, 200);
    const depositGlLine = ledger.json.data!.find((r) => r.journalEntryId === receipt1JeId)!;
    const withdrawGlLine = ledger.json.data!.find((r) => r.journalEntryId === disbursement1JeId)!;
    assert.equal(depositGlLine.debitAed, '100000.0000');
    assert.equal(withdrawGlLine.creditAed, '50000.0000');

    // Wrong amount match rejected
    const badMatch = await apiJson('/api/v1/subledgers/bank/reconcile', {
      method: 'POST',
      token: 'token-a-acc',
      tenantId: tenantAId,
      body: { statementLineId: stmtLineDepositId, journalLineId: withdrawGlLine.journalLineId },
    });
    assert.equal(badMatch.status, 400);
    assert.equal(badMatch.json.error?.code, 'BANK_MATCH_AMOUNT_MISMATCH');

    // Reconcile both matching lines cleanly
    const rec1 = await apiJson<{ matchStatus: string }>('/api/v1/subledgers/bank/reconcile', {
      method: 'POST',
      token: 'token-a-acc',
      tenantId: tenantAId,
      body: { statementLineId: stmtLineDepositId, journalLineId: depositGlLine.journalLineId },
    });
    assert.equal(rec1.status, 200);
    assert.equal(rec1.json.data?.matchStatus, 'RECONCILED');

    const rec2 = await apiJson<{ matchStatus: string }>('/api/v1/subledgers/bank/reconcile', {
      method: 'POST',
      token: 'token-a-acc',
      tenantId: tenantAId,
      body: { statementLineId: stmtLineWithdrawId, journalLineId: withdrawGlLine.journalLineId },
    });
    assert.equal(rec2.status, 200);
    assert.equal(rec2.json.data?.matchStatus, 'RECONCILED');

    // Double reconciliation rejected
    const doubleRec = await apiJson('/api/v1/subledgers/bank/reconcile', {
      method: 'POST',
      token: 'token-a-acc',
      tenantId: tenantAId,
      body: { statementLineId: stmtLineDepositId, journalLineId: depositGlLine.journalLineId },
    });
    assert.equal(doubleRec.status, 409);
    assert.equal(doubleRec.json.error?.code, 'ALREADY_RECONCILED');

    // Bank reconciliation proof matches GL (50,000.0000) and identifies unmatched fee (-250.0000)
    const proof = await apiJson<{
      glBookBalanceAed: string;
      reconciledGlNetAed: string;
      unreconciledGlNetAed: string;
      reconciledStatementNetAed: string;
      unmatchedStatementNetAed: string;
      matchedItemCount: number;
      unmatchedStatementCount: number;
      isStatementToMatchedGlEqual: boolean;
    }>(`/api/v1/subledgers/bank/reconciliation-proof?bankAccountId=${bankAccId}&asOfDate=2026-03-10`, {
      token: 'token-a-acc',
      tenantId: tenantAId,
    });
    assert.equal(proof.status, 200);
    assert.equal(proof.json.data?.glBookBalanceAed, '50000.0000');
    assert.equal(proof.json.data?.reconciledGlNetAed, '50000.0000');
    assert.equal(proof.json.data?.unreconciledGlNetAed, '0.0000');
    assert.equal(proof.json.data?.reconciledStatementNetAed, '50000.0000');
    assert.equal(proof.json.data?.unmatchedStatementNetAed, '-250.0000');
    assert.equal(proof.json.data?.matchedItemCount, 2);
    assert.equal(proof.json.data?.unmatchedStatementCount, 1);
    assert.equal(proof.json.data?.isStatementToMatchedGlEqual, true);
  });

  it('Enforces closed fiscal periods, cross-tenant RLS isolation, SQL immutability triggers, clean 0003 rollback, and operational stability', async () => {
    // 1. Soft-close Jan 2026 and verify sub-ledger posting into closed Jan rejects 409 PERIOD_CLOSED
    const closedJan = await apiJson(`/api/v1/accounting/periods/${janPeriodAId}/close`, {
      method: 'POST',
      token: 'token-a-acc',
      tenantId: tenantAId,
      body: { targetStatus: 'SOFT_CLOSED', reason: 'Jan month-end close' },
    });
    assert.equal(closedJan.status, 200);

    const closedInv = await apiJson<{ id: string }>('/api/v1/subledgers/ar/invoices', {
      method: 'POST',
      token: 'token-a-acc',
      tenantId: tenantAId,
      body: {
        clientId: clientAId,
        invoiceNumber: 'IPC-JAN-CLOSED',
        issueDate: '2026-01-28',
        dueDate: '2026-02-27',
        grossCertifiedAed: '10000.0000',
        description: 'Should not post in closed Jan',
      },
    });
    assert.equal(closedInv.status, 201);
    const postClosed = await apiJson(`/api/v1/subledgers/ar/invoices/${closedInv.json.data!.id}/post`, {
      method: 'POST',
      token: 'token-a-acc',
      tenantId: tenantAId,
      body: {},
    });
    assert.equal(postClosed.status, 409);
    assert.equal(postClosed.json.error?.code, 'PERIOD_CLOSED');

    // 2. Cross-tenant RLS isolation
    const tenantBCp = await apiJson<unknown[]>('/api/v1/subledgers/counterparties', {
      token: 'token-b-acc',
      tenantId: tenantBId,
    });
    assert.equal(tenantBCp.status, 200);
    assert.equal(tenantBCp.json.data?.length, 0);

    const crossHeader = await apiJson('/api/v1/subledgers/ar/invoices', {
      token: 'token-b-acc',
      tenantId: tenantAId,
    });
    assert.equal(crossHeader.status, 403);

    await withEmptyTenantContext(dbPool as unknown as DbExecutor, async (tx) => {
      for (const tbl of [
        'counterparties',
        'ar_invoices',
        'ap_bills',
        'subledger_payments',
        'payment_allocations',
        'bank_statement_lines',
      ]) {
        const res = await tx.query(`SELECT id FROM ${tbl}`);
        assert.equal(res.rows.length, 0, `Expected 0 rows on ${tbl} without tenant context`);
      }
    });

    // 3. SQL immutability triggers block tampering with posted AR invoices, payments & reconciled bank lines
    await assert.rejects(
      () =>
        withTenantContext(dbPool, { tenantId: tenantAId, userId: userAAccId, enforceAppRole: true }, async (tx) => {
          await tx.query(`UPDATE ar_invoices SET gross_certified_aed = 1.0000 WHERE id = $1`, [arInvoice1Id]);
        }),
      (err: unknown) => err instanceof DatabaseQueryError && err.code === 'RLS_OR_PERMISSION_DENIED'
    );

    await assert.rejects(
      () =>
        withTenantContext(dbPool, { tenantId: tenantAId, userId: userAAccId, enforceAppRole: true }, async (tx) => {
          await tx.query(`DELETE FROM subledger_payments`);
        }),
      (err: unknown) => err instanceof DatabaseQueryError && err.code === 'RLS_OR_PERMISSION_DENIED'
    );

    await assert.rejects(
      () =>
        withTenantContext(dbPool, { tenantId: tenantAId, userId: userAAccId, enforceAppRole: true }, async (tx) => {
          await tx.query(`UPDATE bank_statement_lines SET deposit_aed = 999.0000 WHERE id = $1`, [stmtLineDepositId]);
        }),
      (err: unknown) => err instanceof DatabaseQueryError && err.code === 'RLS_OR_PERMISSION_DENIED'
    );

    // Also verify posted JE linked to AR invoice cannot be mutated
    await assert.rejects(
      () =>
        withTenantContext(dbPool, { tenantId: tenantAId, userId: userAAccId, enforceAppRole: true }, async (tx) => {
          await tx.query(`UPDATE journal_entries SET description = 'HACK' WHERE id = $1`, [arInvoice1JeId]);
        }),
      (err: unknown) => err instanceof DatabaseQueryError && err.code === 'RLS_OR_PERMISSION_DENIED'
    );

    // 4. Operational stability: /api/health, malformed JSON -> 400 INVALID_JSON_BODY, unknown route -> 404
    const health = await apiJson<{ service: string; databaseConfigured: boolean }>('/api/health');
    assert.equal(health.status, 200);
    assert.equal(health.json.ok, true);
    assert.equal(health.json.data?.service, undefined); // top-level health shape
    assert.equal((health.json as unknown as { service: string }).service, 'al-bunyan-api');

    const malformed = await apiJson('/api/v1/subledgers/counterparties', {
      method: 'POST',
      token: 'token-a-acc',
      tenantId: tenantAId,
      rawBody: '{"brokenJson": ',
    });
    assert.equal(malformed.status, 400);
    assert.equal(malformed.json.error?.code, 'INVALID_JSON_BODY');

    const notFound = await apiJson('/api/nonexistent-route', {
      token: 'token-a-acc',
      tenantId: tenantAId,
    });
    assert.equal(notFound.status, 404);
    assert.equal(notFound.json.error?.code, 'API_ROUTE_NOT_FOUND');

    // 5. Clean 0003 migration rollback & re-application on isolated DB
    const isolated = new PGlite();
    try {
      const isoPool = createPgLitePoolAdapter(isolated);
      await runMigrationsUp(isoPool);
      const rb = await rollbackMigration(isoPool, '0003');
      assert.equal(rb, true);
      const downSchema = await verifySubledgerSchema(isoPool);
      assert.deepEqual(downSchema.appliedVersions, ['0001', '0002']);
      assert.equal(downSchema.tablesPresent.length, 0);
      assert.equal(downSchema.missingTables.length, 6);

      const upRes = await runMigrationsUp(isoPool);
      assert.deepEqual(upRes.applied, ['0003']);
      const upSchema = await verifySubledgerSchema(isoPool);
      assert.equal(upSchema.missingTables.length, 0);
      assert.equal(upSchema.rlsForcedTables.length, 6);
    } finally {
      await isolated.close();
    }
  });
});
