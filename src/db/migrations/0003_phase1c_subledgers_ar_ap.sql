-- AL BUNYAN Phase 1C Financial Sub-Ledgers:
-- Counterparty Sub-Accounts (Clients, Subcontractors, Suppliers, Consultants),
-- Accounts Receivable Invoices (IPC + Retention + UAE VAT),
-- Accounts Payable Bills (Subcontractor Certificates + Vendor Bills + Retention + Input VAT),
-- Sub-Ledger Receipts & Disbursements with Overpayment Guards,
-- and Bank Statement Reconciliation.
-- All tables enforce NUMERIC(18,4) precision, composite same-tenant FKs, and FORCE ROW LEVEL SECURITY.

CREATE TABLE IF NOT EXISTS counterparties (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE RESTRICT,
  counterparty_code TEXT NOT NULL CHECK (counterparty_code ~ '^[0-9A-Za-z_-]{2,32}$'),
  counterparty_type TEXT NOT NULL CHECK (
    counterparty_type IN ('CLIENT', 'SUBCONTRACTOR', 'SUPPLIER', 'CONSULTANT')
  ),
  name_ar TEXT NOT NULL CHECK (char_length(trim(name_ar)) BETWEEN 1 AND 200),
  name_en TEXT NOT NULL CHECK (char_length(trim(name_en)) BETWEEN 1 AND 200),
  trn_number TEXT CHECK (trn_number IS NULL OR trn_number ~ '^[0-9]{15}$'),
  control_account_id UUID NOT NULL,
  retention_account_id UUID,
  default_retention_pct NUMERIC(7,4) NOT NULL DEFAULT 0.0000 CHECK (
    default_retention_pct >= 0 AND default_retention_pct <= 50
  ),
  payment_terms_days INTEGER NOT NULL DEFAULT 30 CHECK (payment_terms_days >= 0 AND payment_terms_days <= 365),
  email TEXT CHECK (email IS NULL OR char_length(trim(email)) BETWEEN 3 AND 254),
  phone TEXT CHECK (phone IS NULL OR char_length(trim(phone)) <= 40),
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_by UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_cp_tenant_code UNIQUE (tenant_id, counterparty_code),
  CONSTRAINT uq_cp_id_tenant UNIQUE (id, tenant_id),
  CONSTRAINT uq_cp_id_tenant_type UNIQUE (id, tenant_id, counterparty_type),
  CONSTRAINT fk_cp_control_acc_same_tenant
    FOREIGN KEY (control_account_id, tenant_id) REFERENCES chart_of_accounts(id, tenant_id) ON DELETE RESTRICT,
  CONSTRAINT fk_cp_ret_acc_same_tenant
    FOREIGN KEY (retention_account_id, tenant_id) REFERENCES chart_of_accounts(id, tenant_id) ON DELETE RESTRICT
);

