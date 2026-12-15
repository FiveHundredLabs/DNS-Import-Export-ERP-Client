import type { Quotation, QuotationItem, QuotationStatus, QuotationSummary } from '../../types/quotation';

export interface ApiQuotationItem {
  id: string;
  productId: string;
  stockBatchId?: string | null;
  batchNumberSnapshot?: string | null;
  skuSnapshot: string;
  productNameSnapshot: string;
  uomSnapshot: string;
  unitPriceSnapshot: string | number;
  quantity: number;
  discountPercentage: string | number;
  discountAmount: string | number;
  taxPercentage: string | number;
  taxAmount: string | number;
  lineTotal: string | number;
  requiresApproval?: boolean;
  approvalReason?: string | null;
  discountApprovalStatus?: 'NOT_REQUIRED' | 'PENDING_APPROVAL' | 'APPROVED' | 'REJECTED';
  discountAllowedPercentage?: string | number | null;
  discountApprovedById?: string | null;
  discountApprovedByName?: string | null;
  discountApprovedAt?: string | null;
  discountApprovalNote?: string | null;
}

export interface ApiQuotation {
  id: string;
  quotationNumber: string;
  customerId: string;
  areaId?: string | null;
  salesRepId: string;
  createdById?: string | null;
  createdByRole?: string | null;
  customerCodeSnapshot: string;
  customerNameSnapshot: string;
  customerPhoneSnapshot?: string | null;
  customerAddressSnapshot?: string | null;
  customerLoyaltySnapshot?: string | null;
  salesRepNameSnapshot: string;
  items?: ApiQuotationItem[];
  subtotal: string | number;
  discountAmount: string | number;
  taxAmount: string | number;
  totalAmount: string | number;
  taxEnabled?: boolean;
  taxRatePercentage?: string | number;
  status: QuotationStatus;
  approvalStage?: string | null;
  targetApproverRole?: string | null;
  validUntil: string;
  creditDays?: number | null;
  notes?: string | null;
  termsAndConditions?: string | null;
  requiresApproval: boolean;
  approvalReason?: string | null;
  approvedById?: string | null;
  approvedByName?: string | null;
  approvedAt?: string | null;
  rejectedById?: string | null;
  rejectedByName?: string | null;
  rejectedAt?: string | null;
  rejectionReason?: string | null;
  convertedToOrderId?: string | null;
  convertedOrderNumber?: string | null;
  convertedAt?: string | null;
  version?: number;
  createdAt: string;
  updatedAt: string;
  _count?: { items: number };
}

export interface ApiQuotationDocumentData {
  company: {
    name: string;
    address: string;
    phone: string;
    email: string;
    logoUrl: string;
  };
  quotation: ApiQuotation;
}

export interface QuotationListParams {
  page?: number;
  pageSize?: number;
  status?: QuotationStatus;
  approvalStage?: string;
  requiresApproval?: boolean;
  targetApproverRole?: string;
  customerId?: string;
  salesRepId?: string;
  areaId?: string;
  search?: string;
  sortBy?: 'createdAt' | 'validUntil' | 'totalAmount' | 'quotationNumber';
  sortOrder?: 'asc' | 'desc';
  sortByDate?: 'asc' | 'desc';
}

export interface CreateQuotationPayload {
  customerId: string;
  items: Array<{
    productId: string;
    stockBatchId: string;
    quantity: number;
    requestedDiscountPercentage?: number;
  }>;
  validUntil?: string;
  validDays?: number;
  creditDays?: number;
  taxEnabled?: boolean;
  taxRatePercentage?: number;
  notes?: string;
  termsAndConditions?: string;
  saveAsDraft?: boolean;
}

export interface UpdateQuotationPayload {
  items?: Array<{
    productId: string;
    stockBatchId: string;
    quantity: number;
    requestedDiscountPercentage?: number;
  }>;
  validUntil?: string;
  validDays?: number;
  creditDays?: number;
  taxEnabled?: boolean;
  taxRatePercentage?: number;
  notes?: string;
  termsAndConditions?: string;
  saveAsDraft?: boolean;
  version?: number;
}

