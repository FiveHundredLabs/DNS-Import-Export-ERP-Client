export type ProductStatus = 'ACTIVE' | 'INACTIVE' | 'DELETED';
export type EditableProductStatus = 'ACTIVE' | 'INACTIVE';
export type ProductUnitOfMeasure =
  | 'PCS'
  | 'BOX'
  | 'PACK'
  | 'SET'
  | 'KG'
  | 'G'
  | 'L'
  | 'ML'
  | 'M'
  | 'CM'
  | 'ROLL'
  | 'PAIR'
  | 'DOZEN';

export interface ProductUomOption {
  id: ProductUnitOfMeasure;
  name: string;
  code: ProductUnitOfMeasure;
  symbol: string;
  createdAt: string;
  updatedAt: string;
}

export const PRODUCT_UNIT_OF_MEASURES: ProductUomOption[] = [
  { id: 'PCS', name: 'Pieces', code: 'PCS', symbol: 'pcs', createdAt: '', updatedAt: '' },
  { id: 'BOX', name: 'Boxes', code: 'BOX', symbol: 'box', createdAt: '', updatedAt: '' },
  { id: 'PACK', name: 'Packs', code: 'PACK', symbol: 'pack', createdAt: '', updatedAt: '' },
  { id: 'SET', name: 'Sets', code: 'SET', symbol: 'set', createdAt: '', updatedAt: '' },
  { id: 'KG', name: 'Kilograms', code: 'KG', symbol: 'kg', createdAt: '', updatedAt: '' },
  { id: 'G', name: 'Grams', code: 'G', symbol: 'g', createdAt: '', updatedAt: '' },
  { id: 'L', name: 'Liters', code: 'L', symbol: 'L', createdAt: '', updatedAt: '' },
  { id: 'ML', name: 'Milliliters', code: 'ML', symbol: 'mL', createdAt: '', updatedAt: '' },
  { id: 'M', name: 'Meters', code: 'M', symbol: 'm', createdAt: '', updatedAt: '' },
  { id: 'CM', name: 'Centimeters', code: 'CM', symbol: 'cm', createdAt: '', updatedAt: '' },
  { id: 'ROLL', name: 'Rolls', code: 'ROLL', symbol: 'roll', createdAt: '', updatedAt: '' },
  { id: 'PAIR', name: 'Pairs', code: 'PAIR', symbol: 'pair', createdAt: '', updatedAt: '' },
  { id: 'DOZEN', name: 'Dozens', code: 'DOZEN', symbol: 'doz', createdAt: '', updatedAt: '' },
];

export interface ProductStockBalance {
  id: string;
  productId: string;
  availableQuantity: number;
  reservedQuantity: number;
  dispatchQuantity: number;
  deliveredQuantity: number;
  soldQuantity: number;
  damagedQuantity: number;
  scrapOffQuantity: number;
  createdAt?: string;
  updatedAt?: string;
}

export interface ProductPricing {
  costPrice: number;
  currentSellingPrice: number;
  minimumSellingPrice: number;
  minFloorPricePercentage?: number;
  maxDiscountPercentage: number;
  showroomDiscountPercentage: number;
  taxRatePercentage: number;
  discountLevel1?: number;
  discountLevel2?: number;
  discountLevel3?: number;
  discountLevels: number[];
  latestBatchCostPrice?: number | null;
  latestBatchSellingPrice?: number | null;
  latestBatchFloorPct?: number | null;
  hasBatchPricing?: boolean;
  batchNumber?: string | null;
}

export interface StockBatchItem {
  id: string;
  batchNumber: string;
  grnId: string;
  grnNumber: string;
  grnDate: string;
  grnStatus: string;
  supplierName: string | null;
  unitCost: number;
  sellingPrice: number;
  minFloorPricePercentage: number;
  minimumFloorPrice?: number;
  initialQuantity: number;
  availableQuantity: number;
  status: 'ACTIVE' | 'HOLD' | 'DEPLETED';
  receivedDate: string;
  createdAt: string;
  updatedAt: string;
}

export interface BatchPricingSummary {
  totalBatches: number;
  activeBatches: number;
  holdBatches: number;
  depletedBatches: number;
  totalAvailableQty: number;
  latestCostPrice: number | null;
  latestSellingPrice: number | null;
  eligibleForPriceUpdate: number;
}

export interface ProductPriceHistoryItem {
  id: string;
  batchId?: string;
  batchNumber?: string;
  oldPrice: number;
  newPrice: number;
  strategy: 'STANDARDIZE_UNIFORM' | 'PRESERVE_BATCH';
  changeReason: string;
  changedBy: string;
  changedAt: string;
  affectedBatchCount?: number;
}

export interface ProductBatchPricingResponse {
  productId: string;
  productName: string;
  sku: string;
  barcode: string;
  batches: StockBatchItem[];
  priceHistory?: ProductPriceHistoryItem[];
  summary: BatchPricingSummary;
}