CREATE TABLE IF NOT EXISTS ar_invoices (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE RESTRICT,
  client_id UUID NOT NULL,
  invoice_number TEXT NOT NULL CHECK (char_length(trim(invoice_number)) BETWEEN 2 AND 64),
  project_ref TEXT CHECK (project_ref IS NULL OR char_length(trim(project_ref)) <= 128),
  issue_date DATE NOT NULL,
  due_date DATE NOT NULL,
  gross_certified_aed NUMERIC(18,4) NOT NULL CHECK (gross_certified_aed > 0),
  advance_recovery_aed NUMERIC(18,4) NOT NULL DEFAULT 0.0000 CHECK (advance_recovery_aed >= 0),
  retention_held_aed NUMERIC(18,4) NOT NULL DEFAULT 0.0000 CHECK (retention_held_aed >= 0),
  net_taxable_aed NUMERIC(18,4) NOT NULL CHECK (net_taxable_aed >= 0),
  vat_rate_pct NUMERIC(7,4) NOT NULL DEFAULT 5.0000 CHECK (vat_rate_pct >= 0 AND vat_rate_pct <= 100),
  vat_aed NUMERIC(18,4) NOT NULL DEFAULT 0.0000 CHECK (vat_aed >= 0),
  total_receivable_aed NUMERIC(18,4) NOT NULL CHECK (total_receivable_aed >= 0),
  settled_aed NUMERIC(18,4) NOT NULL DEFAULT 0.0000 CHECK (settled_aed >= 0),
  retention_released_aed NUMERIC(18,4) NOT NULL DEFAULT 0.0000 CHECK (retention_released_aed >= 0),
  status TEXT NOT NULL DEFAULT 'DRAFT' CHECK (status IN ('DRAFT', 'POSTED', 'PARTIALLY_PAID', 'PAID')),
  description TEXT NOT NULL CHECK (char_length(trim(description)) BETWEEN 1 AND 500),
  ar_account_id UUID NOT NULL,
  revenue_account_id UUID NOT NULL,
  retention_account_id UUID,
  vat_account_id UUID,
  advance_account_id UUID,
  journal_entry_id UUID,
  created_by UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  posted_by UUID REFERENCES users(id) ON DELETE RESTRICT,
  posted_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_ar_inv_dates CHECK (issue_date <= due_date),
  CONSTRAINT chk_ar_inv_retention_release CHECK (retention_released_aed <= retention_held_aed),
  CONSTRAINT chk_ar_inv_settled_cap CHECK (settled_aed <= total_receivable_aed + retention_released_aed),
  CONSTRAINT chk_ar_inv_equation CHECK (
    total_receivable_aed + retention_held_aed + advance_recovery_aed = gross_certified_aed + vat_aed
  ),
  CONSTRAINT chk_ar_inv_posted_attr CHECK (
    (status = 'DRAFT' AND journal_entry_id IS NULL AND posted_by IS NULL AND posted_at IS NULL) OR
    (status IN ('POSTED', 'PARTIALLY_PAID', 'PAID') AND journal_entry_id IS NOT NULL AND posted_by IS NOT NULL AND posted_at IS NOT NULL)
  ),
  CONSTRAINT uq_ar_inv_tenant_number UNIQUE (tenant_id, invoice_number),
  CONSTRAINT uq_ar_inv_id_tenant UNIQUE (id, tenant_id),
  CONSTRAINT fk_ar_inv_client_same_tenant
    FOREIGN KEY (client_id, tenant_id) REFERENCES counterparties(id, tenant_id) ON DELETE RESTRICT,
  CONSTRAINT fk_ar_inv_ar_acc
    FOREIGN KEY (ar_account_id, tenant_id) REFERENCES chart_of_accounts(id, tenant_id) ON DELETE RESTRICT,
  CONSTRAINT fk_ar_inv_rev_acc
    FOREIGN KEY (revenue_account_id, tenant_id) REFERENCES chart_of_accounts(id, tenant_id) ON DELETE RESTRICT,
  CONSTRAINT fk_ar_inv_ret_acc
    FOREIGN KEY (retention_account_id, tenant_id) REFERENCES chart_of_accounts(id, tenant_id) ON DELETE RESTRICT,
  CONSTRAINT fk_ar_inv_vat_acc
    FOREIGN KEY (vat_account_id, tenant_id) REFERENCES chart_of_accounts(id, tenant_id) ON DELETE RESTRICT,
  CONSTRAINT fk_ar_inv_adv_acc
    FOREIGN KEY (advance_account_id, tenant_id) REFERENCES chart_of_accounts(id, tenant_id) ON DELETE RESTRICT,
  CONSTRAINT fk_ar_inv_je
    FOREIGN KEY (journal_entry_id, tenant_id) REFERENCES journal_entries(id, tenant_id) ON DELETE RESTRICT
);

