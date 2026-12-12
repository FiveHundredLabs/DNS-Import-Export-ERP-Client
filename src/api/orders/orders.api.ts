import { apiDelete, apiGet, apiGetPaginated, apiPatch, apiPost, apiPut } from '../client';
import type { InvoiceDocumentData } from '../invoices/invoices.types';
import type {
  CreateOrderItemPayload,
  CreateOrderPayload,
  OrderActionPayload,
  OrderApiRecord,
  OrderEscalationPayload,
  OrderListParams,
  OrderPage,
  OrderRecordApi,
  OrderRejectionPayload,
  OrderSubmitPayload,
  UpdateOrderItemPayload,
  UpdateOrderPayload,
} from './orders.types';
import { mapOrder } from './orders.types';

function buildQuery(params: OrderListParams = {}): string {
  const query = new URLSearchParams();
  if (params.page) query.set('page', String(params.page));
  if (params.limit) query.set('limit', String(Math.min(params.limit, 100)));
  if (params.status) query.set('status', params.status);
  if (params.approvalStage) query.set('approvalStage', params.approvalStage);
  if (params.approvalType) query.set('approvalType', params.approvalType);
  if (params.customerId) query.set('customerId', params.customerId);
  if (params.search?.trim()) query.set('search', params.search.trim());
  if (params.startDate) query.set('startDate', params.startDate);
  if (params.endDate) query.set('endDate', params.endDate);
  return query.toString();
}

export const ordersApi = {
  list: async (params: OrderListParams = {}, signal?: AbortSignal): Promise<OrderPage> => {
    const qs = buildQuery(params);
    const result = await apiGetPaginated<OrderApiRecord>(`/orders${qs ? `?${qs}` : ''}`, {
      signal,
      suppressErrorToast: true,
    });
    const limit = result.meta.pageSize || params.limit || 20;
    return {
      data: result.data.map(mapOrder),
      meta: {
        page: result.meta.page,
        limit,
        total: result.meta.total,
        totalPages: Math.max(1, Math.ceil(result.meta.total / Math.max(limit, 1))),
      },
    };
  },

  getById: async (id: string, signal?: AbortSignal) =>
    mapOrder(
      await apiGet<OrderApiRecord>(`/orders/${encodeURIComponent(id)}`, {
        signal,
        suppressErrorToast: true,
      }),
    ),

  getProFormaData: (id: string, signal?: AbortSignal) =>
    apiGet<InvoiceDocumentData>(`/orders/${encodeURIComponent(id)}/proforma`, {
      signal,
      suppressErrorToast: true,
    }),

  confirmCustomerPrice: async (id: string, commercialRevision: number, communicationReference?: string) =>
    mapOrder(await apiPost<OrderApiRecord>(`/orders/${encodeURIComponent(id)}/customer-price-confirmation`, {
      commercialRevision,
      communicationReference,
    }, { suppressErrorToast: true })),

  getActivity: (id: string, signal?: AbortSignal): Promise<OrderRecordApi[]> =>
    apiGet<OrderRecordApi[]>(`/orders/${encodeURIComponent(id)}/activity`, {
      signal,
      suppressErrorToast: true,
    }),

  create: async (payload: CreateOrderPayload) =>
    mapOrder(
      await apiPost<OrderApiRecord>('/orders', payload, { suppressErrorToast: true }),
    ),

  update: async (id: string, payload: UpdateOrderPayload) =>
    mapOrder(
      await apiPatch<OrderApiRecord>(`/orders/${encodeURIComponent(id)}`, payload, {
        suppressErrorToast: true,
      }),
    ),

  replaceItems: async (id: string, payload: { expectedVersion: number; items: Array<{ id?: string; productId: string; batchId?: string; qty: number; discount?: number }> }) =>
    mapOrder(await apiPut<OrderApiRecord>(`/orders/${encodeURIComponent(id)}/items`, payload, { suppressErrorToast: true })),

  addItem: async (id: string, payload: CreateOrderItemPayload) =>
    mapOrder(
      await apiPost<OrderApiRecord>(`/orders/${encodeURIComponent(id)}/items`, payload, {
        suppressErrorToast: true,
      }),
    ),

  updateItem: async (id: string, itemId: string, payload: UpdateOrderItemPayload) =>
    mapOrder(
      await apiPatch<OrderApiRecord>(
        `/orders/${encodeURIComponent(id)}/items/${encodeURIComponent(itemId)}`,
        payload,
        { suppressErrorToast: true },
      ),
    ),

  removeItem: async (id: string, itemId: string) =>
    mapOrder(
      await apiDelete<OrderApiRecord>(
        `/orders/${encodeURIComponent(id)}/items/${encodeURIComponent(itemId)}`,
        { suppressErrorToast: true },
      ),
    ),

  submit: async (id: string, payload: OrderSubmitPayload = {}) =>
    mapOrder(
      await apiPost<OrderApiRecord>(`/orders/${encodeURIComponent(id)}/submit`, payload, {
        suppressErrorToast: true,
      }),
    ),

  verify: async (id: string, payload: OrderActionPayload = {}) =>
    mapOrder(
      await apiPost<OrderApiRecord>(`/orders/${encodeURIComponent(id)}/verify`, payload, {
        suppressErrorToast: true,
      }),
    ),

  approve: async (id: string, payload: OrderActionPayload = {}) =>
    mapOrder(
      await apiPost<OrderApiRecord>(`/orders/${encodeURIComponent(id)}/approve`, payload, {
        suppressErrorToast: true,
      }),
    ),

  reject: async (id: string, payload: OrderRejectionPayload) =>
    mapOrder(
      await apiPost<OrderApiRecord>(`/orders/${encodeURIComponent(id)}/reject`, payload, {
        suppressErrorToast: true,
      }),
    ),

  escalateToManager: async (id: string, payload: OrderEscalationPayload) =>
    mapOrder(
      await apiPost<OrderApiRecord>(
        `/orders/${encodeURIComponent(id)}/escalate/manager`,
        payload,
        { suppressErrorToast: true },
      ),
    ),

  escalateToDirector: async (id: string, payload: OrderEscalationPayload) =>
    mapOrder(
      await apiPost<OrderApiRecord>(
        `/orders/${encodeURIComponent(id)}/escalate/director`,
        payload,
        { suppressErrorToast: true },
      ),
    ),

  cancel: async (id: string, payload: OrderActionPayload = {}) =>
    mapOrder(
      await apiPost<OrderApiRecord>(`/orders/${encodeURIComponent(id)}/cancel`, payload, {
        suppressErrorToast: true,
      }),
    ),

  close: async (id: string, payload: OrderActionPayload = {}) =>
    mapOrder(
      await apiPost<OrderApiRecord>(`/orders/${encodeURIComponent(id)}/close`, payload, {
        suppressErrorToast: true,
      }),
    ),
};
