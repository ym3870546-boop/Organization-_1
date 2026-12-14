import crypto from 'node:crypto';
import type { Pool } from 'pg';
import type { DbExecutor } from '../../../db/pool.ts';
import { assertValidUuid, withTenantContext } from '../../../db/tenantContext.ts';
import {
  AccountingDomainError,
  insertAuditInTx,
  postSystemJournalInTx,
  type AccountingTenantContext,
} from '../../accounting/repositories/accounting.repository.ts';
import type { JournalLineInput } from '../../accounting/types/accounting.types.ts';
import {
  addDecimal4,
  compareDecimal4,
  formatDecimal4,
  mulPercentDecimal4,
  parseDecimal4,
  subDecimal4,
} from '../../accounting/utils/money.ts';
import type {
  AgingBuckets,
  ApBillRecord,
  ArInvoiceRecord,
  BankMatchStatus,
  BankReconciliationProof,
  BankStatementLineRecord,
  ControlAccountReconciliation,
  CounterpartyAgingSummaryRow,
  CounterpartyRecord,
  CounterpartyType,
  PaymentAllocationRecord,
  PaymentDirection,
  PaymentMethod,
  SubledgerDocStatus,
  SubledgerPaymentRecord,
  SubledgerSummaryReport,
} from '../types/subledgers.types.ts';

function dec(val: unknown): string {
  return formatDecimal4(parseDecimal4(String(val ?? '0')));
}

function emptyAgingBuckets(): AgingBuckets {
  return {
    currentAed: '0.0000',
    days1To30Aed: '0.0000',
    days31To60Aed: '0.0000',
    days61To90Aed: '0.0000',
    over90Aed: '0.0000',
    totalOpenAed: '0.0000',
  };
}

function addToAgingBucket(buckets: AgingBuckets, daysOverdue: number, openAed: string): void {
  if (parseDecimal4(openAed) <= 0n) return;
  if (daysOverdue <= 0) {
    buckets.currentAed = addDecimal4(buckets.currentAed, openAed);
  } else if (daysOverdue <= 30) {
    buckets.days1To30Aed = addDecimal4(buckets.days1To30Aed, openAed);
  } else if (daysOverdue <= 60) {
    buckets.days31To60Aed = addDecimal4(buckets.days31To60Aed, openAed);
  } else if (daysOverdue <= 90) {
    buckets.days61To90Aed = addDecimal4(buckets.days61To90Aed, openAed);
  } else {
    buckets.over90Aed = addDecimal4(buckets.over90Aed, openAed);
  }
  buckets.totalOpenAed = addDecimal4(buckets.totalOpenAed, openAed);
}

async function lookupActiveCoaIdByCode(tx: DbExecutor, accountCode: string): Promise<string> {
  const res = await tx.query<{ id: string; is_active: boolean }>(
    `SELECT id, is_active FROM chart_of_accounts WHERE account_code = $1 LIMIT 1`,
    [accountCode]
  );
  if (res.rows.length === 0) {
    throw new AccountingDomainError(
      'MISSING_CONTROL_ACCOUNT',
      `Standard COA account ${accountCode} does not exist for tenant. Initialize UAE COA first.`,
      400
    );
  }
  if (!res.rows[0].is_active) {
    throw new AccountingDomainError(
      'INACTIVE_ACCOUNT',
      `Standard COA account ${accountCode} is inactive.`,
      400
    );
  }
  return res.rows[0].id;
}

async function assertActiveAccountsExist(tx: DbExecutor, accountIds: Array<string | null | undefined>): Promise<void> {
  const uniqueIds = Array.from(new Set(accountIds.filter((x): x is string => Boolean(x))));
  if (uniqueIds.length === 0) return;
  const res = await tx.query<{ id: string; is_active: boolean }>(
    `SELECT id, is_active FROM chart_of_accounts WHERE id = ANY($1::uuid[])`,
    [uniqueIds]
  );
  if (res.rows.length !== uniqueIds.length) {
    throw new AccountingDomainError(
      'INVALID_ACCOUNT_REFERENCE',
      'One or more referenced GL accounts do not exist in tenant Chart of Accounts.',
      400
    );
  }
  if (res.rows.some((r) => !r.is_active)) {
    throw new AccountingDomainError(
      'INACTIVE_ACCOUNT',
      'Cannot bind sub-ledger document to an inactive GL account.',
      400
    );
  }
}

function mapCounterpartyRow(row: Record<string, unknown>): CounterpartyRecord {
  return {
    id: String(row.id),
    tenantId: String(row.tenant_id),
    counterpartyCode: String(row.counterparty_code),
    counterpartyType: row.counterparty_type as CounterpartyType,
    nameAr: String(row.name_ar),
    nameEn: String(row.name_en),
    trnNumber: row.trn_number ? String(row.trn_number) : null,
    controlAccountId: String(row.control_account_id),
    retentionAccountId: row.retention_account_id ? String(row.retention_account_id) : null,
    defaultRetentionPct: dec(row.default_retention_pct),
    paymentTermsDays: Number(row.payment_terms_days),
    email: row.email ? String(row.email) : null,
    phone: row.phone ? String(row.phone) : null,
    isActive: Boolean(row.is_active),
    createdBy: String(row.created_by),
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
  };
}

function mapArInvoiceRow(row: Record<string, unknown>): ArInvoiceRecord {
  const totalReceivableAed = dec(row.total_receivable_aed);
  const retentionHeldAed = dec(row.retention_held_aed);
  const settledAed = dec(row.settled_aed);
  const retentionReleasedAed = dec(row.retention_released_aed);
  const effectiveReceivable = addDecimal4(totalReceivableAed, retentionReleasedAed);
  const outstandingReceivableAed = subDecimal4(effectiveReceivable, settledAed);
  const outstandingRetentionAed = subDecimal4(retentionHeldAed, retentionReleasedAed);

  return {
    id: String(row.id),
    tenantId: String(row.tenant_id),
    clientId: String(row.client_id),
    clientCode: String(row.client_code),
    clientNameEn: String(row.client_name_en),
    clientNameAr: String(row.client_name_ar),
    invoiceNumber: String(row.invoice_number),
    projectRef: row.project_ref ? String(row.project_ref) : null,
    issueDate: String(row.issue_date).slice(0, 10),
    dueDate: String(row.due_date).slice(0, 10),
    grossCertifiedAed: dec(row.gross_certified_aed),
    advanceRecoveryAed: dec(row.advance_recovery_aed),
    retentionHeldAed,
    netTaxableAed: dec(row.net_taxable_aed),
    vatRatePct: dec(row.vat_rate_pct),
    vatAed: dec(row.vat_aed),
    totalReceivableAed,
    settledAed,
    retentionReleasedAed,
    outstandingReceivableAed,
    outstandingRetentionAed,
    status: row.status as SubledgerDocStatus,
    description: String(row.description),
    arAccountId: String(row.ar_account_id),
    revenueAccountId: String(row.revenue_account_id),
    retentionAccountId: row.retention_account_id ? String(row.retention_account_id) : null,
    vatAccountId: row.vat_account_id ? String(row.vat_account_id) : null,
    advanceAccountId: row.advance_account_id ? String(row.advance_account_id) : null,
    journalEntryId: row.journal_entry_id ? String(row.journal_entry_id) : null,
    createdBy: String(row.created_by),
    postedBy: row.posted_by ? String(row.posted_by) : null,
    postedAt: row.posted_at ? String(row.posted_at) : null,
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
  };
}

function mapApBillRow(row: Record<string, unknown>): ApBillRecord {
  const totalPayableAed = dec(row.total_payable_aed);
  const retentionHeldAed = dec(row.retention_held_aed);
  const settledAed = dec(row.settled_aed);
  const retentionReleasedAed = dec(row.retention_released_aed);
  const effectivePayable = addDecimal4(totalPayableAed, retentionReleasedAed);
  const outstandingPayableAed = subDecimal4(effectivePayable, settledAed);
  const outstandingRetentionAed = subDecimal4(retentionHeldAed, retentionReleasedAed);

  return {
    id: String(row.id),
    tenantId: String(row.tenant_id),
    vendorId: String(row.vendor_id),
    vendorCode: String(row.vendor_code),
    vendorNameEn: String(row.vendor_name_en),
    vendorNameAr: String(row.vendor_name_ar),
    billNumber: String(row.bill_number),
    supplierInvoiceNo: String(row.supplier_invoice_no),
    projectRef: row.project_ref ? String(row.project_ref) : null,
    billDate: String(row.bill_date).slice(0, 10),
    dueDate: String(row.due_date).slice(0, 10),
    grossAmountAed: dec(row.gross_amount_aed),
    retentionHeldAed,
    netTaxableAed: dec(row.net_taxable_aed),
    vatRatePct: dec(row.vat_rate_pct),
    vatRecoverableAed: dec(row.vat_recoverable_aed),
    totalPayableAed,
    settledAed,
    retentionReleasedAed,
    outstandingPayableAed,
    outstandingRetentionAed,
    status: row.status as SubledgerDocStatus,
    description: String(row.description),
    expenseAccountId: String(row.expense_account_id),
    apAccountId: String(row.ap_account_id),
    retentionAccountId: row.retention_account_id ? String(row.retention_account_id) : null,
    vatInputAccountId: row.vat_input_account_id ? String(row.vat_input_account_id) : null,
    journalEntryId: row.journal_entry_id ? String(row.journal_entry_id) : null,
    createdBy: String(row.created_by),
    postedBy: row.posted_by ? String(row.posted_by) : null,
    postedAt: row.posted_at ? String(row.posted_at) : null,
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
  };
}

function mapBankStatementRow(row: Record<string, unknown>): BankStatementLineRecord {
  return {
    id: String(row.id),
    tenantId: String(row.tenant_id),
    bankAccountId: String(row.bank_account_id),
    statementDate: String(row.statement_date).slice(0, 10),
    bankRef: String(row.bank_ref),
    description: String(row.description),
    depositAed: dec(row.deposit_aed),
    withdrawalAed: dec(row.withdrawal_aed),
    statementBalanceAed:
      row.statement_balance_aed !== null && row.statement_balance_aed !== undefined
        ? dec(row.statement_balance_aed)
        : null,
    matchStatus: row.match_status as BankMatchStatus,
    matchedJournalLineId: row.matched_journal_line_id ? String(row.matched_journal_line_id) : null,
    reconciledBy: row.reconciled_by ? String(row.reconciled_by) : null,
    reconciledAt: row.reconciled_at ? String(row.reconciled_at) : null,
    createdBy: String(row.created_by),
    createdAt: String(row.created_at),
  };
}

const AR_INVOICE_SELECT = `
  SELECT
    i.id, i.tenant_id, i.client_id,
    cp.counterparty_code AS client_code,
    cp.name_en AS client_name_en,
    cp.name_ar AS client_name_ar,
    i.invoice_number, i.project_ref,
    i.issue_date::text AS issue_date, i.due_date::text AS due_date,
    i.gross_certified_aed::text AS gross_certified_aed,
    i.advance_recovery_aed::text AS advance_recovery_aed,
    i.retention_held_aed::text AS retention_held_aed,
    i.net_taxable_aed::text AS net_taxable_aed,
    i.vat_rate_pct::text AS vat_rate_pct,
    i.vat_aed::text AS vat_aed,
    i.total_receivable_aed::text AS total_receivable_aed,
    i.settled_aed::text AS settled_aed,
    i.retention_released_aed::text AS retention_released_aed,
    i.status, i.description,
    i.ar_account_id, i.revenue_account_id, i.retention_account_id,
    i.vat_account_id, i.advance_account_id, i.journal_entry_id,
    i.created_by, i.posted_by, i.posted_at::text AS posted_at,
    i.created_at::text AS created_at, i.updated_at::text AS updated_at
  FROM ar_invoices i
  JOIN counterparties cp ON cp.id = i.client_id
`;

