# AL BUNYAN — MASTER PRODUCT ARCHITECTURE & UAE-FIRST TRANSFORMATION

**Document Status:** Phase 0 Architecture Specification (Audit & Target Design Only — No Code/Infrastructure Modified)  
**Target Strategy:** UAE First → GCC / Global Expansion  
**Core Value Proposition:** Protect construction profits, control cash flow, reveal true profitability, and enable construction companies to operate without daily owner dependency.

---

## 1. Executive Vision & Strategic Mandate

**AL BUNYAN (`Bunyan Core System | منصة بنيان`)** currently operates as a bilingual (Arabic RTL / English LTR) Sharjah Municipality construction engineering, 5D BIM, PDF quantity takeoff, GIS plot inspection, municipal permitting, and structural ETABS intelligence workspace.

To evolve into a **commercial-grade Construction Business Intelligence & Autonomous Operations SaaS platform**, AL BUNYAN must bridge the critical divide between **site engineering execution** (currently strong in the codebase) and **corporate financial governance, cash-flow predictability, profit protection, and autonomous decision-making** (currently missing or partial).

### 1.1 Preservation Mandate (Non-Negotiable Constraints)
1. **Do NOT rebuild from scratch:** The existing React 19 + TypeScript + Tailwind + Three.js + Express workspace (`src/App.tsx`, `server.ts`, 14 routes) remains the engineering & presentation shell.
2. **Preserve all 14 existing screens & workflows:** `dashboard`, `executive`, `projects`, `financials`, `documents`, `reports`, `bim3d`, `bim5d`, `structural`, `pdf_studio`, `gis`, `government`, `accounts`, `settings`.
3. **Preserve Arabic RTL / English LTR, dark/light theme, and A4 PDF / Excel export engines.**
4. **Preserve existing Sharjah Municipality 56-project registry, 25-item UAE Rate Library, and Structural Intelligence Phase 1.**
5. **Additive Coexistence:** New SaaS financial and autonomous modules integrate via modular backend domains and non-breaking frontend panels/routes alongside existing views.

---

## 2. Target System Architecture (Modular Monolith)

Per architectural discipline, AL BUNYAN adopts a **Modular Monolith** deployed on **Google Cloud Run**, avoiding premature microservices overhead while preserving clean internal domain boundaries so modules can be tested independently and extracted later only if scale demands.

```
┌──────────────────────────────────────────────────────────────────────────────┐
│                         CLIENT TIER (Browser / PWA / Desktop)                │
│  React 19 + TypeScript + Vite + Tailwind CSS v4 (RTL/LTR, Dark/Light)        │
│  ├── Preserved Engineering Suite (5D BIM, PDF Takeoff, GIS, ETABS, Reports) │
│  ├── New Financial & BI Command Views (Ledger, Profit Guard, 13-Wk Cash)     │
│  └── Firebase Web SDK (Authentication ID Tokens + Legacy Sync Bridge)        │
└───────────────────────────────────┬──────────────────────────────────────────┘
                                    │ HTTPS (TLS 1.3) + Firebase Bearer JWT
                                    │ + X-Tenant-Id Context Header
                                    ▼
┌──────────────────────────────────────────────────────────────────────────────┐
│                APPLICATION TIER (Google Cloud Run — Node.js + Express)       │
│  `server.ts` Modular Monolith (TypeScript)                                   │
│  ├── Middleware: Firebase JWT Verify, Tenant Resolver, RBAC/ABAC, Rate Limit │
│  ├── Module 1: `structural` (Existing Phase 1 + Windows Loopback Agent)      │
│  ├── Module 2: `accounting-core` (CoA, Journals, GL, AR, AP, Bank Rec)       │
│  ├── Module 3: `profit-guard` (Commitments, Actuals, EAC/ETC, Margin Guard)  │
│  ├── Module 4: `cashflow-intel` (13-Week Direct Forecast, Retentions)        │
│  ├── Module 5: `autonomous-ops` (Risk Engine, Owner Dependency, Approvals)   │
│  ├── Module 6: `uae-compliance` (Country Pack: AED, VAT 201, CT, PINT AE)    │
│  ├── Module 7: `ai-advisor` (Gemini API — Source-Grounded Telemetry Tools)   │
│  └── Module 8: `saas-billing` (Tenants, Plans, Metering, Onboarding)         │
└──────────┬─────────────────────────┬────────────────────────┬────────────────┘
           │                         │                        │
           ▼                         ▼                        ▼
┌─────────────────────┐   ┌───────────────────────┐  ┌─────────────────────────┐
│ PostgreSQL (Cloud   │   │ Google Cloud Storage  │  │ External & AI Services  │
│ SQL — System of     │   │ (GCS)                 │  │ - Firebase Auth (IdP)   │
│ Record)             │   │ - Drawings/PDF Blobs  │  │ - Gemini API (Grounded) │
│ - RLS Tenant Guard  │   │ - Tax Invoices / XML  │  │ - UAE ASP (PINT AE)     │
│ - Double-Entry GL   │   │ - Signed URLs (V4)    │  │ - Local ETABS Agent     │
│ - Immutable Audits  │   │ - Immutable Archive   │  │ - Payment Gateway (SaaS)│
└─────────────────────┘   └───────────────────────┘  └─────────────────────────┘
```

