import { keepPreviousData, useMutation, useQuery, useQueryClient, UseQueryResult } from '@tanstack/react-query';
import { customersApi } from './customers.api';
import {
  Customer,
  CreateCustomerStep1Payload,
  CompleteCustomerStep2Payload,
  EvaluateOnboardingTermsParams,
  OnboardingTermsEvaluationResponse,
  UpdateCustomerPayload,
  UpdateCommercialTermsPayload,
  CustomerApprovalActionPayload,
  UpdateCustomerStatusPayload,
  CustomerFinancialsResponse,
  CustomerActivitiesResponse,
  CustomerOutstandingItem,
  CustomerCollectionsOverviewQuery,
  CustomerCollectionsOverviewResponse,
  ListCustomersParams,
  PaginatedCustomersResponse,
} from './customers.types';

export const customerQueryKeys = {
  all: ['customers'] as const,
  lists: () => [...customerQueryKeys.all, 'list'] as const,
  list: (params?: ListCustomersParams) => [...customerQueryKeys.lists(), params] as const,
  outstandings: () => [...customerQueryKeys.all, 'outstandings'] as const,
  collectionsOverview: (params?: CustomerCollectionsOverviewQuery) =>
    [...customerQueryKeys.all, 'collections-overview', params] as const,
  details: () => [...customerQueryKeys.all, 'detail'] as const,
  detail: (id: string) => [...customerQueryKeys.details(), id] as const,
  onboardingTermsEvaluation: (params: EvaluateOnboardingTermsParams) =>
    [...customerQueryKeys.all, 'onboarding-terms-evaluation', params] as const,
  financials: (id: string) => [...customerQueryKeys.all, 'financials', id] as const,
  activities: (id: string, limit?: number) => [...customerQueryKeys.all, 'activities', id, limit ?? 50] as const,
};

export function useCustomers(
  params?: ListCustomersParams,
  options?: { enabled?: boolean },
): UseQueryResult<PaginatedCustomersResponse, Error> {
  return useQuery({
    queryKey: customerQueryKeys.list(params),
    queryFn: ({ signal }) => customersApi.listCustomers(params, signal),
    enabled: options?.enabled ?? true,
    placeholderData: keepPreviousData,
    staleTime: 60_000,
  });
}

export function useCustomer(id: string): UseQueryResult<Customer, Error> {
  return useQuery({
    queryKey: customerQueryKeys.detail(id),
    queryFn: ({ signal }) => customersApi.getCustomerById(id, signal),
    enabled: Boolean(id),
    staleTime: 60_000,
  });
}

export function useEvaluateOnboardingTerms(
  params: EvaluateOnboardingTermsParams,
  options?: { enabled?: boolean },
): UseQueryResult<OnboardingTermsEvaluationResponse, Error> {
  return useQuery({
    queryKey: customerQueryKeys.onboardingTermsEvaluation(params),
    queryFn: ({ signal }) => customersApi.evaluateOnboardingTerms(params, signal),
    enabled: options?.enabled ?? true,
    placeholderData: keepPreviousData,
    staleTime: 10_000,
    retry: false,
  });
}

export function useCustomerFinancials(
  id: string,
  options?: { enabled?: boolean },
): UseQueryResult<CustomerFinancialsResponse, Error> {
  return useQuery({
    queryKey: customerQueryKeys.financials(id),
    queryFn: ({ signal }) => customersApi.getCustomerFinancials(id, signal),
    enabled: Boolean(id) && (options?.enabled ?? true),
    staleTime: 30_000,
  });
}

export function useCustomerActivities(
  id: string,
  limit = 50,
  options?: { enabled?: boolean },
): UseQueryResult<CustomerActivitiesResponse, Error> {
  return useQuery({
    queryKey: customerQueryKeys.activities(id, limit),
    queryFn: ({ signal }) => customersApi.getCustomerActivities(id, limit, signal),
    enabled: Boolean(id) && (options?.enabled ?? true),
    staleTime: 30_000,
  });
}

