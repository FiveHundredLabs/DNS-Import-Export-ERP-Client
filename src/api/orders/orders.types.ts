import type {
  OrderActivityEvent,
  OrderApprovalAction,
  OrderStatus,
  SalesOrder,
  SalesOrderItem,
} from '../../types/order';
import type { UserRole } from '../../types/auth';

export type ApiOrderStatus =
  | 'DRAFT'
  | 'PREPARED'
  | 'PENDING_APPROVAL'
  | 'APPROVED'
  | 'DISPATCHED'
  | 'PARTIALLY_DELIVERED'
  | 'DELIVERED'
  | 'COMPLETED'
  | 'REJECTED'
  | 'CANCELLED'
  | 'CLOSED';

export type ApiOrderApprovalType = 'NORMAL' | 'SPECIAL';

export type ApiOrderApprovalStage =
  | 'AREA_MANAGER_REVIEW'
  | 'SALES_MANAGER_APPROVAL'
  | 'MANAGER_APPROVAL'
  | 'DIRECTOR_APPROVAL'
  | 'APPROVED'
  | 'REJECTED';

export interface OrderCustomerApi {
  id: string;
  customerCode?: string | null;
  companyName: string;
  displayName?: string | null;
  primaryContactNumber?: string | null;
  address?: string | null;
  areaId?: string | null;
  loyaltyLevel?: string | null;
  creditPeriod?: number | null;
  creditLimit?: string | number | null;
}

export interface OrderProductApi {
  id: string;
  name: string;
  sku: string;
  unitOfMeasure?: string | null;
}

export interface OrderItemApiRecord {
  id: string;
  orderId: string;
  productId: string;
  qty: number;
  issuedQuantity?: number;
  invoicedQuantity?: number;
  remainingQuantity?: number;
  unitPrice: string | number;
  discount: string | number;
  totalPrice: string | number;
  stockBatchId?: string | null;
  batchNumberSnapshot?: string | null;
  product?: OrderProductApi;
}

export interface OrderApprovalStepApiRecord {
  id: string;
  stepNumber?: number;
  approvalType: ApiOrderApprovalType;
  action: 'SUBMITTED' | 'VERIFIED' | 'APPROVED' | 'REJECTED' | 'ESCALATED';
  fromStage?: ApiOrderApprovalStage | null;
  toStage?: ApiOrderApprovalStage | null;
  actorId: string;
  actorRole: string;
  remark?: string | null;
  createdAt: string;
  actor?: { id: string; fullName?: string | null; email?: string | null } | null;
}

export interface OrderRecordApi {
  id: string;
  orderId: string;
  actionType: string;
  actorId?: string | null;
  actorName?: string | null;
  actorRole?: string | null;
  entityType?: string | null;
  entityId?: string | null;
  oldValue?: Record<string, unknown> | null;
  newValue?: Record<string, unknown> | null;
  remark?: string | null;
  createdAt: string;
}

export interface OrderApiRecord {
  id: string;
  orderNumber: string;
  customerId: string;
  quotationId?: string | null;
  status: ApiOrderStatus;
  approvalType: ApiOrderApprovalType;
  approvalStage?: ApiOrderApprovalStage | null;
  specialApprovalReason?: string | null;
  currentApproverId?: string | null;
  currentApproverRoleId?: string | null;
  creditDays: number;
  customerCreditDaysSnapshot?: number | null;
  customerCreditLimitSnapshot?: string | number | null;
  customerOutstandingSnapshot?: string | number | null;
  customerLoyaltyLevelSnapshot?: string | null;
  loyaltyDiscountLimitSnapshot?: string | number | null;
  deliveryDate?: string | null;
  poId?: string | null;
  paymentTerms?: string | null;
  totalAmount: string | number;
  createdBy: string;
  version: number;
  commercialRevision?: number;
  requiresPriceConfirmation?: boolean;
  confirmedCommercialRevision?: number | null;
  submittedAt?: string | null;
  areaReviewedAt?: string | null;
  areaReviewedById?: string | null;
  approvedAt?: string | null;
  approvedBy?: string | null;
  rejectedAt?: string | null;
  rejectedById?: string | null;
  createdAt: string;
  updatedAt: string;
  customer?: OrderCustomerApi;
  creator?: { id: string; fullName?: string | null; email?: string | null } | null;
  approver?: { id: string; fullName?: string | null; email?: string | null } | null;
  rejector?: { id: string; fullName?: string | null; email?: string | null } | null;
  areaReviewer?: { id: string; fullName?: string | null; email?: string | null } | null;
  currentApprover?: { id: string; fullName?: string | null; email?: string | null } | null;
  currentApproverRole?: { id: string; code: string; name: string } | null;
  items?: OrderItemApiRecord[];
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
  approvalSteps?: OrderApprovalStepApiRecord[];
  records?: OrderRecordApi[];
}

