# AL BUNYAN — Phase 1B Final Acceptance Audit

**Audit Date:** 2026-11-27  
**Audit Type:** Read-Only Technical, Accounting, Database, Security & UAE Contracting Acceptance Review  
**Scope Inspected:** Phase 1A (`0001_phase1a_foundation.sql`, auth/tenant security) + Phase 1B (`0002_phase1b_accounting_core.sql`, `src/modules/accounting/`, `server.ts`, `tests/phase1b/`)  
**Overall Acceptance Verdict:** **CONDITIONALLY ACCEPTED**

> **Verdict Rationale:** Every core Phase 1B accounting invariant, double-entry trigger, immutability rule, fiscal period lock, `NUMERIC(18,4)` schema boundary, and forced PostgreSQL Row-Level Security policy passed execution against compiled PostgreSQL (`@electric-sql/pglite` v0.6.1) with zero test failures. Acceptance is **conditional** (rather than unconditionally certified for live commercial launch) because:
> 1. All PostgreSQL tests ran in-process on single-session WASM `@electric-sql/pglite` via an async mutex adapter (`createPgLitePoolAdapter`) rather than multi-connection Cloud SQL PostgreSQL 16.
> 2. Minor precision/validation and COA classification improvements (`number` input float coercion in `parseDecimal4`, missing Accumulated Depreciation contra-asset account in the 43-account template, and negative/rounding unit test gaps) should be resolved before Phase 2 / VAT & Corporate Tax go-live, alongside external UAE accountant sign-off.

---

## 1. Acceptance Verification Matrix (`PASS / FAIL / NOT VERIFIED`)

### 1.1 Preservation & Scope Controls

| Requirement | Status | Evidence |
| :--- | :--- | :--- |
| Preserve Phase 1A & 1B work, existing screens, routes, exports, structural features | **PASS** | `server.ts` mounts `/api/v1/accounting` alongside untouched `/api/v1` and `/api/structural`; `npm test` (17 pass / 0 fail / 1 OS skip) & `npm run build` succeed |
| Do not modify Windows ETABS integration | **PASS** | `windows-agent/Bunyan.EtabsAgent/` untouched; Test R passed in `npm test` |
| Do not deploy or modify production infrastructure | **PASS** | No Cloud SQL provisioning or Firebase production deployment performed |
| No destructive live migrations | **PASS** | `0002_phase1b_accounting_core.sql` only adds new Phase 1B tables; `0001` untouched |
| Pre-Phase-1B backup intact | **PASS** | `sha256sum -c .backups/phase1b-pre-impl-20261127.tar.gz.sha256` returned `OK` (`bc55a5a1...`) |

### 1.2 Accounting Integrity Criteria

