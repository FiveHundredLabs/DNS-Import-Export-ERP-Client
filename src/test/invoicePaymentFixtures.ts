import type { InvoiceApi } from '../api/invoices/invoices.types';
import type { InvoicePaymentRecord } from '../api/invoice-payments/invoice-payments.types';

export const invoiceDate = '2026-12-10T00:00:00.000Z';

export const invoiceFixture: InvoiceApi = {
  id: 'invoice-1',
  invoiceNumber: 'INV-2026-0101',
  orderId: 'order-1',
  order: { id: 'order-1', orderNumber: 'SO-2026-0101', status: 'DELIVERED' },
  customerId: 'customer-1',
  customerName: 'Lanka Electrical',
  salesRepId: 'collector-1',
  vatEnabled: false,
  vatRate: '0',
  status: 'ISSUED',
  invoiceDate,
  creditDays: 30,
  dueDate: '2027-01-09',
  subTotal: '21000',
  discountTotal: '1000',
  taxableAmount: '20000',
  taxAmount: '0',
  totalAmount: '20000',
  paidAmount: '0',
  balanceAmount: '20000',
  uncollectedAmount: '20000',
  createdBy: 'manager-1',
  createdAt: invoiceDate,
  updatedAt: invoiceDate,
  deliveryNotes: [{ deliveryNote: { id: 'note-1', deliveryNoteNumber: 'DN-2026-0101', status: 'DELIVERED' } }],
  items: [{
    id: 'line-1', productId: 'product-1', productName: 'Circuit breaker', productCode: 'MCB-32',
    qty: 2, unitPrice: '10500', discountPercentage: '4.76', discountAmount: '1000',
    lineSubTotal: '21000', lineTotal: '20000',
  }],
};

export const paymentFixture: InvoicePaymentRecord = {
  id: 'payment-1',
  paymentNumber: 'PAY-2026-0101',
  batchReceiptNumber: 'REC-2026-0101',
  invoiceId: invoiceFixture.id,
  invoice: {
    id: invoiceFixture.id,
    invoiceNumber: invoiceFixture.invoiceNumber,
    customerId: invoiceFixture.customerId,
    customerName: invoiceFixture.customerName,
    balanceAmount: invoiceFixture.balanceAmount,
  },
  amount: '8000',
  paymentMethod: 'CASH',
  status: 'PENDING',
  collectionDate: invoiceDate,
  createdAt: invoiceDate,
  updatedAt: invoiceDate,
  collectedBy: 'collector-1',
  collector: { id: 'collector-1', fullName: 'Kasun Wickramasinghe', role: { code: 'SALES_REP', name: 'Sales Rep' } },
  handoverStatus: 'NOT_HANDED_OVER',
};

export function paginated<T>(data: T[]) {
  return { data, meta: { total: data.length, page: 1, limit: 20, totalPages: 1 } };
}
