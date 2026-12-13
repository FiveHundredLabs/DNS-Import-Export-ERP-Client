import { apiDelete, apiGet, apiGetPaginated, apiPatch, apiPost } from '../client';
import type { Quotation, QuotationSummary } from '../../types/quotation';
import {
  mapApiQuotationToQuotation,
  type ApiQuotation,
  type ApiQuotationDocumentData,
  type ApiQuotationSummary,
  type ConvertQuotationPayload,
  type CreateQuotationPayload,
  type QuotationListParams,
  type UpdateQuotationPayload,
  type QuotationDocumentData,
} from './quotations.types';

function normalizeQuotationParams(params: QuotationListParams = {}) {
  const { sortByDate, sortBy, sortOrder, ...rest } = params;
  return {
    ...rest,
    ...(sortBy || sortByDate ? { sortBy: sortBy ?? 'createdAt' } : {}),
    ...(sortOrder || sortByDate ? { sortOrder: sortOrder ?? sortByDate } : {}),
  };
}

export const quotationsApi = {
  list: async (
    params: QuotationListParams = {},
    signal?: AbortSignal,
  ): Promise<{ data: Quotation[]; meta: { total: number; page: number; pageSize: number } }> => {
    const res = await apiGetPaginated<ApiQuotation>('/quotations', {
      params: normalizeQuotationParams(params),
      signal,
    });
    return {
      data: (res.data ?? []).map(mapApiQuotationToQuotation),
      meta: res.meta,
    };
  },

  getSummary: async (
    params: QuotationListParams = {},
    signal?: AbortSignal,
  ): Promise<QuotationSummary> => {
    return apiGet<ApiQuotationSummary>('/quotations/summary', {
      params: normalizeQuotationParams(params),
      signal,
    });
  },

  findPendingApprovals: async (
    params: QuotationListParams = {},
    signal?: AbortSignal,
  ): Promise<{ data: Quotation[]; meta: { total: number; page: number; pageSize: number } }> => {
    const res = await apiGetPaginated<ApiQuotation>('/quotations/approvals', {
      params: normalizeQuotationParams(params),
      signal,
    });
    return {
      data: (res.data ?? []).map(mapApiQuotationToQuotation),
      meta: res.meta,
    };
  },

  getById: async (id: string, signal?: AbortSignal): Promise<Quotation> => {
    const res = await apiGet<ApiQuotation>(`/quotations/${id}`, { signal });
    return mapApiQuotationToQuotation(res);
  },

  getDocumentData: async (id: string, signal?: AbortSignal): Promise<QuotationDocumentData> => {
    const res = await apiGet<ApiQuotationDocumentData>(`/quotations/${encodeURIComponent(id)}/document`, {
      signal,
      suppressErrorToast: true,
    });
    if (!res.company?.logoUrl || !res.quotation?.quotationNumber || !Array.isArray(res.quotation.items)) {
      throw new Error('The quotation service returned incomplete document details. Please contact your administrator.');
    }
    return {
      company: res.company,
      quotation: mapApiQuotationToQuotation(res.quotation),
    };
  },

  getHistory: async (id: string, page = 1, pageSize = 50, signal?: AbortSignal) => {
    return apiGetPaginated<Record<string, unknown>>(`/quotations/${id}/history`, {
      params: { page, pageSize },
      signal,
    });
  },

  create: async (payload: CreateQuotationPayload): Promise<Quotation> => {
    const res = await apiPost<ApiQuotation>('/quotations', payload);
    return mapApiQuotationToQuotation(res);
  },

  update: async (id: string, payload: UpdateQuotationPayload): Promise<Quotation> => {
    const res = await apiPatch<ApiQuotation>(`/quotations/${id}`, payload);
    return mapApiQuotationToQuotation(res);
  },

  submit: async (id: string, remark?: string): Promise<Quotation> => {
    const res = await apiPost<ApiQuotation>(`/quotations/${id}/submit`, { remark });
    return mapApiQuotationToQuotation(res);
  },

  approve: async (id: string, remark?: string): Promise<Quotation> => {
    const res = await apiPost<ApiQuotation>(`/quotations/${id}/approve`, { remark });
    return mapApiQuotationToQuotation(res);
  },

  reject: async (id: string, reason: string): Promise<Quotation> => {
    const res = await apiPost<ApiQuotation>(`/quotations/${id}/reject`, { reason });
    return mapApiQuotationToQuotation(res);
  },

  escalate: async (
    id: string,
    targetApproverRole: 'MANAGER' | 'DIRECTOR',
    reason: string,
  ): Promise<Quotation> => {
    const res = await apiPost<ApiQuotation>(`/quotations/${id}/escalate`, {
      targetApproverRole,
      reason,
    });
    return mapApiQuotationToQuotation(res);
  },

  convertToOrder: async (id: string, payload: ConvertQuotationPayload = {}) => {
    return apiPost<Record<string, unknown>>(`/quotations/${id}/convert`, payload);
  },

  remove: async (id: string): Promise<void> => {
    await apiDelete(`/quotations/${id}`);
  },
};
