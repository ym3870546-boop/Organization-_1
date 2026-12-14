# AL BUNYAN — DATABASE ARCHITECTURE & MULTI-TENANT MIGRATION STRATEGY

**Status:** Phase 0 Architecture Design (PostgreSQL Schema & Migration Blueprint — Not Yet Provisioned)  
**Target RDBMS:** PostgreSQL 16+ (Google Cloud SQL)  
**Object Storage:** Google Cloud Storage (GCS)  
**Transitional Bridge:** Cloud Firestore (Existing Workspace & Structural Snapshots)

---

## 1. Architectural Shift: Why PostgreSQL Replaces Firestore as Financial Record

| Requirement | Current Cloud Firestore (`firestore.rules`) | Target PostgreSQL (Cloud SQL) |
| :--- | :--- | :--- |
| **Double-Entry Atomicity** | Weak — cross-collection batch limits, no deferred `SUM(debit)=SUM(credit)` constraint triggers. | **ACID Serializable/Read-Committed Transactions** + `CONSTRAINT TRIGGER` guarantees balanced journals at commit. |
| **Multi-Tenant Organization Isolation** | Isolated by single `ownerId` (`uid`); teams in the same company cannot share records safely. | **Organization-first `tenant_id`** enforced across every table via **PostgreSQL Row-Level Security (RLS)**. |
| **Analytical Aggregations** | Client-side iteration over 56+ documents; expensive N+1 reads. | Native SQL CTEs, Window Functions, and Materialized Views for Trial Balance, WIP, and 13-Week Cash Flow. |
| **Document Size & Array Overwrite** | 1 MB cap; `phases[]`, `takeoffMeasurements[]` overwrite concurrently. | Normalized relational rows (`boq_items`, `cost_codes`, `journal_lines`) with row-level locking (`SELECT ... FOR UPDATE`). |
| **Binary PDF / Drawing Storage** | `document_chunks` splits files into 800KB base64 Firestore docs (~33% bloat). | **GCS Buckets** with SHA-256 checksums, tenant prefixes, and short-lived V4 Signed URLs. |

---

## 2. Entity-Relationship Architecture (Core Domains)

```
tenants (1) ──< (N) tenant_memberships >── (1) users
   │
   ├──< projects (linked optionally to legacy firestore_project_id)
   │       ├──< project_cost_codes (WBS / BOQ baseline linked to Takeoff & BIM)
   │       ├──< purchase_orders ──< po_lines
   │       ├──< vendor_bills ──< vendor_bill_lines
   │       ├──< client_ipcs (certificates) ──< ipc_lines
   │       ├──< retentions_ledger (receivable & payable tranches)
   │       └──< cost_to_complete_snapshots (monthly EAC / PoC freeze)
   │
   ├──< counterparties (clients, subcontractors, suppliers with UAE TRN)
   ├──< chart_of_accounts
   ├──< fiscal_periods (OPEN / SOFT_CLOSED / LOCKED)
   ├──< journal_entries ──< journal_lines (debit_aed, credit_aed, project_id, cost_code_id)
   ├──< bank_accounts ──< bank_statement_lines ──(match)──> journal_lines
   ├──< tax_returns (UAE VAT Form 201 / Corporate Tax filings)
   ├──< e_invoices (UBL / PINT AE XML + ASP submission status)
   ├──< approval_policies & approval_requests (Autonomous Ops + ODI telemetry)
   ├──< risk_assessments (Profit Guard & Portfolio Risk scores)
   ├──< document_objects (GCS metadata replacing Firestore chunks)
   ├──< tenant_subscriptions & usage_events (SaaS billing & metering)
   └──< immutable_audit_logs (append-only, UPDATE/DELETE blocked by trigger)
```

---

## 3. PostgreSQL Logical Schema Specification

All tenant-owned tables share:
- `id UUID PRIMARY KEY DEFAULT gen_random_uuid()`
- `tenant_id UUID NOT NULL REFERENCES tenants(id)`
- `created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()`
- `updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()`
- Monetary columns strictly `NUMERIC(18,4) NOT NULL DEFAULT 0`.

### 3.1 Multi-Tenant Identity & RBAC
| Table | Key Columns | Constraints & Notes |
| :--- | :--- | :--- |
| `tenants` | `id`, `slug`, `legal_name_ar`, `legal_name_en`, `country_code` (`'AE'`), `currency_code` (`'AED'`), `trn_number` (`VARCHAR(15)`), `ct_trn`, `fiscal_year_start_month`, `plan_tier`, `status` | Unique `slug`; `trn_number` validated 15-digit UAE TRN format when provided. |
| `users` | `id`, `firebase_uid` (`UNIQUE`), `email`, `display_name`, `email_verified`, `is_platform_admin`, `last_login_at` | Bridges Firebase Authentication UIDs to PostgreSQL UUIDs; replaces hardcoded admin email checks. |
| `tenant_memberships` | `id`, `tenant_id`, `user_id`, `org_role` (`owner`, `finance_controller`, `project_director`, `qs_engineer`, `structural_engineer`, `accountant`, `approver`, `viewer`), `approval_limit_aed`, `status` | `UNIQUE(tenant_id, user_id)`; authoritative source for server-side RBAC (removes trust in client headers). |

