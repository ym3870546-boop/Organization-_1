import crypto from 'node:crypto';
import type { Pool } from 'pg';
import type { DbExecutor } from '../../../db/pool.ts';
import { assertValidUuid, withTenantContext } from '../../../db/tenantContext.ts';
import { UAE_STANDARD_CONSTRUCTION_COA } from '../constants/uaeStandardCoa.ts';
import type {
  AccountType,
  ChartOfAccountRecord,
  FinancialAuditLogRecord,
  FiscalPeriodRecord,
  FiscalPeriodStatus,
  GeneralLedgerEntryRow,
  JournalEntryRecord,
  JournalEntryType,
  JournalLineInput,
  JournalLineRecord,
  JournalStatus,
  NormalBalance,
  TrialBalanceAccountRow,
  TrialBalanceReport,
} from '../types/accounting.types.ts';
import {
  addDecimal4,
  formatDecimal4,
  parseDecimal4,
  subDecimal4,
} from '../utils/money.ts';

export interface AccountingTenantContext {
  tenantId: string;
  userId: string;
  firebaseUid?: string;
  isPlatformAdmin?: boolean;
  enforceAppRole?: boolean;
  requestId?: string;
}

export class AccountingDomainError extends Error {
  readonly code: string;
  readonly statusCode: number;

  constructor(code: string, message: string, statusCode = 400) {
    super(message);
    this.name = 'AccountingDomainError';
    this.code = code;
    this.statusCode = statusCode;
  }
}

export async function insertAuditInTx(
  tx: DbExecutor,
  args: {
    tenantId: string;
    actorUserId: string;
    actorFirebaseUid?: string;
    action: string;
    entityType: string;
    entityId: string;
    requestId?: string;
    payload?: Record<string, unknown>;
  }
): Promise<void> {
  const payloadJson = JSON.stringify(args.payload ?? {});
  const payloadSha256 = crypto.createHash('sha256').update(payloadJson, 'utf8').digest('hex');
  await tx.query(
    `INSERT INTO immutable_audit_logs (
       tenant_id,
       actor_user_id,
       actor_firebase_uid,
       action,
       entity_type,
       entity_id,
       request_id,
       payload,
       payload_sha256
     ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8::jsonb, $9)`,
    [
      args.tenantId,
      args.actorUserId,
      args.actorFirebaseUid || null,
      args.action,
      args.entityType,
      args.entityId,
      args.requestId || null,
      payloadJson,
      payloadSha256,
    ]
  );
}

async function allocateSequence(tx: DbExecutor, tenantId: string): Promise<bigint> {
  const res = await tx.query<{ last_seq: string | number }>(
    `INSERT INTO journal_sequences (tenant_id, last_seq)
     VALUES ($1, 1)
     ON CONFLICT (tenant_id)
     DO UPDATE SET last_seq = journal_sequences.last_seq + 1, updated_at = NOW()
     RETURNING last_seq::text`,
    [tenantId]
  );
  return BigInt(res.rows[0].last_seq);
}

function formatEntryNumber(prefix: 'DRF' | 'JE' | 'REV', entryDate: string, seq: bigint): string {
  const year = entryDate.slice(0, 4);
  return `${prefix}-${year}-${seq.toString().padStart(6, '0')}`;
}

function mapAccountRow(row: Record<string, unknown>): ChartOfAccountRecord {
  return {
    id: String(row.id),
    tenantId: String(row.tenant_id),
    accountCode: String(row.account_code),
    nameAr: String(row.name_ar),
    nameEn: String(row.name_en),
    accountType: row.account_type as AccountType,
    normalBalance: row.normal_balance as NormalBalance,
    parentAccountId: row.parent_account_id ? String(row.parent_account_id) : null,
    isControl: Boolean(row.is_control),
    isActive: Boolean(row.is_active),
    createdBy: row.created_by ? String(row.created_by) : null,
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
  };
}

function mapPeriodRow(row: Record<string, unknown>): FiscalPeriodRecord {
  return {
    id: String(row.id),
    tenantId: String(row.tenant_id),
    periodCode: String(row.period_code),
    nameAr: String(row.name_ar),
    nameEn: String(row.name_en),
    startDate: String(row.start_date).slice(0, 10),
    endDate: String(row.end_date).slice(0, 10),
    status: row.status as FiscalPeriodStatus,
    closedBy: row.closed_by ? String(row.closed_by) : null,
    closedAt: row.closed_at ? String(row.closed_at) : null,
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
  };
}

async function loadJournalWithLinesInTx(
  tx: DbExecutor,
  journalId: string
): Promise<JournalEntryRecord | null> {
  const entryRes = await tx.query<Record<string, unknown>>(
    `SELECT
       je.id,
       je.tenant_id,
       je.entry_number,
       je.period_id,
       fp.period_code,
       je.entry_date::text AS entry_date,
       je.entry_type,
       je.status,
       je.source_module,
       je.source_type,
       je.source_id,
       je.reference_no,
       je.idempotency_key,
       je.description,
       je.currency_code,
       je.reverses_entry_id,
       je.reversed_by_entry_id,
       je.created_by,
       je.posted_by,
       je.posted_at::text AS posted_at,
       je.created_at::text AS created_at,
       je.updated_at::text AS updated_at
     FROM journal_entries je
     JOIN fiscal_periods fp ON fp.id = je.period_id
     WHERE je.id = $1
     LIMIT 1`,
    [journalId]
  );

  const row = entryRes.rows[0];
  if (!row) return null;

  const linesRes = await tx.query<Record<string, unknown>>(
    `SELECT
       jl.id,
       jl.tenant_id,
       jl.journal_entry_id,
       jl.line_no,
       jl.account_id,
       coa.account_code,
       coa.name_ar AS account_name_ar,
       coa.name_en AS account_name_en,
       jl.debit_aed::text AS debit_aed,
       jl.credit_aed::text AS credit_aed,
       jl.description,
       jl.project_ref
     FROM journal_lines jl
     JOIN chart_of_accounts coa ON coa.id = jl.account_id
     WHERE jl.journal_entry_id = $1
     ORDER BY jl.line_no ASC`,
    [journalId]
  );

  let totalDebitScaled = 0n;
  let totalCreditScaled = 0n;
  const lines: JournalLineRecord[] = linesRes.rows.map((lr) => {
    const debitAed = formatDecimal4(parseDecimal4(String(lr.debit_aed)));
    const creditAed = formatDecimal4(parseDecimal4(String(lr.credit_aed)));
    totalDebitScaled += parseDecimal4(debitAed);
    totalCreditScaled += parseDecimal4(creditAed);
    return {
      id: String(lr.id),
      tenantId: String(lr.tenant_id),
      journalEntryId: String(lr.journal_entry_id),
      lineNo: Number(lr.line_no),
      accountId: String(lr.account_id),
      accountCode: String(lr.account_code),
      accountNameAr: String(lr.account_name_ar),
      accountNameEn: String(lr.account_name_en),
      debitAed,
      creditAed,
      description: String(lr.description ?? ''),
      projectRef: lr.project_ref ? String(lr.project_ref) : null,
    };
  });

  return {
    id: String(row.id),
    tenantId: String(row.tenant_id),
    entryNumber: String(row.entry_number),
    periodId: String(row.period_id),
    periodCode: String(row.period_code),
    entryDate: String(row.entry_date).slice(0, 10),
    entryType: row.entry_type as JournalEntryType,
    status: row.status as JournalStatus,
    sourceModule: String(row.source_module),
    sourceType: String(row.source_type),
    sourceId: String(row.source_id),
    referenceNo: String(row.reference_no),
    idempotencyKey: row.idempotency_key ? String(row.idempotency_key) : null,
    description: String(row.description),
    currencyCode: String(row.currency_code),
    reversesEntryId: row.reverses_entry_id ? String(row.reverses_entry_id) : null,
    reversedByEntryId: row.reversed_by_entry_id ? String(row.reversed_by_entry_id) : null,
    createdBy: String(row.created_by),
    postedBy: row.posted_by ? String(row.posted_by) : null,
    postedAt: row.posted_at ? String(row.posted_at) : null,
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
    totalDebitAed: formatDecimal4(totalDebitScaled),
    totalCreditAed: formatDecimal4(totalCreditScaled),
    lines,
  };
}

