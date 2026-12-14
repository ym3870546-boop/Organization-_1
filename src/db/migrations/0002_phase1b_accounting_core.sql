-- AL BUNYAN Phase 1B Financial Core: Double-Entry Accounting Engine
-- PostgreSQL serves as the sole financial system of record.
-- Enforces NUMERIC(18,4) precision, closed/locked period guards, posted journal immutability,
-- deferred SUM(debit)=SUM(credit) constraint triggers, and forced tenant RLS.

CREATE TABLE IF NOT EXISTS chart_of_accounts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE RESTRICT,
  account_code TEXT NOT NULL CHECK (account_code ~ '^[0-9A-Za-z_-]{3,20}$'),
  name_ar TEXT NOT NULL CHECK (char_length(trim(name_ar)) BETWEEN 1 AND 200),
  name_en TEXT NOT NULL CHECK (char_length(trim(name_en)) BETWEEN 1 AND 200),
  account_type TEXT NOT NULL CHECK (
    account_type IN ('ASSET', 'LIABILITY', 'EQUITY', 'REVENUE', 'COGS', 'OPEX', 'FINANCE_TAX')
  ),
  normal_balance TEXT NOT NULL CHECK (normal_balance IN ('DEBIT', 'CREDIT')),
  parent_account_id UUID,
  is_control BOOLEAN NOT NULL DEFAULT FALSE,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_by UUID REFERENCES users(id) ON DELETE RESTRICT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_coa_tenant_code UNIQUE (tenant_id, account_code),
  CONSTRAINT uq_coa_id_tenant UNIQUE (id, tenant_id),
  CONSTRAINT fk_coa_parent_same_tenant
    FOREIGN KEY (parent_account_id, tenant_id) REFERENCES chart_of_accounts(id, tenant_id) ON DELETE RESTRICT
);

CREATE TABLE IF NOT EXISTS fiscal_periods (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE RESTRICT,
  period_code TEXT NOT NULL CHECK (period_code ~ '^[0-9]{4}-[0-9]{2}$'),
  name_ar TEXT NOT NULL CHECK (char_length(trim(name_ar)) BETWEEN 1 AND 120),
  name_en TEXT NOT NULL CHECK (char_length(trim(name_en)) BETWEEN 1 AND 120),
  start_date DATE NOT NULL,
  end_date DATE NOT NULL,
  status TEXT NOT NULL DEFAULT 'OPEN' CHECK (status IN ('OPEN', 'SOFT_CLOSED', 'LOCKED')),
  closed_by UUID REFERENCES users(id) ON DELETE RESTRICT,
  closed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_fiscal_period_dates CHECK (start_date <= end_date),
  CONSTRAINT uq_fiscal_period_tenant_code UNIQUE (tenant_id, period_code),
  CONSTRAINT uq_fiscal_period_id_tenant UNIQUE (id, tenant_id)
);

