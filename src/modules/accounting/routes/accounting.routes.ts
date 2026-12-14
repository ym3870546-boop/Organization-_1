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
  AccountingRepository,
  type AccountingTenantContext,
  defaultAccountingRepository,
} from '../repositories/accounting.repository.ts';
import type { AccountType, JournalStatus } from '../types/accounting.types.ts';
import {
  closePeriodSchema,
  createAccountSchema,
  createJournalSchema,
  createPeriodSchema,
  postJournalSchema,
  reverseJournalSchema,
  updateAccountSchema,
  updateDraftJournalSchema,
} from '../validators/accounting.validators.ts';

export interface CreateAccountingRouterOptions {
  repository?: AccountingRepository;
  verifyToken?: FirebaseTokenVerifier;
  dbExecutor?: DbExecutor | Pool | null;
  resolveMembership?: ServerMembershipResolver;
  enforceAppRole?: boolean;
}

function getAccountingContext(req: RequestWithAuth): {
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

function handleAccountingError(res: Response, err: unknown): void {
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
      : 'ACCOUNTING_ERROR';
  const msg = err instanceof Error ? err.message : 'Unexpected accounting operation error.';
  res.status(statusCode).json({
    ok: false,
    error: { code, message: msg },
  });
}

export function createAccountingRouter(options?: CreateAccountingRouterOptions): Router {
  const router = express.Router();
  const repo = options?.repository || defaultAccountingRepository;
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
    const authCtx = getAccountingContext(req);
    if (!db || !authCtx) {
      res.status(503).json({
        ok: false,
        error: {
          code: 'ACCOUNTING_DB_UNAVAILABLE',
          message: 'PostgreSQL accounting engine requires a configured tenant database session.',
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

  // --- Chart of Accounts ---
  router.get('/coa', async (req: RequestWithAuth, res: Response) => {
    const scope = requireDbAndTenant(req, res);
    if (!scope) return;
    try {
      const accountType =
        typeof req.query.accountType === 'string' ? (req.query.accountType as AccountType) : undefined;
      const activeOnly = req.query.activeOnly === 'true';
      const data = await repo.listAccounts(scope.db, scope.ctx, { accountType, activeOnly });
      res.json({ ok: true, data });
    } catch (err) {
      handleAccountingError(res, err);
    }
  });

  router.post(
    '/coa/initialize-uae',
    requireOrgRoles('owner', 'admin', 'accountant'),
    async (req: RequestWithAuth, res: Response) => {
      const scope = requireDbAndTenant(req, res);
      if (!scope) return;
      try {
        const data = await repo.initializeStandardUaeCoa(scope.db, scope.ctx);
        res.status(201).json({ ok: true, data });
      } catch (err) {
        handleAccountingError(res, err);
      }
    }
  );

  router.post(
    '/coa',
    requireOrgRoles('owner', 'admin', 'accountant'),
    async (req: RequestWithAuth, res: Response) => {
      const scope = requireDbAndTenant(req, res);
      if (!scope) return;
      const parsed = createAccountSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({
          ok: false,
          error: { code: 'INVALID_ACCOUNT_INPUT', message: parsed.error.issues[0]?.message || 'Invalid input.' },
        });
        return;
      }
      try {
        const data = await repo.createAccount(scope.db, scope.ctx, parsed.data);
        res.status(201).json({ ok: true, data });
      } catch (err) {
        handleAccountingError(res, err);
      }
    }
  );

  router.patch(
    '/coa/:accountId',
    requireOrgRoles('owner', 'admin', 'accountant'),
    async (req: RequestWithAuth, res: Response) => {
      const scope = requireDbAndTenant(req, res);
      if (!scope) return;
      const parsed = updateAccountSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({
          ok: false,
          error: { code: 'INVALID_ACCOUNT_PATCH', message: parsed.error.issues[0]?.message || 'Invalid patch.' },
        });
        return;
      }
      try {
        const data = await repo.updateAccount(scope.db, scope.ctx, String(req.params.accountId), parsed.data);
        res.json({ ok: true, data });
      } catch (err) {
        handleAccountingError(res, err);
      }
    }
  );

  // --- Fiscal Periods ---
  router.get('/periods', async (req: RequestWithAuth, res: Response) => {
    const scope = requireDbAndTenant(req, res);
    if (!scope) return;
    try {
      const data = await repo.listFiscalPeriods(scope.db, scope.ctx);
      res.json({ ok: true, data });
    } catch (err) {
      handleAccountingError(res, err);
    }
  });

  router.post(
    '/periods',
    requireOrgRoles('owner', 'admin', 'accountant'),
    async (req: RequestWithAuth, res: Response) => {
      const scope = requireDbAndTenant(req, res);
      if (!scope) return;
      const parsed = createPeriodSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({
          ok: false,
          error: { code: 'INVALID_PERIOD_INPUT', message: parsed.error.issues[0]?.message || 'Invalid period.' },
        });
        return;
      }
      try {
        const data = await repo.createFiscalPeriod(scope.db, scope.ctx, parsed.data);
        res.status(201).json({ ok: true, data });
      } catch (err) {
        handleAccountingError(res, err);
      }
    }
  );

  router.post(
    '/periods/:periodId/close',
    requireOrgRoles('owner', 'admin', 'accountant'),
    async (req: RequestWithAuth, res: Response) => {
      const scope = requireDbAndTenant(req, res);
      if (!scope) return;
      const parsed = closePeriodSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({
          ok: false,
          error: { code: 'INVALID_PERIOD_CLOSE', message: parsed.error.issues[0]?.message || 'Invalid request.' },
        });
        return;
      }
      try {
        const data = await repo.closeFiscalPeriod(
          scope.db,
          scope.ctx,
          String(req.params.periodId),
          parsed.data.targetStatus,
          parsed.data.reason
        );
        res.json({ ok: true, data });
      } catch (err) {
        handleAccountingError(res, err);
      }
    }
  );

  // --- Journal Entries (Draft, Controlled Edit, Atomic Post, Immutable Reversal) ---
  router.get('/journals', async (req: RequestWithAuth, res: Response) => {
    const scope = requireDbAndTenant(req, res);
    if (!scope) return;
    try {
      const status = typeof req.query.status === 'string' ? (req.query.status as JournalStatus) : undefined;
      const periodId = typeof req.query.periodId === 'string' ? req.query.periodId : undefined;
      const rawLimit = typeof req.query.limit === 'string' ? Number(req.query.limit) : undefined;
      const rawOffset = typeof req.query.offset === 'string' ? Number(req.query.offset) : undefined;
      const limit = rawLimit !== undefined && Number.isFinite(rawLimit) ? rawLimit : undefined;
      const offset = rawOffset !== undefined && Number.isFinite(rawOffset) ? rawOffset : undefined;
      const data = await repo.listJournals(scope.db, scope.ctx, { status, periodId, limit, offset });
      res.json({ ok: true, data });
    } catch (err) {
      handleAccountingError(res, err);
    }
  });

  router.get('/journals/:journalId', async (req: RequestWithAuth, res: Response) => {
    const scope = requireDbAndTenant(req, res);
    if (!scope) return;
    try {
      const data = await repo.getJournalById(scope.db, scope.ctx, String(req.params.journalId));
      if (!data) {
        res.status(404).json({ ok: false, error: { code: 'JOURNAL_NOT_FOUND', message: 'Journal entry not found.' } });
        return;
      }
      res.json({ ok: true, data });
    } catch (err) {
      handleAccountingError(res, err);
    }
  });

  router.post(
    '/journals',
    requireOrgRoles('owner', 'admin', 'accountant'),
    async (req: RequestWithAuth, res: Response) => {
      const scope = requireDbAndTenant(req, res);
      if (!scope) return;
      const parsed = createJournalSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({
          ok: false,
          error: { code: 'INVALID_JOURNAL_INPUT', message: parsed.error.issues[0]?.message || 'Invalid journal.' },
        });
        return;
      }
      try {
        const data = await repo.createDraftJournal(scope.db, scope.ctx, parsed.data);
        res.status(201).json({ ok: true, data });
      } catch (err) {
        handleAccountingError(res, err);
      }
    }
  );

  router.put(
    '/journals/:journalId',
    requireOrgRoles('owner', 'admin', 'accountant'),
    async (req: RequestWithAuth, res: Response) => {
      const scope = requireDbAndTenant(req, res);
      if (!scope) return;
      const parsed = updateDraftJournalSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({
          ok: false,
          error: { code: 'INVALID_JOURNAL_UPDATE', message: parsed.error.issues[0]?.message || 'Invalid update.' },
        });
        return;
      }
      try {
        const data = await repo.updateDraftJournal(scope.db, scope.ctx, String(req.params.journalId), parsed.data);
        res.json({ ok: true, data });
      } catch (err) {
        handleAccountingError(res, err);
      }
    }
  );

  router.post(
    '/journals/:journalId/post',
    requireOrgRoles('owner', 'admin', 'accountant'),
    async (req: RequestWithAuth, res: Response) => {
      const scope = requireDbAndTenant(req, res);
      if (!scope) return;
      const parsed = postJournalSchema.safeParse(req.body ?? {});
      if (!parsed.success) {
        res.status(400).json({
          ok: false,
          error: { code: 'INVALID_POST_INPUT', message: parsed.error.issues[0]?.message || 'Invalid post payload.' },
        });
        return;
      }
      try {
        const data = await repo.postJournal(scope.db, scope.ctx, String(req.params.journalId), parsed.data);
        res.json({ ok: true, data });
      } catch (err) {
        handleAccountingError(res, err);
      }
    }
  );

  router.post(
    '/journals/:journalId/reverse',
    requireOrgRoles('owner', 'admin', 'accountant'),
    async (req: RequestWithAuth, res: Response) => {
      const scope = requireDbAndTenant(req, res);
      if (!scope) return;
      const parsed = reverseJournalSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({
          ok: false,
          error: { code: 'INVALID_REVERSAL_INPUT', message: parsed.error.issues[0]?.message || 'Invalid reversal payload.' },
        });
        return;
      }
      try {
        const data = await repo.reverseJournal(scope.db, scope.ctx, String(req.params.journalId), parsed.data);
        res.status(201).json({ ok: true, data });
      } catch (err) {
        handleAccountingError(res, err);
      }
    }
  );

  // --- General Ledger, Trial Balance & Audit Trail ---
  router.get('/ledger', async (req: RequestWithAuth, res: Response) => {
    const scope = requireDbAndTenant(req, res);
    if (!scope) return;
    try {
      const data = await repo.getGeneralLedger(scope.db, scope.ctx, {
        accountId: typeof req.query.accountId === 'string' ? req.query.accountId : undefined,
        periodId: typeof req.query.periodId === 'string' ? req.query.periodId : undefined,
        fromDate: typeof req.query.fromDate === 'string' ? req.query.fromDate : undefined,
        toDate: typeof req.query.toDate === 'string' ? req.query.toDate : undefined,
      });
      res.json({ ok: true, data });
    } catch (err) {
      handleAccountingError(res, err);
    }
  });

  router.get('/trial-balance', async (req: RequestWithAuth, res: Response) => {
    const scope = requireDbAndTenant(req, res);
    if (!scope) return;
    try {
      const data = await repo.getTrialBalance(scope.db, scope.ctx, {
        asOfDate: typeof req.query.asOfDate === 'string' ? req.query.asOfDate : undefined,
        periodId: typeof req.query.periodId === 'string' ? req.query.periodId : undefined,
      });
      res.json({ ok: true, data });
    } catch (err) {
      handleAccountingError(res, err);
    }
  });

  router.get(
    '/audit-trail',
    requireOrgRoles('owner', 'admin', 'accountant', 'project_manager'),
    async (req: RequestWithAuth, res: Response) => {
      const scope = requireDbAndTenant(req, res);
      if (!scope) return;
      try {
        const limit = typeof req.query.limit === 'string' ? Number(req.query.limit) || 100 : 100;
        const data = await repo.listFinancialAuditTrail(scope.db, scope.ctx, limit);
        res.json({ ok: true, data });
      } catch (err) {
        handleAccountingError(res, err);
      }
    }
  );

  return router;
}
