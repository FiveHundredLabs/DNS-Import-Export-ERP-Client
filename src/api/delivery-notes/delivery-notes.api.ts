import { apiClient, apiGet, apiGetPaginated, apiPost } from '../client';
import type { ApiSuccessResponse } from '../client';
import type {
  CreateDeliveryNoteRequest,
  DeliveryNoteApi,
  DeliveryNoteQuery,
  DeliveryNoteUnitsQuery,
  DeliveryNoteUnitsResult,
  EligibleDispatchOrder,
  PaginatedApiResult,
  ReviewRejectionRequest,
  SubmitDeliveryOutcomeRequest,
  DeliveryReplacementDecisionRequest,
  ReserveDeliveryReplacementRequest,
  DeliveryReplacementDecisionResponse,
} from './delivery-notes.types';

function queryString(params: DeliveryNoteQuery): string {
  const query = new URLSearchParams();
  if (params.page) query.set('page', String(params.page));
  if (params.limit) query.set('limit', String(Math.min(params.limit, 100)));
  if (params.replacements) query.set('replacements', params.replacements);
  if (params.orderId) query.set('orderId', params.orderId);
  if (params.status) query.set('status', params.status);
  if (params.statuses) query.set('statuses', params.statuses);
  if (params.search?.trim()) query.set('search', params.search.trim());
  return query.toString();
}

