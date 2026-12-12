import { apiClient, apiGet, apiPost } from '../client';
import type {
  CreateWarrantyClaimPayload,
  PaginatedWarrantyNotesResponse,
  QueryWarrantyClaimsParams,
  RegisterWarrantyNotePayload,
  ReplacementProductOption,
  WarrantyClaimCandidate,
  WarrantyClaimLookupResponse,
  WarrantyClaimRecord,
  WarrantyClaimsListResponse,
  WarrantyNoteRecord,
  WarrantyNotesQuery,
  WarrantyOverviewGroup,
  WarrantyOverviewQuery,
  WarrantyOverviewResponse,
  WarrantyUnitLookupResponse,
} from './warranty.types';

function unwrapPaginated<T>(
  rawBody: Record<string, any>,
  fallbackPage = 1,
  fallbackLimit = 20,
): { data: T[]; meta: { total: number; page: number; limit: number; totalPages: number }; extra: Record<string, any> } {
  const payload =
    rawBody?.data && !Array.isArray(rawBody.data) && Array.isArray(rawBody.data.data)
      ? rawBody.data
      : rawBody;
  const items: T[] = Array.isArray(payload?.data)
    ? payload.data
    : Array.isArray(rawBody?.data)
      ? rawBody.data
      : [];
  const rawMeta = payload?.meta ?? rawBody?.meta ?? {};
  const limit = Number(rawMeta.limit ?? rawMeta.pageSize ?? fallbackLimit) || fallbackLimit;
  const total = Number(rawMeta.total ?? items.length) || 0;
  const page = Number(rawMeta.page ?? fallbackPage) || 1;
  const totalPages = Number(rawMeta.totalPages ?? Math.max(1, Math.ceil(total / limit))) || 1;
  return {
    data: items,
    meta: { total, page, limit, totalPages },
    extra: payload ?? {},
  };
}

export const warrantyApi = {
  getOverview: async (
    params: WarrantyOverviewQuery = {},
    signal?: AbortSignal,
  ): Promise<WarrantyOverviewResponse> => {
    const response = await apiClient.get('/warranty/overview', {
      params,
      signal,
      suppressErrorToast: true,
    });
    const { data, meta, extra } = unwrapPaginated<WarrantyOverviewGroup>(
      response.data,
      params.page,
      params.limit,
    );
    const computedSummary = data.reduce(
      (acc, g) => ({
        totalGroups: acc.totalGroups + 1,
        totalUnitsSold: acc.totalUnitsSold + (g.unitsSoldCount || 0),
        totalRegistered: acc.totalRegistered + (g.registeredCount || 0),
        totalPending: acc.totalPending + (g.pendingCount || 0),
      }),
      { totalGroups: 0, totalUnitsSold: 0, totalRegistered: 0, totalPending: 0 },
    );
    return {
      data,
      meta,
      summary: extra.summary ?? computedSummary,
    };
  },

  lookupUnitByBarcode: async (
    barcode: string,
    signal?: AbortSignal,
  ): Promise<WarrantyUnitLookupResponse> => {
    return apiGet<WarrantyUnitLookupResponse>(
      `/warranty/units/barcode/${encodeURIComponent(barcode.trim())}`,
      { signal, suppressErrorToast: true },
    );
  },

  registerNote: async (
    payload: RegisterWarrantyNotePayload,
    signal?: AbortSignal,
  ): Promise<WarrantyNoteRecord> => {
    return apiPost<WarrantyNoteRecord>('/warranty/notes', payload, {
      signal,
      successMessage: 'Warranty Note registered successfully',
    });
  },

  listNotes: async (
    params: WarrantyNotesQuery = {},
    signal?: AbortSignal,
  ): Promise<PaginatedWarrantyNotesResponse> => {
    const response = await apiClient.get('/warranty/notes', {
      params,
      signal,
      suppressErrorToast: true,
    });
    const { data, meta } = unwrapPaginated<WarrantyNoteRecord>(
      response.data,
      params.page,
      params.limit,
    );
    return { data, meta };
  },

  lookupClaimByBarcode: async (
    barcode: string,
    signal?: AbortSignal,
  ): Promise<WarrantyClaimLookupResponse> => {
    return apiGet<WarrantyClaimLookupResponse>('/warranty/claims/lookup', {
      params: { barcode: barcode.trim() },
      signal,
      suppressErrorToast: true,
    });
  },

  searchClaimCandidates: async (
    search: string,
    signal?: AbortSignal,
  ): Promise<WarrantyClaimCandidate[]> => {
    return apiGet<WarrantyClaimCandidate[]>('/warranty/claims/candidates', {
      params: { search: search.trim() },
      signal,
      suppressErrorToast: true,
    });
  },

  listReplacementProducts: async (
    params: { page?: number; limit?: number; search?: string } = {},
    signal?: AbortSignal,
  ): Promise<{
    data: ReplacementProductOption[];
    meta: { total: number; page: number; limit: number; totalPages: number };
  }> => {
    const response = await apiClient.get('/warranty/replacement-products', {
      params,
      signal,
      suppressErrorToast: true,
    });
    const { data, meta } = unwrapPaginated<ReplacementProductOption>(
      response.data,
      params.page,
      params.limit,
    );
    return { data, meta };
  },

  createClaim: async (
    payload: CreateWarrantyClaimPayload,
    signal?: AbortSignal,
  ): Promise<WarrantyClaimRecord> => {
    return apiPost<WarrantyClaimRecord>('/warranty/claims', payload, {
      signal,
      successMessage: 'Warranty claim created and claim code generated',
    });
  },

  listClaims: async (
    params: QueryWarrantyClaimsParams = {},
    signal?: AbortSignal,
  ): Promise<WarrantyClaimsListResponse> => {
    const response = await apiClient.get('/warranty/claims', {
      params,
      signal,
      suppressErrorToast: true,
    });
    const { data, meta, extra } = unwrapPaginated<WarrantyClaimRecord>(
      response.data,
      params.page,
      params.limit,
    );
    const computedKpi = {
      totalClaims: meta.total,
      awaitingIssuance: data.filter((c) => c.status === 'APPROVED').length,
      issued: data.filter((c) => c.status === 'REPLACED').length,
      expired: data.filter((c) => c.status === 'EXPIRED').length,
      cancelled: data.filter((c) => c.status === 'CANCELLED').length,
    };
    return {
      data,
      meta,
      kpi: extra.kpi ?? computedKpi,
    };
  },

  getClaimById: async (id: string, signal?: AbortSignal): Promise<WarrantyClaimRecord> => {
    return apiGet<WarrantyClaimRecord>(`/warranty/claims/${encodeURIComponent(id)}`, {
      signal,
      suppressErrorToast: true,
    });
  },

  cancelClaim: async (
    id: string,
    reason: string,
    signal?: AbortSignal,
  ): Promise<WarrantyClaimRecord> => {
    return apiPost<WarrantyClaimRecord>(
      `/warranty/claims/${encodeURIComponent(id)}/cancel`,
      { reason },
      { signal, successMessage: 'Warranty claim cancelled and reserved stock released' },
    );
  },

  reissueClaim: async (
    id: string,
    replacementProductId?: string,
    replacementBatchId?: string,
    signal?: AbortSignal,
  ): Promise<WarrantyClaimRecord> => {
    return apiPost<WarrantyClaimRecord>(
      `/warranty/claims/${encodeURIComponent(id)}/reissue`,
      replacementProductId || replacementBatchId ? { replacementProductId, replacementBatchId } : {},
      { signal, successMessage: 'New 14-day Claim Code issued successfully' },
    );
  },
};
