export type InvoicePaymentStatus =
  | 'PENDING'
  | 'APPROVED'
  | 'REJECTED'
  | 'REVERSED'
  | 'BOUNCED';

export type ApiPaymentMethod = 'CASH' | 'CHEQUE' | 'BANK_TRANSFER';

export interface InvoicePaymentActorSummary {
  id: string;
  fullName: string;
  email?: string;
}

export interface InvoicePaymentInvoiceSummary {
  id: string;
  invoiceNumber: string;
  grandTotal: string | number;
  paidAmount: string | number;
  status: string;
  customerId: string;
  customer?: {
    id: string;
    name: string;
    code?: string | null;
  } | null;
}

export interface InvoicePaymentRecord {
  id: string;
  receiptNumber: string;
  invoiceId: string;
  amount: string | number;
  paymentMethod: ApiPaymentMethod;
  status: InvoicePaymentStatus;
  referenceNumber?: string | null;
  chequeNumber?: string | null;
  chequeDate?: string | null;
  bankName?: string | null;
  collectionDate: string;
  notes?: string | null;
  rejectionReason?: string | null;
  reversalReason?: string | null;
  collectedBy: string;
  approvedBy?: string | null;
  approvedAt?: string | null;
  reversedBy?: string | null;
  reversedAt?: string | null;
  journalEntryId?: string | null;
  reversalJournalId?: string | null;
  createdAt: string;
  updatedAt: string;
  collector?: InvoicePaymentActorSummary | null;
  approver?: InvoicePaymentActorSummary | null;
  reverser?: InvoicePaymentActorSummary | null;
  invoice?: InvoicePaymentInvoiceSummary | null;
  pdcCheque?: {
    id: string;
    chequeNumber: string;
    status: string;
    chequeDate: string;
  } | null;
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
  items: InvoicePaymentRecord[];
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
  chequeNumber?: string;
  chequeDate?: string;
  bankName?: string;
  collectionDate?: string;
  notes?: string;
}

export interface ApproveInvoicePaymentPayload {
  notes?: string;
}

export interface RejectInvoicePaymentPayload {
  rejectionReason: string;
}

export interface ReverseInvoicePaymentPayload {
  reversalReason: string;
}

export interface CollectionSummaryQueryParams {
  startDate?: string;
  endDate?: string;
  collectedBy?: string;
  paymentMethod?: ApiPaymentMethod;
  page?: number;
  limit?: number;
}
