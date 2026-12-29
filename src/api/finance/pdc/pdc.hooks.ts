import React from 'react';
import {
  QueryClient,
  QueryClientContext,
  useMutation,
  useQuery,
  UseQueryResult,
} from '@tanstack/react-query';
import { pdcApi } from './pdc.api';
import { coaKeys } from '../coa/coa.hooks';
import { journalKeys } from '../journals/journals.hooks';
import { customerQueryKeys } from '../../customers/customers.hooks';
import type {
  BouncePdcPayload,
  ClearPdcPayload,
  PaginatedPdcResponse,
  PdcChequeRecord,
  PdcQueryParams,
} from './pdc.types';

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

export const pdcKeys = {
  all: ['finance', 'pdc'] as const,
  lists: () => [...pdcKeys.all, 'list'] as const,
  list: (params?: PdcQueryParams) => [...pdcKeys.lists(), params] as const,
  details: () => [...pdcKeys.all, 'detail'] as const,
  detail: (id: string) => [...pdcKeys.details(), id] as const,
};

export function usePdcCheques(params?: PdcQueryParams): UseQueryResult<PaginatedPdcResponse, Error> {
  const client = useSafeQueryClient();
  return useQuery(
    {
      queryKey: pdcKeys.list(params),
      queryFn: ({ signal }) => pdcApi.list(params, signal),
      staleTime: 0,
    },
    client,
  );
}

export function usePdcCheque(id: string): UseQueryResult<PdcChequeRecord, Error> {
  const client = useSafeQueryClient();
  return useQuery(
    {
      queryKey: pdcKeys.detail(id),
      queryFn: ({ signal }) => pdcApi.getById(id, signal),
      enabled: Boolean(id),
      staleTime: 0,
    },
    client,
  );
}

export function useClearPdcCheque() {
  const queryClient = useSafeQueryClient();
  return useMutation(
    {
      mutationFn: ({ id, payload }: { id: string; payload: ClearPdcPayload }) =>
        pdcApi.clearCheque(id, payload),
      onSuccess: (_data, variables) => {
        queryClient.invalidateQueries({ queryKey: pdcKeys.all });
        queryClient.invalidateQueries({ queryKey: pdcKeys.detail(variables.id) });
        queryClient.invalidateQueries({ queryKey: coaKeys.all });
        queryClient.invalidateQueries({ queryKey: journalKeys.all });
        queryClient.invalidateQueries({ queryKey: ['invoice-payments'] });
        queryClient.invalidateQueries({ queryKey: ['invoices'] });
        queryClient.invalidateQueries({ queryKey: ['finance', 'reports'] });
      },
    },
    queryClient,
  );
}

export function useBouncePdcCheque() {
  const queryClient = useSafeQueryClient();
  return useMutation(
    {
      mutationFn: ({ id, payload }: { id: string; payload: BouncePdcPayload }) =>
        pdcApi.bounceCheque(id, payload),
      onSuccess: (_data, variables) => {
        queryClient.invalidateQueries({ queryKey: pdcKeys.all });
        queryClient.invalidateQueries({ queryKey: pdcKeys.detail(variables.id) });
        queryClient.invalidateQueries({ queryKey: coaKeys.all });
        queryClient.invalidateQueries({ queryKey: journalKeys.all });
        queryClient.invalidateQueries({ queryKey: ['invoice-payments'] });
        queryClient.invalidateQueries({ queryKey: ['invoices'] });
        queryClient.invalidateQueries({ queryKey: customerQueryKeys.all });
        queryClient.invalidateQueries({ queryKey: ['finance', 'reports'] });
      },
    },
    queryClient,
  );
}
