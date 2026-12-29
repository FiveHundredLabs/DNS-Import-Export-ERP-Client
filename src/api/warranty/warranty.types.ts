export type WarrantyRegistrationEligibility =
  | 'ELIGIBLE'
  | 'ALREADY_REGISTERED'
  | 'REPLACEMENT_UNIT'
  | 'NO_WARRANTY_PRODUCT'
  | 'NOT_SOLD_YET';

export type ClaimValidationCase =
  | 'CASE_A_VALID'
  | 'CASE_B_EXPIRED'
  | 'CASE_C_UNREGISTERED'
  | 'CASE_D_INVALID_BARCODE';

export type WarrantyClaimStatus =
  | 'APPROVED'
  | 'REPLACED'
  | 'REJECTED'
  | 'EXPIRED'
  | 'CANCELLED';

export interface WarrantyOverviewUnitItem {
  unitId: string;
  barcode: string;
  serialNumber: string | null;
  unitStatus: string;
  invoiceId: string;
  invoiceNumber: string;
  invoiceDate: string;
  warrantyPeriodMonths: number;
  isRegistered: boolean;
  warrantyNoteNumber: string | null;
  endCustomerName: string | null;
  warrantyExpiryDate: string | null;
}

export interface WarrantyOverviewGroup {
  customerId: string;
  productId: string;
  customer: {
    id: string;
    customerCode: string | null;
    companyName: string;
    displayName: string;
    primaryContactNumber: string;
    areaName: string | null;
    salesRepName: string | null;
  };
  product: {
    id: string;
    name: string;
    sku: string;
    warrantyPeriodMonths: number;
  };
  invoices: Array<{
    invoiceId: string;
    invoiceNumber: string;
    invoiceDate: string;
  }>;
  unitsSoldCount: number;
  registeredCount: number;
  pendingCount: number;
  summaryText: string;
  units: WarrantyOverviewUnitItem[];
}

export interface WarrantyOverviewResponse {
  data: WarrantyOverviewGroup[];
  meta: {
    total: number;
    page: number;
    limit: number;
    totalPages: number;
  };
  summary: {
    totalGroups: number;
    totalUnitsSold: number;
    totalRegistered: number;
    totalPending: number;
  };
}

export interface WarrantyOverviewQuery {
  page?: number;
  limit?: number;
  customerId?: string;
  productId?: string;
  search?: string;
  onlyPending?: boolean;
}

export interface WarrantyNoteRecord {
  id: string;
  warrantyNoteNumber: string;
  unitId: string;
  invoiceProductUnitId: string;
  invoiceId: string;
  invoiceNumber: string;
  productId: string;
  customerId: string;
  salesRepId: string | null;
  warrantyPeriodMonths: number;
  landedUnitCost: number;
  originalSellingPrice: number;
  discountedSellingPrice: number;
  invoiceDate: string;
  deliveredAt: string | null;
  endCustomerName: string;
  endCustomerPhone: string | null;
  endCustomerSaleDate: string;
  warrantyStartDate: string;
  warrantyExpiryDate: string;
  registeredAt: string;
  notes: string | null;
  isExpired?: boolean;
  remainingDays?: number;
  unit?: { id: string; barcode: string; serialNumber: string | null; status: string };
  product?: { id: string; name: string; sku: string };
  customer?: {
    id: string;
    customerCode: string | null;
    companyName: string;
    displayName: string;
    primaryContactNumber?: string;
    area?: { id: string; areaName: string } | null;
  };
  salesRep?: { id: string; fullName: string; displayName: string | null } | null;
  registeredBy?: { id: string; fullName: string; email: string } | null;
}

export interface WarrantyUnitLookupResponse {
  eligibility: WarrantyRegistrationEligibility;
  eligibilityReason: string;
  canRegister: boolean;
  unit: {
    id: string;
    barcode: string;
    serialNumber: string | null;
    status: string;
    stockBatchId?: string | null;
    batchNumber?: string | null;
  };
  product: {
    id: string;
    name: string;
    sku: string;
    hasWarranty: boolean;
    warrantyPeriodMonths: number;
  };
  pricing: {
    landedUnitCost: number;
    originalSellingPrice: number;
    discountedSellingPrice: number;
  };
  invoice: {
    id: string;
    invoiceNumber: string;
    invoiceDate: string;
    deliveredAt: string | null;
  } | null;
  salesRep: {
    id: string;
    fullName: string;
    displayName: string | null;
    email: string;
  } | null;
  customer: {
    id: string;
    customerCode: string | null;
    companyName: string;
    displayName: string;
    contactPerson: string;
    primaryContactNumber: string;
    whatsappNumber: string | null;
    areaName: string | null;
  } | null;
  existingWarrantyNote: WarrantyNoteRecord | null;
}

export interface RegisterWarrantyNotePayload {
  barcode: string;
  endCustomerName: string;
  endCustomerSaleDate: string;
  endCustomerPhone?: string;
  notes?: string;
}

export interface WarrantyNotesQuery {
  page?: number;
  limit?: number;
  customerId?: string;
  productId?: string;
  status?: 'ALL' | 'ACTIVE' | 'EXPIRED';
  search?: string;
}

export interface PaginatedWarrantyNotesResponse {
  data: WarrantyNoteRecord[];
  meta: {
    total: number;
    page: number;
    limit: number;
    totalPages: number;
  };
}