const AP_BILL_SELECT = `
  SELECT
    b.id, b.tenant_id, b.vendor_id,
    cp.counterparty_code AS vendor_code,
    cp.name_en AS vendor_name_en,
    cp.name_ar AS vendor_name_ar,
    b.bill_number, b.supplier_invoice_no, b.project_ref,
    b.bill_date::text AS bill_date, b.due_date::text AS due_date,
    b.gross_amount_aed::text AS gross_amount_aed,
    b.retention_held_aed::text AS retention_held_aed,
    b.net_taxable_aed::text AS net_taxable_aed,
    b.vat_rate_pct::text AS vat_rate_pct,
    b.vat_recoverable_aed::text AS vat_recoverable_aed,
    b.total_payable_aed::text AS total_payable_aed,
    b.settled_aed::text AS settled_aed,
    b.retention_released_aed::text AS retention_released_aed,
    b.status, b.description,
    b.expense_account_id, b.ap_account_id, b.retention_account_id,
    b.vat_input_account_id, b.journal_entry_id,
    b.created_by, b.posted_by, b.posted_at::text AS posted_at,
    b.created_at::text AS created_at, b.updated_at::text AS updated_at
  FROM ap_bills b
  JOIN counterparties cp ON cp.id = b.vendor_id
`;

export class SubledgersRepository {
  // =========================================================
  // Counterparty Sub-Accounts Master
  // =========================================================
  async listCounterparties(
    db: DbExecutor | Pool,
    ctx: AccountingTenantContext,
    filters?: { counterpartyType?: CounterpartyType; activeOnly?: boolean }
  ): Promise<CounterpartyRecord[]> {
    return withTenantContext(db, ctx, async (tx) => {
      const clauses: string[] = [];
      const params: unknown[] = [];
      if (filters?.counterpartyType) {
        params.push(filters.counterpartyType);
        clauses.push(`counterparty_type = $${params.length}`);
      }
      if (filters?.activeOnly) {
        clauses.push('is_active = TRUE');
      }
      const whereSql = clauses.length > 0 ? `WHERE ${clauses.join(' AND ')}` : '';
      const res = await tx.query<Record<string, unknown>>(
        `SELECT id, tenant_id, counterparty_code, counterparty_type, name_ar, name_en,
                trn_number, control_account_id, retention_account_id,
                default_retention_pct::text AS default_retention_pct,
                payment_terms_days, email, phone, is_active,
                created_by, created_at::text AS created_at, updated_at::text AS updated_at
         FROM counterparties
         ${whereSql}
         ORDER BY counterparty_type ASC, counterparty_code ASC`,
        params
      );
      return res.rows.map(mapCounterpartyRow);
    });
  }

  async createCounterparty(
    db: DbExecutor | Pool,
    ctx: AccountingTenantContext,
    input: {
      counterpartyCode: string;
      counterpartyType: CounterpartyType;
      nameAr: string;
      nameEn: string;
      trnNumber?: string | null;
      controlAccountId: string;
      retentionAccountId?: string | null;
      defaultRetentionPct: string;
      paymentTermsDays: number;
      email?: string | null;
      phone?: string | null;
    }
  ): Promise<CounterpartyRecord> {
    return withTenantContext(db, ctx, async (tx) => {
      await assertActiveAccountsExist(tx, [input.controlAccountId, input.retentionAccountId]);

      const res = await tx.query<Record<string, unknown>>(
        `INSERT INTO counterparties (
           tenant_id, counterparty_code, counterparty_type, name_ar, name_en,
           trn_number, control_account_id, retention_account_id, default_retention_pct,
           payment_terms_days, email, phone, created_by
         ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9::numeric(7,4), $10, $11, $12, $13)
         RETURNING id, tenant_id, counterparty_code, counterparty_type, name_ar, name_en,
                   trn_number, control_account_id, retention_account_id,
                   default_retention_pct::text AS default_retention_pct,
                   payment_terms_days, email, phone, is_active,
                   created_by, created_at::text AS created_at, updated_at::text AS updated_at`,
        [
          ctx.tenantId,
          input.counterpartyCode,
          input.counterpartyType,
          input.nameAr,
          input.nameEn,
          input.trnNumber ?? null,
          input.controlAccountId,
          input.retentionAccountId ?? null,
          input.defaultRetentionPct,
          input.paymentTermsDays,
          input.email ?? null,
          input.phone ?? null,
          ctx.userId,
        ]
      );
      const created = mapCounterpartyRow(res.rows[0]);
      await insertAuditInTx(tx, {
        tenantId: ctx.tenantId,
        actorUserId: ctx.userId,
        actorFirebaseUid: ctx.firebaseUid,
        action: 'COUNTERPARTY_CREATED',
        entityType: 'counterparties',
        entityId: created.id,
        requestId: ctx.requestId,
        payload: {
          counterpartyCode: created.counterpartyCode,
          counterpartyType: created.counterpartyType,
          controlAccountId: created.controlAccountId,
        },
      });
      return created;
    });
  }

  async updateCounterparty(
    db: DbExecutor | Pool,
    ctx: AccountingTenantContext,
    counterpartyId: string,
    patch: {
      nameAr?: string;
      nameEn?: string;
      trnNumber?: string | null;
      defaultRetentionPct?: string;
      paymentTermsDays?: number;
      email?: string | null;
      phone?: string | null;
      isActive?: boolean;
    }
  ): Promise<CounterpartyRecord> {
    const safeId = assertValidUuid(counterpartyId, 'counterpartyId');
    return withTenantContext(db, ctx, async (tx) => {
      const existing = await tx.query<{ id: string }>(
        `SELECT id FROM counterparties WHERE id = $1 FOR UPDATE`,
        [safeId]
      );
      if (existing.rows.length === 0) {
        throw new AccountingDomainError('COUNTERPARTY_NOT_FOUND', 'Counterparty sub-account not found.', 404);
      }
      const res = await tx.query<Record<string, unknown>>(
        `UPDATE counterparties
         SET name_ar = COALESCE($2, name_ar),
             name_en = COALESCE($3, name_en),
             trn_number = CASE WHEN $4::boolean THEN $5 ELSE trn_number END,
             default_retention_pct = COALESCE($6::numeric(7,4), default_retention_pct),
             payment_terms_days = COALESCE($7, payment_terms_days),
             email = CASE WHEN $8::boolean THEN $9 ELSE email END,
             phone = CASE WHEN $10::boolean THEN $11 ELSE phone END,
             is_active = COALESCE($12, is_active)
         WHERE id = $1
         RETURNING id, tenant_id, counterparty_code, counterparty_type, name_ar, name_en,
                   trn_number, control_account_id, retention_account_id,
                   default_retention_pct::text AS default_retention_pct,
                   payment_terms_days, email, phone, is_active,
                   created_by, created_at::text AS created_at, updated_at::text AS updated_at`,
        [
          safeId,
          patch.nameAr ?? null,
          patch.nameEn ?? null,
          patch.trnNumber !== undefined,
          patch.trnNumber ?? null,
          patch.defaultRetentionPct ?? null,
          patch.paymentTermsDays ?? null,
          patch.email !== undefined,
          patch.email ?? null,
          patch.phone !== undefined,
          patch.phone ?? null,
          patch.isActive ?? null,
        ]
      );
      const updated = mapCounterpartyRow(res.rows[0]);
      await insertAuditInTx(tx, {
        tenantId: ctx.tenantId,
        actorUserId: ctx.userId,
        actorFirebaseUid: ctx.firebaseUid,
        action: 'COUNTERPARTY_UPDATED',
        entityType: 'counterparties',
        entityId: updated.id,
        requestId: ctx.requestId,
        payload: patch as Record<string, unknown>,
      });
      return updated;
    });
  }

  // =========================================================
  // Accounts Receivable Invoices & Retention Release
  // =========================================================
  async listArInvoices(
    db: DbExecutor | Pool,
    ctx: AccountingTenantContext,
    filters?: { clientId?: string; status?: SubledgerDocStatus }
  ): Promise<ArInvoiceRecord[]> {
    return withTenantContext(db, ctx, async (tx) => {
      const clauses: string[] = [];
      const params: unknown[] = [];
      if (filters?.clientId) {
        params.push(assertValidUuid(filters.clientId, 'clientId'));
        clauses.push(`i.client_id = $${params.length}`);
      }
      if (filters?.status) {
        params.push(filters.status);
        clauses.push(`i.status = $${params.length}`);
      }
      const whereSql = clauses.length > 0 ? `WHERE ${clauses.join(' AND ')}` : '';
      const res = await tx.query<Record<string, unknown>>(
        `${AR_INVOICE_SELECT}
         ${whereSql}
         ORDER BY i.issue_date DESC, i.created_at DESC`,
        params
      );
      return res.rows.map(mapArInvoiceRow);
    });
  }