### 2.1 Technology Stack Roles & Responsibilities
| Layer | Technology | Role in Target Architecture |
| :--- | :--- | :--- |
| **Frontend UI** | React 19, TypeScript, Tailwind CSS v4, Three.js, `pdfjs-dist`, `xlsx`, `jspdf` | Single bilingual SPA preserving all existing engineering tools plus financial command, approval queues, and AI advisor drawers. |
| **Identity Provider** | Firebase Authentication (`firebase/auth` + `firebase-admin` / JWKS verification) | Federated Google/Email authentication with verified email gate (`email_verified === true`) and custom tenant claims/DB role lookup. |
| **Backend API** | Node.js + TypeScript + Express (`server.ts`) on Google Cloud Run | Stateless request handling, strict server-side accounting invariants, approval state machines, and external integrations. |
| **Financial System of Record** | **PostgreSQL (Cloud SQL)** | ACID transactions, `NUMERIC(18,4)` deterministic monetary math, Row-Level Security (`tenant_id`), double-entry ledger, and immutable audit triggers. |
| **Legacy / Real-Time Engineering Store** | Cloud Firestore (Existing `firebase-applet-config.json`) | Preserved during transitional phases for 5D BIM/Structural snapshot sync and real-time collaborative UI notifications; never used as financial ledger of record. |
| **Object Storage** | Google Cloud Storage (GCS) | Replaces legacy 800KB Firestore chunking (`document_chunks`) for large PDFs, IFCs, vendor invoices, and signed PINT AE XML payloads via short-lived V4 Signed URLs. |
| **AI Intelligence** | Gemini API (`@google/genai` server-side proxy) | Source-grounded executive insights, anomaly narration, and Cost-to-Complete explanations powered exclusively by deterministic PostgreSQL queries (never raw ungrounded guessing). |

---

## 3. Master Feature Classification & 18-Module Matrix

Every feature and business module is strictly classified against the audited codebase:
- **Existing:** Fully implemented and operational in the current codebase.
- **Partial:** UI shell or simplified math exists, but lacks multi-tenant backend persistence, double-entry rigor, or real workflows.
- **Missing:** No implementation exists in frontend, backend, or database.
- **Planned:** Explicitly targeted in Phases 1–7 of the transformation roadmap.

