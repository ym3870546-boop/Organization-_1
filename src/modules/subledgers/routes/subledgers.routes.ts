import express, { type Response, type Router } from 'express';
import type { Pool } from 'pg';
import { getConfiguredDbPoolOrNull, type DbExecutor } from '../../../db/pool.ts';
import {
  createAuthenticateMiddleware,
  requireOrgRoles,
  type AuthenticatedCallerContext,
  type FirebaseTokenVerifier,
  type RequestWithAuth,
  type ServerMembershipResolver,
} from '../../../middleware/auth.middleware.ts';
import {
  AccountingDomainError,
  type AccountingTenantContext,
} from '../../accounting/repositories/accounting.repository.ts';
import {
  defaultSubledgersRepository,
  SubledgersRepository,
} from '../repositories/subledgers.repository.ts';
import type {
  BankMatchStatus,
  CounterpartyType,
  PaymentDirection,
  SubledgerDocStatus,
} from '../types/subledgers.types.ts';
import {
  createApBillSchema,
  createArInvoiceSchema,
  createCounterpartySchema,
  createPaymentSchema,
  importBankStatementSchema,
  postSubledgerDocSchema,
  reconcileBankStatementSchema,
  releaseRetentionSchema,
  updateCounterpartySchema,
} from '../validators/subledgers.validators.ts';

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export interface CreateSubledgersRouterOptions {
  repository?: SubledgersRepository;
  verifyToken?: FirebaseTokenVerifier;
  dbExecutor?: DbExecutor | Pool | null;
  resolveMembership?: ServerMembershipResolver;
  enforceAppRole?: boolean;
}

function getTenantContext(req: RequestWithAuth): {
  caller: AuthenticatedCallerContext;
  ctx: AccountingTenantContext;
} | null {
  const caller = req.caller;
  if (!caller || !caller.userId) return null;
  const reqIdHeader = req.headers['x-request-id'];
  const requestId = typeof reqIdHeader === 'string' ? reqIdHeader.slice(0, 128) : undefined;
  return {
    caller,
    ctx: {
      tenantId: caller.tenantId,
      userId: caller.userId,
      firebaseUid: caller.uid,
      isPlatformAdmin: caller.isPlatformAdmin,
      requestId,
    },
  };
}

function handleSubledgerError(res: Response, err: unknown): void {
  if (err instanceof AccountingDomainError) {
    res.status(err.statusCode).json({
      ok: false,
      error: { code: err.code, message: err.message },
    });
    return;
  }
  const statusCode =
    typeof (err as { statusCode?: unknown }).statusCode === 'number'
      ? (err as { statusCode: number }).statusCode
      : 500;
  const code =
    typeof (err as { code?: unknown }).code === 'string'
      ? (err as { code: string }).code
      : 'SUBLEDGER_ERROR';
  const msg = err instanceof Error ? err.message : 'Unexpected sub-ledger operation error.';
  res.status(statusCode).json({
    ok: false,
    error: { code, message: msg },
  });
}