  async createArInvoice(
    db: DbExecutor | Pool,
    ctx: AccountingTenantContext,
    input: {
      clientId: string;
      invoiceNumber: string;
      projectRef?: string | null;
      issueDate: string;
      dueDate: string;
      grossCertifiedAed: string;
      advanceRecoveryAed: string;
      retentionHeldAed: string;
      vatRatePct: string;
      description: string;
      arAccountId?: string;
      revenueAccountId?: string;
      retentionAccountId?: string | null;
      vatAccountId?: string | null;
      advanceAccountId?: string | null;
    }
  ): Promise<ArInvoiceRecord> {
    return withTenantContext(db, ctx, async (tx) => {
      const cpRes = await tx.query<{
        id: string;
        counterparty_type: CounterpartyType;
        control_account_id: string;
        retention_account_id: string | null;
        is_active: boolean;
      }>(
        `SELECT id, counterparty_type, control_account_id, retention_account_id, is_active
         FROM counterparties WHERE id = $1 LIMIT 1`,
        [input.clientId]
      );
      if (cpRes.rows.length === 0) {
        throw new AccountingDomainError('COUNTERPARTY_NOT_FOUND', 'Client sub-account not found.', 404);
      }
      const cp = cpRes.rows[0];
      if (cp.counterparty_type !== 'CLIENT') {
        throw new AccountingDomainError(
          'INVALID_COUNTERPARTY_TYPE',
          `AR invoices require a CLIENT counterparty (received ${cp.counterparty_type}).`,
          400
        );
      }
      if (!cp.is_active) {
        throw new AccountingDomainError('INACTIVE_COUNTERPARTY', 'Client sub-account is inactive.', 400);
      }

      const grossScaled = parseDecimal4(input.grossCertifiedAed);
      const advScaled = parseDecimal4(input.advanceRecoveryAed);
      const retScaled = parseDecimal4(input.retentionHeldAed);
      if (advScaled + retScaled > grossScaled) {
        throw new AccountingDomainError(
          'INVALID_INVOICE_DEDUCTIONS',
          'Advance recovery plus retention held cannot exceed gross certified amount.',
          400
        );
      }

      const netTaxableAed = subDecimal4(input.grossCertifiedAed, input.advanceRecoveryAed);
      const vatAed = mulPercentDecimal4(netTaxableAed, input.vatRatePct);
      const totalReceivableAed = subDecimal4(
        addDecimal4(input.grossCertifiedAed, vatAed),
        addDecimal4(input.advanceRecoveryAed, input.retentionHeldAed)
      );

      const arAccountId = input.arAccountId || cp.control_account_id;
      const revenueAccountId = input.revenueAccountId || (await lookupActiveCoaIdByCode(tx, '4010'));
      const retentionAccountId =
        retScaled > 0n
          ? input.retentionAccountId || cp.retention_account_id || (await lookupActiveCoaIdByCode(tx, '1110'))
          : input.retentionAccountId ?? cp.retention_account_id ?? null;
      const vatAccountId =
        parseDecimal4(vatAed) > 0n
          ? input.vatAccountId || (await lookupActiveCoaIdByCode(tx, '2200'))
          : input.vatAccountId ?? null;
      const advanceAccountId =
        advScaled > 0n
          ? input.advanceAccountId || (await lookupActiveCoaIdByCode(tx, '2100'))
          : input.advanceAccountId ?? null;

      await assertActiveAccountsExist(tx, [
        arAccountId,
        revenueAccountId,
        retentionAccountId,
        vatAccountId,
        advanceAccountId,
      ]);

      const ins = await tx.query<{ id: string }>(
        `INSERT INTO ar_invoices (
           tenant_id, client_id, invoice_number, project_ref, issue_date, due_date,
           gross_certified_aed, advance_recovery_aed, retention_held_aed,
           net_taxable_aed, vat_rate_pct, vat_aed, total_receivable_aed,
           status, description, ar_account_id, revenue_account_id,
           retention_account_id, vat_account_id, advance_account_id, created_by
         ) VALUES (
           $1, $2, $3, $4, $5::date, $6::date,
           $7::numeric(18,4), $8::numeric(18,4), $9::numeric(18,4),
           $10::numeric(18,4), $11::numeric(7,4), $12::numeric(18,4), $13::numeric(18,4),
           'DRAFT', $14, $15, $16, $17, $18, $19, $20
         ) RETURNING id`,
        [
          ctx.tenantId,
          input.clientId,
          input.invoiceNumber,
          input.projectRef ?? null,
          input.issueDate,
          input.dueDate,
          input.grossCertifiedAed,
          input.advanceRecoveryAed,
          input.retentionHeldAed,
          netTaxableAed,
          input.vatRatePct,
          vatAed,
          totalReceivableAed,
          input.description,
          arAccountId,
          revenueAccountId,
          retentionAccountId,
          vatAccountId,
          advanceAccountId,
          ctx.userId,
        ]
      );

      const invoiceId = ins.rows[0].id;
      await insertAuditInTx(tx, {
        tenantId: ctx.tenantId,
        actorUserId: ctx.userId,
        actorFirebaseUid: ctx.firebaseUid,
        action: 'AR_INVOICE_DRAFT_CREATED',
        entityType: 'ar_invoices',
        entityId: invoiceId,
        requestId: ctx.requestId,
        payload: {
          invoiceNumber: input.invoiceNumber,
          clientId: input.clientId,
          grossCertifiedAed: input.grossCertifiedAed,
          vatAed,
          totalReceivableAed,
        },
      });

      const loaded = await tx.query<Record<string, unknown>>(`${AR_INVOICE_SELECT} WHERE i.id = $1`, [invoiceId]);
      return mapArInvoiceRow(loaded.rows[0]);
    });
  }

  async postArInvoice(
    db: DbExecutor | Pool,
    ctx: AccountingTenantContext,
    invoiceId: string,
    options?: { idempotencyKey?: string }
  ): Promise<ArInvoiceRecord> {
    const safeId = assertValidUuid(invoiceId, 'invoiceId');
    return withTenantContext(db, ctx, async (tx) => {
      const invRes = await tx.query<Record<string, unknown>>(
        `SELECT *, issue_date::text AS issue_date_text FROM ar_invoices WHERE id = $1 FOR UPDATE`,
        [safeId]
      );
      if (invRes.rows.length === 0) {
        throw new AccountingDomainError('AR_INVOICE_NOT_FOUND', 'AR invoice not found.', 404);
      }
      const inv = invRes.rows[0];
      if (inv.status !== 'DRAFT') {
        throw new AccountingDomainError(
          'DUPLICATE_POSTING',
          `AR invoice ${String(inv.invoice_number)} is already ${String(inv.status)}.`,
          409
        );
      }

      const totalRec = dec(inv.total_receivable_aed);
      const retHeld = dec(inv.retention_held_aed);
      const advRec = dec(inv.advance_recovery_aed);
      const grossCert = dec(inv.gross_certified_aed);
      const vatAed = dec(inv.vat_aed);
      const projectRef = inv.project_ref ? String(inv.project_ref) : null;
      const issueDate = String(inv.issue_date_text).slice(0, 10);
      const invoiceNo = String(inv.invoice_number);

      const lines: JournalLineInput[] = [];
      if (parseDecimal4(totalRec) > 0n) {
        lines.push({
          accountId: String(inv.ar_account_id),
          debitAed: totalRec,
          creditAed: '0.0000',
          description: `AR Receivable ${invoiceNo}`,
          projectRef,
        });
      }
      if (parseDecimal4(retHeld) > 0n) {
        if (!inv.retention_account_id) {
          throw new AccountingDomainError('MISSING_CONTROL_ACCOUNT', 'Retention account missing on AR invoice.', 400);
        }
        lines.push({
          accountId: String(inv.retention_account_id),
          debitAed: retHeld,
          creditAed: '0.0000',
          description: `Client Retention Held ${invoiceNo}`,
          projectRef,
        });
      }
      if (parseDecimal4(advRec) > 0n) {
        if (!inv.advance_account_id) {
          throw new AccountingDomainError('MISSING_CONTROL_ACCOUNT', 'Advance recovery account missing on AR invoice.', 400);
        }
        lines.push({
          accountId: String(inv.advance_account_id),
          debitAed: advRec,
          creditAed: '0.0000',
          description: `Client Advance Recovery ${invoiceNo}`,
          projectRef,
        });
      }
      lines.push({
        accountId: String(inv.revenue_account_id),
        debitAed: '0.0000',
        creditAed: grossCert,
        description: `Certified Contract Revenue ${invoiceNo}`,
        projectRef,
      });
      if (parseDecimal4(vatAed) > 0n) {
        if (!inv.vat_account_id) {
          throw new AccountingDomainError('MISSING_CONTROL_ACCOUNT', 'Output VAT account missing on AR invoice.', 400);
        }
        lines.push({
          accountId: String(inv.vat_account_id),
          debitAed: '0.0000',
          creditAed: vatAed,
          description: `UAE Output VAT ${invoiceNo}`,
          projectRef,
        });
      }

      const journal = await postSystemJournalInTx(tx, ctx, {
        entryDate: issueDate,
        sourceModule: 'AR_SUBLEDGER',
        sourceType: 'AR_INVOICE',
        sourceId: safeId,
        referenceNo: invoiceNo,
        idempotencyKey: options?.idempotencyKey ?? null,
        description: `Post AR Progress Invoice ${invoiceNo}: ${String(inv.description)}`.slice(0, 500),
        lines,
      });

      const nextStatus: SubledgerDocStatus = parseDecimal4(totalRec) === 0n ? 'PAID' : 'POSTED';
      await tx.query(
        `UPDATE ar_invoices
         SET status = $2, journal_entry_id = $3, posted_by = $4, posted_at = NOW()
         WHERE id = $1`,
        [safeId, nextStatus, journal.id, ctx.userId]
      );

      await insertAuditInTx(tx, {
        tenantId: ctx.tenantId,
        actorUserId: ctx.userId,
        actorFirebaseUid: ctx.firebaseUid,
        action: 'AR_INVOICE_POSTED',
        entityType: 'ar_invoices',
        entityId: safeId,
        requestId: ctx.requestId,
        payload: {
          invoiceNumber: invoiceNo,
          journalEntryId: journal.id,
          entryNumber: journal.entryNumber,
          totalReceivableAed: totalRec,
        },
      });

      const loaded = await tx.query<Record<string, unknown>>(`${AR_INVOICE_SELECT} WHERE i.id = $1`, [safeId]);
      return mapArInvoiceRow(loaded.rows[0]);
    });
  }

  async releaseArRetention(
    db: DbExecutor | Pool,
    ctx: AccountingTenantContext,
    invoiceId: string,
    input: { releaseDate: string; releaseAmountAed: string; referenceNo: string; idempotencyKey?: string }
  ): Promise<{ invoice: ArInvoiceRecord; journalEntryId: string }> {
    const safeId = assertValidUuid(invoiceId, 'invoiceId');
    return withTenantContext(db, ctx, async (tx) => {
      const invRes = await tx.query<Record<string, unknown>>(
        `SELECT * FROM ar_invoices WHERE id = $1 FOR UPDATE`,
        [safeId]
      );
      if (invRes.rows.length === 0) {
        throw new AccountingDomainError('AR_INVOICE_NOT_FOUND', 'AR invoice not found.', 404);
      }
      const inv = invRes.rows[0];
      if (inv.status === 'DRAFT') {
        throw new AccountingDomainError(
          'UNPOSTED_DOCUMENT',
          'Cannot release retention on an unposted DRAFT AR invoice.',
          409
        );
      }
      if (!inv.retention_account_id) {
        throw new AccountingDomainError(
          'NO_RETENTION_ACCOUNT',
          'AR invoice has no retention receivable account configured.',
          400
        );
      }

      const retHeld = dec(inv.retention_held_aed);
      const retReleased = dec(inv.retention_released_aed);
      const remainingRetention = subDecimal4(retHeld, retReleased);
      if (compareDecimal4(input.releaseAmountAed, remainingRetention) > 0) {
        throw new AccountingDomainError(
          'RETENTION_EXCEEDS_HELD',
          `Release amount ${input.releaseAmountAed} AED exceeds remaining held retention ${remainingRetention} AED.`,
          409
        );
      }

      const newReleased = addDecimal4(retReleased, input.releaseAmountAed);
      const projectRef = inv.project_ref ? String(inv.project_ref) : null;
      const invoiceNo = String(inv.invoice_number);

      const journal = await postSystemJournalInTx(tx, ctx, {
        entryDate: input.releaseDate,
        sourceModule: 'AR_SUBLEDGER',
        sourceType: 'AR_RETENTION_RELEASE',
        sourceId: `${safeId}:${input.referenceNo}`,
        referenceNo: input.referenceNo,
        idempotencyKey: input.idempotencyKey ?? null,
        description: `Release Client Retention for ${invoiceNo} (${input.referenceNo})`.slice(0, 500),
        lines: [
          {
            accountId: String(inv.ar_account_id),
            debitAed: input.releaseAmountAed,
            creditAed: '0.0000',
            description: `Retention Billed to AR ${invoiceNo}`,
            projectRef,
          },
          {
            accountId: String(inv.retention_account_id),
            debitAed: '0.0000',
            creditAed: input.releaseAmountAed,
            description: `Release Retention Receivable ${invoiceNo}`,
            projectRef,
          },
        ],
      });

      const settled = dec(inv.settled_aed);
      const totalDue = addDecimal4(dec(inv.total_receivable_aed), newReleased);
      const nextStatus: SubledgerDocStatus =
        compareDecimal4(settled, totalDue) === 0
          ? 'PAID'
          : parseDecimal4(settled) > 0n
            ? 'PARTIALLY_PAID'
            : 'POSTED';

      await tx.query(
        `UPDATE ar_invoices
         SET retention_released_aed = $2::numeric(18,4), status = $3
         WHERE id = $1`,
        [safeId, newReleased, nextStatus]
      );

      await insertAuditInTx(tx, {
        tenantId: ctx.tenantId,
        actorUserId: ctx.userId,
        actorFirebaseUid: ctx.firebaseUid,
        action: 'AR_RETENTION_RELEASED',
        entityType: 'ar_invoices',
        entityId: safeId,
        requestId: ctx.requestId,
        payload: {
          invoiceNumber: invoiceNo,
          releaseAmountAed: input.releaseAmountAed,
          newRetentionReleasedAed: newReleased,
          journalEntryId: journal.id,
        },
      });

      const loaded = await tx.query<Record<string, unknown>>(`${AR_INVOICE_SELECT} WHERE i.id = $1`, [safeId]);
      return { invoice: mapArInvoiceRow(loaded.rows[0]), journalEntryId: journal.id };
    });
  }

