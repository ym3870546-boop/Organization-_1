# AL BUNYAN — UAE-FIRST COMPLIANCE MATRIX & COUNTRY PACK ARCHITECTURE

**Status:** Phase 0 Compliance Design Specification  
**Important Legal & Regulatory Disclaimer:**  
AL BUNYAN **does NOT claim** Federal Tax Authority (FTA) accreditation, Ministry of Finance (MoF) Accredited Service Provider (ASP) certification, or UAE statutory tax audit approval. All compliance features described below are **architectural designs** requiring verified implementation and formal review by qualified UAE tax, legal, and accredited e-invoicing specialists prior to production regulatory use.

---

## 1. Extensible Country Pack Architecture (`CountryCompliancePack`)

Instead of hardcoding UAE tax rates and document rules inside ledger services, AL BUNYAN isolates statutory rules behind a versioned `CountryCompliancePack` interface loaded per `tenant.country_code`:

```
CountryCompliancePack (Interface)
 ├── countryCode: 'AE' | 'SA' | ...
 ├── baseCurrency: { code: 'AED', minorUnits: 2, symbolAr: 'د.إ', symbolEn: 'AED' }
 ├── defaultCoaTemplateId: 'UAE_IFRS_CONSTRUCTION_V1'
 ├── taxRulesEngine: { vatCodes, validateTaxId, computeTaxLiability, buildReturnSchedule }
 ├── directTaxModule: { computeCorporateTaxProvision, checkSmallBusinessRelief }
 ├── eInvoicingAdapter: { formatProfile: 'PINT_AE', generateXml, validateSchema, submitViaAsp }
 └── municipalConnectors: ['SHARJAH_MUNICIPALITY', 'SEWA', 'CIVIL_DEFENSE', ...]
```

---

## 2. UAE Compliance Matrix (`CountryPack: AE`)

### 2.1 Functional Currency & Monetary Formatting (`AED`)
| Requirement | Implementation Status | Target Design & Controls |
| :--- | :--- | :--- |
| **AED Precision & Rounding** | **Partial** (`formatAED` in `translations.ts` uses JS floats) | Exact `NUMERIC(18,4)` storage, `0.01 AED` (1 fils) invoice line rounding per FTA Tax Invoice precision, multi-currency FX conversion (`AED` functional reporting currency with daily/CBUAE reference rate table for foreign vendor imports). |

### 2.2 UAE Value Added Tax (VAT — Federal Decree-Law No. 8 of 2017 & Amendments)
| Requirement | Current Status | Gap & Target Design |
| :--- | :--- | :--- |
| **5% Standard Rate** | **Partial** (Only in `takeoffCalculations.ts` BOQ estimator) | Full Tax Code Matrix: `SR5` (5% Standard), `ZR0` (0% Zero-Rated e.g. qualified first-supply residential within 3 yrs / export), `EX` (Exempt), `RC` (Reverse Charge Mechanism for imported engineering software/consulting), `OP` (Out of Scope). |
| **15-Digit TRN Validation** | **Missing** | Validate 15-digit UAE Tax Registration Number format (`^100[0-9]{12}$` pattern check + user verification flag) on tenant and counterparties before issuing Tax Invoices or claiming Input VAT. |
| **Mandatory Tax Invoice Fields (Art. 59)** | **Missing** | Invoice PDF & data model must enforce: `"Tax Invoice"` / `"فاتورة ضريبية"` header, Supplier Name/Address/TRN, Recipient Name/Address/TRN, Sequential Invoice No., Issue Date & Date of Supply, line-level Unit Price, Net Amount, VAT Rate, VAT Amount in AED, Total Payable, and exchange rate if foreign currency. |
| **Construction Tax Point & Retention Rules (Art. 25/26)** | **Missing** | Configurable per contract: continuous supply / periodic payment certificate tax point at earliest of invoice issue, payment receipt, or 12 months; retention VAT handled explicitly according to contract billing structure (certified vs released). |
| **FTA Form 201 VAT Return Mapping** | **Missing** | Automated schedule mapping GL tax lines into **Emirate-specific Standard Rated Supplies (Boxes 1a–1g: Abu Dhabi, Dubai, Sharjah, Ajman, UAQ, RAK, Fujairah)**, Zero-rated/Exempt outputs (Boxes 4–5), Recoverable Expenses (Box 9), and Reverse Charge (Boxes 3/10). |
| **Credit Notes (Art. 61/62)** | **Missing** | Immutable `"Tax Credit Note"` linked to original Tax Invoice ID (`reverses_invoice_id`), never deleting/editing issued invoices. |

