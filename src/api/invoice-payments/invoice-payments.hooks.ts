import React from 'react';
import {
  keepPreviousData,
  QueryClient,
  QueryClientContext,
  useMutation,
  useQuery,
  UseQueryResult,
} from '@tanstack/react-query';
import { invoicePaymentsApi } from './invoice-payments.api';
import { coaKeys } from '../finance/coa/coa.hooks';
import { journalKeys } from '../finance/journals/journals.hooks';
import { pdcKeys } from '../finance/pdc/pdc.hooks';
import { customerQueryKeys } from '../customers/customers.hooks';
import type {
  ApproveInvoicePaymentPayload,
  BulkPaymentResponse,
  CollectionSummaryQueryParams,
  CollectionSummaryResponse,
  FinanceRecipient,
  InvoicePaymentStatus,
  InvoicePaymentQueryParams,
  InvoicePaymentRecord,
  MyHandoverCollectionsResponse,
  PaginatedInvoicePaymentsResponse,
  RecordBulkPaymentPayload,
  RecordInvoicePaymentPayload,
  RejectInvoicePaymentPayload,
  RequestHandoverPayload,
  RequestHandoverResponse,
  ReverseInvoicePaymentPayload,
  TeamWalletCollectionsQueryParams,
  TeamWalletCollectionsResponse,
  TeamWalletResponse,
} from './invoice-payments.types';

const defaultFallbackQueryClient = new QueryClient({
  defaultOptions: {
    queries: { retry: false },
    mutations: { retry: false },
  },
});

function useSafeQueryClient(): QueryClient {
  const contextClient = React.useContext(QueryClientContext);
  return contextClient ?? defaultFallbackQueryClient;
}

export const invoicePaymentKeys = {
  all: ['invoice-payments'] as const,
  lists: () => [...invoicePaymentKeys.all, 'list'] as const,
  list: (params?: InvoicePaymentQueryParams) => [...invoicePaymentKeys.lists(), params] as const,
  details: () => [...invoicePaymentKeys.all, 'detail'] as const,
  detail: (id: string) => [...invoicePaymentKeys.details(), id] as const,
  financeRecipients: () => [...invoicePaymentKeys.all, 'finance-recipients'] as const,
  myHandoverCollections: () => [...invoicePaymentKeys.all, 'my-handover-collections'] as const,
  teamWallet: () => [...invoicePaymentKeys.all, 'team-wallet'] as const,
  teamWalletCollections: (params?: TeamWalletCollectionsQueryParams) =>
    [...invoicePaymentKeys.all, 'team-wallet-collections', params] as const,
  collectionSummary: (params?: CollectionSummaryQueryParams) =>
    [...invoicePaymentKeys.all, 'collection-summary', params] as const,
  cashHeld: (params?: CollectionSummaryQueryParams) =>
    [...invoicePaymentKeys.all, 'cash-held', params] as const,
};

export function useInvoicePayments(
  params?: InvoicePaymentQueryParams,
): UseQueryResult<PaginatedInvoicePaymentsResponse, Error> {
  const client = useSafeQueryClient();
  return useQuery(
    {
      queryKey: invoicePaymentKeys.list(params),
      queryFn: ({ signal }) => invoicePaymentsApi.list(params, signal),
      staleTime: 0,
    },
    client,
  );
}

export function useInvoicePayment(id: string): UseQueryResult<InvoicePaymentRecord, Error> {
  const client = useSafeQueryClient();
  return useQuery(
    {
      queryKey: invoicePaymentKeys.detail(id),
      queryFn: ({ signal }) => invoicePaymentsApi.getById(id, signal),
      enabled: Boolean(id),
      staleTime: 0,
    },
    client,
  );
}

export function useFinanceHandovers(
  page: number,
  status?: InvoicePaymentStatus,
  handoverNumber?: string,
  enabled = true,
  collectedBy?: string,
) {
  return useQuery({
    queryKey: [
      ...invoicePaymentKeys.all, 'finance-handovers', page, status, handoverNumber,
      ...(collectedBy ? [collectedBy] : []),
    ],
    enabled,
    queryFn: ({ signal }) => invoicePaymentsApi.listFinanceHandovers(page, status, signal, handoverNumber, collectedBy),
  }, useSafeQueryClient());
}

export function useFinanceHandoverCollectors(enabled: boolean) {
  return useQuery({
    queryKey: [...invoicePaymentKeys.all, 'finance-handover-collectors'],
    queryFn: ({ signal }) => invoicePaymentsApi.listFinanceHandoverCollectors(signal),
    enabled,
    staleTime: 60_000,
  }, useSafeQueryClient());
}

export function useFinanceRecipients(
  enabled: boolean = true,
): UseQueryResult<FinanceRecipient[], Error> {
  const client = useSafeQueryClient();
  return useQuery(
    {
      queryKey: invoicePaymentKeys.financeRecipients(),
      queryFn: ({ signal }) => invoicePaymentsApi.getFinanceRecipients(signal),
      enabled,
      staleTime: 60_000,
    },
    client,
  );
}

export function useMyHandoverCollections(
  enabled: boolean = true,
): UseQueryResult<MyHandoverCollectionsResponse, Error> {
  const client = useSafeQueryClient();
  return useQuery(
    {
      queryKey: invoicePaymentKeys.myHandoverCollections(),
      queryFn: ({ signal }) => invoicePaymentsApi.getMyHandoverCollections(signal),
      enabled,
      staleTime: 0,
    },
    client,
  );
}

