export type FiscalPeriodStatus = 'OPEN' | 'SOFT_LOCKED' | 'HARD_LOCKED' | 'CLOSED';

export interface FiscalPeriod {
  id: string;
  name: string;
  startDate: string;
  endDate: string;
  status: FiscalPeriodStatus;
  isYearEnd: boolean;
  lockReason?: string | null;
  lockedAt?: string | null;
  lockedBy?: string | null;
  closedAt?: string | null;
  closedBy?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface FiscalMonth {
  month: string;
  startDate: string;
  endDate: string;
  status: FiscalPeriodStatus;
  lockedByMonth: boolean;
  lockReason: string | null;
}

export interface CreateFiscalPeriodPayload {
  name: string;
  startDate: string;
  endDate: string;
  isYearEnd?: boolean;
}

export interface LockFiscalPeriodPayload {
  status: 'SOFT_LOCKED' | 'HARD_LOCKED';
  lockReason?: string;
}

export interface ReopenFiscalPeriodPayload {
  reopenReason: string;
}

export interface FiscalPeriodQueryParams {
  status?: FiscalPeriodStatus;
  isYearEnd?: boolean;
  startDate?: string;
  endDate?: string;
  page?: number;
  limit?: number;
}

export interface YearEndClosePreview {
  fiscalPeriod: FiscalPeriod;
  accounts: Array<{ id: string; code: string; name: string; debit: string; credit: string }>;
  netProfit: string;
}

export interface YearEndCloseResponse {
  fiscalPeriod: FiscalPeriod;
  closingJournal: { id: string; entryNumber: string } | null;
  netProfit: string;
  accountsCleared: number;
}

export interface FiscalMonthAutoLock {
  enabled: boolean;
  dayOfMonth: number;
}
