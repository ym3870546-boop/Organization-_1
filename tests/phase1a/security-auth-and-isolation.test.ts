import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { after, before, describe, it } from 'node:test';
import { PGlite } from '@electric-sql/pglite';
import express from 'express';
import { runMigrationsUp } from '../../src/db/migrator.ts';
import type { DbExecutor } from '../../src/db/pool.ts';
import {
  createCorsMiddleware,
  createSecurityHeadersMiddleware,
} from '../../src/middleware/security.middleware.ts';
import { createTenantSecurityRouter } from '../../src/modules/tenants/tenants.routes.ts';
import { validateBackupJsonString } from '../../src/utils/backupValidator.ts';
import { createPgLiteExecutor } from './pglite-helper.ts';

describe('Phase 1A Server-Side Auth, Tenant Isolation, Header Spoofing & SEC-01..SEC-05 Verification', () => {
  let pglite: PGlite;
  let db: DbExecutor;
  let server: http.Server;
  let baseUrl = '';

  const tenantAId = '11111111-1111-4111-8111-111111111111';
  const tenantBId = '22222222-2222-4222-8222-222222222222';
  const userAAdminId = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1';
  const userAViewerId = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa2';
  const userBAdminId = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb1';

  before(async () => {
    pglite = new PGlite();
    db = createPgLiteExecutor(pglite);
    await runMigrationsUp(db);

    await db.query(
      `INSERT INTO tenants (id, slug, name, country_code, currency_code)
       VALUES
         ($1, 'tenant-a', 'Tenant A Construction', 'AE', 'AED'),
         ($2, 'tenant-b', 'Tenant B Contracting', 'AE', 'AED')`,
      [tenantAId, tenantBId]
    );

    await db.query(
      `INSERT INTO users (id, firebase_uid, email, display_name, email_verified, is_platform_admin)
       VALUES
         ($1, 'uid-a-admin', 'admin@tenanta.ae', 'Admin A', true, false),
         ($2, 'uid-a-viewer', 'viewer@tenanta.ae', 'Viewer A', true, false),
         ($3, 'uid-b-admin', 'admin@tenantb.ae', 'Admin B', true, false)`,
      [userAAdminId, userAViewerId, userBAdminId]
    );

    await db.query(
      `INSERT INTO tenant_memberships (tenant_id, user_id, org_role, structural_role, approval_limit_aed, status)
       VALUES
         ($1, $3, 'admin', 'administrator', 1000000.0000, 'active'),
         ($1, $4, 'viewer', 'readonly_reviewer', 0.0000, 'active'),
         ($2, $5, 'admin', 'administrator', 1000000.0000, 'active')`,
      [tenantAId, tenantBId, userAAdminId, userAViewerId, userBAdminId]
    );

    const verifyToken = async (token: string) => {
      if (token === 'token-a-admin') {
        return { uid: 'uid-a-admin', email: 'admin@tenanta.ae', emailVerified: true };
      }
      if (token === 'token-a-viewer') {
        return { uid: 'uid-a-viewer', email: 'viewer@tenanta.ae', emailVerified: true };
      }
      if (token === 'token-b-admin') {
        return { uid: 'uid-b-admin', email: 'admin@tenantb.ae', emailVerified: true };
      }
      if (token === 'token-unverified') {
        return { uid: 'uid-unver', email: 'unverified@tenanta.ae', emailVerified: false };
      }
      if (token === 'token-unprovisioned') {
        return { uid: 'uid-stranger', email: 'stranger@unknown.ae', emailVerified: true };
      }
      throw new Error('Invalid Firebase token');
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
    app.use(express.json({ limit: '5mb' }));

    app.get('/api/health', (_req, res) => {
      res.json({ ok: true });
    });

    app.use(
      '/api/v1',
      createTenantSecurityRouter({
        verifyToken,
        dbExecutor: db,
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
    await new Promise<void>((resolve, reject) => {
      server.close((err) => (err ? reject(err) : resolve()));
    });
    await pglite.close();
  });

  it('Rejects missing authentication, invalid tokens, and unverified emails', async () => {
    const missing = await fetch(`${baseUrl}/api/v1/auth/me`);
    assert.equal(missing.status, 401);

    const invalid = await fetch(`${baseUrl}/api/v1/auth/me`, {
      headers: { Authorization: 'Bearer forged-jwt', 'X-Tenant-Id': tenantAId },
    });
    assert.equal(invalid.status, 401);

    const unverified = await fetch(`${baseUrl}/api/v1/auth/me`, {
      headers: { Authorization: 'Bearer token-unverified', 'X-Tenant-Id': tenantAId },
    });
    assert.equal(unverified.status, 403);
  });

  it('Rejects missing tenant header, unprovisioned users, and cross-tenant membership access', async () => {
    const missingTenant = await fetch(`${baseUrl}/api/v1/auth/me`, {
      headers: { Authorization: 'Bearer token-a-admin' },
    });
    assert.equal(missingTenant.status, 400);

    const stranger = await fetch(`${baseUrl}/api/v1/auth/me`, {
      headers: { Authorization: 'Bearer token-unprovisioned', 'X-Tenant-Id': tenantAId },
    });
    assert.equal(stranger.status, 403);

    // Tenant A admin attempting to access Tenant B tenant endpoint
    const crossTenantMe = await fetch(`${baseUrl}/api/v1/auth/me`, {
      headers: { Authorization: 'Bearer token-a-admin', 'X-Tenant-Id': tenantBId },
    });
    assert.equal(crossTenantMe.status, 403);

    const crossTenantMembers = await fetch(`${baseUrl}/api/v1/tenants/current/members`, {
      headers: { Authorization: 'Bearer token-a-admin', 'X-Tenant-Id': tenantBId },
    });
    assert.equal(crossTenantMembers.status, 403);
  });

  it('Enforces server-resolved org & structural roles and rejects client-supplied role header spoofing (SEC-01)', async () => {
    // Viewer in Tenant A cannot read privileged member directory
    const viewerMembers = await fetch(`${baseUrl}/api/v1/tenants/current/members`, {
      headers: { Authorization: 'Bearer token-a-viewer', 'X-Tenant-Id': tenantAId },
    });
    assert.equal(viewerMembers.status, 403);

    // Viewer attempting to self-elevate via x-bunyan-structural-role header is rejected 403 & audited
    const spoofRoleRes = await fetch(`${baseUrl}/api/v1/auth/me`, {
      headers: {
        Authorization: 'Bearer token-a-viewer',
        'X-Tenant-Id': tenantAId,
        'x-bunyan-structural-role': 'structural_engineer',
      },
    });
    assert.equal(spoofRoleRes.status, 403);
    const spoofJson = (await spoofRoleRes.json()) as { error?: { code?: string } };
    assert.equal(spoofJson.error?.code, 'ROLE_ESCALATION_DENIED');

    // Verify audit log recorded the spoof attempt for Tenant A
    const auditRows = await db.query<{ action: string; tenant_id: string }>(
      `SELECT action, tenant_id FROM immutable_audit_logs WHERE action = 'SECURITY_ROLE_HEADER_SPOOF_REJECTED'`
    );
    assert.equal(auditRows.rows.length, 1);
    assert.equal(auditRows.rows[0].tenant_id, tenantAId);

    // Legitimate Tenant A admin reads Tenant A members only
    const adminMembers = await fetch(`${baseUrl}/api/v1/tenants/current/members`, {
      headers: { Authorization: 'Bearer token-a-admin', 'X-Tenant-Id': tenantAId },
    });
    assert.equal(adminMembers.status, 200);
    const body = (await adminMembers.json()) as { ok: boolean; data: Array<{ tenantId: string; email: string }> };
    assert.equal(body.ok, true);
    assert.equal(body.data.length, 2);
    assert.ok(body.data.every((m) => m.tenantId === tenantAId));
  });

  it('Enforces Helmet security headers, explicit CORS allowlist, Zod backup validation, and zero hardcoded admin email (SEC-03..SEC-05)', async () => {
    // Disallowed CORS origin rejected
    const evilOriginRes = await fetch(`${baseUrl}/api/health`, {
      headers: { Origin: 'https://evil.attacker.example' },
    });
    assert.equal(evilOriginRes.status, 403);

    // Allowed CORS origin + Helmet security headers present
    const goodOriginRes = await fetch(`${baseUrl}/api/health`, {
      headers: { Origin: 'https://app.bunyan.ae' },
    });
    assert.equal(goodOriginRes.status, 200);
    assert.equal(goodOriginRes.headers.get('access-control-allow-origin'), 'https://app.bunyan.ae');
    assert.equal(goodOriginRes.headers.get('x-content-type-options'), 'nosniff');
    assert.ok(goodOriginRes.headers.get('content-security-policy'));

    // Backup validator rejects negative monetary values and prototype pollution keys
    const negBudget = validateBackupJsonString(
      JSON.stringify({
        version: '2.0.0',
        exportedAt: '2026-11-27T00:00:00Z',
        projects: [
          {
            id: 'p1',
            code: 'SHJ-1',
            name: 'Test',
            nameEn: 'Test',
            category: 'Villa',
            projectType: 'villa',
            status: 'under_construction',
            approvedBudget: -500,
            invoicedAmount: 0,
            paidAmount: 0,
            retentionPercentage: 10,
            actualProgress: 10,
            plannedProgress: 10,
          },
        ],
        transactions: [],
      })
    );
    assert.equal(negBudget.ok, false);

    const protoPollution = validateBackupJsonString('{"__proto__":{"polluted":true},"version":"2.0.0","exportedAt":"2026","projects":[],"transactions":[]}');
    assert.equal(protoPollution.ok, false);

    // Zero hardcoded admin email remains in runtime code or Firestore rules
    const filesToCheck = [
      'src/middleware/auth.middleware.ts',
      'firestore.rules',
    ];
    for (const relPath of filesToCheck) {
      const content = fs.readFileSync(path.resolve(process.cwd(), relPath), 'utf8');
      assert.equal(content.includes('ym3870546@gmail.com'), false, `Hardcoded admin email found in ${relPath}`);
    }
  });
});
