import type { Payment, PaymentStatus } from '../../types/payment';
import type { InvoicePaymentRecord, InvoicePaymentStatus } from './invoice-payments.types';

function mapStatus(status: InvoicePaymentStatus): PaymentStatus {
  if (status === 'PENDING') return 'PENDING_APPROVAL';
  return status as PaymentStatus;
}

export function mapInvoicePaymentToUiPayment(record: InvoicePaymentRecord): Payment {
  const amount = Number(record.amount ?? 0);
  const customerId = record.invoice?.customerId ?? record.invoice?.customer?.id ?? '';
  const customerName =
    record.invoice?.customer?.displayName ??
    record.invoice?.customer?.companyName ??
    record.invoice?.customer?.name ??
    record.invoice?.customerName ??
    'Customer';
  const customerCode =
    record.invoice?.customer?.customerCode ?? record.invoice?.customer?.code ?? undefined;

  return {
    id: record.id,
    receiptNumber: record.paymentNumber || record.receiptNumber || record.id,
    customerId,
    customerName,
    customerCode,
    salesRepId: record.collectedBy,
    salesRepName: record.collector?.fullName ?? 'Collector',
    amount,
    paymentMethod: record.paymentMethod,
    status: mapStatus(record.status),
    chequeNumber: record.chequeNumber ?? undefined,
    chequeDate: record.chequeDate ? record.chequeDate.slice(0, 10) : undefined,
    bankName: record.bankName ?? undefined,
    chequeDetails:
      record.paymentMethod === 'CHEQUE' && record.chequeNumber
        ? {
            chequeNumber: record.chequeNumber,
            chequeDate: record.chequeDate ? record.chequeDate.slice(0, 10) : '',
            bankName: record.bankName ?? '',
            isCleared: record.pdcCheque?.status === 'CLEARED',
          }
        : undefined,
    invoiceAllocations: [
      {
        invoiceId: record.invoiceId,
        invoiceNumber: record.invoice?.invoiceNumber ?? record.invoiceId,
        allocatedAmount: amount,
      },
    ],
    notes: record.notes ?? undefined,
    collectedAt: record.collectionDate || record.createdAt,
    approvedById: record.approvedBy ?? undefined,
    approvedByName: record.approver?.fullName ?? undefined,
    approvedAt: record.approvedDate ?? record.approvedAt ?? undefined,
    rejectionReason: record.rejectionReason ?? undefined,
    reversalReason: record.reversalReason ?? undefined,
    reversedById: record.reversedBy ?? undefined,
    reversedByName: record.reverser?.fullName ?? undefined,
    reversedAt: record.reversedAt ?? undefined,
    createdAt: record.createdAt,
    updatedAt: record.updatedAt,
  };
}

export function getChequeAllocationKey(
  payment: Pick<InvoicePaymentRecord, 'paymentMethod' | 'batchReceiptNumber' | 'chequeNumber' | 'chequeDate' | 'bankName'>,
) {
  if (payment.paymentMethod !== 'CHEQUE' || !payment.batchReceiptNumber) return null;
  return JSON.stringify([payment.batchReceiptNumber, payment.chequeNumber, payment.chequeDate, payment.bankName]);
}
