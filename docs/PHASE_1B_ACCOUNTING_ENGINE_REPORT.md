# AL BUNYAN — Phase 1B Accounting Engine Report

**Phase:** 1B — Financial Core: Accounting Engine  
**Strategy:** UAE FIRST → GLOBAL  
**System of Record:** PostgreSQL (`NUMERIC(18,4)` + Row-Level Security)  
**Pre-Implementation Backup:** `.backups/phase1b-pre-impl-20261127.tar.gz`  
**Backup SHA-256:** `bc55a5a1e00a4943d5b2933ebad297bd6938a96daeaaeabad3d50f283d18ac48`

---

## 1. Architecture & System of Record Scope

Phase 1B establishes the foundational double-entry accounting engine inside AL BUNYAN's modular monolith (`src/modules/accounting/` + `src/db/migrations/0002_phase1b_accounting_core.sql`), strictly preserving all Phase 1A multi-tenant RLS, authentication, authorization, security headers, structural endpoints, and Windows ETABS integration.

### Preserved Phase 1A Guarantees
- Verified server-side identity (`createAuthenticateMiddleware`) + server-side membership (`org_role`).
- Mutating endpoints restricted via `requireOrgRoles('owner', 'admin', 'accountant')`.
- Read endpoints scoped strictly via `withTenantContext(db, { tenantId, userId, enforceAppRole: true })`.
- Every accounting table uses `ENABLE` and `FORCE ROW LEVEL SECURITY` bound to `app.current_tenant_id`.

### Scope Boundaries Respected
- No production deployment or live Cloud SQL provisioning was performed.
- No live financial data was migrated, and zero fabricated opening balances or historical transactions were inserted.
- Profit Guard, 13-week cash flow forecasting, VAT return filing, Corporate Tax calculation, and AI Advisor remain deferred to their designated later phases.

---

## 2. Database Schema & Precision (`0002_phase1b_accounting_core.sql`)

| Table | Purpose | Primary Key | Key Integrity Controls |
| :--- | :--- | :--- | :--- |
| `chart_of_accounts` | Tenant-isolated bilingual COA | `id UUID` | Composite FK `(parent_account_id, tenant_id)`, unique `(tenant_id, account_code)`, `account_type`, `normal_balance`, `is_control` |
| `fiscal_periods` | Monthly/annual accounting periods | `id UUID` | Status lifecycle `OPEN` → `SOFT_CLOSED` → `LOCKED`, `trg_fp_no_overlap` blocking overlapping tenant periods |
| `journal_sequences` | Concurrency-safe tenant numbering | `tenant_id UUID` | Atomic row-level `INSERT ... ON CONFLICT DO UPDATE` per tenant |
| `journal_entries` | Journal headers with attribution & idempotency | `id UUID` | Unique `(tenant_id, source_type, source_id)`, partial unique `(tenant_id, idempotency_key)`, `chk_je_posted_attribution`, `trg_je_integrity` |
| `journal_lines` | Individual debit/credit postings | `id UUID` | `NUMERIC(18,4)`, `chk_jl_single_side_positive`, `trg_jl_immutability`, deferred `trg_jl_balanced_at_commit` |
| `general_ledger_postings` | Immutable posted sub-ledger & GL read projection | `id UUID` | `NUMERIC(18,4)`, unique `journal_line_id`, `trg_gl_immutable` (`UPDATE`/`DELETE` blocked with SQLSTATE `42501`) |

### Monetary Precision Rule
- All monetary columns (`debit_aed`, `credit_aed`) use PostgreSQL `NUMERIC(18,4)`.
- All application arithmetic uses `BigInt` scaled 4-decimal fixed-point math (`src/modules/accounting/utils/money.ts`, `SCALE = 10_000n`).
- JavaScript floating-point arithmetic is never used for authoritative financial totals, balance validation, GL running balances, or Trial Balance aggregation.

---

## 3. REST API Surface (`/api/v1/accounting`)

Mounted in `server.ts` under `/api` Helmet, explicit CORS, and standard API rate limiting (`180 req / 15m`), with `createAuthenticateMiddleware()` on every route:

