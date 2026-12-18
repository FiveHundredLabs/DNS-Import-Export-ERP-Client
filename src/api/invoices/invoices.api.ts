import { apiGet, apiGetPaginated, apiPatch, apiPost } from '../client';
import type {
  CreateInvoiceRequest,
  EligibleInvoiceDeliveryNote,
  InvoiceApi,
  InvoicePdfData,
  InvoiceQuery,
  IssueInvoiceRequest,
  PaginatedInvoicesResponse,
  UpdateDraftInvoiceRequest,
} from './invoices.types';

function buildQuery(params: InvoiceQuery = {}): string {
  const query = new URLSearchParams();
  if (params.page) query.set('page', String(params.page));
  if (params.limit) query.set('limit', String(Math.min(params.limit, 100)));
  if (params.status) query.set('status', params.status);
  if (params.collectibleOnly !== undefined) query.set('collectibleOnly', String(params.collectibleOnly));
  if (params.collectionStatus) query.set('collectionStatus', params.collectionStatus);
  if (params.orderId) query.set('orderId', params.orderId);
  if (params.customerId) query.set('customerId', params.customerId);
  if (params.salesRepId) query.set('salesRepId', params.salesRepId);
  if (params.search?.trim()) query.set('search', params.search.trim());
  if (params.startDate) query.set('startDate', params.startDate);
  if (params.endDate) query.set('endDate', params.endDate);
  return query.toString();
}

export const invoicesApi = {
  list: async (params: InvoiceQuery = {}, signal?: AbortSignal): Promise<PaginatedInvoicesResponse> => {
    const qs = buildQuery(params);
    const result = await apiGetPaginated<InvoiceApi>(`/invoices${qs ? `?${qs}` : ''}`, {
      signal,
      suppressErrorToast: true,
    });
    const limit = result.meta.pageSize || params.limit || 20;
    return {
      data: result.data,
      meta: {
        total: result.meta.total,
        page: result.meta.page,
        limit,
        totalPages: Math.max(1, Math.ceil(result.meta.total / limit)),
      },
    };
  },

  eligibleDeliveryNotes: async (
    params: { orderId: string; page?: number; limit?: number },
    signal?: AbortSignal,
  ): Promise<{
    data: EligibleInvoiceDeliveryNote[];
    meta: { total: number; page: number; limit: number; totalPages: number };
  }> => {
    const query = new URLSearchParams({ orderId: params.orderId });
    if (params.page) query.set('page', String(params.page));
    if (params.limit) query.set('limit', String(Math.min(params.limit, 100)));
    const result = await apiGetPaginated<EligibleInvoiceDeliveryNote>(
      `/invoices/eligible-delivery-notes?${query.toString()}`,
      { signal, suppressErrorToast: true },
    );
    const limit = result.meta.pageSize || params.limit || 20;
    return {
      data: result.data,
      meta: {
        total: result.meta.total,
        page: result.meta.page,
        limit,
        totalPages: Math.max(1, Math.ceil(result.meta.total / limit)),
      },
    };
  },

  getById: (id: string, signal?: AbortSignal) =>
    apiGet<InvoiceApi>(`/invoices/${encodeURIComponent(id)}`, { signal, suppressErrorToast: true }),

  create: (payload: CreateInvoiceRequest) =>
    apiPost<InvoiceApi>('/invoices', payload, { suppressErrorToast: true }),

  updateDraft: (id: string, payload: UpdateDraftInvoiceRequest) =>
    apiPatch<InvoiceApi>(`/invoices/${encodeURIComponent(id)}`, payload, { suppressErrorToast: true }),

  issue: (id: string, payload?: IssueInvoiceRequest) =>
    apiPost<InvoiceApi>(`/invoices/${encodeURIComponent(id)}/issue`, payload ?? {}, {
      suppressErrorToast: true,
    }),

  getPdfData: async (id: string, signal?: AbortSignal) => {
    const data = await apiGet<InvoicePdfData>(`/invoices/${encodeURIComponent(id)}/pdf`, { signal, suppressErrorToast: true });
    if (!data.company?.logoUrl || !data.invoice?.orderNumber || typeof data.invoice.terms !== 'string') {
      throw new Error('The invoice service returned incomplete document details. Please contact your administrator to update the API before printing.');
    }
    return data;
  },
};
