# AL BUNYAN — Phase 1B Financial Test Report

**Phase:** 1B — Financial Core: Accounting Engine  
**Verification Environment:** In-Process Compiled PostgreSQL (`@electric-sql/pglite` v0.6.1) + Real Express HTTP Router + `fetch` + Node Test Runner (`node --test`)  
**Pre-Phase-1B Backup:** `.backups/phase1b-pre-impl-20261127.tar.gz`  
**Backup SHA-256:** `bc55a5a1e00a4943d5b2933ebad297bd6938a96daeaaeabad3d50f283d18ac48`

---

## 1. Executed Test Suites & Actual Results

| Check / Command | Scope | Result | Exact Observed Counts |
| :--- | :--- | :--- | :--- |
| `npm run test:phase1b` | Phase 1B Double-Entry Accounting Engine (`tests/phase1b/accounting-engine.test.ts`) | **PASS** | 10 passed, 0 failed (1 suite) |
| `npm run test:phase1a` | Phase 1A PostgreSQL RLS, Auth, Isolation & Migrations (`tests/phase1a/*.test.ts`) | **PASS** | 9 passed, 0 failed (2 suites) |
| `npm test` | Existing Structural & Windows ETABS Safety Regression (`tests/structural/*.test.ts`) | **PASS** | 18 tests: 17 passed, 0 failed, 1 intentional OS skip (Test Q: Windows CSI `ETABSv1.dll`) |
| `./node_modules/.bin/eslint firestore.rules` | Firestore Security Rules static validation | **PASS** | Exit code 0 (zero errors/warnings) |
| `npm run lint` (`tsc --noEmit`) | TypeScript full-project typecheck | **PASS** | Exit code 0 (zero errors) |
| `npm run build` (`vite build`) | Vite production frontend bundle compilation | **PASS** | Build succeeded |

---

## 2. Phase 1B Test Coverage Matrix (`tests/phase1b/accounting-engine.test.ts`)

1. **Schema & `NUMERIC(18,4)` Verification:** Confirmed all 6 Phase 1B tables (`chart_of_accounts`, `fiscal_periods`, `journal_sequences`, `journal_entries`, `journal_lines`, `general_ledger_postings`), `NUMERIC(18,4)` column scale/precision, and `FORCE ROW LEVEL SECURITY` under non-superuser `bunyan_app`.
2. **Exact Decimal Precision (`money.ts` & PostgreSQL):** Verified `0.1 + 0.2 = 0.3000`, `100000000.1234 + 0.8766 = 100000001.0000`, `123456789.1234 + 0.8766 = 123456790.0000` in both `BigInt` fixed-point math and posted PostgreSQL GL/Trial Balance without floating-point drift; rejected >4 decimals, non-finite floats, and malformed strings.
3. **UAE Chart of Accounts & Zero Opening Balances:** Verified `POST /coa/initialize-uae` creates 43 UAE IFRS accounts (`1010`–`7900`), prevents duplicates on repeat runs, starts Trial Balance at `0.0000` (zero fabricated balances), allows custom sub-accounts, protects `is_control` accounts (`409 CONTROL_ACCOUNT_PROTECTED`), and blocks `viewer` writes (`403`).
4. **Fiscal Period Bounds & Non-Overlap:** Verified `OPEN` period creation, tenant-scoped independent periods, and PostgreSQL trigger `trg_fp_no_overlap` rejection of overlapping date ranges (`23514`).
5. **Balanced vs. Unbalanced Journals & Posted Immutability:**
   - Verified unbalanced posting rejected (`400 UNBALANCED_JOURNAL`).
   - Verified single-side positive line enforcement (`400`).
   - Verified authorized `accountant` draft edit (`PUT /journals/:id`), `viewer` rejection (`403`), balanced atomic posting (`POSTED`, `JE-2026-000001`, full user/date/source attribution), and rejection of API edits after posting (`409 POSTED_JOURNAL_IMMUTABLE`).
   - Verified raw SQL `UPDATE`/`DELETE` rejection on posted `journal_entries`, `journal_lines`, and `general_ledger_postings` (`42501 RLS_OR_PERMISSION_DENIED`), and verified deferred SQL constraint trigger `trg_je_balanced_at_commit` rejecting direct promotion of unbalanced SQL drafts (`23514 CHECK_CONSTRAINT_VIOLATION`).
