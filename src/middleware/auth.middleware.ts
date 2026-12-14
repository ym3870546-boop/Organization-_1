import crypto from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import type { Pool } from 'pg';
import firebaseConfig from '../../firebase-applet-config.json' with { type: 'json' };
import { getConfiguredDbPoolOrNull, type DbExecutor } from '../db/pool.ts';
import {
  appendImmutableAuditLog,
  findMembershipForTenantByFirebaseUid,
  findUserByFirebaseUid,
  type DbTenantMembershipRecord,
  type OrgRole,
  type StructuralRole,
} from '../db/repositories/tenantSecurity.repository.ts';
import { assertValidUuid } from '../db/tenantContext.ts';

export interface VerifiedFirebaseIdentity {
  uid: string;
  email: string;
  emailVerified: boolean;
  isPlatformAdminClaim?: boolean;
}

export type FirebaseTokenVerifier = (token: string) => Promise<VerifiedFirebaseIdentity>;

export interface AuthenticatedCallerContext {
  uid: string;
  userId: string | null;
  email: string;
  emailVerified: boolean;
  isAdmin: boolean;
  isPlatformAdmin: boolean;
  tenantId: string;
  orgRole: OrgRole;
  role: StructuralRole;
  membershipSource: 'postgresql' | 'custom_resolver' | 'standalone_verified';
}

export interface RequestWithAuth extends Request {
  caller?: AuthenticatedCallerContext;
}

export type ServerMembershipResolver = (args: {
  identity: VerifiedFirebaseIdentity;
  requestedTenantId: string | null;
}) => Promise<{
  userId: string | null;
  tenantId: string;
  orgRole: OrgRole;
  structuralRole: StructuralRole;
  isPlatformAdmin: boolean;
} | null>;

export interface AuthMiddlewareOptions {
  verifyToken?: FirebaseTokenVerifier;
  dbExecutor?: DbExecutor | Pool | null;
  resolveMembership?: ServerMembershipResolver;
  requireTenantHeaderWhenDbActive?: boolean;
  enforceAppRole?: boolean;
}

let cachedCerts: { keys: Record<string, string>; expiresAt: number } | null = null;

async function fetchGoogleSecureTokenCerts(): Promise<Record<string, string>> {
  const now = Date.now();
  if (cachedCerts && cachedCerts.expiresAt > now) {
    return cachedCerts.keys;
  }

  const res = await fetch(
    'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com'
  );
  if (!res.ok) {
    throw new Error(`Failed to retrieve Firebase public signing keys (HTTP ${res.status}).`);
  }
  const keys = (await res.json()) as Record<string, string>;
  const cacheControl = res.headers.get('cache-control') || '';
  const match = cacheControl.match(/max-age=(\d+)/i);
  const maxAgeSec = match ? Number(match[1]) : 3600;
  cachedCerts = {
    keys,
    expiresAt: now + maxAgeSec * 1000,
  };
  return keys;
}

