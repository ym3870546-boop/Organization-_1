# AL BUNYAN — COMPLETE SYSTEM AUDIT (PHASE 0)

**Audit Date:** 2026-11-27  
**Workspace Audited:** `/app/applet` (`Bunyan Core System | منصة بنيان`)  
**Scope:** Full inspection of frontend (`src/`), backend (`server.ts`, `src/modules/structural/`), desktop bridge (`windows-agent/`), security rules (`firestore.rules`, `firebase-blueprint.json`, `security_spec.md`), configuration (`package.json`, `vite.config.ts`, `tsconfig.json`, `.env.example`), and automated test suite (`tests/`).

---

## 1. Executive Summary of Existing System Condition

AL BUNYAN is currently a **functional, visually polished client-heavy Engineering & Project Portfolio SPA** backed by:
- **Frontend:** React `19.0.1`, Vite `8.3.0`, TypeScript `7.0.2`, Tailwind CSS `4.3.3`, Three.js `0.187.0`, `pdfjs-dist` `5.6.205`, `jspdf` `4.2.1`, `html2canvas` `1.4.1`, `xlsx` `0.18.5`, `motion` `12.38.0`, `firebase` `13.4.0`.
- **Backend:** Express `4.21.2` in `server.ts` serving Vite dev middlewares / static `dist/` plus a single API mount: `/api/structural` (`src/modules/structural/routes/structural.routes.ts`).
- **Database / Persistence:** Cloud Firestore (`ai-studio-9488347d-f3e2-4f23-b595-f754fee27d23` in project `gen-lang-client-0430914396`) synced client-side via `src/services/firestoreSync.ts` and `src/services/structuralFirestoreSync.ts`. **No relational database (PostgreSQL) exists yet.**
- **Existing Test Baseline:** TypeScript check (`tsc --noEmit`), production bundle (`vite build`), Firestore security rules linter (`eslint firestore.rules`), and Node unit/integration tests (`npm test`: 17 passing, 0 failing, 1 platform-skipped Windows-only live COM test on Linux).

---

## 2. Inventory of Existing Implemented Features

### 2.1 Application Routes & UI Views (`src/App.tsx`, `src/types/bunyan.ts`)
All **14 workspace routes** are implemented and wired in `BunyanWorkspace`:
1. `dashboard` (`DashboardHome.tsx`): Holographic BIM command banner, 4 portfolio KPIs, S-curve / Regional / Status charts, engineering alerts, and interactive 56-project table.
2. `executive` (`ExecutiveCommandView.tsx`): Schedule health, certified-minus-paid receivables, suspended card count, retention held, contractor stats, and critical feed.
3. `projects` (`ProjectsModule.tsx`, `ProjectFormModal.tsx`): Full CRUD for projects, phases, payment milestones, search/filtering by Sharjah district/status.
4. `financials` (`FinancialSummaryView.tsx`): Portfolio contract totals, monthly S-curve area chart, per-project budget/invoiced/paid/retention table, inline milestone status toggling (`pending` → `invoiced` → `paid`).
5. `documents` (`DocumentArchiveView.tsx`, `DocumentViewerModal.tsx`, `chunkedStorage.ts`): Upload/preview/download of PDFs and images chunked at 800KB slices into Firestore `document_manifests` and `document_chunks` (up to 50MB/100 chunks).
6. `reports` (`ReportsCenterView.tsx`, `ReportTemplate.tsx`, `TakeoffExportEngine.ts`): 8 A4 print-ready & PDF-exportable reports (`executive`, `financial`, `progress`, `contractor`, `boq`, `certificates`, `engineering`, `documents`), handling Tailwind v4 `oklch`/`color-mix` CSS sanitization for `html2canvas`.
7. `bim3d` (`BimViewer3D.tsx`, `BimModelGenerator.ts`, `ifcParser.ts`): Interactive Three.js 3D BIM viewer, parametric model generator by project type, IFC parser, and bidirectional sync to PDF Takeoff.
8. `bim5d` (`Bim5DSimulatorView.tsx`): Time-cost 4D/5D simulation linked to project phases and BIM elements.
9. `structural` (`src/components/structural/*`, `src/modules/structural/*`): CSI ETABS v20 live OAPI preview & exported table parser (`.csv`, `.tsv`, `.txt`, `.json`, `.xlsx`), unit normalization to SI (`kN, m, mm, MPa`), validation engine, immutable snapshot confirmation, and structural audit report.
10. `pdf_studio` (`TakeoffModule.tsx`, `EngineeringPdfViewer.tsx`, `cadPdfParser.ts`, `pdfMeasurementMath.ts`): Calibrated multi-page PDF/SVG engineering takeoff with linear/area/volume/count tools, deduction support, and 4-sheet Excel BOQ export (`UAE_RATE_LIBRARY`, 25 UAE items).
11. `gis` (`GisPlotExplorer.tsx`): Sharjah parcel inspection, plot setback visualization, area & zoning metadata.
12. `government` (`GovernmentPortal.tsx`): 56 Sharjah Municipality / SEWA / Civil Defense / SZHP transactions CRUD and portal links.
13. `accounts` (`AccountsSettingsViews.tsx`, `AuthModal.tsx`): Firebase popup Google Auth / Email sign-in, biometric passkey UI flag, resident engineers card directory, and local preview role switcher.
14. `settings` (`AccountsSettingsViews.tsx`, `BackupSyncModal.tsx`): RTL/LTR toggle, dark/light theme, UAE Rate Library editor, JSON backup export/import, and manual "Sync All to Cloud" push.

