export type DeliveryNoteStatus =
  | 'DISPATCHED'
  | 'DELIVERED'
  | 'REJECTION_PENDING_APPROVAL'
  | 'REJECTION_APPROVED'
  | 'REJECTION_DECLINED'
  | 'PARTIALLY_REJECTED'
  | 'REJECTED'
  | 'CANCELLATION_PENDING'
  | 'CANCELLED';

export type DeliveryNoteUnitStatus = 'DISPATCHED' | 'DELIVERED' | 'REJECTED';
export type UnitReturnCondition = 'REUSABLE' | 'DAMAGED';
export type DeliveryReplacementStatus = 'AWAITING_RESERVATION' | 'RESERVED' | 'DISPATCHED' | 'CLOSED_UNFULFILLED';

export interface DeliveryNoteQuery {
  replacements?: 'pending';
  page?: number;
  limit?: number;
  orderId?: string;
  status?: DeliveryNoteStatus;
  statuses?: string;
  search?: string;
}

export interface DeliveryNoteUnitsQuery {
  page?: number;
  limit?: number;
  search?: string;
  status?: DeliveryNoteUnitStatus;
  productId?: string;
}

export interface DeliveryNoteUnitApi {
  id: string;
  unitId: string;
  status: DeliveryNoteUnitStatus;
  orderProductId?: string | null;
  replacementStatus?: DeliveryReplacementStatus | null;
  replacementBatchId?: string | null;
  replacementBatch?: { id: string; batchNumber: string } | null;
  replacesReturnUnitId?: string | null;
  returnCondition?: UnitReturnCondition | null;
  rejectionReason?: string | null;
  inspectionResult?: string | null;
  createdAt: string;
  unit: {
    id: string;
    barcode: string;
    serialNumber?: string | null;
    status: string;
    stockBatchId?: string | null;
    stockBatch?: { id: string; batchNumber: string } | null;
    product: { id: string; name: string; sku: string; unitOfMeasure?: string | null };
  };
}

export interface DeliveryNoteApi {
  pendingReplacementCount?: number;
  id: string;
  deliveryNoteNumber: string;
  orderId: string;
  status: DeliveryNoteStatus;
  deliveryPerson: string;
  deliveryPersonContact?: string | null;
  vehicleNumber?: string | null;
  dispatchNote?: string | null;
  deliveryAddress: string;
  createdBy: string;
  dispatchedAt?: string | null;
  deliveredAt?: string | null;
  createdAt: string;
  updatedAt: string;
  rejectionSubmittedBy?: string | null;
  rejectionSubmittedAt?: string | null;
  rejectionReviewedBy?: string | null;
  rejectionReviewedAt?: string | null;
  rejectionReviewRemarks?: string | null;
  cancellationRequestedAt?: string | null;
  cancellationRequestedBy?: string | null;
  cancellationReason?: string | null;
  cancellationApprovedAt?: string | null;
  cancellationApprovedBy?: string | null;
  cancellationRemarks?: string | null;
  order?: {
    id: string;
    orderNumber: string;
    status: string;
    deliveryDate?: string | null;
    customer?: {
      id: string;
      customerCode: string;
      companyName: string;
      primaryContactNumber?: string | null;
      registrationAddress?: string | null;
    };
    items?: Array<{
      id: string;
      productId: string;
      stockBatchId?: string | null;
      batchNumberSnapshot?: string | null;
      qty: number;
      unitPrice: string | number;
      discount: string | number;
      totalPrice: string | number;
      product: { id: string; name: string; sku: string; unitOfMeasure?: string | null };
    }>;
  };
  creator?: { id: string; fullName?: string | null; email?: string | null } | null;
  rejectionSubmitter?: { id: string; fullName?: string | null; email?: string | null } | null;
  rejectionReviewer?: { id: string; fullName?: string | null; email?: string | null } | null;
  deliveryNoteUnits?: DeliveryNoteUnitApi[];
  unitCounts?: {
    total: number;
    dispatched: number;
    delivered: number;
    rejected: number;
  };
  _count?: { deliveryNoteUnits: number };
}

export interface DeliveryNoteUnitsResult {
  data: DeliveryNoteUnitApi[];
  meta: { total: number; page: number; limit: number; totalPages: number };
  summary: Partial<Record<DeliveryNoteUnitStatus, number>>;
  unitSummary: Array<{ productId: string; orderProductId?: string | null; status: DeliveryNoteUnitStatus; quantity: number }>;
  replacementSummary?: Partial<Record<DeliveryReplacementStatus, number>>;
}

export interface EligibleDispatchOrder {
  order: {
    id: string;
    orderNumber: string;
    poId?: string | null;
    customerId: string;
    status: string;
    deliveryDate?: string | null;
    createdAt: string;
    customer: {
      id: string;
      customerCode: string;
      companyName: string;
      primaryContactNumber?: string | null;
      registrationAddress?: string | null;
    };
    items: Array<{
      id: string;
      productId: string;
      batchId?: string | null;
      batchNumber?: string | null;
      reservations?: Array<{ stockBatchId: string; quantity: number; stockBatch?: { batchNumber: string; status: string } }>;
      productName: string;
      productCode: string;
      uom?: string | null;
      orderedQuantity: number;
      unitPrice: string | number;
      dispatchedQuantity: number;
      remainingQuantity: number;
      awaitingReplacementQuantity?: number;
    }>;
  };
  remainingQuantities: Record<string, number>;
  totalRemainingQty: number;
  totalAwaitingReplacementQty?: number;
  hasPartiallyRejectedDeliveryNote?: boolean;
}

export interface CreateDeliveryNoteRequest {
  requestId?: string;
  assignments?: Array<{ unitId: string; orderProductId: string }>;
  orderId: string;
  deliveryPerson: string;
  deliveryPersonContact?: string;
  vehicleNumber?: string;
  dispatchNote?: string;
  deliveryAddress: string;
  unitIds: string[];
}

export interface SubmitDeliveryOutcomeRequest {
  outcomeGroups?: Array<{
    productId: string;
    orderProductId?: string | null;
    deliveredQuantity?: number;
    reusableQuantity?: number;
    damagedQuantity?: number;
  }>;
  deliveredUnitIds: string[];
  returnedUnits: Array<{
    unitId: string;
    condition: UnitReturnCondition;
    reason?: string;
    notes?: string;
  }>;
  remarks?: string;
}

export interface ReviewRejectionRequest {
  remarks: string;
}

export interface DeliveryReplacementDecisionRequest {
  returnUnitIds?: string[];
  productId?: string;
  originalBatchId?: string;
  returnCondition?: UnitReturnCondition;
  quantity?: number;
  remarks?: string;
}

export interface ReserveDeliveryReplacementRequest extends DeliveryReplacementDecisionRequest {
  batchId: string;
}

export interface DeliveryReplacementDecisionResponse {
  deliveryNoteId: string;
  orderId: string;
  batchId?: string;
  batchNumber?: string;
  quantity?: number;
  remainingPending: number;
}

export interface PaginatedApiResult<T> {
  data: T[];
  meta: { total: number; page: number; limit: number; totalPages: number };
}
