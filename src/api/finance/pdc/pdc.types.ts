export type PdcStatus = 'IN_HAND' | 'CLEARED' | 'BOUNCED' | 'CANCELLED';

export interface PdcCustomerSummary {
  id: string;
  name?: string;
  displayName?: string;
  companyName?: string;
  customerCode?: string | null;
  code?: string | null;
}

export interface PdcInvoiceSummary {
  id: string;
  invoiceNumber: string;
  grandTotal: string | number;
  paidAmount: string | number;
  status: string;
}

export interface PdcJournalRef {
  id: string;
  entryNumber: string;
  transactionDate: string;
  status: string;
  lines?: { debit: string | number; credit: string | number; account: { code: string; name: string } }[];
}

export interface PdcChequeRecord {
  id: string;
  chequeNumber: string;
  drawerBank: string;
  chequeDate: string;
  amount: string | number;
  status: PdcStatus;
  customerId: string;
  invoiceId?: string | null;
  paymentId?: string | null;
  payment?: { paymentNumber: string } | null;
  allocations?: { invoiceId: string; amount: string | number; invoice?: { invoiceNumber: string } }[];
  receivedDate?: string;
  clearedAt?: string | null;
  notes?: string | null;
  invoicePaymentId?: string | null;
  clearanceDate?: string | null;
  bounceDate?: string | null;
  bounceReason?: string | null;
  remarks?: string | null;
  createdAt: string;
  updatedAt: string;
  customer?: PdcCustomerSummary | null;
  invoice?: PdcInvoiceSummary | null;
  intakeJournal?: PdcJournalRef | null;
  clearanceJournal?: PdcJournalRef | null;
  bounceJournal?: PdcJournalRef | null;
}

export interface PdcQueryParams {
  status?: PdcStatus;
  customerId?: string;
  drawerBank?: string;
  search?: string;
  startDate?: string;
  endDate?: string;
  page?: number;
  limit?: number;
}

export interface PaginatedPdcResponse {
  items: PdcChequeRecord[];
  meta: {
    total: number;
    page: number;
    limit: number;
    totalPages: number;
  };
}

export interface ClearPdcPayload {
  targetAccountId?: string;
  clearanceDate?: string;
  remarks?: string;
}

export interface BouncePdcPayload {
  reason: string;
  bounceDate?: string;
  remarks?: string;
}
