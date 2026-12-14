# AL BUNYAN — PHASED IMPLEMENTATION ROADMAP (PHASES 0–7)

**Guiding Rule:** Every phase is **independently buildable, verifiable, and deployable** without breaking existing 14-route functionality (`dashboard` through `settings` + `structural`), RTL/LTR UI, or existing passing tests.

---

## Roadmap Overview & Dependencies

```
Phase 0 (Audit & Architecture — CURRENT)
   │
   ▼
Phase 1 (PostgreSQL + Multi-Tenant Auth + Financial Core GL/AR/AP)
   │
   ├──────────────────────────┐
   ▼                          ▼
Phase 2 (Profit Guard & CTC)  Phase 3 (Cash Flow Intel & 13-Wk Forecast)
   │                          │
   └───────────┬──────────────┘
               ▼
Phase 4 (UAE Compliance Pack: VAT 201, Corporate Tax, PINT AE / ASP, GCS)
               │
               ▼
Phase 5 (Autonomous Operations: Approvals, SoD, Risk Engine, ODI)
               │
               ▼
Phase 6 (Source-Grounded Gemini AI Business Advisor)
               │
               ▼
Phase 7 (SaaS Billing, Onboarding, Security Audit & Production Launch)
```

---

## Phase 0: Existing System Audit & Architecture (Completed Now)
- **Deliverables:** Full repository backup + 9 architectural & compliance specification documents (`docs/AL_BUNYAN_*.md`).
- **Exit Criteria:** Zero regressions in existing app (`tsc --noEmit`, `vite build`, `eslint firestore.rules`, `npm test`), zero unverified production changes.

---

## Phase 1: Foundation, Multi-Tenancy & Financial Core
- **Scope:**
  1. Provision Cloud SQL (PostgreSQL 16) + Drizzle ORM + SQL migration pipeline + PostgreSQL RLS (`app.current_tenant_id`).
  2. Server-side `firebase-admin` token verification + `tenants` / `users` / `tenant_memberships` (eliminate client role-header trust `SEC-01` and hardcoded admin email `SEC-03`).
  3. Migrate `/api/structural/*` persistence from `InMemoryStructuralRepository` to PostgreSQL (`SEC-02`).
  4. Build **Accounting Core:** Fiscal Periods, UAE Construction Chart of Accounts, Balanced Double-Entry Journal Engine (`SUM(debit) = SUM(credit)` trigger), General Ledger, Trial Balance, P&L, Balance Sheet.
  5. Build **AR & AP Sub-Ledgers:** Counterparties (Clients/Vendors/Subcontractors), Client IPCs, Vendor Bills, Payment Receipts/Disbursements, and CSV/MT940 Bank Reconciliation.
  6. Add HTTP security hardening (`helmet`, rate limiting, strict CORS) in `server.ts`.
- **Preservation Check:** Existing `FinancialSummaryView` continues working; new GL/AR/AP workspace attaches cleanly under Financials sub-navigation.
- **Exit Gate:** 100% double-entry balance invariant tests, RLS cross-tenant isolation tests, bank reconciliation proof tests pass.

---

## Phase 2: Profit Guard & Cost-to-Complete (CTC) Engine
- **Scope:**
  1. Project WBS / Cost Codes (`project_cost_codes`) seeded optionally from existing PDF Takeoff (`TakeoffModule`) and 5D BIM (`Bim5DSimulatorView`) quantities.
  2. Purchase Orders & Subcontract Commitments (`purchase_orders`), 3-way match (`PO -> Certification -> Bill`).
  3. Monthly **Cost-to-Complete (CTC)** engine (`AC + OC + Uncommitted ETC = EAC`) with QS override audit reasons.
  4. **IFRS 15 PoC Revenue Recognition:** Auto-post Unbilled WIP (`1120`) / Overbilling (`2110`) and IAS 37 onerous loss provisions when `EAC > RCV`.
  5. **Profit Guard Alerting & Gates:** Commitment budget overrun block, tender-vs-projected margin fade alerts (`>= 2pp` / `>= 5pp`).
- **Exit Gate:** Independent unit/integration tests verifying EAC/ETC, PoC revenue, WIP Contract Asset/Liability, and PO over-commit blocking.

---

