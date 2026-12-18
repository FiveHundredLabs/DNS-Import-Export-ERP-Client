import { useState, useMemo } from 'react';
import {
  SalesOrder,
  OrderFilters,
  CreateOrderInput,
  UpdateOrderInput,
  OrderStatus,
} from '../types/order';
import {
  useOrdersQuery,
  useCreateOrder,
  useUpdateOrder,
  useSubmitOrder,
  useApproveOrder,
  useRejectOrder,
  useEscalateOrder,
  useCancelOrder,
  useCloseOrder,
} from '../api/orders/orders.hooks';
import type { ApiOrderStatus, OrderListParams } from '../api/orders/orders.types';
import { extractErrorMessage } from '../api/client';

function requireBatchId(batchId: string | undefined) {
  if (!batchId) throw new Error('Select a stock batch for each order line.');
  return batchId;
}

export function useOrders(initialFilters?: OrderFilters) {
  const [filters, setFilters] = useState<OrderFilters>(
    initialFilters || { page: 1, pageSize: 20, status: 'ALL', sortByDate: 'desc' },
  );

  const apiParams = useMemo<OrderListParams>(
    () => ({
      page: filters.page ?? 1,
      limit: filters.pageSize ?? 20,
      status:
        filters.status && filters.status !== 'ALL'
          ? (filters.status as ApiOrderStatus)
          : undefined,
      approvalType: filters.isSpecialApproval ? 'SPECIAL' : undefined,
      customerId: filters.customerId || undefined,
      search: filters.search?.trim() || undefined,
      startDate: filters.startDate || undefined,
      endDate: filters.endDate || undefined,
    }),
    [filters],
  );

  const query = useOrdersQuery(apiParams);
  const createMutation = useCreateOrder();
  const submitMutation = useSubmitOrder();
  const approveMutation = useApproveOrder();
  const rejectMutation = useRejectOrder();
  const escalateMutation = useEscalateOrder();
  const cancelMutation = useCancelOrder();
  const closeMutation = useCloseOrder();
  const updateHeaderMutation = useUpdateOrder('');

  const createOrder = async (
    input: CreateOrderInput & {
      additionalDiscountPercentage?: number;
    },
  ): Promise<SalesOrder> => {
    return createMutation.mutateAsync({
      customerId: input.customerId,
      quotationId: input.quotationId,
      creditDays: input.requestedCreditDays ?? input.creditDaysRequested,
      deliveryDate: input.requestedDeliveryDate,
      poId: input.customerPoNumber,
      paymentTerms: input.paymentTerms,
      additionalDiscountPercentage: input.additionalDiscountPercentage,
      items: input.items.map((item) => ({
        productId: item.productId,
        qty: item.orderedQuantity,
        discount: item.requestedDiscountPercentage ?? 0,
        batchId: requireBatchId(item.batchId),
        sourceQuotationItemId: item.sourceQuotationItemId,
      })),
    });
  };

  const updateOrder = async (id: string, updates: UpdateOrderInput): Promise<SalesOrder> => {
    const { ordersApi } = await import('../api/orders/orders.api');
    let updated = await ordersApi.update(id, {
      creditDays: updates.requestedCreditDays ?? updates.creditDaysRequested,
      deliveryDate: updates.requestedDeliveryDate,
      poId: updates.customerPoNumber,
      paymentTerms: updates.paymentTerms,
    });
    if (updates.items) {
      updated = await ordersApi.replaceItems(id, {
        expectedVersion: updated.version ?? updates.expectedVersion ?? 1,
        items: updates.items.map((item) => ({
          id: item.id,
          productId: item.productId,
          batchId: requireBatchId(item.batchId),
          qty: item.orderedQuantity,
          discount: item.requestedDiscountPercentage ?? 0,
        })),
      });
    }
    await query.refetch();
    return updated;
  };

  const submitOrder = async (id: string, note?: string): Promise<SalesOrder> => {
    return submitMutation.mutateAsync({ id, payload: { remark: note } });
  };

  const approveOrder = async (id: string, comment: string): Promise<SalesOrder> => {
    return approveMutation.mutateAsync({ id, payload: { remark: comment } });
  };

  const rejectOrder = async (id: string, reason: string): Promise<SalesOrder> => {
    return rejectMutation.mutateAsync({ id, payload: { remark: reason } });
  };

  const escalateOrder = async (
    id: string,
    targetRole: 'MANAGER' | 'DIRECTOR',
    comment: string,
  ): Promise<SalesOrder> => {
    return escalateMutation.mutateAsync({
      id,
      targetRole,
      payload: { remark: comment },
    });
  };

  const cancelOrder = async (id: string, reason: string): Promise<SalesOrder> => {
    return cancelMutation.mutateAsync({ id, payload: { remark: reason } });
  };

  const closeOrder = async (id: string, reason: string): Promise<SalesOrder> => {
    return closeMutation.mutateAsync({ id, payload: { remark: reason } });
  };

  const createFromQuotation = async (
    quotationId: string,
    options?: {
      deliveryAddress?: string;
      deliveryDate?: string;
      requestedCreditDays?: number;
      customerPoNumber?: string;
      notes?: string;
      saveAsDraft?: boolean;
      customerId?: string;
      items?: Array<{ productId: string; batchId: string; qty: number; discount?: number }>;
    },
  ): Promise<SalesOrder> => {
    if (!options?.customerId || !options?.items?.length) {
      throw new Error('Customer and items are required to create an order from a quotation.');
    }
    return createMutation.mutateAsync({
      customerId: options.customerId,
      quotationId,
      creditDays: options.requestedCreditDays,
      deliveryDate: options.deliveryDate,
      poId: options.customerPoNumber,
      items: options.items,
    });
  };

  // Unused in backend-managed order flow, kept for signature compatibility
  const updateFulfillmentStatus = async (
    _id: string,
    _nextStatus: OrderStatus,
  ): Promise<SalesOrder> => {
    throw new Error('Fulfillment status transitions are managed via Delivery Notes & Invoices.');
  };
  void updateHeaderMutation;

  return {
    orders: query.data?.data ?? [],
    loading: query.isLoading,
    error: query.error ? extractErrorMessage(query.error) : null,
    filters,
    setFilters,
    total: query.data?.meta.total ?? 0,
    totalPages: query.data?.meta.totalPages ?? 1,
    fetchOrders: query.refetch,
    createOrder,
    updateOrder,
    submitOrder,
    approveOrder,
    rejectOrder,
    escalateOrder,
    cancelOrder,
    closeOrder,
    updateFulfillmentStatus,
    createFromQuotation,
  };
}