export interface OrderListParams {
  page?: number;
  limit?: number;
  status?: ApiOrderStatus;
  approvalStage?: ApiOrderApprovalStage;
  approvalType?: ApiOrderApprovalType;
  customerId?: string;
  search?: string;
  startDate?: string;
  endDate?: string;
}

export interface OrderPage {
  data: SalesOrder[];
  meta: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}

export interface CreateOrderItemPayload {
  productId: string;
  qty: number;
  discount?: number;
  batchId: string;
  sourceQuotationItemId?: string;
}

export interface CreateOrderPayload {
  customerId: string;
  quotationId?: string;
  creditDays?: number;
  deliveryDate?: string;
  poId?: string;
  paymentTerms?: string;
  additionalDiscountPercentage?: number;
  items: CreateOrderItemPayload[];
}

export interface UpdateOrderPayload {
  expectedVersion?: number;
  creditDays?: number;
  deliveryDate?: string;
  poId?: string;
  paymentTerms?: string;
}

export interface UpdateOrderItemPayload {
  qty?: number;
  discount?: number;
}

export interface OrderSubmitPayload {
  remark?: string;
}

export interface OrderActionPayload {
  remark?: string;
}

export interface OrderRejectionPayload {
  remark: string;
}

export interface OrderEscalationPayload {
  remark: string;
}

function mapStageToTargetRole(
  stage?: ApiOrderApprovalStage | null,
): 'SALES_MANAGER' | 'MANAGER' | 'DIRECTOR' {
  if (stage === 'DIRECTOR_APPROVAL') return 'DIRECTOR';
  if (stage === 'MANAGER_APPROVAL') return 'MANAGER';
  return 'SALES_MANAGER';
}

function mapStageToOwnerRole(
  stage?: ApiOrderApprovalStage | null,
  roleCode?: string | null,
): string | undefined {
  if (roleCode) return roleCode;
  switch (stage) {
    case 'AREA_MANAGER_REVIEW':
      return 'AREA_MANAGER';
    case 'SALES_MANAGER_APPROVAL':
      return 'SALES_MANAGER';
    case 'MANAGER_APPROVAL':
      return 'MANAGER';
    case 'DIRECTOR_APPROVAL':
      return 'DIRECTOR';
    default:
      return undefined;
  }
}

