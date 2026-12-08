import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
  UseQueryResult,
} from '@tanstack/react-query';
import { inventoryApi } from './inventory.api';
import type {
  DamagedUnitsQueryParams,
  ListDamagedStockParams,
  ListStockBalancesParams,
  ListStockMovementsParams,
  PaginatedDamagedStockResponse,
  PaginatedDamagedUnitsResponse,
  PaginatedStockBalancesResponse,
  PaginatedStockMovementsResponse,
  RecoverDamagedStockPayload,
  ReturnDamagedToSupplierPayload,
  ScrapDamagedStockPayload,
  StockBalanceApiItem,
  ListAvailableInventoryUnitsParams,
  PaginatedAvailableInventoryUnitsResponse,
  ProductInventoryDetailsResponse,
  ListSupplierReturnsParams,
  PaginatedSupplierReturnsResponse,
  ListStockAdjustmentsParams,
  PaginatedStockAdjustmentsResponse,
  CreateStockAdjustmentPayload,
  ApproveStockAdjustmentPayload,
  RejectStockAdjustmentPayload,
} from './inventory.types';

export const inventoryQueryKeys = {
  all: ['inventory'] as const,
  balances: () => [...inventoryQueryKeys.all, 'balances'] as const,
  adjustments: () => [...inventoryQueryKeys.all, 'adjustments'] as const,
  adjustmentsList: (params?: ListStockAdjustmentsParams) =>
    [...inventoryQueryKeys.adjustments(), params] as const,
  balancesList: (params?: ListStockBalancesParams) =>
    [...inventoryQueryKeys.balances(), params] as const,
  balanceDetail: (productId: string) =>
    [...inventoryQueryKeys.balances(), productId] as const,
  productDetails: (productId: string) =>
    [...inventoryQueryKeys.all, 'product-details', productId] as const,
  availableUnits: (productId: string, params?: ListAvailableInventoryUnitsParams) =>
    [...inventoryQueryKeys.all, 'available-units', productId, params] as const,
  movements: () => [...inventoryQueryKeys.all, 'movements'] as const,
  movementsList: (params?: ListStockMovementsParams) =>
    [...inventoryQueryKeys.movements(), params] as const,
  damaged: () => [...inventoryQueryKeys.all, 'damaged'] as const,
  damagedList: (params?: ListDamagedStockParams) =>
    [...inventoryQueryKeys.damaged(), params] as const,
  supplierReturns: () => [...inventoryQueryKeys.all, 'supplier-returns'] as const,
  supplierReturnsList: (params?: ListSupplierReturnsParams) =>
    [...inventoryQueryKeys.supplierReturns(), params] as const,
  damagedUnits: (productId: string, params?: DamagedUnitsQueryParams) =>
    [...inventoryQueryKeys.damaged(), productId, 'units', params] as const,
  scrapOffUnits: (productId: string, params?: DamagedUnitsQueryParams) =>
    [...inventoryQueryKeys.all, 'scrap-off-units', productId, params] as const,
};

export function useStockAdjustments(
  params: ListStockAdjustmentsParams = {},
): UseQueryResult<PaginatedStockAdjustmentsResponse, Error> {
  return useQuery({
    queryKey: inventoryQueryKeys.adjustmentsList(params),
    queryFn: ({ signal }) => inventoryApi.getStockAdjustments(params, signal),
    placeholderData: keepPreviousData,
    staleTime: 15_000,
  });
}

export function useCreateStockAdjustment() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: CreateStockAdjustmentPayload) => inventoryApi.createStockAdjustment(payload),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: inventoryQueryKeys.all }),
  });
}

export function useApproveStockAdjustment() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: ApproveStockAdjustmentPayload }) =>
      inventoryApi.approveStockAdjustment(id, payload),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: inventoryQueryKeys.all }),
  });
}

export function useRejectStockAdjustment() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: RejectStockAdjustmentPayload }) =>
      inventoryApi.rejectStockAdjustment(id, payload),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: inventoryQueryKeys.all }),
  });
}

export function useProductInventoryDetails(
  productId: string | undefined,
  enabled = true,
): UseQueryResult<ProductInventoryDetailsResponse, Error> {
  return useQuery({
    queryKey: inventoryQueryKeys.productDetails(productId ?? ''),
    queryFn: ({ signal }) => inventoryApi.getProductInventoryDetails(productId!, signal),
    enabled: Boolean(productId) && enabled,
    staleTime: 15_000,
    gcTime: 300_000,
  });
}