/**
 * Atomically creates & posts a balanced double-entry journal entry inside an active tenant transaction.
 * Used by sub-ledger modules (AR invoices, AP bills, payments, retention releases, bank reconciliations).
 */
export async function postSystemJournalInTx(
  tx: DbExecutor,
  ctx: AccountingTenantContext,
  input: {
    entryDate: string;
    entryType?: Exclude<JournalEntryType, 'REVERSAL'>;
    sourceModule: string;
    sourceType: string;
    sourceId: string;
    referenceNo: string;
    idempotencyKey?: string | null;
    description: string;
    lines: JournalLineInput[];
  }
): Promise<JournalEntryRecord> {
  if (input.lines.length < 2) {
    throw new AccountingDomainError('INSUFFICIENT_JOURNAL_LINES', 'Journal requires at least 2 lines.', 400);
  }

  let sumDebit = 0n;
  let sumCredit = 0n;
  for (const line of input.lines) {
    const d = parseDecimal4(line.debitAed);
    const c = parseDecimal4(line.creditAed);
    if ((d > 0n && c > 0n) || (d <= 0n && c <= 0n)) {
      throw new AccountingDomainError(
        'INVALID_JOURNAL_LINE',
        'Each journal line must have either positive debit or positive credit.',
        400
      );
    }
    sumDebit += d;
    sumCredit += c;
  }

  if (sumDebit <= 0n || sumDebit !== sumCredit) {
    throw new AccountingDomainError(
      'UNBALANCED_JOURNAL',
      `Sub-ledger journal is unbalanced (debit=${formatDecimal4(sumDebit)}, credit=${formatDecimal4(sumCredit)}).`,
      400
    );
  }

  if (input.idempotencyKey) {
    const dupIdem = await tx.query<{ id: string }>(
      `SELECT id FROM journal_entries WHERE idempotency_key = $1 LIMIT 1`,
      [input.idempotencyKey]
    );
    if (dupIdem.rows.length > 0) {
      throw new AccountingDomainError(
        'DUPLICATE_POSTING',
        `Journal with idempotencyKey "${input.idempotencyKey}" already exists.`,
        409
      );
    }
  }

  const dupSource = await tx.query<{ id: string }>(
    `SELECT id FROM journal_entries WHERE source_type = $1 AND source_id = $2 LIMIT 1`,
    [input.sourceType, input.sourceId]
  );
  if (dupSource.rows.length > 0) {
    throw new AccountingDomainError(
      'DUPLICATE_POSTING',
      `Journal for source (${input.sourceType}:${input.sourceId}) already exists.`,
      409
    );
  }

  const periodRes = await tx.query<{ id: string; status: FiscalPeriodStatus }>(
    `SELECT id, status
     FROM fiscal_periods
     WHERE $1::date BETWEEN start_date AND end_date
     LIMIT 1
     FOR SHARE`,
    [input.entryDate]
  );
  if (periodRes.rows.length === 0) {
    throw new AccountingDomainError(
      'FISCAL_PERIOD_NOT_FOUND',
      `No fiscal period covers entryDate ${input.entryDate}.`,
      400
    );
  }
  const period = periodRes.rows[0];
  if (period.status !== 'OPEN') {
    throw new AccountingDomainError(
      'PERIOD_CLOSED',
      `Cannot post sub-ledger journal into ${period.status} fiscal period.`,
      409
    );
  }

  const uniqueAccountIds = Array.from(new Set(input.lines.map((l) => l.accountId)));
  const accRes = await tx.query<{ id: string; is_active: boolean }>(
    `SELECT id, is_active FROM chart_of_accounts WHERE id = ANY($1::uuid[])`,
    [uniqueAccountIds]
  );
  if (accRes.rows.length !== uniqueAccountIds.length) {
    throw new AccountingDomainError(
      'INVALID_ACCOUNT_REFERENCE',
      'Referenced control/sub-ledger GL account does not exist in tenant Chart of Accounts.',
      400
    );
  }
  if (accRes.rows.some((a) => !a.is_active)) {
    throw new AccountingDomainError(
      'INACTIVE_ACCOUNT',
      'Cannot post sub-ledger transaction to an inactive GL account.',
      400
    );
  }

  const seq = await allocateSequence(tx, ctx.tenantId);
  const postedEntryNumber = formatEntryNumber('JE', input.entryDate, seq);

  // Insert DRAFT -> lines -> promote POSTED so trg_jl_immutability stays strictly active
  const entryRes = await tx.query<{ id: string }>(
    `INSERT INTO journal_entries (
       tenant_id, entry_number, period_id, entry_date, entry_type, status,
       source_module, source_type, source_id, reference_no, idempotency_key,
       description, currency_code, created_by
     ) VALUES ($1, $2, $3, $4::date, $5, 'DRAFT', $6, $7, $8, $9, $10, $11, 'AED', $12)
     RETURNING id`,
    [
      ctx.tenantId,
      postedEntryNumber,
      period.id,
      input.entryDate,
      input.entryType || 'STANDARD',
      input.sourceModule,
      input.sourceType,
      input.sourceId,
      input.referenceNo,
      input.idempotencyKey || null,
      input.description,
      ctx.userId,
    ]
  );
  const journalId = entryRes.rows[0].id;

  const insertedLines: Array<{ id: string; accountId: string; debitAed: string; creditAed: string }> = [];
  for (let i = 0; i < input.lines.length; i += 1) {
    const line = input.lines[i];
    const dStr = formatDecimal4(parseDecimal4(line.debitAed));
    const cStr = formatDecimal4(parseDecimal4(line.creditAed));
    const lineRes = await tx.query<{ id: string }>(
      `INSERT INTO journal_lines (
         tenant_id, journal_entry_id, line_no, account_id,
         debit_aed, credit_aed, description, project_ref
       ) VALUES ($1, $2, $3, $4, $5::numeric(18,4), $6::numeric(18,4), $7, $8)
       RETURNING id`,
      [
        ctx.tenantId,
        journalId,
        i + 1,
        line.accountId,
        dStr,
        cStr,
        line.description || '',
        line.projectRef || null,
      ]
    );
    insertedLines.push({
      id: lineRes.rows[0].id,
      accountId: line.accountId,
      debitAed: dStr,
      creditAed: cStr,
    });
  }

  const postedRes = await tx.query<{ posted_at: string }>(
    `UPDATE journal_entries
     SET status = 'POSTED',
         posted_by = $2,
         posted_at = NOW()
     WHERE id = $1
     RETURNING posted_at::text AS posted_at`,
    [journalId, ctx.userId]
  );
  const postedAt = postedRes.rows[0].posted_at;

  for (const line of insertedLines) {
    await tx.query(
      `INSERT INTO general_ledger_postings (
         tenant_id, journal_entry_id, journal_line_id, account_id, period_id,
         entry_date, entry_number, reference_no, source_module, source_type, source_id,
         debit_aed, credit_aed, posted_by, posted_at
       ) VALUES ($1, $2, $3, $4, $5, $6::date, $7, $8, $9, $10, $11, $12::numeric(18,4), $13::numeric(18,4), $14, $15::timestamptz)`,
      [
        ctx.tenantId,
        journalId,
        line.id,
        line.accountId,
        period.id,
        input.entryDate,
        postedEntryNumber,
        input.referenceNo,
        input.sourceModule,
        input.sourceType,
        input.sourceId,
        line.debitAed,
        line.creditAed,
        ctx.userId,
        postedAt,
      ]
    );
  }

  await insertAuditInTx(tx, {
    tenantId: ctx.tenantId,
    actorUserId: ctx.userId,
    actorFirebaseUid: ctx.firebaseUid,
    action: 'JOURNAL_POSTED',
    entityType: 'journal_entries',
    entityId: journalId,
    requestId: ctx.requestId,
    payload: {
      entryNumber: postedEntryNumber,
      sourceModule: input.sourceModule,
      sourceType: input.sourceType,
      sourceId: input.sourceId,
      totalDebitAed: formatDecimal4(sumDebit),
      totalCreditAed: formatDecimal4(sumCredit),
    },
  });

  const loaded = await loadJournalWithLinesInTx(tx, journalId);
  if (!loaded) {
    throw new AccountingDomainError('INTERNAL_ERROR', 'Failed to load system posted journal.', 500);
  }
  return loaded;
}