### 3.2 Financial Core & Double-Entry Ledger
| Table | Key Columns | Constraints & Notes |
| :--- | :--- | :--- |
| `fiscal_periods` | `id`, `tenant_id`, `period_code` (`2026-11`), `start_date`, `end_date`, `status` (`OPEN`, `SOFT_CLOSED`, `LOCKED`), `closed_by` | Exclusion constraint preventing overlapping periods per tenant. |
| `chart_of_accounts` | `id`, `tenant_id`, `account_code`, `name_ar`, `name_en`, `account_type` (`ASSET`, `LIABILITY`, `EQUITY`, `REVENUE`, `COGS`, `OPEX`, `TAX`), `normal_balance` (`DEBIT`, `CREDIT`), `is_control`, `is_active` | `UNIQUE(tenant_id, account_code)`. |
| `journal_entries` | `id`, `tenant_id`, `entry_number`, `period_id`, `entry_date`, `entry_type` (`STANDARD`, `IPC`, `BILL`, `PAYMENT`, `POC_ACCRUAL`, `REVERSAL`), `status` (`DRAFT`, `POSTED`, `REVERSED`), `source_type`, `source_id`, `reverses_entry_id`, `posted_by`, `posted_at` | `CHECK` + trigger blocks edits once `POSTED`; `UNIQUE(tenant_id, entry_number)`. |
| `journal_lines` | `id`, `tenant_id`, `journal_entry_id`, `line_no`, `account_id`, `project_id`, `cost_code_id`, `counterparty_id`, `debit_aed`, `credit_aed`, `tax_code_id`, `description` | `CHECK (debit_aed >= 0 AND credit_aed >= 0 AND NOT (debit_aed > 0 AND credit_aed > 0))`; Deferred trigger verifies `SUM(debit_aed) = SUM(credit_aed)` for posted entries. |

### 3.3 Construction Operations, Profit Guard & Cash Flow
| Table | Key Columns | Constraints & Notes |
| :--- | :--- | :--- |
| `projects` | `id`, `tenant_id`, `legacy_firestore_id`, `project_code`, `name_ar`, `name_en`, `client_id`, `region`, `permit_number`, `status`, `original_contract_aed`, `approved_vo_aed`, `baseline_budget_aed`, `retention_pct`, `retention_cap_pct`, `advance_pct`, `toc_date`, `dlp_end_date` | Preserves mapping to existing Sharjah 56-project workspace records (`legacy_firestore_id`). |
| `project_cost_codes` | `id`, `tenant_id`, `project_id`, `wbs_code`, `category`, `name_ar`, `name_en`, `boq_qty`, `unit`, `baseline_unit_rate_aed`, `baseline_budget_aed`, `source_takeoff_ref` | Links PDF Takeoff (`TakeoffMeasurement`) & BIM elements directly to Profit Guard budgets. |
| `counterparties` | `id`, `tenant_id`, `kind` (`CLIENT`, `SUBCONTRACTOR`, `SUPPLIER`, `CONSULTANT`), `name_ar`, `name_en`, `trn_number`, `emirate`, `payment_terms_days`, `bank_iban` | Stores client/vendor TRNs required for FTA VAT & PINT AE tax invoices. |
| `purchase_orders` | `id`, `tenant_id`, `project_id`, `vendor_id`, `po_number`, `po_type` (`MATERIAL`, `SUBCONTRACT`, `SERVICE`), `net_amount_aed`, `vat_amount_aed`, `gross_amount_aed`, `retention_pct`, `status` (`DRAFT`, `PENDING_APPROVAL`, `APPROVED`, `PARTIALLY_BILLED`, `CLOSED`, `CANCELLED`), `budget_override_flag` | Enforces Profit Guard commitment check before `APPROVED`. |
| `client_ipcs` | `id`, `tenant_id`, `project_id`, `client_id`, `ipc_number`, `period_end_date`, `gross_certified_aed`, `advance_recovery_aed`, `retention_held_aed`, `net_taxable_aed`, `vat_aed`, `total_payable_aed`, `due_date`, `status`, `journal_entry_id` | Drives AR, Output VAT, Retention Receivable, and 13-week inflows. |
| `vendor_bills` | `id`, `tenant_id`, `project_id`, `vendor_id`, `po_id`, `bill_number`, `supplier_invoice_no`, `bill_date`, `due_date`, `net_aed`, `vat_aed`, `retention_held_aed`, `total_payable_aed`, `status`, `journal_entry_id` | Drives AP, Direct Cost (`5000s`), Input VAT, and Retention Payable. |
| `retentions_ledger` | `id`, `tenant_id`, `project_id`, `direction` (`RECEIVABLE`, `PAYABLE`), `source_doc_id`, `held_aed`, `released_aed`, `expected_release_date`, `release_stage` (`TOC`, `DLP_FINAL`) | Prevents cash misreporting of trapped retentions. |
| `cost_to_complete_snapshots` | `id`, `tenant_id`, `project_id`, `snapshot_month`, `actual_cost_aed`, `open_committed_aed`, `uncommitted_etc_aed`, `eac_aed`, `poc_pct`, `earned_revenue_aed`, `unbilled_wip_aed`, `overbilled_aed`, `projected_margin_pct`, `status` | Monthly frozen IFRS 15 & Profit Guard record. |
| `bank_accounts` & `bank_statement_lines` | `id`, `tenant_id`, `bank_name`, `iban`, `gl_account_id`, `opening_balance_aed`; lines: `txn_date`, `amount_aed`, `match_status`, `matched_journal_line_id` | Feeds real opening cash into 13-week forecast and bank reconciliation proof. |

