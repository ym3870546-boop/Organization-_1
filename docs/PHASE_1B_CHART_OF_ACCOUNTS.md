# AL BUNYAN — Phase 1B Chart of Accounts Specification

**Standard:** UAE IFRS Construction Chart of Accounts (`uaeStandardCoa.ts`)  
**Currency:** AED (`currency_code = 'AED'`, `NUMERIC(18,4)` precision)  
**Opening Balance Rule:** Zero fabricated opening balances. All initialized accounts begin with `0.0000` ledger activity until authorized transactions or verified opening journals are explicitly posted by an accounting user.

---

## 1. Configurable Account Types & Normal Balances

| `account_type` | Financial Statement Classification | Default `normal_balance` | Running Balance Formula (`GET /ledger`) |
| :--- | :--- | :--- | :--- |
| `ASSET` | Statement of Financial Position (Assets) | `DEBIT` | `previous + (debit - credit)` |
| `LIABILITY` | Statement of Financial Position (Liabilities) | `CREDIT` | `previous + (credit - debit)` |
| `EQUITY` | Statement of Financial Position (Equity) | `CREDIT` | `previous + (credit - debit)` |
| `REVENUE` | Statement of Profit or Loss (Revenue) | `CREDIT` | `previous + (credit - debit)` |
| `COGS` | Direct Construction Project Costs | `DEBIT` | `previous + (debit - credit)` |
| `OPEX` | Head Office Operating Expenses | `DEBIT` | `previous + (debit - credit)` |
| `FINANCE_TAX` | Bank Facilities, Finance Cost & Corporate Tax | `DEBIT` | `previous + (debit - credit)` |

---

## 2. Standard UAE Construction Chart of Accounts (43 Seeded Accounts)

Initialized per tenant via `POST /api/v1/accounting/coa/initialize-uae` (idempotent `ON CONFLICT (tenant_id, account_code) DO NOTHING`). Control accounts (`is_control = true`) cannot be deactivated via `PATCH /coa/:accountId`.