export async function verifyFirebaseIdTokenCrypto(token: string): Promise<VerifiedFirebaseIdentity> {
  const parts = token.split('.');
  if (parts.length !== 3) {
    throw new Error('Malformed Firebase JWT structure.');
  }

  const [headerB64, payloadB64, signatureB64] = parts;
  const header = JSON.parse(Buffer.from(headerB64, 'base64url').toString('utf8')) as {
    alg?: string;
    kid?: string;
  };
  if (header.alg !== 'RS256' || !header.kid) {
    throw new Error('Unsupported Firebase JWT algorithm or missing kid.');
  }

  const certs = await fetchGoogleSecureTokenCerts();
  const certPem = certs[header.kid];
  if (!certPem) {
    throw new Error('Firebase JWT signing key ID is unknown or expired.');
  }

  const verifier = crypto.createVerify('RSA-SHA256');
  verifier.update(`${headerB64}.${payloadB64}`);
  verifier.end();
  const validSig = verifier.verify(certPem, Buffer.from(signatureB64, 'base64url'));
  if (!validSig) {
    throw new Error('Firebase JWT cryptographic signature verification failed.');
  }

  const payload = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8')) as {
    aud?: string;
    iss?: string;
    sub?: string;
    exp?: number;
    iat?: number;
    email?: string;
    email_verified?: boolean;
    admin?: boolean;
  };

  const projectId = typeof firebaseConfig.projectId === 'string' ? firebaseConfig.projectId : '';
  const nowSec = Math.floor(Date.now() / 1000);

  if (!projectId || payload.aud !== projectId) {
    throw new Error('Firebase JWT audience mismatch.');
  }
  if (payload.iss !== `https://securetoken.google.com/${projectId}`) {
    throw new Error('Firebase JWT issuer mismatch.');
  }
  if (!payload.sub || typeof payload.sub !== 'string') {
    throw new Error('Firebase JWT subject (uid) missing.');
  }
  if (typeof payload.exp !== 'number' || payload.exp <= nowSec) {
    throw new Error('Firebase JWT has expired.');
  }
  if (typeof payload.iat !== 'number' || payload.iat > nowSec + 300) {
    throw new Error('Firebase JWT issued-at timestamp invalid.');
  }
  if (!payload.email || payload.email_verified !== true) {
    throw new Error('Verified email address is required on Firebase token.');
  }

  return {
    uid: payload.sub,
    email: payload.email,
    emailVerified: true,
    isPlatformAdminClaim: payload.admin === true,
  };
}

function extractRequestedTenantId(req: Request): string | null {
  const headerVal = req.headers['x-tenant-id'];
  if (typeof headerVal === 'string' && headerVal.trim().length > 0) {
    return headerVal.trim();
  }
  if (typeof req.query?.tenantId === 'string' && req.query.tenantId.trim().length > 0) {
    return req.query.tenantId.trim();
  }
  return null;
}

function hasUntrustedClientRoleHeader(req: Request, serverRole: StructuralRole, isAdmin: boolean): {
  rejected: boolean;
  attemptedHeader?: string;
} {
  const clientRoleHeader = String(req.headers['x-bunyan-structural-role'] || '').trim();
  const clientOrgHeader = String(req.headers['x-bunyan-role'] || '').trim();
  if (clientOrgHeader) {
    return { rejected: true, attemptedHeader: clientOrgHeader };
  }
  if (!clientRoleHeader) {
    return { rejected: false };
  }
  // Client headers must NEVER grant or escalate privileges beyond server-resolved role
  if (clientRoleHeader === 'administrator' && !isAdmin) {
    return { rejected: true, attemptedHeader: clientRoleHeader };
  }
  if (clientRoleHeader !== serverRole) {
    return { rejected: true, attemptedHeader: clientRoleHeader };
  }
  return { rejected: false };
}