  // =========================================================
  // Accounts Payable Bills & Subcontractor Retention Release
  // =========================================================
  async listApBills(
    db: DbExecutor | Pool,
    ctx: AccountingTenantContext,
    filters?: { vendorId?: string; status?: SubledgerDocStatus }
  ): Promise<ApBillRecord[]> {
    return withTenantContext(db, ctx, async (tx) => {
      const clauses: string[] = [];
      const params: unknown[] = [];
      if (filters?.vendorId) {
        params.push(assertValidUuid(filters.vendorId, 'vendorId'));
        clauses.push(`b.vendor_id = $${params.length}`);
      }
      if (filters?.status) {
        params.push(filters.status);
        clauses.push(`b.status = $${params.length}`);
      }
      const whereSql = clauses.length > 0 ? `WHERE ${clauses.join(' AND ')}` : '';
      const res = await tx.query<Record<string, unknown>>(
        `${AP_BILL_SELECT}
         ${whereSql}
         ORDER BY b.bill_date DESC, b.created_at DESC`,
        params
      );
      return res.rows.map(mapApBillRow);
    });
  }

  async createApBill(
    db: DbExecutor | Pool,
    ctx: AccountingTenantContext,
    input: {
      vendorId: string;
      billNumber: string;
      supplierInvoiceNo: string;
      projectRef?: string | null;
      billDate: string;
      dueDate: string;
      grossAmountAed: string;
      retentionHeldAed: string;
      vatRatePct: string;
      description: string;
      expenseAccountId?: string;
      apAccountId?: string;
      retentionAccountId?: string | null;
      vatInputAccountId?: string | null;
    }
  ): Promise<ApBillRecord> {
    return withTenantContext(db, ctx, async (tx) => {
      const cpRes = await tx.query<{
        id: string;
        counterparty_type: CounterpartyType;
        control_account_id: string;
        retention_account_id: string | null;
        is_active: boolean;
      }>(
        `SELECT id, counterparty_type, control_account_id, retention_account_id, is_active
         FROM counterparties WHERE id = $1 LIMIT 1`,
        [input.vendorId]
      );
      if (cpRes.rows.length === 0) {
        throw new AccountingDomainError('COUNTERPARTY_NOT_FOUND', 'Vendor/Subcontractor sub-account not found.', 404);
      }
      const cp = cpRes.rows[0];
      if (cp.counterparty_type === 'CLIENT') {
        throw new AccountingDomainError(
          'INVALID_COUNTERPARTY_TYPE',
          'AP bills cannot be booked against a CLIENT counterparty.',
          400
        );
      }
      if (!cp.is_active) {
        throw new AccountingDomainError('INACTIVE_COUNTERPARTY', 'Vendor/Subcontractor sub-account is inactive.', 400);
      }

      const grossScaled = parseDecimal4(input.grossAmountAed);
      const retScaled = parseDecimal4(input.retentionHeldAed);
      if (retScaled > grossScaled) {
        throw new AccountingDomainError(
          'INVALID_BILL_RETENTION',
          'Retention held cannot exceed gross bill amount.',
          400
        );
      }

      const netTaxableAed = input.grossAmountAed;
      const vatRecoverableAed = mulPercentDecimal4(netTaxableAed, input.vatRatePct);
      const totalPayableAed = subDecimal4(
        addDecimal4(input.grossAmountAed, vatRecoverableAed),
        input.retentionHeldAed
      );

      const apAccountId = input.apAccountId || cp.control_account_id;
      const defaultExpenseCode = cp.counterparty_type === 'SUBCONTRACTOR' ? '5030' : '5010';
      const expenseAccountId = input.expenseAccountId || (await lookupActiveCoaIdByCode(tx, defaultExpenseCode));
      const retentionAccountId =
        retScaled > 0n
          ? input.retentionAccountId || cp.retention_account_id || (await lookupActiveCoaIdByCode(tx, '2020'))
          : input.retentionAccountId ?? cp.retention_account_id ?? null;
      const vatInputAccountId =
        parseDecimal4(vatRecoverableAed) > 0n
          ? input.vatInputAccountId || (await lookupActiveCoaIdByCode(tx, '1140'))
          : input.vatInputAccountId ?? null;

      await assertActiveAccountsExist(tx, [
        apAccountId,
        expenseAccountId,
        retentionAccountId,
        vatInputAccountId,
      ]);

      const ins = await tx.query<{ id: string }>(
        `INSERT INTO ap_bills (
           tenant_id, vendor_id, bill_number, supplier_invoice_no, project_ref,
           bill_date, due_date, gross_amount_aed, retention_held_aed,
           net_taxable_aed, vat_rate_pct, vat_recoverable_aed, total_payable_aed,
           status, description, expense_account_id, ap_account_id,
           retention_account_id, vat_input_account_id, created_by
         ) VALUES (
           $1, $2, $3, $4, $5,
           $6::date, $7::date, $8::numeric(18,4), $9::numeric(18,4),
           $10::numeric(18,4), $11::numeric(7,4), $12::numeric(18,4), $13::numeric(18,4),
           'DRAFT', $14, $15, $16, $17, $18, $19
         ) RETURNING id`,
        [
          ctx.tenantId,
          input.vendorId,
          input.billNumber,
          input.supplierInvoiceNo,
          input.projectRef ?? null,
          input.billDate,
          input.dueDate,
          input.grossAmountAed,
          input.retentionHeldAed,
          netTaxableAed,
          input.vatRatePct,
          vatRecoverableAed,
          totalPayableAed,
          input.description,
          expenseAccountId,
          apAccountId,
          retentionAccountId,
          vatInputAccountId,
          ctx.userId,
        ]
      );

      const billId = ins.rows[0].id;
      await insertAuditInTx(tx, {
        tenantId: ctx.tenantId,
        actorUserId: ctx.userId,
        actorFirebaseUid: ctx.firebaseUid,
        action: 'AP_BILL_DRAFT_CREATED',
        entityType: 'ap_bills',
        entityId: billId,
        requestId: ctx.requestId,
        payload: {
          billNumber: input.billNumber,
          vendorId: input.vendorId,
          grossAmountAed: input.grossAmountAed,
          vatRecoverableAed,
          totalPayableAed,
        },
      });

      const loaded = await tx.query<Record<string, unknown>>(`${AP_BILL_SELECT} WHERE b.id = $1`, [billId]);
      return mapApBillRow(loaded.rows[0]);
    });
  }

  async postApBill(
    db: DbExecutor | Pool,
    ctx: AccountingTenantContext,
    billId: string,
    options?: { idempotencyKey?: string }
  ): Promise<ApBillRecord> {
    const safeId = assertValidUuid(billId, 'billId');
    return withTenantContext(db, ctx, async (tx) => {
      const billRes = await tx.query<Record<string, unknown>>(
        `SELECT *, bill_date::text AS bill_date_text FROM ap_bills WHERE id = $1 FOR UPDATE`,
        [safeId]
      );
      if (billRes.rows.length === 0) {
        throw new AccountingDomainError('AP_BILL_NOT_FOUND', 'AP bill not found.', 404);
      }
      const bill = billRes.rows[0];
      if (bill.status !== 'DRAFT') {
        throw new AccountingDomainError(
          'DUPLICATE_POSTING',
          `AP bill ${String(bill.bill_number)} is already ${String(bill.status)}.`,
          409
        );
      }

      const grossAmt = dec(bill.gross_amount_aed);
      const vatAmt = dec(bill.vat_recoverable_aed);
      const retHeld = dec(bill.retention_held_aed);
      const totalPay = dec(bill.total_payable_aed);
      const projectRef = bill.project_ref ? String(bill.project_ref) : null;
      const billDate = String(bill.bill_date_text).slice(0, 10);
      const billNo = String(bill.bill_number);

      const lines: JournalLineInput[] = [
        {
          accountId: String(bill.expense_account_id),
          debitAed: grossAmt,
          creditAed: '0.0000',
          description: `Subcontract/Vendor Expense ${billNo}`,
          projectRef,
        },
      ];
      if (parseDecimal4(vatAmt) > 0n) {
        if (!bill.vat_input_account_id) {
          throw new AccountingDomainError('MISSING_CONTROL_ACCOUNT', 'Input VAT account missing on AP bill.', 400);
        }
        lines.push({
          accountId: String(bill.vat_input_account_id),
          debitAed: vatAmt,
          creditAed: '0.0000',
          description: `UAE Input VAT Recoverable ${billNo}`,
          projectRef,
        });
      }
      if (parseDecimal4(retHeld) > 0n) {
        if (!bill.retention_account_id) {
          throw new AccountingDomainError('MISSING_CONTROL_ACCOUNT', 'Retention payable account missing on AP bill.', 400);
        }
        lines.push({
          accountId: String(bill.retention_account_id),
          debitAed: '0.0000',
          creditAed: retHeld,
          description: `Subcontractor Retention Held ${billNo}`,
          projectRef,
        });
      }
      if (parseDecimal4(totalPay) > 0n) {
        lines.push({
          accountId: String(bill.ap_account_id),
          debitAed: '0.0000',
          creditAed: totalPay,
          description: `AP Liability ${billNo}`,
          projectRef,
        });
      }

      const journal = await postSystemJournalInTx(tx, ctx, {
        entryDate: billDate,
        sourceModule: 'AP_SUBLEDGER',
        sourceType: 'AP_BILL',
        sourceId: safeId,
        referenceNo: billNo,
        idempotencyKey: options?.idempotencyKey ?? null,
        description: `Post AP Bill ${billNo} (${String(bill.supplier_invoice_no)}): ${String(bill.description)}`.slice(0, 500),
        lines,
      });

      const nextStatus: SubledgerDocStatus = parseDecimal4(totalPay) === 0n ? 'PAID' : 'POSTED';
      await tx.query(
        `UPDATE ap_bills
         SET status = $2, journal_entry_id = $3, posted_by = $4, posted_at = NOW()
         WHERE id = $1`,
        [safeId, nextStatus, journal.id, ctx.userId]
      );

      await insertAuditInTx(tx, {
        tenantId: ctx.tenantId,
        actorUserId: ctx.userId,
        actorFirebaseUid: ctx.firebaseUid,
        action: 'AP_BILL_POSTED',
        entityType: 'ap_bills',
        entityId: safeId,
        requestId: ctx.requestId,
        payload: {
          billNumber: billNo,
          journalEntryId: journal.id,
          entryNumber: journal.entryNumber,
          totalPayableAed: totalPay,
        },
      });

      const loaded = await tx.query<Record<string, unknown>>(`${AP_BILL_SELECT} WHERE b.id = $1`, [safeId]);
      return mapApBillRow(loaded.rows[0]);
    });
  }

