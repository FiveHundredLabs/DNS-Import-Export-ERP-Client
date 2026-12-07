import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { quotationsApi } from './quotations.api';
import { orderQueryKeys } from '../orders/orders.hooks';
import type {
  ConvertQuotationPayload,
  CreateQuotationPayload,
  QuotationListParams,
  UpdateQuotationPayload,
} from './quotations.types';

export const quotationKeys = {
  all: ['quotations'] as const,
  lists: () => [...quotationKeys.all, 'list'] as const,
  list: (params: QuotationListParams = {}) => [...quotationKeys.lists(), params] as const,
  summaries: () => [...quotationKeys.all, 'summary'] as const,
  summary: (params: QuotationListParams = {}) => [...quotationKeys.summaries(), params] as const,
  approvals: (params: QuotationListParams = {}) => [...quotationKeys.all, 'approvals', params] as const,
  details: () => [...quotationKeys.all, 'detail'] as const,
  detail: (id: string) => [...quotationKeys.details(), id] as const,
  history: (id: string) => [...quotationKeys.all, 'history', id] as const,
};

export function useQuotationsQuery(params: QuotationListParams = {}, enabled = true) {
  return useQuery({
    queryKey: quotationKeys.list(params),
    queryFn: ({ signal }) => quotationsApi.list(params, signal),
    enabled,
    placeholderData: keepPreviousData,
    staleTime: 30_000,
  });
}

export function useQuotationSummaryQuery(params: QuotationListParams = {}, enabled = true) {
  return useQuery({
    queryKey: quotationKeys.summary(params),
    queryFn: ({ signal }) => quotationsApi.getSummary(params, signal),
    enabled,
    staleTime: 30_000,
  });
}

export function useQuotationQuery(id?: string, enabled = true) {
  return useQuery({
    queryKey: quotationKeys.detail(id ?? ''),
    queryFn: ({ signal }) => quotationsApi.getById(id!, signal),
    enabled: Boolean(id) && enabled,
    staleTime: 30_000,
  });
}

export function useCreateQuotation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: CreateQuotationPayload) => quotationsApi.create(payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: quotationKeys.all });
    },
  });
}

export function useUpdateQuotation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: UpdateQuotationPayload }) =>
      quotationsApi.update(id, payload),
    onSuccess: (updated) => {
      queryClient.setQueryData(quotationKeys.detail(updated.id), updated);
      queryClient.invalidateQueries({ queryKey: quotationKeys.lists() });
      queryClient.invalidateQueries({ queryKey: quotationKeys.summaries() });
    },
  });
}

export function useSubmitQuotation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, remark }: { id: string; remark?: string }) =>
      quotationsApi.submit(id, remark),
    onSuccess: (updated) => {
      queryClient.setQueryData(quotationKeys.detail(updated.id), updated);
      queryClient.invalidateQueries({ queryKey: quotationKeys.all });
      queryClient.invalidateQueries({ queryKey: ['approvals'] });
    },
  });
}

export function useApproveQuotation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, remark }: { id: string; remark?: string }) =>
      quotationsApi.approve(id, remark),
    onSuccess: (updated) => {
      queryClient.setQueryData(quotationKeys.detail(updated.id), updated);
      queryClient.invalidateQueries({ queryKey: quotationKeys.all });
      queryClient.invalidateQueries({ queryKey: ['approvals'] });
    },
  });
}

export function useRejectQuotation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, reason }: { id: string; reason: string }) =>
      quotationsApi.reject(id, reason),
    onSuccess: (updated) => {
      queryClient.setQueryData(quotationKeys.detail(updated.id), updated);
      queryClient.invalidateQueries({ queryKey: quotationKeys.all });
      queryClient.invalidateQueries({ queryKey: ['approvals'] });
    },
  });
}

export function useConvertQuotationToOrder() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, payload }: { id: string; payload?: ConvertQuotationPayload }) =>
      quotationsApi.convertToOrder(id, payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: quotationKeys.all });
      queryClient.invalidateQueries({ queryKey: orderQueryKeys.all });
    },
  });
}

export function useDeleteQuotation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => quotationsApi.remove(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: quotationKeys.all });
    },
  });
}
