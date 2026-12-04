import { apiGet, apiPost } from '../client';
import type {
  ApproveInvoicePaymentPayload,
  CollectionSummaryQueryParams,
  InvoicePaymentQueryParams,
  InvoicePaymentRecord,
  PaginatedInvoicePaymentsResponse,
  RecordInvoicePaymentPayload,
  RejectInvoicePaymentPayload,
  ReverseInvoicePaymentPayload,
} from './invoice-payments.types';

export const invoicePaymentsApi = {
  list: async (
    params?: InvoicePaymentQueryParams,
    signal?: AbortSignal,
  ): Promise<PaginatedInvoicePaymentsResponse> => {
    return apiGet<PaginatedInvoicePaymentsResponse>('/invoice-payments', { params, signal });
  },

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
  ): Promise<unknown> => {
    return apiGet('/invoice-payments/collection-summary', { params, signal });
  },

  getCashHeld: async (
    params?: CollectionSummaryQueryParams,
    signal?: AbortSignal,
  ): Promise<unknown> => {
    return apiGet('/invoice-payments/cash-held', { params, signal });
  },
};