### 2.3 UAE Corporate Tax (Federal Decree-Law No. 47 of 2022)
| Requirement | Current Status | Gap & Target Design |
| :--- | :--- | :--- |
| **Statutory Brackets (0% / 9%)** | **Missing** | Configurable tax-year engine: `0%` on Taxable Income $\le$ AED 375,000; `9%` on portion $>$ AED 375,000. |
| **Taxable Income Adjustments** | **Missing** | COA tagging for permanent non-deductible expenses (e.g., government fines/penalties, 50% of client entertainment) and disallowable owner excess compensation above arm's-length benchmark. |
| **Small Business Relief (Art. 21)** | **Missing** | Eligibility flag check (`revenue <= AED 3,000,000` in current & prior tax periods per Ministerial Decision 73 of 2023) — surfaced strictly as a configurable estimation setting requiring tax advisor confirmation. |
| **Record Retention (7 Years)** | **Missing** | Immutable WORM-style GCS retention policies (7+ years for accounting books, tax invoices, and audit trails per UAE Tax Procedures Law). |

### 2.4 IFRS-Based Reporting Configuration
| Requirement | Current Status | Target Design |
| :--- | :--- | :--- |
| **Core Statements** | **Missing** | Configurable IFRS Income Statement (P&L), Statement of Financial Position (Balance Sheet), Cash Flow Statement (Direct + Indirect), and Notes for **Contract Assets (Unbilled WIP)** and **Contract Liabilities (Overbillings)** per **IFRS 15**. |
| **Dual Language Output** | **Partial** (`ReportsCenterView.tsx` supports AR/EN) | Full Arabic + English statutory chart labels and bilingual A4 PDF financial statements. |

### 2.5 UAE Electronic Invoicing (MoF e-Invoicing / PINT AE / ASP Integration)
| Component | Current Status | Target Design & Honest Boundary |
| :--- | :--- | :--- |
| **PINT AE Canonical Data Model** | **Missing** | Construct canonical invoice payload mapping **Peppol PINT AE (UBL 2.1 XML)** mandatory business terms (Seller/Buyer Electronic Address/TRN, Invoice Type Code `380`/`381`, Currency `AED`, Tax Category Codes `S`/`Z`/`E`/`AE`, Item Classification). |
| **Accredited Service Provider (ASP) Adapter** | **Missing** | Clean `IAccreditedServiceProvider` interface (`submitDocument()`, `pollStatus()`, `retrieveArchivedXml()`, `receiveInboundApBill()`) decoupled from core AR/AP so AL BUNYAN integrates with a licensed UAE MoF Accredited Service Provider via API/mTLS. |
| **B2B / B2G Workflow** | **Missing** | `DRAFT -> VALIDATED_LOCAL -> SUBMITTED_TO_ASP -> ASP_CLEARED / ASP_REJECTED`. Rejection payloads surface exact PINT AE validation errors cleanly; never mark unacknowledged invoices as submitted. |
| **Accreditation Boundary** | **Not Accredited** | AL BUNYAN acts as the ERP/source system connecting to a certified ASP; it **does not** represent itself as an Accredited Service Provider. |

---

## 3. Summary Compliance Gap Table

| Compliance Pillar | Existing | Missing / Planned | Phase |
| :--- | :--- | :--- | :--- |
| AED Formatting & Currency Display | Partial (`formatAED`) | Exact `NUMERIC(18,4)` + Emirate/FX rate table | Phase 1 |
| UAE 5% VAT on BOQ Estimates | Existing (`takeoffCalculations.ts`) | Invoice Tax Points, TRN checks, Blocked Input VAT, Form 201 Emirate Boxes | Phase 1 & 4 |
| UAE Corporate Tax (0% / 9%) | Missing | Add-back tagging, 375k bracket engine, quarterly/annual provision | Phase 4 |
| IFRS 15 PoC & Balance Sheet WIP | Missing | Monthly PoC snapshots, Contract Asset/Liability auto-journals | Phase 1 & 2 |
| PINT AE XML & ASP Connector | Missing | UBL 2.1 PINT AE serializer + ASP sandbox integration + XSD/Schematron validation | Phase 4 |
| 7-Year Immutable Tax Archive | Missing | GCS Retention Lock + WORM audit logs | Phase 4 |