export interface ConvertQuotationPayload {
  expectedVersion?: number;
  batchSelections?: Array<{ quotationItemId: string; stockBatchId: string }>;
  creditDays?: number;
  deliveryDate?: string;
  poId?: string;
  paymentTerms?: string;
  remark?: string;
}

export interface ApiQuotationSummary extends QuotationSummary {}

export interface QuotationDocumentData {
  company: ApiQuotationDocumentData['company'];
  quotation: Quotation;
}

export function mapApiQuotationItemToQuotationItem(item: ApiQuotationItem): QuotationItem {
  return {
    id: item.id,
    productId: item.productId,
    stockBatchId: item.stockBatchId,
    batchNumberSnapshot: item.batchNumberSnapshot,
    skuSnapshot: item.skuSnapshot,
    productNameSnapshot: item.productNameSnapshot,
    uomSnapshot: item.uomSnapshot,
    unitPriceSnapshot: Number(item.unitPriceSnapshot ?? 0),
    quantity: Number(item.quantity ?? 0),
    discountPercentage: Number(item.discountPercentage ?? 0),
    discountAmount: Number(item.discountAmount ?? 0),
    taxPercentage: Number(item.taxPercentage ?? 0),
    taxAmount: Number(item.taxAmount ?? 0),
    lineTotal: Number(item.lineTotal ?? 0),
    requiresApproval: item.requiresApproval,
    approvalReason: item.approvalReason ?? undefined,
    discountApprovalStatus: item.discountApprovalStatus,
    discountAllowedPercentage:
      item.discountAllowedPercentage != null ? Number(item.discountAllowedPercentage) : undefined,
    discountApprovedById: item.discountApprovedById ?? undefined,
    discountApprovedByName: item.discountApprovedByName ?? undefined,
    discountApprovedAt: item.discountApprovedAt ?? undefined,
    discountApprovalNote: item.discountApprovalNote ?? undefined,
  };
}

export function mapApiQuotationToQuotation(q: ApiQuotation): Quotation {
  return {
    id: q.id,
    version: q.version,
    quotationNumber: q.quotationNumber,
    customerId: q.customerId,
    areaId: q.areaId ?? undefined,
    customerCodeSnapshot: q.customerCodeSnapshot,
    customerNameSnapshot: q.customerNameSnapshot,
    customerPhoneSnapshot: q.customerPhoneSnapshot ?? '',
    customerAddressSnapshot: q.customerAddressSnapshot ?? undefined,
    salesRepId: q.salesRepId,
    salesRepNameSnapshot: q.salesRepNameSnapshot,
    createdByRole: q.createdByRole ?? undefined,
    items: (q.items ?? []).map(mapApiQuotationItemToQuotationItem),
    subtotal: Number(q.subtotal ?? 0),
    discountAmount: Number(q.discountAmount ?? 0),
    taxAmount: Number(q.taxAmount ?? 0),
    totalAmount: Number(q.totalAmount ?? 0),
    taxEnabled: q.taxEnabled,
    taxRatePercentage: q.taxRatePercentage != null ? Number(q.taxRatePercentage) : undefined,
    status: q.status,
    validUntil: q.validUntil,
    creditDays: q.creditDays ?? undefined,
    notes: q.notes ?? undefined,
    termsAndConditions: q.termsAndConditions ?? undefined,
    requiresApproval: Boolean(q.requiresApproval),
    approvalReason: q.approvalReason ?? undefined,
    approvedById: q.approvedById ?? undefined,
    approvedByName: q.approvedByName ?? undefined,
    approvedAt: q.approvedAt ?? undefined,
    rejectedById: q.rejectedById ?? undefined,
    rejectedByName: q.rejectedByName ?? undefined,
    rejectedAt: q.rejectedAt ?? undefined,
    rejectionReason: q.rejectionReason ?? undefined,
    convertedToOrderId: q.convertedToOrderId ?? undefined,
    convertedOrderNumber: q.convertedOrderNumber ?? undefined,
    convertedAt: q.convertedAt ?? undefined,
    createdAt: q.createdAt,
    updatedAt: q.updatedAt,
  };
}