| Criterion | Status | Exact Evidence / Code & Test Citations |
| :--- | :--- | :--- |
| Every posted journal has equal total debits and credits | **PASS** | Enforced at 3 layers: Zod single-side positive line rule (`accounting.validators.ts:73–90`), `AccountingRepository.postJournal` `BigInt` check (`sumDebit !== sumCredit` → `400 UNBALANCED_JOURNAL`), and PG deferred constraint triggers `trg_je_balanced_at_commit` & `trg_jl_balanced_at_commit` (`0002_phase1b_accounting_core.sql:361–371`). Verified by `"Enforces balanced SUM(debit) = SUM(credit), controlled draft editing, and posted immutability"` (`tests/phase1b/accounting-engine.test.ts:435`). |
| Journal posting & `general_ledger_postings` are atomic | **PASS** | `postJournal` & `reverseJournal` execute inside `withTenantContext` (`BEGIN` ... `COMMIT` / automatic `ROLLBACK` on throw). `loadJournalWithLinesInTx` runs in the same transaction before commit. |
| Duplicate posting is impossible | **PASS** | DB unique constraints `uq_je_tenant_source (tenant_id, source_type, source_id)`, `uq_je_tenant_idempotency (tenant_id, idempotency_key)`, `uq_gl_journal_line (journal_line_id)`, `uq_je_tenant_reverses_entry`, plus row lock `SELECT ... FOR UPDATE` rejecting non-`DRAFT` (`409 DUPLICATE_POSTING`). Verified in `"Enforces balanced SUM(debit) = SUM(credit)..."` (`:435`) and `"Handles concurrent posting safely..."` (`:826`). *(See Finding A-1 for minor `idempotencyKey` overwrite nuance.)* |
| Posted journals cannot be edited or deleted | **PASS** | `updateDraftJournal` rejects `status !== 'DRAFT'` (`409 POSTED_JOURNAL_IMMUTABLE`). SQL triggers `trg_je_integrity`, `trg_jl_immutability`, and `trg_gl_immutable` raise `SQLSTATE 42501` (`RLS_OR_PERMISSION_DENIED`) on SQL `UPDATE`/`DELETE` attempts. Verified in `"Enforces balanced SUM(debit) = SUM(credit), controlled draft editing, and posted immutability"` (`:435`). |
| Reversal entries preserve original accounting history | **PASS** | `reverseJournal` inserts a separate `REVERSAL` (`REV-YYYY-NNNNNN`) entry with contra-swapped lines, posts to GL, transitions original `POSTED` → `REVERSED` (`reversed_by_entry_id`) leaving original lines/GL rows untouched, and blocks double-reversal (`409 JOURNAL_ALREADY_REVERSED`). Verified in `"Creates contra reversal entries, prevents double-reversal, and zeroes out net ledger effect"` (`:683`). |
| Closed fiscal periods reject posting | **PASS** | `createDraftJournal`, `updateDraftJournal`, `postJournal`, and `reverseJournal` reject non-`OPEN` periods (`409 PERIOD_CLOSED`); `trg_je_integrity` blocks SQL `POSTED` transitions into `SOFT_CLOSED`/`LOCKED` periods (`SQLSTATE 23514`). Verified in `"Rejects posting or reversing into SOFT_CLOSED and LOCKED fiscal periods"` (`:936`). |
| Concurrent journal posting cannot corrupt balances or sequences | **PASS (In-Process)** / **NOT VERIFIED (Multi-Socket Cloud SQL)** | `SELECT ... FOR UPDATE` + atomic `journal_sequences` upsert (`INSERT ... ON CONFLICT DO UPDATE`). Verified via `Promise.all` race tests in `"Handles concurrent posting safely (duplicate rejection on same draft & unique sequence on distinct drafts)"` (`:826`) against mutex-serialized `@electric-sql/pglite`. Real multi-connection PostgreSQL lock contention is **NOT VERIFIED** pending Cloud SQL provisioning. |
| `NUMERIC(18,4)` precision preserved end-to-end | **PASS (Strings)** / **CONDITIONAL (JSON Numbers)** | DB schema columns `debit_aed` and `credit_aed` are `NUMERIC(18,4)` (verified via `information_schema.columns` in `"Verifies PostgreSQL Phase 1B schema, NUMERIC(18,4) columns, and forced RLS"` `:210`); strings parse via `BigInt` (`0.1+0.2=0.3000`, `123456789.1234+0.8766=123456790.0000` in `:245` & `:683`). Passing raw JSON `number` values into Zod `decimalNonNegSchema` invokes `value.toFixed(4)` float formatting first *(see Finding A-2)*. |
| `BigInt` monetary utilities handle rounding, parsing, formatting & negative values | **PASS (Parsing & Formatting)** / **GAP (Explicit Rounding Helper & Negative Test Coverage)** | `parseDecimal4`/`formatDecimal4`/`subDecimal4` accurately parse & format negative strings (`-12.3400`), reject `>4` fractional digits (`10.12345` → `MonetaryPrecisionError`), and enforce `NUMERIC(18,4)` bounds. Verified on positive amounts in `"Uses exact fixed-point BigInt math without JavaScript floating-point drift"` (`:245`). Gaps: (a) **no dedicated deterministic `BigInt` rounding function** for future calculated tax/pro-rata math, (b) `number` inputs use IEEE-754 `toFixed(4)`, and (c) negative-value unit/HTTP assertions are missing *(see Findings A-2 & A-3)*. |
| Trial Balance & General Ledger reconcile | **PASS** | Both read exclusively from immutable `general_ledger_postings` using `BigInt` arithmetic (`runningBalanceAed`, `totalDebitAed`, `totalCreditAed`, `netDebitAed`, `netCreditAed`, `isBalanced`). Verified (`123662290.5468 AED`) in `"Verifies Trial Balance accuracy, General Ledger balance consistency, and Cross-Tenant isolation"` (`:1081`). |

