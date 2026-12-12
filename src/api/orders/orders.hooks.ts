import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ordersApi } from './orders.api';
import { inventoryQueryKeys } from '../inventory/inventory.hooks';
import { approvalQueryKeys } from '../approvals/approvals.hooks';
import type {
  CreateOrderItemPayload,
  CreateOrderPayload,
  OrderActionPayload,
  OrderEscalationPayload,
  OrderListParams,
  OrderRejectionPayload,
  OrderSubmitPayload,
  UpdateOrderItemPayload,
  UpdateOrderPayload,
} from './orders.types';

export const orderQueryKeys = {
  all: ['orders'] as const,
  lists: () => [...orderQueryKeys.all, 'list'] as const,
  list: (params: OrderListParams = {}) => [...orderQueryKeys.lists(), params] as const,
  details: () => [...orderQueryKeys.all, 'detail'] as const,
  detail: (id: string) => [...orderQueryKeys.details(), id] as const,
  activity: (id: string) => [...orderQueryKeys.detail(id), 'activity'] as const,
};

export function useOrdersQuery(params: OrderListParams = {}, enabled = true) {
  return useQuery({
    queryKey: orderQueryKeys.list(params),
    queryFn: ({ signal }) => ordersApi.list(params, signal),
    enabled,
    placeholderData: keepPreviousData,
    staleTime: 20_000,
  });
}

export function useOrderQuery(id: string | undefined, enabled = true) {
  return useQuery({
    queryKey: orderQueryKeys.detail(id ?? ''),
    queryFn: ({ signal }) => ordersApi.getById(id!, signal),
    enabled: Boolean(id) && enabled,
    // Order detail responses are authorization scoped. Revalidate every time a
    // detail view mounts so a cached response cannot outlive a changed assignment.
    staleTime: 0,
    refetchOnMount: 'always',
  });
}

export function useOrderActivityQuery(id: string | undefined, enabled = true) {
  return useQuery({
    queryKey: orderQueryKeys.activity(id ?? ''),
    queryFn: ({ signal }) => ordersApi.getActivity(id!, signal),
    enabled: Boolean(id) && enabled,
    staleTime: 15_000,
  });
}

function useInvalidateOrders() {
  const queryClient = useQueryClient();
  return async (id?: string, invalidateInventory = false) => {
    await queryClient.invalidateQueries({ queryKey: orderQueryKeys.lists() });
    await queryClient.invalidateQueries({ queryKey: approvalQueryKeys.all });
    await queryClient.invalidateQueries({ queryKey: ['delivery-notes'] });
    if (id) {
      await queryClient.invalidateQueries({ queryKey: orderQueryKeys.detail(id) });
      await queryClient.invalidateQueries({ queryKey: orderQueryKeys.activity(id) });
    }
    if (invalidateInventory) {
      await queryClient.invalidateQueries({ queryKey: inventoryQueryKeys.all });
    }
  };
}

export function useCreateOrder() {
  const invalidate = useInvalidateOrders();
  return useMutation({
    mutationFn: (payload: CreateOrderPayload) => ordersApi.create(payload),
    onSuccess: (created) => invalidate(created.id, created.status === 'APPROVED'),
  });
}

export function useUpdateOrder(id: string) {
  const invalidate = useInvalidateOrders();
  return useMutation({
    mutationFn: (payload: UpdateOrderPayload) => ordersApi.update(id, payload),
    onSuccess: () => invalidate(id),
  });
}

export function useAddOrderItem(id: string) {
  const invalidate = useInvalidateOrders();
  return useMutation({
    mutationFn: (payload: CreateOrderItemPayload) => ordersApi.addItem(id, payload),
    onSuccess: () => invalidate(id),
  });
}

export function useUpdateOrderItem(id: string) {
  const invalidate = useInvalidateOrders();
  return useMutation({
    mutationFn: ({ itemId, payload }: { itemId: string; payload: UpdateOrderItemPayload }) =>
      ordersApi.updateItem(id, itemId, payload),
    onSuccess: () => invalidate(id),
  });
}

export function useRemoveOrderItem(id: string) {
  const invalidate = useInvalidateOrders();
  return useMutation({
    mutationFn: (itemId: string) => ordersApi.removeItem(id, itemId),
    onSuccess: () => invalidate(id),
  });
}

export function useSubmitOrder() {
  const invalidate = useInvalidateOrders();
  return useMutation({
    mutationFn: ({ id, payload }: { id: string; payload?: OrderSubmitPayload }) =>
      ordersApi.submit(id, payload),
    onSuccess: (res) => invalidate(res.id, res.status === 'APPROVED'),
  });
}

export function useConfirmCustomerPrice(id: string) {
  const invalidate = useInvalidateOrders();
  return useMutation({
    mutationFn: (input: { commercialRevision: number; communicationReference?: string }) =>
      ordersApi.confirmCustomerPrice(id, input.commercialRevision, input.communicationReference),
    onSuccess: () => invalidate(id),
  });
}

export function useVerifyOrder() {
  const invalidate = useInvalidateOrders();
  return useMutation({
    mutationFn: ({ id, payload }: { id: string; payload?: OrderActionPayload }) =>
      ordersApi.verify(id, payload),
    onSuccess: (res) => invalidate(res.id),
  });
}

export function useApproveOrder() {
  const invalidate = useInvalidateOrders();
  return useMutation({
    mutationFn: ({ id, payload }: { id: string; payload?: OrderActionPayload }) =>
      ordersApi.approve(id, payload),
    onSuccess: (res) => invalidate(res.id, true),
  });
}

export function useRejectOrder() {
  const invalidate = useInvalidateOrders();
  return useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: OrderRejectionPayload }) =>
      ordersApi.reject(id, payload),
    onSuccess: (res) => invalidate(res.id),
  });
}

export function useEscalateOrder() {
  const invalidate = useInvalidateOrders();
  return useMutation({
    mutationFn: ({
      id,
      targetRole,
      payload,
    }: {
      id: string;
      targetRole: 'MANAGER' | 'DIRECTOR';
      payload: OrderEscalationPayload;
    }) =>
      targetRole === 'DIRECTOR'
        ? ordersApi.escalateToDirector(id, payload)
        : ordersApi.escalateToManager(id, payload),
    onSuccess: (res) => invalidate(res.id),
  });
}

export function useCancelOrder() {
  const invalidate = useInvalidateOrders();
  return useMutation({
    mutationFn: ({ id, payload }: { id: string; payload?: OrderActionPayload }) =>
      ordersApi.cancel(id, payload),
    onSuccess: (res) => invalidate(res.id, true),
  });
}

export function useCloseOrder() {
  const invalidate = useInvalidateOrders();
  return useMutation({
    mutationFn: ({ id, payload }: { id: string; payload?: OrderActionPayload }) =>
      ordersApi.close(id, payload),
    onSuccess: (res) => invalidate(res.id),
  });
}
