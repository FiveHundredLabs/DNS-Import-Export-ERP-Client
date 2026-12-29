export type PublicDocumentType =
  | 'SALES_INVOICE'
  | 'PROFORMA_INVOICE'
  | 'PURCHASE_ORDER'
  | 'PAYMENT_RECEIPT'
  | 'QUOTATION'
  | 'CUSTOMER_STATEMENT';

export interface CreatePublicShareRequest {
  documentType: PublicDocumentType;
  documentId: string;
  expiresInDays?: number;
}

export interface CreatePublicShareResponse {
  shareId: string;
  token: string;
  publicPath: string;
  documentType: PublicDocumentType;
  documentNumber: string;
  recipientName: string;
  recipientCompanyName: string | null;
  recipientPhone: string | null;
  totalAmount: string;
  currency: string;
  documentDate: string;
  dueDate: string | null;
  expectedDeliveryDate: string | null;
  paymentMethod: string | null;
  expiresAt: string | null;
}

export interface PublicCompanyDetails {
  name: string;
  address: string;
  phone: string;
  email: string;
  logoUrl: string;
}

export interface PublicInvoiceLineItem {
  lineNo: number;
  productName: string;
  productCode: string;
  uom: string;
  qty: number;
  unitPrice: string;
  discountPercentage: string;
  discountAmount: string;
  lineTotal: string;
}

export interface PublicInvoicePayload {
  invoiceNumber: string;
  status: string;
  invoiceDate: string;
  dueDate: string | null;
  creditDays: number;
  customerName: string;
  customerPhone: string | null;
  customerCode: string | null;
  billingAddress: string | null;
  orderNumber: string;
  poNumber: string | null;
  terms: string;
  representative: string | null;
  shipDate: string | null;
  shippingAddress: string | null;
  deliveryNoteNumber: string | null;
  notes: string | null;
  financials: {
    subTotal: string;
    discountTotal: string;
    totalAmount: string;
    paidAmount?: string;
    balanceAmount?: string;
  };
  items: PublicInvoiceLineItem[];
}

export interface PublicPurchaseOrderPayload {
  poNumber: string;
  status: string;
  orderDate: string;
  expectedDeliveryDate: string | null;
  paymentTerms: string;
  currency: string;
  note: string | null;
  deliveryInstructions: string | null;
  createdAt?: string | null;
  createdByName?: string | null;
  approvedByName?: string | null;
  approvedAt?: string | null;
  supplier: {
    supplierCode: string | null;
    name: string;
    contactPerson: string | null;
    phone: string | null;
    whatsappNumber?: string | null;
    email: string | null;
    address: string | null;
    city?: string | null;
    country?: string | null;
  };
  financials: {
    subtotal: string;
    totalDiscount: string;
    grandTotal: string;
  };
  items: Array<{
    lineNo: number;
    productName: string;
    productCode: string;
    uom: string;
    quantity: number;
    unitPrice: string;
    discountAmount: string;
    lineTotal: string;
    notes: string | null;
  }>;
}

export interface PublicPaymentReceiptPayload {
  receiptNumber: string;
  collectionDate: string;
  customerName: string;
  customerCode: string | null;
  customerPhone?: string | null;
  customerWhatsapp?: string | null;
  collectorName: string;
  totalAmount: string;
  status: string;
  lines: Array<{
    lineNo: number;
    invoiceNumber: string;
    paymentNumber: string;
    paymentMethod: 'CASH' | 'BANK_TRANSFER' | 'CHEQUE';
    amount: string;
    referenceNumber: string | null;
    transferDate: string | null;
    chequeNumber: string | null;
    chequeDate: string | null;
  }>;
}

export interface PublicQuotationPayload {
  quotationNumber: string;
  status: string;
  quotationDate: string;
  validUntil: string;
  creditDays: number | null;
  customerName: string;
  customerCode: string | null;
  customerPhone: string | null;
  customerAddress: string | null;
  representative: string | null;
  notes: string | null;
  termsAndConditions: string | null;
  financials: {
    subTotal: string;
    discountTotal: string;
    taxAmount: string;
    totalAmount: string;
  };
  items: PublicInvoiceLineItem[];
}

export interface PublicCustomerStatementPayload {
  statementNumber: string;
  generatedAt: string;
  customerName: string;
  contactPerson: string | null;
  customerCode: string | null;
  customerPhone: string | null;
  billingAddress: string | null;
  creditLimit: string | null;
  creditDays: number | null;
  summary: {
    totalInvoiced: string;
    totalPaid: string;
    totalOutstanding: string;
    overdueAmount: string;
    openInvoiceCount: number;
  };
  openInvoices: Array<{
    lineNo: number;
    invoiceNumber: string;
    invoiceDate: string;
    dueDate: string | null;
    status: string;
    totalAmount: string;
    paidAmount: string;
    balanceAmount: string;
    isOverdue: boolean;
  }>;
}

export type PublicDocumentResponse =
  | {
      documentType: 'SALES_INVOICE' | 'PROFORMA_INVOICE';
      documentNumber: string;
      expiresAt: string | null;
      company: PublicCompanyDetails;
      document: PublicInvoicePayload;
    }
  | {
      documentType: 'PURCHASE_ORDER';
      documentNumber: string;
      expiresAt: string | null;
      company: PublicCompanyDetails;
      document: PublicPurchaseOrderPayload;
    }
  | {
      documentType: 'PAYMENT_RECEIPT';
      documentNumber: string;
      expiresAt: string | null;
      company: PublicCompanyDetails;
      document: PublicPaymentReceiptPayload;
    }
  | {
      documentType: 'QUOTATION';
      documentNumber: string;
      expiresAt: string | null;
      company: PublicCompanyDetails;
      document: PublicQuotationPayload;
    }
  | {
      documentType: 'CUSTOMER_STATEMENT';
      documentNumber: string;
      expiresAt: string | null;
      company: PublicCompanyDetails;
      document: PublicCustomerStatementPayload;
    };