### 1.3 Database & Tenant Security Criteria

| Criterion | Status | Exact Evidence / Code & Test Citations |
| :--- | :--- | :--- |
| `FORCE ROW LEVEL SECURITY` active on all accounting tables | **PASS** | `0002_phase1b_accounting_core.sql:387–403` execute both `ENABLE ROW LEVEL SECURITY` and `FORCE ROW LEVEL SECURITY` on all 6 accounting tables (`chart_of_accounts`, `fiscal_periods`, `journal_sequences`, `journal_entries`, `journal_lines`, `general_ledger_postings`). `verifyAccountingSchema` (`src/db/migrator.ts:254–266`) verifies `relrowsecurity = true` on all 6 tables in `"Verifies PostgreSQL Phase 1B schema, NUMERIC(18,4) columns, and forced RLS"` (`:210`), though `relforcerowsecurity` is not directly queried by `verifyAccountingSchema`. |
| Missing tenant context fails closed | **PASS** | `app_current_tenant_id()` returns `NULL` if unset; `withEmptyTenantContext` yields `0` rows across `chart_of_accounts`, `journal_entries`, and `general_ledger_postings` in `"Verifies Trial Balance accuracy, General Ledger balance consistency, and Cross-Tenant isolation"` (`:1081`) and Phase 1A `"Enforces fail-closed PostgreSQL RLS across Tenant A and Tenant B under non-superuser bunyan_app role"` (`tests/phase1a/database-rls-and-migration.test.ts:144`). *(Note: `fiscal_periods`, `journal_lines`, `journal_sequences` were not directly queried in that empty-context block, though policies are identical.)* |
| Tenant A cannot access Tenant B accounting records | **PASS** | Tenant B gets `403` on spoofed `x-tenant-id`, `404` on cross-tenant journal ID, `0.0000` empty Trial Balance, `42501` RLS violation on cross-tenant `chart_of_accounts` insert, and `23503` composite boundary block on `journal_entries` insert (`accounting-engine.test.ts:1081`). |
| Application role (`bunyan_app`) cannot bypass RLS | **PASS** | `bunyan_app` is created `NOLOGIN` without `SUPERUSER`/`BYPASSRLS` (`0001:4–10`); `accounting.routes.ts:84` enforces `enforceAppRole = options?.enforceAppRole ?? true` (`SET LOCAL ROLE bunyan_app`). |
| Database transactions establish and clear tenant context | **PASS** | `withTenantContext` (`src/db/tenantContext.ts:36–67`) validates UUIDs via `assertValidUuid`, wraps queries in `BEGIN` ... `COMMIT`/`ROLLBACK`, uses transaction-local `set_config(..., true)` and `SET LOCAL ROLE bunyan_app`. |
| Audit records cannot be modified/deleted by application roles | **PASS** | `immutable_audit_logs` has `trg_immutable_audit_no_mutate` (`SQLSTATE 42501`) and `bunyan_app` holds only `SELECT, INSERT` grants; verified in `"Enforces append-only immutability on immutable_audit_logs against UPDATE and DELETE"` (`tests/phase1a/database-rls-and-migration.test.ts:207`). |
| Migration up/down behavior safe and documented | **PASS (Pre-Go-Live)** | `0002_phase1b_accounting_core.down.sql` cleanly drops policies, triggers, tables, and functions in dependency order; verified in `"Maintains an immutable financial audit trail and clean 0002 migration rollback"` (`accounting-engine.test.ts:1190`) and `"Executes clean migration rollback (down) and idempotent re-application (up)"` (`database-rls-and-migration.test.ts:235`). Caveat: `0002 down` uses `DROP TABLE` and must never execute on live accounting data. |