export interface OrderableBatchesResponse {
  product: {
    id: string;
    sku: string;
    name: string;
    unitOfMeasure: string;
    minimumSellingPrice: number;
    totalAvailableQuantity: number;
  };
  batches: Array<{
    id: string;
    batchNumber: string;
    status: 'ACTIVE';
    availableQuantity: number;
    initialQuantity: number;
    receivedDate: string;
    unitCost: number;
    sellingPrice: number;
    minFloorPricePercentage: number;
    grn: { grnNumber: string };
  }>;
}

export interface EligibleBatchPreviewItem {
  id: string;
  batchNumber: string;
  grnNumber: string;
  grnDate: string;
  status: 'ACTIVE' | 'HOLD';
  availableQuantity: number;
  unitCost: number;
  currentSellingPrice: number;
  minFloorPricePercentage: number;
  profitMarginPercentage?: number;
  currentMinFloorPrice?: number;
}

export interface BatchPricePreviewResponse {
  productId: string;
  productName: string;
  sku: string;
  count: number;
  batches: EligibleBatchPreviewItem[];
}

export interface UpdateBatchPricePayload {
  newSellingPrice: number;
  minFloorPricePercentage?: number;
  reason?: string;
  batchIds?: string[];
}

export interface UpdateBatchPriceResponse {
  success: boolean;
  productId: string;
  updatedCount: number;
  newSellingPrice: number;
  minFloorPricePercentage?: number;
  updatedBatches: Array<{
    id: string;
    batchNumber: string;
    previousPrice: number;
    newPrice: number;
    minFloorPricePercentage?: number;
    status: string;
    availableQuantity: number;
  }>;
}

export interface FloorPercentagePreviewItem {
  id: string;
  batchNumber: string;
  grnNumber: string;
  grnDate: string;
  status: 'ACTIVE' | 'HOLD';
  availableQuantity: number;
  unitCost: number;
  sellingPrice: number;
  currentFloorPercentage: number;
}

export interface FloorPercentagePreviewResponse {
  productId: string;
  productName: string;
  sku: string;
  currentProductFloorPercentage: number;
  count: number;
  batches: FloorPercentagePreviewItem[];
}

export interface UpdateProductFloorPercentagePayload {
  newFloorPercentage: number;
  propagateToBatches?: boolean;
  batchIds?: string[];
  reason?: string;
}

export interface UpdateProductFloorPercentageResponse {
  success: boolean;
  productId: string;
  newFloorPercentage: number;
  propagateToBatches: boolean;
  updatedBatchesCount: number;
}

export interface Product {
  id: string;
  sku: string;
  name: string;
  description?: string;
  categoryId: string;
  categoryName?: string;
  brandId?: string | null;
  brandName?: string;
  uomId?: string;
  uomCode?: string;
  barcode: string;
  pricing: ProductPricing;
  minFloorPricePercentage?: number;
  discountLevel1?: number;
  discountLevel2?: number;
  discountLevel3?: number;
  discountLevels: number[];
  hasWarranty?: boolean;
  warrantyPeriodMonths: number;
  status: ProductStatus;
  approvalStatus?: string;
  stockOnHand: number;
  damagedStock: number;
  lowStockAlertLevel?: number;
  requiresSerialNumber: boolean;
  stockBalance?: ProductStockBalance | null;
  creator?: {
    id: string;
    fullName: string;
    email: string;
  };
  createdAt: string;
  updatedAt: string;
}

export interface ListProductsParams {
  page?: number;
  pageSize?: number;
  search?: string;
  brandId?: string;
  categoryId?: string;
  status?: ProductStatus;
  unitOfMeasure?: ProductUnitOfMeasure;
  sortBy?: string;
  sortOrder?: 'asc' | 'desc';
}

export interface PaginatedProductsResponse {
  data: Product[];
  meta: {
    total: number;
    page: number;
    pageSize: number;
    totalPages: number;
  };
}

export interface CreateProductPayload {
  name: string;
  sku?: string;
  barcode?: string;
  description?: string;
  brandId?: string;
  categoryId: string;
  unitOfMeasure: ProductUnitOfMeasure;
  hasWarranty?: boolean;
  warrantyPeriod?: number;
  costPrice?: number;
  sellingPrice?: number;
  minimumSellingPrice?: number;
  minFloorPricePercentage?: number;
  hasSerialNumber?: boolean;
  discountLevels?: number[];
  showroomDiscount?: number;
  lowStockAlertLevel?: number;
}

export interface UpdateProductPayload {
  name?: string;
  description?: string;
  brandId?: string;
  categoryId?: string;
  unitOfMeasure?: ProductUnitOfMeasure;
  hasWarranty?: boolean;
  warrantyPeriod?: number;
  costPrice?: number;
  sellingPrice?: number;
  minimumSellingPrice?: number;
  minFloorPricePercentage?: number;
  hasSerialNumber?: boolean;
  discountLevels?: number[];
  showroomDiscount?: number;
  lowStockAlertLevel?: number;
  status?: EditableProductStatus;
}

export interface SkuPreviewResponse {
  previewPrefix: string;
  previewSku: string;
  note: string;
}