export function createAuthenticateMiddleware(options?: AuthMiddlewareOptions) {
  const verifyToken = options?.verifyToken || verifyFirebaseIdTokenCrypto;
  const enforceAppRole = options?.enforceAppRole ?? false;

  return async (req: RequestWithAuth, res: Response, next: NextFunction): Promise<void> => {
    const authHeader = req.headers.authorization || '';
    if (!authHeader.startsWith('Bearer ')) {
      res.status(401).json({
        ok: false,
        error: {
          code: 'AUTH_REQUIRED',
          message: 'Bearer Firebase ID token required.',
        },
      });
      return;
    }

    const token = authHeader.slice('Bearer '.length).trim();
    if (!token) {
      res.status(401).json({
        ok: false,
        error: { code: 'EMPTY_TOKEN', message: 'Authorization token is empty.' },
      });
      return;
    }

    let verified: VerifiedFirebaseIdentity;
    try {
      verified = await verifyToken(token);
    } catch (err) {
      res.status(401).json({
        ok: false,
        error: {
          code: 'INVALID_FIREBASE_TOKEN',
          message: err instanceof Error ? err.message : 'Token verification failed.',
        },
      });
      return;
    }

    if (!verified.emailVerified) {
      res.status(403).json({
        ok: false,
        error: { code: 'EMAIL_NOT_VERIFIED', message: 'Verified email required.' },
      });
      return;
    }

    const requestedTenantId = extractRequestedTenantId(req);
    const dbExecutor =
      options?.dbExecutor !== undefined ? options.dbExecutor : getConfiguredDbPoolOrNull();

    // Path A: Custom server-side membership resolver (e.g. injected in unit/integration tests)
    if (options?.resolveMembership) {
      try {
        const resolved = await options.resolveMembership({
          identity: verified,
          requestedTenantId,
        });
        if (!resolved) {
          res.status(403).json({
            ok: false,
            error: {
              code: 'TENANT_MEMBERSHIP_REQUIRED',
              message: 'Caller does not hold an active membership in the requested tenant.',
            },
          });
          return;
        }
        const roleHeaderCheck = hasUntrustedClientRoleHeader(
          req,
          resolved.structuralRole,
          resolved.isPlatformAdmin
        );
        if (roleHeaderCheck.rejected) {
          res.status(403).json({
            ok: false,
            error: {
              code: 'ROLE_ESCALATION_DENIED',
              message: 'Client-supplied role headers are untrusted and cannot grant or alter permissions.',
            },
          });
          return;
        }
        req.caller = {
          uid: verified.uid,
          userId: resolved.userId,
          email: verified.email,
          emailVerified: true,
          isAdmin: resolved.isPlatformAdmin || resolved.orgRole === 'admin' || resolved.orgRole === 'owner',
          isPlatformAdmin: resolved.isPlatformAdmin,
          tenantId: resolved.tenantId,
          orgRole: resolved.orgRole,
          role: resolved.structuralRole,
          membershipSource: 'custom_resolver',
        };
        next();
        return;
      } catch (err) {
        res.status(500).json({
          ok: false,
          error: {
            code: 'AUTH_MEMBERSHIP_RESOLUTION_FAILED',
            message: err instanceof Error ? err.message : 'Failed to resolve tenant membership.',
          },
        });
        return;
      }
    }

    // Path B: PostgreSQL-backed membership & RLS verification
    if (dbExecutor) {
      if (!requestedTenantId) {
        res.status(400).json({
          ok: false,
          error: {
            code: 'TENANT_HEADER_REQUIRED',
            message: 'X-Tenant-Id header is required for multi-tenant PostgreSQL access.',
          },
        });
        return;
      }

      let validTenantId: string;
      try {
        validTenantId = assertValidUuid(requestedTenantId, 'X-Tenant-Id');
      } catch {
        res.status(400).json({
          ok: false,
          error: { code: 'INVALID_TENANT_ID', message: 'X-Tenant-Id must be a valid UUID.' },
        });
        return;
      }

      try {
        const dbUser = await findUserByFirebaseUid(dbExecutor, verified.uid, enforceAppRole);
        if (!dbUser || dbUser.status !== 'active') {
          res.status(403).json({
            ok: false,
            error: {
              code: 'USER_NOT_PROVISIONED',
              message: 'Authenticated user is not provisioned or active in tenant directory.',
            },
          });
          return;
        }

        const membership: DbTenantMembershipRecord | null =
          await findMembershipForTenantByFirebaseUid(dbExecutor, {
            tenantId: validTenantId,
            firebaseUid: verified.uid,
            enforceAppRole,
          });

        if (!membership) {
          res.status(403).json({
            ok: false,
            error: {
              code: 'TENANT_MEMBERSHIP_DENIED',
              message: 'Caller is not an active member of the requested tenant.',
            },
          });
          return;
        }

        const isAdmin =
          membership.isPlatformAdmin ||
          membership.orgRole === 'owner' ||
          membership.orgRole === 'admin';

        const roleHeaderCheck = hasUntrustedClientRoleHeader(
          req,
          membership.structuralRole,
          isAdmin
        );
        if (roleHeaderCheck.rejected) {
          await appendImmutableAuditLog(dbExecutor, {
            tenantId: validTenantId,
            actorUserId: dbUser.id,
            actorFirebaseUid: verified.uid,
            action: 'SECURITY_ROLE_HEADER_SPOOF_REJECTED',
            entityType: 'auth_request',
            entityId: req.path,
            payload: {
              attemptedHeader: roleHeaderCheck.attemptedHeader,
              serverStructuralRole: membership.structuralRole,
            },
            enforceAppRole,
          }).catch(() => undefined);

          res.status(403).json({
            ok: false,
            error: {
              code: 'ROLE_ESCALATION_DENIED',
              message: 'Client-supplied role headers are untrusted and cannot grant or alter permissions.',
            },
          });
          return;
        }

        req.caller = {
          uid: verified.uid,
          userId: dbUser.id,
          email: dbUser.email,
          emailVerified: true,
          isAdmin,
          isPlatformAdmin: membership.isPlatformAdmin,
          tenantId: membership.tenantId,
          orgRole: membership.orgRole,
          role: membership.structuralRole,
          membershipSource: 'postgresql',
        };
        next();
        return;
      } catch (err) {
        const statusCode =
          typeof (err as { statusCode?: number }).statusCode === 'number'
            ? (err as { statusCode: number }).statusCode
            : 503;
        res.status(statusCode).json({
          ok: false,
          error: {
            code: (err as { code?: string }).code || 'DATABASE_UNAVAILABLE',
            message: err instanceof Error ? err.message : 'Unable to verify tenant membership.',
          },
        });
        return;
      }
    }

    // Path C: Standalone verified-token fallback (only when PostgreSQL is not configured in local dev)
    // Never trusts hardcoded emails or client-supplied role headers.
    const isAdminFromClaim = verified.isPlatformAdminClaim === true;
    const serverAssignedRole: StructuralRole = isAdminFromClaim ? 'administrator' : 'structural_engineer';
    const serverAssignedOrgRole: OrgRole = isAdminFromClaim ? 'admin' : 'engineer';

    const roleHeaderCheck = hasUntrustedClientRoleHeader(req, serverAssignedRole, isAdminFromClaim);
    if (roleHeaderCheck.rejected) {
      res.status(403).json({
        ok: false,
        error: {
          code: 'ROLE_ESCALATION_DENIED',
          message: 'Client-supplied role headers are untrusted and cannot grant or alter permissions.',
        },
      });
      return;
    }

    req.caller = {
      uid: verified.uid,
      userId: null,
      email: verified.email,
      emailVerified: true,
      isAdmin: isAdminFromClaim,
      isPlatformAdmin: isAdminFromClaim,
      tenantId: requestedTenantId || verified.uid,
      orgRole: serverAssignedOrgRole,
      role: serverAssignedRole,
      membershipSource: 'standalone_verified',
    };
    next();
  };
}

export function requireOrgRoles(...allowedRoles: OrgRole[]) {
  const allowed = new Set<OrgRole>(allowedRoles);
  return (req: RequestWithAuth, res: Response, next: NextFunction): void => {
    const caller = req.caller;
    if (!caller) {
      res.status(401).json({
        ok: false,
        error: { code: 'AUTH_REQUIRED', message: 'Authentication required.' },
      });
      return;
    }
    if (!allowed.has(caller.orgRole)) {
      res.status(403).json({
        ok: false,
        error: {
          code: 'INSUFFICIENT_ORG_ROLE',
          message: `Organization role "${caller.orgRole}" is not authorized for this resource.`,
        },
      });
      return;
    }
    next();
  };
}