export function mapOrderRecordToActivityEvent(rec: OrderRecordApi): OrderActivityEvent {
  const invoiceValue = rec.actionType === 'INVOICE_ISSUED' ? rec.newValue : undefined;
  const invoiceNumber = typeof invoiceValue?.invoiceNumber === 'string'
    ? invoiceValue.invoiceNumber
    : undefined;
  const invoiceItems = Array.isArray(invoiceValue?.items)
    ? invoiceValue.items.flatMap((rawItem) => {
        if (!rawItem || typeof rawItem !== 'object') return [];
        const item = rawItem as Record<string, unknown>;
        if (typeof item.productId !== 'string' || typeof item.quantity !== 'number') return [];
        return [{
          productId: item.productId,
          productName: typeof item.productName === 'string' ? item.productName : item.productId,
          sku: typeof item.sku === 'string' ? item.sku : '',
          quantity: item.quantity,
        }];
      })
    : undefined;
  const invoiceDetails = invoiceNumber
    ? {
        invoiceId: typeof invoiceValue?.invoiceId === 'string'
          ? invoiceValue.invoiceId
          : rec.entityId || undefined,
        invoiceNumber,
        totalAmount: Number(invoiceValue?.totalAmount ?? 0),
        issuedAt: typeof invoiceValue?.issuedAt === 'string' ? invoiceValue.issuedAt : rec.createdAt,
        issuedByName: rec.actorName || 'System',
        unitCount: typeof invoiceValue?.unitCount === 'number'
          ? invoiceValue.unitCount
          : invoiceItems?.reduce((total, item) => total + item.quantity, 0) ?? 0,
        items: invoiceItems,
      }
    : undefined;

  return {
    id: rec.id,
    orderId: rec.orderId,
    type: (rec.actionType as OrderActivityEvent['type']) || 'ORDER_CREATED',
    title: rec.actionType.replace(/_/g, ' '),
    description: rec.remark || undefined,
    actorId: rec.actorId || 'system',
    actorName: rec.actorName || 'System',
    actorRole: (rec.actorRole as UserRole) || 'SYSTEM',
    timestamp: rec.createdAt,
    comment: rec.remark || undefined,
    documentReference: invoiceNumber,
    invoiceDetails,
  };
}

