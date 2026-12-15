import { apiGet, apiGetPaginated, apiPost, apiPut } from '../../client';
import type {
  FiscalPeriod,
  FiscalMonth,
  FiscalMonthAutoLock,
  CreateFiscalPeriodPayload,
  LockFiscalPeriodPayload,
  ReopenFiscalPeriodPayload,
  FiscalPeriodQueryParams,
  YearEndCloseResponse,
  YearEndClosePreview,
} from './fiscal-periods.types';

export const fiscalPeriodsApi = {
  list: async (params?: FiscalPeriodQueryParams, signal?: AbortSignal): Promise<FiscalPeriod[]> => {
    return apiGet<FiscalPeriod[]>('/finance/fiscal-periods', { params, signal });
  },

  listPage: (params: FiscalPeriodQueryParams, signal?: AbortSignal) =>
    apiGetPaginated<FiscalPeriod>('/finance/fiscal-periods', { params, signal }),

  getById: async (id: string, signal?: AbortSignal): Promise<FiscalPeriod> => {
    return apiGet<FiscalPeriod>(`/finance/fiscal-periods/${id}`, { signal });
  },

  create: async (payload: CreateFiscalPeriodPayload, signal?: AbortSignal): Promise<FiscalPeriod> => {
    return apiPost<FiscalPeriod>('/finance/fiscal-periods', payload, {
      signal,
      successMessage: 'Fiscal period created successfully',
    });
  },

  lock: async (id: string, payload: LockFiscalPeriodPayload, signal?: AbortSignal): Promise<FiscalPeriod> => {
    return apiPost<FiscalPeriod>(`/finance/fiscal-periods/${id}/lock`, payload, {
      signal,
      successMessage: `Fiscal period ${payload.status === 'HARD_LOCKED' ? 'hard locked' : 'soft locked'} successfully`,
    });
  },

  reopen: async (id: string, payload: ReopenFiscalPeriodPayload, signal?: AbortSignal): Promise<FiscalPeriod> => {
    return apiPost<FiscalPeriod>(`/finance/fiscal-periods/${id}/reopen`, payload, {
      signal,
      successMessage: 'Fiscal period reopened successfully',
    });
  },

  getMonthAutoLock: (signal?: AbortSignal) =>
    apiGet<FiscalMonthAutoLock>('/finance/fiscal-periods/monthly-auto-lock', { signal, suppressErrorRedirect: true, suppressErrorToast: true }),

  setMonthAutoLock: (settings: FiscalMonthAutoLock) =>
    apiPut<FiscalMonthAutoLock>('/finance/fiscal-periods/monthly-auto-lock', settings, {
      successMessage: 'Automatic monthly lock settings saved',
    }),

  listMonths: (id: string, signal?: AbortSignal) =>
    apiGet<FiscalMonth[]>(`/finance/fiscal-periods/${id}/months`, { signal, suppressErrorRedirect: true }),

  lockMonth: (id: string, month: string, lockReason?: string) =>
    apiPost<Pick<FiscalMonth, 'month' | 'status'>>(
      `/finance/fiscal-periods/${id}/months/${month}/lock`, { lockReason },
    ),

  reopenMonth: (id: string, month: string, reopenReason: string) =>
    apiPost<Pick<FiscalMonth, 'month' | 'status'>>(
      `/finance/fiscal-periods/${id}/months/${month}/reopen`, { reopenReason },
    ),

  previewYearEndClose: (id: string, signal?: AbortSignal) =>
    apiGet<YearEndClosePreview>(`/finance/fiscal-periods/${id}/year-end-close/preview`, { signal, suppressErrorRedirect: true, suppressErrorToast: true }),

  executeYearEndClose: async (id: string, signal?: AbortSignal): Promise<YearEndCloseResponse> => {
    return apiPost<YearEndCloseResponse>(`/finance/fiscal-periods/${id}/year-end-close`, {}, {
      signal,
      successMessage: 'Year-end close executed: Nominals rolled over into Retained Earnings',
    });
  },
};
