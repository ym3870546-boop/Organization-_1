# AL BUNYAN — ACCEPTANCE TEST PLAN (PHASES 0–7)

**Status:** Phase 0 Master Test Specification  
**Integrity Rule:** Phase 0 verifies ONLY the untouched existing codebase baseline. Test specifications for Phases 1–7 are acceptance gates to be executed as each phase is implemented — no unimplemented test is claimed as executed or passing.

---

## 1. Phase 0 Baseline & Regression Preservation Gate (Must Pass on Every Phase)

Every future PR/phase MUST preserve 100% pass status on these existing checks:
1. **TypeScript Compilation:** `npx tsc --noEmit` exits `0`.
2. **Production Build:** `npm run build` (`vite build` + static asset copy) succeeds cleanly.
3. **Firestore Security Rules Linter:** `./node_modules/.bin/eslint firestore.rules` returns `0` errors / `0` warnings.
4. **Structural Phase 1 Automated Suite:** `npm test` (`tests/structural/*.test.ts`) passes all active tests (`17` passing, `0` failing; `Test Q` remains explicitly Windows-only when executed on Linux).
5. **Preserved UI & Export Smoke Checks:**
   - All 14 workspace routes render without runtime `ErrorBoundary` triggers in Arabic (`dir="rtl"`) and English (`dir="ltr"`), Dark & Light modes.
   - 56 Sharjah Municipality seed projects & 56 government transactions load intact.
   - A4 PDF export (`TakeoffExportEngine.ts` + `ReportsCenterView.tsx`) and 4-sheet Excel export (`exportTakeoffToExcel`) complete without error.

---

## 2. Phase 1 Acceptance Tests — Financial Core & Multi-Tenant PostgreSQL

| Test ID | Verification Target | Acceptance Assertion |
| :--- | :--- | :--- |
| **P1-T01** | **Double-Entry Balance Invariant** | Attempting to `POST` a `journal_entry` where `SUM(debit_aed) != SUM(credit_aed)` is rejected at both service layer AND PostgreSQL `CONSTRAINT TRIGGER` (`400 / 23514`). |
| **P1-T02** | **Posted Journal Immutability** | Attempting `UPDATE` or `DELETE` on a `POSTED` `journal_entry` or `journal_line` fails at DB trigger level; reversal creates a balanced contra entry linked via `reverses_entry_id`. |
| **P1-T03** | **Locked Fiscal Period Guard** | Posting a journal dated inside a `LOCKED` `fiscal_period` fails with `PERIOD_LOCKED`. |
| **P1-T04** | **PostgreSQL RLS Cross-Tenant Isolation** | Authenticated Tenant B caller attempting raw/API read or write of Tenant A `project_id` or `journal_entry_id` receives `0` rows / `403`. |
| **P1-T05** | **Server-Side Role Authority (`SEC-01` Fix)** | Sending spoofed `x-bunyan-structural-role` or role headers is ignored/rejected; permissions derive exclusively from PostgreSQL `tenant_memberships`. |
| **P1-T06** | **Sub-Ledger to GL Tie-Out** | Sum of open client AR invoices equals GL Account `1100`; sum of open vendor bills equals GL Account `2010` to `0.00 AED`. |
| **P1-T07** | **Bank Reconciliation Proof** | Reconciled statement ending balance + deposits in transit - unpresented items equals GL `1020` balance. |

---

## 3. Phase 2 Acceptance Tests — Profit Guard & Cost-to-Complete (CTC)

| Test ID | Verification Target | Acceptance Assertion |
| :--- | :--- | :--- |
| **P2-T01** | **Committed + Actual + ETC Math** | Given `BAC = 1,000,000`, `AC = 400,000`, `OC = 250,000`, `Uncommitted ETC = 450,000` $\rightarrow$ `EAC = 1,100,000`, `CV = -100,000`, Profit Guard triggers `COST_OVERRUN` alert. |
| **P2-T02** | **PO Over-Commitment Block** | Submitting a PO that pushes `AC + OC + PO > BAC` without override authorization is blocked unless escalated per approval policy. |
| **P2-T03** | **IFRS 15 PoC & WIP Position** | Given `RCV = 2,000,000`, `AC = 500,000`, `EAC = 1,000,000` $\rightarrow$ `PoC = 50%`, `ER = 1,000,000`. If `Billed = 800,000`, auto-journal posts `Contract Asset (1120) = 200,000`. If `Billed = 1,150,000`, posts `Contract Liability (2110) = 150,000`. |
| **P2-T04** | **IAS 37 Onerous Loss Recognition** | When `EAC = 2,200,000 > RCV = 2,000,000`, entire `200,000` expected loss is provisioned immediately in `5090`. |
| **P2-T05** | **Takeoff-to-Cost-Code Sync** | Pushing calibrated BOQ items from `TakeoffModule` populates `project_cost_codes` with exact `NUMERIC(18,4)` totals matching Excel export. |