| Code | Arabic Name (`name_ar`) | English Name (`name_en`) | Type | Normal | Control |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `1010` | النقدية في الصندوق | Cash on Hand | `ASSET` | `DEBIT` | No |
| `1020` | حسابات البنوك التشغيلية (درهم) | Operating Bank Accounts (AED) | `ASSET` | `DEBIT` | Yes |
| `1030` | ودائع الضمان والاعتمادات البنكية | Escrow & Guarantee Margin Deposits | `ASSET` | `DEBIT` | No |
| `1100` | الذمم المدينة — العملاء | Accounts Receivable — Clients | `ASSET` | `DEBIT` | Yes |
| `1110` | محتجزات الضمان المدينة — قصيرة الأجل | Retention Receivable — Current | `ASSET` | `DEBIT` | Yes |
| `1115` | محتجزات الضمان المدينة — طويلة الأجل | Retention Receivable — Non-Current | `ASSET` | `DEBIT` | Yes |
| `1120` | أصول العقود — أعمال تحت التنفيذ غير مفوترة | Contract Asset (Unbilled WIP) | `ASSET` | `DEBIT` | Yes |
| `1130` | دفعات مقدمة للموردين والمقاولين | Advances Paid to Subcontractors & Suppliers | `ASSET` | `DEBIT` | No |
| `1140` | ضريبة المدخلات القابلة للاسترداد | Input VAT Recoverable | `ASSET` | `DEBIT` | Yes |
| `1200` | مخزون المواد بالمواقع | Site Materials Inventory | `ASSET` | `DEBIT` | No |
| `1500` | الآلات والمعدات الإنشائية | Plant, Machinery & Equipment | `ASSET` | `DEBIT` | No |
| `2010` | الذمم الدائنة — الموردون والمقاولون | Accounts Payable — Vendors & Subcontractors | `LIABILITY` | `CREDIT` | Yes |
| `2020` | محتجزات ضمان مقاولي الباطن الدائنة | Subcontractor Retention Payable | `LIABILITY` | `CREDIT` | Yes |
| `2030` | مصاريف مشاريع مستحقة | Accrued Project Costs | `LIABILITY` | `CREDIT` | No |
| `2100` | دفعات مقدمة من العملاء | Client Advance Payments Received | `LIABILITY` | `CREDIT` | Yes |
| `2110` | التزامات العقود — فواتير زائدة عن الإنجاز | Contract Liability (Overbillings) | `LIABILITY` | `CREDIT` | Yes |
| `2200` | ضريبة المخرجات المستحقة | Output VAT Payable | `LIABILITY` | `CREDIT` | Yes |
| `2210` | صافي ضريبة القيمة المضافة المستحقة | Net VAT Payable / Clearing | `LIABILITY` | `CREDIT` | Yes |
| `2250` | مخصص ضريبة الشركات الإماراتية | UAE Corporate Tax Provision Payable | `LIABILITY` | `CREDIT` | Yes |
| `2300` | مخصص مكافأة نهاية الخدمة | End-of-Service Benefits Provision | `LIABILITY` | `CREDIT` | No |
| `2400` | تسهيلات وتمويل المشاريع | Project Performance Loans & Facilities | `LIABILITY` | `CREDIT` | No |
| `3010` | رأس المال | Share Capital | `EQUITY` | `CREDIT` | No |
| `3020` | الاحتياطي القانوني | Statutory Reserve | `EQUITY` | `CREDIT` | No |
| `3100` | الأرباح المبقاة | Retained Earnings | `EQUITY` | `CREDIT` | No |
| `3200` | جاري الشركاء / المسحوبات | Owner Current Account / Drawings | `EQUITY` | `CREDIT` | No |
| `4010` | إيرادات عقود المقاولات | Construction Contract Revenue | `REVENUE` | `CREDIT` | No |
| `4020` | إيرادات الأوامر التغييرية المعتمدة | Approved Variation Order Revenue | `REVENUE` | `CREDIT` | No |
| `4030` | إيرادات الاستشارات والخدمات الهندسية | Engineering & Consultancy Fee Revenue | `REVENUE` | `CREDIT` | No |
| `5010` | تكلفة المواد المباشرة للمشاريع | Direct Project Materials | `COGS` | `DEBIT` | No |
| `5020` | أجور العمالة الميدانية المباشرة | Direct Site Labor & EOSB Allocation | `COGS` | `DEBIT` | No |
| `5030` | أعمال مقاولي الباطن | Subcontractor Works | `COGS` | `DEBIT` | No |
| `5040` | استئجار المعدات والوقود | Equipment Hire & Fuel | `COGS` | `DEBIT` | No |
| `5050` | المصاريف التمهيدية وتجهيز الموقع | Site Overheads & Preliminaries | `COGS` | `DEBIT` | No |
| `5090` | مخصص خسائر العقود المتوقعة (IAS 37) | Provision for Onerous Contracts | `COGS` | `DEBIT` | No |
| `6010` | رواتب الإدارة والمكتب الرئيسي | Head Office Salaries & EOSB | `OPEX` | `DEBIT` | No |
| `6020` | إيجار ومرافق المكتب الرئيسي | Office Rent & Utilities | `OPEX` | `DEBIT` | No |
| `6030` | أنظمة BIM وتقنية المعلومات | Software, BIM & IT | `OPEX` | `DEBIT` | No |
| `6040` | الأتعاب المهنية والتدقيق | Professional & Audit Fees | `OPEX` | `DEBIT` | No |
| `6050` | تطوير الأعمال والمناقصات | Business Development & Tendering | `OPEX` | `DEBIT` | No |
| `6090` | الإهلاك والاستهلاك | Depreciation & Amortization | `OPEX` | `DEBIT` | No |
| `7010` | رسوم البنوك وخطابات الضمان | Bank Charges & LC/LG Facility Fees | `FINANCE_TAX` | `DEBIT` | No |
| `7020` | مصروفات التمويل والفوائد | Finance & Interest Expense | `FINANCE_TAX` | `DEBIT` | No |
| `7900` | مصروف ضريبة الشركات | Corporate Tax Expense | `FINANCE_TAX` | `DEBIT` | No |

---

## 3. Custom Tenant Sub-Accounts & Safeguards
- Tenants may add custom accounts via `POST /api/v1/accounting/coa` linking optionally to a same-tenant `parentAccountId` enforced by composite foreign key `fk_coa_parent_same_tenant (parent_account_id, tenant_id)`.
- Deactivated accounts (`is_active = false`) retain all historical GL postings and Trial Balance integrity while blocking any new `DRAFT` creation, draft edits, or `POST` execution referencing them.