export class AccountingRepository {
  async listAccounts(
    db: DbExecutor | Pool,
    ctx: AccountingTenantContext,
    filters?: { accountType?: AccountType; activeOnly?: boolean }
  ): Promise<ChartOfAccountRecord[]> {
    return withTenantContext(db, ctx, async (tx) => {
      const clauses: string[] = [];
      const params: unknown[] = [];

      if (filters?.accountType) {
        params.push(filters.accountType);
        clauses.push(`account_type = $${params.length}`);
      }
      if (filters?.activeOnly) {
        clauses.push('is_active = TRUE');
      }

      const whereSql = clauses.length > 0 ? `WHERE ${clauses.join(' AND ')}` : '';
      const res = await tx.query<Record<string, unknown>>(
        `SELECT id, tenant_id, account_code, name_ar, name_en, account_type,
                normal_balance, parent_account_id, is_control, is_active,
                created_by, created_at::text, updated_at::text
         FROM chart_of_accounts
         ${whereSql}
         ORDER BY account_code ASC`,
        params
      );
      return res.rows.map(mapAccountRow);
    });
  }

  async createAccount(
    db: DbExecutor | Pool,
    ctx: AccountingTenantContext,
    input: {
      accountCode: string;
      nameAr: string;
      nameEn: string;
      accountType: AccountType;
      normalBalance: NormalBalance;
      parentAccountId?: string | null;
      isControl?: boolean;
    }
  ): Promise<ChartOfAccountRecord> {
    return withTenantContext(db, ctx, async (tx) => {
      const res = await tx.query<Record<string, unknown>>(
        `INSERT INTO chart_of_accounts (
           tenant_id, account_code, name_ar, name_en, account_type,
           normal_balance, parent_account_id, is_control, created_by
         ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
         RETURNING id, tenant_id, account_code, name_ar, name_en, account_type,
                   normal_balance, parent_account_id, is_control, is_active,
                   created_by, created_at::text, updated_at::text`,
        [
          ctx.tenantId,
          input.accountCode,
          input.nameAr,
          input.nameEn,
          input.accountType,
          input.normalBalance,
          input.parentAccountId || null,
          Boolean(input.isControl),
          ctx.userId,
        ]
      );

      const created = mapAccountRow(res.rows[0]);
      await insertAuditInTx(tx, {
        tenantId: ctx.tenantId,
        actorUserId: ctx.userId,
        actorFirebaseUid: ctx.firebaseUid,
        action: 'COA_ACCOUNT_CREATED',
        entityType: 'chart_of_accounts',
        entityId: created.id,
        requestId: ctx.requestId,
        payload: {
          accountCode: created.accountCode,
          accountType: created.accountType,
          normalBalance: created.normalBalance,
        },
      });
      return created;
    });
  }

  async updateAccount(
    db: DbExecutor | Pool,
    ctx: AccountingTenantContext,
    accountId: string,
    patch: { nameAr?: string; nameEn?: string; isActive?: boolean }
  ): Promise<ChartOfAccountRecord> {
    const safeAccountId = assertValidUuid(accountId, 'accountId');
    return withTenantContext(db, ctx, async (tx) => {
      const existing = await tx.query<Record<string, unknown>>(
        `SELECT id, is_control, is_active FROM chart_of_accounts WHERE id = $1 FOR UPDATE`,
        [safeAccountId]
      );
      if (existing.rows.length === 0) {
        throw new AccountingDomainError('ACCOUNT_NOT_FOUND', 'Account not found in tenant COA.', 404);
      }

      if (patch.isActive === false && Boolean(existing.rows[0].is_control)) {
        throw new AccountingDomainError(
          'CONTROL_ACCOUNT_PROTECTED',
          'Core control accounts cannot be deactivated.',
          409
        );
      }

      const res = await tx.query<Record<string, unknown>>(
        `UPDATE chart_of_accounts
         SET name_ar = COALESCE($2, name_ar),
             name_en = COALESCE($3, name_en),
             is_active = COALESCE($4, is_active)
         WHERE id = $1
         RETURNING id, tenant_id, account_code, name_ar, name_en, account_type,
                   normal_balance, parent_account_id, is_control, is_active,
                   created_by, created_at::text, updated_at::text`,
        [safeAccountId, patch.nameAr ?? null, patch.nameEn ?? null, patch.isActive ?? null]
      );

      const updated = mapAccountRow(res.rows[0]);
      await insertAuditInTx(tx, {
        tenantId: ctx.tenantId,
        actorUserId: ctx.userId,
        actorFirebaseUid: ctx.firebaseUid,
        action: 'COA_ACCOUNT_UPDATED',
        entityType: 'chart_of_accounts',
        entityId: updated.id,
        requestId: ctx.requestId,
        payload: patch as Record<string, unknown>,
      });
      return updated;
    });
  }

  async initializeStandardUaeCoa(
    db: DbExecutor | Pool,
    ctx: AccountingTenantContext
  ): Promise<{ insertedCount: number; totalCount: number }> {
    return withTenantContext(db, ctx, async (tx) => {
      let insertedCount = 0;
      for (const item of UAE_STANDARD_CONSTRUCTION_COA) {
        const res = await tx.query<{ id: string }>(
          `INSERT INTO chart_of_accounts (
             tenant_id, account_code, name_ar, name_en, account_type,
             normal_balance, is_control, is_active, created_by
           ) VALUES ($1, $2, $3, $4, $5, $6, $7, TRUE, $8)
           ON CONFLICT (tenant_id, account_code) DO NOTHING
           RETURNING id`,
          [
            ctx.tenantId,
            item.accountCode,
            item.nameAr,
            item.nameEn,
            item.accountType,
            item.normalBalance,
            item.isControl,
            ctx.userId,
          ]
        );
        if (res.rows.length > 0) insertedCount += 1;
      }

      const countRes = await tx.query<{ total: string }>(
        `SELECT COUNT(*)::text AS total FROM chart_of_accounts`
      );
      const totalCount = Number(countRes.rows[0]?.total || 0);

      await insertAuditInTx(tx, {
        tenantId: ctx.tenantId,
        actorUserId: ctx.userId,
        actorFirebaseUid: ctx.firebaseUid,
        action: 'COA_UAE_STANDARD_INITIALIZED',
        entityType: 'chart_of_accounts',
        entityId: ctx.tenantId,
        requestId: ctx.requestId,
        payload: { insertedCount, totalCount },
      });

      return { insertedCount, totalCount };
    });
  }

  async listFiscalPeriods(
    db: DbExecutor | Pool,
    ctx: AccountingTenantContext
  ): Promise<FiscalPeriodRecord[]> {
    return withTenantContext(db, ctx, async (tx) => {
      const res = await tx.query<Record<string, unknown>>(
        `SELECT id, tenant_id, period_code, name_ar, name_en,
                start_date::text, end_date::text, status, closed_by,
                closed_at::text, created_at::text, updated_at::text
         FROM fiscal_periods
         ORDER BY start_date ASC`
      );
      return res.rows.map(mapPeriodRow);
    });
  }