CREATE TABLE IF NOT EXISTS journal_sequences (
  tenant_id UUID PRIMARY KEY REFERENCES tenants(id) ON DELETE RESTRICT,
  last_seq BIGINT NOT NULL DEFAULT 0 CHECK (last_seq >= 0),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS journal_entries (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE RESTRICT,
  entry_number TEXT NOT NULL CHECK (char_length(trim(entry_number)) BETWEEN 3 AND 64),
  period_id UUID NOT NULL,
  entry_date DATE NOT NULL,
  entry_type TEXT NOT NULL DEFAULT 'STANDARD' CHECK (
    entry_type IN ('STANDARD', 'ADJUSTMENT', 'OPENING', 'REVERSAL')
  ),
  status TEXT NOT NULL DEFAULT 'DRAFT' CHECK (status IN ('DRAFT', 'POSTED', 'REVERSED')),
  source_module TEXT NOT NULL CHECK (char_length(trim(source_module)) BETWEEN 2 AND 64),
  source_type TEXT NOT NULL CHECK (char_length(trim(source_type)) BETWEEN 2 AND 64),
  source_id TEXT NOT NULL CHECK (char_length(trim(source_id)) BETWEEN 1 AND 128),
  reference_no TEXT NOT NULL CHECK (char_length(trim(reference_no)) BETWEEN 1 AND 128),
  idempotency_key TEXT CHECK (idempotency_key IS NULL OR char_length(trim(idempotency_key)) BETWEEN 1 AND 128),
  description TEXT NOT NULL CHECK (char_length(trim(description)) BETWEEN 1 AND 500),
  currency_code CHAR(3) NOT NULL DEFAULT 'AED' CHECK (currency_code = 'AED'),
  reverses_entry_id UUID,
  reversed_by_entry_id UUID,
  created_by UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  posted_by UUID REFERENCES users(id) ON DELETE RESTRICT,
  posted_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_je_tenant_entry_number UNIQUE (tenant_id, entry_number),
  CONSTRAINT uq_je_id_tenant UNIQUE (id, tenant_id),
  CONSTRAINT uq_je_tenant_source UNIQUE (tenant_id, source_type, source_id),
  CONSTRAINT fk_je_period_same_tenant
    FOREIGN KEY (period_id, tenant_id) REFERENCES fiscal_periods(id, tenant_id) ON DELETE RESTRICT,
  CONSTRAINT fk_je_reverses_same_tenant
    FOREIGN KEY (reverses_entry_id, tenant_id) REFERENCES journal_entries(id, tenant_id) ON DELETE RESTRICT,
  CONSTRAINT fk_je_reversed_by_same_tenant
    FOREIGN KEY (reversed_by_entry_id, tenant_id) REFERENCES journal_entries(id, tenant_id) ON DELETE RESTRICT,
  CONSTRAINT chk_je_posted_attribution CHECK (
    (status = 'DRAFT' AND posted_by IS NULL AND posted_at IS NULL) OR
    (status IN ('POSTED', 'REVERSED') AND posted_by IS NOT NULL AND posted_at IS NOT NULL)
  )
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_je_tenant_idempotency
  ON journal_entries (tenant_id, idempotency_key)
  WHERE idempotency_key IS NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS uq_je_tenant_reverses_entry
  ON journal_entries (tenant_id, reverses_entry_id)
  WHERE reverses_entry_id IS NOT NULL;

CREATE TABLE IF NOT EXISTS journal_lines (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE RESTRICT,
  journal_entry_id UUID NOT NULL,
  line_no INTEGER NOT NULL CHECK (line_no >= 1),
  account_id UUID NOT NULL,
  debit_aed NUMERIC(18,4) NOT NULL DEFAULT 0.0000 CHECK (debit_aed >= 0),
  credit_aed NUMERIC(18,4) NOT NULL DEFAULT 0.0000 CHECK (credit_aed >= 0),
  description TEXT NOT NULL DEFAULT '' CHECK (char_length(description) <= 400),
  project_ref TEXT CHECK (project_ref IS NULL OR char_length(trim(project_ref)) <= 128),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_jl_entry_line_no UNIQUE (journal_entry_id, line_no),
  CONSTRAINT uq_jl_id_tenant UNIQUE (id, tenant_id),
  CONSTRAINT fk_jl_entry_same_tenant
    FOREIGN KEY (journal_entry_id, tenant_id) REFERENCES journal_entries(id, tenant_id) ON DELETE RESTRICT,
  CONSTRAINT fk_jl_account_same_tenant
    FOREIGN KEY (account_id, tenant_id) REFERENCES chart_of_accounts(id, tenant_id) ON DELETE RESTRICT,
  CONSTRAINT chk_jl_single_side_positive CHECK (
    (debit_aed > 0 AND credit_aed = 0) OR (credit_aed > 0 AND debit_aed = 0)
  )
);

CREATE TABLE IF NOT EXISTS general_ledger_postings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE RESTRICT,
  journal_entry_id UUID NOT NULL,
  journal_line_id UUID NOT NULL,
  account_id UUID NOT NULL,
  period_id UUID NOT NULL,
  entry_date DATE NOT NULL,
  entry_number TEXT NOT NULL,
  reference_no TEXT NOT NULL,
  source_module TEXT NOT NULL,
  source_type TEXT NOT NULL,
  source_id TEXT NOT NULL,
  debit_aed NUMERIC(18,4) NOT NULL DEFAULT 0.0000 CHECK (debit_aed >= 0),
  credit_aed NUMERIC(18,4) NOT NULL DEFAULT 0.0000 CHECK (credit_aed >= 0),
  posted_by UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  posted_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_gl_journal_line UNIQUE (journal_line_id),
  CONSTRAINT fk_gl_entry_same_tenant
    FOREIGN KEY (journal_entry_id, tenant_id) REFERENCES journal_entries(id, tenant_id) ON DELETE RESTRICT,
  CONSTRAINT fk_gl_line_same_tenant
    FOREIGN KEY (journal_line_id, tenant_id) REFERENCES journal_lines(id, tenant_id) ON DELETE RESTRICT,
  CONSTRAINT fk_gl_account_same_tenant
    FOREIGN KEY (account_id, tenant_id) REFERENCES chart_of_accounts(id, tenant_id) ON DELETE RESTRICT,
  CONSTRAINT fk_gl_period_same_tenant
    FOREIGN KEY (period_id, tenant_id) REFERENCES fiscal_periods(id, tenant_id) ON DELETE RESTRICT,
  CONSTRAINT chk_gl_single_side_positive CHECK (
    (debit_aed > 0 AND credit_aed = 0) OR (credit_aed > 0 AND debit_aed = 0)
  )
);

-- Indexes for Trial Balance, General Ledger, and Period queries
CREATE INDEX IF NOT EXISTS idx_coa_tenant_type_active ON chart_of_accounts (tenant_id, account_type, is_active);
CREATE INDEX IF NOT EXISTS idx_fp_tenant_dates ON fiscal_periods (tenant_id, start_date, end_date);
CREATE INDEX IF NOT EXISTS idx_je_tenant_period_status ON journal_entries (tenant_id, period_id, status);
CREATE INDEX IF NOT EXISTS idx_je_tenant_date ON journal_entries (tenant_id, entry_date DESC);
CREATE INDEX IF NOT EXISTS idx_jl_tenant_entry ON journal_lines (tenant_id, journal_entry_id, line_no);
CREATE INDEX IF NOT EXISTS idx_jl_tenant_account ON journal_lines (tenant_id, account_id);
CREATE INDEX IF NOT EXISTS idx_gl_tenant_account_date ON general_ledger_postings (tenant_id, account_id, entry_date, created_at);
CREATE INDEX IF NOT EXISTS idx_gl_tenant_period ON general_ledger_postings (tenant_id, period_id);

-- Trigger functions for Fiscal Periods & Accounting Integrity
CREATE OR REPLACE FUNCTION prevent_overlapping_fiscal_periods()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM fiscal_periods fp
    WHERE fp.tenant_id = NEW.tenant_id
      AND fp.id <> NEW.id
      AND daterange(fp.start_date, fp.end_date, '[]') && daterange(NEW.start_date, NEW.end_date, '[]')
  ) THEN
    RAISE EXCEPTION 'Fiscal period dates overlap an existing period for this tenant.'
      USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION enforce_journal_entry_integrity()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
