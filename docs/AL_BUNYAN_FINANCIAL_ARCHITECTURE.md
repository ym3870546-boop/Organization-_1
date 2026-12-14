# AL BUNYAN — FINANCIAL ARCHITECTURE & ACCOUNTING SPECIFICATION

**Status:** Phase 0 Target Specification (Do Not Implement Yet)  
**Primary Currency:** AED (United Arab Emirates Dirham, 2 decimal places / 100 fils; stored internally as `NUMERIC(18,4)` to prevent intermediate rounding drift)  
**Accounting Basis:** Accrual Accounting under **IFRS** (specifically **IFRS 15** Revenue from Contracts with Customers, **IAS 2/11 legacy PoC alignment**, **IAS 37** Provisions, **IAS 12** UAE Corporate Tax)

---

## 1. Core Financial Integrity Principles

1. **PostgreSQL as Single Source of Financial Truth:** All monetary balances are derived exclusively from posted, balanced double-entry journal lines (`journal_lines`). Summary counters on `projects` (`invoicedAmount`, `paidAmount`, etc.) become derived/cached projections, never manually editable truths.
2. **No Floating-Point Money:** All server-side and SQL monetary arithmetic uses exact decimal math (`NUMERIC(18,4)` in PostgreSQL, integer fils or arbitrary-precision decimal library such as `decimal.js` in Node.js), rounded to `0.01 AED` (`ROUND_HALF_UP`) only on statutory invoice/tax presentation lines.
3. **Immutability After Posting:** Posted journal entries cannot be `UPDATE`d or `DELETE`d. Corrections require a linked **Reversal Journal Entry** (contra entry) preserving a complete audit trail.
4. **Fiscal Period Gating:** Transactions cannot post to `CLOSED` or `LOCKED` accounting periods.
5. **Separation of Financial States:** Every construction project tracks **Contract Value**, **BOQ Baseline Budget**, **Committed Cost (POs + Subcontracts)**, **Actual Incurred Cost**, **Cost-to-Complete (ETC)**, **Earned Revenue (PoC)**, **Certified Billed (AR)**, and **Cash Received/Paid** distinctly.

---

## 2. Standard UAE Construction Chart of Accounts (CoA)

Every tenant initializes from an IFRS-aligned UAE Construction CoA template (customizable with sub-accounts, locked core control flags `is_control_account = true`):

| Code Range | Account Class | Normal Balance | Key Construction Sub-Accounts (AED) |
| :--- | :--- | :--- | :--- |
| **1000–1999** | **Assets** | Debit | `1010` Cash on Hand; `1020` Operating Bank Accounts (AED); `1030` Escrow / Guarantee Margin Deposits; `1100` Accounts Receivable — Clients (Control); `1110` Retention Receivable — Current (<12m); `1115` Retention Receivable — Non-Current (>12m); `1120` **Contract Asset (Unbilled Work-in-Progress / Accrued Revenue)**; `1130` Advances Paid to Subcontractors/Suppliers; `1140` Input VAT Recoverable (FTA Box 9/10); `1200` Site Materials Inventory; `1500` Plant, Machinery & Equipment (Net). |
| **2000–2999** | **Liabilities** | Credit | `2010` Accounts Payable — Vendors & Subcontractors (Control); `2020` Subcontractor Retention Payable (Held 5%–10%); `2030` Accrued Project Costs (GRNI / Unbilled Subcontractor Work); `2100` Client Advance Payments Received (Unearned Deposit); `2110` **Contract Liability (Billings in Excess of Cost / Overbilling)**; `2200` Output VAT Payable (FTA Box 1); `2210` Net VAT Payable / Clearing; `2250` UAE Corporate Tax Provision Payable; `2300` End-of-Service Benefits (EOSB — UAE Labour Law Provision); `2400` Project Performance Loans / Facilities. |
| **3000–3999** | **Equity** | Credit | `3010` Share Capital; `3020` Statutory Reserve; `3100` Retained Earnings; `3200` Owner Current Account / Drawings. |
| **4000–4999** | **Revenue** | Credit | `4010` Construction Contract Revenue (Certified & Accrued PoC); `4020` Approved Variation Order (VO) Revenue; `4030` Engineering / Consultancy Fee Revenue. |
| **5000–5999** | **Direct Project Costs (COGS)** | Debit | `5010` Direct Materials (Concrete, Rebar, Blockwork, MEP); `5020` Direct Site Labor & EOSB Allocation; `5030` Subcontractor Works; `5040` Equipment Hire & Fuel; `5050` Site Overheads & Preliminaries (Permits, SEWA temp, Insurance, Site Staff); `5090` Provision for Onerous / Loss-Making Contracts (IAS 37). |
| **6000–6999** | **Operating Expenses (G&A)** | Debit | `6010` Head Office Salaries & EOSB; `6020` Office Rent & Utilities; `6030` Software, BIM & IT; `6040` Professional & Audit Fees; `6050` Business Development & Tendering; `6090` Depreciation & Amortization. |
| **7000–7999** | **Finance & Tax** | Debit/Credit | `7010` Bank Charges & LC/LG Facility Fees; `7020` Interest Expense; `7900` UAE Corporate Tax Expense (9% statutory bracket). |