  async releaseApRetention(
    db: DbExecutor | Pool,
    ctx: AccountingTenantContext,
    billId: string,
    input: { releaseDate: string; releaseAmountAed: string; referenceNo: string; idempotencyKey?: string }
  ): Promise<{ bill: ApBillRecord; journalEntryId: string }> {
    const safeId = assertValidUuid(billId, 'billId');
    return withTenantContext(db, ctx, async (tx) => {
      const billRes = await tx.query<Record<string, unknown>>(
        `SELECT * FROM ap_bills WHERE id = $1 FOR UPDATE`,
        [safeId]
      );
      if (billRes.rows.length === 0) {
        throw new AccountingDomainError('AP_BILL_NOT_FOUND', 'AP bill not found.', 404);
      }
      const bill = billRes.rows[0];
      if (bill.status === 'DRAFT') {
        throw new AccountingDomainError(
          'UNPOSTED_DOCUMENT',
          'Cannot release retention on an unposted DRAFT AP bill.',
          409
        );
      }
      if (!bill.retention_account_id) {
        throw new AccountingDomainError('NO_RETENTION_ACCOUNT', 'AP bill has no retention account configured.', 400);
      }

      const retHeld = dec(bill.retention_held_aed);
      const retReleased = dec(bill.retention_released_aed);
      const remainingRetention = subDecimal4(retHeld, retReleased);
      if (compareDecimal4(input.releaseAmountAed, remainingRetention) > 0) {
        throw new AccountingDomainError(
          'RETENTION_EXCEEDS_HELD',
          `Release amount ${input.releaseAmountAed} AED exceeds remaining held retention ${remainingRetention} AED.`,
          409
        );
      }

      const newReleased = addDecimal4(retReleased, input.releaseAmountAed);
      const projectRef = bill.project_ref ? String(bill.project_ref) : null;
      const billNo = String(bill.bill_number);

      const journal = await postSystemJournalInTx(tx, ctx, {
        entryDate: input.releaseDate,
        sourceModule: 'AP_SUBLEDGER',
        sourceType: 'AP_RETENTION_RELEASE',
        sourceId: `${safeId}:${input.referenceNo}`,
        referenceNo: input.referenceNo,
        idempotencyKey: input.idempotencyKey ?? null,
        description: `Release Subcontractor Retention for ${billNo} (${input.referenceNo})`.slice(0, 500),
        lines: [
          {
            accountId: String(bill.retention_account_id),
            debitAed: input.releaseAmountAed,
            creditAed: '0.0000',
            description: `Release Retention Payable ${billNo}`,
            projectRef,
          },
          {
            accountId: String(bill.ap_account_id),
            debitAed: '0.0000',
            creditAed: input.releaseAmountAed,
            description: `Retention Payable Certified ${billNo}`,
            projectRef,
          },
        ],
      });

      const settled = dec(bill.settled_aed);
      const totalDue = addDecimal4(dec(bill.total_payable_aed), newReleased);
      const nextStatus: SubledgerDocStatus =
        compareDecimal4(settled, totalDue) === 0
          ? 'PAID'
          : parseDecimal4(settled) > 0n
            ? 'PARTIALLY_PAID'
            : 'POSTED';

      await tx.query(
        `UPDATE ap_bills
         SET retention_released_aed = $2::numeric(18,4), status = $3
         WHERE id = $1`,
        [safeId, newReleased, nextStatus]
      );

      await insertAuditInTx(tx, {
        tenantId: ctx.tenantId,
        actorUserId: ctx.userId,
        actorFirebaseUid: ctx.firebaseUid,
        action: 'AP_RETENTION_RELEASED',
        entityType: 'ap_bills',
        entityId: safeId,
        requestId: ctx.requestId,
        payload: {
          billNumber: billNo,
          releaseAmountAed: input.releaseAmountAed,
          newRetentionReleasedAed: newReleased,
          journalEntryId: journal.id,
        },
      });

      const loaded = await tx.query<Record<string, unknown>>(`${AP_BILL_SELECT} WHERE b.id = $1`, [safeId]);
      return { bill: mapApBillRow(loaded.rows[0]), journalEntryId: journal.id };
    });
  }

  // =========================================================
  // Receipts & Disbursements with Overpayment Guards
  // =========================================================
  async listPayments(
    db: DbExecutor | Pool,
    ctx: AccountingTenantContext,
    filters?: { direction?: PaymentDirection; counterpartyId?: string }
  ): Promise<SubledgerPaymentRecord[]> {
    return withTenantContext(db, ctx, async (tx) => {
      const clauses: string[] = [];
      const params: unknown[] = [];
      if (filters?.direction) {
        params.push(filters.direction);
        clauses.push(`p.direction = $${params.length}`);
      }
      if (filters?.counterpartyId) {
        params.push(assertValidUuid(filters.counterpartyId, 'counterpartyId'));
        clauses.push(`p.counterparty_id = $${params.length}`);
      }
      const whereSql = clauses.length > 0 ? `WHERE ${clauses.join(' AND ')}` : '';
      const res = await tx.query<Record<string, unknown>>(
        `SELECT p.id, p.tenant_id, p.direction, p.payment_number, p.counterparty_id,
                cp.counterparty_code, cp.name_en AS counterparty_name_en,
                p.bank_account_id, p.control_account_id, p.payment_date::text AS payment_date,
                p.payment_method, p.reference_no, p.amount_aed::text AS amount_aed,
                p.unallocated_aed::text AS unallocated_aed, p.idempotency_key,
                p.description, p.journal_entry_id, p.created_by, p.created_at::text AS created_at
         FROM subledger_payments p
         JOIN counterparties cp ON cp.id = p.counterparty_id
         ${whereSql}
         ORDER BY p.payment_date DESC, p.created_at DESC`,
        params
      );

      const payments: SubledgerPaymentRecord[] = [];
      for (const row of res.rows) {
        const payId = String(row.id);
        const allocRes = await tx.query<Record<string, unknown>>(
          `SELECT id, tenant_id, payment_id, ar_invoice_id, ap_bill_id,
                  allocated_aed::text AS allocated_aed, created_at::text AS created_at
           FROM payment_allocations
           WHERE payment_id = $1
           ORDER BY created_at ASC`,
          [payId]
        );
        payments.push({
          id: payId,
          tenantId: String(row.tenant_id),
          direction: row.direction as PaymentDirection,
          paymentNumber: String(row.payment_number),
          counterpartyId: String(row.counterparty_id),
          counterpartyCode: String(row.counterparty_code),
          counterpartyNameEn: String(row.counterparty_name_en),
          bankAccountId: String(row.bank_account_id),
          controlAccountId: String(row.control_account_id),
          paymentDate: String(row.payment_date).slice(0, 10),
          paymentMethod: row.payment_method as PaymentMethod,
          referenceNo: String(row.reference_no),
          amountAed: dec(row.amount_aed),
          unallocatedAed: dec(row.unallocated_aed),
          idempotencyKey: row.idempotency_key ? String(row.idempotency_key) : null,
          description: String(row.description),
          journalEntryId: String(row.journal_entry_id),
          createdBy: String(row.created_by),
          createdAt: String(row.created_at),
          allocations: allocRes.rows.map((a) => ({
            id: String(a.id),
            tenantId: String(a.tenant_id),
            paymentId: String(a.payment_id),
            arInvoiceId: a.ar_invoice_id ? String(a.ar_invoice_id) : null,
            apBillId: a.ap_bill_id ? String(a.ap_bill_id) : null,
            allocatedAed: dec(a.allocated_aed),
            createdAt: String(a.created_at),
          })),
        });
      }
      return payments;
    });
  }