### 3.4 UAE Compliance, Autonomous Ops, AI & SaaS Tables
| Table | Key Columns | Purpose |
| :--- | :--- | :--- |
| `tax_codes` & `tax_returns` | Tax rates (`SR5`, `ZR0`, `EX`, `RC`), return period, FTA Box 1–13 snapshot JSON, `net_vat_aed`, `ct_provision_aed`, `status` | UAE VAT Form 201 & Corporate Tax ledger. |
| `e_invoices` | `id`, `tenant_id`, `source_type` (`CLIENT_IPC`, `CREDIT_NOTE`), `source_id`, `pint_ae_profile`, `ubl_xml_gcs_uri`, `xml_sha256`, `asp_provider`, `asp_submission_id`, `asp_status` | UAE PINT AE / ASP transmission audit ledger. |
| `approval_policies` & `approval_requests` | Rule thresholds (`min_aed`, `max_aed`, `margin_drop_pct`), `required_role`, `actual_approver_id`, `is_owner_intervention`, `requested_at`, `decided_at` | Powers Autonomous Approvals and Owner Dependency Index (ODI). |
| `document_objects` | `id`, `tenant_id`, `project_id`, `entity_type`, `entity_id`, `gcs_bucket`, `gcs_key`, `mime_type`, `size_bytes`, `sha256` | Replaces `document_chunks` Firestore base64 storage. |
| `tenant_subscriptions` & `plan_entitlements` | `plan_code` (`STARTER`, `PRO`, `ENTERPRISE`), `seat_limit`, `active_project_limit`, `billing_cycle`, `mrr_aed`, `status`, `trial_ends_at` | SaaS commercial tier gating & recurring revenue tracking. |
| `immutable_audit_logs` | `id`, `tenant_id`, `actor_user_id`, `action`, `entity_type`, `entity_id`, `before_hash`, `payload_jsonb`, `created_at` | Database trigger forbids `UPDATE` and `DELETE`. |

---

## 4. PostgreSQL Row-Level Security (RLS) Tenant Isolation Strategy

Every tenant-scoped table enables PostgreSQL RLS:
```sql
ALTER TABLE journal_entries ENABLE ROW LEVEL SECURITY;
ALTER TABLE journal_entries FORCE ROW LEVEL SECURITY;

CREATE POLICY tenant_isolation_policy ON journal_entries
  USING (tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid);
```
- **Enforcement Pattern:** Every Express request runs inside a transaction wrapper `withTenantContext(tenantId, userId, fn)` that executes `SELECT set_config('app.current_tenant_id', $1, true)` (transaction-local) before running any query.
- Even if a developer forgets a `WHERE tenant_id = ...` clause in a service query, PostgreSQL **guarantees zero cross-tenant leakage** (defense-in-depth).

---

## 5. Firestore → PostgreSQL Migration Strategy (Zero-Downtime, Non-Breaking)

1. **Stage A — Provision & Dual-Id Mapping (Phase 1):** Provision Cloud SQL PostgreSQL; create `tenants` and sync `projects.legacy_firestore_id` when an authenticated user imports/creates a tenant workspace. Existing 56 Sharjah demo records remain intact in client/Firestore demo sandbox; tenant creation offers one-click "Import Active Workspace Projects into Company Ledger".
2. **Stage B — Authoritative Split (Phases 1–3):**
   - PostgreSQL becomes sole source of truth for **Financials, GL, AR, AP, Retentions, Profit Guard, 13-Week Cash, Approvals, Tax**.
   - Firestore remains active for **BIM calibration, PDF Takeoff annotations, and Structural Intelligence Phase 1 snapshots** until Structural/BIM schemas are optionally consolidated in Phase 6/7.
   - Express `/api/structural/*` migrates from `InMemoryStructuralRepository` to PostgreSQL tables (`structural_projects`, `structural_revisions`, `structural_imports`) so Cloud Run restarts never lose structural import jobs.
3. **Stage C — Binary Storage Migration (Phase 4/7):** New PDF/drawing/invoice uploads stream directly to **GCS Signed URLs** (`document_objects`). Legacy `document_chunks` remain readable through a read-fallback adapter and background backfill job migrating chunks to GCS with SHA-256 verification.
4. **Rollback Guarantee:** Until Phase 7 cutover, Firestore data is never deleted during migration; `projects` projections update non-destructively.