---

## 2. Detailed Accounting Integrity Findings

### Finding A-1 (Low/Medium): `idempotencyKey` Overwrite on `postJournal` & Error Code Divergence on `reverseJournal`
- **Location:** `src/modules/accounting/repositories/accounting.repository.ts` lines 878–890, 982, and 1130.
- **Observation:**
  1. When creating a `DRAFT` with `idempotencyKey = "k1"`, if a subsequent `POST /journals/:id/post` passes a *different* `idempotencyKey = "k2"`, `COALESCE($4, idempotency_key)` overwrites `"k1"` with `"k2"`, freeing `"k1"` for reuse while the journal still occupies `(source_type, source_id)`.
  2. `reverseJournal` relies on the PostgreSQL unique index `uq_je_tenant_idempotency` (`23505`) rather than an explicit pre-check, so repeating a reversal with a duplicate `idempotencyKey` returns HTTP `409 DUPLICATE_RECORD` instead of `409 DUPLICATE_POSTING`.
- **Impact:** Functional safety is preserved (duplicate posting is still blocked with HTTP `409`), but error codes are slightly inconsistent and draft idempotency keys should ideally become immutable once set on draft creation.

### Finding A-2 (Medium): JSON `number` Coercion via `toFixed(4)` in `parseDecimal4`
- **Location:** `src/modules/accounting/utils/money.ts` lines 20–26; `src/modules/accounting/validators/accounting.validators.ts` lines 24–26.
- **Observation:** Although authoritative math uses `BigInt`, `decimalNonNegSchema` accepts `z.union([z.string(), z.number()])`, and `parseDecimal4` converts JS `number` inputs with `value.toFixed(4)`. Any caller sending a JSON `number` (rather than a decimal string) triggers IEEE-754 float parsing and implicit float rounding *before* `BigInt` scaling (e.g., numbers > `2^53 - 1` or binary rounding edge cases like `1.00555`).
- **Recommendation (Pre-Phase 2):** Require string-only decimal inputs on financial API boundaries (`"105000.0000"`) or deprecate raw `number` coercion before VAT/sub-ledger integration.

### Finding A-3 (Medium): Missing Pure-`BigInt` Deterministic Rounding Helper & Missing Negative Test Assertions
- **Location:** `src/modules/accounting/utils/money.ts`; `tests/phase1b/accounting-engine.test.ts`.
- **Observation:**
  1. `money.ts` intentionally rejects strings with more than 4 fractional digits (`MonetaryPrecisionError`), which protects Phase 1B manual/exact postings, **but provides no pure-`BigInt` rounding helper** (`roundHalfUpDecimal4` / `allocateProRata`). Phase 2 modules (e.g., 5% UAE VAT calculation, retention `%`, pro-rata cost allocation) will require pure `BigInt` scaled multiplication/division with deterministic rounding and remainder allocation.
  2. Negative monetary behavior (`parseDecimal4("-10.5000")`, `formatDecimal4(-105000n)`, `isPositiveDecimal4("-1.0000")`, `isNonNegativeDecimal4("-0.0001")`, and HTTP `400` rejection of negative `debitAed`/`creditAed` in `POST /journals`) works by inspection in `money.ts` and `accounting.validators.ts`, but lacks explicit assertions in `tests/phase1b/accounting-engine.test.ts`.