CREATE TABLE IF NOT EXISTS ap_bills (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE RESTRICT,
  vendor_id UUID NOT NULL,
  bill_number TEXT NOT NULL CHECK (char_length(trim(bill_number)) BETWEEN 2 AND 64),
  supplier_invoice_no TEXT NOT NULL CHECK (char_length(trim(supplier_invoice_no)) BETWEEN 1 AND 128),
  project_ref TEXT CHECK (project_ref IS NULL OR char_length(trim(project_ref)) <= 128),
  bill_date DATE NOT NULL,
  due_date DATE NOT NULL,
  gross_amount_aed NUMERIC(18,4) NOT NULL CHECK (gross_amount_aed > 0),
  retention_held_aed NUMERIC(18,4) NOT NULL DEFAULT 0.0000 CHECK (retention_held_aed >= 0),
  net_taxable_aed NUMERIC(18,4) NOT NULL CHECK (net_taxable_aed >= 0),
  vat_rate_pct NUMERIC(7,4) NOT NULL DEFAULT 5.0000 CHECK (vat_rate_pct >= 0 AND vat_rate_pct <= 100),
  vat_recoverable_aed NUMERIC(18,4) NOT NULL DEFAULT 0.0000 CHECK (vat_recoverable_aed >= 0),
  total_payable_aed NUMERIC(18,4) NOT NULL CHECK (total_payable_aed >= 0),
  settled_aed NUMERIC(18,4) NOT NULL DEFAULT 0.0000 CHECK (settled_aed >= 0),
  retention_released_aed NUMERIC(18,4) NOT NULL DEFAULT 0.0000 CHECK (retention_released_aed >= 0),
  status TEXT NOT NULL DEFAULT 'DRAFT' CHECK (status IN ('DRAFT', 'POSTED', 'PARTIALLY_PAID', 'PAID')),
  description TEXT NOT NULL CHECK (char_length(trim(description)) BETWEEN 1 AND 500),
  expense_account_id UUID NOT NULL,
  ap_account_id UUID NOT NULL,
  retention_account_id UUID,
  vat_input_account_id UUID,
  journal_entry_id UUID,
  created_by UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  posted_by UUID REFERENCES users(id) ON DELETE RESTRICT,
  posted_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_ap_bill_dates CHECK (bill_date <= due_date),
  CONSTRAINT chk_ap_bill_retention_release CHECK (retention_released_aed <= retention_held_aed),
  CONSTRAINT chk_ap_bill_settled_cap CHECK (settled_aed <= total_payable_aed + retention_released_aed),
  CONSTRAINT chk_ap_bill_equation CHECK (
    total_payable_aed + retention_held_aed = gross_amount_aed + vat_recoverable_aed
  ),
  CONSTRAINT chk_ap_bill_posted_attr CHECK (
    (status = 'DRAFT' AND journal_entry_id IS NULL AND posted_by IS NULL AND posted_at IS NULL) OR
    (status IN ('POSTED', 'PARTIALLY_PAID', 'PAID') AND journal_entry_id IS NOT NULL AND posted_by IS NOT NULL AND posted_at IS NOT NULL)
  ),
  CONSTRAINT uq_ap_bill_tenant_number UNIQUE (tenant_id, bill_number),
  CONSTRAINT uq_ap_bill_id_tenant UNIQUE (id, tenant_id),
  CONSTRAINT fk_ap_bill_vendor_same_tenant
    FOREIGN KEY (vendor_id, tenant_id) REFERENCES counterparties(id, tenant_id) ON DELETE RESTRICT,
  CONSTRAINT fk_ap_bill_exp_acc
    FOREIGN KEY (expense_account_id, tenant_id) REFERENCES chart_of_accounts(id, tenant_id) ON DELETE RESTRICT,
  CONSTRAINT fk_ap_bill_ap_acc
    FOREIGN KEY (ap_account_id, tenant_id) REFERENCES chart_of_accounts(id, tenant_id) ON DELETE RESTRICT,
  CONSTRAINT fk_ap_bill_ret_acc
    FOREIGN KEY (retention_account_id, tenant_id) REFERENCES chart_of_accounts(id, tenant_id) ON DELETE RESTRICT,
  CONSTRAINT fk_ap_bill_vat_acc
    FOREIGN KEY (vat_input_account_id, tenant_id) REFERENCES chart_of_accounts(id, tenant_id) ON DELETE RESTRICT,
  CONSTRAINT fk_ap_bill_je
    FOREIGN KEY (journal_entry_id, tenant_id) REFERENCES journal_entries(id, tenant_id) ON DELETE RESTRICT
);

