import { documentTable, downloadExportFile, type ExportDocument } from './documentExport';
import { buildPdf } from './documentExport/pdf';
import { printerService } from './PrinterService';
import { whatsAppService } from './WhatsAppService';

export interface CollectionReceiptLine {
  invoiceId: string;
  invoiceNumber: string;
  paymentNumber: string;
  paymentMethod: 'CASH' | 'BANK_TRANSFER' | 'CHEQUE';
  amount: number;
  referenceNumber?: string | null;
  transferDate?: string | null;
  chequeNumber?: string | null;
  chequeDate?: string | null;
}

export interface CollectionReceiptPayload {
  receiptNumber: string;
  collectionDate: string;
  customerName: string;
  customerCode?: string | null;
  customerPhone?: string | null;
  customerWhatsapp?: string | null;
  collectorName: string;
  totalAmount: number;
  remainingCustomerBalance?: number;
  lines: CollectionReceiptLine[];
}

function formatMethodLabel(method: string): string {
  if (method === 'BANK_TRANSFER') return 'Bank Transfer';
  if (method === 'CHEQUE') return 'Cheque';
  return 'Cash';
}

function formatReferenceDetail(line: CollectionReceiptLine): string {
  if (line.paymentMethod === 'BANK_TRANSFER') {
    const ref = line.referenceNumber || '-';
    const dt = line.transferDate ? new Date(line.transferDate).toLocaleDateString('en-GB') : '';
    return dt ? `Ref: ${ref} (${dt})` : `Ref: ${ref}`;
  }
  if (line.paymentMethod === 'CHEQUE') {
    const chq = line.chequeNumber || '-';
    const dt = line.chequeDate ? new Date(line.chequeDate).toLocaleDateString('en-GB') : '';
    return dt ? `Chq: ${chq} (${dt})` : `Chq: ${chq}`;
  }
  return 'Cash';
}

export function collectionReceiptDocument(receipt: CollectionReceiptPayload): ExportDocument {
  return {
    title: 'Collection Receipt', filename: `Receipt_${receipt.receiptNumber.replace(/[^A-Za-z0-9_-]/g, '_')}`,
    details: [
      ['Receipt', receipt.receiptNumber], ['Collection date', receipt.collectionDate.slice(0, 10)],
      ['Customer', receipt.customerName], ['Customer code', receipt.customerCode], ['Collector', receipt.collectorName],
    ],
    tables: [
      documentTable('Payment Allocations', receipt.lines, [
        { label: 'Invoice', value: (row) => row.invoiceNumber,
          pdf: { label: 'Invoice / Payment', width: 2, value: (row) => [row.invoiceNumber, row.paymentNumber].filter(Boolean).join('\n') } },
        { label: 'Payment', value: (row) => row.paymentNumber, pdf: false },
        { label: 'Method', value: (row) => row.paymentMethod.replace(/_/g, ' '),
          pdf: { width: 1.3, value: (row) => formatMethodLabel(row.paymentMethod) } },
        { label: 'Reference / Cheque', value: (row) => row.referenceNumber || row.chequeNumber, width: 1.5,
          pdf: { label: 'Reference / Value date', width: 2,
            value: (row) => [row.referenceNumber || row.chequeNumber, (row.chequeDate || row.transferDate)?.slice(0, 10)].filter(Boolean).join('\n') } },
        { label: 'Value date', value: (row) => (row.chequeDate || row.transferDate)?.slice(0, 10), pdf: false },
        { label: 'Amount (LKR)', value: (row) => row.amount, format: 'amount' },
      ]),
      { ...documentTable('Receipt Totals', [
        ['Collected', receipt.totalAmount],
        ...(receipt.remainingCustomerBalance != null ? [['Remaining balance', receipt.remainingCustomerBalance] as const] : []),
      ], [
        { label: 'Measure', value: ([label]) => label, width: 3 },
        { label: 'Amount (LKR)', value: ([, amount]) => amount, format: 'amount' },
      ]), emphasizeRows: [0] },
    ],
  };
}