| # | Business Module | Current Status | Codebase Evidence / Gap Summary | Target Architecture Scope (Planned) |
| :--- | :--- | :--- | :--- | :--- |
| **1** | **Executive Command Center** | **Partial** | `DashboardHome.tsx` & `ExecutiveCommandView.tsx` display 4 KPIs, regional donut, contractor load, and `computePortfolioCashflowCurve` (which uses static monthly multipliers `0.08..1.0` rather than real ledger timestamps). | Real-time KPIs backed by PostgreSQL GL, EAC/ETC margin, cash runway, risk score, and Owner Dependency Index alongside preserved Sharjah telemetry. |
| **2** | **Financial Core** | **Partial** | `FinancialSummaryView.tsx` tracks `approvedBudget`, `invoicedAmount`, `paidAmount`, `retentionPercentage`, and `paymentMilestones[]` on `Project` docs without server validation or accounting periods. | Fiscal calendars, multi-entity AED ledgers, locked accounting periods, currency/rounding rules, and server-side financial invariants. |
| **3** | **Double-Entry Accounting** | **Missing** | No Chart of Accounts, no journal headers/lines, no debit/credit validation anywhere in `src/` or `server.ts`. | Balanced (`SUM(debit) == SUM(credit)`) journal engine with automated posting rules from invoices, bills, certificates, and payments. |
| **4** | **General Ledger** | **Missing** | No trial balance, ledger inquiry, fiscal close, or account reconciliation views. | Real-time Trial Balance, Income Statement (P&L), Balance Sheet, and drill-down from GL line to source PDF/certificate/voucher. |
| **5** | **Accounts Receivable (AR)** | **Partial** | `PaymentMilestone` (`status: 'pending' | 'invoiced' | 'paid'`) tracks client progress claims in `Project` without AR aging, customer entity, VAT split, or partial receipt allocation. | Client IPCs (Interim Payment Certificates), tax invoices, retention receivable tracking, advance payment recovery, and AR aging (0–30/61–90/90+). |
| **6** | **Accounts Payable (AP)** | **Missing** | Zero vendor/subcontractor tables, zero purchase orders, zero supplier bills, zero actual cost entry. | Vendors & Subcontractors registry, PO/Subcontract commitments, 3-way match (PO vs GRN/QS Cert vs Bill), subcontractor IPCs, and AP payment batches. |
| **7** | **Profit Guard** | **Missing** | No budget-vs-committed-vs-actual cost tracking or margin erosion alerting (`computePortfolioAlerts` only checks permit expiry, engineer cards, and `invoiced > budget`). | Real-time BOQ/Cost Code budget control, variation order (VO) gating, PO over-commit blocks, and automatic gross-margin erosion alerts before cash leaves. |
| **8** | **Project Profitability** | **Missing** | Current reports show contract revenue/collections (`invoicedAmount`, `paidAmount`) and estimated BOQ (`TakeoffProjectSummary`), NOT earned revenue vs actual job cost. | True WIP, IFRS 15 Percentage-of-Completion (PoC) revenue recognition, Direct + Overhead job costing, Gross/Operating/Net Margin per project & portfolio. |
| **9** | **Cash Flow Intelligence** | **Partial** | `computePortfolioCashflowCurve` simulates a cumulative S-curve using hardcoded monthly weights; no bank balances or outflows exist. | Actual operating cash position, project-level cash burn vs cash collection curves, trapped retention capital analysis, and DSO/DPO metrics. |
| **10** | **13-Week Cash Flow Forecast** | **Missing** | No weekly rolling treasury model exists. | Rolling 13-week direct receipts & disbursements forecast fed by AR IPC due dates, AP maturities, payroll schedules, and retention releases with stress scenarios. |
| **11** | **Cost-to-Complete (CTC) Engine** | **Missing** | `actualProgress` and `plannedProgress` exist on `Project`, but no Earned Value (`EV`, `CPI`, `SPI`), `ETC`, or `EAC` exists. | Monthly QS & accounting Cost-to-Complete engine computing `EAC = Actual Cost + Committed Open + Uncommitted ETC`, flagging unapproved cost overruns. |
| **12** | **Business Risk Intelligence** | **Partial** | `computePortfolioAlerts` flags Sharjah municipal suspensions (8 projects), expired permits, and over-invoiced contracts. | Composite Risk Score per project & company combining schedule slippage, margin fade, concentration risk (client/subcontractor), permit compliance, and cash deficit. |
| **13** | **Owner Dependency Index (ODI)** | **Missing** | No delegation tracking, bottleneck metrics, or owner-intervention telemetry exists. | Quantitative 0–100 index measuring % of approvals, overrides, vendor selections, and payment releases bottlenecked on the company owner, with delegation targets. |
| **14** | **Autonomous Approval Workflows** | **Missing** | Only structural import confirmation (`PREVIEW_READY -> CONFIRMED`) exists in `structural.routes.ts`; no financial/PO/IPC workflows exist. | Configurable rule engine (`amount`, `margin impact`, `budget variance`) routing POs, VOs, and payments to PM/QS/Accountant automatically, escalating exceptions only. |
| **15** | **AI Business Advisor** | **Missing** | `@google/genai` (`^2.4.0`) is listed in `package.json` and `MAJOR_CAPABILITY_SERVER_SIDE_GEMINI_API` is in `metadata.json`, with `GEMINI_API_KEY` in `.env.example`, yet **0 imports or API routes** exist in `src/` or `server.ts`. | Server-side Gemini endpoint grounded via read-only PostgreSQL metric tools & citations, answering cash/profit/risk questions with zero hallucinated numbers. |
| **16** | **SaaS Subscription Management** | **Missing** | No tenant plans, feature gates, seat limits, or billing status exist. | Starter / Professional / Enterprise plan catalog in AED, feature entitlements, active-project & seat metering, trial lifecycle, and billing webhooks. |
| **17** | **Multi-Tenant Architecture** | **Missing** | Current Firestore uses single-user `ownerId == request.auth.uid` (no company workspace sharing); local mode stores client state only; structural API repo is `InMemoryStructuralRepository` (volatile across restarts). | Organization-first `tenant_id` isolation across PostgreSQL (RLS), Cloud Run middleware, and GCS prefixes, supporting multi-user roles within each construction firm. |
| **18** | **UAE Compliance Engine** | **Partial** | `takeoffCalculations.ts` calculates flat 5% VAT on BOQ estimates; Sharjah Municipality portals/permits exist in `GovernmentPortal.tsx` & `seedData.ts`. | Extensible UAE Country Pack: AED fils precision, FTA VAT Return (Form 201) input/output tax codes, UAE Corporate Tax (0%/9%) computation, IFRS schedules, and PINT AE / ASP adapter architecture. |

