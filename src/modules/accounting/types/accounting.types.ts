export type AccountType =
  | 'ASSET'
  | 'LIABILITY'
  | 'EQUITY'
  | 'REVENUE'
  | 'COGS'
  | 'OPEX'
  | 'FINANCE_TAX';

export type NormalBalance = 'DEBIT' | 'CREDIT';

export type FiscalPeriodStatus = 'OPEN' | 'SOFT_CLOSED' | 'LOCKED';

export type JournalStatus = 'DRAFT' | 'POSTED' | 'REVERSED';

export type JournalEntryType = 'STANDARD' | 'ADJUSTMENT' | 'OPENING' | 'REVERSAL';

export interface ChartOfAccountRecord {
  id: string;
  tenantId: string;
  accountCode: string;
  nameAr: string;
  nameEn: string;
  accountType: AccountType;
  normalBalance: NormalBalance;
  parentAccountId: string | null;
  isControl: boolean;
  isActive: boolean;
  createdBy: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface FiscalPeriodRecord {
  id: string;
  tenantId: string;
  periodCode: string;
  nameAr: string;
  nameEn: string;
  startDate: string;
  endDate: string;
  status: FiscalPeriodStatus;
  closedBy: string | null;
  closedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface JournalLineInput {
  accountId: string;
  debitAed: string;
  creditAed: string;
  description?: string;
  projectRef?: string | null;
}

export interface JournalLineRecord {
  id: string;
  tenantId: string;
  journalEntryId: string;
  lineNo: number;
  accountId: string;
  accountCode: string;
  accountNameAr: string;
  accountNameEn: string;
  debitAed: string;
  creditAed: string;
  description: string;
  projectRef: string | null;
}

export interface JournalEntryRecord {
  id: string;
  tenantId: string;
  entryNumber: string;
  periodId: string;
  periodCode: string;
  entryDate: string;
  entryType: JournalEntryType;
  status: JournalStatus;
  sourceModule: string;
  sourceType: string;
  sourceId: string;
  referenceNo: string;
  idempotencyKey: string | null;
  description: string;
  currencyCode: string;
  reversesEntryId: string | null;
  reversedByEntryId: string | null;
  createdBy: string;
  postedBy: string | null;
  postedAt: string | null;
  createdAt: string;
  updatedAt: string;
  totalDebitAed: string;
  totalCreditAed: string;
  lines: JournalLineRecord[];
}

export interface GeneralLedgerEntryRow {
  id: string;
  journalEntryId: string;
  journalLineId: string;
  entryNumber: string;
  entryDate: string;
  periodId: string;
  periodCode: string;
  accountId: string;
  accountCode: string;
  accountNameAr: string;
  accountNameEn: string;
  accountType: AccountType;
  normalBalance: NormalBalance;
  referenceNo: string;
  sourceModule: string;
  sourceType: string;
  sourceId: string;
  description: string;
  debitAed: string;
  creditAed: string;
  runningBalanceAed: string;
  postedBy: string;
  postedAt: string;
}

export interface TrialBalanceAccountRow {
  accountId: string;
  accountCode: string;
  nameAr: string;
  nameEn: string;
  accountType: AccountType;
  normalBalance: NormalBalance;
  totalDebitAed: string;
  totalCreditAed: string;
  netDebitAed: string;
  netCreditAed: string;
}

export interface TrialBalanceReport {
  tenantId: string;
  asOfDate: string | null;
  periodId: string | null;
  currencyCode: 'AED';
  accounts: TrialBalanceAccountRow[];
  totals: {
    totalDebitAed: string;
    totalCreditAed: string;
    netDebitAed: string;
    netCreditAed: string;
    isBalanced: boolean;
  };
}

export interface FinancialAuditLogRecord {
  id: string;
  tenantId: string;
  actorUserId: string | null;
  actorFirebaseUid: string | null;
  action: string;
  entityType: string;
  entityId: string;
  requestId: string | null;
  payload: Record<string, unknown>;
  payloadSha256: string;
  createdAt: string;
}
