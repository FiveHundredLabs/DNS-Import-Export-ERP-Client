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

export interface DeliveryNoteQuery {
  page?: number;
  limit?: number;
  orderId?: string;
  status?: DeliveryNoteStatus;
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
  returnCondition?: UnitReturnCondition | null;
  rejectionReason?: string | null;
  inspectionResult?: string | null;
  createdAt: string;
  unit: {
    id: string;
    barcode: string;
    serialNumber?: string | null;
    status: string;
    product: { id: string; name: string; sku: string; unitOfMeasure?: string | null };
  };
}

export interface DeliveryNoteApi {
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
      qty: number;
      unitPrice: string | number;
      discount: string | number;
      totalPrice: string | number;
      product: { id: string; name: string; sku: string; unitOfMeasure?: string | null };
    }>;
  };
  creator?: { id: string; fullName?: string | null; email?: string | null } | null;
  deliveryNoteUnits?: DeliveryNoteUnitApi[];
  _count?: { deliveryNoteUnits: number };
}

export interface DeliveryNoteUnitsResult {
  data: DeliveryNoteUnitApi[];
  meta: { total: number; page: number; limit: number; totalPages: number };
  summary: Partial<Record<DeliveryNoteUnitStatus, number>>;
  unitSummary: Array<{ productId: string; status: DeliveryNoteUnitStatus; quantity: number }>;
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
      productName: string;
      productCode: string;
      uom?: string | null;
      orderedQuantity: number;
      unitPrice: string | number;
      dispatchedQuantity: number;
      remainingQuantity: number;
    }>;
  };
  remainingQuantities: Record<string, number>;
  totalRemainingQty: number;
  hasPartiallyRejectedDeliveryNote?: boolean;
}

export interface CreateDeliveryNoteRequest {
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

export interface PaginatedApiResult<T> {
  data: T[];
  meta: { total: number; page: number; limit: number; totalPages: number };
}
