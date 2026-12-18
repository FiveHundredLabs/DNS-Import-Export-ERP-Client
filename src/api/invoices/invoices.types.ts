import type { InvoiceCollectionStatus } from '../customers/customers.types';

export type InvoiceStatus = 'DRAFT' | 'PENDING_APPROVAL' | 'ISSUED' | 'PARTIALLY_PAID' | 'PAID' | 'CANCELLED';
export type DecimalValue = string | number;

export interface InvoiceQuery {
  page?: number;
  limit?: number;
  status?: InvoiceStatus;
  collectibleOnly?: boolean;
  collectionStatus?: InvoiceCollectionStatus;
  orderId?: string;
  customerId?: string;
  salesRepId?: string;
  search?: string;
  startDate?: string;
  endDate?: string;
}

export interface InvoiceItemApi {
  id: string;
  productId: string;
  productName: string;
  productCode: string;
  uom?: string | null;
  qty: number;
  unitPrice: DecimalValue;
  discountPercentage: DecimalValue;
  discountAmount: DecimalValue;
  lineSubTotal: DecimalValue;
  lineTotal: DecimalValue;
  units?: Array<{ unit: { id: string; barcode: string; serialNumber?: string | null; status: string } }>;
}

export interface InvoiceRecordApi {
  id: string;
  actionType: string;
  actorId?: string | null;
  actorName?: string | null;
  actorRole?: string | null;
  remark?: string | null;
  oldValue?: unknown;
  newValue?: unknown;
  createdAt: string;
  actor?: { id: string; fullName?: string | null; displayName?: string | null } | null;
}

export interface InvoiceApi {
  id: string;
  invoiceNumber: string;
  orderId: string;
  customerId: string;
  customerName: string;
  customerTaxNumber?: string | null;
  billingAddress?: string | null;
  salesRepId: string;
  vatEnabled: boolean;
  vatRate: DecimalValue;
  status: InvoiceStatus;
  invoiceDate: string;
  creditDays: number;
  dueDate: string;
  subTotal: DecimalValue;
  discountTotal: DecimalValue;
  taxableAmount: DecimalValue;
  taxAmount: DecimalValue;
  totalAmount: DecimalValue;
  paidAmount?: DecimalValue;
  balanceAmount?: DecimalValue;
  badDebtWrittenOffAmount?: DecimalValue;
  pendingPaymentAmount?: DecimalValue;
  uncollectedAmount?: DecimalValue;
  collectionStatus?: InvoiceCollectionStatus | null;
  notes?: string | null;
  postedToGL?: boolean;
  journalEntryId?: string | null;
  journal?: {
    id: string;
    entryNumber: string;
    status: string;
    transactionDate: string;
  } | null;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
  customer?: {
    id: string;
    displayName?: string | null;
    companyName: string;
    customerCode: string;
    tinNumber?: string | null;
    vatNumber?: string | null;
    registrationAddress?: string | null;
  };
  order?: { id: string; orderNumber: string; status: string };
  salesRep?: { id: string; fullName?: string | null; email?: string | null } | null;
  creator?: { id: string; fullName?: string | null; email?: string | null } | null;
  deliveryNotes?: Array<{
    deliveryNote: { id: string; deliveryNoteNumber: string; status: string; deliveredAt?: string | null };
  }>;
  items: InvoiceItemApi[];
  records?: InvoiceRecordApi[];
  approvalRequired?: boolean;
  approvalReasons?: string[];
}

export interface CreateInvoiceRequest {
  orderId: string;
  deliveryNoteIds: string[];
  vatEnabled?: boolean;
  vatRate?: number;
  creditDays?: number;
  salesRepId?: string;
  notes?: string;
}

export interface EligibleInvoiceDeliveryNote {
  id: string;
  deliveryNoteNumber: string;
  status: string;
  dispatchedAt?: string | null;
  deliveredAt?: string | null;
  eligibleUnitCount: number;
}

export interface UpdateDraftInvoiceRequest {
  vatEnabled?: boolean;
  vatRate?: number;
  creditDays?: number;
  notes?: string;
}

export interface IssueInvoiceRequest {
  confirmCreditLimitOverride?: boolean;
}

export interface CreditLimitCheckDetails {
  exceedsCreditLimit: boolean;
  customerName: string;
  creditLimit: number | null;
  currentOutstanding: number;
  invoiceAmount: number;
  projectedExposure: number;
  availableCredit: number | null;
  exceededBy: number;
}

export interface PaginatedInvoicesResponse {
  data: InvoiceApi[];
  meta: { total: number; page: number; limit: number; totalPages: number };
}

export interface InvoiceDocumentData {
  company: { name: string; address: string; phone: string; email: string; logoUrl: string };
  invoice: {
    invoiceNumber: string;
    invoiceDate: string;
    customerName: string;
    customerPhone?: string | null;
    customerCode?: string | null;
    billingAddress?: string | null;
    orderNumber: string;
    dueDate?: string;
    poNumber?: string | null;
    terms: string;
    representative: string;
    shipDate?: string | null;
    shippingAddress?: string | null;
    deliveryNoteNumber?: string | null;
    notes?: string | null;
    financials: {
      subTotal: DecimalValue;
      discountTotal: DecimalValue;
      totalAmount: DecimalValue;
    };
    items: Array<{
      id: string;
      productName: string;
      productCode: string;
      uom?: string | null;
      qty: number;
      unitPrice: DecimalValue;
      discountPercentage: DecimalValue;
      lineTotal: DecimalValue;
    }>;
  };
}

export interface InvoicePdfData extends InvoiceDocumentData {
  invoice: InvoiceDocumentData['invoice'] & {
    id: string;
    status: InvoiceStatus;
    dueDate: string;
    creditDays: number;
    deliveryNoteNumber?: string | null;
    items: Array<InvoiceDocumentData['invoice']['items'][number] & { discountAmount: DecimalValue }>;
  };
}