export function useCustomersOutstandings(
  options?: { enabled?: boolean },
): UseQueryResult<Record<string, CustomerOutstandingItem>, Error> {
  return useQuery({
    queryKey: customerQueryKeys.outstandings(),
    queryFn: ({ signal }) => customersApi.getOutstandingsGrouped(signal),
    enabled: options?.enabled ?? true,
    staleTime: 30_000,
  });
}

export function useCustomerCollectionsOverview(
  params?: CustomerCollectionsOverviewQuery,
  options?: { enabled?: boolean },
): UseQueryResult<CustomerCollectionsOverviewResponse, Error> {
  return useQuery({
    queryKey: customerQueryKeys.collectionsOverview(params),
    queryFn: ({ signal }) => customersApi.getCollectionsOverview(params, signal),
    enabled: options?.enabled ?? true,
    placeholderData: keepPreviousData,
    staleTime: 15_000,
  });
}

export function useUpdateCustomer() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: UpdateCustomerPayload }) =>
      customersApi.updateCustomer(id, payload),
    onSuccess: (updated) => {
      queryClient.invalidateQueries({ queryKey: customerQueryKeys.all });
      queryClient.setQueryData(customerQueryKeys.detail(updated.id), updated);
    },
  });
}

export function useCreateCustomerStep1() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: CreateCustomerStep1Payload) =>
      customersApi.createCustomerStep1(payload),
    onSuccess: (newCustomer) => {
      queryClient.invalidateQueries({ queryKey: customerQueryKeys.lists() });
      queryClient.setQueryData(customerQueryKeys.detail(newCustomer.id), newCustomer);
    },
  });
}

export function useCompleteCustomerStep2() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: CompleteCustomerStep2Payload }) =>
      customersApi.completeCustomerStep2(id, payload),
    onSuccess: (updated) => {
      queryClient.invalidateQueries({ queryKey: customerQueryKeys.all });
      queryClient.invalidateQueries({ queryKey: ['approvals'] });
      queryClient.invalidateQueries({ queryKey: ['notifications'] });
      queryClient.setQueryData(customerQueryKeys.detail(updated.id), updated);
    },
  });
}

export function useUpdateCommercialTerms() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: UpdateCommercialTermsPayload }) =>
      customersApi.updateCommercialTerms(id, payload),
    onSuccess: (updated) => {
      queryClient.invalidateQueries({ queryKey: customerQueryKeys.all });
      queryClient.setQueryData(customerQueryKeys.detail(updated.id), updated);
    },
  });
}

export function useApproveCustomer() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, payload }: { id: string; payload?: CustomerApprovalActionPayload }) =>
      customersApi.approveCustomer(id, payload),
    onSuccess: (approved) => {
      queryClient.invalidateQueries({ queryKey: customerQueryKeys.all });
      queryClient.invalidateQueries({ queryKey: ['approvals'] });
      queryClient.invalidateQueries({ queryKey: ['notifications'] });
      queryClient.setQueryData(customerQueryKeys.detail(approved.id), approved);
    },
  });
}

export function useRejectCustomer() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, payload }: { id: string; payload?: CustomerApprovalActionPayload }) =>
      customersApi.rejectCustomer(id, payload),
    onSuccess: (rejected) => {
      queryClient.invalidateQueries({ queryKey: customerQueryKeys.all });
      queryClient.invalidateQueries({ queryKey: ['approvals'] });
      queryClient.invalidateQueries({ queryKey: ['notifications'] });
      queryClient.setQueryData(customerQueryKeys.detail(rejected.id), rejected);
    },
  });
}

export function useUpdateCustomerStatus() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: UpdateCustomerStatusPayload }) =>
      customersApi.updateCustomerStatus(id, payload),
    onSuccess: (updated) => {
      queryClient.invalidateQueries({ queryKey: customerQueryKeys.all });
      queryClient.setQueryData(customerQueryKeys.detail(updated.id), updated);
    },
  });
}

export function useDeleteCustomer() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => customersApi.deleteCustomer(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: customerQueryKeys.lists() });
    },
  });
}