### 2.2 Backend & Desktop Agent (`server.ts`, `src/modules/structural/`, `windows-agent/`)
- `server.ts`: Express server on port `3000` with `express.json({ limit: '6mb' })`, mounting `/api/structural` and Vite/static SPA fallback.
- `src/modules/structural/`: Clean controller-service-repository-adapter separation for structural model validation, unit conversion, and import state machine (`CHECKING_CONNECTION -> PREVIEW_READY -> CONFIRMED / CANCELLED`).
- `windows-agent/Bunyan.EtabsAgent/`: C# (.NET) Windows service bridge (`Program.cs`, `EtabsV20ComBridge.cs`) binding strictly to `http://127.0.0.1:52020/` with bearer token rotation, Host header guard, `SemaphoreSlim(1,1)` COM serialization, and explicit COM RCW cleanup.

---

## 3. Partially Implemented Features

| Feature Area | What Exists | What Is Incomplete / Simulated |
| :--- | :--- | :--- |
| **Financial Summary & Cash Curve** | `computePortfolioMetrics` & `computePortfolioCashflowCurve` (`src/utils/portfolioAnalytics.ts`) | **S-Curve is synthetic:** `computePortfolioCashflowCurve` multiplies current project totals by hardcoded monthly weights (`[0.08, 0.14, 0.22, ..., 1.0]`). There is no dated transaction ledger or real historical cashflow series. |
| **Receivables & Retention Math** | `invoicedAmount`, `paidAmount`, `retentionPercentage`, `paymentMilestones[]` | `totalRetentionAED` computes `invoicedAmount * retentionPercentage / 100` globally without tracking whether retention was deducted from `invoicedAmount` (net vs gross), held vs released, or VAT-adjusted. |
| **RBAC & Authentication** | Cloud mode enforces `firestore.rules` + JWT verification on `/api/structural`; local mode offers `admin`/`engineer`/`accountant` toggle | Unauthenticated visitors immediately land in the full 56-project workspace in "Local Engineering Session" (`localRole`) with editable seed data and a switchable `admin` role in UI. |
| **Structural Persistence** | `structuralFirestoreSync.ts` writes confirmed snapshots to Firestore when signed in; backend uses `InMemoryStructuralRepository` | Backend Node.js repository (`src/modules/structural/repositories/structural.repository.ts`) is **volatile in-memory Maps**. Restarting Cloud Run erases backend import jobs, workspaces, and revisions unless mirrored in client Firestore. |
| **UAE VAT & Tax** | `computeTakeoffProjectSummary` (`src/utils/takeoffCalculations.ts`) applies flat `5%` VAT on BOQ takeoff estimates | Zero VAT accounting on actual invoices/bills, zero TRN validation, zero input/output VAT split, zero FTA Form 201 boxes, and zero UAE Corporate Tax calculation. |
| **Executive Risk Alerts** | `computePortfolioAlerts` flags 8 municipal holds, expired permits, and `invoiced > budget` | No cost-overrun risk, margin erosion, vendor concentration, cash deficit warning, or owner-dependency scoring. |