  async createFiscalPeriod(
    db: DbExecutor | Pool,
    ctx: AccountingTenantContext,
    input: {
      periodCode: string;
      nameAr: string;
      nameEn: string;
      startDate: string;
      endDate: string;
    }
  ): Promise<FiscalPeriodRecord> {
    return withTenantContext(db, ctx, async (tx) => {
      const res = await tx.query<Record<string, unknown>>(
        `INSERT INTO fiscal_periods (
           tenant_id, period_code, name_ar, name_en, start_date, end_date, status
         ) VALUES ($1, $2, $3, $4, $5::date, $6::date, 'OPEN')
         RETURNING id, tenant_id, period_code, name_ar, name_en,
                   start_date::text, end_date::text, status, closed_by,
                   closed_at::text, created_at::text, updated_at::text`,
        [ctx.tenantId, input.periodCode, input.nameAr, input.nameEn, input.startDate, input.endDate]
      );
      const period = mapPeriodRow(res.rows[0]);
      await insertAuditInTx(tx, {
        tenantId: ctx.tenantId,
        actorUserId: ctx.userId,
        actorFirebaseUid: ctx.firebaseUid,
        action: 'FISCAL_PERIOD_CREATED',
        entityType: 'fiscal_periods',
        entityId: period.id,
        requestId: ctx.requestId,
        payload: {
          periodCode: period.periodCode,
          startDate: period.startDate,
          endDate: period.endDate,
        },
      });
      return period;
    });
  }

  async closeFiscalPeriod(
    db: DbExecutor | Pool,
    ctx: AccountingTenantContext,
    periodId: string,
    targetStatus: Extract<FiscalPeriodStatus, 'SOFT_CLOSED' | 'LOCKED'>,
    reason = 'Period close'
  ): Promise<FiscalPeriodRecord> {
    const safePeriodId = assertValidUuid(periodId, 'periodId');
    return withTenantContext(db, ctx, async (tx) => {
      const existing = await tx.query<Record<string, unknown>>(
        `SELECT id, status, period_code FROM fiscal_periods WHERE id = $1 FOR UPDATE`,
        [safePeriodId]
      );
      if (existing.rows.length === 0) {
        throw new AccountingDomainError('FISCAL_PERIOD_NOT_FOUND', 'Fiscal period not found.', 404);
      }

      const currentStatus = existing.rows[0].status as FiscalPeriodStatus;
      if (currentStatus === 'LOCKED') {
        throw new AccountingDomainError(
          'FISCAL_PERIOD_ALREADY_LOCKED',
          'Fiscal period is already permanently LOCKED.',
          409
        );
      }
      if (currentStatus === 'SOFT_CLOSED' && targetStatus === 'SOFT_CLOSED') {
        throw new AccountingDomainError(
          'FISCAL_PERIOD_ALREADY_CLOSED',
          'Fiscal period is already SOFT_CLOSED.',
          409
        );
      }

      const draftCountRes = await tx.query<{ cnt: string }>(
        `SELECT COUNT(*)::text AS cnt
         FROM journal_entries
         WHERE period_id = $1 AND status = 'DRAFT'`,
        [safePeriodId]
      );
      const draftCount = Number(draftCountRes.rows[0]?.cnt || 0);
      if (targetStatus === 'LOCKED' && draftCount > 0) {
        throw new AccountingDomainError(
          'OPEN_DRAFTS_IN_PERIOD',
          `Cannot LOCK fiscal period while ${draftCount} draft journal(s) remain unposted.`,
          409
        );
      }

      const res = await tx.query<Record<string, unknown>>(
        `UPDATE fiscal_periods
         SET status = $2,
             closed_by = $3,
             closed_at = NOW()
         WHERE id = $1
         RETURNING id, tenant_id, period_code, name_ar, name_en,
                   start_date::text, end_date::text, status, closed_by,
                   closed_at::text, created_at::text, updated_at::text`,
        [safePeriodId, targetStatus, ctx.userId]
      );

      const updated = mapPeriodRow(res.rows[0]);
      await insertAuditInTx(tx, {
        tenantId: ctx.tenantId,
        actorUserId: ctx.userId,
        actorFirebaseUid: ctx.firebaseUid,
        action: targetStatus === 'LOCKED' ? 'FISCAL_PERIOD_LOCKED' : 'FISCAL_PERIOD_SOFT_CLOSED',
        entityType: 'fiscal_periods',
        entityId: updated.id,
        requestId: ctx.requestId,
        payload: {
          periodCode: updated.periodCode,
          previousStatus: currentStatus,
          newStatus: targetStatus,
          reason,
        },
      });
      return updated;
    });
  }

  async createDraftJournal(
    db: DbExecutor | Pool,
    ctx: AccountingTenantContext,
    input: {
      entryDate: string;
      entryType: Exclude<JournalEntryType, 'REVERSAL'>;
      sourceModule: string;
      sourceType: string;
      sourceId: string;
      referenceNo: string;
      idempotencyKey?: string | null;
      description: string;
      lines: JournalLineInput[];
    }
  ): Promise<JournalEntryRecord> {
    return withTenantContext(db, ctx, async (tx) => {
      // Check duplicate source/idempotency explicitly for clear 409 domain code
      if (input.idempotencyKey) {
        const dupIdem = await tx.query<{ id: string }>(
          `SELECT id FROM journal_entries WHERE idempotency_key = $1 LIMIT 1`,
          [input.idempotencyKey]
        );
        if (dupIdem.rows.length > 0) {
          throw new AccountingDomainError(
            'DUPLICATE_POSTING',
            `Journal with idempotencyKey "${input.idempotencyKey}" already exists.`,
            409
          );
        }
      }

      const dupSource = await tx.query<{ id: string }>(
        `SELECT id FROM journal_entries WHERE source_type = $1 AND source_id = $2 LIMIT 1`,
        [input.sourceType, input.sourceId]
      );
      if (dupSource.rows.length > 0) {
        throw new AccountingDomainError(
          'DUPLICATE_POSTING',
          `Journal for source (${input.sourceType}:${input.sourceId}) already exists.`,
          409
        );
      }

      const periodRes = await tx.query<{ id: string; status: FiscalPeriodStatus }>(
        `SELECT id, status
         FROM fiscal_periods
         WHERE $1::date BETWEEN start_date AND end_date
         LIMIT 1
         FOR SHARE`,
        [input.entryDate]
      );
      if (periodRes.rows.length === 0) {
        throw new AccountingDomainError(
          'FISCAL_PERIOD_NOT_FOUND',
          `No fiscal period covers entryDate ${input.entryDate}.`,
          400
        );
      }
      const period = periodRes.rows[0];
      if (period.status !== 'OPEN') {
        throw new AccountingDomainError(
          'PERIOD_CLOSED',
          `Cannot create draft journal in ${period.status} fiscal period.`,
          409
        );
      }

      // Verify all referenced accounts belong to this tenant and are active
      const uniqueAccountIds = Array.from(new Set(input.lines.map((l) => l.accountId)));
      const accRes = await tx.query<{ id: string; is_active: boolean }>(
        `SELECT id, is_active FROM chart_of_accounts WHERE id = ANY($1::uuid[])`,
        [uniqueAccountIds]
      );
      if (accRes.rows.length !== uniqueAccountIds.length) {
        throw new AccountingDomainError(
          'INVALID_ACCOUNT_REFERENCE',
          'One or more journal line accountId values do not exist in tenant Chart of Accounts.',
          400
        );
      }
      if (accRes.rows.some((a) => !a.is_active)) {
        throw new AccountingDomainError(
          'INACTIVE_ACCOUNT',
          'Cannot create journal line against an inactive account.',
          400
        );
      }

      const seq = await allocateSequence(tx, ctx.tenantId);
      const entryNumber = formatEntryNumber('DRF', input.entryDate, seq);

      const entryRes = await tx.query<{ id: string }>(
        `INSERT INTO journal_entries (
           tenant_id, entry_number, period_id, entry_date, entry_type, status,
           source_module, source_type, source_id, reference_no, idempotency_key,
           description, currency_code, created_by
         ) VALUES ($1, $2, $3, $4::date, $5, 'DRAFT', $6, $7, $8, $9, $10, $11, 'AED', $12)
         RETURNING id`,
        [
          ctx.tenantId,
          entryNumber,
          period.id,
          input.entryDate,
          input.entryType,
          input.sourceModule,
          input.sourceType,
          input.sourceId,
          input.referenceNo,
          input.idempotencyKey || null,
          input.description,
          ctx.userId,
        ]
      );
      const journalId = entryRes.rows[0].id;

      for (let i = 0; i < input.lines.length; i += 1) {
        const line = input.lines[i];
        await tx.query(
          `INSERT INTO journal_lines (
             tenant_id, journal_entry_id, line_no, account_id,
             debit_aed, credit_aed, description, project_ref
           ) VALUES ($1, $2, $3, $4, $5::numeric(18,4), $6::numeric(18,4), $7, $8)`,
          [
            ctx.tenantId,
            journalId,
            i + 1,
            line.accountId,
            line.debitAed,
            line.creditAed,
            line.description || '',
            line.projectRef || null,
          ]
        );
      }

      await insertAuditInTx(tx, {
        tenantId: ctx.tenantId,
        actorUserId: ctx.userId,
        actorFirebaseUid: ctx.firebaseUid,
        action: 'JOURNAL_DRAFT_CREATED',
        entityType: 'journal_entries',
        entityId: journalId,
        requestId: ctx.requestId,
        payload: {
          entryNumber,
          entryDate: input.entryDate,
          sourceType: input.sourceType,
          sourceId: input.sourceId,
          lineCount: input.lines.length,
        },
      });

      const created = await loadJournalWithLinesInTx(tx, journalId);
      if (!created) {
        throw new AccountingDomainError('INTERNAL_ERROR', 'Failed to load created draft journal.', 500);
      }
      return created;
    });
  }