### Finding A-4 (Low/Operational): Sequence Number Gaps on Aborted Postings & Fixed `listJournals` Limit
- **Location:** `src/modules/accounting/repositories/accounting.repository.ts` lines 91–101 and 1248.
- **Observation:**
  1. `allocateSequence` increments `journal_sequences` inside the transaction; if `postJournal` rolls back *after* `allocateSequence` (e.g., downstream constraint error), the sequence rolls back cleanly in ACID PostgreSQL, leaving no gap. However, in `createDraftJournal`, allocating `DRF-YYYY-NNNNNN` consumes numbers from the **same per-tenant sequence counter** (`journal_sequences`) as `JE-YYYY-NNNNNN` and `REV-YYYY-NNNNNN`, which means posted `JE` numbers will appear non-contiguous (e.g., `DRF-...-000001`, `JE-...-000002`, `DRF-...-000003`, `JE-...-000004`). Some UAE external auditors prefer an uninterrupted posted `JE` sequence independent of `DRF` drafts.
  2. `listJournals` hard-caps results at `LIMIT 200` with no pagination parameters (`limit`/`offset`/`cursor`).
  3. Opening-balance creation (`entryType: 'OPENING'`) is properly unrestricted across periods and has no fabricated initial balances; `SOFT_CLOSED` periods currently cannot be reopened cleanly via API (safe default, though Phase 2 may require an `owner`-only audited reopen workflow for `SOFT_CLOSED`, keeping `LOCKED` permanent).

---

## 3. Database, Authentication & RLS Security Findings

### Finding S-1 (PASS — Verified): Multi-Layer Tenant Boundary & Fail-Closed RLS
- `chart_of_accounts`, `fiscal_periods`, `journal_sequences`, `journal_entries`, `journal_lines`, and `general_ledger_postings` all have `ENABLE` + `FORCE ROW LEVEL SECURITY` (`0002` lines 387–403).
- Composite `(id, tenant_id)` foreign keys prevent cross-tenant linking even if application code passes a foreign UUID.
- `accounting.routes.ts` sets `enforceAppRole = true` (`SET LOCAL ROLE bunyan_app`) and verifies `authCtx.caller.userId` is non-null (`accounting.routes.ts` line 43), preventing the Phase 1A unconfigured-DB standalone fallback (`Path C` in `auth.middleware.ts`, where `userId: null`) from ever accessing accounting routes (fails closed with `503 ACCOUNTING_DB_UNAVAILABLE`).

### Finding S-2 (Low — Production Role Configuration Requirement): Connection Role & `DELETE` Grant Scope
- **Observation:**
  1. In `0002_phase1b_accounting_core.sql` lines 382–383, `bunyan_app` is granted `DELETE` on `journal_entries` and `journal_lines` so `updateDraftJournal` can replace lines on `DRAFT` entries (`DELETE FROM journal_lines WHERE journal_entry_id = $1`). Protection of `POSTED`/`REVERSED` rows relies on triggers `trg_je_integrity` and `trg_jl_immutability` (`SQLSTATE 42501`), which tested cleanly (`PASS`).
  2. Production Cloud SQL deployment MUST connect as `bunyan_app` (or a role without `BYPASSRLS` / `SUPERUSER`) because `FORCE ROW LEVEL SECURITY` does not restrict roles holding `BYPASSRLS`.

### Finding S-3 (Low — Read Role Granularity): Financial Visibility for `viewer` and `engineer` Roles
- **Location:** `src/modules/accounting/routes/accounting.routes.ts` lines 124–429.
- **Observation:** Mutating accounting routes properly require `requireOrgRoles('owner', 'admin', 'accountant')`, and `GET /audit-trail` restricts access to `('owner', 'admin', 'accountant', 'project_manager')`. However, `GET /coa`, `GET /periods`, `GET /journals`, `GET /ledger`, and `GET /trial-balance` allow **any** active tenant member (including `'viewer'` and `'engineer'`). Companies with strict payroll/executive salary confidentiality (`6010 Head Office Salaries`, `3010 Share Capital`) may want `engineer` restricted from company-wide financial statements prior to commercial SaaS launch.

---