---

## 4. Missing Features (0% Implemented)

1. **Relational Database (PostgreSQL):** Zero SQL schema, zero migrations, zero ACID transaction support.
2. **Double-Entry Accounting & General Ledger:** No Chart of Accounts, Journal Entries, Debit/Credit balance checks, Trial Balance, P&L, Balance Sheet, or fiscal period locking.
3. **Accounts Payable & Job Costing:** No suppliers, subcontractors, Purchase Orders, committed costs, actual cost vouchers, cost codes, or bank reconciliation.
4. **Accrual & Revenue Recognition:** No IFRS 15 / Percentage-of-Completion (PoC) calculation (`Cost Incurred / Total Estimated Cost`), WIP unbilled revenue, or overbilling liability.
5. **Profit Guard & Cost-to-Complete (CTC):** No `EAC`/`ETC`, no margin-fade alerts, no PO budget enforcement.
6. **13-Week Cash Flow Forecast:** No rolling weekly receipts/disbursements treasury engine.
7. **Autonomous Operations:** No Owner Dependency Index (ODI) and no multi-tier approval workflow engine.
8. **AI Business Advisor:** `@google/genai` (`^2.4.0`) is installed in `package.json` and `GEMINI_API_KEY` is in `.env.example`, yet zero AI backend routes or frontend advisor components exist.
9. **Multi-Tenant Organization Model:** Firestore isolates by individual `ownerId` (`uid`), meaning two users in the same construction company cannot collaborate on the same company projects or ledger!
10. **SaaS Commercial Engine:** No subscription plans, usage metering, tenant onboarding, or billing.
11. **UAE e-Invoicing (PINT AE / ASP):** No UBL XML / PINT AE generation, QR/hash pipeline, or Accredited Service Provider connector.

---

## 5. Security Vulnerabilities & Architecture Weaknesses

### 5.1 Audited Security Strengths (Keep & Preserve)
- `firestore.rules` (772 lines) is well-engineered: default deny (`allow read, write: if false;`), verified-email gate, strict `hasAll`/`hasOnly` field whitelists preventing ghost fields, immutable `ownerId` & `createdAt`, immutable confirmed structural snapshots, `900KB` chunk caps, and zero wildcard open reads.
- `structural.routes.ts` cryptographically verifies Firebase RS256 ID tokens against Google x509 certificates with `aud`, `iss`, `exp`, `iat`, and `email_verified` checks, and blocks non-admin header role escalation (`ROLE_ESCALATION_DENIED`).
- `structural.validators.ts` blocks executable/macro uploads (`.exe`, `.xlsm`, etc.), path traversal, shell characters in `.edb` paths, and non-loopback `ETABS_AGENT_URL` origins.