  async updateDraftJournal(
    db: DbExecutor | Pool,
    ctx: AccountingTenantContext,
    journalId: string,
    input: {
      entryDate: string;
      entryType?: Exclude<JournalEntryType, 'REVERSAL'>;
      referenceNo: string;
      description: string;
      lines: JournalLineInput[];
    }
  ): Promise<JournalEntryRecord> {
    const safeJournalId = assertValidUuid(journalId, 'journalId');
    return withTenantContext(db, ctx, async (tx) => {
      const existingRes = await tx.query<{ status: JournalStatus; entry_type: JournalEntryType }>(
        `SELECT status, entry_type FROM journal_entries WHERE id = $1 FOR UPDATE`,
        [safeJournalId]
      );
      if (existingRes.rows.length === 0) {
        throw new AccountingDomainError('JOURNAL_NOT_FOUND', 'Journal entry not found.', 404);
      }
      if (existingRes.rows[0].status !== 'DRAFT') {
        throw new AccountingDomainError(
          'POSTED_JOURNAL_IMMUTABLE',
          `Journal entry is ${existingRes.rows[0].status} and cannot be edited; create a reversal entry instead.`,
          409
        );
      }

      const periodRes = await tx.query<{ id: string; status: FiscalPeriodStatus }>(
        `SELECT id, status
         FROM fiscal_periods
         WHERE $1::date BETWEEN start_date AND end_date
         LIMIT 1
         FOR SHARE`,
        [input.entryDate]
      );
      if (periodRes.rows.length === 0) {
        throw new AccountingDomainError(
          'FISCAL_PERIOD_NOT_FOUND',
          `No fiscal period covers entryDate ${input.entryDate}.`,
          400
        );
      }
      if (periodRes.rows[0].status !== 'OPEN') {
        throw new AccountingDomainError(
          'PERIOD_CLOSED',
          `Cannot move draft journal into ${periodRes.rows[0].status} fiscal period.`,
          409
        );
      }

      const uniqueAccountIds = Array.from(new Set(input.lines.map((l) => l.accountId)));
      const accRes = await tx.query<{ id: string; is_active: boolean }>(
        `SELECT id, is_active FROM chart_of_accounts WHERE id = ANY($1::uuid[])`,
        [uniqueAccountIds]
      );
      if (accRes.rows.length !== uniqueAccountIds.length) {
        throw new AccountingDomainError(
          'INVALID_ACCOUNT_REFERENCE',
          'One or more accountId values do not exist in tenant Chart of Accounts.',
          400
        );
      }
      if (accRes.rows.some((a) => !a.is_active)) {
        throw new AccountingDomainError(
          'INACTIVE_ACCOUNT',
          'Cannot assign journal line to an inactive account.',
          400
        );
      }

      await tx.query(
        `UPDATE journal_entries
         SET period_id = $2,
             entry_date = $3::date,
             entry_type = $4,
             reference_no = $5,
             description = $6
         WHERE id = $1`,
        [
          safeJournalId,
          periodRes.rows[0].id,
          input.entryDate,
          input.entryType || existingRes.rows[0].entry_type,
          input.referenceNo,
          input.description,
        ]
      );

      await tx.query(`DELETE FROM journal_lines WHERE journal_entry_id = $1`, [safeJournalId]);

      for (let i = 0; i < input.lines.length; i += 1) {
        const line = input.lines[i];
        await tx.query(
          `INSERT INTO journal_lines (
             tenant_id, journal_entry_id, line_no, account_id,
             debit_aed, credit_aed, description, project_ref
           ) VALUES ($1, $2, $3, $4, $5::numeric(18,4), $6::numeric(18,4), $7, $8)`,
          [
            ctx.tenantId,
            safeJournalId,
            i + 1,
            line.accountId,
            line.debitAed,
            line.creditAed,
            line.description || '',
            line.projectRef || null,
          ]
        );
      }

      await insertAuditInTx(tx, {
        tenantId: ctx.tenantId,
        actorUserId: ctx.userId,
        actorFirebaseUid: ctx.firebaseUid,
        action: 'JOURNAL_DRAFT_UPDATED',
        entityType: 'journal_entries',
        entityId: safeJournalId,
        requestId: ctx.requestId,
        payload: {
          entryDate: input.entryDate,
          referenceNo: input.referenceNo,
          lineCount: input.lines.length,
        },
      });

      const updated = await loadJournalWithLinesInTx(tx, safeJournalId);
      if (!updated) {
        throw new AccountingDomainError('INTERNAL_ERROR', 'Failed to load updated draft journal.', 500);
      }
      return updated;
    });
  }

