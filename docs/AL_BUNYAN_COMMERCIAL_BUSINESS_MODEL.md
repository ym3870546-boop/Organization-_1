# AL BUNYAN — COMMERCIAL BUSINESS MODEL & SAAS ARCHITECTURE

**Status:** Phase 0 Commercial Strategy & Metering Specification  
**Important Financial Honesty Notice:**  
AL BUNYAN currently has **zero commercial SaaS billing code and zero live paying customer telemetry**. All unit-economic benchmarks, break-even scenarios, and example P&L figures in Sections 5–7 are **strictly hypothetical planning models (`[ILLUSTRATIVE MODEL — NOT ACTUAL BUSINESS RESULTS]`)** designed to structure financial governance, NOT historical performance claims.

---

## 1. SaaS Subscription & Entitlement Architecture

In the target modular monolith (`src/modules/saas-billing`), every `tenant` holds a `tenant_subscriptions` record evaluated by middleware (`requireEntitlement(featureKey)`) and usage counters:

- **Entitlement Gates:** Boolean flags (`enable_gl`, `enable_profit_guard`, `enable_13wk_cash`, `enable_pint_ae`, `enable_autonomous_approvals`, `enable_ai_advisor`, `enable_etabs_bridge`).
- **Metered Quotas:** `max_active_projects`, `max_users`, `max_gcs_storage_gb`, `ai_queries_per_month`.
- **Billing States:** `TRIALING (14 days)` → `ACTIVE` → `PAST_DUE (7-day grace, read-only warning)` → `SUSPENDED (read-only archive export preserved, mutations blocked)` → `CANCELLED`.
- **Annual Prepay Incentive:** Annual billing (`2 months free` / ~16.7% discount) improves upfront SaaS cash collection and lowers early churn.

---

## 2. Proposed Commercial Packaging (UAE-First Tier Matrix in AED)

| Dimension | **Starter** (Small Contractors / Fit-Out) | **Professional** (Mid-Market Builders & Consultants) | **Enterprise** (Multi-Project Developers & Group Contractors) |
| :--- | :--- | :--- | :--- |
| **Target Customer** | 1–5 concurrent villa/fit-out sites; owner transitioning off spreadsheets | 5–25 active Sharjah/UAE sites needing Profit Guard, 13-Wk Cash & PoC | 25+ sites or multi-entity groups needing Autonomous Ops & Custom ERP/ASP SLA |
| **Proposed List Price (AED)** *(Hypothetical Target)* | **AED 1,490 / month** (or AED 14,900/yr) | **AED 4,490 / month** (or AED 44,900/yr) | **AED 11,500+ / month** (Custom Annual Contract) |
| **Active Projects Included** | Up to 5 active projects | Up to 25 active projects | Unlimited active projects |
| **Team Seats Included** | Up to 5 users | Up to 20 users | Unlimited / Custom SSO seats |
| **GCS Document Storage** | 25 GB | 200 GB | 1 TB+ (CMEK optional) |
| **Engineering Suite (Preserved)** | 5D BIM, PDF Takeoff, GIS, Reports | All + ETABS Structural Bridge | All + Multi-Office Structural Archive |
| **Financial Core & Accounting** | AR/AP, Double-Entry GL, Bank Rec | Full IFRS 15 PoC, Retentions, Multi-Project P&L | Multi-Entity Consolidation & Eliminations |
| **Profit Guard & Cash Flow** | Basic Budget vs Actual Alerts | Full Profit Guard + Cost-to-Complete + 13-Wk Cash | Portfolio Risk Stress Modeling + Custom Thresholds |
| **UAE Compliance Pack** | AED + 5% VAT Form 201 Export | VAT + Corporate Tax + PINT AE (ASP Add-on/Included) | Multi-TRN Tax Group + Dedicated 7-Yr WORM Lock |
| **Autonomous Ops & AI** | Standard Email Alerts | Configurable Approval Matrix + ODI + AI Advisor (500 queries/mo) | Full Autonomous Workflows + Unlimited Grounded AI + Dedicated Support |

*(Additional Project Packs / Extra Seats / ASP e-Invoice Volume Bundles billed as metered add-ons.)*

---

## 3. Customer Onboarding & Time-to-Value Funnel

Construction ERPs fail when onboarding takes 6 months. AL BUNYAN targets **< 72 hours to First Value**:
1. **Hour 0–1 (Self-Serve / Guided Setup):** Create Tenant → Select UAE Country Pack (`AE`) → Enter Trade License & optional 15-digit TRN → Load UAE IFRS Construction Chart of Accounts.
2. **Hour 1–4 (Historical Baseline Import):** Import existing active projects + Trial Balance opening balances (`opening_balances_journal`) + Upload active BOQs via PDF Studio or Excel.
3. **Day 1–2 (Live Control Activation):** Connect bank statement CSV/MT940 → Enter open AR IPCs, open AP vendor bills, and retention balances → System instantly generates **First 13-Week Cash Flow Forecast** and **Project Margin Baseline**.
4. **Day 3–14 (Delegation & Profit Guard):** Configure PO approval thresholds by Project Director/QS (`ODI Baseline Measurement`) and enable weekly Owner Executive Briefings.

