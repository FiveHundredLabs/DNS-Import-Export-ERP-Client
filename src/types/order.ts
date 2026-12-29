import { BaseEntity } from './common';
import { UserRole } from './auth';

export type OrderApproverRole = 'AREA_MANAGER' | 'SALES_MANAGER' | 'MANAGER' | 'DIRECTOR';

export type OrderStatus =
  | 'DRAFT'
  | 'PREPARED'
  | 'SUBMITTED'
  | 'PENDING_APPROVAL'
  | 'SPECIAL_APPROVAL'
  | 'APPROVED'
  | 'REJECTED'
  | 'PICKING'
  | 'PARTIALLY_ISSUED'
  | 'ISSUED'
  | 'PARTIALLY_INVOICED'
  | 'INVOICED'
  | 'DISPATCHED'
  | 'PARTIALLY_DELIVERED'
  | 'DELIVERED'
  | 'CLOSED'
  | 'CANCELLED';

/**
 * Historical snapshot of product metadata, pricing, and quantities at order creation time.
 * Price changes in Product Master must never retroactively mutate past orders.
 */
export interface SalesOrderItem {
  id: string;
  productId: string;
  stockBatchId?: string;
  batchNumberSnapshot?: string;
  skuSnapshot: string;
  productNameSnapshot: string;
  uomSnapshot?: string;
  unitPriceSnapshot: number;
  discountPercentage: number;
  discountAmount: number;
  taxPercentage: number;
  taxAmount: number;
  lineTotal: number;
  orderedQuantity: number;
  approvedQuantity: number;
  issuedQuantity: number;
  invoicedQuantity?: number;
  remainingQuantity?: number;
  batchId?: string;
  batchNumber?: string;
  requiresSpecialApproval?: boolean;
  specialApprovalReason?: string;
  discountApprovalStatus?: 'NOT_REQUIRED' | 'PENDING_APPROVAL' | 'APPROVED' | 'REJECTED';
  discountAllowedPercentage?: number;
  discountApprovedById?: string;
  discountApprovedByName?: string;
  discountApprovedAt?: string;
  discountApprovalNote?: string;
}

export type OrderActionType =
  | 'CREATE'
  | 'SUBMIT'
  | 'APPROVE'
  | 'REJECT'
  | 'ESCALATE'
  | 'CANCEL'
  | 'PICK'
  | 'ISSUE'
  | 'INVOICE'
  | 'DISPATCH'
  | 'DELIVER'
  | 'CLOSE';

export interface OrderApprovalAction {
  id: string;
  stepNumber: number;
  actorId: string;
  actorName: string;
  actorRole: UserRole;
  action: OrderActionType;
  fromStatus: OrderStatus;
  toStatus: OrderStatus;
  comment?: string;
  timestamp: string;
  targetRole?: UserRole;
}

export type OrderActivityType =
  | 'ORDER_CREATED'
  | 'SUBMITTED_FOR_APPROVAL'
  | 'APPROVAL_ASSIGNED'
  | 'APPROVAL_ESCALATED'
  | 'PRODUCT_MODIFIED'
  | 'ORDER_APPROVED'
  | 'ORDER_REJECTED'
  | 'STOCK_RESERVED'
  | 'DELIVERY_NOTE_CREATED'
  | 'DISPATCH_INITIATED'
  | 'DISPATCH_UPDATED'
  | 'PRODUCT_RETURNED'
  | 'REPLACEMENT_DISPATCHED'
  | 'DELIVERED'
  | 'INVOICE_ISSUED'
  | 'ORDER_CANCELLED'
  | 'ORDER_CLOSED';

export interface OrderProductModificationDetail {
  added?: Array<{
    productId: string;
    productName: string;
    sku: string;
    quantity: number;
    unitPrice: number;
    lineTotal: number;
  }>;
  modified?: Array<{
    productId: string;
    productName: string;
    sku: string;
    previousQuantity: number;
    newQuantity: number;
    unitPrice: number;
    delta: number;
  }>;
  removed?: Array<{
    productId: string;
    productName: string;
    sku: string;
    previousQuantity: number;
    unitPrice: number;
  }>;
  reason?: string;
}