## 4. UAE Construction Chart of Accounts Review (43-Account Template)

> **Disclaimer:** AL BUNYAN does **not** claim IFRS or UAE Federal Tax Authority (FTA) legal compliance certification for the default template in `src/modules/accounting/constants/uaeStandardCoa.ts`. Every item below is a structural recommendation requiring review and formal approval by a **licensed UAE Chartered Accountant / Registered Tax Agent** prior to commercial client onboarding.

### 4.1 Category-by-Category Assessment

| Category | Current Coverage (`uaeStandardCoa.ts`) | Audit Observation & Gaps |
| :--- | :--- | :--- |
| **Contract Revenue** | `4010` Construction Contract Revenue, `4020` Approved Variation Order Revenue, `4030` Engineering & Consultancy Fee Revenue | Covers core IFRS 15 contract streams. Missing: **Liquidated Damages / Penalty Deductions (Contra-Revenue)**, and **Other Site Income / Backcharges & Scrap Recovery**. |
| **Direct Project Costs (COGS)** | `5010` Direct Materials, `5020` Direct Site Labor & EOSB Allocation, `5030` Subcontractor Works, `5040` Equipment Hire & Fuel, `5050` Site Overheads & Preliminaries, `5090` Provision for Onerous Contracts | Strong construction breakdown. Missing: **Project Insurance / CAR & Performance Bond Cost**, **Municipality / Authority Inspection & Permit Fees** (DM / Trakhees / ADM), and **Freight / Customs Clearing**. |
| **Subcontractor Costs & Balances** | `5030` Subcontractor Works, `1130` Advances Paid to Subcontractors & Suppliers, `2010` AP — Vendors & Subcontractors, `2020` Subcontractor Retention Payable | Combining Trade Suppliers & Subcontractors in `2010` (and Advances in `1130`) blurs vendor vs. certified subcontract payable aging. Subcontractor Retention Payable (`2020`) is not split Current vs. Non-Current for DLP > 12 months. |
| **Retention Receivables** | `1110` Retention Receivable — Current, `1115` Retention Receivable — Non-Current | Properly split for balance sheet maturity. Missing: **Allowance for Expected Credit Losses (IFRS 9 ECL) — Receivables & Retentions** (contra-asset). |
| **Retention Payables** | `2020` Subcontractor Retention Payable | Present as single control account; missing Current (<12m) vs. Non-Current (>12m DLP) maturity split. |
| **Work in Progress / Contract Balances** | `1120` Contract Asset (Unbilled WIP), `2110` Contract Liability (Overbillings), `1200` Site Materials Inventory | Uses clean IFRS 15 terminology (`1120` & `2110`). Uninstalled/unbilled site materials and completed-uncertified vs. cost-incurred WIP sub-accounts may be needed by auditors. |
| **VAT Input & Output Controls** | `1140` Input VAT Recoverable, `2200` Output VAT Payable, `2210` Net VAT Payable / Clearing | Missing key UAE FTA VAT accounts: **Reverse Charge Mechanism (RCM) Output & Input VAT Clearing** (critical for imported software/foreign consultancy), **Non-Recoverable / Blocked Input VAT Expense**, and **VAT Refund Receivable (FTA)**. Also `2210` has fixed `normalBalance: 'CREDIT'`, though net refundable months flip debit. |
| **Corporate Tax Accounts** | `2250` UAE Corporate Tax Provision Payable, `7900` Corporate Tax Expense | Covers current CT accrual. Under UAE Corporate Tax (Federal Decree-Law No. 47 of 2022) & IAS 12, missing: **Deferred Tax Asset** and **Deferred Tax Liability** (for temporary differences on EOSB, onerous contract provisions, accelerated depreciation). |
| **Bank & Cash Accounts** | `1010` Cash on Hand, `1020` Operating Bank Accounts (AED), `1030` Escrow & Guarantee Margin Deposits | Missing standard UAE operational controls: **Post-Dated Cheques (PDC) Receivable** & **PDC Payable / Issued** (essential for UAE construction cheque management), **WPS Payroll Clearing Account**, and separate **Bank Overdraft (Current Liability)** vs. Term Loans (`2400`). |
| **Accrued Expenses & Provisions** | `2030` Accrued Project Costs, `2300` End-of-Service Benefits Provision, `5090` Onerous Contracts, `6090` Depreciation & Amortization | **Critical Template Gap (`1590` Missing):** `1500 Plant, Machinery & Equipment` and `6090 Depreciation & Amortization` exist, **but there is no `Accumulated Depreciation` contra-asset account (`1590`)** to record credit depreciation without directly reducing gross asset cost `1500`! Also missing: **Accrued Salaries, Leave & Air Ticket Provision** and **Defects Liability / Warranty Provision**. |

