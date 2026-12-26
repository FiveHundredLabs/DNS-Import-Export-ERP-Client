import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useSafeQueryClient } from '../grns/grns.hooks';
import { inventoryQueryKeys } from '../inventory/inventory.hooks';
import { orderQueryKeys } from '../orders/orders.hooks';
import { deliveryNotesApi } from './delivery-notes.api';
import type {
  CreateDeliveryNoteRequest,
  DeliveryNoteQuery,
  DeliveryNoteUnitsQuery,
  ReviewRejectionRequest,
  SubmitDeliveryOutcomeRequest,
  DeliveryReplacementDecisionRequest,
  ReserveDeliveryReplacementRequest,
} from './delivery-notes.types';

export const deliveryNoteQueryKeys = {
  all: ['delivery-notes'] as const,
  lists: () => [...deliveryNoteQueryKeys.all, 'list'] as const,
  list: (params: DeliveryNoteQuery = {}) => [...deliveryNoteQueryKeys.lists(), params] as const,
  eligibleOrders: (params: Pick<DeliveryNoteQuery, 'page' | 'limit' | 'search'> = {}) =>
    [...deliveryNoteQueryKeys.all, 'eligible-orders', params] as const,
  details: () => [...deliveryNoteQueryKeys.all, 'detail'] as const,
  detail: (id: string) => [...deliveryNoteQueryKeys.details(), id] as const,
};

export function useDeliveryNotes(params: DeliveryNoteQuery = {}) {
  const client = useSafeQueryClient();
  return useQuery(
    {
      queryKey: deliveryNoteQueryKeys.list(params),
      queryFn: ({ signal }) => deliveryNotesApi.list(params, signal),
      placeholderData: keepPreviousData,
      staleTime: 20_000,
    },
    client,
  );
}

export function useEligibleDispatchOrders(params: Pick<DeliveryNoteQuery, 'page' | 'limit' | 'search'> = {}) {
  return useQuery({
    queryKey: deliveryNoteQueryKeys.eligibleOrders(params),
    queryFn: ({ signal }) => deliveryNotesApi.eligibleOrders(params, signal),
    placeholderData: keepPreviousData,
    staleTime: 10_000,
  });
}

export function useDeliveryNote(id: string | undefined) {
  return useQuery({
    queryKey: deliveryNoteQueryKeys.detail(id ?? ''),
    queryFn: ({ signal }) => deliveryNotesApi.getById(id!, signal),
    enabled: Boolean(id),
    staleTime: 10_000,
  });
}

export function useDeliveryNoteUnits(id: string | undefined, params: DeliveryNoteUnitsQuery = {}) {
  return useQuery({
    queryKey: [...deliveryNoteQueryKeys.detail(id ?? ''), 'units', params],
    queryFn: ({ signal }) => deliveryNotesApi.units(id!, params, signal),
    enabled: Boolean(id),
    placeholderData: keepPreviousData,
    staleTime: 10_000,
  });
}

function useInvalidateDeliveryNotes() {
  const queryClient = useQueryClient();
  return async (id?: string) => {
    await queryClient.invalidateQueries({ queryKey: deliveryNoteQueryKeys.all });
    await queryClient.invalidateQueries({ queryKey: inventoryQueryKeys.all });
    await queryClient.invalidateQueries({ queryKey: orderQueryKeys.all });
    if (id) await queryClient.invalidateQueries({ queryKey: deliveryNoteQueryKeys.detail(id) });
  };
}

export function useCreateDeliveryNote() {
  const invalidate = useInvalidateDeliveryNotes();
  return useMutation({
    mutationFn: (payload: CreateDeliveryNoteRequest) => deliveryNotesApi.create(payload),
    onSuccess: (created) => invalidate(created.id),
  });
}

export function useSubmitDeliveryOutcome(id: string) {
  const invalidate = useInvalidateDeliveryNotes();
  return useMutation({
    mutationFn: (payload: SubmitDeliveryOutcomeRequest) => deliveryNotesApi.submitOutcome(id, payload),
    onSuccess: () => invalidate(id),
  });
}

export function useReviewDeliveryRejection(id: string) {
  const invalidate = useInvalidateDeliveryNotes();
  return useMutation({
    mutationFn: ({ action, payload }: { action: 'approve' | 'decline'; payload: ReviewRejectionRequest }) =>
      action === 'approve'
        ? deliveryNotesApi.approveRejection(id, payload)
        : deliveryNotesApi.declineRejection(id, payload),
    onSuccess: () => invalidate(id),
  });
}

export function useManageDeliveryReplacements(id: string) {
  const invalidate = useInvalidateDeliveryNotes();
  return useMutation({
    mutationFn: ({ action, payload }: { action: 'reserve' | 'defer' | 'close'; payload: DeliveryReplacementDecisionRequest | ReserveDeliveryReplacementRequest }) => {
      if (action === 'reserve') return deliveryNotesApi.reserveReplacements(id, payload as ReserveDeliveryReplacementRequest);
      if (action === 'defer') return deliveryNotesApi.deferReplacements(id, payload);
      return deliveryNotesApi.closeReplacements(id, payload);
    },
    onSuccess: () => invalidate(id),
  });
}