export interface StockReservationDetail {
  productId: string;
  productName: string;
  sku: string;
  reservedQuantity: number;
  warehouseName?: string;
  reservedAt?: string;
}

export interface DeliveryNoteDetail {
  deliveryNoteNumber: string;
  items: Array<{
    productId: string;
    productName: string;
    sku: string;
    quantity: number;
  }>;
  stockKeeperId: string;
  stockKeeperName: string;
  createdAt: string;
}

export interface DispatchDetail {
  dispatchNumber: string;
  deliveryNoteNumber: string;
  vehicleNumber?: string;
  driverName?: string;
  driverPhone?: string;
  dispatchedAt: string;
  stockKeeperId: string;
  stockKeeperName: string;
  status: 'PREPARED' | 'DISPATCHED' | 'IN_TRANSIT' | 'PARTIALLY_DELIVERED' | 'DELIVERED';
  notes?: string;
}

export interface ProductReturnDetail {
  productId: string;
  productName: string;
  sku: string;
  returnedQuantity: number;
  reason: string;
  recordedById: string;
  recordedByName: string;
  recordedByRole: string;
  recordedAt: string;
}

export interface ReplacementDispatchDetail {
  replacementDeliveryNoteNumber: string;
  productId: string;
  productName: string;
  sku: string;
  quantity: number;
  stockKeeperId: string;
  stockKeeperName: string;
  dispatchedAt: string;
  originalReturnReason?: string;
  notes?: string;
}

export interface InvoiceIssuanceDetail {
  invoiceId?: string;
  invoiceNumber: string;
  totalAmount: number;
  issuedAt: string;
  issuedByName: string;
  unitCount: number;
  items?: Array<{
    productId: string;
    productName: string;
    sku: string;
    quantity: number;
  }>;
}

export interface OrderActivityEvent {
  id: string;
  orderId?: string;
  orderNumber?: string;
  type: OrderActivityType;
  title: string;
  description?: string;
  actorId: string;
  actorName: string;
  actorRole: UserRole | string;
  timestamp: string;
  statusBadge?: {
    label: string;
    variant: 'default' | 'success' | 'warning' | 'danger' | 'info' | 'purple' | 'amber';
  };
  currentApproverRole?: UserRole | string;
  currentApproverName?: string;
  targetApproverRole?: UserRole | string;
  targetApproverName?: string;
  productChanges?: OrderProductModificationDetail;
  stockReservations?: StockReservationDetail[];
  deliveryNote?: DeliveryNoteDetail;
  dispatchDetails?: DispatchDetail;
  returnDetails?: ProductReturnDetail;
  replacementDetails?: ReplacementDispatchDetail;
  invoiceDetails?: InvoiceIssuanceDetail;
  comment?: string;
  documentReference?: string;
  notes?: string;
}

export interface SalesOrder extends BaseEntity {
  orderNumber: string;
  approvalStage?: string | null;
  loyaltyDiscountLimitSnapshot?: number;

  // Quotation linkage (if converted from quotation)
  quotationId?: string;
  quotationNumber?: string;
  version?: number;
  commercialRevision?: number;
  requiresPriceConfirmation?: boolean;
  confirmedCommercialRevision?: number;

  // Customer snapshot
  customerId: string;
  customerCodeSnapshot: string;
  customerNameSnapshot: string;
  customerPhoneSnapshot: string;
  customerAddressSnapshot?: string;

  // Credit details at time of order
  customerCreditLimitSnapshot: number;
  customerOutstandingSnapshot: number;
  customerCreditDaysSnapshot: number;
  requestedCreditDays: number;
  creditDaysRequested?: number;
  paymentTerms?: string;

  // Sales rep snapshot
  salesRepId: string;
  salesRepNameSnapshot: string;

  // Delivery & shipping details
  deliveryAddress: string;
  requestedDeliveryDate?: string;
  customerPoNumber?: string;
  notes?: string;

  // Items
  items: SalesOrderItem[];

  // Totals
  subtotal: number;
  discountAmount: number;
  taxAmount: number;
  totalAmount: number;
  taxEnabled?: boolean;
  taxRatePercentage?: number;

