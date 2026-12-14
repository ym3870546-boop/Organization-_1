import type { JournalEntryRecord } from '../../accounting/types/accounting.types.ts';

export type CounterpartyType = 'CLIENT' | 'SUBCONTRACTOR' | 'SUPPLIER' | 'CONSULTANT';
export type SubledgerDocStatus = 'DRAFT' | 'POSTED' | 'PARTIALLY_PAID' | 'PAID';
export type PaymentDirection = 'RECEIPT' | 'DISBURSEMENT';
export type PaymentMethod = 'BANK_TRANSFER' | 'CHEQUE' | 'CASH' | 'WPS';
export type BankMatchStatus = 'UNMATCHED' | 'RECONCILED';

export interface CounterpartyRecord {
  id: string;
  tenantId: string;
  counterpartyCode: string;
  counterpartyType: CounterpartyType;
  nameAr: string;
  nameEn: string;
  trnNumber: string | null;
  controlAccountId: string;
  retentionAccountId: string | null;
  defaultRetentionPct: string;
  paymentTermsDays: number;
  email: string | null;
  phone: string | null;
  isActive: boolean;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

export interface ArInvoiceRecord {
  id: string;
  tenantId: string;
  clientId: string;
  clientCode: string;
  clientNameEn: string;
  clientNameAr: string;
  invoiceNumber: string;
  projectRef: string | null;
  issueDate: string;
  dueDate: string;
  grossCertifiedAed: string;
  advanceRecoveryAed: string;
  retentionHeldAed: string;
  netTaxableAed: string;
  vatRatePct: string;
  vatAed: string;
  totalReceivableAed: string;
  settledAed: string;
  retentionReleasedAed: string;
  outstandingReceivableAed: string;
  outstandingRetentionAed: string;
  status: SubledgerDocStatus;
  description: string;
  arAccountId: string;
  revenueAccountId: string;
  retentionAccountId: string | null;
  vatAccountId: string | null;
  advanceAccountId: string | null;
  journalEntryId: string | null;
  createdBy: string;
  postedBy: string | null;
  postedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface ApBillRecord {
  id: string;
  tenantId: string;
  vendorId: string;
  vendorCode: string;
  vendorNameEn: string;
  vendorNameAr: string;
  billNumber: string;
  supplierInvoiceNo: string;
  projectRef: string | null;
  billDate: string;
  dueDate: string;
  grossAmountAed: string;
  retentionHeldAed: string;
  netTaxableAed: string;
  vatRatePct: string;
  vatRecoverableAed: string;
  totalPayableAed: string;
  settledAed: string;
  retentionReleasedAed: string;
  outstandingPayableAed: string;
  outstandingRetentionAed: string;
  status: SubledgerDocStatus;
  description: string;
  expenseAccountId: string;
  apAccountId: string;
  retentionAccountId: string | null;
  vatInputAccountId: string | null;
  journalEntryId: string | null;
  createdBy: string;
  postedBy: string | null;
  postedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface PaymentAllocationRecord {
  id: string;
  tenantId: string;
  paymentId: string;
  arInvoiceId: string | null;
  apBillId: string | null;
  allocatedAed: string;
  createdAt: string;
}

export interface SubledgerPaymentRecord {
  id: string;
  tenantId: string;
  direction: PaymentDirection;
  paymentNumber: string;
  counterpartyId: string;
  counterpartyCode: string;
  counterpartyNameEn: string;
  bankAccountId: string;
  controlAccountId: string;
  paymentDate: string;
  paymentMethod: PaymentMethod;
  referenceNo: string;
  amountAed: string;
  unallocatedAed: string;
  idempotencyKey: string | null;
  description: string;
  journalEntryId: string;
  createdBy: string;
  createdAt: string;
  allocations: PaymentAllocationRecord[];
  journal?: JournalEntryRecord;
}

export interface AgingBuckets {
  currentAed: string;
  days1To30Aed: string;
  days31To60Aed: string;
  days61To90Aed: string;
  over90Aed: string;
  totalOpenAed: string;
}

export interface CounterpartyAgingSummaryRow {
  counterpartyId: string;
  counterpartyCode: string;
  counterpartyType: CounterpartyType;
  nameEn: string;
  nameAr: string;
  totalBilledAed: string;
  totalSettledAed: string;
  openTradeBalanceAed: string;
  openRetentionBalanceAed: string;
  aging: AgingBuckets;
}

export interface ControlAccountReconciliation {
  controlAccountCode: string;
  controlAccountNameEn: string;
  subledgerOpenAed: string;
  glControlBalanceAed: string;
  varianceAed: string;
  isReconciled: boolean;
}

export interface SubledgerSummaryReport {
  tenantId: string;
  asOfDate: string;
  subledgerType: 'AR' | 'AP';
  counterparties: CounterpartyAgingSummaryRow[];
  totals: AgingBuckets & {
    totalRetentionOpenAed: string;
  };
  glReconciliation: ControlAccountReconciliation[];
}

export interface BankStatementLineRecord {
  id: string;
  tenantId: string;
  bankAccountId: string;
  statementDate: string;
  bankRef: string;
  description: string;
  depositAed: string;
  withdrawalAed: string;
  statementBalanceAed: string | null;
  matchStatus: BankMatchStatus;
  matchedJournalLineId: string | null;
  reconciledBy: string | null;
  reconciledAt: string | null;
  createdBy: string;
  createdAt: string;
}

export interface BankReconciliationProof {
  tenantId: string;
  bankAccountId: string;
  bankAccountCode: string;
  bankAccountNameEn: string;
  asOfDate: string;
  glBookBalanceAed: string;
  reconciledGlNetAed: string;
  unreconciledGlNetAed: string;
  reconciledStatementNetAed: string;
  unmatchedStatementNetAed: string;
  matchedItemCount: number;
  unmatchedStatementCount: number;
  isStatementToMatchedGlEqual: boolean;
}