### 5.2 Audited Security Vulnerabilities & Gaps (Must Remediate)
1. **Hardcoded Bootstrapped Admin Email in Client & Server Code:** `ym3870546@gmail.com` is hardcoded in `firestore.rules` (line 33) and `src/modules/structural/routes/structural.routes.ts` (line 17). Commercial SaaS requires tenant-scoped super-admin claims / DB-managed platform admin roles rather than a single hardcoded Gmail address.
2. **Client-Trusted Structural Sub-Role Header (`x-bunyan-structural-role`):** In `structural.routes.ts` lines 194–216, while `administrator` is blocked for non-admins, any authenticated user can pass `x-bunyan-structural-role: structural_engineer` even if their organization assigned them `readonly_reviewer`! Sub-roles MUST be resolved server-side from database membership records, never trusted from request headers.
3. **No Server-Side Persistence / Multi-Tenant Ownership in Express:** `structural.controller.ts` checks `this.repo.getProject(projectId)`. Because `InMemoryStructuralRepository` resets on server restart, a fresh instance returns `null` for `getProject` (line 55: `if (!existing) return true;`), allowing the first caller after restart to claim an arbitrary `projectId` in backend memory unless validated against persistent storage!
4. **No HTTP Security Headers, Rate Limiting, or CSRF/CORS Policy in `server.ts`:** `server.ts` has no `helmet` headers, no request rate limiting, and relies solely on default Express behavior.
5. **Dual Role Authority (Local vs Cloud) Confusion:** Unauthenticated users see seed data (real Sharjah project names/numbers/phone numbers bundled in `src/data/seedData.ts` client JS!) and can toggle `admin` locally. Commercial SaaS must separate unauthenticated marketing/sandbox demos from authenticated tenant production workspaces.
6. **Client-Side Backup File Trust (`BackupSyncModal.tsx`):** JSON backup import lacks strict schema/numeric validation or cryptographic integrity checks before updating state or syncing to Firestore.
7. **Unverified Structural Firestore Sync Failure Surfacing & Orphan Risk:** `saveProjectToCloud` catches errors silently via `console.warn` during normal edits in `App.tsx` (lines 181–183), risking silent local-vs-cloud divergence.

---

## 6. Financial Calculation Weaknesses

Audited primarily in `src/utils/portfolioAnalytics.ts`, `src/utils/takeoffCalculations.ts`, `src/components/FinancialSummaryView.tsx`, and `src/components/ExecutiveCommandView.tsx`:
1. **No Accounting Separation Between Revenue, Cost, Cash, and Liability:** `approvedBudget` is treated simultaneously as contract value and cost budget; `paidAmount` mixes cash collected with disbursement language (`Disbursement %` in `ExecutiveCommandView.tsx` vs `Received Payments` in `DashboardHome.tsx`).
2. **Floating-Point Arithmetic (`number`):** All AED math uses IEEE-754 binary floats (`Number((x).toFixed(2))`), risking rounding drift across multi-line invoices, retentions, and 5% VAT totals.
3. **Missing Gross vs Net Invoicing & Retention Split:** `totalRetentionAED = invoicedAmount * retentionPercentage / 100` assumes retention applies uniformly to `invoicedAmount` regardless of retention caps (typically 10% up to 5% of contract sum), Defects Liability Period (DLP) 50% release at Taking-Over Certificate (TOC), or advance payment recovery.
4. **Synthetic S-Curve Projection:** `computePortfolioCashflowCurve` generates a deterministic smooth curve from static array `[0.08..1.0]` rather than real dated cash transactions or future maturity dates.
5. **Editable Milestones Without Accounting Reconciliation:** Users can mutate `invoicedAmount`, `paidAmount`, and milestone statuses independently (`FinancialSummaryView.tsx`), allowing `paidAmount > invoicedAmount` or milestones summing differently from `invoicedAmount` unless manually reconciled.
6. **No Committed Cost or Subcontractor Liability:** Profit cannot be calculated at all because direct labor, materials, subcontractor IPCs, and overheads are absent from the data model.

---

## 7. Database & Technical Debt Assessment