### 4.2 Recommended COA Additions (Subject to UAE Accountant Approval)
1. **Contra-Asset (Priority Fix before Fixed Asset Posting):** `1590` — *Accumulated Depreciation — Plant, Machinery & Equipment* (`ASSET`, normal balance `CREDIT` or tracked contra-asset).
2. **IFRS 9 Contra-Asset:** `1190` — *Allowance for Expected Credit Losses (AR & Retentions)*.
3. **UAE Banking / PDC & WPS Controls:** `1040` — *Post-Dated Cheques (PDC) Receivable*, `2015` — *Post-Dated Cheques (PDC) Payable*, `2040` — *WPS Payroll Clearing Payable*, `2410` — *Bank Overdraft Facility*.
4. **Subcontractor & Retention Split:** Separate `2012` (*Accounts Payable — Subcontractors Certified*) and `2025` (*Subcontractor Retention Payable — Non-Current*).
5. **Accruals & Provisions:** `2035` — *Accrued Head Office Expenses, Leave & Ticket Benefits*; `2310` — *Defects Liability Period (DLP) Warranty Provision*.
6. **UAE FTA VAT & Corporate Tax Completeness:** `2205` — *Reverse Charge VAT Clearing*, `7050` — *Non-Recoverable Input VAT*, `1600` — *Deferred Tax Asset (IAS 12)*, `2260` — *Deferred Tax Liability (IAS 12)*.

---

## 5. Actual Verification Execution & Environment Limitations

### 5.1 Executed Commands & Observed Results (Run During This Audit)

| Command | Environment | Result | Observed Output Summary |
| :--- | :--- | :--- | :--- |
| `npm run test:phase1a` | In-process `@electric-sql/pglite` v0.6.1 + Express + mocked Firebase token verifier | **PASS** | 2 suites, **9 passed, 0 failed** (`database-rls-and-migration.test.ts` 5/5; `security-auth-and-isolation.test.ts` 4/4) |
| `npm run test:phase1b` | In-process `@electric-sql/pglite` v0.6.1 (mutex-serialized `createPgLitePoolAdapter`) + Express + mocked Firebase token verifier | **PASS** | 1 suite, **10 passed, 0 failed** (`accounting-engine.test.ts` 10/10) |
| `npm test` | Node.js test runner (`tests/structural/*.test.ts`) | **PASS** | 3 suites, **18 tests: 17 passed, 0 failed, 1 intentional skip** (Test Q: live Windows CSI ETABS v20 `ETABSv1.dll` unavailable on Linux sandbox) |
| `npm run lint` | `tsc --noEmit` | **PASS** | Exit code `0` (zero TypeScript errors) |
| `npm run build` | `vite build` | **PASS** | Built cleanly in `3.00s` |
| `./node_modules/.bin/eslint firestore.rules` | ESLint Firebase Security Rules plugin | **PASS** | Exit code `0` (clean) |

### 5.2 PGlite vs. Real PostgreSQL / Cloud SQL Limitations

