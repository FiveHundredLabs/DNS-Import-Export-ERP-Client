import { apiClient, apiGet, type ApiSuccessResponse } from '../../client';
import type {
  GeneralLedgerLine,
  GeneralLedgerReportResponse,
  TrialBalanceReportResponse,
  ProfitLossReportResponse,
  BalanceSheetReportResponse,
  VatSummaryReportResponse,
  GeneralLedgerQueryParams,
  TrialBalanceQueryParams,
  ProfitLossQueryParams,
  BalanceSheetQueryParams,
  VatSummaryQueryParams,
} from './reports.types';

export const reportsApi = {
  getGeneralLedgerPage: async (params: GeneralLedgerQueryParams, signal?: AbortSignal) => {
    const { data: response } = await apiClient.get<ApiSuccessResponse<GeneralLedgerReportResponse | GeneralLedgerLine[]>>(
      '/finance/ledger/general-ledger', { params, signal },
    );
    const meta = response.meta as GeneralLedgerReportResponse['meta'];
    if (Array.isArray(response.data)) {
      return { data: response.data, meta, summary: meta?.statement };
    }
    return { data: response.data.data, meta: response.data.meta, summary: response.data };
  },

  getGeneralLedger: (params: GeneralLedgerQueryParams, signal?: AbortSignal) =>
    apiGet<GeneralLedgerReportResponse>('/finance/ledger/general-ledger', { params, signal }),

  getTrialBalance: async (params?: TrialBalanceQueryParams, signal?: AbortSignal): Promise<TrialBalanceReportResponse> => {
    return apiGet<TrialBalanceReportResponse>('/finance/ledger/trial-balance', { params, signal });
  },

  getProfitLoss: async (params?: ProfitLossQueryParams, signal?: AbortSignal): Promise<ProfitLossReportResponse> => {
    return apiGet<ProfitLossReportResponse>('/finance/ledger/profit-loss', { params, signal });
  },

  getBalanceSheet: async (params?: BalanceSheetQueryParams, signal?: AbortSignal): Promise<BalanceSheetReportResponse> => {
    return apiGet<BalanceSheetReportResponse>('/finance/ledger/balance-sheet', { params, signal });
  },

  getVatSummary: async (params?: VatSummaryQueryParams, signal?: AbortSignal): Promise<VatSummaryReportResponse> => {
    return apiGet<VatSummaryReportResponse>('/finance/ledger/vat-summary', { params, signal });
  },
};