---

## 3. Double-Entry Journal Posting Engine & Automated Templates

### 3.1 Core Balance Invariant
For every `journal_entry` $e$ before status transitions from `DRAFT` to `POSTED`:
$$\sum_{l \in L(e)} \text{debit\_aed}(l) = \sum_{l \in L(e)} \text{credit\_aed}(l) > 0$$
Enforced both in application service (`AccountingService.postJournal`) AND via PostgreSQL `CONSTRAINT TRIGGER` (`DEFERRABLE INITIALLY DEFERRED`) verifying `SUM(debit) = SUM(credit)` at transaction commit.

### 3.2 Canonical Construction Accounting Flows

#### A. Client Interim Payment Certificate (IPC) / Progress Billing (with 10% Retention, 10% Advance Recovery, 5% UAE VAT)
Given Gross Work Certified $G$, Advance Recovery $A = 0.10 G$, Retention Held $R = 0.10 G$:
- Taxable Supply (Net Certified before VAT, note UAE FTA rules require VAT on certified taxable value upon tax point/invoice issue): Let Taxable Value $T = G - A - R$ (or gross $G - A$ depending on contractual retention tax point under UAE VAT Executive Regulation Art. 25/26 — configurable per contract tax-point setting, default **taxable upon certification net of advance recovery or upon retention release**; see Compliance Matrix §2.3). Assuming standard net invoice taxable amount $T$:
  - `DR 1100 Accounts Receivable (Client)` = $T + \text{VAT}(T)$
  - `DR 1110 Retention Receivable` = $R$
  - `DR 2100 Client Advance Liability` = $A$
  - `CR 4010/2110 Unbilled/Billed Contract Billing Clearing` = $G$
  - `CR 2200 Output VAT Payable (5%)` = $0.05 \times T$

#### B. Client Cash Receipt
- `DR 1020 Bank Account (AED)` = $\text{Cash Received}$
- `CR 1100 Accounts Receivable (Client)` = $\text{Cash Received}$

#### C. Subcontractor Progress Certificate (AP + Retention Payable + Recoverable Input VAT)
Given Subcontractor Gross Certified $S$, Retention Withheld $R_s$, Taxable Net $T_s = S - R_s$:
- `DR 5030 Direct Cost — Subcontractor Works` = $S$ (tagged with `project_id` + `cost_code_id`)
- `DR 1140 Input VAT Recoverable (5%)` = $0.05 \times T_s$ (when valid Tax Invoice with TRN attached)
- `CR 2010 Accounts Payable — Subcontractor` = $T_s + 0.05 \times T_s$
- `CR 2020 Subcontractor Retention Payable` = $R_s$

#### D. Subcontractor Payment
- `DR 2010 Accounts Payable — Subcontractor` = $\text{Paid Amount}$
- `CR 1020 Bank Account (AED)` = $\text{Paid Amount}$

#### E. Month-End Accrual (Unbilled Supplier Cost / GRNI)
- `DR 5010/5030 Direct Project Cost` = $\text{Accrued Estimate}$
- `CR 2030 Accrued Project Costs` = $\text{Accrued Estimate}$ *(Auto-reverses on Day 1 of next open month)*

---

## 4. Accrual Accounting, Revenue Recognition (IFRS 15) & Cost Formulas

Every formula below is deterministic and independently unit-testable.

### 4.1 Budget, Commitment, Actual, and Cost-to-Complete (CTC)
For project $p$ and cost code $c$:
- **Revised Contract Value ($RCV_p$):**
  $$RCV_p = \text{Original Contract Sum}_p + \sum \text{Approved Client VOs}_p$$
  *(Unapproved/pending VOs are tracked separately as pipeline upside and NEVER included in $RCV_p$.)*
- **Current Approved Cost Budget ($BAC_p$ — Budget at Completion):**
  $$BAC_p = \text{Initial Baseline BOQ Cost}_p + \sum \text{Approved Budget Revisions}_p$$
