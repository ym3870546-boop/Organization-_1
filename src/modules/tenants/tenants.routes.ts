import express, { type Response, type Router } from 'express';
import type { Pool } from 'pg';
import { getConfiguredDbPoolOrNull, type DbExecutor } from '../../db/pool.ts';
import { listCurrentTenantMembers } from '../../db/repositories/tenantSecurity.repository.ts';
import {
  createAuthenticateMiddleware,
  requireOrgRoles,
  type FirebaseTokenVerifier,
  type RequestWithAuth,
  type ServerMembershipResolver,
} from '../../middleware/auth.middleware.ts';

export interface CreateTenantSecurityRouterOptions {
  verifyToken?: FirebaseTokenVerifier;
  dbExecutor?: DbExecutor | Pool | null;
  resolveMembership?: ServerMembershipResolver;
  enforceAppRole?: boolean;
}

export function createTenantSecurityRouter(options?: CreateTenantSecurityRouterOptions): Router {
  const router = express.Router();
  const enforceAppRole = options?.enforceAppRole ?? false;

  const authenticate = createAuthenticateMiddleware({
    verifyToken: options?.verifyToken,
    dbExecutor: options?.dbExecutor,
    resolveMembership: options?.resolveMembership,
    enforceAppRole,
  });

  router.use(authenticate);

  router.get('/auth/me', (req: RequestWithAuth, res: Response) => {
    if (!req.caller) {
      res.status(401).json({ ok: false, error: { code: 'AUTH_REQUIRED', message: 'Unauthorized.' } });
      return;
    }
    res.json({
      ok: true,
      data: {
        uid: req.caller.uid,
        userId: req.caller.userId,
        email: req.caller.email,
        tenantId: req.caller.tenantId,
        orgRole: req.caller.orgRole,
        structuralRole: req.caller.role,
        isAdmin: req.caller.isAdmin,
        membershipSource: req.caller.membershipSource,
      },
    });
  });

  router.get(
    '/tenants/current/members',
    requireOrgRoles('owner', 'admin', 'project_manager'),
    async (req: RequestWithAuth, res: Response) => {
      const caller = req.caller;
      if (!caller) {
        res.status(401).json({ ok: false, error: { code: 'AUTH_REQUIRED', message: 'Unauthorized.' } });
        return;
      }

      const db =
        options?.dbExecutor !== undefined ? options.dbExecutor : getConfiguredDbPoolOrNull();
      if (!db || !caller.userId) {
        res.status(503).json({
          ok: false,
          error: {
            code: 'DATABASE_NOT_CONFIGURED',
            message: 'PostgreSQL tenant directory is not connected in standalone dev mode.',
          },
        });
        return;
      }

      try {
        const members = await listCurrentTenantMembers(db, {
          tenantId: caller.tenantId,
          userId: caller.userId,
          isPlatformAdmin: caller.isPlatformAdmin,
          enforceAppRole,
        });
        res.json({ ok: true, data: members });
      } catch (err) {
        const statusCode =
          typeof (err as { statusCode?: number }).statusCode === 'number'
            ? (err as { statusCode: number }).statusCode
            : 500;
        res.status(statusCode).json({
          ok: false,
          error: {
            code: (err as { code?: string }).code || 'TENANT_QUERY_FAILED',
            message: err instanceof Error ? err.message : 'Unable to query tenant members.',
          },
        });
      }
    }
  );

  return router;
}