export function useAvailableInventoryUnits(
  productId: string | undefined,
  params: ListAvailableInventoryUnitsParams = {},
  enabled = true,
): UseQueryResult<PaginatedAvailableInventoryUnitsResponse, Error> {
  return useQuery({
    queryKey: inventoryQueryKeys.availableUnits(productId ?? '', params),
    queryFn: ({ signal }) => inventoryApi.getAvailableUnits(productId!, params, signal),
    enabled: Boolean(productId) && enabled,
    placeholderData: keepPreviousData,
    staleTime: 15_000,
    gcTime: 300_000,
  });
}

export function useStockBalances(
  params: ListStockBalancesParams = {},
  options?: { enabled?: boolean },
): UseQueryResult<PaginatedStockBalancesResponse, Error> {
  return useQuery({
    queryKey: inventoryQueryKeys.balancesList(params),
    queryFn: ({ signal }) => inventoryApi.getStockBalances(params, signal),
    enabled: options?.enabled ?? true,
    placeholderData: keepPreviousData,
    staleTime: 30_000,
    gcTime: 300_000,
  });
}

export function useProductStockBalance(
  productId: string,
  options?: { enabled?: boolean },
): UseQueryResult<StockBalanceApiItem, Error> {
  return useQuery({
    queryKey: inventoryQueryKeys.balanceDetail(productId),
    queryFn: ({ signal }) => inventoryApi.getProductStockBalance(productId, signal),
    enabled: Boolean(productId) && (options?.enabled ?? true),
    staleTime: 30_000,
    gcTime: 300_000,
  });
}

export function useStockMovements(
  params: ListStockMovementsParams = {},
  options?: { enabled?: boolean },
): UseQueryResult<PaginatedStockMovementsResponse, Error> {
  return useQuery({
    queryKey: inventoryQueryKeys.movementsList(params),
    queryFn: ({ signal }) => inventoryApi.getStockMovements(params, signal),
    enabled: options?.enabled ?? true,
    placeholderData: keepPreviousData,
    staleTime: 30_000,
    gcTime: 300_000,
  });
}

export function useDamagedStock(
  params: ListDamagedStockParams = {},
  options?: { enabled?: boolean },
): UseQueryResult<PaginatedDamagedStockResponse, Error> {
  return useQuery({
    queryKey: inventoryQueryKeys.damagedList(params),
    queryFn: ({ signal }) => inventoryApi.getDamagedStock(params, signal),
    enabled: options?.enabled ?? true,
    placeholderData: keepPreviousData,
    staleTime: 30_000,
    gcTime: 300_000,
  });
}

export function usePendingSupplierReturns(
  params: ListSupplierReturnsParams = {},
  options?: { enabled?: boolean },
): UseQueryResult<PaginatedSupplierReturnsResponse, Error> {
  return useQuery({
    queryKey: inventoryQueryKeys.supplierReturnsList(params),
    queryFn: ({ signal }) => inventoryApi.getPendingSupplierReturns(params, signal),
    enabled: options?.enabled ?? true,
    placeholderData: keepPreviousData,
    staleTime: 30_000,
  });
}

export function useRecoverDamagedStock() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: RecoverDamagedStockPayload) => inventoryApi.recoverDamagedStock(payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: inventoryQueryKeys.all });
    },
  });
}

export function useScrapOffDamagedStock() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: ScrapDamagedStockPayload) => inventoryApi.scrapOffDamagedStock(payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: inventoryQueryKeys.all });
    },
  });
}

export function useDamagedUnits(
  productId: string | undefined,
  params: DamagedUnitsQueryParams = {},
  enabled = true,
): UseQueryResult<PaginatedDamagedUnitsResponse, Error> {
  return useQuery({
    queryKey: inventoryQueryKeys.damagedUnits(productId ?? '', params),
    queryFn: ({ signal }) => inventoryApi.getDamagedUnits(productId!, params, signal),
    enabled: Boolean(productId) && enabled,
    placeholderData: keepPreviousData,
    staleTime: 15_000,
  });
}

export function useScrapOffUnits(
  productId: string | undefined,
  params: DamagedUnitsQueryParams = {},
  enabled = true,
): UseQueryResult<PaginatedDamagedUnitsResponse, Error> {
  return useQuery({
    queryKey: inventoryQueryKeys.scrapOffUnits(productId ?? '', params),
    queryFn: ({ signal }) => inventoryApi.getScrapOffUnits(productId!, params, signal),
    enabled: Boolean(productId) && enabled,
    placeholderData: keepPreviousData,
    staleTime: 15_000,
  });
}

export function useReturnDamagedToSupplier() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: ReturnDamagedToSupplierPayload) =>
      inventoryApi.returnDamagedToSupplier(payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: inventoryQueryKeys.all });
    },
  });
}