CREATE TABLE IF NOT EXISTS subledger_payments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE RESTRICT,
  direction TEXT NOT NULL CHECK (direction IN ('RECEIPT', 'DISBURSEMENT')),
  payment_number TEXT NOT NULL CHECK (char_length(trim(payment_number)) BETWEEN 2 AND 64),
  counterparty_id UUID NOT NULL,
  bank_account_id UUID NOT NULL,
  control_account_id UUID NOT NULL,
  payment_date DATE NOT NULL,
  payment_method TEXT NOT NULL CHECK (payment_method IN ('BANK_TRANSFER', 'CHEQUE', 'CASH', 'WPS')),
  reference_no TEXT NOT NULL CHECK (char_length(trim(reference_no)) BETWEEN 1 AND 128),
  amount_aed NUMERIC(18,4) NOT NULL CHECK (amount_aed > 0),
  unallocated_aed NUMERIC(18,4) NOT NULL DEFAULT 0.0000 CHECK (unallocated_aed >= 0 AND unallocated_aed <= amount_aed),
  idempotency_key TEXT CHECK (idempotency_key IS NULL OR char_length(trim(idempotency_key)) BETWEEN 1 AND 128),
  description TEXT NOT NULL CHECK (char_length(trim(description)) BETWEEN 1 AND 500),
  journal_entry_id UUID NOT NULL,
  created_by UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_sp_tenant_number UNIQUE (tenant_id, payment_number),
  CONSTRAINT uq_sp_id_tenant UNIQUE (id, tenant_id),
  CONSTRAINT fk_sp_cp_same_tenant
    FOREIGN KEY (counterparty_id, tenant_id) REFERENCES counterparties(id, tenant_id) ON DELETE RESTRICT,
  CONSTRAINT fk_sp_bank_acc
    FOREIGN KEY (bank_account_id, tenant_id) REFERENCES chart_of_accounts(id, tenant_id) ON DELETE RESTRICT,
  CONSTRAINT fk_sp_ctrl_acc
    FOREIGN KEY (control_account_id, tenant_id) REFERENCES chart_of_accounts(id, tenant_id) ON DELETE RESTRICT,
  CONSTRAINT fk_sp_je
    FOREIGN KEY (journal_entry_id, tenant_id) REFERENCES journal_entries(id, tenant_id) ON DELETE RESTRICT
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_sp_tenant_idempotency
  ON subledger_payments (tenant_id, idempotency_key)
  WHERE idempotency_key IS NOT NULL;