export function createSubledgersRouter(options?: CreateSubledgersRouterOptions): Router {
  const router = express.Router();
  const repo = options?.repository || defaultSubledgersRepository;
  const enforceAppRole = options?.enforceAppRole ?? true;

  const resolveDb = (): DbExecutor | Pool | null =>
    options?.dbExecutor !== undefined ? options.dbExecutor : getConfiguredDbPoolOrNull();

  const authenticate = createAuthenticateMiddleware({
    verifyToken: options?.verifyToken,
    dbExecutor: options?.dbExecutor,
    resolveMembership: options?.resolveMembership,
    enforceAppRole,
  });

  router.use(authenticate);

  const requireDbAndTenant = (
    req: RequestWithAuth,
    res: Response
  ): { db: DbExecutor | Pool; ctx: AccountingTenantContext } | null => {
    const db = resolveDb();
    const authCtx = getTenantContext(req);
    if (!db || !authCtx) {
      res.status(503).json({
        ok: false,
        error: {
          code: 'ACCOUNTING_DB_UNAVAILABLE',
          message: 'PostgreSQL sub-ledger engine requires a configured tenant database session.',
        },
      });
      return null;
    }
    return {
      db,
      ctx: {
        ...authCtx.ctx,
        enforceAppRole,
      },
    };
  };

  // --- Counterparties (Clients, Subcontractors, Suppliers, Consultants) ---
  router.get('/counterparties', async (req: RequestWithAuth, res: Response) => {
    const scope = requireDbAndTenant(req, res);
    if (!scope) return;
    try {
      const counterpartyType =
        typeof req.query.type === 'string' ? (req.query.type as CounterpartyType) : undefined;
      const activeOnly = req.query.activeOnly === 'true';
      const data = await repo.listCounterparties(scope.db, scope.ctx, { counterpartyType, activeOnly });
      res.json({ ok: true, data });
    } catch (err) {
      handleSubledgerError(res, err);
    }
  });

  router.post(
    '/counterparties',
    requireOrgRoles('owner', 'admin', 'accountant'),
    async (req: RequestWithAuth, res: Response) => {
      const scope = requireDbAndTenant(req, res);
      if (!scope) return;
      const parsed = createCounterpartySchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({
          ok: false,
          error: {
            code: 'INVALID_COUNTERPARTY_INPUT',
            message: parsed.error.issues[0]?.message || 'Invalid counterparty payload.',
          },
        });
        return;
      }
      try {
        const data = await repo.createCounterparty(scope.db, scope.ctx, parsed.data);
        res.status(201).json({ ok: true, data });
      } catch (err) {
        handleSubledgerError(res, err);
      }
    }
  );

  router.patch(
    '/counterparties/:counterpartyId',
    requireOrgRoles('owner', 'admin', 'accountant'),
    async (req: RequestWithAuth, res: Response) => {
      const scope = requireDbAndTenant(req, res);
      if (!scope) return;
      const parsed = updateCounterpartySchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({
          ok: false,
          error: {
            code: 'INVALID_COUNTERPARTY_PATCH',
            message: parsed.error.issues[0]?.message || 'Invalid counterparty update.',
          },
        });
        return;
      }
      try {
        const data = await repo.updateCounterparty(
          scope.db,
          scope.ctx,
          String(req.params.counterpartyId),
          parsed.data
        );
        res.json({ ok: true, data });
      } catch (err) {
        handleSubledgerError(res, err);
      }
    }
  );

  // --- Accounts Receivable Sub-Ledger ---
  router.get('/ar/invoices', async (req: RequestWithAuth, res: Response) => {
    const scope = requireDbAndTenant(req, res);
    if (!scope) return;
    try {
      const clientId = typeof req.query.clientId === 'string' ? req.query.clientId : undefined;
      const status = typeof req.query.status === 'string' ? (req.query.status as SubledgerDocStatus) : undefined;
      const data = await repo.listArInvoices(scope.db, scope.ctx, { clientId, status });
      res.json({ ok: true, data });
    } catch (err) {
      handleSubledgerError(res, err);
    }
  });

  router.post(
    '/ar/invoices',
    requireOrgRoles('owner', 'admin', 'accountant'),
    async (req: RequestWithAuth, res: Response) => {
      const scope = requireDbAndTenant(req, res);
      if (!scope) return;
      const parsed = createArInvoiceSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({
          ok: false,
          error: {
            code: 'INVALID_AR_INVOICE_INPUT',
            message: parsed.error.issues[0]?.message || 'Invalid AR invoice payload.',
          },
        });
        return;
      }
      try {
        const data = await repo.createArInvoice(scope.db, scope.ctx, parsed.data);
        res.status(201).json({ ok: true, data });
      } catch (err) {
        handleSubledgerError(res, err);
      }
    }
  );

  router.post(
    '/ar/invoices/:invoiceId/post',
    requireOrgRoles('owner', 'admin', 'accountant'),
    async (req: RequestWithAuth, res: Response) => {
      const scope = requireDbAndTenant(req, res);
      if (!scope) return;
      const parsed = postSubledgerDocSchema.safeParse(req.body ?? {});
      if (!parsed.success) {
        res.status(400).json({
          ok: false,
          error: {
            code: 'INVALID_POST_INPUT',
            message: parsed.error.issues[0]?.message || 'Invalid post payload.',
          },
        });
        return;
      }
      try {
        const data = await repo.postArInvoice(scope.db, scope.ctx, String(req.params.invoiceId), parsed.data);
        res.json({ ok: true, data });
      } catch (err) {
        handleSubledgerError(res, err);
      }
    }
  );

  router.post(
    '/ar/invoices/:invoiceId/release-retention',
    requireOrgRoles('owner', 'admin', 'accountant'),
    async (req: RequestWithAuth, res: Response) => {
      const scope = requireDbAndTenant(req, res);
      if (!scope) return;
      const parsed = releaseRetentionSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({
          ok: false,
          error: {
            code: 'INVALID_RETENTION_RELEASE',
            message: parsed.error.issues[0]?.message || 'Invalid retention release payload.',
          },
        });
        return;
      }
      try {
        const data = await repo.releaseArRetention(
          scope.db,
          scope.ctx,
          String(req.params.invoiceId),
          parsed.data
        );
        res.status(201).json({ ok: true, data });
      } catch (err) {
        handleSubledgerError(res, err);
      }
    }
  );

  router.get('/ar/summary', async (req: RequestWithAuth, res: Response) => {
    const scope = requireDbAndTenant(req, res);
    if (!scope) return;
    const asOfDate =
      typeof req.query.asOfDate === 'string'
        ? req.query.asOfDate
        : new Date().toISOString().slice(0, 10);
    if (!ISO_DATE_RE.test(asOfDate)) {
      res.status(400).json({
        ok: false,
        error: { code: 'INVALID_DATE', message: 'asOfDate must follow YYYY-MM-DD format.' },
      });
      return;
    }
    try {
      const data = await repo.getArSummary(scope.db, scope.ctx, asOfDate);
      res.json({ ok: true, data });
    } catch (err) {
      handleSubledgerError(res, err);
    }
  });

  // --- Accounts Payable Sub-Ledger ---
  router.get('/ap/bills', async (req: RequestWithAuth, res: Response) => {
    const scope = requireDbAndTenant(req, res);
    if (!scope) return;
    try {
      const vendorId = typeof req.query.vendorId === 'string' ? req.query.vendorId : undefined;
      const status = typeof req.query.status === 'string' ? (req.query.status as SubledgerDocStatus) : undefined;
      const data = await repo.listApBills(scope.db, scope.ctx, { vendorId, status });
      res.json({ ok: true, data });
    } catch (err) {
      handleSubledgerError(res, err);
    }
  });

  router.post(
    '/ap/bills',
    requireOrgRoles('owner', 'admin', 'accountant'),
    async (req: RequestWithAuth, res: Response) => {
      const scope = requireDbAndTenant(req, res);
      if (!scope) return;
      const parsed = createApBillSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({
          ok: false,
          error: {
            code: 'INVALID_AP_BILL_INPUT',
            message: parsed.error.issues[0]?.message || 'Invalid AP bill payload.',
          },
        });
        return;
      }
      try {
        const data = await repo.createApBill(scope.db, scope.ctx, parsed.data);
        res.status(201).json({ ok: true, data });
      } catch (err) {
        handleSubledgerError(res, err);
      }
    }
  );

  router.post(
    '/ap/bills/:billId/post',
    requireOrgRoles('owner', 'admin', 'accountant'),
    async (req: RequestWithAuth, res: Response) => {
      const scope = requireDbAndTenant(req, res);
      if (!scope) return;
      const parsed = postSubledgerDocSchema.safeParse(req.body ?? {});
      if (!parsed.success) {
        res.status(400).json({
          ok: false,
          error: {
            code: 'INVALID_POST_INPUT',
            message: parsed.error.issues[0]?.message || 'Invalid post payload.',
          },
        });
        return;
      }
      try {
        const data = await repo.postApBill(scope.db, scope.ctx, String(req.params.billId), parsed.data);
        res.json({ ok: true, data });
      } catch (err) {
        handleSubledgerError(res, err);
      }
    }
  );

  router.post(
    '/ap/bills/:billId/release-retention',
    requireOrgRoles('owner', 'admin', 'accountant'),
    async (req: RequestWithAuth, res: Response) => {
      const scope = requireDbAndTenant(req, res);
      if (!scope) return;
      const parsed = releaseRetentionSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({
          ok: false,
          error: {
            code: 'INVALID_RETENTION_RELEASE',
            message: parsed.error.issues[0]?.message || 'Invalid retention release payload.',
          },
        });
        return;
      }
      try {
        const data = await repo.releaseApRetention(scope.db, scope.ctx, String(req.params.billId), parsed.data);
        res.status(201).json({ ok: true, data });
      } catch (err) {
        handleSubledgerError(res, err);
      }
    }
  );

  router.get('/ap/summary', async (req: RequestWithAuth, res: Response) => {
    const scope = requireDbAndTenant(req, res);
    if (!scope) return;
    const asOfDate =
      typeof req.query.asOfDate === 'string'
        ? req.query.asOfDate
        : new Date().toISOString().slice(0, 10);
    if (!ISO_DATE_RE.test(asOfDate)) {
      res.status(400).json({
        ok: false,
        error: { code: 'INVALID_DATE', message: 'asOfDate must follow YYYY-MM-DD format.' },
      });
      return;
    }
    try {
      const data = await repo.getApSummary(scope.db, scope.ctx, asOfDate);
      res.json({ ok: true, data });
    } catch (err) {
      handleSubledgerError(res, err);
    }
  });

  // --- Receipts & Disbursements ---
  router.get('/payments', async (req: RequestWithAuth, res: Response) => {
    const scope = requireDbAndTenant(req, res);
    if (!scope) return;
    try {
      const direction =
        typeof req.query.direction === 'string' ? (req.query.direction as PaymentDirection) : undefined;
      const counterpartyId =
        typeof req.query.counterpartyId === 'string' ? req.query.counterpartyId : undefined;
      const data = await repo.listPayments(scope.db, scope.ctx, { direction, counterpartyId });
      res.json({ ok: true, data });
    } catch (err) {
      handleSubledgerError(res, err);
    }
  });

  router.post(
    '/payments',
    requireOrgRoles('owner', 'admin', 'accountant'),
    async (req: RequestWithAuth, res: Response) => {
      const scope = requireDbAndTenant(req, res);
      if (!scope) return;
      const parsed = createPaymentSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({
          ok: false,
          error: {
            code: 'INVALID_PAYMENT_INPUT',
            message: parsed.error.issues[0]?.message || 'Invalid payment payload.',
          },
        });
        return;
      }
      try {
        const data = await repo.createPayment(scope.db, scope.ctx, parsed.data);
        res.status(201).json({ ok: true, data });
      } catch (err) {
        handleSubledgerError(res, err);
      }
    }
  );

  // --- Bank Statement Reconciliation ---
  router.get('/bank/statements', async (req: RequestWithAuth, res: Response) => {
    const scope = requireDbAndTenant(req, res);
    if (!scope) return;
    try {
      const bankAccountId =
        typeof req.query.bankAccountId === 'string' ? req.query.bankAccountId : undefined;
      const matchStatus =
        typeof req.query.matchStatus === 'string' ? (req.query.matchStatus as BankMatchStatus) : undefined;
      const data = await repo.listBankStatements(scope.db, scope.ctx, { bankAccountId, matchStatus });
      res.json({ ok: true, data });
    } catch (err) {
      handleSubledgerError(res, err);
    }
  });

  router.post(
    '/bank/statements/import',
    requireOrgRoles('owner', 'admin', 'accountant'),
    async (req: RequestWithAuth, res: Response) => {
      const scope = requireDbAndTenant(req, res);
      if (!scope) return;
      const parsed = importBankStatementSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({
          ok: false,
          error: {
            code: 'INVALID_STATEMENT_IMPORT',
            message: parsed.error.issues[0]?.message || 'Invalid bank statement payload.',
          },
        });
        return;
      }
      try {
        const data = await repo.importBankStatementLines(scope.db, scope.ctx, parsed.data);
        res.status(201).json({ ok: true, data });
      } catch (err) {
        handleSubledgerError(res, err);
      }
    }
  );

  router.post(
    '/bank/reconcile',
    requireOrgRoles('owner', 'admin', 'accountant'),
    async (req: RequestWithAuth, res: Response) => {
      const scope = requireDbAndTenant(req, res);
      if (!scope) return;
      const parsed = reconcileBankStatementSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({
          ok: false,
          error: {
            code: 'INVALID_RECONCILE_INPUT',
            message: parsed.error.issues[0]?.message || 'Invalid bank reconcile payload.',
          },
        });
        return;
      }
      try {
        const data = await repo.reconcileBankStatementLine(scope.db, scope.ctx, parsed.data);
        res.json({ ok: true, data });
      } catch (err) {
        handleSubledgerError(res, err);
      }
    }
  );

  router.get('/bank/reconciliation-proof', async (req: RequestWithAuth, res: Response) => {
    const scope = requireDbAndTenant(req, res);
    if (!scope) return;
    const bankAccountId = typeof req.query.bankAccountId === 'string' ? req.query.bankAccountId : '';
    if (!UUID_RE.test(bankAccountId)) {
      res.status(400).json({
        ok: false,
        error: { code: 'INVALID_BANK_ACCOUNT_ID', message: 'Valid bankAccountId UUID query parameter is required.' },
      });
      return;
    }
    const asOfDate =
      typeof req.query.asOfDate === 'string'
        ? req.query.asOfDate
        : new Date().toISOString().slice(0, 10);
    if (!ISO_DATE_RE.test(asOfDate)) {
      res.status(400).json({
        ok: false,
        error: { code: 'INVALID_DATE', message: 'asOfDate must follow YYYY-MM-DD format.' },
      });
      return;
    }
    try {
      const data = await repo.getBankReconciliationProof(scope.db, scope.ctx, bankAccountId, asOfDate);
      res.json({ ok: true, data });
    } catch (err) {
      handleSubledgerError(res, err);
    }
  });

  return router;
}