  async createPayment(
    db: DbExecutor | Pool,
    ctx: AccountingTenantContext,
    input: {
      direction: PaymentDirection;
      paymentNumber: string;
      counterpartyId: string;
      bankAccountId: string;
      paymentDate: string;
      paymentMethod: PaymentMethod;
      referenceNo: string;
      amountAed: string;
      idempotencyKey?: string;
      description: string;
      allocations: Array<{ documentId: string; allocatedAed: string }>;
    }
  ): Promise<SubledgerPaymentRecord> {
    return withTenantContext(db, ctx, async (tx) => {
      if (input.idempotencyKey) {
        const dup = await tx.query<{ id: string }>(
          `SELECT id FROM subledger_payments WHERE idempotency_key = $1 LIMIT 1`,
          [input.idempotencyKey]
        );
        if (dup.rows.length > 0) {
          throw new AccountingDomainError(
            'DUPLICATE_POSTING',
            `Payment with idempotencyKey "${input.idempotencyKey}" already exists.`,
            409
          );
        }
      }

      const cpRes = await tx.query<{
        id: string;
        counterparty_code: string;
        counterparty_type: CounterpartyType;
        name_en: string;
        control_account_id: string;
        is_active: boolean;
      }>(
        `SELECT id, counterparty_code, counterparty_type, name_en, control_account_id, is_active
         FROM counterparties WHERE id = $1 LIMIT 1`,
        [input.counterpartyId]
      );
      if (cpRes.rows.length === 0) {
        throw new AccountingDomainError('COUNTERPARTY_NOT_FOUND', 'Counterparty sub-account not found.', 404);
      }
      const cp = cpRes.rows[0];
      if (!cp.is_active) {
        throw new AccountingDomainError('INACTIVE_COUNTERPARTY', 'Counterparty sub-account is inactive.', 400);
      }

      if (input.direction === 'RECEIPT' && cp.counterparty_type !== 'CLIENT') {
        throw new AccountingDomainError(
          'PAYMENT_DIRECTION_MISMATCH',
          'RECEIPT payments must reference a CLIENT counterparty.',
          400
        );
      }
      if (input.direction === 'DISBURSEMENT' && cp.counterparty_type === 'CLIENT') {
        throw new AccountingDomainError(
          'PAYMENT_DIRECTION_MISMATCH',
          'DISBURSEMENT payments cannot reference a CLIENT counterparty.',
          400
        );
      }

      const bankAccRes = await tx.query<{ id: string; account_type: string; is_active: boolean }>(
        `SELECT id, account_type, is_active FROM chart_of_accounts WHERE id = $1 LIMIT 1`,
        [input.bankAccountId]
      );
      if (bankAccRes.rows.length === 0 || !bankAccRes.rows[0].is_active) {
        throw new AccountingDomainError(
          'INVALID_ACCOUNT_REFERENCE',
          'Bank/Cash GL account does not exist or is inactive.',
          400
        );
      }

      const seenDocIds = new Set<string>();
      let totalAllocatedScaled = 0n;
      for (const alloc of input.allocations) {
        if (seenDocIds.has(alloc.documentId)) {
          throw new AccountingDomainError(
            'DUPLICATE_ALLOCATION_DOCUMENT',
            `Duplicate allocation for document ${alloc.documentId}.`,
            400
          );
        }
        seenDocIds.add(alloc.documentId);
        totalAllocatedScaled += parseDecimal4(alloc.allocatedAed);
      }

      const payScaled = parseDecimal4(input.amountAed);
      if (totalAllocatedScaled > payScaled) {
        throw new AccountingDomainError(
          'ALLOCATION_EXCEEDS_PAYMENT',
          `Total allocations (${formatDecimal4(totalAllocatedScaled)} AED) exceed payment amount (${input.amountAed} AED).`,
          400
        );
      }
      const unallocatedAed = formatDecimal4(payScaled - totalAllocatedScaled);

      // Lock & validate all target documents, tracking control-account splits so GL always matches sub-ledger
      const controlSplits = new Map<string, string>();
      const addControlSplit = (accountId: string, amtAed: string) => {
        const cur = controlSplits.get(accountId) || '0.0000';
        controlSplits.set(accountId, addDecimal4(cur, amtAed));
      };

      const docUpdates: Array<{
        documentId: string;
        allocatedAed: string;
        newSettledAed: string;
        nextStatus: SubledgerDocStatus;
      }> = [];

      for (const alloc of input.allocations) {
        if (input.direction === 'RECEIPT') {
          const invRes = await tx.query<Record<string, unknown>>(
            `SELECT id, invoice_number, status, ar_account_id,
                    total_receivable_aed::text AS total_receivable_aed,
                    retention_released_aed::text AS retention_released_aed,
                    settled_aed::text AS settled_aed
             FROM ar_invoices
             WHERE id = $1 AND client_id = $2
             FOR UPDATE`,
            [alloc.documentId, input.counterpartyId]
          );
          if (invRes.rows.length === 0) {
            throw new AccountingDomainError(
              'AR_INVOICE_NOT_FOUND',
              `AR invoice ${alloc.documentId} not found for client.`,
              404
            );
          }
          const inv = invRes.rows[0];
          if (inv.status === 'DRAFT') {
            throw new AccountingDomainError(
              'UNPOSTED_DOCUMENT_ALLOCATION',
              `Cannot allocate payment to unposted DRAFT invoice ${String(inv.invoice_number)}.`,
              409
            );
          }
          const totalDue = addDecimal4(dec(inv.total_receivable_aed), dec(inv.retention_released_aed));
          const settled = dec(inv.settled_aed);
          const remaining = subDecimal4(totalDue, settled);
          if (compareDecimal4(alloc.allocatedAed, remaining) > 0) {
            throw new AccountingDomainError(
              'OVERPAYMENT_REJECTED',
              `Allocation ${alloc.allocatedAed} AED exceeds remaining balance ${remaining} AED on AR invoice ${String(inv.invoice_number)}.`,
              409
            );
          }
          const newSettled = addDecimal4(settled, alloc.allocatedAed);
          const nextStatus: SubledgerDocStatus =
            compareDecimal4(newSettled, totalDue) === 0 ? 'PAID' : 'PARTIALLY_PAID';
          addControlSplit(String(inv.ar_account_id), alloc.allocatedAed);
          docUpdates.push({
            documentId: alloc.documentId,
            allocatedAed: alloc.allocatedAed,
            newSettledAed: newSettled,
            nextStatus,
          });
        } else {
          const billRes = await tx.query<Record<string, unknown>>(
            `SELECT id, bill_number, status, ap_account_id,
                    total_payable_aed::text AS total_payable_aed,
                    retention_released_aed::text AS retention_released_aed,
                    settled_aed::text AS settled_aed
             FROM ap_bills
             WHERE id = $1 AND vendor_id = $2
             FOR UPDATE`,
            [alloc.documentId, input.counterpartyId]
          );
          if (billRes.rows.length === 0) {
            throw new AccountingDomainError(
              'AP_BILL_NOT_FOUND',
              `AP bill ${alloc.documentId} not found for vendor/subcontractor.`,
              404
            );
          }
          const bill = billRes.rows[0];
          if (bill.status === 'DRAFT') {
            throw new AccountingDomainError(
              'UNPOSTED_DOCUMENT_ALLOCATION',
              `Cannot allocate disbursement to unposted DRAFT bill ${String(bill.bill_number)}.`,
              409
            );
          }
          const totalDue = addDecimal4(dec(bill.total_payable_aed), dec(bill.retention_released_aed));
          const settled = dec(bill.settled_aed);
          const remaining = subDecimal4(totalDue, settled);
          if (compareDecimal4(alloc.allocatedAed, remaining) > 0) {
            throw new AccountingDomainError(
              'OVERPAYMENT_REJECTED',
              `Allocation ${alloc.allocatedAed} AED exceeds remaining balance ${remaining} AED on AP bill ${String(bill.bill_number)}.`,
              409
            );
          }
          const newSettled = addDecimal4(settled, alloc.allocatedAed);
          const nextStatus: SubledgerDocStatus =
            compareDecimal4(newSettled, totalDue) === 0 ? 'PAID' : 'PARTIALLY_PAID';
          addControlSplit(String(bill.ap_account_id), alloc.allocatedAed);
          docUpdates.push({
            documentId: alloc.documentId,
            allocatedAed: alloc.allocatedAed,
            newSettledAed: newSettled,
            nextStatus,
          });
        }
      }

      if (parseDecimal4(unallocatedAed) > 0n) {
        addControlSplit(cp.control_account_id, unallocatedAed);
      }

      const paymentId = crypto.randomUUID();
      const lines: JournalLineInput[] = [];
      if (input.direction === 'RECEIPT') {
        lines.push({
          accountId: input.bankAccountId,
          debitAed: input.amountAed,
          creditAed: '0.0000',
          description: `Receipt ${input.paymentNumber} (${cp.counterparty_code})`,
        });
        for (const [ctrlAccId, splitAmt] of controlSplits.entries()) {
          lines.push({
            accountId: ctrlAccId,
            debitAed: '0.0000',
            creditAed: splitAmt,
            description: `AR Settlement ${input.paymentNumber}`,
          });
        }
      } else {
        for (const [ctrlAccId, splitAmt] of controlSplits.entries()) {
          lines.push({
            accountId: ctrlAccId,
            debitAed: splitAmt,
            creditAed: '0.0000',
            description: `AP Settlement ${input.paymentNumber}`,
          });
        }
        lines.push({
          accountId: input.bankAccountId,
          debitAed: '0.0000',
          creditAed: input.amountAed,
          description: `Disbursement ${input.paymentNumber} (${cp.counterparty_code})`,
        });
      }

      const journal = await postSystemJournalInTx(tx, ctx, {
        entryDate: input.paymentDate,
        sourceModule: input.direction === 'RECEIPT' ? 'AR_SUBLEDGER' : 'AP_SUBLEDGER',
        sourceType: input.direction === 'RECEIPT' ? 'AR_RECEIPT' : 'AP_DISBURSEMENT',
        sourceId: paymentId,
        referenceNo: input.referenceNo,
        idempotencyKey: input.idempotencyKey ? `je-${input.idempotencyKey}` : null,
        description: `${input.direction} ${input.paymentNumber}: ${input.description}`.slice(0, 500),
        lines,
      });

      const payRes = await tx.query<Record<string, unknown>>(
        `INSERT INTO subledger_payments (
           id, tenant_id, direction, payment_number, counterparty_id,
           bank_account_id, control_account_id, payment_date, payment_method,
           reference_no, amount_aed, unallocated_aed, idempotency_key,
           description, journal_entry_id, created_by
         ) VALUES (
           $1, $2, $3, $4, $5,
           $6, $7, $8::date, $9,
           $10, $11::numeric(18,4), $12::numeric(18,4), $13,
           $14, $15, $16
         ) RETURNING created_at::text AS created_at`,
        [
          paymentId,
          ctx.tenantId,
          input.direction,
          input.paymentNumber,
          input.counterpartyId,
          input.bankAccountId,
          cp.control_account_id,
          input.paymentDate,
          input.paymentMethod,
          input.referenceNo,
          input.amountAed,
          unallocatedAed,
          input.idempotencyKey ?? null,
          input.description,
          journal.id,
          ctx.userId,
        ]
      );

      const allocations: PaymentAllocationRecord[] = [];
      for (const upd of docUpdates) {
        const paRes = await tx.query<Record<string, unknown>>(
          `INSERT INTO payment_allocations (
             tenant_id, payment_id, ar_invoice_id, ap_bill_id, allocated_aed
           ) VALUES ($1, $2, $3, $4, $5::numeric(18,4))
           RETURNING id, tenant_id, payment_id, ar_invoice_id, ap_bill_id,
                     allocated_aed::text AS allocated_aed, created_at::text AS created_at`,
          [
            ctx.tenantId,
            paymentId,
            input.direction === 'RECEIPT' ? upd.documentId : null,
            input.direction === 'DISBURSEMENT' ? upd.documentId : null,
            upd.allocatedAed,
          ]
        );
        const pa = paRes.rows[0];
        allocations.push({
          id: String(pa.id),
          tenantId: String(pa.tenant_id),
          paymentId: String(pa.payment_id),
          arInvoiceId: pa.ar_invoice_id ? String(pa.ar_invoice_id) : null,
          apBillId: pa.ap_bill_id ? String(pa.ap_bill_id) : null,
          allocatedAed: dec(pa.allocated_aed),
          createdAt: String(pa.created_at),
        });

        if (input.direction === 'RECEIPT') {
          await tx.query(
            `UPDATE ar_invoices SET settled_aed = $2::numeric(18,4), status = $3 WHERE id = $1`,
            [upd.documentId, upd.newSettledAed, upd.nextStatus]
          );
        } else {
          await tx.query(
            `UPDATE ap_bills SET settled_aed = $2::numeric(18,4), status = $3 WHERE id = $1`,
            [upd.documentId, upd.newSettledAed, upd.nextStatus]
          );
        }
      }

      await insertAuditInTx(tx, {
        tenantId: ctx.tenantId,
        actorUserId: ctx.userId,
        actorFirebaseUid: ctx.firebaseUid,
        action: 'SUBLEDGER_PAYMENT_POSTED',
        entityType: 'subledger_payments',
        entityId: paymentId,
        requestId: ctx.requestId,
        payload: {
          direction: input.direction,
          paymentNumber: input.paymentNumber,
          counterpartyId: input.counterpartyId,
          amountAed: input.amountAed,
          unallocatedAed,
          allocationCount: allocations.length,
          journalEntryId: journal.id,
        },
      });

      return {
        id: paymentId,
        tenantId: ctx.tenantId,
        direction: input.direction,
        paymentNumber: input.paymentNumber,
        counterpartyId: input.counterpartyId,
        counterpartyCode: cp.counterparty_code,
        counterpartyNameEn: cp.name_en,
        bankAccountId: input.bankAccountId,
        controlAccountId: cp.control_account_id,
        paymentDate: input.paymentDate,
        paymentMethod: input.paymentMethod,
        referenceNo: input.referenceNo,
        amountAed: input.amountAed,
        unallocatedAed,
        idempotencyKey: input.idempotencyKey ?? null,
        description: input.description,
        journalEntryId: journal.id,
        createdBy: ctx.userId,
        createdAt: String(payRes.rows[0].created_at),
        allocations,
        journal,
      };
    });
  }

