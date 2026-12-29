import { apiClient, apiGet, apiPost } from '../client';
import type {
  ApproveInvoicePaymentPayload,
  BulkPaymentResponse,
  CollectionSummaryQueryParams,
  CollectionSummaryResponse,
  FinanceHandoverPage,
  FinanceRecipient,
  InvoicePaymentActorSummary,
  InvoicePaymentStatus,
  InvoicePaymentQueryParams,
  InvoicePaymentRecord,
  MyHandoverCollectionsResponse,
  PaginatedInvoicePaymentsResponse,
  RecordBulkPaymentPayload,
  RecordInvoicePaymentPayload,
  RejectInvoicePaymentPayload,
  RequestHandoverPayload,
  RequestHandoverResponse,
  ReverseInvoicePaymentPayload,
  TeamWalletCollectionsQueryParams,
  TeamWalletCollectionsResponse,
  TeamWalletResponse,
} from './invoice-payments.types';

export const invoicePaymentsApi = {
  list: async (
    params?: InvoicePaymentQueryParams,
    signal?: AbortSignal,
  ): Promise<PaginatedInvoicePaymentsResponse> => {
    const response = await apiClient.get('/invoice-payments', { params, signal });
    const raw = response.data as Record<string, any>;
    const payload =
      raw?.data && !Array.isArray(raw.data) && Array.isArray(raw.data.data)
        ? raw.data
        : raw;
    const items: InvoicePaymentRecord[] = Array.isArray(payload?.data)
      ? payload.data
      : Array.isArray(raw?.data)
        ? raw.data
        : Array.isArray(payload?.items)
          ? payload.items
          : [];
    const rawMeta = payload?.meta ?? raw?.meta ?? {};
    const limit = Number(rawMeta.limit ?? rawMeta.pageSize ?? params?.limit ?? 20) || 20;
    const total = Number(rawMeta.total ?? items.length) || 0;
    const page = Number(rawMeta.page ?? params?.page ?? 1) || 1;
    const totalPages = Number(rawMeta.totalPages ?? Math.max(1, Math.ceil(total / limit))) || 1;
    return {
      data: items,
      meta: { total, page, limit, totalPages },
    };
  },

  listFinanceHandovers: (
    page: number,
    status?: InvoicePaymentStatus,
    signal?: AbortSignal,
    handoverNumber?: string,
    collectedBy?: string,
  ) => apiGet<FinanceHandoverPage>('/invoice-payments/finance-handovers', {
    params: { page, status, handoverNumber, collectedBy },
    signal,
  }),

  listFinanceHandoverCollectors: (signal?: AbortSignal) =>
    apiGet<Pick<InvoicePaymentActorSummary, 'id' | 'fullName'>[]>('/invoice-payments/finance-handover-collectors', {
      signal,
      suppressErrorToast: true,
    }),

  getById: async (id: string, signal?: AbortSignal): Promise<InvoicePaymentRecord> => {
    return apiGet<InvoicePaymentRecord>(`/invoice-payments/${encodeURIComponent(id)}`, { signal });
  },

  record: async (
    payload: RecordInvoicePaymentPayload,
    signal?: AbortSignal,
  ): Promise<InvoicePaymentRecord> => {
    return apiPost<InvoicePaymentRecord>('/invoice-payments', payload, {
      signal,
      successMessage: 'Payment collection recorded',
    });
  },

  recordBulk: async (
    payload: RecordBulkPaymentPayload,
    signal?: AbortSignal,
  ): Promise<BulkPaymentResponse> => {
    return apiPost<BulkPaymentResponse>('/invoice-payments/bulk', payload, {
      signal,
      successMessage: 'Payment collection submitted successfully',
    });
  },

  recordFinancePayment: (payload: RecordBulkPaymentPayload): Promise<BulkPaymentResponse> =>
    apiPost<BulkPaymentResponse>('/invoice-payments/finance-direct', payload, {
      successMessage: 'Payment approved and posted',
    }),

  getFinanceRecipients: async (signal?: AbortSignal): Promise<FinanceRecipient[]> => {
    return apiGet<FinanceRecipient[]>('/invoice-payments/finance-recipients', {
      signal,
      suppressErrorToast: true,
    });
  },

  getMyHandoverCollections: async (
    signal?: AbortSignal,
  ): Promise<MyHandoverCollectionsResponse> => {
    return apiGet<MyHandoverCollectionsResponse>('/invoice-payments/my-handover-collections', {
      signal,
      suppressErrorToast: true,
    });
  },

  getTeamWallet: async (signal?: AbortSignal): Promise<TeamWalletResponse> => {
    return apiGet<TeamWalletResponse>('/invoice-payments/team-wallet', {
      signal,
      suppressErrorToast: true,
    });
  },

  getTeamWalletCollections: async (
    params: TeamWalletCollectionsQueryParams = {},
    signal?: AbortSignal,
  ): Promise<TeamWalletCollectionsResponse> => {
    const response = await apiClient.get('/invoice-payments/team-wallet/collections', {
      params,
      signal,
      suppressErrorToast: true,
    });
    const raw = response.data as Record<string, any>;
    const items = Array.isArray(raw?.data) ? raw.data : [];
    const rawMeta = raw?.meta ?? {};
    const limit = Number(rawMeta.limit ?? params.limit ?? 25) || 25;
    const total = Number(rawMeta.total ?? items.length) || 0;
    const page = Number(rawMeta.page ?? params.page ?? 1) || 1;
    const totalPages = Number(rawMeta.totalPages ?? Math.max(1, Math.ceil(total / limit))) || 1;
    return {
      data: items,
      meta: { total, page, limit, totalPages },
    };
  },

  requestHandover: async (
    payload: RequestHandoverPayload,
    signal?: AbortSignal,
  ): Promise<RequestHandoverResponse> => {
    return apiPost<RequestHandoverResponse>('/invoice-payments/handovers', payload, {
      signal,
      successMessage: 'Handover request submitted to Finance',
    });
  },

  approve: async (
    id: string,
    payload: ApproveInvoicePaymentPayload = {},
    signal?: AbortSignal,
  ): Promise<InvoicePaymentRecord> => {
    return apiPost<InvoicePaymentRecord>(
      `/invoice-payments/${encodeURIComponent(id)}/approve`,
      payload,
      {
        signal,
        successMessage: 'Payment approved and applied to invoice',
      },
    );
  },

  reject: async (
    id: string,
    payload: RejectInvoicePaymentPayload,
    signal?: AbortSignal,
  ): Promise<InvoicePaymentRecord> => {
    return apiPost<InvoicePaymentRecord>(
      `/invoice-payments/${encodeURIComponent(id)}/reject`,
      payload,
      {
        signal,
        successMessage: 'Payment collection rejected',
      },
    );
  },

  reverse: async (
    id: string,
    payload: ReverseInvoicePaymentPayload,
    signal?: AbortSignal,
  ): Promise<InvoicePaymentRecord> => {
    return apiPost<InvoicePaymentRecord>(
      `/invoice-payments/${encodeURIComponent(id)}/reverse`,
      payload,
      {
        signal,
        successMessage: 'Payment reversed and invoice balance restored',
      },
    );
  },

  getCollectionSummary: async (
    params?: CollectionSummaryQueryParams,
    signal?: AbortSignal,
  ): Promise<CollectionSummaryResponse> => {
    return apiGet<CollectionSummaryResponse>('/invoice-payments/collection-summary', {
      params,
      signal,
    });
  },

  getCashHeld: async (
    params?: CollectionSummaryQueryParams,
    signal?: AbortSignal,
  ): Promise<unknown> => {
    return apiGet('/invoice-payments/cash-held', { params, signal });
  },
};