CREATE TABLE IF NOT EXISTS payment_allocations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE RESTRICT,
  payment_id UUID NOT NULL,
  ar_invoice_id UUID,
  ap_bill_id UUID,
  allocated_aed NUMERIC(18,4) NOT NULL CHECK (allocated_aed > 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_pa_single_target CHECK (
    (ar_invoice_id IS NOT NULL AND ap_bill_id IS NULL) OR
    (ar_invoice_id IS NULL AND ap_bill_id IS NOT NULL)
  ),
  CONSTRAINT fk_pa_payment_same_tenant
    FOREIGN KEY (payment_id, tenant_id) REFERENCES subledger_payments(id, tenant_id) ON DELETE RESTRICT,
  CONSTRAINT fk_pa_ar_inv_same_tenant
    FOREIGN KEY (ar_invoice_id, tenant_id) REFERENCES ar_invoices(id, tenant_id) ON DELETE RESTRICT,
  CONSTRAINT fk_pa_ap_bill_same_tenant
    FOREIGN KEY (ap_bill_id, tenant_id) REFERENCES ap_bills(id, tenant_id) ON DELETE RESTRICT
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_pa_payment_ar_inv
  ON payment_allocations (tenant_id, payment_id, ar_invoice_id)
  WHERE ar_invoice_id IS NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS uq_pa_payment_ap_bill
  ON payment_allocations (tenant_id, payment_id, ap_bill_id)
  WHERE ap_bill_id IS NOT NULL;

CREATE TABLE IF NOT EXISTS bank_statement_lines (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE RESTRICT,
  bank_account_id UUID NOT NULL,
  statement_date DATE NOT NULL,
  bank_ref TEXT NOT NULL CHECK (char_length(trim(bank_ref)) BETWEEN 1 AND 128),
  description TEXT NOT NULL CHECK (char_length(trim(description)) BETWEEN 1 AND 500),
  deposit_aed NUMERIC(18,4) NOT NULL DEFAULT 0.0000 CHECK (deposit_aed >= 0),
  withdrawal_aed NUMERIC(18,4) NOT NULL DEFAULT 0.0000 CHECK (withdrawal_aed >= 0),
  statement_balance_aed NUMERIC(18,4),
  match_status TEXT NOT NULL DEFAULT 'UNMATCHED' CHECK (match_status IN ('UNMATCHED', 'RECONCILED')),
  matched_journal_line_id UUID,
  reconciled_by UUID REFERENCES users(id) ON DELETE RESTRICT,
  reconciled_at TIMESTAMPTZ,
  created_by UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_bsl_single_side_positive CHECK (
    (deposit_aed > 0 AND withdrawal_aed = 0) OR (withdrawal_aed > 0 AND deposit_aed = 0)
  ),
  CONSTRAINT chk_bsl_reconcile_attr CHECK (
    (match_status = 'UNMATCHED' AND matched_journal_line_id IS NULL AND reconciled_by IS NULL AND reconciled_at IS NULL) OR
    (match_status = 'RECONCILED' AND matched_journal_line_id IS NOT NULL AND reconciled_by IS NOT NULL AND reconciled_at IS NOT NULL)
  ),
  CONSTRAINT uq_bsl_tenant_bank_ref UNIQUE (tenant_id, bank_account_id, statement_date, bank_ref),
  CONSTRAINT fk_bsl_bank_acc_same_tenant
    FOREIGN KEY (bank_account_id, tenant_id) REFERENCES chart_of_accounts(id, tenant_id) ON DELETE RESTRICT,
  CONSTRAINT fk_bsl_jl_same_tenant
    FOREIGN KEY (matched_journal_line_id, tenant_id) REFERENCES journal_lines(id, tenant_id) ON DELETE RESTRICT
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_bsl_matched_journal_line
  ON bank_statement_lines (tenant_id, matched_journal_line_id)
  WHERE matched_journal_line_id IS NOT NULL;

-- Sub-ledger indexes
CREATE INDEX IF NOT EXISTS idx_cp_tenant_type_active ON counterparties (tenant_id, counterparty_type, is_active);
CREATE INDEX IF NOT EXISTS idx_ar_inv_tenant_client_status ON ar_invoices (tenant_id, client_id, status);
CREATE INDEX IF NOT EXISTS idx_ar_inv_tenant_due ON ar_invoices (tenant_id, due_date, status);
CREATE INDEX IF NOT EXISTS idx_ap_bill_tenant_vendor_status ON ap_bills (tenant_id, vendor_id, status);
CREATE INDEX IF NOT EXISTS idx_ap_bill_tenant_due ON ap_bills (tenant_id, due_date, status);
CREATE INDEX IF NOT EXISTS idx_sp_tenant_dir_date ON subledger_payments (tenant_id, direction, payment_date DESC);
CREATE INDEX IF NOT EXISTS idx_pa_tenant_ar ON payment_allocations (tenant_id, ar_invoice_id) WHERE ar_invoice_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_pa_tenant_ap ON payment_allocations (tenant_id, ap_bill_id) WHERE ap_bill_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_bsl_tenant_bank_status ON bank_statement_lines (tenant_id, bank_account_id, match_status, statement_date);

-- Immutability / tamper guards for posted sub-ledger financial documents
CREATE OR REPLACE FUNCTION prevent_posted_subledger_mutation()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    IF OLD.status <> 'DRAFT' THEN
      RAISE EXCEPTION 'Posted or settled sub-ledger documents are immutable and cannot be deleted.'
        USING ERRCODE = '42501';
    END IF;
    RETURN OLD;
  END IF;

  IF TG_OP = 'UPDATE' AND OLD.status <> 'DRAFT' THEN
    IF NEW.tenant_id <> OLD.tenant_id
       OR NEW.journal_entry_id <> OLD.journal_entry_id
       OR NEW.posted_by <> OLD.posted_by
       OR NEW.posted_at <> OLD.posted_at
       OR NEW.status NOT IN ('POSTED', 'PARTIALLY_PAID', 'PAID')
    THEN
      RAISE EXCEPTION 'Posted sub-ledger financial core fields are immutable.'
        USING ERRCODE = '42501';
    END IF;

    IF TG_TABLE_NAME = 'ar_invoices' THEN
      IF NEW.client_id = OLD.client_id
         AND NEW.invoice_number = OLD.invoice_number
         AND NEW.issue_date = OLD.issue_date
         AND NEW.due_date = OLD.due_date
         AND NEW.gross_certified_aed = OLD.gross_certified_aed
         AND NEW.advance_recovery_aed = OLD.advance_recovery_aed
         AND NEW.retention_held_aed = OLD.retention_held_aed
         AND NEW.net_taxable_aed = OLD.net_taxable_aed
         AND NEW.vat_rate_pct = OLD.vat_rate_pct
         AND NEW.vat_aed = OLD.vat_aed
         AND NEW.total_receivable_aed = OLD.total_receivable_aed
         AND NEW.ar_account_id = OLD.ar_account_id
         AND NEW.revenue_account_id = OLD.revenue_account_id
      THEN
        RETURN NEW;
      END IF;
    ELSIF TG_TABLE_NAME = 'ap_bills' THEN
      IF NEW.vendor_id = OLD.vendor_id
         AND NEW.bill_number = OLD.bill_number
         AND NEW.supplier_invoice_no = OLD.supplier_invoice_no
         AND NEW.bill_date = OLD.bill_date
         AND NEW.due_date = OLD.due_date
         AND NEW.gross_amount_aed = OLD.gross_amount_aed
         AND NEW.retention_held_aed = OLD.retention_held_aed
         AND NEW.net_taxable_aed = OLD.net_taxable_aed
         AND NEW.vat_rate_pct = OLD.vat_rate_pct
         AND NEW.vat_recoverable_aed = OLD.vat_recoverable_aed
         AND NEW.total_payable_aed = OLD.total_payable_aed
         AND NEW.expense_account_id = OLD.expense_account_id
         AND NEW.ap_account_id = OLD.ap_account_id
      THEN
        RETURN NEW;
      END IF;
    END IF;

    RAISE EXCEPTION 'Posted sub-ledger financial core fields are immutable.'
      USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION prevent_subledger_payment_tamper()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  RAISE EXCEPTION 'Sub-ledger payments and allocations are append-only; UPDATE and DELETE are prohibited.'
    USING ERRCODE = '42501';
END;
$$;

CREATE OR REPLACE FUNCTION prevent_reconciled_statement_tamper()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  IF TG_OP = 'DELETE' AND OLD.match_status = 'RECONCILED' THEN
    RAISE EXCEPTION 'Reconciled bank statement lines cannot be deleted.'
      USING ERRCODE = '42501';
  END IF;
  IF TG_OP = 'UPDATE' AND OLD.match_status = 'RECONCILED' THEN
    RAISE EXCEPTION 'Reconciled bank statement lines are locked and cannot be altered.'
      USING ERRCODE = '42501';
  END IF;
  RETURN COALESCE(NEW, OLD);
END;
$$;

-- Updated-at triggers
DROP TRIGGER IF EXISTS trg_cp_updated_at ON counterparties;
CREATE TRIGGER trg_cp_updated_at
  BEFORE UPDATE ON counterparties
  FOR EACH ROW EXECUTE FUNCTION set_row_updated_at();

DROP TRIGGER IF EXISTS trg_ar_inv_updated_at ON ar_invoices;
CREATE TRIGGER trg_ar_inv_updated_at
  BEFORE UPDATE ON ar_invoices
  FOR EACH ROW EXECUTE FUNCTION set_row_updated_at();

DROP TRIGGER IF EXISTS trg_ap_bill_updated_at ON ap_bills;
CREATE TRIGGER trg_ap_bill_updated_at
  BEFORE UPDATE ON ap_bills
  FOR EACH ROW EXECUTE FUNCTION set_row_updated_at();

DROP TRIGGER IF EXISTS trg_sp_updated_at ON subledger_payments;
CREATE TRIGGER trg_sp_updated_at
  BEFORE UPDATE ON subledger_payments
  FOR EACH ROW EXECUTE FUNCTION set_row_updated_at();

DROP TRIGGER IF EXISTS trg_bsl_updated_at ON bank_statement_lines;
CREATE TRIGGER trg_bsl_updated_at
  BEFORE UPDATE ON bank_statement_lines
  FOR EACH ROW EXECUTE FUNCTION set_row_updated_at();

-- Financial immutability triggers
DROP TRIGGER IF EXISTS trg_ar_inv_immutable ON ar_invoices;
CREATE TRIGGER trg_ar_inv_immutable
  BEFORE UPDATE OR DELETE ON ar_invoices
  FOR EACH ROW EXECUTE FUNCTION prevent_posted_subledger_mutation();

DROP TRIGGER IF EXISTS trg_ap_bill_immutable ON ap_bills;
CREATE TRIGGER trg_ap_bill_immutable
  BEFORE UPDATE OR DELETE ON ap_bills
  FOR EACH ROW EXECUTE FUNCTION prevent_posted_subledger_mutation();

DROP TRIGGER IF EXISTS trg_sp_immutable ON subledger_payments;
CREATE TRIGGER trg_sp_immutable
  BEFORE UPDATE OR DELETE ON subledger_payments
  FOR EACH ROW EXECUTE FUNCTION prevent_subledger_payment_tamper();

DROP TRIGGER IF EXISTS trg_pa_immutable ON payment_allocations;
CREATE TRIGGER trg_pa_immutable
  BEFORE UPDATE OR DELETE ON payment_allocations
  FOR EACH ROW EXECUTE FUNCTION prevent_subledger_payment_tamper();

DROP TRIGGER IF EXISTS trg_bsl_immutable ON bank_statement_lines;
CREATE TRIGGER trg_bsl_immutable
  BEFORE UPDATE OR DELETE ON bank_statement_lines
  FOR EACH ROW EXECUTE FUNCTION prevent_reconciled_statement_tamper();

-- Least-privilege grants to bunyan_app role
GRANT SELECT, INSERT, UPDATE ON counterparties TO bunyan_app;
GRANT SELECT, INSERT, UPDATE ON ar_invoices TO bunyan_app;
GRANT SELECT, INSERT, UPDATE ON ap_bills TO bunyan_app;
GRANT SELECT, INSERT ON subledger_payments TO bunyan_app;
GRANT SELECT, INSERT ON payment_allocations TO bunyan_app;
GRANT SELECT, INSERT, UPDATE ON bank_statement_lines TO bunyan_app;

-- Enable & FORCE Row-Level Security on all Phase 1C sub-ledger tables
ALTER TABLE counterparties ENABLE ROW LEVEL SECURITY;
ALTER TABLE counterparties FORCE ROW LEVEL SECURITY;

ALTER TABLE ar_invoices ENABLE ROW LEVEL SECURITY;
ALTER TABLE ar_invoices FORCE ROW LEVEL SECURITY;

ALTER TABLE ap_bills ENABLE ROW LEVEL SECURITY;
ALTER TABLE ap_bills FORCE ROW LEVEL SECURITY;

ALTER TABLE subledger_payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE subledger_payments FORCE ROW LEVEL SECURITY;

ALTER TABLE payment_allocations ENABLE ROW LEVEL SECURITY;
ALTER TABLE payment_allocations FORCE ROW LEVEL SECURITY;

ALTER TABLE bank_statement_lines ENABLE ROW LEVEL SECURITY;
ALTER TABLE bank_statement_lines FORCE ROW LEVEL SECURITY;

-- Strict tenant isolation RLS policies
DROP POLICY IF EXISTS cp_tenant_isolation ON counterparties;
CREATE POLICY cp_tenant_isolation ON counterparties
  FOR ALL
  USING (app_is_platform_admin() OR tenant_id = app_current_tenant_id())
  WITH CHECK (app_is_platform_admin() OR tenant_id = app_current_tenant_id());

DROP POLICY IF EXISTS ar_inv_tenant_isolation ON ar_invoices;
CREATE POLICY ar_inv_tenant_isolation ON ar_invoices
  FOR ALL
  USING (app_is_platform_admin() OR tenant_id = app_current_tenant_id())
  WITH CHECK (app_is_platform_admin() OR tenant_id = app_current_tenant_id());

DROP POLICY IF EXISTS ap_bill_tenant_isolation ON ap_bills;
CREATE POLICY ap_bill_tenant_isolation ON ap_bills
  FOR ALL
  USING (app_is_platform_admin() OR tenant_id = app_current_tenant_id())
  WITH CHECK (app_is_platform_admin() OR tenant_id = app_current_tenant_id());

DROP POLICY IF EXISTS sp_tenant_isolation ON subledger_payments;
CREATE POLICY sp_tenant_isolation ON subledger_payments
  FOR ALL
  USING (app_is_platform_admin() OR tenant_id = app_current_tenant_id())
  WITH CHECK (app_is_platform_admin() OR tenant_id = app_current_tenant_id());

DROP POLICY IF EXISTS pa_tenant_isolation ON payment_allocations;
CREATE POLICY pa_tenant_isolation ON payment_allocations
  FOR ALL
  USING (app_is_platform_admin() OR tenant_id = app_current_tenant_id())
  WITH CHECK (app_is_platform_admin() OR tenant_id = app_current_tenant_id());

DROP POLICY IF EXISTS bsl_tenant_isolation ON bank_statement_lines;
CREATE POLICY bsl_tenant_isolation ON bank_statement_lines
  FOR ALL
  USING (app_is_platform_admin() OR tenant_id = app_current_tenant_id())
  WITH CHECK (app_is_platform_admin() OR tenant_id = app_current_tenant_id());