  // =========================================================
  // AR & AP Aging + Control Account GL Reconciliation Summaries
  // =========================================================
  async getArSummary(
    db: DbExecutor | Pool,
    ctx: AccountingTenantContext,
    asOfDate: string
  ): Promise<SubledgerSummaryReport> {
    return withTenantContext(db, ctx, async (tx) => {
      const cpRes = await tx.query<Record<string, unknown>>(
        `SELECT id, counterparty_code, counterparty_type, name_en, name_ar, control_account_id
         FROM counterparties
         WHERE counterparty_type = 'CLIENT'
         ORDER BY counterparty_code ASC`
      );

      const invRes = await tx.query<Record<string, unknown>>(
        `SELECT
           client_id,
           ar_account_id,
           retention_account_id,
           total_receivable_aed::text AS total_receivable_aed,
           retention_held_aed::text AS retention_held_aed,
           retention_released_aed::text AS retention_released_aed,
           settled_aed::text AS settled_aed,
           ($1::date - due_date)::integer AS days_overdue
         FROM ar_invoices
         WHERE status <> 'DRAFT' AND issue_date <= $1::date`,
        [asOfDate]
      );

      const unallocRes = await tx.query<{
        counterparty_id: string;
        control_account_id: string;
        unallocated_aed: string;
      }>(
        `SELECT counterparty_id, control_account_id, COALESCE(SUM(unallocated_aed), 0.0000)::text AS unallocated_aed
         FROM subledger_payments
         WHERE direction = 'RECEIPT' AND payment_date <= $1::date AND unallocated_aed > 0
         GROUP BY counterparty_id, control_account_id`,
        [asOfDate]
      );

      const byCp = new Map<string, CounterpartyAgingSummaryRow>();
      for (const cp of cpRes.rows) {
        byCp.set(String(cp.id), {
          counterpartyId: String(cp.id),
          counterpartyCode: String(cp.counterparty_code),
          counterpartyType: cp.counterparty_type as CounterpartyType,
          nameEn: String(cp.name_en),
          nameAr: String(cp.name_ar),
          totalBilledAed: '0.0000',
          totalSettledAed: '0.0000',
          openTradeBalanceAed: '0.0000',
          openRetentionBalanceAed: '0.0000',
          aging: emptyAgingBuckets(),
        });
      }

      const subledgerByControlAcc = new Map<string, string>();
      const addControl = (accId: string, amt: string) => {
        subledgerByControlAcc.set(accId, addDecimal4(subledgerByControlAcc.get(accId) || '0.0000', amt));
      };

      const grandAging = emptyAgingBuckets();
      let grandRetentionOpen = '0.0000';

      for (const inv of invRes.rows) {
        const cpId = String(inv.client_id);
        const row = byCp.get(cpId);
        if (!row) continue;

        const effectiveReceivable = addDecimal4(dec(inv.total_receivable_aed), dec(inv.retention_released_aed));
        const settled = dec(inv.settled_aed);
        const openTrade = subDecimal4(effectiveReceivable, settled);
        const openRetention = subDecimal4(dec(inv.retention_held_aed), dec(inv.retention_released_aed));
        const daysOverdue = Number(inv.days_overdue || 0);

        row.totalBilledAed = addDecimal4(row.totalBilledAed, effectiveReceivable);
        row.totalSettledAed = addDecimal4(row.totalSettledAed, settled);
        row.openTradeBalanceAed = addDecimal4(row.openTradeBalanceAed, openTrade);
        row.openRetentionBalanceAed = addDecimal4(row.openRetentionBalanceAed, openRetention);
        addToAgingBucket(row.aging, daysOverdue, openTrade);

        addToAgingBucket(grandAging, daysOverdue, openTrade);
        grandRetentionOpen = addDecimal4(grandRetentionOpen, openRetention);

        addControl(String(inv.ar_account_id), openTrade);
        if (inv.retention_account_id && parseDecimal4(openRetention) > 0n) {
          addControl(String(inv.retention_account_id), openRetention);
        }
      }

      for (const unalloc of unallocRes.rows) {
        const unallocAmt = dec(unalloc.unallocated_aed);
        const row = byCp.get(unalloc.counterparty_id);
        if (row) {
          row.totalSettledAed = addDecimal4(row.totalSettledAed, unallocAmt);
          row.openTradeBalanceAed = subDecimal4(row.openTradeBalanceAed, unallocAmt);
        }
        addControl(unalloc.control_account_id, subDecimal4('0.0000', unallocAmt));
      }

      const controlIds = Array.from(subledgerByControlAcc.keys());
      const glReconciliation: ControlAccountReconciliation[] = [];
      if (controlIds.length > 0) {
        const glRes = await tx.query<{
          account_id: string;
          account_code: string;
          name_en: string;
          debit_aed: string;
          credit_aed: string;
        }>(
          `SELECT
             coa.id AS account_id,
             coa.account_code,
             coa.name_en,
             COALESCE(SUM(gl.debit_aed), 0.0000)::text AS debit_aed,
             COALESCE(SUM(gl.credit_aed), 0.0000)::text AS credit_aed
           FROM chart_of_accounts coa
           LEFT JOIN general_ledger_postings gl
             ON gl.account_id = coa.id AND gl.entry_date <= $2::date
           WHERE coa.id = ANY($1::uuid[])
           GROUP BY coa.id, coa.account_code, coa.name_en
           ORDER BY coa.account_code ASC`,
          [controlIds, asOfDate]
        );
        for (const g of glRes.rows) {
          const subOpen = subledgerByControlAcc.get(g.account_id) || '0.0000';
          const glBal = subDecimal4(dec(g.debit_aed), dec(g.credit_aed));
          const variance = subDecimal4(subOpen, glBal);
          glReconciliation.push({
            controlAccountCode: g.account_code,
            controlAccountNameEn: g.name_en,
            subledgerOpenAed: subOpen,
            glControlBalanceAed: glBal,
            varianceAed: variance,
            isReconciled: parseDecimal4(variance) === 0n,
          });
        }
      }

      return {
        tenantId: ctx.tenantId,
        asOfDate,
        subledgerType: 'AR',
        counterparties: Array.from(byCp.values()),
        totals: {
          ...grandAging,
          totalRetentionOpenAed: grandRetentionOpen,
        },
        glReconciliation,
      };
    });
  }

  async getApSummary(
    db: DbExecutor | Pool,
    ctx: AccountingTenantContext,
    asOfDate: string
  ): Promise<SubledgerSummaryReport> {
    return withTenantContext(db, ctx, async (tx) => {
      const cpRes = await tx.query<Record<string, unknown>>(
        `SELECT id, counterparty_code, counterparty_type, name_en, name_ar, control_account_id
         FROM counterparties
         WHERE counterparty_type IN ('SUBCONTRACTOR', 'SUPPLIER', 'CONSULTANT')
         ORDER BY counterparty_code ASC`
      );

      const billRes = await tx.query<Record<string, unknown>>(
        `SELECT
           vendor_id,
           ap_account_id,
           retention_account_id,
           total_payable_aed::text AS total_payable_aed,
           retention_held_aed::text AS retention_held_aed,
           retention_released_aed::text AS retention_released_aed,
           settled_aed::text AS settled_aed,
           ($1::date - due_date)::integer AS days_overdue
         FROM ap_bills
         WHERE status <> 'DRAFT' AND bill_date <= $1::date`,
        [asOfDate]
      );

      const unallocRes = await tx.query<{
        counterparty_id: string;
        control_account_id: string;
        unallocated_aed: string;
      }>(
        `SELECT counterparty_id, control_account_id, COALESCE(SUM(unallocated_aed), 0.0000)::text AS unallocated_aed
         FROM subledger_payments
         WHERE direction = 'DISBURSEMENT' AND payment_date <= $1::date AND unallocated_aed > 0
         GROUP BY counterparty_id, control_account_id`,
        [asOfDate]
      );

      const byCp = new Map<string, CounterpartyAgingSummaryRow>();
      for (const cp of cpRes.rows) {
        byCp.set(String(cp.id), {
          counterpartyId: String(cp.id),
          counterpartyCode: String(cp.counterparty_code),
          counterpartyType: cp.counterparty_type as CounterpartyType,
          nameEn: String(cp.name_en),
          nameAr: String(cp.name_ar),
          totalBilledAed: '0.0000',
          totalSettledAed: '0.0000',
          openTradeBalanceAed: '0.0000',
          openRetentionBalanceAed: '0.0000',
          aging: emptyAgingBuckets(),
        });
      }

      const subledgerByControlAcc = new Map<string, string>();
      const addControl = (accId: string, amt: string) => {
        subledgerByControlAcc.set(accId, addDecimal4(subledgerByControlAcc.get(accId) || '0.0000', amt));
      };

      const grandAging = emptyAgingBuckets();
      let grandRetentionOpen = '0.0000';

      for (const bill of billRes.rows) {
        const cpId = String(bill.vendor_id);
        const row = byCp.get(cpId);
        if (!row) continue;

        const effectivePayable = addDecimal4(dec(bill.total_payable_aed), dec(bill.retention_released_aed));
        const settled = dec(bill.settled_aed);
        const openTrade = subDecimal4(effectivePayable, settled);
        const openRetention = subDecimal4(dec(bill.retention_held_aed), dec(bill.retention_released_aed));
        const daysOverdue = Number(bill.days_overdue || 0);

        row.totalBilledAed = addDecimal4(row.totalBilledAed, effectivePayable);
        row.totalSettledAed = addDecimal4(row.totalSettledAed, settled);
        row.openTradeBalanceAed = addDecimal4(row.openTradeBalanceAed, openTrade);
        row.openRetentionBalanceAed = addDecimal4(row.openRetentionBalanceAed, openRetention);
        addToAgingBucket(row.aging, daysOverdue, openTrade);

        addToAgingBucket(grandAging, daysOverdue, openTrade);
        grandRetentionOpen = addDecimal4(grandRetentionOpen, openRetention);

        addControl(String(bill.ap_account_id), openTrade);
        if (bill.retention_account_id && parseDecimal4(openRetention) > 0n) {
          addControl(String(bill.retention_account_id), openRetention);
        }
      }

      for (const unalloc of unallocRes.rows) {
        const unallocAmt = dec(unalloc.unallocated_aed);
        const row = byCp.get(unalloc.counterparty_id);
        if (row) {
          row.totalSettledAed = addDecimal4(row.totalSettledAed, unallocAmt);
          row.openTradeBalanceAed = subDecimal4(row.openTradeBalanceAed, unallocAmt);
        }
        addControl(unalloc.control_account_id, subDecimal4('0.0000', unallocAmt));
      }

      const controlIds = Array.from(subledgerByControlAcc.keys());
      const glReconciliation: ControlAccountReconciliation[] = [];
      if (controlIds.length > 0) {
        const glRes = await tx.query<{
          account_id: string;
          account_code: string;
          name_en: string;
          debit_aed: string;
          credit_aed: string;
        }>(
          `SELECT
             coa.id AS account_id,
             coa.account_code,
             coa.name_en,
             COALESCE(SUM(gl.debit_aed), 0.0000)::text AS debit_aed,
             COALESCE(SUM(gl.credit_aed), 0.0000)::text AS credit_aed
           FROM chart_of_accounts coa
           LEFT JOIN general_ledger_postings gl
             ON gl.account_id = coa.id AND gl.entry_date <= $2::date
           WHERE coa.id = ANY($1::uuid[])
           GROUP BY coa.id, coa.account_code, coa.name_en
           ORDER BY coa.account_code ASC`,
          [controlIds, asOfDate]
        );
        for (const g of glRes.rows) {
          const subOpen = subledgerByControlAcc.get(g.account_id) || '0.0000';
          // Liability normal balance is CREDIT - DEBIT
          const glBal = subDecimal4(dec(g.credit_aed), dec(g.debit_aed));
          const variance = subDecimal4(subOpen, glBal);
          glReconciliation.push({
            controlAccountCode: g.account_code,
            controlAccountNameEn: g.name_en,
            subledgerOpenAed: subOpen,
            glControlBalanceAed: glBal,
            varianceAed: variance,
            isReconciled: parseDecimal4(variance) === 0n,
          });
        }
      }

      return {
        tenantId: ctx.tenantId,
        asOfDate,
        subledgerType: 'AP',
        counterparties: Array.from(byCp.values()),
        totals: {
          ...grandAging,
          totalRetentionOpenAed: grandRetentionOpen,
        },
        glReconciliation,
      };
    });
  }

  // =========================================================
  // Bank Statement Import & Reconciliation
  // =========================================================
  async listBankStatements(
    db: DbExecutor | Pool,
    ctx: AccountingTenantContext,
    filters?: { bankAccountId?: string; matchStatus?: BankMatchStatus }
  ): Promise<BankStatementLineRecord[]> {
    return withTenantContext(db, ctx, async (tx) => {
      const clauses: string[] = [];
      const params: unknown[] = [];
      if (filters?.bankAccountId) {
        params.push(assertValidUuid(filters.bankAccountId, 'bankAccountId'));
        clauses.push(`bank_account_id = $${params.length}`);
      }
      if (filters?.matchStatus) {
        params.push(filters.matchStatus);
        clauses.push(`match_status = $${params.length}`);
      }
      const whereSql = clauses.length > 0 ? `WHERE ${clauses.join(' AND ')}` : '';
      const res = await tx.query<Record<string, unknown>>(
        `SELECT id, tenant_id, bank_account_id, statement_date::text AS statement_date,
                bank_ref, description, deposit_aed::text AS deposit_aed,
                withdrawal_aed::text AS withdrawal_aed,
                statement_balance_aed::text AS statement_balance_aed,
                match_status, matched_journal_line_id, reconciled_by,
                reconciled_at::text AS reconciled_at, created_by, created_at::text AS created_at
         FROM bank_statement_lines
         ${whereSql}
         ORDER BY statement_date ASC, created_at ASC`,
        params
      );
      return res.rows.map(mapBankStatementRow);
    });
  }

