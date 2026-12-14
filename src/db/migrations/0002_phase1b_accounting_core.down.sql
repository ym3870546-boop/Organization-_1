-- AL BUNYAN Phase 1B Financial Core Rollback Migration (0002 Down)

DROP POLICY IF EXISTS gl_tenant_isolation_insert ON general_ledger_postings;
DROP POLICY IF EXISTS gl_tenant_isolation_select ON general_ledger_postings;
DROP POLICY IF EXISTS jl_tenant_isolation ON journal_lines;
DROP POLICY IF EXISTS je_tenant_isolation ON journal_entries;
DROP POLICY IF EXISTS js_tenant_isolation ON journal_sequences;
DROP POLICY IF EXISTS fp_tenant_isolation ON fiscal_periods;
DROP POLICY IF EXISTS coa_tenant_isolation ON chart_of_accounts;

DROP TRIGGER IF EXISTS trg_gl_immutable ON general_ledger_postings;
DROP TRIGGER IF EXISTS trg_jl_balanced_at_commit ON journal_lines;
DROP TRIGGER IF EXISTS trg_je_balanced_at_commit ON journal_entries;
DROP TRIGGER IF EXISTS trg_jl_immutability ON journal_lines;
DROP TRIGGER IF EXISTS trg_je_integrity ON journal_entries;
DROP TRIGGER IF EXISTS trg_fp_no_overlap ON fiscal_periods;
DROP TRIGGER IF EXISTS trg_jl_updated_at ON journal_lines;
DROP TRIGGER IF EXISTS trg_je_updated_at ON journal_entries;
DROP TRIGGER IF EXISTS trg_fp_updated_at ON fiscal_periods;
DROP TRIGGER IF EXISTS trg_coa_updated_at ON chart_of_accounts;

DROP TABLE IF EXISTS general_ledger_postings;
DROP TABLE IF EXISTS journal_lines;
DROP TABLE IF EXISTS journal_entries;
DROP TABLE IF EXISTS journal_sequences;
DROP TABLE IF EXISTS fiscal_periods;
DROP TABLE IF EXISTS chart_of_accounts;

DROP FUNCTION IF EXISTS prevent_gl_posting_mutation();
DROP FUNCTION IF EXISTS assert_posted_journal_balanced();
DROP FUNCTION IF EXISTS enforce_journal_line_immutability();
DROP FUNCTION IF EXISTS enforce_journal_entry_integrity();
DROP FUNCTION IF EXISTS prevent_overlapping_fiscal_periods();
