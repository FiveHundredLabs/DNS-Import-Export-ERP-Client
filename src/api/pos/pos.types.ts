export interface CashDenominationInput {
  note5000: number;
  note2000: number;
  note1000: number;
  note500: number;
  note100: number;
  note50: number;
  note20: number;
  note10: number;
  coin5: number;
  coin2: number;
  coin1: number;
}

export interface DenominationLine {
  key: keyof CashDenominationInput;
  label: string;
  faceValue: number;
  kind: 'NOTE' | 'COIN';
  quantity: number;
  subtotal: string;
}

export interface DenominationBreakdown {
  id: string;
  countType: 'OPENING_FLOAT' | 'CASH_IN' | 'CASH_OUT' | 'CLOSING_COUNT';
  lines: DenominationLine[];
  notesTotal: string;
  coinsTotal: string;
  totalAmount: string;
  countedAt: string;
}

export type PosSessionStatus =
  | 'PENDING_DAY_START_APPROVAL'
  | 'DAY_START_REJECTED'
  | 'OPEN'
  | 'PENDING_RECONCILIATION'
  | 'PENDING_VARIANCE_APPROVAL'
  | 'CLOSED';

export type PosReconciliationStatus =
  | 'PENDING'
  | 'AWAITING_COUNT'
  | 'APPROVED_BALANCED'
  | 'PENDING_SALES_MANAGER'
  | 'VARIANCE_APPROVED'
  | 'RECOUNT_REQUIRED';

export interface PosTerminal {
  id: string;
  terminalCode: string;
  name: string;
  status: 'ACTIVE' | 'INACTIVE';
}

export interface PosSessionItem {
  id: string;
  sessionNumber: string;
  businessDate: string;
  status: PosSessionStatus;
  reconciliationStatus: PosReconciliationStatus;
  terminal: { id: string; terminalCode: string; name: string };
  cashier: { id: string; fullName: string; email: string };
  openingFloat: string;
  cashInTotal: string;
  cashOutTotal: string;
  cashSalesTotal: string;
  cardSalesTotal: string;
  cashRefundsTotal: string;
  expectedDrawerCash: string;
  actualClosingCash: string | null;
  varianceAmount: string | null;
  salesCount: number;
  warrantyIssuedCount: number;
  requestedAt: string;
  dayStartApprovedAt: string | null;
  dayStartApprovedBy: { id: string; fullName: string } | null;
  closedAt: string | null;
}

export interface PosCurrentSessionResponse {
  session: (PosSessionItem & {
    canTransact: boolean;
    stateVersion: number;
    openingCount: DenominationBreakdown | null;
    cashierNotes: string | null;
  }) | null;
  canTransact: boolean;
  stateVersion: number;
}

export interface PosDailyTokenCurrentResponse {
  active: boolean;
  businessDate: string;
  token: {
    tokenId: string;
    tokenHint: string;
    businessDate: string;
    status: string;
    issuedReason: string | null;
    issuedAt: string;
    expiresAt: string;
    issuedBy: { id: string; fullName: string; email: string };
  } | null;
}

export interface PosDailyTokenIssuedResponse {
  tokenId: string;
  rawToken: string;
  tokenHint: string;
  businessDate: string;
  status: string;
  supersededPreviousTokenId: string | null;
  issuedAt: string;
  expiresAt: string;
}

export type PosCashMovementType = 'CASH_IN' | 'CASH_OUT';
export type PosCashMovementStatus = 'PENDING_APPROVAL' | 'APPROVED' | 'REJECTED' | 'CANCELLED';

export interface PosCashMovementItem {
  id: string;
  movementNumber: string;
  session: {
    id: string;
    sessionNumber: string;
    businessDate: string;
    terminal: { terminalCode: string; name: string };
  };
  type: PosCashMovementType;
  status: PosCashMovementStatus;
  requestedAmount: string;
  confirmedAmount: string | null;
  reason: string;
  requestedBy: { id: string; fullName: string };
  approvedBy: { id: string; fullName: string } | null;
  approvalNotes: string | null;
  rejectionReason: string | null;
  denominationCount: DenominationBreakdown | null;
  requestedAt: string;
  decidedAt: string | null;
}

export interface PosReconciliationAttemptItem {
  id: string;
  attemptNumber: number;
  expectedDrawerCash: string;
  actualClosingCash: string;
  varianceAmount: string;
  varianceType: 'BALANCED' | 'SURPLUS' | 'SHORTAGE';
  varianceReason: string | null;
  submittedBy: { id: string; fullName: string };
  submittedAt: string;
  decision: 'PENDING' | 'APPROVED' | 'REJECTED_FOR_RECOUNT';
  decidedBy: { id: string; fullName: string } | null;
  decidedAt: string | null;
  decisionNotes: string | null;
  denominationBreakdown: DenominationBreakdown;
}

export interface PosReconciliationSummary {
  sessionId: string;
  sessionNumber: string;
  businessDate: string;
  status: PosSessionStatus;
  reconciliationStatus: PosReconciliationStatus;
  terminal: { id: string; terminalCode: string; name: string };
  cashier: { id: string; fullName: string; email: string };
  dayCloseRequestedAt: string | null;
  reconciledBy: { id: string; fullName: string } | null;
  reconciledAt: string | null;
  varianceApprovedBy: { id: string; fullName: string } | null;
  varianceApprovedAt: string | null;
  closedAt: string | null;
  ledgerSummary: {
    openingFloat: string;
    totalApprovedCashIn: string;
    totalApprovedCashOut: string;
    totalCashSales: string;
    totalCashRefunds: string;
    expectedDrawerCash: string;
    nonDrawerTotals: {
      totalCardSales: string;
      warrantyReplacementsIssuedCount: number;
    };
  };
  actualClosingCash: string | null;
  varianceAmount: string | null;
  varianceReason: string | null;
  reconciliationAttempts: PosReconciliationAttemptItem[];
}
