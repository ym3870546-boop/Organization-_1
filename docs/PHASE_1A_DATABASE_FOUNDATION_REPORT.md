# AL BUNYAN — Phase 1A Database Foundation Report

**Phase:** 1A — Database Foundation, Multi-Tenant Security & Authentication  
**Strategy:** UAE FIRST → GLOBAL  
**Status:** Implemented & Verified Locally via In-Process PostgreSQL (`@electric-sql/pglite`); Live Cloud SQL Provisioning Deferred to Approved Deployment Phase

---

## 1. Environment & Connection Architecture

### 1.1 Credential-Free Object Method (`src/db/config.ts`, `src/db/pool.ts`)
- Database connections are configured exclusively via runtime environment variables using the `pg.Pool` **Object Method**:
  - `SQL_HOST`, `SQL_PORT` (default `5432`), `SQL_DB_NAME`, `SQL_USER`, `SQL_PASSWORD`
  - `SQL_ADMIN_USER`, `SQL_ADMIN_PASSWORD` (reserved for schema migrations)
  - `SQL_SSL_MODE` (`disable` | `require` | `verify-full`)
- Zero database credentials, passwords, or connection strings appear in source code or `.env.example` (which contains only non-secret placeholders).
- `getDbPool()` uses **lazy initialization** (no eager `pool.connect()` at module import or Express startup, and no retry loops that could block the event loop).
- `isDatabaseConfigured()` returns `false` cleanly when `SQL_*` environment variables are unset or placeholders, allowing standalone local development workflows to operate without crashing.
- **Two-Layer Error Sanitization (`sanitizeDatabaseError`):** Raw PostgreSQL socket, authentication (`28P01`), RLS (`42501`), unique (`23505`), foreign key (`23503`), and check constraint (`23514`) errors are translated into `DatabaseUnavailableError` (`503`) or `DatabaseQueryError` (`400`/`403`/`409`/`500`) without exposing passwords, hosts, or internal stack traces.

---

## 2. Schema Inventory & Monetary Precision (`src/db/migrations/0001_phase1a_foundation.sql`)

| Table | Purpose | Primary Key | Key Constraints & UAE Defaults |
| :--- | :--- | :--- | :--- |
| `schema_migrations` | Versioned SQL migration registry | `version TEXT` | Tracks `name`, `checksum_sha256`, `applied_at` |
| `tenants` | Organization / construction company root | `id UUID` | `slug` regex, `country_code CHAR(2) DEFAULT 'AE'`, `currency_code CHAR(3) DEFAULT 'AED'`, 15-digit UAE `trn_number` regex check, `baseline_reserve_aed NUMERIC(18,4) NOT NULL DEFAULT 0.0000` |
| `users` | Verified human identities linked to Firebase Auth | `id UUID` | `firebase_uid TEXT UNIQUE`, `email TEXT UNIQUE`, `email_verified BOOLEAN`, `is_platform_admin BOOLEAN DEFAULT FALSE`, `status` enum check |
| `tenant_memberships` | Server-authoritative tenant role binding | `id UUID` | `UNIQUE (tenant_id, user_id)`, FKs with `ON DELETE RESTRICT`, `org_role` (`owner`, `admin`, `project_manager`, `engineer`, `accountant`, `viewer`), `structural_role`, `approval_limit_aed NUMERIC(18,4)` |
| `immutable_audit_logs` | Append-only security & compliance audit trail | `id UUID` | `tenant_id` FK `ON DELETE RESTRICT`, `payload JSONB`, `payload_sha256` 64-hex check, `BEFORE UPDATE OR DELETE` trigger blocking mutation (`SQLSTATE 42501`) |

### Monetary Precision Standard
All monetary columns (`tenants.baseline_reserve_aed`, `tenant_memberships.approval_limit_aed`) use `NUMERIC(18,4)` (`precision = 18`, `scale = 4`) with `CHECK (>= 0)` constraints. Floating-point types (`FLOAT`, `REAL`, `DOUBLE PRECISION`) are prohibited.

---

## 3. Row-Level Security (RLS) & Transaction-Safe Tenant Context

### 3.1 PostgreSQL Session Context Helpers (`src/db/tenantContext.ts`)
- `withTenantContext(executor, { tenantId, userId, isPlatformAdmin, enforceAppRole }, fn)` validates UUID inputs with `assertValidUuid` before opening a database transaction (`BEGIN`).
- Sets transaction-local PostgreSQL configuration parameters using `SELECT set_config(..., true)`:
  - `app.current_tenant_id`
  - `app.current_user_id`
  - `app.is_platform_admin`
- Optionally switches to the least-privilege non-superuser `bunyan_app` role (`SET LOCAL ROLE bunyan_app`) inside the transaction.
- `COMMIT`s on completion or `ROLLBACK`s on any error so tenant context can never bleed across pooled connections.

### 3.2 Enforced RLS Policies (`0001_phase1a_foundation.sql`)
All four core tables have both `ENABLE ROW LEVEL SECURITY` and `FORCE ROW LEVEL SECURITY` enabled:
- **`tenants`:** `USING (app_is_platform_admin() OR id = app_current_tenant_id())`
- **`users`:** `USING (app_is_platform_admin() OR id = app_current_user_id() OR firebase_uid = NULLIF(current_setting('app.current_firebase_uid', true), '') OR EXISTS (SELECT 1 FROM tenant_memberships tm WHERE tm.user_id = users.id AND tm.tenant_id = app_current_tenant_id()))`
- **`tenant_memberships`:** `USING (app_is_platform_admin() OR tenant_id = app_current_tenant_id())`
- **`immutable_audit_logs`:** `SELECT` and `INSERT` policies bound to `app_is_platform_admin() OR tenant_id = app_current_tenant_id()`, paired with `REVOKE`/omitted `UPDATE`/`DELETE` privileges for `bunyan_app` and `trg_immutable_audit_no_mutate`.

### 3.3 Platform Admin vs. Tenant Admin Separation
Tenant-level `org_role` values `'owner'` and `'admin'` **never** set `app.is_platform_admin = 'true'`. Only `users.is_platform_admin = true` (explicit platform operator privilege) sets `app.is_platform_admin`, ensuring tenant administrators remain strictly confined to their own `tenant_id` inside PostgreSQL RLS.

---

## 4. Verification Status & Honest Environment Disclosure
- **Verified Execution:** Migration up (`0001`), schema/column precision checks (`NUMERIC(18,4)`), UAE TRN check constraint, `FORCE ROW LEVEL SECURITY`, non-superuser `bunyan_app` cross-tenant read/insert blocking, audit immutability triggers, migration rollback (`0001.down.sql`), idempotent re-application, and unreachable pool error sanitization all passed against real compiled PostgreSQL (`@electric-sql/pglite` v0.6.1) in `tests/phase1a/database-rls-and-migration.test.ts` (5/5 tests passed).
- **Deferred Infrastructure:** In accordance with Phase 1A constraints ("Do NOT deploy or modify production infrastructure"), no live Cloud SQL instance was provisioned during Phase 1A.
