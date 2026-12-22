export type ClearanceAction = 'CLEAR' | 'UNCLEAR';
export type BankAdjustmentType = 'PAYMENT' | 'RECEIPT';
export type ReconciliationSessionStatus =
  'IN_PROGRESS' | 'RECONCILED' | 'CANCELLED';

export interface StartReconciliationPayload {
  financeAccountId: string;
  statementEndingDate: string; // YYYY-MM-DD
  statementEndingBalance: number;
  notes?: string;
}

export interface ToggleClearancePayload {
  journalLineIds: string[];
  action: ClearanceAction;
}

export interface CreateAdjustmentPayload {
  requestId?: string;
  transactionDate: string;
  type: BankAdjustmentType;
  offsetAccountId: string;
  amount: number;
  description: string;
  reference?: string;
}

export interface CompleteReconciliationPayload {
  notes?: string;
}

export interface ReconciliationWorkspaceMetrics {
  beginningBalance: string;
  statementEndingBalance: string;
  clearedDeposits: string;
  clearedPayments: string;
  clearedBalance: string;
  difference: string;
  clearedCount: number;
  unpresentedChequesCount: number;
  unpresentedChequesTotal: string;
  unrealizedDepositsCount: number;
  unrealizedDepositsTotal: string;
  glBookBalance: string;
  isBalanced: boolean;
}

export interface CashBookJournalLine {
  journalLineId: string;
  journalEntryId: string;
  transactionDate: string;
  entryNumber: string;
  sourceType: string;
  sourceId: string | null;
  description: string;
  debit: string;
  credit: string;
  isCleared: boolean;
  canReverseAdjustment: boolean;
}

export interface ReconciliationSession {
  id: string;
  financeAccountId: string;
  statementEndingDate: string;
  statementEndingBalance: string;
  status: ReconciliationSessionStatus;
  reconciledAt: string | null;
  notes: string | null;
}

export interface ReconciliationWorkspaceResponse {
  session: ReconciliationSession & {
    accountCode: string;
    accountName: string;
    beginningBalance: string;
  };
  metrics: ReconciliationWorkspaceMetrics;
  transactions: CashBookJournalLine[];
}

export interface BrsReportSection {
  title: string;
  lines: Array<{
    date: string;
    reference: string;
    description: string;
    amount: string;
  }>;
  subtotal: string;
}

export interface BrsReportResponse {
  sessionId: string;
  bankAccount: { code: string; name: string };
  statementDate: string;
  statementBalance: string;
  bookBalance: string;
  difference: string;
  sections: {
    depositsInTransit: BrsReportSection;
    outstandingCheques: BrsReportSection;
    bankAdjustments: BrsReportSection;
  };
  isReconciled: boolean;
}

export interface ReconciliationHistoryItem {
  id: string;
  accountId: string;
  accountCode: string;
  accountName: string;
  statementEndingDate: string;
  statementEndingBalance: string;
  status: ReconciliationSessionStatus;
  clearedCount: number;
  reconciledAt: string | null;
  reconciledBy: string | null;
  notes: string | null;
  createdAt: string;
}