export function mapOrder(record: OrderApiRecord): SalesOrder & {
  approvalStage?: ApiOrderApprovalStage | null;
  approvalType?: ApiOrderApprovalType;
  version?: number;
  customerLoyaltyLevelSnapshot?: string | null;
  loyaltyDiscountLimitSnapshot?: number;
} {
  const items: SalesOrderItem[] = (record.items ?? []).map((item) => {
    const unitPrice = Number(item.unitPrice ?? 0);
    const discountPct = Number(item.discount ?? 0);
    const totalPrice = Number(item.totalPrice ?? 0);
    const gross = unitPrice * item.qty;
    const discountAmount = Math.max(0, gross - totalPrice);
    const invoicedQuantity = Number(item.invoicedQuantity ?? item.issuedQuantity ?? 0);
    const remainingQuantity = Number(
      item.remainingQuantity ?? Math.max(0, item.qty - invoicedQuantity),
    );
    return {
      id: item.id,
      productId: item.productId,
      skuSnapshot: item.product?.sku || '',
      productNameSnapshot: item.product?.name || item.productId,
      uomSnapshot: item.product?.unitOfMeasure || 'PCS',
      unitPriceSnapshot: unitPrice,
      discountPercentage: discountPct,
      discountAmount,
      taxPercentage: 0,
      taxAmount: 0,
      lineTotal: totalPrice,
      stockBatchId: item.stockBatchId ?? undefined,
      batchNumberSnapshot: item.batchNumberSnapshot ?? undefined,
      orderedQuantity: item.qty,
      approvedQuantity: record.status === 'APPROVED' ? item.qty : 0,
      issuedQuantity: invoicedQuantity,
      invoicedQuantity,
      remainingQuantity,
    };
  });

  const subtotal = items.reduce((s, i) => s + i.unitPriceSnapshot * i.orderedQuantity, 0);
  const discountAmount = items.reduce((s, i) => s + i.discountAmount, 0);
  const totalAmount = Number(record.totalAmount ?? subtotal - discountAmount);

  const approvalHistory: OrderApprovalAction[] = (record.approvalSteps ?? []).map((step, idx) => ({
    id: step.id,
    stepNumber: step.stepNumber ?? idx + 1,
    actorId: step.actorId,
    actorName: step.actor?.fullName || step.actor?.email || step.actorRole,
    actorRole: step.actorRole as UserRole,
    action: (step.action === 'VERIFIED' ? 'APPROVE' : step.action === 'SUBMITTED' ? 'SUBMIT' : step.action) as OrderApprovalAction['action'],
    fromStatus: 'PENDING_APPROVAL',
    toStatus: record.status as OrderStatus,
    comment: step.remark || undefined,
    timestamp: step.createdAt,
  }));

  const targetRole = mapStageToTargetRole(record.approvalStage);
  const ownerRole = mapStageToOwnerRole(
    record.approvalStage,
    record.currentApproverRole?.code,
  );

  return {
    id: record.id,
    createdAt: record.createdAt,
    updatedAt: record.updatedAt,
    orderNumber: record.orderNumber,
    quotationId: record.quotationId ?? undefined,
    commercialRevision: record.commercialRevision ?? 1,
    requiresPriceConfirmation: record.requiresPriceConfirmation ?? false,
    confirmedCommercialRevision: record.confirmedCommercialRevision ?? undefined,
    customerId: record.customerId,
    customerCodeSnapshot: record.customer?.customerCode || '',
    customerNameSnapshot:
      record.customer?.displayName || record.customer?.companyName || record.customerId,
    customerPhoneSnapshot: record.customer?.primaryContactNumber || '',
    customerAddressSnapshot: record.customer?.address || undefined,
    customerCreditLimitSnapshot: Number(record.customerCreditLimitSnapshot ?? 0),
    customerOutstandingSnapshot: Number(record.customerOutstandingSnapshot ?? 0),
    customerCreditDaysSnapshot: record.customerCreditDaysSnapshot ?? record.creditDays,
    requestedCreditDays: record.creditDays,
    creditDaysRequested: record.creditDays,
    paymentTerms: record.paymentTerms ?? undefined,
    salesRepId: record.createdBy,
    salesRepNameSnapshot: record.creator?.fullName || record.creator?.email || 'Sales User',
    deliveryAddress: record.customer?.address || 'Default Customer Address',
    requestedDeliveryDate: record.deliveryDate ?? undefined,
    customerPoNumber: record.poId ?? undefined,
    items,
    subtotal,
    discountAmount,
    taxAmount: 0,
    totalAmount,
    status: record.status as OrderStatus,
    isSpecialApproval: record.approvalType === 'SPECIAL',
    specialApprovalReasons: record.specialApprovalReason
      ? record.specialApprovalReason
          .split(/\s*\|\s*/)
          .map((r) => r.trim())
          .filter(Boolean)
      : [],
    targetApproverRole: targetRole,
    currentApproverRole: targetRole,
    currentApprovalOwnerRole: ownerRole,
    currentApprovalOwnerName: record.currentApprover?.fullName || undefined,
    approvalHistory,
    activityLog: (record.records ?? []).map(mapOrderRecordToActivityEvent),
    replacementPendingCount: record.replacementPendingCount ?? 0,
    replacementSummary: record.replacementSummary,
    pendingReplacementUnits: record.pendingReplacementUnits ?? [],
    reservedReplacementBatches: record.reservedReplacementBatches ?? [],
    replacementStockIssues: record.replacementStockIssues ?? [],
    approvedById: record.approvedBy ?? undefined,
    approvedByName: record.approver?.fullName || record.approver?.email || undefined,
    approvedAt: record.approvedAt ?? undefined,
    rejectedById: record.rejectedById ?? undefined,
    rejectedByName: record.rejector?.fullName || record.rejector?.email || undefined,
    rejectedAt: record.rejectedAt ?? undefined,
    approvalStage: record.approvalStage,
    approvalType: record.approvalType,
    version: record.version,
    customerLoyaltyLevelSnapshot: record.customerLoyaltyLevelSnapshot,
    loyaltyDiscountLimitSnapshot:
      record.loyaltyDiscountLimitSnapshot !== null &&
      record.loyaltyDiscountLimitSnapshot !== undefined
        ? Number(record.loyaltyDiscountLimitSnapshot)
        : undefined,
  };
}
