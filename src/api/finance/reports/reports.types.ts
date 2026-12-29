export interface ReportAccountRow {
  accountId: string;
  accountCode: string;
  accountName: string;
  totalDebit?: string;
  totalCredit?: string;
  netAmount: string;
}

export interface GeneralLedgerLine {
  id: string;
  journalEntryId: string;
  entryNumber: string;
  transactionDate: string;
  sourceType: string;
  status: string;
  journalDescription: string | null;
  lineDescription: string | null;
  debit: string;
  credit: string;
  runningBalance: string;
}

export interface GeneralLedgerReportResponse {
  account: {
    id: string;
    code: string;
    name: string;
    normalBalance: string;
    category?: {
      code: string;
      name: string;
      rootClass: string;
    };
  };
  dateRange?: {
    startDate: string | null;
    endDate: string | null;
  };
  openingBalance: string;
  periodTotalDebit: string;
  periodTotalCredit: string;
  periodNetMovement: string;
  closingBalance: string;
  data: GeneralLedgerLine[];
  meta?: {
    page: number;
    limit: number;
    total: number;
    statement?: Omit<GeneralLedgerReportResponse, 'data' | 'meta'>;
  };
}

export interface TrialBalanceRow {
  accountId: string;
  accountCode: string;
  accountName: string;
  rootClass: string;
  normalBalance: string;
  totalDebit: string;
  totalCredit: string;
  netDebit: string;
  netCredit: string;
}

export interface TrialBalanceReportResponse {
  asAtDate: string;
  summary: {
    totalDebit: string;
    totalCredit: string;
    netDebit: string;
    netCredit: string;
    isBalanced: boolean;
    difference: string;
    accountCount: number;
  };
  accounts: TrialBalanceRow[];
}

export interface ProfitLossReportResponse {
  startDate: string;
  endDate: string;
  revenue: {
    accounts: ReportAccountRow[];
    total: string;
  };
  costOfGoodsSold: {
    accounts: ReportAccountRow[];
    total: string;
  };
  grossProfit: string;
  operatingExpenses: {
    accounts: ReportAccountRow[];
    total: string;
  };
  netProfit: string;
}

export interface BalanceSheetReportResponse {
  asAtDate: string;
  assets: {
    accounts: ReportAccountRow[];
    total: string;
  };
  liabilities: {
    accounts: ReportAccountRow[];
    total: string;
  };
  equity: {
    accounts: ReportAccountRow[];
    bookedEquityTotal: string;
    unclosedNetIncome: string;
    total: string;
  };
  summary: {
    totalAssets: string;
    totalLiabilities: string;
    totalEquity: string;
    totalLiabilitiesAndEquity: string;
    isBalanced: boolean;
    difference: string;
  };
}

export interface VatSummaryReportResponse {
  startDate: string | null;
  endDate: string | null;
  outputVat: {
    accountCode: string;
    accountName: string;
    collectedTaxCredit: string;
    adjustmentsDebit: string;
    netOutputVat: string;
  };
  inputVat: {
    accountCode: string;
    accountName: string;
    paidTaxDebit: string;
    adjustmentsCredit: string;
    netInputVat: string;
  };
  netVatPosition: {
    netVatPayable: string;
    isPayable: boolean;
    isRefundable: boolean;
    status: string;
  };
}

export interface GeneralLedgerQueryParams {
  accountId: string;
  sortOrder?: 'asc' | 'desc';
  startDate?: string;
  endDate?: string;
  fiscalPeriodId?: string;
  page?: number;
  limit?: number;
}

export interface TrialBalanceQueryParams {
  asAtDate?: string;
  fiscalPeriodId?: string;
  includeZeroBalance?: boolean;
}

export interface ProfitLossQueryParams {
  startDate?: string;
  endDate?: string;
  fiscalPeriodId?: string;
}

export interface BalanceSheetQueryParams {
  asAtDate?: string;
  fiscalPeriodId?: string;
}

export interface VatSummaryQueryParams {
  startDate?: string;
  endDate?: string;
  fiscalPeriodId?: string;
}
