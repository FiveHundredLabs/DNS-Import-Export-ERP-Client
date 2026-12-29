export type CustomerStatus =
  | 'DRAFT'
  | 'ACTIVE'
  | 'INACTIVE'
  | 'SUSPENDED'
  | 'REJECT';

export type CustomerApprovalStage =
  | 'DRAFT'
  | 'PENDING_SALES_REVIEW'
  | 'PENDING_MANAGER_APPROVAL'
  | 'PENDING_DIRECTOR_APPROVAL'
  | 'APPROVED'
  | 'REJECT';

export type CustomerLoyaltyLevel = 'NEW' | 'PREMIUM' | 'PLATINUM';

export type CustomerType = 'DEALER' | 'SHOWROOM' | 'DIRECT';

export interface Customer {
  id: string;
  customerCode: string | null;
  contactPerson: string;
  companyName: string;
  displayName: string;
  email: string;
  whatsappNumber?: string | null;
  primaryContactNumber: string;
  secondaryContactNumber?: string | null;
  registrationAddress: string;
  areaId?: string | null;
  areaManagerId?: string | null;
  salesRepId?: string | null;
  loyaltyLevel: CustomerLoyaltyLevel;
  status: CustomerStatus;
  tinNumber?: string | null;
  vatNumber?: string | null;
  creditPeriod?: number | null;
  creditLimit?: number | string | null;
  customerType: CustomerType;
  approvalStage: CustomerApprovalStage;
  paymentTermNotes?: string | null;
  createdAt: string;
  updatedAt: string;
  deletedAt?: string | null;

  // Joined relations from backend
  area?: {
    id: string;
    areaCode?: string;
    areaName: string;
  } | null;
  areaManager?: {
    id: string;
    fullName: string;
    email: string;
  } | null;
  salesRep?: {
    id: string;
    fullName: string;
    email: string;
  } | null;
}

export interface CreateCustomerStep1Payload {
  contactPerson: string;
  companyName: string;
  displayName: string;
  email?: string;
  whatsappNumber: string;
  primaryContactNumber: string;
  secondaryContactNumber?: string;
  registrationAddress: string;
  areaId: string;
  tinNumber?: string;
  vatNumber?: string;
  customerType?: CustomerType;
}

export interface CompleteCustomerStep2Payload {
  areaId?: string;
  areaManagerId: string;
  salesRepId?: string | null;
  loyaltyLevel: CustomerLoyaltyLevel;
  creditPeriod?: number;
  creditLimit?: number;
  paymentTermNotes?: string;
  status: 'ACTIVE' | 'INACTIVE' | 'REJECT';
}

export interface EvaluateOnboardingTermsParams {
  creditPeriod?: number;
  creditLimit?: number;
  loyaltyLevel?: CustomerLoyaltyLevel;
}

export interface OnboardingTermsEvaluationResponse {
  exceedsCreditDays: boolean;
  exceedsCreditLimit: boolean;
  isElevatedLoyalty: boolean;
  exceedsStandardConfig: boolean;
  requiresManagementApproval: boolean;
  targetApprovalStage: CustomerApprovalStage;
  reasons: string[];
}

export interface UpdateCustomerPayload {
  contactPerson?: string;
  companyName?: string;
  displayName?: string;
  email?: string;
  whatsappNumber?: string;
  primaryContactNumber?: string;
  secondaryContactNumber?: string;
  registrationAddress?: string;
  areaId?: string;
  areaManagerId?: string;
  salesRepId?: string;
  loyaltyLevel?: CustomerLoyaltyLevel;
  customerType?: CustomerType;
  tinNumber?: string;
  vatNumber?: string;
  creditPeriod?: number;
  creditLimit?: number;
  paymentTermNotes?: string;
}

export type InvoiceCollectionStatus =
  | 'PENDING'
  | 'NEARBY_DUE'
  | 'OVERDUE'
  | 'PARTIALLY_COLLECTED'
  | 'COLLECTED'
  | 'PARTIALLY_PAID'
  | 'PAID';

export interface CustomerFinancialsResponse {
  totalInvoiced: number;
  totalCollected: number;
  pendingApprovalAmount: number;
  approvedPaidAmount: number;
  totalOutstanding: number;
  uncollectedBalance: number;
  currentDue: number;
  nearDue: number;
  overdue: number;
  partiallyCollectedBalance: number;
  availableCredit: number;
  lastPaymentDate?: string | null;
  lastPaymentAmount?: number | null;
}

export type CustomerCollectionStatusFilter =
  | 'ALL'
  | 'OVERDUE'
  | 'NEAR_DUE'
  | 'PENDING'
  | 'PARTIALLY_PAID'
  | 'FULLY_PAID';

