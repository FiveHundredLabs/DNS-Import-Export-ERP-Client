import { BaseEntity } from './common';
export type { StockBatch, StockBatchStatus, PriceStrategyType, ProductSellingPriceHistory } from './inventory';

export type ProductStatus = 'ACTIVE' | 'INACTIVE' | 'DISCONTINUED';

export type ApprovalStatus = 'APPROVED' | 'PENDING_APPROVAL' | 'REJECTED';

export interface Category extends BaseEntity {
  name: string;
  code: string;
  description?: string;
}

export interface UnitOfMeasure extends BaseEntity {
  name: string;
  code: string;
  symbol: string;
}

export interface ProductPricing {
  costPrice: number;
  currentSellingPrice: number;
  minimumSellingPrice: number; // Lowest price rep can ever discount to
  minFloorPricePercentage?: number; // Batch & product level floor price limit %
  maxDiscountPercentage: number;
  showroomDiscountPercentage?: number;
  promotionalDiscountPercentage?: number;
  taxRatePercentage: number; // e.g., 18% VAT
  discountLevel1?: number;
  discountLevel2?: number;
  discountLevel3?: number;
  discountLevels?: number[]; // Up to 3 product-level discount levels ordered lowest to highest (e.g. [5, 10, 15])
  latestBatchCostPrice?: number | null;
  latestBatchSellingPrice?: number | null;
  latestBatchFloorPct?: number | null;
  hasBatchPricing?: boolean;
  batchNumber?: string | null;
}

export interface Product extends BaseEntity {
  sku: string;
  name: string;
  description: string;
  categoryId: string;
  categoryName: string;
  brandId?: string;
  brandName?: string;
  uomId: string;
  uomCode: string;
  barcode?: string;
  pricing: ProductPricing;
  minFloorPricePercentage?: number;
  discountLevel1?: number;
  discountLevel2?: number;
  discountLevel3?: number;
  discountLevels?: number[]; // Up to 3 product-level discount levels ordered lowest to highest (e.g. [5, 10, 15])
  warrantyPeriodMonths: number;
  status: ProductStatus;
  approvalStatus: ApprovalStatus;
  stockOnHand: number;
  damagedStock: number;
  lowStockAlertLevel?: number;
  requiresSerialNumber?: boolean;
}

export interface PriceChangeProposal extends BaseEntity {
  productId: string;
  productSku: string;
  productName: string;
  currentSellingPrice: number;
  proposedSellingPrice: number;
  proposedMinSellingPrice: number;
  reason: string;
  proposedById: string;
  proposedByName: string;
  approvalStatus: ApprovalStatus;
  directorApprovalRequired: boolean;
  reviewedById?: string;
  reviewedByName?: string;
  rejectionReason?: string;
}
