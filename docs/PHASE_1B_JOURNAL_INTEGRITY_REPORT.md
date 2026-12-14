# AL BUNYAN — Phase 1B Journal Integrity & Period Control Report

**Scope:** Double-Entry Balancing, Transaction Atomicity, Immutability, Reversals, Fiscal Period Locking, & Monetary Precision  

---

## 1. Double-Entry Enforcement (Defense-in-Depth)

AL BUNYAN enforces `SUM(debit) = SUM(credit)` at **three independent layers**:

1. **Input Validation Layer (`accounting.validators.ts`):**
   - `decimalNonNegSchema` parses monetary inputs via strict fixed-point `BigInt` (`parseDecimal4`, rejecting floats with >4 decimal places, NaN, Infinity, or negative values).
   - `journalLineInputSchema` ensures every line is strictly single-sided positive: `(debit > 0 && credit === 0) || (credit > 0 && debit === 0)`.
   - `createJournalSchema` / `updateDraftJournalSchema` require `2..200` lines.

2. **Application Service Layer (`accounting.repository.ts`):**
   - `postJournal` acquires `FOR UPDATE` on the journal row and `FOR SHARE` on the fiscal period inside an ACID `withTenantContext` transaction.
   - Sums all line `debit_aed` and `credit_aed` values using exact `BigInt` scaled integers (`SCALE = 10_000n`).
   - Rejects unbalanced entries (`sumDebit <= 0n || sumDebit !== sumCredit`) with HTTP `400 UNBALANCED_JOURNAL`.

3. **PostgreSQL Database Constraint Triggers (`0002_phase1b_accounting_core.sql`):**
   - `chk_jl_single_side_positive` and `chk_gl_single_side_positive` reject invalid lines at row write time.
   - `trg_je_balanced_at_commit` and `trg_jl_balanced_at_commit` (`CREATE CONSTRAINT TRIGGER ... DEFERRABLE INITIALLY DEFERRED`) verify at `COMMIT` that any `POSTED` or `REVERSED` journal has at least 2 lines and `SUM(debit_aed) = SUM(credit_aed) > 0.0000`, blocking direct SQL tampering with SQLSTATE `23514`.

---

## 2. Lifecycle, Controlled Draft Editing & Posted Immutability

```
[DRAFT: DRF-YYYY-NNNNNN]
   │  (Editable ONLY while status = 'DRAFT' by owner / admin / accountant)
   ▼ (Atomic Post inside SERIALIZED / FOR UPDATE Transaction)
[POSTED: JE-YYYY-NNNNNN]  ──► Appends immutable rows to general_ledger_postings
   │  (Permanent: header & lines CANNOT be edited or deleted via API or SQL)
   ▼ (Contra Reversal Transaction)
[REVERSED] + [Contra Entry REV-YYYY-NNNNNN (POSTED)]
```

### Enforced Immutability Controls
- **Application guard:** `updateDraftJournal` returns `409 POSTED_JOURNAL_IMMUTABLE` if `status !== 'DRAFT'`.
- **`trg_je_integrity` (`journal_entries`):** Blocks `DELETE` on `POSTED`/`REVERSED` entries (SQLSTATE `42501`) and blocks every `UPDATE` on `POSTED`/`REVERSED` rows except the single controlled transition `POSTED` → `REVERSED` attaching `reversed_by_entry_id` with zero changes to dates, amounts, accounts, descriptions, or attribution.
- **`trg_jl_immutability` (`journal_lines`):** Blocks `INSERT`, `UPDATE`, and `DELETE` whenever the parent `journal_entries.status IN ('POSTED', 'REVERSED')` (SQLSTATE `42501`).
- **`trg_gl_immutable` (`general_ledger_postings`) + Privilege Separation:** `bunyan_app` only receives `SELECT, INSERT` on `general_ledger_postings` and `trg_gl_immutable` blocks `UPDATE`/`DELETE` (SQLSTATE `42501`).

---

## 3. Reversal Protocol (`reverseJournal`)

1. Locks original journal (`FOR UPDATE`); rejects `DRAFT` (`409 CANNOT_REVERSE_DRAFT`) and already-reversed entries (`409 JOURNAL_ALREADY_REVERSED`).
2. Verifies target `reversalDate` falls in an `OPEN` fiscal period (`409 PERIOD_CLOSED` otherwise).
3. Creates a `DRAFT` `REVERSAL` entry (`REV-YYYY-NNNNNN`) with `reverses_entry_id` pointing to original (`uq_je_tenant_reverses_entry` guarantees max 1 reversal per journal in PostgreSQL).
4. Inserts contra-swapped `journal_lines` (`debit_aed` ↔ `credit_aed`), promotes the reversal entry to `POSTED` with full attribution, writes reversal `general_ledger_postings`, and transitions the original entry to `REVERSED` (`reversed_by_entry_id`), recording `JOURNAL_REVERSED` in `immutable_audit_logs`.

---

## 4. Duplicate Posting & Concurrency Protection

- **Database Unique Constraints:**
  - `uq_je_tenant_source`: `UNIQUE (tenant_id, source_type, source_id)` prevents duplicate business-document posting.
  - `uq_je_tenant_idempotency`: partial unique index on `(tenant_id, idempotency_key)` when non-null prevents network retry duplicates.
  - `uq_gl_journal_line`: guarantees each posted journal line posts at most once to `general_ledger_postings`.
- **Transactional Concurrency Locking:**
  - `postJournal` locks the target `journal_entries` row with `SELECT ... FOR UPDATE`, preventing concurrent workers from posting the same draft twice (second worker reads `status = 'POSTED'` and fails cleanly with `409 DUPLICATE_POSTING`).
  - `allocateSequence` executes an atomic per-tenant `INSERT INTO journal_sequences ... ON CONFLICT (tenant_id) DO UPDATE SET last_seq = journal_sequences.last_seq + 1 RETURNING last_seq`, assigning strictly unique sequential `JE-YYYY-NNNNNN` numbers under concurrency.

---

## 5. Fiscal Period Closing & Locking

- `trg_fp_no_overlap` prevents overlapping `daterange(start_date, end_date, '[]')` within a tenant (`23514`).
- Periods follow `OPEN` → `SOFT_CLOSED` → `LOCKED`.
- `LOCKED` transition rejects closing if any unposted `DRAFT` remains in that period (`409 OPEN_DRAFTS_IN_PERIOD`).
- Creating drafts, posting drafts, or posting reversals dated in a `SOFT_CLOSED` or `LOCKED` period is rejected in both the repository (`409 PERIOD_CLOSED`) and PostgreSQL `trg_je_integrity` (`23514`).