  // Status & Special Approval indicators
  status: OrderStatus;
  isSpecialApproval: boolean;
  specialApprovalReasons: string[];
  targetApproverRole: OrderApproverRole;
  currentApproverRole?: OrderApproverRole;
  currentApprovalOwnerRole?: UserRole | string;
  currentApprovalOwnerName?: string;
  approvalRequestId?: string;
  approvalHistory: OrderApprovalAction[];
  activityLog?: OrderActivityEvent[];

  deliveryNoteNumber?: string;
  replacementPendingCount?: number;
  replacementSummary?: {
    required: number;
    reserved: number;
    dispatched: number;
    awaitingReservation: number;
    closedUnfulfilled: number;
  };
  pendingReplacementUnits?: Array<{
    deliveryNoteId: string;
    deliveryNoteNumber: string;
    unitId: string;
    barcode: string;
    productId: string;
    productName: string;
    sku: string;
    orderProductId: string | null;
    originalBatchId: string | null;
    originalBatchNumber: string | null;
    returnCondition?: 'REUSABLE' | 'DAMAGED' | null;
    rejectionReason: string | null;
  }>;
  reservedReplacementBatches?: Array<{
    deliveryNoteId: string;
    deliveryNoteNumber: string;
    productId: string;
    productName: string;
    sku: string;
    batchId: string;
    batchNumber: string;
    quantity: number;
    status: string;
  }>;
  replacementStockIssues?: Array<{
    productId: string;
    productName: string;
    sku: string;
    awaitingQuantity: number;
    availableReplacementQuantity: number;
    eligibleBatchCount: number;
  }>;
  invoiceNumber?: string;
  invoiceId?: string;

  approvedById?: string;
  approvedByName?: string;
  approvedAt?: string;

  rejectedById?: string;
  rejectedByName?: string;
  rejectedAt?: string;
  rejectionReason?: string;

  cancelledById?: string;
  cancelledByName?: string;
  cancelledAt?: string;
  cancellationReason?: string;

  // Closure attributes (BR-05)
  closureType?: 'FULL' | 'PARTIAL';
  closureReason?: string;
  closureReasonCode?:
    | 'CUSTOMER_CANCELLED'
    | 'OUT_OF_STOCK'
    | 'DISCONTINUED'
    | 'CREDIT_LIMIT_REDUCTION'
    | 'FORCE_MAJEURE'
    | 'FULFILLED_EARLY'
    | 'REMAINING_ITEMS_RETURNED'
    | 'OTHER';
  closedById?: string;
  closedByName?: string;
  closedAt?: string;
}

export interface CreateOrderItemInput {
  id?: string;
  productId: string;
  orderedQuantity: number;
  requestedDiscountPercentage?: number;
  batchId?: string;
  batchNumber?: string;
  unitPrice?: number;
  sourceQuotationItemId?: string;
}

export interface CreateOrderInput {
  customerId: string;
  salesRepId?: string;
  items: CreateOrderItemInput[];
  requestedCreditDays?: number;
  creditDaysRequested?: number;
  deliveryAddress: string;
  requestedDeliveryDate?: string;
  customerPoNumber?: string;
  paymentTerms?: string;
  notes?: string;
  saveAsDraft?: boolean;
  quotationId?: string;
  quotationNumber?: string;
}

export interface UpdateOrderInput {
  expectedVersion?: number;
  customerId?: string;
  items?: CreateOrderItemInput[];
  requestedCreditDays?: number;
  creditDaysRequested?: number;
  deliveryAddress?: string;
  requestedDeliveryDate?: string;
  customerPoNumber?: string;
  paymentTerms?: string;
  notes?: string;
  changeRemarks?: string;
  saveAsDraft?: boolean;
}

export interface OrderFilters {
  status?: OrderStatus | 'ALL';
  customerId?: string;
  salesRepId?: string;
  search?: string;
  startDate?: string;
  endDate?: string;
  isSpecialApproval?: boolean;
  sortByDate?: 'asc' | 'desc';
  page?: number;
  pageSize?: number;
}

export interface OrderUserContext {
  userId: string;
  role: UserRole;
  areaId?: string;
}