---

## 4. Phase 3 Acceptance Tests — Cash Flow Intelligence & 13-Week Forecast

| Test ID | Verification Target | Acceptance Assertion |
| :--- | :--- | :--- |
| **P3-T01** | **Week 0 Opening Cash Tie-Out** | `Forecast.week[0].openingCash` strictly equals sum of GL `1020` tenant operating bank balances. |
| **P3-T02** | **Retention Cap & Release Split** | For `10%` retention capped at `5%` of `1,000,000 AED` (`50,000` cap), once `50,000` is withheld, subsequent IPCs withhold `0` retention; TOC releases exact `50%` (`25,000`). |
| **P3-T03** | **+30-Day Stress Scenario** | Toggling 30-day client receipt delay shifts AR inflows by +4 weekly buckets while keeping AP/payroll outflows fixed, accurately flagging any negative cash crunch week. |

---

## 5. Phase 4 Acceptance Tests — UAE Compliance Pack & GCS Storage

| Test ID | Verification Target | Acceptance Assertion |
| :--- | :--- | :--- |
| **P4-T01** | **UAE VAT Line Rounding & Form 201** | Multi-line Tax Invoice calculates 5% VAT per FTA precision; Emirate tags route supplies cleanly into Boxes 1a–1g; blocked input expenses (`is_recoverable = false`) are excluded from Box 9 recovery. |
| **P4-T02** | **TRN Format Validation** | Invalid TRN (<15 digits or non-numeric) blocks final Tax Invoice issuance. |
| **P4-T03** | **UAE Corporate Tax Brackets** | Taxable Income `375,000 AED` yields `0.00 AED` tax; `1,375,000 AED` yields `(1,000,000 * 9%) = 90,000.00 AED`; non-deductible fines correctly increase Taxable Income over accounting NPBT. |
| **P4-T04** | **PINT AE XML Schema Check** | Generated UBL 2.1 XML validates cleanly against PINT AE XSD/Schematron rules; ASP rejection error codes store cleanly without flipping status to `ASP_CLEARED`. |
| **P4-T05** | **GCS Signed URL Tenant Guard** | Tenant B requesting a V4 Signed URL for Tenant A's `document_object` receives `403`; legacy `document_chunks` remain readable. |

---

## 6. Phase 5–7 Acceptance Tests — Autonomous Ops, AI Advisor & SaaS Launch

| Test ID | Verification Target | Acceptance Assertion |
| :--- | :--- | :--- |
| **P5-T01** | **Segregation of Duties (SoD)** | User who created PO/Bill/Payment Batch receives `403 SOD_VIOLATION` if attempting to self-approve. |
| **P5-T02** | **Owner Dependency Index (ODI)** | Synthetic 90-day event fixture (50% owner approvals, 0 overrides, 0 owner payments, 24h median latency) yields exact documented ODI score `100*(0.35*0.5 + 0 + 0 + 0.20*(24/72)) = 24.17`. |
| **P6-T01** | **AI Advisor Zero-Hallucination Check** | Prompting Advisor for project margin/cash returns numbers strictly matching SQL tool responses with verifiable entity IDs; prompt injection asking for another tenant's data is blocked at RLS tool layer. |
| **P7-T01** | **SaaS Plan Quota Enforcement** | Starter tenant (`max_active_projects = 5`) creating a 6th active project receives `402/403 PLAN_LIMIT_REACHED` with upgrade prompt without corrupting existing 5 projects. |
| **P7-T02** | **Firebase Emulator Dirty Dozen** | Executing `firestore.rules.test.ts` live against Firebase Firestore Emulator passes all 12 adversarial `PERMISSION_DENIED` cases. |
| **P7-T03** | **PITR Disaster Recovery Drill** | Restoring Cloud SQL snapshot to staging passes full Trial Balance parity (`SUM(debit) == SUM(credit)`) within `< 2h` RTO. |
