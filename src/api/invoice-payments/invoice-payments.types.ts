export type InvoicePaymentStatus =
  | 'PENDING'
  | 'APPROVED'
  | 'REJECTED'
  | 'REVERSED'
  | 'BOUNCED';

export type HandoverStatus =
  | 'NOT_HANDED_OVER'
  | 'HANDOVER_REQUESTED'
  | 'HANDED_OVER';

export type ApiPaymentMethod = 'CASH' | 'CHEQUE' | 'BANK_TRANSFER';

export interface InvoicePaymentActorSummary {
  id: string;
  fullName: string;
  displayName?: string;
  email?: string;
  role?: {
    code: string;
    name: string;
  } | null;
}

export interface InvoicePaymentInvoiceSummary {
  id: string;
  invoiceNumber: string;
  customerId?: string;
  customerName?: string;
  totalAmount?: string | number;
  grandTotal?: string | number;
  paidAmount?: string | number;
  balanceAmount?: string | number;
  status?: string;
  customer?: {
    id: string;
    name?: string;
    companyName?: string;
    displayName?: string;
    code?: string | null;
    customerCode?: string | null;
    whatsappNumber?: string | null;
    primaryContactNumber?: string | null;
  } | null;
}

export interface InvoicePaymentRecord {
  id: string;
  paymentNumber?: string;
  receiptNumber?: string;
  batchReceiptNumber?: string | null;
  invoiceId: string;
  amount: string | number;
  paymentMethod: ApiPaymentMethod;
  status: InvoicePaymentStatus;
  referenceNumber?: string | null;
  transferDate?: string | null;
  chequeNumber?: string | null;
  chequeDate?: string | null;
  bankName?: string | null;
  collectionDate: string;
  notes?: string | null;
  rejectionReason?: string | null;
  reversalReason?: string | null;
  collectedBy: string;
  approvedBy?: string | null;
  approvedDate?: string | null;
  approvedAt?: string | null;
  reversedBy?: string | null;
  reversedAt?: string | null;
  handoverStatus?: HandoverStatus;
  handoverNumber?: string | null;
  handoverRecipientId?: string | null;
  handoverRequestedAt?: string | null;
  handoverProcessedAt?: string | null;
  handoverNotes?: string | null;
  journalEntryId?: string | null;
  reversalJournalId?: string | null;
  createdAt: string;
  updatedAt: string;
  collector?: InvoicePaymentActorSummary | null;
  approver?: InvoicePaymentActorSummary | null;
  reverser?: InvoicePaymentActorSummary | null;
  handoverRecipient?: InvoicePaymentActorSummary | null;
  invoice?: InvoicePaymentInvoiceSummary | null;
  pdcCheque?: {
    id: string;
    chequeNumber: string;
    status: string;
    chequeDate: string;
  } | null;
  chequeInstrument?: InvoicePaymentRecord['pdcCheque'];
  journalEntry?: {
    id: string;
    entryNumber: string;
    status: string;
    transactionDate: string;
  } | null;
  reversalJournal?: {
    id: string;
    entryNumber: string;
    status: string;
    transactionDate: string;
  } | null;
}

export interface FinanceHandoverPage {
  groups: {
    handoverNumber: string;
    items: InvoicePaymentRecord[];
  }[];
  hasNextPage: boolean;
}

export interface InvoicePaymentQueryParams {
  page?: number;
  limit?: number;
  invoiceId?: string;
  status?: InvoicePaymentStatus;
  paymentMethod?: ApiPaymentMethod;
  collectedBy?: string;
  startDate?: string;
  endDate?: string;
}

export interface PaginatedInvoicePaymentsResponse {
  data?: InvoicePaymentRecord[];
  items?: InvoicePaymentRecord[];
  meta: {
    total: number;
    page: number;
    limit: number;
    totalPages: number;
  };
}

export interface RecordInvoicePaymentPayload {
  invoiceId: string;
  amount: number;
  paymentMethod: ApiPaymentMethod;
  referenceNumber?: string;
  transferDate?: string;
  chequeNumber?: string;
  chequeDate?: string;
  bankName?: string;
  collectionDate?: string;
  notes?: string;
}