6. **Reversal Entries:** Verified `POST /journals/:id/reverse` swaps debit/credit lines, posts `REV-YYYY-NNNNNN`, transitions original to `REVERSED` (`reversedByEntryId`), restores account running balance in GL to `0.0000`, blocks reversing a `DRAFT` (`409 CANNOT_REVERSE_DRAFT`), and blocks double-reversal (`409 JOURNAL_ALREADY_REVERSED`).
7. **Concurrent Posting & Duplicate Prevention:**
   - Verified duplicate `(source_type, source_id)` and duplicate `idempotencyKey` return `409 DUPLICATE_POSTING`, and sequential re-post returns `409 DUPLICATE_POSTING`.
   - Verified concurrent `Promise.all` race on the same draft allows strictly 1 winner (`200`) and rejects the concurrent caller (`409 DUPLICATE_POSTING`).
   - Verified concurrent `Promise.all` posting of distinct drafts produces distinct sequential `JE-YYYY-NNNNNN` numbers and exact cumulative General Ledger balance (`50000.3000`).
8. **Closed / Locked Period Rejection:** Verified `OPEN_DRAFTS_IN_PERIOD` block when locking with unposted drafts, and verified `SOFT_CLOSED`/`LOCKED` periods reject new drafts, draft posting, and reversals via API (`409 PERIOD_CLOSED`) as well as direct SQL `UPDATE ... SET status = 'POSTED'` (`23514`).
9. **Trial Balance & Cross-Tenant Isolation:**
   - Verified exact Trial Balance mathematical equality (`totalDebitAed = totalCreditAed = 123662290.5468 AED`, `netDebitAed = netCreditAed`, `isBalanced = true`).
   - Verified cross-tenant `x-tenant-id` spoofing rejected (`403`), cross-tenant journal lookup rejected (`404`), unauthenticated requests rejected (`401`), empty tenant context returning 0 rows, and SQL `bunyan_app` RLS `WITH CHECK` (`42501`) + composite tenant-key (`23503`) blocking cross-tenant inserts.
10. **Financial Audit Trail & Migration Rollback:** Verified SHA-256 hashed entries for all COA, fiscal period, journal, posting, and reversal events, and verified clean `0002` down-migration rollback and idempotent re-application (`verifyAccountingSchema` confirming 6/6 tables present and RLS-enabled).

---

## 3. Known Limitations & Honest Disclosures

1. **Managed PostgreSQL Connection vs. In-Process Test Engine:** Per Phase 1B scope ("Do not deploy to production"), all automated PostgreSQL RLS, trigger, migration, and HTTP integration tests ran against real PostgreSQL via `@electric-sql/pglite` using a serialized connection pool adapter (`createPgLitePoolAdapter`). Concurrency lock contention under real multi-socket `pg.Pool` connections against Cloud SQL PostgreSQL 16 should be re-verified once Cloud SQL is provisioned.
2. **Accountant Role Enforcement & Approvals:** Current Phase 1B restricts write operations to org roles `'owner'`, `'admin'`, and `'accountant'`; multi-step monetary approval workflows against `approval_limit_aed` and UAE VAT / Corporate Tax sub-ledgers are intentionally scoped to subsequent phases.
3. **API Availability Without PostgreSQL Env Vars:** When `SQL_HOST`/`SQL_DB_NAME`/`SQL_USER`/`SQL_PASSWORD` are unset in local Vite/Express dev mode, `/api/v1/accounting/*` fails closed with HTTP `401`/`503 ACCOUNT_DB_UNAVAILABLE` without disrupting any existing UI or structural workflows.
