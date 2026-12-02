import { apiGet, apiGetPaginated, apiPost } from '../client';
import type {
  CreateDeliveryNoteRequest,
  DeliveryNoteApi,
  DeliveryNoteQuery,
  EligibleDispatchOrder,
  PaginatedApiResult,
  ReviewRejectionRequest,
  SubmitDeliveryOutcomeRequest,
} from './delivery-notes.types';

function queryString(params: DeliveryNoteQuery): string {
  const query = new URLSearchParams();
  if (params.page) query.set('page', String(params.page));
  if (params.limit) query.set('limit', String(Math.min(params.limit, 100)));
  if (params.orderId) query.set('orderId', params.orderId);
  if (params.status) query.set('status', params.status);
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
    apiGet<DeliveryNoteApi>(`/delivery-notes/${encodeURIComponent(id)}`, {
      signal,
      suppressErrorToast: true,
    }),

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
};
