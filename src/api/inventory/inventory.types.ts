export interface StockBalanceStages {
  available: number;
  reserved: number;
  dispatch: number;
  delivered: number;
  sold: number;
  damaged: number;
  scrapOff: number;
}

export interface StockBalanceApiItem {
  id: string;
  productId: string;
  sku: string;
  name: string;
  uom?: string;
  costPrice: number;
  sellingPrice: number;
  brand: string | null;
  category: string | null;
  categoryId?: string | null;
  reorderLevel: number;
  stages: StockBalanceStages;
  totalActiveStock: number;
  updatedAt: string;
}

export interface ProductInventoryBatch {
  id: string;
  batchNumber: string;
  grnNumber: string | null;
  availableQuantity: number;
  reservedQuantity: number;
  landedUnitCost: number;
  sellingPrice: number;
  minFloorPricePercentage?: number;
  minimumFloorPrice?: number;
  status: 'ACTIVE' | 'HOLD' | 'DEPLETED';
  receivedDate: string;
}

export interface ProductInventoryDetailsResponse {
  product: {
    id: string;
    name: string;
    sku: string;
    hasSerialNumber: boolean;
    discountLevel1: number;
    discountLevel2: number;
    discountLevel3: number;
    stages: StockBalanceStages;
    unassignedReservedQuantity: number;
    stockUpdatedAt: string | null;
  };
  batches: ProductInventoryBatch[];
  batchMeta: { total: number; page: number; pageSize: number; totalPages: number };
}

export interface AvailableInventoryUnit {
  id: string;
  barcode: string;
  serialNumber: string | null;
  status: string;
  batchNumber?: string | null;
  grnNumber?: string | null;
  productName?: string;
  sku?: string;
  createdAt?: string;
}

export interface ListAvailableInventoryUnitsParams {
  page?: number;
  pageSize?: number;
  search?: string;
  serialsOnly?: boolean;
  condition?: 'GOOD' | 'DAMAGED';
  batchId?: string;
  sortBy?: 'barcode' | 'batch';
}

export interface PaginatedAvailableInventoryUnitsResponse {
  data: AvailableInventoryUnit[];
  meta: {
    total: number;
    page: number;
    pageSize: number;
    totalPages: number;
    hasNextPage?: boolean;
    hasPreviousPage?: boolean;
  };
}

export interface ListStockBalancesParams {
  page?: number;
  pageSize?: number;
  search?: string;
  categoryId?: string;
  brandId?: string;
  lowStockOnly?: boolean;
}

export interface StockBalanceSummary {
  productCount: number;
  outOfStockCount: number;
  lowStockCount: number;
  stages: StockBalanceStages;
  asOf: string | null;
}

export interface StockValuationRow {
  productId: string;
  sku: string;
  name: string;
  category: string;
  stockValue: string;
  goodInHouseQuantity: number;
  incompleteBatchCount: number;
}

export interface StockValuationResponse {
  data: StockValuationRow[];
  summary: {
    goodInHouseStockValue: string;
    goodInHouseQuantity: number;
    incompleteBatchCount: number;
    valuedProductCount: number;
    asOf: string | null;
  };
  meta: { total: number; page: number; pageSize: number; totalPages: number };
}

export interface PaginatedStockBalancesResponse {
  data: StockBalanceApiItem[];
  meta: {
    total: number;
    page: number;
    pageSize: number;
    totalPages: number;
    hasNextPage?: boolean;
    hasPreviousPage?: boolean;
  };
}

export interface StockMovementApiItem {
  id: string;
  productId: string;
  batchId?: string | null;
  movementType: string;
  quantity: number;
  quantityDelta?: number | null;
  availableAfter?: number | null;
  reservedAfter?: number | null;
  dispatchAfter?: number | null;
  deliveredAfter?: number | null;
  soldAfter?: number | null;
  damagedAfter?: number | null;
  scrapOffAfter?: number | null;
  referenceDocumentType: string;
  referenceDocumentId?: string | null;
  performedById?: string | null;
  performedByName?: string | null;
  reason?: string | null;
  createdAt: string;
  product?: { id: string; sku: string; name: string };
  actor?: { id: string; fullName: string; email: string } | null;
}

export interface ListStockMovementsParams {
  page?: number;
  pageSize?: number;
  productId?: string;
  movementType?: string;
  referenceDocumentType?: string;
  fromDate?: string;
  toDate?: string;
}

export interface PaginatedStockMovementsResponse {
  data: StockMovementApiItem[];
  meta: {
    total: number;
    page: number;
    pageSize: number;
    totalPages: number;
  };
}

export interface DamagedPhysicalUnitItem {
  quarantineCost?: string | null;
  returnSupplier?: { id: string; name: string } | null;
  id: string;
  barcode: string;
  serialNumber?: string | null;
  status: string;
  updatedAt: string;
}

export interface DamagedStockApiItem {
  productId: string;
  sku: string;
  name: string;
  uom?: string;
  costPrice?: number;
  brand: string | null;
  category: string | null;
  damagedQuantity: number;
  scrapOffQuantity: number;
  updatedAt: string | null;
  physicalUnits: DamagedPhysicalUnitItem[];
}

export interface ListDamagedStockParams {
  page?: number;
  pageSize?: number;
  search?: string;
}

export interface PaginatedDamagedStockResponse {
  data: DamagedStockApiItem[];
  meta: {
    total: number;
    page: number;
    pageSize: number;
    totalPages: number;
    hasNextPage?: boolean;
    hasPreviousPage?: boolean;
  };
}

export interface RecoverDamagedStockPayload {
  productId: string;
  quantity: number;
  unitBarcodes: string[];
  notes?: string;
}

export interface ScrapDamagedStockPayload {
  productId: string;
  quantity: number;
  unitBarcodes: string[];
  reason: string;
}

export interface ReturnDamagedToSupplierPayload {
  productId: string;
  supplierId: string;
  unitBarcodes: string[];
  reason: string;
}

export type SupplierReturnSettlement = 'PAYABLE_CREDIT' | 'SUPPLIER_CLAIM';

export interface SupplierReturnDebitNote {
  journalEntry?: { entryNumber: string } | null;
  id: string;
  noteNumber: string;
  amount: string;
  journalEntryId: string | null;
  postedAt: string | null;
  settlement: SupplierReturnSettlement | null;
}

export interface PendingSupplierReturn {
  id: string;
  returnNumber: string;
  supplier: { id: string; name: string };
  product: { id: string; name: string; sku: string };
  quantity: number;
  totalEstimatedValue: string;
  supplierCostAmount?: string | null;
  reason: string;
  financeStatus: 'PENDING_FINANCE_REVIEW' | 'POSTED';
  debitNote: SupplierReturnDebitNote | null;
  createdBy: { id: string; fullName: string };
  createdAt: string;
  units: Array<{ barcode: string; estimatedUnitCost: string }>;
}

export interface ListSupplierReturnsParams {
  page?: number;
  pageSize?: number;
}

export interface PaginatedSupplierReturnsResponse {
  data: PendingSupplierReturn[];
  meta: {
    total: number;
    page: number;
    pageSize: number;
    totalPages: number;
    hasNextPage?: boolean;
    hasPreviousPage?: boolean;
  };
}

export interface DamagedUnitsQueryParams {
  page?: number;
  pageSize?: number;
  search?: string;
}

export interface PaginatedDamagedUnitsResponse {
  data: DamagedPhysicalUnitItem[];
  meta: {
    total: number;
    page: number;
    pageSize: number;
    totalPages: number;
  };
}