DECLARE
  v_period_status TEXT;
  v_start_date DATE;
  v_end_date DATE;
BEGIN
  IF TG_OP = 'DELETE' THEN
    IF OLD.status IN ('POSTED', 'REVERSED') THEN
      RAISE EXCEPTION 'Posted or reversed journal entries are immutable and cannot be deleted.'
        USING ERRCODE = '42501';
    END IF;
    RETURN OLD;
  END IF;

  IF TG_OP = 'UPDATE' AND OLD.status IN ('POSTED', 'REVERSED') THEN
    -- Only allow POSTED -> REVERSED transition attaching reversed_by_entry_id without altering any ledger attribute
    IF OLD.status = 'POSTED'
       AND NEW.status = 'REVERSED'
       AND NEW.reversed_by_entry_id IS NOT NULL
       AND OLD.reversed_by_entry_id IS NULL
       AND NEW.tenant_id = OLD.tenant_id
       AND NEW.entry_number = OLD.entry_number
       AND NEW.period_id = OLD.period_id
       AND NEW.entry_date = OLD.entry_date
       AND NEW.entry_type = OLD.entry_type
       AND NEW.source_module = OLD.source_module
       AND NEW.source_type = OLD.source_type
       AND NEW.source_id = OLD.source_id
       AND NEW.reference_no = OLD.reference_no
       AND COALESCE(NEW.idempotency_key, '') = COALESCE(OLD.idempotency_key, '')
       AND NEW.description = OLD.description
       AND NEW.currency_code = OLD.currency_code
       AND COALESCE(NEW.reverses_entry_id, '00000000-0000-0000-0000-000000000000'::uuid) =
           COALESCE(OLD.reverses_entry_id, '00000000-0000-0000-0000-000000000000'::uuid)
       AND NEW.created_by = OLD.created_by
       AND NEW.posted_by = OLD.posted_by
       AND NEW.posted_at = OLD.posted_at
    THEN
      RETURN NEW;
    END IF;

    RAISE EXCEPTION 'Posted or reversed journal entries are immutable; create a reversal entry instead.'
      USING ERRCODE = '42501';
  END IF;

  -- Validate period membership & open period status on posting
  SELECT status, start_date, end_date
    INTO v_period_status, v_start_date, v_end_date
  FROM fiscal_periods
  WHERE id = NEW.period_id
    AND tenant_id = NEW.tenant_id;

  IF v_period_status IS NULL THEN
    RAISE EXCEPTION 'Referenced fiscal period not found for tenant.'
      USING ERRCODE = '23503';
  END IF;

  IF NEW.entry_date < v_start_date OR NEW.entry_date > v_end_date THEN
    RAISE EXCEPTION 'Journal entry_date (%) falls outside fiscal period bounds (% to %).',
      NEW.entry_date, v_start_date, v_end_date
      USING ERRCODE = '23514';
  END IF;

  IF NEW.status = 'POSTED' AND (TG_OP = 'INSERT' OR OLD.status = 'DRAFT') THEN
    IF v_period_status <> 'OPEN' THEN
      RAISE EXCEPTION 'Cannot post journal entry into % fiscal period.', v_period_status
        USING ERRCODE = '23514';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION enforce_journal_line_immutability()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