export interface WarrantyClaimLookupResponse {
  validationCase: ClaimValidationCase;
  canClaim: boolean;
  message: string;
  blockReasons: string[];
  barcode?: string;
  unit?: {
    id: string;
    barcode: string;
    serialNumber: string | null;
    status: string;
    stockBatchId?: string | null;
    batchNumber?: string | null;
  };
  product?: {
    id: string;
    name: string;
    sku: string;
    availableQuantity: number;
  };
  originalInvoice?: {
    id: string;
    invoiceNumber: string;
    invoiceDate: string;
    deliveredAt: string | null;
  } | null;
  customer?: {
    id: string;
    customerCode: string | null;
    companyName: string;
    displayName: string;
    contactPerson: string;
    primaryContactNumber: string;
    whatsappNumber: string | null;
    area?: { id: string; areaName: string } | null;
    salesRep?: { id: string; fullName: string; displayName: string | null; email: string } | null;
  } | null;
  salesRep?: {
    id: string;
    fullName: string;
    displayName: string | null;
    email: string;
  } | null;
  endCustomer?: {
    name: string;
    phone: string | null;
    saleDate: string;
  } | null;
  warranty?: {
    warrantyNoteId: string;
    warrantyNoteNumber: string;
    warrantyPeriodMonths: number;
    warrantyStartDate: string;
    warrantyExpiryDate: string;
    registeredAt: string;
    registeredBy?: { id: string; fullName: string; email: string } | null;
    remainingDays: number;
    isExpired: boolean;
    inheritedFromReplacement: boolean;
    inheritedFromClaim: { claimNumber: string; referenceCode: string } | null;
  } | null;
  pricing?: {
    landedUnitCost: number;
    originalSellingPrice: number;
    discountedSellingPrice: number;
  };
  activeClaim?: {
    id: string;
    claimNumber: string;
    referenceCode: string;
    status: WarrantyClaimStatus;
    issuedAt: string | null;
    referenceCodeExpiresAt: string;
  } | null;
  claimHistory?: Array<{
    id: string;
    claimNumber: string;
    referenceCode: string;
    status: WarrantyClaimStatus;
    defectiveBarcode: string | null;
    replacementBarcode: string | null;
    createdAt: string;
    issuedAt: string | null;
  }>;
}

export interface WarrantyClaimCandidate {
  id: string;
  warrantyNoteNumber: string;
  endCustomerName: string;
  endCustomerPhone: string | null;
  warrantyExpiryDate: string;
  invoiceNumber: string;
  isExpired: boolean;
  remainingDays: number;
  unit: { id: string; barcode: string; status: string };
  product: { id: string; name: string; sku: string };
  customer: { id: string; customerCode: string | null; companyName: string; displayName: string };
}

export interface ReplacementProductOption {
  id: string;
  name: string;
  sku: string;
  barcode: string;
  availableQuantity: number;
}

export interface CreateWarrantyClaimPayload {
  defectiveBarcode: string;
  complaintReason: string;
  replacementProductId: string;
  replacementBatchId: string;
  notes?: string;
}

export interface WarrantyClaimRecord {
  id: string;
  claimNumber: string;
  referenceCode: string;
  referenceCodeExpiresAt: string;
  status: WarrantyClaimStatus;
  customerId: string;
  customerName: string;
  customerPhone: string | null;
  invoiceId: string | null;
  invoiceNumber: string | null;
  productId: string;
  defectiveUnitId: string | null;
  defectiveBarcode: string | null;
  defectiveSerialNumber: string | null;
  complaintReason: string;
  complaintDate: string;
  approvedAt: string;
  replacementProductId: string | null;
  replacementBatchId?: string | null;
  replacementUnitId: string | null;
  replacementBarcode: string | null;
  replacementSerialNumber: string | null;
  replacementNoteNumber: string | null;
  posTerminalId: string | null;
  posReceiptNumber: string | null;
  issuedByCashierId: string | null;
  issuedByCashierName: string | null;
  issuedAt: string | null;
  warrantyNoteId: string | null;
  warrantyNoteNumber: string | null;
  parentClaimId: string | null;
  reservedQuantity: number;
  isStockReserved: boolean;
  reservationReleasedAt: string | null;
  releaseReason: string | null;
  cancelledAt: string | null;
  cancellationReason: string | null;
  notes: string | null;
  createdAt: string;
  customer?: { id: string; companyName: string; displayName?: string; customerCode: string | null };
  product?: { id: string; sku: string; name: string };
  replacementProduct?: { id: string; sku: string; name: string } | null;
  salesRep?: { id: string; fullName: string; displayName: string | null; email: string } | null;
  registeredBy?: { id: string; fullName: string; displayName: string | null; email: string } | null;
  issuedByCashier?: { id: string; fullName: string; displayName: string | null; email: string } | null;
  warrantyNote?: {
    warrantyNoteNumber: string;
    endCustomerName: string;
    endCustomerPhone: string | null;
    warrantyStartDate: string;
    warrantyExpiryDate: string;
  } | null;
  claimChain?: Array<{
    id: string;
    claimNumber: string;
    referenceCode: string;
    status: WarrantyClaimStatus;
    defectiveBarcode: string | null;
    replacementBarcode: string | null;
    createdAt: string;
    issuedAt: string | null;
  }>;
  stockMovements?: Array<{
    id: string;
    movementType: string;
    productId: string;
    quantity: number;
    reason: string | null;
    performedByName: string | null;
    createdAt: string;
  }>;
}

export interface QueryWarrantyClaimsParams {
  page?: number;
  limit?: number;
  issuanceFilter?: 'ALL' | 'AWAITING_ISSUANCE' | 'ISSUED' | 'EXPIRED_OR_CANCELLED';
  status?: WarrantyClaimStatus;
  search?: string;
  customerId?: string;
  productId?: string;
  salesRepId?: string;
  startDate?: string;
  endDate?: string;
}

export interface WarrantyClaimsListResponse {
  data: WarrantyClaimRecord[];
  meta: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
  kpi: {
    totalClaims: number;
    awaitingIssuance: number;
    issued: number;
    expired: number;
    cancelled: number;
  };
}
