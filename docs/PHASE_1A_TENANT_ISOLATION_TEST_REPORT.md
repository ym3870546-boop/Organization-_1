# AL BUNYAN — Phase 1A Tenant Isolation & Verification Test Report

**Phase:** 1A — Database Foundation, Multi-Tenant Security & Authentication  
**Execution Date:** 2026-11-27  
**PostgreSQL Verification Engine:** Real in-process PostgreSQL (`@electric-sql/pglite` v0.6.1) with non-superuser `bunyan_app` role and `FORCE ROW LEVEL SECURITY`

---

## 1. Automated Test Execution Summary

| Command | Scope | Total | Passed | Failed | Skipped | Status |
| :--- | :--- | :---: | :---: | :---: | :---: | :--- |
| `npm run test:phase1a` | Phase 1A PostgreSQL RLS, Migrations, Auth & Tenant Isolation (`tests/phase1a/*.test.ts`) | 9 | 9 | 0 | 0 | **PASS** |
| `npm test` | Existing Structural & Windows Agent Verification (`tests/structural/*.test.ts`) | 18 | 17 | 0 | 1 (`Test Q`) | **PASS** |
| `./node_modules/.bin/eslint firestore.rules` | Firestore Security Rules Static Security Linter | — | — | 0 | — | **PASS** |
| `npx tsc --noEmit` | Full TypeScript Type-Checking | — | — | 0 | — | **PASS** |
| `npm run build` | Production Vite Client Bundle Build | — | — | 0 | — | (Verified separately in final gate) |

*Note on `Test Q`: Skipped on Linux container because live Windows CSI ETABS v20 COM OAPI execution requires Windows x64 + `ETABSv1.dll`.*

---

## 2. Phase 1A Test Cases & Observed Outcomes

### Suite 1: `tests/phase1a/database-rls-and-migration.test.ts` (5/5 Passed)
1. **Schema, `NUMERIC(18,4)`, UAE TRN Check & Forced RLS:** Verified `tenants`, `users`, `tenant_memberships`, `immutable_audit_logs`, and `schema_migrations` exist with `relrowsecurity = true`, `NUMERIC(18,4)` monetary columns (`baseline_reserve_aed`, `approval_limit_aed`), and rejection of invalid UAE 15-digit `trn_number`.
2. **Fail-Closed Cross-Tenant RLS (`bunyan_app` Role):**
   - Empty `app.current_tenant_id` returned **0 rows** on `tenants`, `tenant_memberships`, and `immutable_audit_logs`.
   - Tenant A context (`withTenantContext`) returned **only Tenant A** rows and **0 rows** when querying Tenant B's `tenant_id`.
   - Tenant A attempting `INSERT` with Tenant B's `tenant_id` into `immutable_audit_logs` failed with PostgreSQL RLS error (`42501` → `RLS_OR_PERMISSION_DENIED`).
   - Invalid UUID in `withTenantContext` rejected before executing SQL (`InvalidTenantContextError`).
3. **Audit Log Immutability:** `UPDATE` and `DELETE` on `immutable_audit_logs` under `bunyan_app` rejected with `RLS_OR_PERMISSION_DENIED` (`42501`).
4. **Migration Rollback & Idempotency:** Verified `runMigrationsUp` skips already-applied `0001`, `rollbackMigration('0001')` tears down all 4 foundation tables cleanly, and re-applying `runMigrationsUp` restores schema and RLS cleanly.
5. **Configuration & Connection Failure Handling:** Verified missing `SQL_*` vars throw `DatabaseConfigurationError` and unreachable PostgreSQL ports return sanitized `DatabaseUnavailableError` (`503`) without leaking test credentials (`SuperSecretTestPass123!`).

### Suite 2: `tests/phase1a/security-auth-and-isolation.test.ts` (4/4 Passed)
1. **Authentication Rejection:** Missing Bearer token → `401`, invalid token → `401`, unverified email → `403`.
2. **Tenant Membership Enforcement:** Missing `X-Tenant-Id` → `400`, unprovisioned user → `403`, Tenant A admin accessing Tenant B `/api/v1/auth/me`, `/api/v1/tenants/current/members`, and `/api/structural/agent/status` → `403`.
3. **Server-Side Role Resolution & Spoofing Block (`SEC-01`):**
   - Tenant A `viewer` (`readonly_reviewer`) rejected `403 INSUFFICIENT_ORG_ROLE` on `/api/v1/tenants/current/members`.
   - Tenant A `viewer` sending `x-bunyan-structural-role: structural_engineer` rejected `403 ROLE_ESCALATION_DENIED` and recorded `SECURITY_ROLE_HEADER_SPOOF_REJECTED` in `immutable_audit_logs`.
   - Tenant A `admin` (not a platform admin) calling `/api/v1/tenants/current/members` received `200` with **only Tenant A's 2 members** (never Tenant B's member), confirming tenant admin RLS confinement.
4. **HTTP Hardening, Backup Validation & Zero Hardcoded Email (`SEC-03..SEC-05`):**
   - Disallowed CORS origin rejected `403`; allowed origin returned `Access-Control-Allow-Origin`, `X-Content-Type-Options: nosniff`, and `Content-Security-Policy`.
   - `validateBackupJsonString` rejected negative budgets and `__proto__` prototype pollution keys.
   - Verified `ym3870546@gmail.com` is absent from `structural.routes.ts`, `auth.middleware.ts`, and `firestore.rules`.

---

## 3. Known Limitations & Remaining Acceptance Gaps
- **Live Cloud SQL Instance:** Database SQL & RLS verification ran against real PostgreSQL (`@electric-sql/pglite`) inside Node test execution because Phase 1A prohibits provisioning or modifying production infrastructure. Re-running `runMigrationsUp` and `test:phase1a` against the provisioned Cloud SQL PostgreSQL instance remains a Phase 1B pre-cutover gate.
- **Standalone Dev Fallback:** When `SQL_*` environment variables are unset (local Vite preview without PostgreSQL), `auth.middleware.ts` falls back to verified-token identity (`standalone_verified`) so existing single-developer UI workflows do not break; PostgreSQL tenant enforcement activates automatically once `SQL_*` is configured.