DECLARE
  v_entry_id UUID;
  v_status TEXT;
BEGIN
  v_entry_id := COALESCE(NEW.journal_entry_id, OLD.journal_entry_id);
  SELECT status INTO v_status FROM journal_entries WHERE id = v_entry_id;
  IF v_status IN ('POSTED', 'REVERSED') THEN
    RAISE EXCEPTION 'Journal lines belonging to a posted or reversed journal entry are immutable.'
      USING ERRCODE = '42501';
  END IF;
  RETURN COALESCE(NEW, OLD);
END;
$$;

CREATE OR REPLACE FUNCTION assert_posted_journal_balanced()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
DECLARE
  v_entry_id UUID;
  v_status TEXT;
  v_line_count INTEGER;
  v_sum_debit NUMERIC(18,4);
  v_sum_credit NUMERIC(18,4);
BEGIN
  IF TG_TABLE_NAME = 'journal_entries' THEN
    v_entry_id := NEW.id;
  ELSE
    v_entry_id := COALESCE(NEW.journal_entry_id, OLD.journal_entry_id);
  END IF;

  SELECT status INTO v_status FROM journal_entries WHERE id = v_entry_id;
  IF v_status IN ('POSTED', 'REVERSED') THEN
    SELECT COUNT(*), COALESCE(SUM(debit_aed), 0.0000), COALESCE(SUM(credit_aed), 0.0000)
      INTO v_line_count, v_sum_debit, v_sum_credit
    FROM journal_lines
    WHERE journal_entry_id = v_entry_id;

    IF v_line_count < 2 OR v_sum_debit <= 0.0000 OR v_sum_debit <> v_sum_credit THEN
      RAISE EXCEPTION 'Posted journal entry % must have at least 2 lines and SUM(debit)=SUM(credit)>0 (got debit=%, credit=%).',
        v_entry_id, v_sum_debit, v_sum_credit
        USING ERRCODE = '23514';
    END IF;
  END IF;

  RETURN NULL;