---

## 4. SaaS Unit Economics & Retention Metrics (Exact Formulas)

All SaaS metrics are computed deterministically from `tenant_subscriptions` + internal company GL:

- **Monthly Recurring Revenue ($MRR$):**
  $$MRR = \sum_{s \in \text{Active Paid Subs}} \left(\text{Monthly Equivalent Fee}_s + \text{Recurring Add-ons}_s\right)$$
- **Annual Recurring Revenue ($ARR$):**
  $$ARR = MRR \times 12$$
- **Customer Acquisition Cost ($CAC$):**
  $$CAC = \frac{\text{Sales & Marketing Expenses}_{t-1}}{\text{New Paying Tenants Acquired}_t}$$
- **Logo Churn Rate (Monthly):**
  $$\text{Logo Churn \%} = \frac{\text{Cancelled Paid Tenants in Month}}{\text{Start-of-Month Paid Tenants}} \times 100$$
- **Gross Revenue Retention ($GRR$) & Net Revenue Retention ($NRR$):**
  $$GRR = \frac{MRR_{\text{start}} - MRR_{\text{churn}} - MRR_{\text{contraction}}}{MRR_{\text{start}}}, \qquad NRR = \frac{MRR_{\text{start}} - MRR_{\text{churn}} - MRR_{\text{contraction}} + MRR_{\text{expansion}}}{MRR_{\text{start}}}$$
- **SaaS Gross Margin ($GM_{\text{SaaS}}$):**
  $$GM_{\text{SaaS}} = \frac{\text{Subscription Revenue} - \text{COGS}_{\text{SaaS}}}{\text{Subscription Revenue}} \times 100$$
  *(Where $\text{COGS}_{\text{SaaS}}$ = Cloud Run compute + Cloud SQL + GCS + Gemini API inference + ASP per-invoice fees + Customer Onboarding/Support labor.)*
- **Customer Lifetime Value ($LTV$) & $LTV:CAC$:**
  $$LTV = \frac{ARPA \times GM_{\text{SaaS}}}{\text{Monthly Revenue Churn Rate}}, \qquad \text{CAC Payback (Months)} = \frac{CAC}{ARPA \times GM_{\text{SaaS}}}$$

---

## 5. Break-Even Model Formula & Illustrative Framework

### 5.1 Break-Even Formula
Let $F$ = Monthly Fixed Operating Overhead (Engineering R&D, G&A, Sales Fixed Payroll, Office), $ARPA$ = Blended Average Revenue Per Account/Month, and $V$ = Variable Monthly COGS per Tenant (Cloud/SQL/AI/ASP pass-through):
$$\text{Break-Even Paying Tenants } (N^*) = \left\lceil \frac{F}{ARPA - V} \right\rceil$$

### 5.2 Illustrative Planning Scenario (`[HYPOTHETICAL MODEL — NOT ACTUAL DATA]`)
Assuming for architectural capacity planning only:
- Blended $ARPA = \text{AED } 4{,}200/\text{mo}$ (mix of Starter, Pro, and Enterprise)
- Variable Cloud + Gemini AI + ASP COGS $V \approx \text{AED } 380/\text{tenant/mo}$ ($\sim 91\%$ Gross Margin at steady state; **unverified assumption**)
- Contribution Margin per Tenant $= \text{AED } 3{,}820/\text{mo}$
- **Hypothetical Lean Fixed Burn** $F = \text{AED } 135{,}000/\text{mo}$ $\rightarrow$ $N^* = \lceil 135{,}000 / 3{,}820 \rceil = \mathbf{36\text{ paying construction firms}}$ ($\approx \text{AED } 151{,}200\text{ MRR}$ / $\text{AED } 1.81\text{M ARR}$).

*(Actual infrastructure spend, ASP transaction fees, and sales cycle length in the UAE construction sector must be measured empirically during Phase 7 beta before committing capital.)*

---

## 6. AL BUNYAN Operating Company P&L Structure (Monthly Management Reporting)

AL BUNYAN Inc. (the SaaS vendor itself) manages its own corporate health using this IFRS SaaS P&L structure:

1. **Revenue:** Subscription MRR (Starter / Pro / Enterprise) + Onboarding/Implementation Fees + ASP/AI Usage Overages.
2. **Cost of Goods Sold (COGS):** GCP Cloud Run / Cloud SQL / GCS Hosting + Gemini Token Costs + Accredited Service Provider API Fees + Implementation/Support Salaries.
3. **Gross Profit & Gross Margin %:** Target benchmark $\ge 75\%\text{–}85\%$ for mature SaaS.
4. **Operating Expenses (OpEx):**
   - Research & Development (Product, Structural, Financial & Compliance Engineering)
   - Sales & Marketing (UAE Construction Trade Associations, Channel Partners, Paid Acquisition)
   - General & Administrative (UAE Freezone/Mainland Licensing, Legal, Audit, Finance)
5. **EBITDA / Operating Profit**
6. **UAE Corporate Tax Provision (0% / 9%) & Net Income.**
