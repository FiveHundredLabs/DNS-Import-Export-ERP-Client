import { jsPDF } from 'jspdf';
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

export function buildCollectionReceiptPdf(data: CollectionReceiptPayload): {
  blob: Blob;
  fileName: string;
} {
  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  let y = 18;

  // Header
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(16);
  doc.setTextColor(15, 23, 42);
  doc.text('DNS IMPORT & EXPORT (PVT) LTD', 14, y);

  doc.setFontSize(14);
  doc.setTextColor(30, 58, 138);
  doc.text('PAYMENT RECEIPT', pageWidth - 14, y, { align: 'right' });

  y += 6;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(71, 85, 105);
  doc.text('142 First Cross Street, Colombo 11, Sri Lanka | Tel: +94 11 234 5678', 14, y);
  doc.setFont('courier', 'bold');
  doc.text(data.receiptNumber, pageWidth - 14, y, { align: 'right' });

  y += 4;
  doc.setFont('helvetica', 'normal');
  doc.text('VAT Reg: 109847291-7000', 14, y);
  doc.text(
    `Date: ${new Date(data.collectionDate).toLocaleString('en-GB', {
      dateStyle: 'medium',
      timeStyle: 'short',
    })}`,
    pageWidth - 14,
    y,
    { align: 'right' },
  );

  y += 5;
  doc.setDrawColor(30, 58, 138);
  doc.setLineWidth(0.6);
  doc.line(14, y, pageWidth - 14, y);

  // Customer & Collector Info Box
  y += 8;
  doc.setFillColor(248, 250, 252);
  doc.roundedRect(14, y, pageWidth - 28, 28, 2, 2, 'F');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(100, 116, 139);
  doc.text('RECEIVED FROM (CUSTOMER)', 18, y + 6);
  doc.text('COLLECTED BY', pageWidth / 2 + 6, y + 6);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(15, 23, 42);
  doc.text(data.customerName, 18, y + 12);
  doc.text(data.collectorName, pageWidth / 2 + 6, y + 12);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(71, 85, 105);
  const custSub = [
    data.customerCode ? `Code: ${data.customerCode}` : null,
    data.customerPhone ? `Tel: ${data.customerPhone}` : null,
  ]
    .filter(Boolean)
    .join(' | ');
  if (custSub) doc.text(custSub, 18, y + 18);
  if (data.customerWhatsapp) {
    doc.text(`WhatsApp: ${data.customerWhatsapp}`, 18, y + 23);
  }
  doc.text('Status: Pending Finance Verification', pageWidth / 2 + 6, y + 18);

  y += 36;

  // Table Header
  doc.setFillColor(241, 245, 249);
  doc.rect(14, y, pageWidth - 28, 8, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(30, 41, 59);
  doc.text('INVOICE NO', 17, y + 5.5);
  doc.text('PAYMENT REF', 55, y + 5.5);
  doc.text('METHOD & DETAILS', 95, y + 5.5);
  doc.text('AMOUNT (LKR)', pageWidth - 17, y + 5.5, { align: 'right' });

  y += 10;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);

  for (const line of data.lines) {
    if (y > 265) {
      doc.addPage();
      y = 20;
    }
    doc.setTextColor(15, 23, 42);
    doc.setFont('helvetica', 'bold');
    doc.text(line.invoiceNumber, 17, y + 4);

    doc.setFont('courier', 'normal');
    doc.setFontSize(8.5);
    doc.text(line.paymentNumber, 55, y + 4);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.text(`${formatMethodLabel(line.paymentMethod)} — ${formatReferenceDetail(line)}`, 95, y + 4, {
      maxWidth: 65,
    });

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.text(
      line.amount.toLocaleString('en-LK', { minimumFractionDigits: 2, maximumFractionDigits: 2 }),
      pageWidth - 17,
      y + 4,
      { align: 'right' },
    );

    y += 9;
    doc.setDrawColor(226, 232, 240);
    doc.setLineWidth(0.2);
    doc.line(14, y, pageWidth - 14, y);
  }

  // Totals
  y += 8;
  doc.setFillColor(15, 23, 42);
  doc.roundedRect(pageWidth - 94, y, 80, 12, 1.5, 1.5, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(255, 255, 255);
  doc.text('TOTAL COLLECTED:', pageWidth - 90, y + 7.5);
  doc.text(
    `LKR ${data.totalAmount.toLocaleString('en-LK', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })}`,
    pageWidth - 18,
    y + 7.5,
    { align: 'right' },
  );

  if (data.remainingCustomerBalance !== undefined) {
    y += 17;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.setTextColor(71, 85, 105);
    doc.text('Remaining Customer Outstanding:', pageWidth - 90, y);
    doc.setTextColor(15, 23, 42);
    doc.text(
      `LKR ${data.remainingCustomerBalance.toLocaleString('en-LK', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      })}`,
      pageWidth - 18,
      y,
      { align: 'right' },
    );
  }

  y += 18;
  doc.setFont('helvetica', 'italic');
  doc.setFontSize(8.5);
  doc.setTextColor(100, 116, 139);
  doc.text(
    'This is a system-generated collection receipt. Subject to Finance verification.',
    pageWidth / 2,
    y,
    { align: 'center' },
  );

  const blob = doc.output('blob');
  const fileName = `Receipt_${data.receiptNumber.replace(/[^A-Za-z0-9_-]/g, '_')}.pdf`;
  return { blob, fileName };
}

export function downloadCollectionReceiptPdf(data: CollectionReceiptPayload): string {
  const { blob, fileName } = buildCollectionReceiptPdf(data);
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 5000);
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
  downloadCollectionReceiptPdf(data);
  if (phone) {
    whatsAppService.openChat(phone, summaryMessage);
  }
  return 'opened_chat';
}