| Method & Path | Minimum `org_role` | Behavior |
| :--- | :--- | :--- |
| `GET /api/v1/accounting/coa` | Any active tenant member | Lists tenant Chart of Accounts (optional `accountType`, `activeOnly` filters) |
| `POST /api/v1/accounting/coa/initialize-uae` | `owner`, `admin`, `accountant` | Idempotently seeds 43 standard UAE IFRS construction accounts with zero balances |
| `POST /api/v1/accounting/coa` | `owner`, `admin`, `accountant` | Adds a custom tenant account with bilingual Arabic/English names |
| `PATCH /api/v1/accounting/coa/:accountId` | `owner`, `admin`, `accountant` | Updates names or active state (`is_control` accounts cannot be deactivated) |
| `GET /api/v1/accounting/periods` | Any active tenant member | Lists tenant fiscal periods ordered chronologically |
| `POST /api/v1/accounting/periods` | `owner`, `admin`, `accountant` | Opens a non-overlapping fiscal period (`OPEN`) |
| `POST /api/v1/accounting/periods/:periodId/close` | `owner`, `admin`, `accountant` | Transitions period `OPEN` → `SOFT_CLOSED` or `LOCKED` (rejects `LOCKED` if drafts exist) |
| `GET /api/v1/accounting/journals` | Any active tenant member | Lists journal headers & lines (filterable by `status`, `periodId`) |
| `GET /api/v1/accounting/journals/:journalId` | Any active tenant member | Fetches a single tenant journal entry & lines (`404` across tenants) |
| `POST /api/v1/accounting/journals` | `owner`, `admin`, `accountant` | Creates a `DRAFT` journal (`DRF-YYYY-NNNNNN`) in an `OPEN` period |
| `PUT /api/v1/accounting/journals/:journalId` | `owner`, `admin`, `accountant` | Edits a `DRAFT` journal; rejects `POSTED`/`REVERSED` (`409 POSTED_JOURNAL_IMMUTABLE`) |
| `POST /api/v1/accounting/journals/:journalId/post` | `owner`, `admin`, `accountant` | Atomically verifies balance, assigns `JE-YYYY-NNNNNN`, writes `general_ledger_postings`, and audits |
| `POST /api/v1/accounting/journals/:journalId/reverse` | `owner`, `admin`, `accountant` | Atomically generates & posts contra `REV-YYYY-NNNNNN` entry and marks original `REVERSED` |
| `GET /api/v1/accounting/ledger` | Any active tenant member | General Ledger chronological postings with `BigInt`-exact `runningBalanceAed` |
| `GET /api/v1/accounting/trial-balance` | Any active tenant member | Trial Balance per account (`totalDebitAed`, `totalCreditAed`, `netDebitAed`, `netCreditAed`, `isBalanced`) |
| `GET /api/v1/accounting/audit-trail` | `owner`, `admin`, `accountant`, `project_manager` | Lists SHA-256 hashed accounting audit records from `immutable_audit_logs` |

---

## 4. Changed & Created Files

### Created
- `src/db/migrations/0002_phase1b_accounting_core.sql`
- `src/db/migrations/0002_phase1b_accounting_core.down.sql`
- `src/modules/accounting/utils/money.ts`
- `src/modules/accounting/types/accounting.types.ts`
- `src/modules/accounting/constants/uaeStandardCoa.ts`
- `src/modules/accounting/validators/accounting.validators.ts`
- `src/modules/accounting/repositories/accounting.repository.ts`
- `src/modules/accounting/routes/accounting.routes.ts`
- `tests/phase1b/accounting-engine.test.ts`
- `docs/PHASE_1B_ACCOUNTING_ENGINE_REPORT.md`
- `docs/PHASE_1B_CHART_OF_ACCOUNTS.md`
- `docs/PHASE_1B_JOURNAL_INTEGRITY_REPORT.md`
- `docs/PHASE_1B_FINANCIAL_TEST_REPORT.md`

### Updated
- `src/db/pool.ts` — preserve typed domain errors (`AccountingDomainError`) through `sanitizeDatabaseError` without exposing raw driver internals.
- `src/db/migrator.ts` — added `verifyAccountingSchema` verification helper.
- `server.ts` — mounted `/api/v1/accounting` router before `/api/v1` auth-probe limiter.
- `package.json` — added `"test:phase1b"` script (`node --test tests/phase1b/*.test.ts`).
- `tests/phase1a/database-rls-and-migration.test.ts` — updated migration version assertions to expect `['0001', '0002']` and ordered rollback `'0002'` → `'0001'`.

---

## 5. Rollback & Recovery Instructions

1. **Application Code Rollback:** Restore the pre-Phase 1B verified archive:
   ```bash
   sha256sum -c .backups/phase1b-pre-impl-20261127.tar.gz.sha256
   tar -xzf .backups/phase1b-pre-impl-20261127.tar.gz
   ```
2. **Database Schema Rollback (Non-Destructive when 0002 Down-Migration Applies):**
   Execute `rollbackMigration(db, '0002')` or run `src/db/migrations/0002_phase1b_accounting_core.down.sql` and delete version `'0002'` from `schema_migrations`. Phase 1A (`0001`) tables (`tenants`, `users`, `tenant_memberships`, `immutable_audit_logs`) remain completely intact.