END;
$$;

CREATE OR REPLACE FUNCTION prevent_gl_posting_mutation()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  RAISE EXCEPTION 'general_ledger_postings is append-only; UPDATE and DELETE are prohibited.'
    USING ERRCODE = '42501';
END;
$$;

-- Updated-at triggers
DROP TRIGGER IF EXISTS trg_coa_updated_at ON chart_of_accounts;
CREATE TRIGGER trg_coa_updated_at
  BEFORE UPDATE ON chart_of_accounts
  FOR EACH ROW EXECUTE FUNCTION set_row_updated_at();

DROP TRIGGER IF EXISTS trg_fp_updated_at ON fiscal_periods;
CREATE TRIGGER trg_fp_updated_at
  BEFORE UPDATE ON fiscal_periods
  FOR EACH ROW EXECUTE FUNCTION set_row_updated_at();

DROP TRIGGER IF EXISTS trg_je_updated_at ON journal_entries;
CREATE TRIGGER trg_je_updated_at
  BEFORE UPDATE ON journal_entries
  FOR EACH ROW EXECUTE FUNCTION set_row_updated_at();

DROP TRIGGER IF EXISTS trg_jl_updated_at ON journal_lines;
CREATE TRIGGER trg_jl_updated_at
  BEFORE UPDATE ON journal_lines
  FOR EACH ROW EXECUTE FUNCTION set_row_updated_at();

-- Accounting integrity triggers
DROP TRIGGER IF EXISTS trg_fp_no_overlap ON fiscal_periods;
CREATE TRIGGER trg_fp_no_overlap
  BEFORE INSERT OR UPDATE ON fiscal_periods
  FOR EACH ROW EXECUTE FUNCTION prevent_overlapping_fiscal_periods();

DROP TRIGGER IF EXISTS trg_je_integrity ON journal_entries;
CREATE TRIGGER trg_je_integrity
  BEFORE INSERT OR UPDATE OR DELETE ON journal_entries
  FOR EACH ROW EXECUTE FUNCTION enforce_journal_entry_integrity();

DROP TRIGGER IF EXISTS trg_jl_immutability ON journal_lines;
CREATE TRIGGER trg_jl_immutability
  BEFORE INSERT OR UPDATE OR DELETE ON journal_lines
  FOR EACH ROW EXECUTE FUNCTION enforce_journal_line_immutability();

DROP TRIGGER IF EXISTS trg_je_balanced_at_commit ON journal_entries;
CREATE CONSTRAINT TRIGGER trg_je_balanced_at_commit
  AFTER INSERT OR UPDATE OF status ON journal_entries
  DEFERRABLE INITIALLY DEFERRED
  FOR EACH ROW EXECUTE FUNCTION assert_posted_journal_balanced();

DROP TRIGGER IF EXISTS trg_jl_balanced_at_commit ON journal_lines;
CREATE CONSTRAINT TRIGGER trg_jl_balanced_at_commit
  AFTER INSERT OR UPDATE OR DELETE ON journal_lines
  DEFERRABLE INITIALLY DEFERRED
  FOR EACH ROW EXECUTE FUNCTION assert_posted_journal_balanced();

DROP TRIGGER IF EXISTS trg_gl_immutable ON general_ledger_postings;
CREATE TRIGGER trg_gl_immutable
  BEFORE UPDATE OR DELETE ON general_ledger_postings
  FOR EACH ROW EXECUTE FUNCTION prevent_gl_posting_mutation();

