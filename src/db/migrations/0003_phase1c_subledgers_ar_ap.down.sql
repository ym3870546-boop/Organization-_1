-- Rollback AL BUNYAN Phase 1C Sub-Ledger Tables & Triggers

DROP TABLE IF EXISTS bank_statement_lines CASCADE;
DROP TABLE IF EXISTS payment_allocations CASCADE;
DROP TABLE IF EXISTS subledger_payments CASCADE;
DROP TABLE IF EXISTS ap_bills CASCADE;
DROP TABLE IF EXISTS ar_invoices CASCADE;
DROP TABLE IF EXISTS counterparties CASCADE;

DROP FUNCTION IF EXISTS prevent_reconciled_statement_tamper();
DROP FUNCTION IF EXISTS prevent_subledger_payment_tamper();
DROP FUNCTION IF EXISTS prevent_posted_subledger_mutation();
