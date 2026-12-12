import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { warrantyApi } from './warranty.api';
import type {
  CreateWarrantyClaimPayload,
  QueryWarrantyClaimsParams,
  RegisterWarrantyNotePayload,
  WarrantyNotesQuery,
  WarrantyOverviewQuery,
} from './warranty.types';
import { inventoryQueryKeys } from '../inventory/inventory.hooks';
import { customerQueryKeys } from '../customers/customers.hooks';

export const warrantyQueryKeys = {
  all: ['warranty'] as const,
  overviews: () => [...warrantyQueryKeys.all, 'overview'] as const,
  overview: (params?: WarrantyOverviewQuery) => [...warrantyQueryKeys.overviews(), params] as const,
  notesLists: () => [...warrantyQueryKeys.all, 'notes'] as const,
  notesList: (params?: WarrantyNotesQuery) => [...warrantyQueryKeys.notesLists(), params] as const,
  unitLookup: (barcode: string) => [...warrantyQueryKeys.all, 'unit-lookup', barcode] as const,
  claimLookup: (barcode: string) => [...warrantyQueryKeys.all, 'claim-lookup', barcode] as const,
  claimsLists: () => [...warrantyQueryKeys.all, 'claims'] as const,
  claimsList: (params?: QueryWarrantyClaimsParams) => [...warrantyQueryKeys.claimsLists(), params] as const,
  claimDetail: (id: string) => [...warrantyQueryKeys.all, 'claim-detail', id] as const,
  replacementProducts: (search: string) =>
    [...warrantyQueryKeys.all, 'replacement-products', search] as const,
};

export function useWarrantyOverview(params?: WarrantyOverviewQuery, enabled = true) {
  return useQuery({
    queryKey: warrantyQueryKeys.overview(params),
    queryFn: ({ signal }) => warrantyApi.getOverview(params, signal),
    enabled,
    placeholderData: keepPreviousData,
    staleTime: 15_000,
  });
}

export function useWarrantyNotes(params?: WarrantyNotesQuery, enabled = true) {
  return useQuery({
    queryKey: warrantyQueryKeys.notesList(params),
    queryFn: ({ signal }) => warrantyApi.listNotes(params, signal),
    enabled,
    placeholderData: keepPreviousData,
    staleTime: 15_000,
  });
}

export function useWarrantyUnitLookup(barcode: string) {
  return useQuery({
    queryKey: warrantyQueryKeys.unitLookup(barcode),
    queryFn: ({ signal }) => warrantyApi.lookupUnitByBarcode(barcode, signal),
    enabled: Boolean(barcode.trim()),
    retry: false,
    staleTime: 0,
  });
}

export function useRegisterWarrantyNote() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: RegisterWarrantyNotePayload) => warrantyApi.registerNote(payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: warrantyQueryKeys.all });
      queryClient.invalidateQueries({ queryKey: customerQueryKeys.all });
    },
  });
}

export function useWarrantyClaimLookup(barcode: string) {
  return useQuery({
    queryKey: warrantyQueryKeys.claimLookup(barcode),
    queryFn: ({ signal }) => warrantyApi.lookupClaimByBarcode(barcode, signal),
    enabled: Boolean(barcode.trim()),
    retry: false,
    staleTime: 0,
  });
}

export function useReplacementProducts(search: string, enabled = true) {
  return useQuery({
    queryKey: warrantyQueryKeys.replacementProducts(search),
    queryFn: ({ signal }) => warrantyApi.listReplacementProducts({ search, limit: 25 }, signal),
    enabled,
    staleTime: 10_000,
  });
}

export function useWarrantyClaims(params?: QueryWarrantyClaimsParams, enabled = true) {
  return useQuery({
    queryKey: warrantyQueryKeys.claimsList(params),
    queryFn: ({ signal }) => warrantyApi.listClaims(params, signal),
    enabled,
    placeholderData: keepPreviousData,
    staleTime: 15_000,
  });
}

export function useWarrantyClaimDetail(id: string) {
  return useQuery({
    queryKey: warrantyQueryKeys.claimDetail(id),
    queryFn: ({ signal }) => warrantyApi.getClaimById(id, signal),
    enabled: Boolean(id),
    staleTime: 10_000,
  });
}

export function useCreateWarrantyClaim() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: CreateWarrantyClaimPayload) => warrantyApi.createClaim(payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: warrantyQueryKeys.all });
      queryClient.invalidateQueries({ queryKey: inventoryQueryKeys.all });
      queryClient.invalidateQueries({ queryKey: customerQueryKeys.all });
    },
  });
}

export function useCancelWarrantyClaim() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, reason }: { id: string; reason: string }) =>
      warrantyApi.cancelClaim(id, reason),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: warrantyQueryKeys.all });
      queryClient.invalidateQueries({ queryKey: inventoryQueryKeys.all });
    },
  });
}

export function useReissueWarrantyClaim() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, replacementProductId, replacementBatchId }: { id: string; replacementProductId?: string; replacementBatchId?: string }) =>
      warrantyApi.reissueClaim(id, replacementProductId, replacementBatchId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: warrantyQueryKeys.all });
      queryClient.invalidateQueries({ queryKey: inventoryQueryKeys.all });
    },
  });
}
