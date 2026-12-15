import { BaseEntity } from './common';

export type QuotationStatus =
  | 'DRAFT'
  | 'PENDING_APPROVAL'
  | 'APPROVED'
  | 'REJECTED'
  | 'CONVERTED'
  | 'EXPIRED';

/**
 * Historical snapshot of product pricing and metadata at quotation time.
 * Section 3 & Domain Model: Price changes to Product Master must never
 * retroactively mutate past quotations or converted orders.
 */
export interface QuotationItem {
  id: string;
  productId: string;
  stockBatchId?: string | null;
  batchNumberSnapshot?: string | null;
  skuSnapshot: string;
  productNameSnapshot: string;
  uomSnapshot: string;
  unitPriceSnapshot: number;
  quantity: number;
  discountPercentage: number;
  discountAmount: number;
  taxPercentage: number;
  taxAmount: number;
  lineTotal: number;
  requiresApproval?: boolean;
  approvalReason?: string;
  discountApprovalStatus?: 'NOT_REQUIRED' | 'PENDING_APPROVAL' | 'APPROVED' | 'REJECTED';
  discountAllowedPercentage?: number;
  discountApprovedById?: string;
  discountApprovedByName?: string;
  discountApprovedAt?: string;
  discountApprovalNote?: string;
}

export interface Quotation extends BaseEntity {
  version?: number;
  quotationNumber: string;
  customerId: string;
  areaId?: string;
  customerCodeSnapshot: string;
  customerNameSnapshot: string;
  customerPhoneSnapshot: string;
  customerAddressSnapshot?: string;
  salesRepId: string;
  salesRepNameSnapshot: string;
  createdByRole?: string;
  items: QuotationItem[];
  subtotal: number;
  discountAmount: number;
  taxAmount: number;
  totalAmount: number;
  taxEnabled?: boolean;
  taxRatePercentage?: number;
  status: QuotationStatus;
  validUntil: string;
  creditDays?: number;
  notes?: string;
  termsAndConditions?: string;
  requiresApproval: boolean;
  approvalReason?: string;
  approvalRequestId?: string;
  approvedById?: string;
  approvedByName?: string;
  approvedAt?: string;
  rejectedById?: string;
  rejectedByName?: string;
  rejectedAt?: string;
  rejectionReason?: string;
  convertedToOrderId?: string;
  convertedOrderNumber?: string;
  convertedAt?: string;
}

export interface QuotationSummary {
  totalCount: number;
  draftCount: number;
  pendingApprovalCount: number;
  approvedCount: number;
  convertedCount: number;
  rejectedCount: number;
  expiredCount: number;
  totalPipelineValue: number;
}

export interface QuotationFilters {
  status?: QuotationStatus | 'ALL';
  customerId?: string;
  salesRepId?: string;
  areaId?: string;
  search?: string;
  sortByDate?: 'asc' | 'desc';
  page?: number;
  pageSize?: number;
}

export interface CreateQuotationItemInput {
  productId: string;
  stockBatchId: string;
  quantity: number;
  requestedDiscountPercentage?: number;
}

export interface CreateQuotationInput {
  customerId: string;
  salesRepId: string;
  items: CreateQuotationItemInput[];
  validDays?: number;
  validUntil?: string;
  creditDays?: number;
  notes?: string;
  termsAndConditions?: string;
  taxEnabled?: boolean;
  taxRatePercentage?: number;
  saveAsDraft?: boolean;
}

export interface UpdateQuotationInput {
  customerId?: string;
  items?: CreateQuotationItemInput[];
  validDays?: number;
  validUntil?: string;
  creditDays?: number;
  notes?: string;
  termsAndConditions?: string;
  taxEnabled?: boolean;
  taxRatePercentage?: number;
  saveAsDraft?: boolean;
}

export interface ConvertedOrderPayload {
  orderNumber: string;
  quotationId: string;
  quotationNumber: string;
  customerId: string;
  customerNameSnapshot: string;
  salesRepId: string;
  salesRepNameSnapshot: string;
  items: QuotationItem[];
  subtotal: number;
  discountAmount: number;
  taxAmount: number;
  totalAmount: number;
  commercialRevision?: number;
  requiresPriceConfirmation?: boolean;
  taxEnabled?: boolean;
  taxRatePercentage?: number;
  deliveryAddress?: string;
  deliveryDate?: string;
  customerPoNumber?: string;
  convertedAt: string;
}