export interface CustomerCollectionsOverviewItem {
  id: string;
  customerCode: string | null;
  companyName: string;
  displayName: string;
  contactPerson: string;
  whatsappNumber: string | null;
  primaryContactNumber: string;
  creditLimit: number;
  creditPeriod: number | null;
  area?: { id: string; areaName: string } | null;
  salesRep?: { id: string; fullName: string; displayName: string } | null;
  outstandingInvoiceCount: number;
  overdueInvoiceCount?: number;
  nearDueInvoiceCount?: number;
  pendingDueInvoiceCount?: number;
  partiallyPaidInvoiceCount?: number;
  fullyPaidInvoiceCount?: number;
  collectionStatuses?: string[];
  totalInvoiced: number;
  totalCollected: number;
  pendingApprovalAmount: number;
  approvedPaidAmount: number;
  totalOutstanding: number;
  uncollectedBalance: number;
  overdue: number;
  nearDue: number;
  pendingDue?: number;
  partiallyCollectedBalance: number;
}

export interface CustomerCollectionsStatusCounts {
  all: number;
  overdue: number;
  nearDue: number;
  pending: number;
  partiallyPaid: number;
  fullyPaid: number;
}

export interface CustomerCollectionsOverviewResponse {
  data: CustomerCollectionsOverviewItem[];
  meta: {
    total: number;
    page: number;
    limit: number;
    totalPages: number;
  };
  kpi: {
    totalInvoiced: number;
    totalCollected: number;
    pendingApprovalAmount: number;
    approvedPaidAmount: number;
    totalOutstanding: number;
    uncollectedBalance: number;
    overdue: number;
    nearDue: number;
    pendingDue: number;
  };
  statusCounts: CustomerCollectionsStatusCounts;
  permissions: {
    canCollect: boolean;
  };
}

export interface CustomerCollectionsOverviewQuery {
  page?: number;
  limit?: number;
  search?: string;
  areaId?: string;
  salesRepId?: string;
  onlyWithOutstanding?: boolean;
  collectionStatus?: CustomerCollectionStatusFilter;
}

export interface CustomerOutstandingItem {
  customer: {
    id: string;
    customerCode: string | null;
    companyName: string;
    displayName: string;
    whatsappNumber: string | null;
    primaryContactNumber: string;
    salesRepId: string | null;
    areaManagerId: string | null;
  };
  outstandingInvoices: Array<{
    id: string;
    invoiceNumber: string;
    invoiceDate: string;
    dueDate: string;
    status: string;
    collectionStatus: InvoiceCollectionStatus | null;
    totalAmount: string;
    paidAmount: string;
    pendingPaymentAmount: string;
    balanceAmount: string;
    uncollectedAmount: string;
  }>;
  totalOutstanding: string;
  pendingApprovalAmount: string;
  uncollectedBalance: string;
}

export interface UpdateCommercialTermsPayload {
  creditPeriod?: number;
  creditLimit?: number;
  paymentTermNotes?: string;
}

export interface CustomerApprovalActionPayload {
  comments?: string;
  reason?: string;
  updates?: UpdateCustomerPayload;
}

export type CustomerActivityCategory =
  | 'ACCOUNT'
  | 'QUOTATION'
  | 'ORDER'
  | 'INVOICE'
  | 'PAYMENT'
  | 'WARRANTY';

export interface CustomerActivityItem {
  id: string;
  category: CustomerActivityCategory;
  type: string;
  title: string;
  summary: string;
  author: string;
  authorRole: string | null;
  date: string;
  referenceNumber: string | null;
  entityPath: string | null;
}

export interface CustomerActivitiesResponse {
  data: CustomerActivityItem[];
  meta: {
    total: number;
    limit: number;
  };
}

export interface UpdateCustomerStatusPayload {
  status: 'ACTIVE' | 'INACTIVE' | 'SUSPENDED';
  reason?: string;
}

export interface ListCustomersParams {
  page?: number;
  pageSize?: number;
  search?: string;
  status?: CustomerStatus;
  customerType?: CustomerType;
  areaId?: string;
  salesRepId?: string;
  areaManagerId?: string;
  approvalStage?: CustomerApprovalStage;
  approvalStages?: CustomerApprovalStage[];
  loyaltyLevel?: CustomerLoyaltyLevel;
  sortBy?: 'companyName' | 'displayName' | 'customerCode' | 'createdAt' | 'updatedAt';
  sortOrder?: 'asc' | 'desc';
}

export interface PaginatedCustomersResponse {
  data: Customer[];
  meta: {
    total: number;
    page: number;
    pageSize: number;
    totalPages: number;
  };
}