  async postJournal(
    db: DbExecutor | Pool,
    ctx: AccountingTenantContext,
    journalId: string,
    options?: { idempotencyKey?: string }
  ): Promise<JournalEntryRecord> {
    const safeJournalId = assertValidUuid(journalId, 'journalId');
    return withTenantContext(db, ctx, async (tx) => {
      if (options?.idempotencyKey) {
        const existingIdem = await tx.query<{ id: string }>(
          `SELECT id FROM journal_entries WHERE idempotency_key = $1 AND id <> $2 LIMIT 1`,
          [options.idempotencyKey, safeJournalId]
        );
        if (existingIdem.rows.length > 0) {
          throw new AccountingDomainError(
            'DUPLICATE_POSTING',
            `Posting idempotencyKey "${options.idempotencyKey}" has already been used.`,
            409
          );
        }
      }

      const entryRes = await tx.query<Record<string, unknown>>(
        `SELECT id, tenant_id, entry_number, period_id, entry_date::text AS entry_date,
                entry_type, status, source_module, source_type, source_id, reference_no,
                idempotency_key
         FROM journal_entries
         WHERE id = $1
         FOR UPDATE`,
        [safeJournalId]
      );
      if (entryRes.rows.length === 0) {
        throw new AccountingDomainError('JOURNAL_NOT_FOUND', 'Journal entry not found.', 404);
      }

      const entry = entryRes.rows[0];
      if (entry.status !== 'DRAFT') {
        throw new AccountingDomainError(
          'DUPLICATE_POSTING',
          `Journal entry ${String(entry.entry_number)} is already ${String(entry.status)} and cannot be re-posted.`,
          409
        );
      }

      if (
        options?.idempotencyKey &&
        entry.idempotency_key &&
        String(entry.idempotency_key) !== options.idempotencyKey
      ) {
        throw new AccountingDomainError(
          'IDEMPOTENCY_KEY_MISMATCH',
          `Journal already holds idempotencyKey "${String(entry.idempotency_key)}" and cannot be overwritten.`,
          409
        );
      }

      const periodRes = await tx.query<{ status: FiscalPeriodStatus; start_date: string; end_date: string }>(
        `SELECT status, start_date::text, end_date::text
         FROM fiscal_periods
         WHERE id = $1
         FOR SHARE`,
        [entry.period_id]
      );
      if (periodRes.rows.length === 0) {
        throw new AccountingDomainError('FISCAL_PERIOD_NOT_FOUND', 'Fiscal period not found.', 404);
      }
      const period = periodRes.rows[0];
      if (period.status !== 'OPEN') {
        throw new AccountingDomainError(
          'PERIOD_CLOSED',
          `Cannot post journal into ${period.status} fiscal period.`,
          409
        );
      }

      const linesRes = await tx.query<Record<string, unknown>>(
        `SELECT jl.id, jl.account_id, jl.debit_aed::text AS debit_aed, jl.credit_aed::text AS credit_aed,
                coa.is_active
         FROM journal_lines jl
         JOIN chart_of_accounts coa ON coa.id = jl.account_id
         WHERE jl.journal_entry_id = $1
         ORDER BY jl.line_no ASC`,
        [safeJournalId]
      );
      if (linesRes.rows.length < 2) {
        throw new AccountingDomainError(
          'INSUFFICIENT_JOURNAL_LINES',
          'Journal entry must have at least 2 lines before posting.',
          400
        );
      }
      if (linesRes.rows.some((r) => !r.is_active)) {
        throw new AccountingDomainError(
          'INACTIVE_ACCOUNT',
          'Cannot post journal referencing an inactive account.',
          400
        );
      }

      // Authoritative fixed-point BigInt balance verification (never floating point)
      let sumDebit = 0n;
      let sumCredit = 0n;
      for (const line of linesRes.rows) {
        sumDebit += parseDecimal4(String(line.debit_aed));
        sumCredit += parseDecimal4(String(line.credit_aed));
      }
      if (sumDebit <= 0n || sumDebit !== sumCredit) {
        throw new AccountingDomainError(
          'UNBALANCED_JOURNAL',
          `Journal entry is unbalanced (SUM(debit)=${formatDecimal4(sumDebit)} AED, SUM(credit)=${formatDecimal4(sumCredit)} AED).`,
          400
        );
      }

      const entryDateStr = String(entry.entry_date).slice(0, 10);
      const seq = await allocateSequence(tx, ctx.tenantId);
      const postedEntryNumber = formatEntryNumber('JE', entryDateStr, seq);

      const postedRes = await tx.query<{ posted_at: string }>(
        `UPDATE journal_entries
         SET status = 'POSTED',
             entry_number = $2,
             posted_by = $3,
             posted_at = NOW(),
             idempotency_key = COALESCE($4, idempotency_key)
         WHERE id = $1
         RETURNING posted_at::text AS posted_at`,
        [safeJournalId, postedEntryNumber, ctx.userId, options?.idempotencyKey || null]
      );
      const postedAt = postedRes.rows[0].posted_at;

      for (const line of linesRes.rows) {
        await tx.query(
          `INSERT INTO general_ledger_postings (
             tenant_id, journal_entry_id, journal_line_id, account_id, period_id,
             entry_date, entry_number, reference_no, source_module, source_type, source_id,
             debit_aed, credit_aed, posted_by, posted_at
           ) VALUES ($1, $2, $3, $4, $5, $6::date, $7, $8, $9, $10, $11, $12::numeric(18,4), $13::numeric(18,4), $14, $15::timestamptz)`,
          [
            ctx.tenantId,
            safeJournalId,
            line.id,
            line.account_id,
            entry.period_id,
            entryDateStr,
            postedEntryNumber,
            entry.reference_no,
            entry.source_module,
            entry.source_type,
            entry.source_id,
            line.debit_aed,
            line.credit_aed,
            ctx.userId,
            postedAt,
          ]
        );
      }

      await insertAuditInTx(tx, {
        tenantId: ctx.tenantId,
        actorUserId: ctx.userId,
        actorFirebaseUid: ctx.firebaseUid,
        action: 'JOURNAL_POSTED',
        entityType: 'journal_entries',
        entityId: safeJournalId,
        requestId: ctx.requestId,
        payload: {
          entryNumber: postedEntryNumber,
          periodId: entry.period_id,
          entryDate: entryDateStr,
          totalDebitAed: formatDecimal4(sumDebit),
          totalCreditAed: formatDecimal4(sumCredit),
          lineCount: linesRes.rows.length,
        },
      });

      const loaded = await loadJournalWithLinesInTx(tx, safeJournalId);
      if (!loaded) {
        throw new AccountingDomainError('INTERNAL_ERROR', 'Failed to load posted journal.', 500);
      }
      return loaded;
    });
  }