export function buildCollectionReceiptPdf(data: CollectionReceiptPayload): {
  blob: Blob;
  fileName: string;
} {
  const report = collectionReceiptDocument(data);
  return { blob: buildPdf(report).output('blob'), fileName: `${report.filename}.pdf` };
}

export function downloadCollectionReceiptPdf(data: CollectionReceiptPayload): string {
  const { blob, fileName } = buildCollectionReceiptPdf(data);
  downloadExportFile(blob, fileName);
  return fileName;
}

export async function printCollectionThermalReceipt(
  data: CollectionReceiptPayload,
): Promise<boolean> {
  const uniqueMethods = Array.from(new Set(data.lines.map((l) => formatMethodLabel(l.paymentMethod))));
  const firstCheque = data.lines.find((l) => l.chequeNumber);
  return printerService.printThermalReceipt({
    title: 'COLLECTION ACKNOWLEDGEMENT',
    receiptNumber: data.receiptNumber,
    dateTime: new Date(data.collectionDate).toLocaleString('en-GB'),
    customerName: data.customerWhatsapp
      ? `${data.customerName} (WA: ${data.customerWhatsapp})`
      : data.customerName,
    amountPaid: data.totalAmount,
    paymentMethod: uniqueMethods.join(' / '),
    chequeNumber: firstCheque?.chequeNumber ?? undefined,
    cashierOrRepName: data.collectorName,
    balanceDueRemaining: data.remainingCustomerBalance,
    invoiceAllocations: data.lines.map((l) => ({
      invoiceNumber: `${l.invoiceNumber} (${formatMethodLabel(l.paymentMethod)})`,
      allocatedAmount: l.amount,
    })),
    paperWidth: '80mm',
  });
}

export async function shareCollectionReceiptOnWhatsApp(
  data: CollectionReceiptPayload,
): Promise<'shared_file' | 'opened_chat'> {
  const phone = (data.customerWhatsapp || data.customerPhone || '').trim();
  const linesText = data.lines
    .map(
      (l) =>
        `• ${l.invoiceNumber} (${formatMethodLabel(l.paymentMethod)} — ${formatReferenceDetail(l)}): LKR ${l.amount.toLocaleString('en-LK', { minimumFractionDigits: 2 })}`,
    )
    .join('\n');

  const summaryMessage = [
    `*DNS IMPORT & EXPORT (PVT) LTD*`,
    `*Payment Collection Receipt: ${data.receiptNumber}*`,
    `*Customer:* ${data.customerName}`,
    `*Date:* ${new Date(data.collectionDate).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' })}`,
    `*Collected By:* ${data.collectorName}`,
    ``,
    `*Invoice Breakdown:*`,
    linesText,
    ``,
    `*TOTAL COLLECTED:* LKR ${data.totalAmount.toLocaleString('en-LK', { minimumFractionDigits: 2 })}`,
    data.remainingCustomerBalance !== undefined
      ? `*Remaining Balance:* LKR ${data.remainingCustomerBalance.toLocaleString('en-LK', { minimumFractionDigits: 2 })}`
      : null,
    ``,
    `Thank you for your prompt payment!`,
  ]
    .filter((v) => v !== null)
    .join('\n');

  const { blob, fileName } = buildCollectionReceiptPdf(data);
  const pdfFile = new File([blob], fileName, { type: 'application/pdf' });

  // Mobile Web Share API Level 2: share actual PDF binary directly to WhatsApp if supported
  if (
    typeof navigator !== 'undefined' &&
    typeof navigator.canShare === 'function' &&
    navigator.canShare({ files: [pdfFile] }) &&
    typeof navigator.share === 'function'
  ) {
    try {
      await navigator.share({
        title: `Payment Receipt ${data.receiptNumber}`,
        text: summaryMessage,
        files: [pdfFile],
      });
      return 'shared_file';
    } catch {
      // Fall through to PDF download + wa.me chat link if user cancels or OS rejects
    }
  }

  // Desktop / Fallback: Download PDF + open customer's WhatsApp chat pre-filled with receipt summary
  downloadExportFile(blob, fileName);
  if (phone) {
    whatsAppService.openChat(phone, summaryMessage);
  }
  return 'opened_chat';
}