  async importBankStatementLines(
    db: DbExecutor | Pool,
    ctx: AccountingTenantContext,
    input: {
      bankAccountId: string;
      lines: Array<{
        statementDate: string;
        bankRef: string;
        description: string;
        depositAed: string;
        withdrawalAed: string;
        statementBalanceAed?: string | null;
      }>;
    }
  ): Promise<BankStatementLineRecord[]> {
    return withTenantContext(db, ctx, async (tx) => {
      await assertActiveAccountsExist(tx, [input.bankAccountId]);

      const created: BankStatementLineRecord[] = [];
      for (const line of input.lines) {
        const res = await tx.query<Record<string, unknown>>(
          `INSERT INTO bank_statement_lines (
             tenant_id, bank_account_id, statement_date, bank_ref, description,
             deposit_aed, withdrawal_aed, statement_balance_aed, match_status, created_by
           ) VALUES (
             $1, $2, $3::date, $4, $5,
             $6::numeric(18,4), $7::numeric(18,4), $8::numeric(18,4), 'UNMATCHED', $9
           ) RETURNING id, tenant_id, bank_account_id, statement_date::text AS statement_date,
                       bank_ref, description, deposit_aed::text AS deposit_aed,
                       withdrawal_aed::text AS withdrawal_aed,
                       statement_balance_aed::text AS statement_balance_aed,
                       match_status, matched_journal_line_id, reconciled_by,
                       reconciled_at::text AS reconciled_at, created_by, created_at::text AS created_at`,
          [
            ctx.tenantId,
            input.bankAccountId,
            line.statementDate,
            line.bankRef,
            line.description,
            line.depositAed,
            line.withdrawalAed,
            line.statementBalanceAed ?? null,
            ctx.userId,
          ]
        );
        created.push(mapBankStatementRow(res.rows[0]));
      }

      await insertAuditInTx(tx, {
        tenantId: ctx.tenantId,
        actorUserId: ctx.userId,
        actorFirebaseUid: ctx.firebaseUid,
        action: 'BANK_STATEMENT_IMPORTED',
        entityType: 'bank_statement_lines',
        entityId: input.bankAccountId,
        requestId: ctx.requestId,
        payload: {
          bankAccountId: input.bankAccountId,
          lineCount: created.length,
        },
      });

      return created;
    });
  }

  async reconcileBankStatementLine(
    db: DbExecutor | Pool,
    ctx: AccountingTenantContext,
    input: { statementLineId: string; journalLineId: string }
  ): Promise<BankStatementLineRecord> {
    return withTenantContext(db, ctx, async (tx) => {
      const stmtRes = await tx.query<Record<string, unknown>>(
        `SELECT id, bank_account_id, deposit_aed::text AS deposit_aed,
                withdrawal_aed::text AS withdrawal_aed, match_status, bank_ref
         FROM bank_statement_lines
         WHERE id = $1
         FOR UPDATE`,
        [input.statementLineId]
      );
      if (stmtRes.rows.length === 0) {
        throw new AccountingDomainError('STATEMENT_LINE_NOT_FOUND', 'Bank statement line not found.', 404);
      }
      const stmt = stmtRes.rows[0];
      if (stmt.match_status === 'RECONCILED') {
        throw new AccountingDomainError(
          'ALREADY_RECONCILED',
          `Statement line ${String(stmt.bank_ref)} is already reconciled.`,
          409
        );
      }

      const jlRes = await tx.query<{
        id: string;
        account_id: string;
        debit_aed: string;
        credit_aed: string;
        status: string;
      }>(
        `SELECT jl.id, jl.account_id, jl.debit_aed::text AS debit_aed,
                jl.credit_aed::text AS credit_aed, je.status
         FROM journal_lines jl
         JOIN journal_entries je ON je.id = jl.journal_entry_id
         WHERE jl.id = $1`,
        [input.journalLineId]
      );
      if (jlRes.rows.length === 0) {
        throw new AccountingDomainError('JOURNAL_LINE_NOT_FOUND', 'Target journal line not found.', 404);
      }
      const jl = jlRes.rows[0];
      if (jl.status === 'DRAFT') {
        throw new AccountingDomainError(
          'UNPOSTED_JOURNAL_LINE',
          'Cannot reconcile bank statement against an unposted DRAFT journal line.',
          409
        );
      }
      if (jl.account_id !== String(stmt.bank_account_id)) {
        throw new AccountingDomainError(
          'BANK_ACCOUNT_MISMATCH',
          'Statement bank account does not match target GL journal line account.',
          400
        );
      }

      const stmtDep = dec(stmt.deposit_aed);
      const stmtWth = dec(stmt.withdrawal_aed);
      const jlDebit = dec(jl.debit_aed);
      const jlCredit = dec(jl.credit_aed);

      if (compareDecimal4(stmtDep, jlDebit) !== 0 || compareDecimal4(stmtWth, jlCredit) !== 0) {
        throw new AccountingDomainError(
          'BANK_MATCH_AMOUNT_MISMATCH',
          `Statement amount (+${stmtDep}/-${stmtWth}) does not equal GL bank line (+${jlDebit}/-${jlCredit}).`,
          400
        );
      }

      const existingMatch = await tx.query<{ id: string }>(
        `SELECT id FROM bank_statement_lines WHERE matched_journal_line_id = $1 LIMIT 1`,
        [input.journalLineId]
      );
      if (existingMatch.rows.length > 0) {
        throw new AccountingDomainError(
          'JOURNAL_LINE_ALREADY_RECONCILED',
          'Target GL journal line is already reconciled to another bank statement line.',
          409
        );
      }

      const updRes = await tx.query<Record<string, unknown>>(
        `UPDATE bank_statement_lines
         SET match_status = 'RECONCILED',
             matched_journal_line_id = $2,
             reconciled_by = $3,
             reconciled_at = NOW()
         WHERE id = $1
         RETURNING id, tenant_id, bank_account_id, statement_date::text AS statement_date,
                   bank_ref, description, deposit_aed::text AS deposit_aed,
                   withdrawal_aed::text AS withdrawal_aed,
                   statement_balance_aed::text AS statement_balance_aed,
                   match_status, matched_journal_line_id, reconciled_by,
                   reconciled_at::text AS reconciled_at, created_by, created_at::text AS created_at`,
        [input.statementLineId, input.journalLineId, ctx.userId]
      );

      const reconciled = mapBankStatementRow(updRes.rows[0]);
      await insertAuditInTx(tx, {
        tenantId: ctx.tenantId,
        actorUserId: ctx.userId,
        actorFirebaseUid: ctx.firebaseUid,
        action: 'BANK_STATEMENT_RECONCILED',
        entityType: 'bank_statement_lines',
        entityId: reconciled.id,
        requestId: ctx.requestId,
        payload: {
          bankRef: reconciled.bankRef,
          matchedJournalLineId: input.journalLineId,
          depositAed: reconciled.depositAed,
          withdrawalAed: reconciled.withdrawalAed,
        },
      });
      return reconciled;
    });
  }

  async getBankReconciliationProof(
    db: DbExecutor | Pool,
    ctx: AccountingTenantContext,
    bankAccountId: string,
    asOfDate: string
  ): Promise<BankReconciliationProof> {
    const safeBankAccId = assertValidUuid(bankAccountId, 'bankAccountId');
    return withTenantContext(db, ctx, async (tx) => {
      const accRes = await tx.query<{ id: string; account_code: string; name_en: string }>(
        `SELECT id, account_code, name_en FROM chart_of_accounts WHERE id = $1 LIMIT 1`,
        [safeBankAccId]
      );
      if (accRes.rows.length === 0) {
        throw new AccountingDomainError('ACCOUNT_NOT_FOUND', 'Bank GL account not found.', 404);
      }
      const acc = accRes.rows[0];

      const glRes = await tx.query<{ debit_aed: string; credit_aed: string }>(
        `SELECT
           COALESCE(SUM(debit_aed), 0.0000)::text AS debit_aed,
           COALESCE(SUM(credit_aed), 0.0000)::text AS credit_aed
         FROM general_ledger_postings
         WHERE account_id = $1 AND entry_date <= $2::date`,
        [safeBankAccId, asOfDate]
      );
      const glBookBalanceAed = subDecimal4(dec(glRes.rows[0].debit_aed), dec(glRes.rows[0].credit_aed));

      const recGlRes = await tx.query<{ debit_aed: string; credit_aed: string }>(
        `SELECT
           COALESCE(SUM(gl.debit_aed), 0.0000)::text AS debit_aed,
           COALESCE(SUM(gl.credit_aed), 0.0000)::text AS credit_aed
         FROM general_ledger_postings gl
         JOIN bank_statement_lines bsl ON bsl.matched_journal_line_id = gl.journal_line_id
         WHERE gl.account_id = $1
           AND gl.entry_date <= $2::date
           AND bsl.match_status = 'RECONCILED'`,
        [safeBankAccId, asOfDate]
      );
      const reconciledGlNetAed = subDecimal4(dec(recGlRes.rows[0].debit_aed), dec(recGlRes.rows[0].credit_aed));
      const unreconciledGlNetAed = subDecimal4(glBookBalanceAed, reconciledGlNetAed);

      const stmtRes = await tx.query<{
        match_status: BankMatchStatus;
        cnt: string;
        dep_sum: string;
        wth_sum: string;
      }>(
        `SELECT
           match_status,
           COUNT(*)::text AS cnt,
           COALESCE(SUM(deposit_aed), 0.0000)::text AS dep_sum,
           COALESCE(SUM(withdrawal_aed), 0.0000)::text AS wth_sum
         FROM bank_statement_lines
         WHERE bank_account_id = $1 AND statement_date <= $2::date
         GROUP BY match_status`,
        [safeBankAccId, asOfDate]
      );

      let reconciledStatementNetAed = '0.0000';
      let unmatchedStatementNetAed = '0.0000';
      let matchedItemCount = 0;
      let unmatchedStatementCount = 0;

      for (const s of stmtRes.rows) {
        const net = subDecimal4(dec(s.dep_sum), dec(s.wth_sum));
        if (s.match_status === 'RECONCILED') {
          reconciledStatementNetAed = net;
          matchedItemCount = Number(s.cnt);
        } else {
          unmatchedStatementNetAed = net;
          unmatchedStatementCount = Number(s.cnt);
        }
      }

      return {
        tenantId: ctx.tenantId,
        bankAccountId: safeBankAccId,
        bankAccountCode: acc.account_code,
        bankAccountNameEn: acc.name_en,
        asOfDate,
        glBookBalanceAed,
        reconciledGlNetAed,
        unreconciledGlNetAed,
        reconciledStatementNetAed,
        unmatchedStatementNetAed,
        matchedItemCount,
        unmatchedStatementCount,
        isStatementToMatchedGlEqual:
          compareDecimal4(reconciledStatementNetAed, reconciledGlNetAed) === 0,
      };
    });
  }
}

export const defaultSubledgersRepository = new SubledgersRepository();