export function useTeamWallet(
  enabled: boolean = true,
): UseQueryResult<TeamWalletResponse, Error> {
  const client = useSafeQueryClient();
  return useQuery(
    {
      queryKey: invoicePaymentKeys.teamWallet(),
      queryFn: ({ signal }) => invoicePaymentsApi.getTeamWallet(signal),
      enabled,
      staleTime: 15_000,
    },
    client,
  );
}

export function useTeamWalletCollections(
  params: TeamWalletCollectionsQueryParams,
  enabled: boolean = true,
): UseQueryResult<TeamWalletCollectionsResponse, Error> {
  const client = useSafeQueryClient();
  return useQuery(
    {
      queryKey: invoicePaymentKeys.teamWalletCollections(params),
      queryFn: ({ signal }) => invoicePaymentsApi.getTeamWalletCollections(params, signal),
      enabled,
      staleTime: 10_000,
    },
    client,
  );
}

export function useCollectionSummary(
  params: CollectionSummaryQueryParams,
  enabled: boolean = true,
): UseQueryResult<CollectionSummaryResponse, Error> {
  const client = useSafeQueryClient();
  return useQuery(
    {
      queryKey: invoicePaymentKeys.collectionSummary(params),
      queryFn: ({ signal }) => invoicePaymentsApi.getCollectionSummary(params, signal),
      enabled,
      staleTime: 15_000,
      placeholderData: keepPreviousData,
    },
    client,
  );
}

export function useRecordInvoicePayment() {
  const queryClient = useSafeQueryClient();
  return useMutation(
    {
      mutationFn: (payload: RecordInvoicePaymentPayload) => invoicePaymentsApi.record(payload),
      onSuccess: () => {
        queryClient.invalidateQueries({ queryKey: invoicePaymentKeys.all });
        queryClient.invalidateQueries({ queryKey: ['invoices'] });
        queryClient.invalidateQueries({ queryKey: customerQueryKeys.all });
      },
    },
    queryClient,
  );
}

export function useRecordBulkInvoicePayment(mode: 'collection' | 'finance' = 'collection') {
  const queryClient = useSafeQueryClient();
  return useMutation<BulkPaymentResponse, Error, RecordBulkPaymentPayload>(
    {
      mutationFn: (payload: RecordBulkPaymentPayload) => mode === 'finance'
        ? invoicePaymentsApi.recordFinancePayment(payload)
        : invoicePaymentsApi.recordBulk(payload),
      onSuccess: () => {
        queryClient.invalidateQueries({ queryKey: invoicePaymentKeys.all });
        queryClient.invalidateQueries({ queryKey: ['invoices'] });
        queryClient.invalidateQueries({ queryKey: customerQueryKeys.all });
      },
    },
    queryClient,
  );
}

export function useRequestPaymentHandover() {
  const queryClient = useSafeQueryClient();
  return useMutation<RequestHandoverResponse, Error, RequestHandoverPayload>(
    {
      mutationFn: (payload: RequestHandoverPayload) => invoicePaymentsApi.requestHandover(payload),
      onSuccess: () => {
        queryClient.invalidateQueries({ queryKey: invoicePaymentKeys.all });
      },
    },
    queryClient,
  );
}

export function useApproveInvoicePayment() {
  const queryClient = useSafeQueryClient();
  return useMutation(
    {
      mutationFn: ({ id, payload }: { id: string; payload?: ApproveInvoicePaymentPayload }) =>
        invoicePaymentsApi.approve(id, payload),
      onSuccess: (_data, variables) => {
        queryClient.invalidateQueries({ queryKey: invoicePaymentKeys.all });
        queryClient.invalidateQueries({ queryKey: invoicePaymentKeys.detail(variables.id) });
        queryClient.invalidateQueries({ queryKey: ['invoices'] });
        queryClient.invalidateQueries({ queryKey: customerQueryKeys.all });
        queryClient.invalidateQueries({ queryKey: coaKeys.all });
        queryClient.invalidateQueries({ queryKey: journalKeys.all });
        queryClient.invalidateQueries({ queryKey: pdcKeys.all });
      },
    },
    queryClient,
  );
}

export function useRejectInvoicePayment() {
  const queryClient = useSafeQueryClient();
  return useMutation(
    {
      mutationFn: ({ id, payload }: { id: string; payload: RejectInvoicePaymentPayload }) =>
        invoicePaymentsApi.reject(id, payload),
      onSuccess: (_data, variables) => {
        queryClient.invalidateQueries({ queryKey: invoicePaymentKeys.all });
        queryClient.invalidateQueries({ queryKey: invoicePaymentKeys.detail(variables.id) });
        queryClient.invalidateQueries({ queryKey: ['invoices'] });
        queryClient.invalidateQueries({ queryKey: customerQueryKeys.all });
      },
    },
    queryClient,
  );
}

export function useReverseInvoicePayment() {
  const queryClient = useSafeQueryClient();
  return useMutation(
    {
      mutationFn: ({ id, payload }: { id: string; payload: ReverseInvoicePaymentPayload }) =>
        invoicePaymentsApi.reverse(id, payload),
      onSuccess: (_data, variables) => {
        queryClient.invalidateQueries({ queryKey: invoicePaymentKeys.all });
        queryClient.invalidateQueries({ queryKey: invoicePaymentKeys.detail(variables.id) });
        queryClient.invalidateQueries({ queryKey: ['invoices'] });
        queryClient.invalidateQueries({ queryKey: customerQueryKeys.all });
        queryClient.invalidateQueries({ queryKey: coaKeys.all });
        queryClient.invalidateQueries({ queryKey: journalKeys.all });
      },
    },
    queryClient,
  );
}