- **Actual Incurred Cost ($AC_p$):**
  $$AC_p = \sum_{l \in \text{Posted GL } 5000..5999(p)} (\text{debit}(l) - \text{credit}(l))$$
- **Open Committed Cost ($OC_p$):**
  $$OC_p = \sum_{po \in \text{Approved POs/Subcontracts}(p)} \max(0, \text{Committed Net}_p - \text{Billed/Accrued Against PO}_p)$$
- **Estimated Cost to Complete ($ETC_p$):**
  - Default Baseline Method: $ETC_p = \max(0, BAC_p - AC_p - OC_p)$
  - Manual QS Override (with audit reason): $ETC_p = OC_p + \text{QS Uncommitted Forecast}_p$
- **Estimate at Completion ($EAC_p$):**
  $$EAC_p = AC_p + OC_p + \text{Uncommitted } ETC_p$$
- **Projected Cost Variance ($CV_p$):**
  $$CV_p = BAC_p - EAC_p \quad (< 0 \text{ triggers Profit Guard Cost Overrun Alert})$$

### 4.2 IFRS 15 Percentage-of-Completion (PoC) Revenue Recognition
For cost-input PoC contracts (standard UAE contracting):
1. **Completion Percentage ($PoC_p$):**
   $$PoC_p = \min\left(1.0,\ \frac{AC_p}{\max(0.01,\ EAC_p)}\right)$$
   *(Excludes uninstalled stockpiled site materials unless customer controls them per IFRS 15.B19.)*
2. **Cumulative Earned Revenue ($ER_p$):**
   $$ER_p = RCV_p \times PoC_p$$
3. **Period Earned Revenue ($\Delta ER_{p,t}$):**
   $$\Delta ER_{p,t} = ER_{p,t} - ER_{p,t-1}$$
4. **Overbilling vs Underbilling (WIP Balance Sheet Position):**
   $$\text{Contract Position}_p = ER_p - \text{Cumulative Gross Certified Billed}_p$$
   - If $> 0$: **Contract Asset (Unbilled WIP — Account `1120`)**
   - If $< 0$: **Contract Liability (Overbilled / Deferred Revenue — Account `2110`)**
5. **Onerous Contract Loss Provision (IAS 37):**
   If $EAC_p > RCV_p$, the **entire expected loss** $(EAC_p - RCV_p)$ is recognized immediately as a cost charge (`DR 5090 / CR Provision`) regardless of $PoC_p$.

### 4.3 Profitability Ladder (Project & Company P&L)
- **Gross Profit ($GP$):**
  $$GP = \text{Earned Revenue (4000s)} - \text{Direct Project Costs (5000s)}$$
  $$\text{Gross Margin \%} = \frac{GP}{\max(0.01,\ \text{Revenue})} \times 100$$
- **Operating Profit / EBIT ($OP$):**
  $$OP = GP - \text{General & Administrative Expenses (6000s)}$$
- **Net Profit Before Tax ($NPBT$):**
  $$NPBT = OP - \text{Net Finance Costs (7010–7020)}$$
- **Net Profit After UAE Corporate Tax ($NPAT$):**
  $$NPAT = NPBT - \text{UAE Corporate Tax Provision (7900)}$$

---

## 5. Retentions, VAT, Corporate Tax & Bank Reconciliation

### 5.1 Retentions Math (Receivable & Payable)
For each certificate $k$:
- $\text{Retention Deducted}_k = \min\left(\text{Retention Cap} - \text{Prior Retention Held},\ G_k \times r\%\right)$
- $\text{Retention Balance Held} = \sum \text{Retention Deducted} - \sum \text{Retention Released (TOC 50\% + DLP Final 50\%)}$
- Separates **Client Retention Receivable (`1110`/`1115`)** from **Subcontractor Retention Payable (`2020`)** so trapped working capital is never misclassified as available cash.

### 5.2 UAE VAT Formula (5% Standard / 0% / Exempt)
- $\text{Output VAT} = \sum (\text{Taxable Supply Net} \times \text{Rate}_i)$ where $\text{Rate}_i \in \{0.05, 0.00\}$
- $\text{Input VAT Recoverable} = \sum (\text{Eligible Supplier Tax Invoice Net} \times 0.05)$ *(Blocked expenses such as non-work motor vehicles/entertainment marked `is_recoverable = false`)*
- $\text{Net VAT Payable (Refundable)} = \text{Output VAT} - \text{Input VAT Recoverable}$