export const deliveryNotesApi = {
  list: async (params: DeliveryNoteQuery = {}, signal?: AbortSignal): Promise<PaginatedApiResult<DeliveryNoteApi>> => {
    const qs = queryString(params);
    const result = await apiGetPaginated<DeliveryNoteApi>(`/delivery-notes${qs ? `?${qs}` : ''}`, {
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

  eligibleOrders: async (
    params: Pick<DeliveryNoteQuery, 'page' | 'limit' | 'search'> = {},
    signal?: AbortSignal,
  ): Promise<PaginatedApiResult<EligibleDispatchOrder>> => {
    const qs = queryString(params);
    const result = await apiGetPaginated<EligibleDispatchOrder>(
      `/delivery-notes/eligible-orders${qs ? `?${qs}` : ''}`,
      { signal, suppressErrorToast: true },
    );
    const limit = result.meta.pageSize || params.limit || 20;
    return {
      data: result.data,
      meta: { total: result.meta.total, page: result.meta.page, limit, totalPages: Math.max(1, Math.ceil(result.meta.total / limit)) },
    };
  },

  getById: (id: string, signal?: AbortSignal) =>
    apiGet<DeliveryNoteApi>(`/delivery-notes/${encodeURIComponent(id)}?includeUnits=false`, {
      signal,
      suppressErrorToast: true,
    }),

  units: async (id: string, params: DeliveryNoteUnitsQuery = {}, signal?: AbortSignal): Promise<DeliveryNoteUnitsResult> => {
    const query = new URLSearchParams();
    if (params.page) query.set('page', String(params.page));
    if (params.limit) query.set('limit', String(Math.min(params.limit, 100)));
    if (params.search?.trim()) query.set('search', params.search.trim());
    if (params.status) query.set('status', params.status);
    if (params.productId) query.set('productId', params.productId);
    const response = await apiClient.get<ApiSuccessResponse<{ items: DeliveryNoteUnitsResult['data']; summary: DeliveryNoteUnitsResult['summary']; unitSummary: DeliveryNoteUnitsResult['unitSummary']; replacementSummary?: DeliveryNoteUnitsResult['replacementSummary'] }>>(
      `/delivery-notes/${encodeURIComponent(id)}/units?${query.toString()}`,
      { signal, suppressErrorToast: true },
    );
    const payload = response.data.data;
    if (Array.isArray(payload)) {
      const legacyRows = payload as DeliveryNoteUnitsResult['data'];
      const legacySummary = legacyRows.reduce<DeliveryNoteUnitsResult['summary']>((summary, row) => ({ ...summary, [row.status]: (summary[row.status] ?? 0) + 1 }), {});
      const legacyUnitSummary = Object.values(legacyRows.reduce<Record<string, { productId: string; orderProductId?: string | null; status: DeliveryNoteUnitsResult['data'][number]['status']; quantity: number }>>((groups, row) => {
        const key = `${row.unit.product.id}:${row.orderProductId ?? 'legacy'}:${row.status}`;
        groups[key] = groups[key] ?? { productId: row.unit.product.id, orderProductId: row.orderProductId, status: row.status, quantity: 0 };
        groups[key].quantity += 1;
        return groups;
      }, {}));
      const legacyMeta = response.data.meta as { total?: number; page?: number; pageSize?: number; limit?: number; totalPages?: number } | undefined;
      const legacyLimit = legacyMeta?.pageSize ?? legacyMeta?.limit ?? params.limit ?? 50;
      const replacementSummary = legacyRows.reduce<NonNullable<DeliveryNoteUnitsResult['replacementSummary']>>((summary, row) => { if (row.replacementStatus) summary[row.replacementStatus] = (summary[row.replacementStatus] ?? 0) + 1; return summary; }, {});
      return { data: legacyRows, summary: legacySummary, unitSummary: legacyUnitSummary, replacementSummary, meta: { total: legacyMeta?.total ?? legacyRows.length, page: legacyMeta?.page ?? params.page ?? 1, limit: legacyLimit, totalPages: legacyMeta?.totalPages ?? Math.max(1, Math.ceil((legacyMeta?.total ?? legacyRows.length) / legacyLimit)) } };
    }
    const meta = response.data.meta as { total?: number; page?: number; pageSize?: number; limit?: number; totalPages?: number } | undefined;
    const limit = meta?.pageSize ?? meta?.limit ?? params.limit ?? 50;
    return {
      data: payload.items,
      summary: payload.summary,
      unitSummary: payload.unitSummary,
      replacementSummary: payload.replacementSummary,
      meta: { total: meta?.total ?? payload.items.length, page: meta?.page ?? params.page ?? 1, limit, totalPages: meta?.totalPages ?? Math.max(1, Math.ceil((meta?.total ?? payload.items.length) / limit)) },
    };
  },

  create: (payload: CreateDeliveryNoteRequest) =>
    apiPost<DeliveryNoteApi>('/delivery-notes', payload, { suppressErrorToast: true }),

  submitOutcome: (id: string, payload: SubmitDeliveryOutcomeRequest) =>
    apiPost<DeliveryNoteApi>(`/delivery-notes/${encodeURIComponent(id)}/submit-outcome`, payload, {
      suppressErrorToast: true,
    }),

  approveRejection: (id: string, payload: ReviewRejectionRequest) =>
    apiPost<DeliveryNoteApi>(`/delivery-notes/${encodeURIComponent(id)}/rejection/approve`, payload, {
      suppressErrorToast: true,
    }),

  declineRejection: (id: string, payload: ReviewRejectionRequest) =>
    apiPost<DeliveryNoteApi>(`/delivery-notes/${encodeURIComponent(id)}/rejection/decline`, payload, {
      suppressErrorToast: true,
    }),

  reserveReplacements: (id: string, payload: ReserveDeliveryReplacementRequest) =>
    apiPost<DeliveryReplacementDecisionResponse>(`/delivery-notes/${encodeURIComponent(id)}/replacements/reserve`, payload, { suppressErrorToast: true }),

  deferReplacements: (id: string, payload: DeliveryReplacementDecisionRequest) =>
    apiPost<DeliveryReplacementDecisionResponse>(`/delivery-notes/${encodeURIComponent(id)}/replacements/defer`, payload, { suppressErrorToast: true }),

  closeReplacements: (id: string, payload: DeliveryReplacementDecisionRequest) =>
    apiPost<DeliveryReplacementDecisionResponse>(`/delivery-notes/${encodeURIComponent(id)}/replacements/close-unfulfilled`, payload, { suppressErrorToast: true }),
};