---

## 4. Preserved Engineering Modules (Existing Foundation)

The transformation preserves and leverages these verified working capabilities as upstream feeders into the financial engine:
1. **56-Project Sharjah Registry & Municipal Portal (`ProjectsModule.tsx`, `GovernmentPortal.tsx`, `seedData.ts`):** Supplies project master attributes, licensing authorities (Sharjah Municipality, SEWA, SZHP, Civil Defense), and municipal hold statuses into Risk Intelligence.
2. **PDF Engineering Studio & Takeoff (`TakeoffModule.tsx`, `takeoffCalculations.ts`, `rateLibrary.ts`):** Supplies calibrated quantities and UAE Rate Library cost baselines into Profit Guard BOQ budgets (`Takeoff -> Baseline Cost Budget`).
3. **3D/5D BIM Studio (`BimViewer3D.tsx`, `Bim5DSimulatorView.tsx`, `BimModelGenerator.ts`):** Supplies WBS phase weights, progress schedules, and parametric element quantities into Earned Value & PoC verification.
4. **Structural Intelligence Phase 1 (`src/modules/structural/*`, `windows-agent/*`):** Supplies verified CSI ETABS v20 concrete/steel structural quantities with provenance tagging (`SOURCE_VERIFIED` vs `DERIVED`).
5. **GIS Plot Explorer (`GisPlotExplorer.tsx`) & Reports/Archive (`ReportsCenterView.tsx`, `DocumentArchiveView.tsx`):** Preserved intact; reports will expand to consume PostgreSQL financial statements while keeping A4 Arabic/English PDF and Excel exports.

---

## 5. UAE-First → Global Expansion Strategy

To avoid over-engineering premature multi-country tax logic while guaranteeing clean global scalability:
1. **Core Engine = Country-Agnostic Accounting & Construction Control:** Double-entry GL, PoC revenue, EAC/ETC, 13-week cash flow, Profit Guard, and Autonomous Approvals have zero hardcoded UAE assumptions.
2. **Country Pack Plugin Interface (`CountryCompliancePack`):**
   - `currencyCode` (default `AED`, 2 decimal fils precision via `NUMERIC(18,4)` internal storage)
   - `taxEngine` (VAT rate matrix, reverse charge, return boxes, corporate tax brackets)
   - `eInvoicingAdapter` (UBL 2.1 / PINT AE for UAE; extensible to ZATCA Phase 2 for KSA, Peppol BIS for EU/UK, etc.)
   - `chartOfAccountsTemplate` (IFRS construction starter CoA with Arabic/English labels)
   - `regulatoryConnectors` (Sharjah Municipality / SEWA initially; extensible to Dubai DDA/DM, Riyadh Balady, etc.)
3. **Phase Ordering:** Deliver commercial-grade depth in **UAE (AED, 5% FTA VAT, 9% Corporate Tax, PINT AE readiness, Sharjah/UAE contractor workflows)** first, then onboard KSA (SAR / ZATCA) and GCC/International packs without altering the core ledger schema.

---

## 6. Explicit Disclosure of Missing Information & External Dependencies

During Phase 0 audit, the following items are confirmed **not present** in the repository and must be supplied or configured before Phase 1–7 implementation:
1. **No PostgreSQL / Cloud SQL instance provisioned yet** (no `DATABASE_URL`, Drizzle/Prisma ORM, or SQL migration runner in `package.json`).
2. **No `firebase-admin` SDK or service account key** (backend currently manually fetches Google public x509 certs in `structural.routes.ts` and has no custom claims management or user-tenant lookup).
3. **No Accredited Service Provider (ASP) contract or UAE MoF PINT AE sandbox credentials** (required in Phase 4 before claiming any e-invoicing readiness).
4. **No payment gateway integration** (e.g., Stripe UAE / Network International / Telr) for SaaS subscription billing.
5. **No bank feed / Open Finance (UAE Nebras / Lean) API credentials** (bank reconciliation will initially support CSV/OFX/MT940 statement upload before live API feeds).
6. **Gemini API runtime wiring missing** (`GEMINI_API_KEY` is declared in `.env.example` and `@google/genai` is installed in `package.json`, but no server route or prompt contract exists).
