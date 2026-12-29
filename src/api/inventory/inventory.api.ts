import { apiGet, apiGetPaginated, apiPost } from '../client';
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
  StockMovementApiItem,
  DamagedStockApiItem,
  DamagedPhysicalUnitItem,
  ListAvailableInventoryUnitsParams,
  PaginatedAvailableInventoryUnitsResponse,
  ProductInventoryDetailsResponse,
  AvailableInventoryUnit,
  ListSupplierReturnsParams,
  PaginatedSupplierReturnsResponse,
  StockBalanceSummary,
  StockValuationResponse,
} from './inventory.types';

export const inventoryApi = {
  getProductInventoryDetails: (
    productId: string,
    page = 1,
    pageSize = 20,
    signal?: AbortSignal,
  ): Promise<ProductInventoryDetailsResponse> =>
    apiGet<ProductInventoryDetailsResponse>(
      `/inventory/products/${encodeURIComponent(productId)}/details?page=${page}&pageSize=${Math.min(pageSize, 100)}`,
      { signal, suppressErrorToast: true },
    ),

  getAvailableUnits: async (
    productId: string,
    params: ListAvailableInventoryUnitsParams = {},
    signal?: AbortSignal,
  ): Promise<PaginatedAvailableInventoryUnitsResponse> => {
    const query = new URLSearchParams();
    if (params.page) query.set('page', String(params.page));
    if (params.pageSize) query.set('pageSize', String(Math.min(params.pageSize, 100)));
    if (params.search?.trim()) query.set('search', params.search.trim());
    if (params.serialsOnly) query.set('serialsOnly', 'true');
    const qs = query.toString();
    const result = await apiGetPaginated<AvailableInventoryUnit>(
      `/inventory/products/${encodeURIComponent(productId)}/available-units${qs ? `?${qs}` : ''}`,
      { signal, suppressErrorToast: true },
    );
    return {
      data: result.data,
      meta: {
        ...result.meta,
        totalPages: Math.ceil(result.meta.total / Math.max(result.meta.pageSize || 25, 1)),
      },
    };
  },

  getInHouseUnits: async (
    productId: string | undefined,
    params: ListAvailableInventoryUnitsParams = {},
    signal?: AbortSignal,
  ): Promise<PaginatedAvailableInventoryUnitsResponse> => {
    const query = new URLSearchParams();
    if (params.page) query.set('page', String(params.page));
    if (params.pageSize) query.set('pageSize', String(Math.min(params.pageSize, 100)));
    if (params.search?.trim()) query.set('search', params.search.trim());
    if (params.serialsOnly) query.set('serialsOnly', 'true');
    if (params.condition) query.set('condition', params.condition);
    if (params.batchId) query.set('batchId', params.batchId);
    if (params.sortBy) query.set('sortBy', params.sortBy);
    const qs = query.toString();
    const path = params.condition === 'DAMAGED'
      ? (productId ? `/inventory/products/${encodeURIComponent(productId)}/damaged-units` : '/inventory/damaged-unit-identifiers')
      : (productId ? `/inventory/products/${encodeURIComponent(productId)}/in-house-units` : '/inventory/in-house-units');
    const result = await apiGetPaginated<AvailableInventoryUnit>(
      `${path}${qs ? `?${qs}` : ''}`,
      { signal, suppressErrorToast: true },
    );
    return {
      data: result.data,
      meta: {
        ...result.meta,
        totalPages: Math.ceil(result.meta.total / Math.max(result.meta.pageSize || 25, 1)),
      },
    };
  },

  getStockBalances: async (
    params: ListStockBalancesParams = {},
    signal?: AbortSignal,
  ): Promise<PaginatedStockBalancesResponse> => {
    const query = new URLSearchParams();
    if (params.page) query.set('page', String(params.page));
    if (params.pageSize) query.set('pageSize', String(Math.min(params.pageSize, 100)));
    if (params.search?.trim()) query.set('search', params.search.trim());
    if (params.categoryId) query.set('categoryId', params.categoryId);
    if (params.brandId) query.set('brandId', params.brandId);
    if (params.lowStockOnly) query.set('lowStockOnly', 'true');

    const qs = query.toString();
    const res = await apiGetPaginated<StockBalanceApiItem>(
      `/inventory/balances${qs ? `?${qs}` : ''}`,
      { signal },
    );

    return {
      data: res.data,
      meta: {
        ...res.meta,
        totalPages: Math.ceil(res.meta.total / Math.max(res.meta.pageSize || 20, 1)),
      },
    };
  },

  getStockBalanceSummary: (
    params: Omit<ListStockBalancesParams, 'page' | 'pageSize' | 'lowStockOnly'> = {},
    signal?: AbortSignal,
  ): Promise<StockBalanceSummary> => {
    const query = new URLSearchParams();
    if (params.search?.trim()) query.set('search', params.search.trim());
    if (params.categoryId) query.set('categoryId', params.categoryId);
    if (params.brandId) query.set('brandId', params.brandId);
    const qs = query.toString();
    return apiGet<StockBalanceSummary>(`/inventory/summary${qs ? `?${qs}` : ''}`, { signal });
  },

  getStockValuation: (
    params: ListStockBalancesParams = {},
    signal?: AbortSignal,
  ): Promise<StockValuationResponse> => {
    const query = new URLSearchParams();
    if (params.page) query.set('page', String(params.page));
    if (params.pageSize) query.set('pageSize', String(Math.min(params.pageSize, 100)));
    if (params.search?.trim()) query.set('search', params.search.trim());
    if (params.categoryId) query.set('categoryId', params.categoryId);
    if (params.brandId) query.set('brandId', params.brandId);
    const qs = query.toString();
    return apiGet<StockValuationResponse>(`/inventory/valuation${qs ? `?${qs}` : ''}`, { signal });
  },

  getProductStockBalance: async (
    productId: string,
    signal?: AbortSignal,
  ): Promise<StockBalanceApiItem> => {
    return apiGet<StockBalanceApiItem>(`/inventory/balances/${productId}`, { signal });
  },

  getStockMovements: async (
    params: ListStockMovementsParams = {},
    signal?: AbortSignal,
  ): Promise<PaginatedStockMovementsResponse> => {
    const query = new URLSearchParams();
    if (params.page) query.set('page', String(params.page));
    if (params.pageSize) query.set('pageSize', String(Math.min(params.pageSize, 100)));
    if (params.productId) query.set('productId', params.productId);
    if (params.movementType) query.set('movementType', params.movementType);
    if (params.referenceDocumentType) query.set('referenceDocumentType', params.referenceDocumentType);
    if (params.fromDate) query.set('fromDate', params.fromDate);
    if (params.toDate) query.set('toDate', params.toDate);

    const qs = query.toString();
    const res = await apiGetPaginated<StockMovementApiItem>(
      `/inventory/movements${qs ? `?${qs}` : ''}`,
      { signal },
    );

    return {
      data: res.data,
      meta: {
        ...res.meta,
        totalPages: Math.ceil(res.meta.total / Math.max(res.meta.pageSize || 20, 1)),
      },
    };
  },

  getDamagedStock: async (
    params: ListDamagedStockParams = {},
    signal?: AbortSignal,
  ): Promise<PaginatedDamagedStockResponse> => {
    const query = new URLSearchParams();
    if (params.page) query.set('page', String(params.page));
    if (params.pageSize) query.set('pageSize', String(Math.min(params.pageSize, 100)));
    if (params.search?.trim()) query.set('search', params.search.trim());
    const qs = query.toString();
    const res = await apiGetPaginated<DamagedStockApiItem>(
      `/inventory/damaged${qs ? `?${qs}` : ''}`,
      { signal },
    );
    return {
      data: res.data,
      meta: {
        ...res.meta,
        totalPages: Math.ceil(res.meta.total / Math.max(res.meta.pageSize || 20, 1)),
      },
    };
  },

  getPendingSupplierReturns: async (
    params: ListSupplierReturnsParams = {},
    signal?: AbortSignal,
  ): Promise<PaginatedSupplierReturnsResponse> => {
    const query = new URLSearchParams();
    if (params.page) query.set('page', String(params.page));
    if (params.pageSize) query.set('pageSize', String(Math.min(params.pageSize, 20)));
    const qs = query.toString();
    const result = await apiGetPaginated<PaginatedSupplierReturnsResponse['data'][number]>(
      `/inventory/damaged/supplier-returns${qs ? `?${qs}` : ''}`,
      { signal },
    );
    return {
      data: result.data,
      meta: {
        ...result.meta,
        totalPages: Math.ceil(result.meta.total / Math.max(result.meta.pageSize || 20, 1)),
      },
    };
  },

  recoverDamagedStock: (payload: RecoverDamagedStockPayload) =>
    apiPost<{ productId: string; recoveredQuantity: number; message: string }>(
      '/inventory/damaged/recover',
      payload,
      { suppressErrorToast: true },
    ),

  scrapOffDamagedStock: (payload: ScrapDamagedStockPayload) =>
    apiPost<{ productId: string; scrappedQuantity: number; message: string }>(
      '/inventory/damaged/scrap',
      payload,
      { suppressErrorToast: true },
    ),

  getDamagedUnits: async (
    productId: string,
    params: DamagedUnitsQueryParams = {},
    signal?: AbortSignal,
  ): Promise<PaginatedDamagedUnitsResponse> => {
    const query = new URLSearchParams();
    if (params.page) query.set('page', String(params.page));
    if (params.pageSize) query.set('pageSize', String(Math.min(params.pageSize, 200)));
    if (params.search?.trim()) query.set('search', params.search.trim());
    const qs = query.toString();
    const res = await apiGetPaginated<DamagedPhysicalUnitItem>(
      `/inventory/damaged/${encodeURIComponent(productId)}/units${qs ? `?${qs}` : ''}`,
      { signal },
    );
    return {
      data: res.data,
      meta: {
        ...res.meta,
        totalPages: Math.ceil(res.meta.total / Math.max(res.meta.pageSize || 24, 1)),
      },
    };
  },

  getScrapOffUnits: async (
    productId: string,
    params: DamagedUnitsQueryParams = {},
    signal?: AbortSignal,
  ): Promise<PaginatedDamagedUnitsResponse> => {
    const query = new URLSearchParams();
    if (params.page) query.set('page', String(params.page));
    if (params.pageSize) query.set('pageSize', String(Math.min(params.pageSize, 200)));
    if (params.search?.trim()) query.set('search', params.search.trim());
    const qs = query.toString();
    const res = await apiGetPaginated<DamagedPhysicalUnitItem>(
      `/inventory/scrap-off/${encodeURIComponent(productId)}/units${qs ? `?${qs}` : ''}`,
      { signal },
    );
    return {
      data: res.data,
      meta: {
        ...res.meta,
        totalPages: Math.ceil(res.meta.total / Math.max(res.meta.pageSize || 24, 1)),
      },
    };
  },

  returnDamagedToSupplier: (payload: ReturnDamagedToSupplierPayload) =>
    apiPost<{
      id: string;
      productId: string;
      returnNumber: string;
      financeStatus: 'PENDING_FINANCE_REVIEW';
      debitNoteNumber: string;
      returnedQuantity: number;
      unitBarcodes: string[];
      totalEstimatedValue: string;
      message: string;
    }>(
      '/inventory/damaged/return-to-supplier',
      payload,
      { suppressErrorToast: true },
    ),
};