1. **Firestore 1 MB Document & 500-Element Array Limits:** `Project` embeds `phases[]`, `paymentMilestones[]`, `documents[]`, `bimElements[]` (capped at 500 in `firestoreSync.ts`), `takeoffSheets[]`, and `takeoffMeasurements[]` (capped at 500) inside one document. Large commercial towers exceed 500 BIM/takeoff rows and hit Firestore write amplification and 1 MB size ceilings.
2. **Base64 PDF Chunking in Firestore (`chunkedStorage.ts`):** Storing up to 50 MB PDFs across 100 Firestore documents (`800KB` base64 strings = ~33% storage inflation + expensive Firestore read/write billing) is high-latency and expensive compared to GCS signed URLs.
3. **No Real Multi-User Concurrency Control:** `setDoc(..., { merge: true })` overwrites nested arrays (`takeoffMeasurements`, `paymentMilestones`) wholesale — two concurrent engineers editing the same project overwrite each other's array edits (last-write-wins).
4. **Type & Dependency Debt:**
   - Unused `@google/genai` dependency in `package.json`.
   - `tsconfig.json` lacks `"strict": true` (`noImplicitAny` / `strictNullChecks` not enforced globally).
   - `seedData.ts` is ~62 KB compiled directly into the main bundle alongside 56 hardcoded Sharjah records.
   - Zero unit tests for core financial/takeoff/analytics math (`portfolioAnalytics.ts`, `takeoffCalculations.ts`, `pdfMeasurementMath.ts`). Only `tests/structural/*.test.ts` (17 tests) exist.

---

## 8. Existing Test Coverage Audit

Verified directly in `/tests/structural/` and `package.json`:
- **Test Runner:** `node --import tsx --test tests/structural/*.test.ts`
- **Covered (17 active tests + 1 Windows-gated test):**
  - `phase1-units-and-validation.test.ts`: Unit normalization (`kN`, `m`, `mm`, `MPa`), provenance tagging, exported CSV/JSON table parsing, geometry/validation checks.
  - `phase1-import-workflow-and-revisions.test.ts`: ETABS agent connection state machine (`AGENT_UNREACHABLE`, `ETABS_NOT_INSTALLED`, `CONNECTED_READ_ONLY`), preview/confirm/cancel lifecycle, duplicate sourceHash guards, immutable revision snapshots (`Test Q` skipped on Linux).
  - `phase1-security-api-and-rules.test.ts`: Role matrix, header admin escalation block, bearer token checks, upload extension blocking, NoSQL operator guard, tenant isolation in memory, `firestore.rules` text assertions, and C# Windows agent source safety assertions.
- **Not Covered by Automated Tests (0%):**
  - `firestore.rules` runtime execution against Firebase Emulator Suite (`firestore.rules.test.ts` defines the "Dirty Dozen" data array cleanly, **but no Vitest/Jest/Firebase Emulator runner executes it yet!**).
  - Core React components (`App.tsx`, `FinancialSummaryView.tsx`, `ProjectsModule.tsx`, `TakeoffModule.tsx`).
  - `portfolioAnalytics.ts`, `takeoffCalculations.ts`, `TakeoffExportEngine.ts`, `ifcParser.ts`, `cadPdfParser.ts`.
  - Any server routes outside `/api/structural` (none exist yet).

---

## 9. Breaking-Change Risks for Subsequent Phases

| Risk | Affected Area | Mitigation Strategy |
| :--- | :--- | :--- |
| **Firestore-to-PostgreSQL Dual-Write Drift** | `projects`, `structural*`, `paymentMilestones` | Keep Firestore as read/collab mirror for BIM/Takeoff/Structural during Phases 1–3 while PostgreSQL owns authoritative financial records; link via immutable `external_project_id` / UUID mapping. |
| **Breaking Existing 56-Project Seed Mode** | First-time user experience & regression tests | Preserve local demo sandbox behind explicit `DEMO_MODE` flag/banner without mixing demo data into live tenant PostgreSQL databases. |
| **Changing `Project` TypeScript Interface Destructively** | 14 existing React components | Extend via optional properties or dedicated API hooks (`/api/v1/finance/...`) rather than mutating existing `Project` fields consumed by `ReportsCenterView` or `Bim5DSimulatorView`. |
| **Strict TypeScript / Vite Bundle Regressions** | `tsconfig.json`, `vite.config.ts` | Enable strict checks incrementally per new backend module (`src/modules/finance`, `src/modules/uae`) so legacy Three.js/PDF components stay green. |
| **HTML2Canvas / RTL Print Breakage** | `TakeoffExportEngine.ts`, `ReportTemplate.tsx` | Keep new financial reports compatible with `ReportTemplate` and test A4 Arabic/English PDF generation on every milestone. |