export interface BulkPaymentItemPayload {
  invoiceId: string;
  amount: number;
  paymentMethod: ApiPaymentMethod;
  referenceNumber?: string;
  transferDate?: string;
  chequeNumber?: string;
  chequeDate?: string;
  bankName?: string;
  notes?: string;
}

export interface RecordBulkPaymentPayload {
  customerId: string;
  items: BulkPaymentItemPayload[];
  collectionDate?: string;
}

export interface BulkPaymentResponse {
  batchReceiptNumber: string;
  collectionDate: string;
  customer: {
    id: string;
    companyName: string;
    displayName: string;
    whatsappNumber: string | null;
    primaryContactNumber: string;
  };
  totalCollected: number;
  payments: InvoicePaymentRecord[];
}

export interface FinanceRecipient {
  id: string;
  fullName: string;
  displayName: string;
  email: string;
  roleCode: string;
  roleName: string;
}

export interface HandoverCollectionItem {
  id: string;
  paymentNumber: string;
  batchReceiptNumber?: string | null;
  collectionDate: string;
  collectionDay: string;
  amount: number;
  paymentMethod: ApiPaymentMethod;
  status: InvoicePaymentStatus;
  referenceNumber?: string | null;
  transferDate?: string | null;
  chequeNumber?: string | null;
  chequeDate?: string | null;
  rejectionReason?: string | null;
  bankName?: string | null;
  handoverStatus: HandoverStatus;
  handoverNumber?: string | null;
  handoverRequestedAt?: string | null;
  handoverProcessedAt?: string | null;
  handoverNotes?: string | null;
  handoverRecipient?: FinanceRecipient | null;
  isHandoverOverdue: boolean;
  daysPendingHandover: number;
  collector: { id: string; fullName: string; displayName: string };
  invoice: {
    id: string;
    invoiceNumber: string;
    customerId: string;
    customerName: string;
    customer?: {
      id: string;
      customerCode: string | null;
      companyName: string;
      displayName: string;
      whatsappNumber: string | null;
      primaryContactNumber: string;
    } | null;
  };
}

export interface MyHandoverCollectionsResponse {
  summary: {
    notHandedOverTotals: {
      cash: number;
      cheque: number;
      bankTransfer: number;
      total: number;
      count: number;
      overdueCount: number;
      overdueTotal: number;
    };
    handoverRequestedTotals: {
      cash: number;
      cheque: number;
      bankTransfer: number;
      total: number;
      count: number;
    };
  };
  groupedByDate: Array<{
    date: string;
    totalAmount: number;
    notHandedOverCount: number;
    overdueCount: number;
    items: HandoverCollectionItem[];
  }>;
  items: HandoverCollectionItem[];
}

export interface RequestHandoverPayload {
  paymentIds: string[];
  recipientFinanceUserId: string;
  notes?: string;
}

export interface RequestHandoverResponse {
  handoverNumber: string;
  handoverStatus: HandoverStatus;
  handoverRequestedAt: string;
  recipient: FinanceRecipient;
  itemCount: number;
  cashAmount: number;
  chequeAmount: number;
  bankTransferAmount: number;
  totalAmount: number;
  paymentIds: string[];
}

export interface ApproveInvoicePaymentPayload {
  notes?: string;
  handoverNumber?: string;
}

export type PaymentRejectionDisposition = 'RETURN_FOR_CORRECTION' | 'REJECT_PAYMENT';

export interface RejectInvoicePaymentPayload {
  rejectionReason: string;
  disposition?: PaymentRejectionDisposition;
  handoverNumber?: string;
}

export interface ReverseInvoicePaymentPayload {
  reversalReason: string;
}

export interface CollectionSummaryQueryParams {
  startDate?: string;
  endDate?: string;
  collectedBy?: string;
  areaId?: string;
  paymentMethod?: ApiPaymentMethod;
  page?: number;
  pageSize?: number;
  limit?: number;
}