### 5.3 UAE Corporate Tax Formula (Federal Decree-Law No. 47 of 2022)
On annual `Taxable Income` $TI$ (accounting $NPBT$ + permanent non-deductible add-backs such as fines/50% entertainment):
$$\text{CT Liability} = \begin{cases} 0 & \text{if } TI \le 375{,}000\ \text{AED (or valid Small Business Relief election)} \\ (TI - 375{,}000) \times 0.09 & \text{if } TI > 375{,}000\ \text{AED} \end{cases}$$
*(Monthly P&L records accrued monthly provision proportional to YTD $TI$ above the AED 375,000 annual threshold.)*

### 5.4 Bank Reconciliation Engine
- Statement lines imported (`statement_date`, `bank_ref`, `description`, `amount_aed`, `balance_aed`).
- Matching state machine: `UNMATCHED -> AUTO_MATCHED -> CONFIRMED_RECONCILED`.
- Reconciliation Proof Invariant:
  $$\text{Bank Statement Ending Balance} + \text{Deposits in Transit} - \text{Unpresented Cheques/Transfers} = \text{GL Bank Account Balance (1020)}$$

---

## 6. 13-Week Cash Flow Intelligence Formulas

Rolling weekly buckets $w \in \{1..13\}$ starting next Monday:
- **Opening Cash ($C_0$):** Sum of reconciled GL `1020` bank balances across tenant operating accounts.
- **Weekly Cash Inflows ($I_w$):**
  1. Confirmed AR Invoices (`due_date` adjusted by client historical DSO lag)
  2. Scheduled Certification Milestones expected to clear within collection delay
  3. Scheduled Client Retention Releases (TOC/DLP dates)
- **Weekly Cash Outflows ($O_w$):**
  1. Approved AP Vendor Bills & Subcontractor IPCs due in week $w$
  2. Payroll, WPS (Wage Protection System) & fixed G&A overhead schedules
  3. Committed PO deliveries with payment terms landing in week $w$
  4. Statutory FTA VAT quarterly settlement & Corporate Tax due dates
- **Weekly Net Cash Flow & Ending Cash:**
  $$NCF_w = I_w - O_w, \qquad C_w = C_{w-1} + NCF_w$$
- **Liquidity Runway & Stress Modes:**
  - *Base Case:* 100% expected inflows on forecast dates.
  - *Stress Case (UAE Construction Delay Scenario):* Client receipts delayed `+30 days` (4 weeks), outflows fixed $\rightarrow$ highlights exact **Cash Crunch Week** where $C_w < \text{Minimum Payroll Buffer}$.

---

## 7. Profit Guard & Owner Dependency Index (ODI) Formulas

### 7.1 Profit Guard Rules
1. **PO Commitment Gate:** Block or require escalation when `AC_c + OC_c + New_PO_c > BAC_c`.
2. **Margin Erosion Alert:** Trigger `WARNING` if projected `Gross Margin %` drops $\ge 2.0\text{ pp}$ below Tender Margin, and `CRITICAL` if drop $\ge 5.0\text{ pp}$ or project $EAC_p > RCV_p$.
3. **Unbilled WIP Lag Alert:** Trigger if $\text{Contract Asset (1120)} > 15\%$ of $RCV_p$ (work performed but engineer/consultant failing to certify IPCs on time).

### 7.2 Owner Dependency Index (ODI: 0 = Fully Autonomous, 100 = Totally Owner-Dependent)
Computed over rolling 90-day operational events:
$$\text{ODI} = 100 \times \left(0.35 \cdot R_{\text{approve}} + 0.25 \cdot R_{\text{override}} + 0.20 \cdot R_{\text{payment}} + 0.20 \cdot S_{\text{latency}}\right)$$
Where:
- $R_{\text{approve}}$ = Share of routine POs/VOs/Bills within delegated thresholds still approved directly by `owner` role.
- $R_{\text{override}}$ = Share of policy overrides executed manually by owner instead of rule workflow.
- $R_{\text{payment}}$ = Share of bank payment batches requiring manual owner sign-off below threshold.
- $S_{\text{latency}} = \min(1,\ \frac{\text{Median Approval Delay in Hours attributable to Owner}}{72\text{ hours}})$.

---

## 8. Immutable Financial Audit Trail

Every state change in `journal_entries`, `invoices`, `vendor_bills`, `purchase_orders`, `approval_requests`, and `bank_reconciliations` writes an append-only row in `audit_logs` capturing `tenant_id`, `actor_user_id`, `actor_role`, `entity_type`, `entity_id`, `action`, `before_hash`, `after_state` (JSONB), `ip_address`, and `created_at` (`NOW()`), protected against `UPDATE`/`DELETE` by database trigger.