| Dimension | `@electric-sql/pglite` v0.6.1 (Verified) | Managed PostgreSQL 16 / Cloud SQL (Not Yet Verified) |
| :--- | :--- | :--- |
| **SQL Parser, Types, Constraints, Triggers & RLS** | Uses real compiled PostgreSQL backend: verifies `NUMERIC(18,4)`, `DEFERRABLE INITIALLY DEFERRED` triggers, `FORCE ROW LEVEL SECURITY`, `SET LOCAL ROLE bunyan_app`, composite FKs, and SQLSTATE codes accurately. | Expected identical SQL semantics; version/extension parity should still be confirmed on target Cloud SQL PostgreSQL 16 instance. |
| **Concurrency & Locking (`FOR UPDATE` / `journal_sequences`)** | Runs single-connection WASM inside Node.js; `createPgLitePoolAdapter` serializes checkouts sequentially via an in-memory promise mutex. | Real multi-connection `pg.Pool` executes concurrent transactions on separate backend processes simultaneously — true lock waits, MVCC serialization, connection pool exhaustion, and deadlock detection remain **NOT VERIFIED**. |
| **TLS, IAM / Password Auth & Network Failures** | Only unreachable local TCP port sanitization (`DatabaseUnavailableError 503`) was tested via `pg.Pool`; live Cloud SQL TLS (`verify-full`), Cloud SQL Auth Proxy, and `bunyan_app` DB role grants in production DDL execution remain **NOT VERIFIED**. | Must be tested during staging provisioning before Phase 2 production rollout. |

### 5.3 Missing Test Coverage Identified (Reported Without Modifying Tests)
1. Explicit negative-value HTTP payload & unit tests for `money.ts` (`parseDecimal4("-10.5000")`, negative line `POST /journals` returning `400`).
2. `withEmptyTenantContext` query checks for `fiscal_periods`, `journal_lines`, and `journal_sequences` (currently explicitly queried `chart_of_accounts`, `journal_entries`, and `general_ledger_postings`, though identical RLS policies exist on all 6).
3. Direct test verifying `GET /audit-trail` denial for `'viewer'`/`'engineer'` roles and `accounting.routes.ts` failing closed (`503 ACCOUNTING_DB_UNAVAILABLE`) when `dbExecutor` is `null` or `caller.userId` is `null` (`Path C`).
4. Multi-connection real PostgreSQL concurrency test using separate `pg.Pool` clients without an in-memory serializer.

---

## 6. Outstanding Risks & Pre-Phase-2 Conditions

1. **Multi-Connection PostgreSQL Concurrency & Sequence Contiguity (Medium):** Validate `postJournal` `FOR UPDATE` locking and `journal_sequences` behavior under real simultaneous connections on staging PostgreSQL 16; decide with accounting stakeholders whether `DRF` drafts should use a separate sequence so posted `JE-YYYY-NNNNNN` numbers remain strictly contiguous.
2. **Missing `Accumulated Depreciation` & UAE VAT/Tax COA Completeness (Medium):** Obtain licensed UAE Chartered Accountant approval on `uaeStandardCoa.ts` revisions (at minimum adding `1590 Accumulated Depreciation` and UAE FTA Reverse Charge / Deferred Tax accounts) before automated sub-ledger postings begin in Phase 2.
3. **Pure-`BigInt` Rounding & Strict String-Only Monetary Parsing (Medium):** Add a deterministic `BigInt` rounding helper (`roundHalfUpDecimal4`) and enforce string-only decimal payloads before introducing 5% VAT or percentage-based retention/progress calculations.
4. **Pagination & Read-Role Scoping (Low):** Add pagination to `GET /journals` (currently capped at 200) and confirm whether `'viewer'`/`'engineer'` should have read access to company-wide Trial Balance and Head Office accounts.

---

**Final Recommendation:** **CONDITIONALLY ACCEPTED** — Phase 1B satisfies its accounting-engine and tenant-isolation foundation goals and requires no Phase 1B rework, provided the live Cloud SQL verification and Pre-Phase-2 items above are tracked as gated prerequisites before Phase 2 sub-ledgers go live.