  async reverseJournal(
    db: DbExecutor | Pool,
    ctx: AccountingTenantContext,
    journalId: string,
    input: { reversalDate: string; reason: string; idempotencyKey?: string }
  ): Promise<{ original: JournalEntryRecord; reversal: JournalEntryRecord }> {
    const safeJournalId = assertValidUuid(journalId, 'journalId');
    return withTenantContext(db, ctx, async (tx) => {
      if (input.idempotencyKey) {
        const dupIdem = await tx.query<{ id: string }>(
          `SELECT id FROM journal_entries WHERE idempotency_key = $1 LIMIT 1`,
          [input.idempotencyKey]
        );
        if (dupIdem.rows.length > 0) {
          throw new AccountingDomainError(
            'DUPLICATE_POSTING',
            `Reversal with idempotencyKey "${input.idempotencyKey}" already exists.`,
            409
          );
        }
      }

      const origRes = await tx.query<Record<string, unknown>>(
        `SELECT id, entry_number, status, reversed_by_entry_id, reference_no, description
         FROM journal_entries
         WHERE id = $1
         FOR UPDATE`,
        [safeJournalId]
      );
      if (origRes.rows.length === 0) {
        throw new AccountingDomainError('JOURNAL_NOT_FOUND', 'Journal entry not found.', 404);
      }
      const orig = origRes.rows[0];
      if (orig.status === 'DRAFT') {
        throw new AccountingDomainError(
          'CANNOT_REVERSE_DRAFT',
          'Draft journal entries have not been posted and should be edited instead of reversed.',
          409
        );
      }
      if (orig.status === 'REVERSED' || orig.reversed_by_entry_id) {
        throw new AccountingDomainError(
          'JOURNAL_ALREADY_REVERSED',
          `Journal entry ${String(orig.entry_number)} has already been reversed.`,
          409
        );
      }

      const periodRes = await tx.query<{ id: string; status: FiscalPeriodStatus }>(
        `SELECT id, status
         FROM fiscal_periods
         WHERE $1::date BETWEEN start_date AND end_date
         LIMIT 1
         FOR SHARE`,
        [input.reversalDate]
      );
      if (periodRes.rows.length === 0) {
        throw new AccountingDomainError(
          'FISCAL_PERIOD_NOT_FOUND',
          `No fiscal period covers reversalDate ${input.reversalDate}.`,
          400
        );
      }
      if (periodRes.rows[0].status !== 'OPEN') {
        throw new AccountingDomainError(
          'PERIOD_CLOSED',
          `Cannot post reversal entry into ${periodRes.rows[0].status} fiscal period.`,
          409
        );
      }

      const origLinesRes = await tx.query<Record<string, unknown>>(
        `SELECT line_no, account_id, debit_aed::text AS debit_aed, credit_aed::text AS credit_aed,
                description, project_ref
         FROM journal_lines
         WHERE journal_entry_id = $1
         ORDER BY line_no ASC`,
        [safeJournalId]
      );

      const seq = await allocateSequence(tx, ctx.tenantId);
      const revNumber = formatEntryNumber('REV', input.reversalDate, seq);
      const reversalDescription = `Reversal of ${String(orig.entry_number)}: ${input.reason}`.slice(0, 500);

      const revInsertRes = await tx.query<{ id: string }>(
        `INSERT INTO journal_entries (
           tenant_id, entry_number, period_id, entry_date, entry_type, status,
           source_module, source_type, source_id, reference_no, idempotency_key,
           description, currency_code, reverses_entry_id, created_by
         ) VALUES (
           $1, $2, $3, $4::date, 'REVERSAL', 'DRAFT',
           'ACCOUNTING_REVERSAL', 'REVERSAL', $5, $6, $7,
           $8, 'AED', $9, $10
         )
         RETURNING id`,
        [
          ctx.tenantId,
          revNumber,
          periodRes.rows[0].id,
          input.reversalDate,
          safeJournalId,
          `REV-${String(orig.reference_no)}`.slice(0, 128),
          input.idempotencyKey || null,
          reversalDescription,
          safeJournalId,
          ctx.userId,
        ]
      );
      const reversalId = revInsertRes.rows[0].id;

      const insertedRevLines: Array<{
        lineId: string;
        accountId: unknown;
        contraDebit: string;
        contraCredit: string;
      }> = [];

      for (const line of origLinesRes.rows) {
        // Contra swap: debit <-> credit
        const contraDebit = String(line.credit_aed);
        const contraCredit = String(line.debit_aed);
        const lineInsert = await tx.query<{ id: string }>(
          `INSERT INTO journal_lines (
             tenant_id, journal_entry_id, line_no, account_id,
             debit_aed, credit_aed, description, project_ref
           ) VALUES ($1, $2, $3, $4, $5::numeric(18,4), $6::numeric(18,4), $7, $8)
           RETURNING id`,
          [
            ctx.tenantId,
            reversalId,
            Number(line.line_no),
            line.account_id,
            contraDebit,
            contraCredit,
            `Reversal: ${String(line.description || '')}`.slice(0, 400),
            line.project_ref || null,
          ]
        );
        insertedRevLines.push({
          lineId: lineInsert.rows[0].id,
          accountId: line.account_id,
          contraDebit,
          contraCredit,
        });
      }

      const revPostRes = await tx.query<{ posted_at: string }>(
        `UPDATE journal_entries
         SET status = 'POSTED',
             posted_by = $2,
             posted_at = NOW()
         WHERE id = $1
         RETURNING posted_at::text AS posted_at`,
        [reversalId, ctx.userId]
      );
      const postedAt = revPostRes.rows[0].posted_at;

      for (const revLine of insertedRevLines) {
        await tx.query(
          `INSERT INTO general_ledger_postings (
             tenant_id, journal_entry_id, journal_line_id, account_id, period_id,
             entry_date, entry_number, reference_no, source_module, source_type, source_id,
             debit_aed, credit_aed, posted_by, posted_at
           ) VALUES ($1, $2, $3, $4, $5, $6::date, $7, $8, 'ACCOUNTING_REVERSAL', 'REVERSAL', $9, $10::numeric(18,4), $11::numeric(18,4), $12, $13::timestamptz)`,
          [
            ctx.tenantId,
            reversalId,
            revLine.lineId,
            revLine.accountId,
            periodRes.rows[0].id,
            input.reversalDate,
            revNumber,
            `REV-${String(orig.reference_no)}`.slice(0, 128),
            safeJournalId,
            revLine.contraDebit,
            revLine.contraCredit,
            ctx.userId,
            postedAt,
          ]
        );
      }

      await tx.query(
        `UPDATE journal_entries
         SET status = 'REVERSED',
             reversed_by_entry_id = $2
         WHERE id = $1`,
        [safeJournalId, reversalId]
      );

      await insertAuditInTx(tx, {
        tenantId: ctx.tenantId,
        actorUserId: ctx.userId,
        actorFirebaseUid: ctx.firebaseUid,
        action: 'JOURNAL_REVERSED',
        entityType: 'journal_entries',
        entityId: safeJournalId,
        requestId: ctx.requestId,
        payload: {
          originalEntryNumber: String(orig.entry_number),
          reversalEntryId: reversalId,
          reversalEntryNumber: revNumber,
          reversalDate: input.reversalDate,
          reason: input.reason,
        },
      });

      const original = await loadJournalWithLinesInTx(tx, safeJournalId);
      const reversal = await loadJournalWithLinesInTx(tx, reversalId);
      if (!original || !reversal) {
        throw new AccountingDomainError('INTERNAL_ERROR', 'Failed to load reversal records.', 500);
      }
      return { original, reversal };
    });
  }

  async getJournalById(
    db: DbExecutor | Pool,
    ctx: AccountingTenantContext,
    journalId: string
  ): Promise<JournalEntryRecord | null> {
    const safeJournalId = assertValidUuid(journalId, 'journalId');
    return withTenantContext(db, ctx, async (tx) => loadJournalWithLinesInTx(tx, safeJournalId));
  }

  async listJournals(
    db: DbExecutor | Pool,
    ctx: AccountingTenantContext,
    filters?: { status?: JournalStatus; periodId?: string; limit?: number; offset?: number }
  ): Promise<JournalEntryRecord[]> {
    const safeLimit = Math.min(Math.max(1, Math.trunc(filters?.limit ?? 50)), 200);
    const safeOffset = Math.max(0, Math.trunc(filters?.offset ?? 0));
    return withTenantContext(db, ctx, async (tx) => {
      const clauses: string[] = [];
      const params: unknown[] = [];

      if (filters?.status) {
        params.push(filters.status);
        clauses.push(`status = $${params.length}`);
      }
      if (filters?.periodId) {
        params.push(assertValidUuid(filters.periodId, 'periodId'));
        clauses.push(`period_id = $${params.length}`);
      }

      const whereSql = clauses.length > 0 ? `WHERE ${clauses.join(' AND ')}` : '';
      params.push(safeLimit, safeOffset);
      const idsRes = await tx.query<{ id: string }>(
        `SELECT id
         FROM journal_entries
         ${whereSql}
         ORDER BY entry_date DESC, created_at DESC
         LIMIT $${params.length - 1} OFFSET $${params.length}`,
        params
      );

      const items: JournalEntryRecord[] = [];
      for (const row of idsRes.rows) {
        const full = await loadJournalWithLinesInTx(tx, row.id);
        if (full) items.push(full);
      }
      return items;
    });
  }