## Phase 3: Cash Flow Intelligence & 13-Week Treasury Forecast
- **Scope:**
  1. Separate **Retentions Ledger** (`retentions_ledger`: Receivable `1110`/`1115` vs Payable `2020`, TOC 50% & DLP 50% release schedules, retention caps).
  2. Replace synthetic monthly weights in `portfolioAnalytics.ts` for authenticated SaaS tenants with real dated GL cash curves (while keeping legacy demo mode compatible).
  3. Rolling **13-Week Direct Cash Flow Forecast** combining bank balances, AR maturities adjusted by DSO lag, AP due dates, payroll/WPS schedules, and retention releases.
  4. **Stress Scenarios:** Base vs `+30-day client delay` cash-crunch detector.
- **Exit Gate:** Deterministic reconciliation between Week 0 cash and GL Bank (`1020`), rolling 13-week arithmetic & stress test suite passes.

---

## Phase 4: UAE Compliance Pack & Document Object Storage (GCS)
- **Scope:**
  1. Implement `CountryCompliancePack` (`AE`) with Tax Codes (`SR5`, `ZR0`, `EX`, `RC`, `OP`), 15-digit TRN validation, and **FTA Form 201** Emirate-wise VAT schedule.
  2. UAE **Corporate Tax Engine** (`0% <= 375,000 AED`, `9% > 375,000 AED`, non-deductible add-back account tags, optional Small Business Relief flag).
  3. Migrate binary document uploads from Firestore `document_chunks` to **GCS Signed URLs** (`document_objects`) with 7-year archival lock option on statutory tax documents + read fallback for legacy chunks.
  4. Build **PINT AE UBL 2.1 XML Generator** + `IAccreditedServiceProvider` adapter tested against sandbox (no certification claimed until formal ASP & tax sign-off).
- **Exit Gate:** VAT Form 201 box mapping tests, Corporate Tax bracket tests, PINT AE XML schema validation tests, GCS signed-URL tenant isolation tests pass.

---

## Phase 5: Autonomous Operations, Risk Intelligence & ODI
- **Scope:**
  1. Configurable **Approval Workflow Engine** (`approval_policies` by AED band, cost variance, margin impact) with mandatory **Segregation of Duties** (`creator != approver`).
  2. **Owner Dependency Index (ODI)** telemetry tracking owner vs delegated approvals, overrides, and approval latency.
  3. **Composite Business Risk Intelligence:** Combine Sharjah Municipal holds/permits (`GovernmentPortal`), schedule slippage, margin fade, DSO aging, and cash runway into weighted risk scores.
- **Exit Gate:** SoD enforcement tests, multi-tier escalation tests, ODI formula accuracy tests pass.

---

## Phase 6: Source-Grounded AI Business Advisor (Gemini)
- **Scope:**
  1. Wire `@google/genai` strictly server-side (`/api/v1/ai/advisor`) using `GEMINI_API_KEY` from Google Secret Manager.
  2. Implement **Tool-Grounded Read-Only Telemetry:** Gemini calls deterministic SQL queries (Trial Balance, Project EAC, 13-Wk Cash, Profit Guard alerts, ODI) scoped by `tenant_id` RLS — forbidden from inventing numbers.
  3. Bilingual (Arabic/English) interactive executive Q&A, weekly variance narrative, and clickable citations linking directly to the underlying project/journal/alert.
- **Exit Gate:** Prompt-injection / cross-tenant data leak tests, numeric citation accuracy tests (every AED figure matches SQL output), rate-limit tests pass.

---

## Phase 7: SaaS Commercial Launch, Onboarding & Hardening
- **Scope:**
  1. Build `saas-billing` (Starter / Professional / Enterprise tiers, 14-day trial, seat/project metering, payment webhook integration).
  2. Self-serve **72-Hour Onboarding Wizard** (Tenant setup -> UAE CoA -> Opening Balances -> Optional import of active projects).
  3. Live Firebase Emulator security suite (`firestore.rules.test.ts`), load testing on Cloud Run + Cloud SQL, penetration review, DR/PITR restore drill.
  4. Controlled production rollout to initial UAE pilot tenants with feature-flag rollback safety.
- **Exit Gate:** Full end-to-end UAT, load & security sign-off, billing lifecycle verification, zero regression on existing workspace.