-- Least-privilege grants to bunyan_app role
GRANT SELECT, INSERT, UPDATE ON chart_of_accounts TO bunyan_app;
GRANT SELECT, INSERT, UPDATE ON fiscal_periods TO bunyan_app;
GRANT SELECT, INSERT, UPDATE ON journal_sequences TO bunyan_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON journal_entries TO bunyan_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON journal_lines TO bunyan_app;
GRANT SELECT, INSERT ON general_ledger_postings TO bunyan_app;

-- Enable & FORCE Row-Level Security on all Phase 1B tables
ALTER TABLE chart_of_accounts ENABLE ROW LEVEL SECURITY;
ALTER TABLE chart_of_accounts FORCE ROW LEVEL SECURITY;

ALTER TABLE fiscal_periods ENABLE ROW LEVEL SECURITY;
ALTER TABLE fiscal_periods FORCE ROW LEVEL SECURITY;

ALTER TABLE journal_sequences ENABLE ROW LEVEL SECURITY;
ALTER TABLE journal_sequences FORCE ROW LEVEL SECURITY;

ALTER TABLE journal_entries ENABLE ROW LEVEL SECURITY;
ALTER TABLE journal_entries FORCE ROW LEVEL SECURITY;

ALTER TABLE journal_lines ENABLE ROW LEVEL SECURITY;
ALTER TABLE journal_lines FORCE ROW LEVEL SECURITY;

ALTER TABLE general_ledger_postings ENABLE ROW LEVEL SECURITY;
ALTER TABLE general_ledger_postings FORCE ROW LEVEL SECURITY;

-- Strict tenant isolation RLS policies
DROP POLICY IF EXISTS coa_tenant_isolation ON chart_of_accounts;
CREATE POLICY coa_tenant_isolation ON chart_of_accounts
  FOR ALL
  USING (app_is_platform_admin() OR tenant_id = app_current_tenant_id())
  WITH CHECK (app_is_platform_admin() OR tenant_id = app_current_tenant_id());

DROP POLICY IF EXISTS fp_tenant_isolation ON fiscal_periods;
CREATE POLICY fp_tenant_isolation ON fiscal_periods
  FOR ALL
  USING (app_is_platform_admin() OR tenant_id = app_current_tenant_id())
  WITH CHECK (app_is_platform_admin() OR tenant_id = app_current_tenant_id());

DROP POLICY IF EXISTS js_tenant_isolation ON journal_sequences;
CREATE POLICY js_tenant_isolation ON journal_sequences
  FOR ALL
  USING (app_is_platform_admin() OR tenant_id = app_current_tenant_id())
  WITH CHECK (app_is_platform_admin() OR tenant_id = app_current_tenant_id());

DROP POLICY IF EXISTS je_tenant_isolation ON journal_entries;
CREATE POLICY je_tenant_isolation ON journal_entries
  FOR ALL
  USING (app_is_platform_admin() OR tenant_id = app_current_tenant_id())
  WITH CHECK (app_is_platform_admin() OR tenant_id = app_current_tenant_id());

DROP POLICY IF EXISTS jl_tenant_isolation ON journal_lines;
CREATE POLICY jl_tenant_isolation ON journal_lines
  FOR ALL
  USING (app_is_platform_admin() OR tenant_id = app_current_tenant_id())
  WITH CHECK (app_is_platform_admin() OR tenant_id = app_current_tenant_id());

DROP POLICY IF EXISTS gl_tenant_isolation_select ON general_ledger_postings;
CREATE POLICY gl_tenant_isolation_select ON general_ledger_postings
  FOR SELECT
  USING (app_is_platform_admin() OR tenant_id = app_current_tenant_id());

DROP POLICY IF EXISTS gl_tenant_isolation_insert ON general_ledger_postings;
CREATE POLICY gl_tenant_isolation_insert ON general_ledger_postings
  FOR INSERT
  WITH CHECK (app_is_platform_admin() OR tenant_id = app_current_tenant_id());