  async getGeneralLedger(
    db: DbExecutor | Pool,
    ctx: AccountingTenantContext,
    filters?: { accountId?: string; periodId?: string; fromDate?: string; toDate?: string }
  ): Promise<GeneralLedgerEntryRow[]> {
    return withTenantContext(db, ctx, async (tx) => {
      const clauses: string[] = [];
      const params: unknown[] = [];

      if (filters?.accountId) {
        params.push(assertValidUuid(filters.accountId, 'accountId'));
        clauses.push(`gl.account_id = $${params.length}`);
      }
      if (filters?.periodId) {
        params.push(assertValidUuid(filters.periodId, 'periodId'));
        clauses.push(`gl.period_id = $${params.length}`);
      }
      if (filters?.fromDate) {
        params.push(filters.fromDate);
        clauses.push(`gl.entry_date >= $${params.length}::date`);
      }
      if (filters?.toDate) {
        params.push(filters.toDate);
        clauses.push(`gl.entry_date <= $${params.length}::date`);
      }

      const whereSql = clauses.length > 0 ? `WHERE ${clauses.join(' AND ')}` : '';
      const res = await tx.query<Record<string, unknown>>(
        `SELECT
           gl.id,
           gl.journal_entry_id,
           gl.journal_line_id,
           gl.entry_number,
           gl.entry_date::text AS entry_date,
           gl.period_id,
           fp.period_code,
           gl.account_id,
           coa.account_code,
           coa.name_ar AS account_name_ar,
           coa.name_en AS account_name_en,
           coa.account_type,
           coa.normal_balance,
           gl.reference_no,
           gl.source_module,
           gl.source_type,
           gl.source_id,
           jl.description,
           gl.debit_aed::text AS debit_aed,
           gl.credit_aed::text AS credit_aed,
           gl.posted_by,
           gl.posted_at::text AS posted_at
         FROM general_ledger_postings gl
         JOIN chart_of_accounts coa ON coa.id = gl.account_id
         JOIN fiscal_periods fp ON fp.id = gl.period_id
         JOIN journal_lines jl ON jl.id = gl.journal_line_id
         ${whereSql}
         ORDER BY gl.entry_date ASC, gl.posted_at ASC, gl.entry_number ASC, jl.line_no ASC`,
        params
      );

      const runningByAccount = new Map<string, string>();
      return res.rows.map((row) => {
        const accountId = String(row.account_id);
        const normalBalance = row.normal_balance as NormalBalance;
        const debitAed = formatDecimal4(parseDecimal4(String(row.debit_aed)));
        const creditAed = formatDecimal4(parseDecimal4(String(row.credit_aed)));
        const prev = runningByAccount.get(accountId) || '0.0000';
        const delta =
          normalBalance === 'DEBIT'
            ? subDecimal4(debitAed, creditAed)
            : subDecimal4(creditAed, debitAed);
        const nextRunning = addDecimal4(prev, delta);
        runningByAccount.set(accountId, nextRunning);

        return {
          id: String(row.id),
          journalEntryId: String(row.journal_entry_id),
          journalLineId: String(row.journal_line_id),
          entryNumber: String(row.entry_number),
          entryDate: String(row.entry_date).slice(0, 10),
          periodId: String(row.period_id),
          periodCode: String(row.period_code),
          accountId,
          accountCode: String(row.account_code),
          accountNameAr: String(row.account_name_ar),
          accountNameEn: String(row.account_name_en),
          accountType: row.account_type as AccountType,
          normalBalance,
          referenceNo: String(row.reference_no),
          sourceModule: String(row.source_module),
          sourceType: String(row.source_type),
          sourceId: String(row.source_id),
          description: String(row.description ?? ''),
          debitAed,
          creditAed,
          runningBalanceAed: nextRunning,
          postedBy: String(row.posted_by),
          postedAt: String(row.posted_at),
        };
      });
    });
  }

  async getTrialBalance(
    db: DbExecutor | Pool,
    ctx: AccountingTenantContext,
    filters?: { asOfDate?: string; periodId?: string }
  ): Promise<TrialBalanceReport> {
    return withTenantContext(db, ctx, async (tx) => {
      const joinClauses: string[] = ['gl.account_id = coa.id'];
      const params: unknown[] = [];

      if (filters?.asOfDate) {
        params.push(filters.asOfDate);
        joinClauses.push(`gl.entry_date <= $${params.length}::date`);
      }
      if (filters?.periodId) {
        params.push(assertValidUuid(filters.periodId, 'periodId'));
        joinClauses.push(`gl.period_id = $${params.length}`);
      }

      const res = await tx.query<Record<string, unknown>>(
        `SELECT
           coa.id AS account_id,
           coa.account_code,
           coa.name_ar,
           coa.name_en,
           coa.account_type,
           coa.normal_balance,
           COALESCE(SUM(gl.debit_aed), 0.0000)::text AS total_debit_aed,
           COALESCE(SUM(gl.credit_aed), 0.0000)::text AS total_credit_aed
         FROM chart_of_accounts coa
         LEFT JOIN general_ledger_postings gl ON ${joinClauses.join(' AND ')}
         GROUP BY coa.id, coa.account_code, coa.name_ar, coa.name_en, coa.account_type, coa.normal_balance
         HAVING COALESCE(SUM(gl.debit_aed), 0.0000) > 0 OR COALESCE(SUM(gl.credit_aed), 0.0000) > 0
         ORDER BY coa.account_code ASC`,
        params
      );

      let grandDebit = 0n;
      let grandCredit = 0n;
      let grandNetDebit = 0n;
      let grandNetCredit = 0n;

      const accounts: TrialBalanceAccountRow[] = res.rows.map((row) => {
        const debitScaled = parseDecimal4(String(row.total_debit_aed));
        const creditScaled = parseDecimal4(String(row.total_credit_aed));
        const diff = debitScaled - creditScaled;
        const netDebitScaled = diff > 0n ? diff : 0n;
        const netCreditScaled = diff < 0n ? -diff : 0n;

        grandDebit += debitScaled;
        grandCredit += creditScaled;
        grandNetDebit += netDebitScaled;
        grandNetCredit += netCreditScaled;

        return {
          accountId: String(row.account_id),
          accountCode: String(row.account_code),
          nameAr: String(row.name_ar),
          nameEn: String(row.name_en),
          accountType: row.account_type as AccountType,
          normalBalance: row.normal_balance as NormalBalance,
          totalDebitAed: formatDecimal4(debitScaled),
          totalCreditAed: formatDecimal4(creditScaled),
          netDebitAed: formatDecimal4(netDebitScaled),
          netCreditAed: formatDecimal4(netCreditScaled),
        };
      });

      return {
        tenantId: ctx.tenantId,
        asOfDate: filters?.asOfDate ?? null,
        periodId: filters?.periodId ?? null,
        currencyCode: 'AED',
        accounts,
        totals: {
          totalDebitAed: formatDecimal4(grandDebit),
          totalCreditAed: formatDecimal4(grandCredit),
          netDebitAed: formatDecimal4(grandNetDebit),
          netCreditAed: formatDecimal4(grandNetCredit),
          isBalanced: grandDebit === grandCredit && grandNetDebit === grandNetCredit,
        },
      };
    });
  }

  async listFinancialAuditTrail(
    db: DbExecutor | Pool,
    ctx: AccountingTenantContext,
    limit = 100
  ): Promise<FinancialAuditLogRecord[]> {
    const safeLimit = Math.min(Math.max(1, Math.trunc(limit)), 500);
    return withTenantContext(db, ctx, async (tx) => {
      const res = await tx.query<Record<string, unknown>>(
        `SELECT id, tenant_id, actor_user_id, actor_firebase_uid, action,
                entity_type, entity_id, request_id, payload, payload_sha256,
                created_at::text AS created_at
         FROM immutable_audit_logs
         WHERE entity_type IN ('chart_of_accounts', 'fiscal_periods', 'journal_entries', 'general_ledger_postings')
         ORDER BY created_at DESC
         LIMIT $1`,
        [safeLimit]
      );
      return res.rows.map((row) => ({
        id: String(row.id),
        tenantId: String(row.tenant_id),
        actorUserId: row.actor_user_id ? String(row.actor_user_id) : null,
        actorFirebaseUid: row.actor_firebase_uid ? String(row.actor_firebase_uid) : null,
        action: String(row.action),
        entityType: String(row.entity_type),
        entityId: String(row.entity_id),
        requestId: row.request_id ? String(row.request_id) : null,
        payload: (row.payload || {}) as Record<string, unknown>,
        payloadSha256: String(row.payload_sha256),
        createdAt: String(row.created_at),
      }));
    });
  }
}

export const defaultAccountingRepository = new AccountingRepository();
