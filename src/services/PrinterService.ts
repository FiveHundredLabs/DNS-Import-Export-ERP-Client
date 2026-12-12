import { encodeCode128, generateCode128SvgPath } from '../utils/code128';
import { Quotation } from '../types/quotation';
import { Payment } from '../types/payment';
import { POSTransaction } from '../types/pos';
import { PurchaseOrder } from '../types/purchasing';
import { SalesOrder } from '../types/order';
import { GRN } from '../types/inventory';
import { DeliveryNote } from '../types/deliveryNote';
import { pdfService, CostedPriceItemInfo } from './PdfService';

export interface ThermalReceiptData {
  title: string;
  receiptNumber: string;
  dateTime: string;
  customerName: string;
  amountPaid: number;
  paymentMethod: string;
  chequeNumber?: string;
  bankName?: string;
  cashierOrRepName: string;
  balanceDueRemaining?: number;
  invoiceAllocations?: Array<{ invoiceNumber: string; allocatedAmount: number }>;
  paperWidth?: '80mm' | '58mm';
}

export interface BarcodeStickerData {
  companyName?: string;
  productName: string;
  sku: string;
  unitId?: string;
  unitBarcode: string;
  serialNumber?: string;
  unitIndex?: number;
  totalUnits?: number;
  batchNumber?: string;
  poNumber?: string;
}

export interface IPrinterService {
  printThermalReceipt(data: ThermalReceiptData): Promise<boolean>;
  printPOSTransactionReceipt(tx: POSTransaction): Promise<boolean>;
  printQuotation(quotation: Quotation): Promise<boolean>;
  printPaymentReceipt(payment: Payment, remainingBalance?: number, paperWidth?: '80mm' | '58mm'): Promise<boolean>;
  printPurchaseOrder(purchaseOrder: PurchaseOrder): Promise<boolean>;
  printSalesOrder(order: SalesOrder): Promise<boolean>;
  printGRN(grn: GRN, pricingData?: CostedPriceItemInfo[]): Promise<boolean>;
  printDeliveryNote(note: DeliveryNote): Promise<boolean>;
  printBarcodeStickers(stickers: BarcodeStickerData[]): Promise<boolean>;
  isPrinterConnected(): Promise<boolean>;
}

export class ThermalPrinterService implements IPrinterService {
  /**
   * Prints unit-wise barcode stickers formatted strictly for 50mm x 30mm thermal label printers (203/300 DPI).
   * Spools each sticker onto an exact 50mm x 30mm continuous label roll without browser headers/footers.
   */
  async printBarcodeStickers(stickers: BarcodeStickerData[]): Promise<boolean> {
    if (typeof window === 'undefined' || !stickers || stickers.length === 0) return false;
    try {
      // 1. Prepare clean, isolated printing iframe
      let printFrame = document.getElementById('barcode-printer-iframe') as HTMLIFrameElement;
      if (!printFrame) {
        printFrame = document.createElement('iframe');
        printFrame.id = 'barcode-printer-iframe';
        printFrame.style.position = 'fixed';
        printFrame.style.right = '0';
        printFrame.style.bottom = '0';
        printFrame.style.width = '0';
        printFrame.style.height = '0';
        printFrame.style.border = '0';
        printFrame.style.visibility = 'hidden';
        document.body.appendChild(printFrame);
      }

      const html = this.buildBarcodeStickerHtml(stickers);

      const frameDoc = printFrame.contentWindow?.document || printFrame.contentDocument;
      if (frameDoc) {
        frameDoc.open();
        frameDoc.write(html);
        frameDoc.close();

        setTimeout(() => {
          printFrame.contentWindow?.focus();
          printFrame.contentWindow?.print();
        }, 250);
        return true;
      }

      // Fallback to window.open if iframe is blocked
      const printWindow = window.open('', '_blank', 'width=350,height=300');
      if (!printWindow) return false;
      printWindow.document.write(html);
      printWindow.document.close();
      printWindow.focus();
      setTimeout(() => {
        printWindow.print();
        printWindow.close();
      }, 300);
      return true;
    } catch (err) {
      console.error('Failed to print 50mm x 30mm barcode stickers:', err);
      return false;
    }
  }

  private buildBarcodeStickerHtml(stickers: BarcodeStickerData[]): string {
    const escapeHtml = (str: string = '') =>
      str.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

    const stickerElements = stickers
      .map((s) => {
        const hasSerial = Boolean(s.serialNumber && s.serialNumber.trim().length > 0);
        const barcodeHeight = hasSerial ? 26 : 32;
        const codeData = encodeCode128(s.unitBarcode, 10);
        const pathD = generateCode128SvgPath(codeData, barcodeHeight);

        const unitCaption =
          typeof s.unitIndex === 'number' && typeof s.totalUnits === 'number'
            ? `Unit ${s.unitIndex}/${s.totalUnits}`
            : typeof s.unitIndex === 'number'
            ? `Unit #${s.unitIndex}`
            : '';

        return `
          <div class="sticker-label">
            <div class="header">
              <span class="company">${escapeHtml(s.companyName || 'DNS Import & Export (Pvt) Ltd')}</span>
            </div>

            <div class="product-info">
              <div class="product-name" title="${escapeHtml(s.productName)}">${escapeHtml(s.productName)}</div>
              <div class="sku-row">
                <span>SKU: ${escapeHtml(s.sku)}</span>
                ${s.unitId ? `<span>&bull; ${escapeHtml(s.unitId)}</span>` : ''}
                ${s.batchNumber ? `<span>&bull; BATCH: ${escapeHtml(s.batchNumber)}</span>` : ''}
              </div>
            </div>

            <div class="barcode-box">
              <svg viewBox="0 0 ${codeData.totalModules} ${barcodeHeight}" class="barcode-svg" preserveAspectRatio="none">
                <path d="${pathD}" fill="#000000" shape-rendering="crispEdges" />
              </svg>
              <div class="barcode-number">${escapeHtml(s.unitBarcode)}</div>
              ${hasSerial ? `<div class="barcode-serial">SN: ${escapeHtml(s.serialNumber)}</div>` : ''}
            </div>

            ${
              !hasSerial && s.poNumber
                ? `<div class="footer-row"><span>PO: ${escapeHtml(s.poNumber)}</span><span>INTAKE OK</span></div>`
                : ''
            }
          </div>
        `;
      })
      .join('\n');

    return `
      <!DOCTYPE html>
      <html>
        <head>
          <meta charset="utf-8" />
          <title>DNS ERP - Barcode Labels (50mm x 30mm)</title>
          <style>
            @page {
              size: 50mm 30mm;
              margin: 0mm;
            }
            * {
              box-sizing: border-box;
              margin: 0;
              padding: 0;
              -webkit-print-color-adjust: exact;
              print-color-adjust: exact;
            }
            html, body {
              width: 50mm;
              margin: 0;
              padding: 0;
              background: #ffffff;
              font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
              color: #000000;
            }
            .sticker-label {
              width: 50mm;
              height: 30mm;
              max-width: 50mm;
              max-height: 30mm;
              padding: 1.2mm 2mm;
              box-sizing: border-box;
              background: #ffffff;
              color: #000000;
              display: flex;
              flex-direction: column;
              justify-content: space-between;
              align-items: center;
              text-align: center;
              overflow: hidden;
              page-break-after: always;
              break-after: page;
              page-break-inside: avoid;
              break-inside: avoid;
            }
            .sticker-label:last-child {
              page-break-after: auto;
              break-after: auto;
            }
            .header {
              width: 100%;
              display: flex;
              justify-content: center;
              align-items: center;
              border-bottom: 0.6pt solid #000000;
              padding-bottom: 0.3mm;
              line-height: 1;
            }
            .company {
              font-size: 5.6pt;
              font-weight: 900;
              letter-spacing: 0.2px;
              text-transform: uppercase;
              white-space: nowrap;
              overflow: hidden;
              text-overflow: ellipsis;
              text-align: center;
            }
            .product-info {
              width: 100%;
              margin-top: 0.3mm;
              line-height: 1.1;
              text-align: center;
            }
            .product-name {
              font-size: 7pt;
              font-weight: 800;
              white-space: nowrap;
              overflow: hidden;
              text-overflow: ellipsis;
              text-align: center;
            }
            .sku-row {
              font-family: monospace;
              font-size: 5.5pt;
              font-weight: 600;
              display: flex;
              align-items: center;
              justify-content: center;
              gap: 1.5mm;
              margin-top: 0.2mm;
              line-height: 1;
              text-align: center;
            }
            .barcode-box {
              width: 100%;
              display: flex;
              flex-direction: column;
              align-items: center;
              justify-content: center;
              margin: 0.3mm 0;
            }
            .barcode-svg {
              width: 95%;
              height: 8.5mm;
              display: block;
            }
            .barcode-number {
              font-family: 'Courier New', Courier, monospace;
              font-size: 6.5pt;
              font-weight: 800;
              letter-spacing: 0.8px;
              margin-top: 0.3mm;
              line-height: 1;
              text-align: center;
            }
            .barcode-serial {
              font-family: 'Courier New', Courier, monospace;
              font-size: 6.5pt;
              font-weight: 900;
              letter-spacing: 0.5px;
              margin-top: 0.3mm;
              line-height: 1;
              text-align: center;
            }
            .footer-row {
              width: 100%;
              border-top: 0.5pt dashed #555555;
              padding-top: 0.2mm;
              font-family: monospace;
              font-size: 5pt;
              display: flex;
              justify-content: space-between;
              color: #333333;
              line-height: 1;
            }
          </style>
        </head>
        <body>
          ${stickerElements}
        </body>
      </html>
    `;
  }

  async isPrinterConnected(): Promise<boolean> {
    return true; // Virtual / browser print driver available
  }

  async printThermalReceipt(data: ThermalReceiptData): Promise<boolean> {
    if (typeof window === 'undefined' || !window.open) return false;
    try {
      const printWindow = window.open('', '_blank', 'width=350,height=600');
      if (!printWindow || !printWindow.document) return false;

      const allocHtml =
        data.invoiceAllocations && data.invoiceAllocations.length > 0
          ? `
          <div class="divider"></div>
          <div class="bold" style="font-size: 11px;">INVOICE SETTLEMENTS:</div>
          ${data.invoiceAllocations
            .map(
              (a) =>
                `<div class="row" style="font-size: 11px;"><span>${a.invoiceNumber}</span><span>LKR ${a.allocatedAmount.toLocaleString()}</span></div>`
            )
            .join('')}
        `
          : '';

      const is58mm = data.paperWidth === '58mm';

      let barcodeHtml = '';
      try {
        const codeData = encodeCode128(data.receiptNumber || 'REC-0000', 8);
        const pathD = generateCode128SvgPath(codeData, 24);
        barcodeHtml = `
          <div style="text-align: center; margin-top: 8px;">
            <svg viewBox="0 0 ${codeData.totalModules} 24" style="height: 22px; width: auto; max-width: 180px; margin: 0 auto; display: block;">
              <path d="${pathD}" fill="#000" />
            </svg>
            <div style="font-size: 8px; letter-spacing: 2px; margin-top: 2px;">*${data.receiptNumber}*</div>
          </div>
        `;
      } catch {}

      const receiptHtml = `
        <!DOCTYPE html>
        <html>
          <head>
            <title>Receipt - ${data.receiptNumber}</title>
            <style>
              @page { margin: 0; size: ${is58mm ? '58mm' : '80mm'} auto; }
              body {
                font-family: 'Courier New', Courier, monospace;
                width: ${is58mm ? '200px' : '280px'};
                margin: 0 auto;
                padding: ${is58mm ? '6px' : '10px'};
                font-size: ${is58mm ? '10px' : '12px'};
                color: #000;
                word-break: break-word;
              }
              .center { text-align: center; }
              .divider { border-top: 1px dashed #000; margin: 6px 0; }
              .row { display: flex; justify-content: space-between; margin: 2px 0; gap: 4px; }
              .bold { font-weight: bold; }
            </style>
          </head>
          <body>
            <div class="center bold" style="font-size: 14px;">DNS IMPORT & EXPORT (PVT) LTD</div>
            <div class="center">Colombo 11, Sri Lanka</div>
            <div class="center">Tel: +94 11 234 5678</div>
            <div class="center" style="font-size: 10px;">VAT Reg: 109847291-7000</div>
            <div class="divider"></div>
            <div class="center bold">${data.title}</div>
            <div class="row"><span>Rcpt No:</span><span>${data.receiptNumber}</span></div>
            <div class="row"><span>Date:</span><span>${data.dateTime}</span></div>
            <div class="row"><span>Customer:</span><span>${data.customerName}</span></div>
            <div class="row"><span>Officer:</span><span>${data.cashierOrRepName}</span></div>
            <div class="divider"></div>
            <div class="row bold"><span>Payment Method:</span><span>${data.paymentMethod}</span></div>
            ${data.chequeNumber ? `<div class="row"><span>Cheque No:</span><span>${data.chequeNumber}</span></div>` : ''}
            ${data.bankName ? `<div class="row"><span>Bank:</span><span>${data.bankName}</span></div>` : ''}
            <div class="row bold" style="font-size: 14px; margin-top: 6px;">
              <span>AMOUNT PAID:</span>
              <span>LKR ${data.amountPaid.toLocaleString()}</span>
            </div>
            ${allocHtml}
            ${
              data.balanceDueRemaining !== undefined
                ? `
              <div class="divider"></div>
              <div class="row bold"><span>Remaining Balance:</span><span>LKR ${data.balanceDueRemaining.toLocaleString()}</span></div>
            `
                : ''
            }
            <div class="divider"></div>
            <div class="center bold" style="font-size: 10px; margin-top: 4px;">Thank you for your business!</div>
            <script>
              window.onload = function() {
                window.print();
              };
            </script>
          </body>
        </html>
      `;

      printWindow.document.write(receiptHtml);
      printWindow.document.close();
      return true;
    } catch {
      return false;
    }
  }

  async printPaymentReceipt(payment: Payment, remainingBalance?: number, paperWidth: '80mm' | '58mm' = '80mm'): Promise<boolean> {
    return this.printThermalReceipt({
      title: payment.status === 'APPROVED' ? 'OFFICIAL RECEIPT' : 'COLLECTION ACKNOWLEDGEMENT',
      receiptNumber: payment.receiptNumber,
      dateTime: new Date(payment.collectedAt).toLocaleString(),
      customerName: payment.customerName,
      amountPaid: payment.amount,
      paymentMethod: payment.paymentMethod,
      chequeNumber: payment.chequeNumber,
      bankName: payment.bankName,
      cashierOrRepName: payment.salesRepName,
      balanceDueRemaining: remainingBalance,
      invoiceAllocations: payment.invoiceAllocations,
      paperWidth,
    });
  }

  async printPOSTransactionReceipt(tx: POSTransaction): Promise<boolean> {
    if (typeof window === 'undefined' || !window.open) return false;
    try {
      const printWindow = window.open('', '_blank', 'width=350,height=600');
      if (!printWindow || !printWindow.document) return false;

      const itemRows = tx.items
        .map(
          (it) => `
          <div style="margin-bottom: 4px;">
            <div class="row bold">
              <span>${it.productNameSnapshot}</span>
            </div>
            <div class="row" style="font-size: 11px; color: #333;">
              <span>${it.quantity} x LKR ${it.unitPriceSnapshot.toLocaleString()}${it.discountPercentage > 0 ? ` (-${it.discountPercentage}%)` : ''}</span>
              <span>LKR ${it.lineTotal.toLocaleString()}</span>
            </div>
          </div>
        `
        )
        .join('');

      const receiptHtml = `
        <!DOCTYPE html>
        <html>
          <head>
            <title>POS Receipt - ${tx.receiptNumber}</title>
            <style>
              @page { margin: 0; size: 80mm auto; }
              body {
                font-family: 'Courier New', Courier, monospace;
                width: 280px;
                margin: 0 auto;
                padding: 10px;
                font-size: 12px;
                color: #000;
              }
              .center { text-align: center; }
              .divider { border-top: 1px dashed #000; margin: 8px 0; }
              .row { display: flex; justify-content: space-between; margin: 3px 0; }
              .bold { font-weight: bold; }
            </style>
          </head>
          <body>
            <div class="center bold" style="font-size: 14px;">DNS IMPORT & EXPORT (PVT) LTD</div>
            <div class="center">Showroom Sales Outlet</div>
            <div class="center">142 First Cross Street, Colombo 11</div>
            <div class="center">Tel: +94 11 234 5678</div>
            <div class="center" style="font-size: 10px;">VAT Reg: 109847291-7000</div>
            <div class="divider"></div>
            <div class="center bold">SHOWROOM SALES RECEIPT</div>
            <div class="row"><span>Receipt No:</span><span>${tx.receiptNumber}</span></div>
            <div class="row"><span>Date:</span><span>${new Date(tx.createdAt).toLocaleString()}</span></div>
            <div class="row"><span>Cashier:</span><span>${tx.cashierName}</span></div>
            <div class="row"><span>Customer:</span><span>${tx.customerName || 'Walk-in Retail Customer'}</span></div>
            <div class="divider"></div>
            <div class="bold" style="margin-bottom: 4px;">ITEMS:</div>
            ${itemRows}
            <div class="divider"></div>
            <div class="row"><span>Subtotal:</span><span>LKR ${tx.subtotal.toLocaleString()}</span></div>
            ${tx.discountTotal > 0 ? `<div class="row"><span>Discount:</span><span>- LKR ${tx.discountTotal.toLocaleString()}</span></div>` : ''}
            ${tx.taxTotal > 0 ? `<div class="row"><span>VAT (18%):</span><span>LKR ${tx.taxTotal.toLocaleString()}</span></div>` : ''}
            <div class="row bold" style="font-size: 14px; margin-top: 4px;">
              <span>TOTAL:</span>
              <span>LKR ${tx.totalAmount.toLocaleString()}</span>
            </div>
            <div class="divider"></div>
            <div class="row"><span>Payment Method:</span><span class="bold">${tx.paymentMethod}</span></div>
            ${tx.cashTendered !== undefined ? `<div class="row"><span>Cash Tendered:</span><span>LKR ${tx.cashTendered.toLocaleString()}</span></div>` : ''}
            ${tx.changeGiven !== undefined ? `<div class="row bold"><span>Change Given:</span><span>LKR ${tx.changeGiven.toLocaleString()}</span></div>` : ''}
            ${tx.chequeDetails ? `<div class="row"><span>Cheque No:</span><span>${tx.chequeDetails.chequeNumber} (${tx.chequeDetails.bankName})</span></div>` : ''}
            <div class="divider"></div>
            <div class="center" style="font-size: 11px;">Warranty valid with this receipt.</div>
            <div class="center" style="font-size: 11px; margin-top: 2px;">Thank you for shopping at DNS!</div>
            <script>
              window.onload = function() {
                window.print();
              };
            </script>
          </body>
        </html>
      `;

      printWindow.document.write(receiptHtml);
      printWindow.document.close();
      return true;
    } catch {
      return false;
    }
  }

  async printQuotation(quotation: Quotation): Promise<boolean> {
    if (typeof window === 'undefined' || !window.open) return false;
    try {
      const printWindow = window.open('', '_blank', 'width=850,height=1100');
      if (!printWindow || !printWindow.document) return false;

    const itemRows = quotation.items
      .map(
        (it, idx) => `
        <tr>
          <td style="padding: 8px; border: 1px solid #e2e8f0; text-align: center;">${idx + 1}</td>
          <td style="padding: 8px; border: 1px solid #e2e8f0;">
            <strong>${it.productNameSnapshot}</strong><br/>
            <span style="font-size: 11px; color: #64748b;">SKU: ${it.skuSnapshot}</span>
          </td>
          <td style="padding: 8px; border: 1px solid #e2e8f0; text-align: center;">${it.quantity} ${it.uomSnapshot || 'pcs'}</td>
          <td style="padding: 8px; border: 1px solid #e2e8f0; text-align: right;">LKR ${it.unitPriceSnapshot.toLocaleString()}</td>
          <td style="padding: 8px; border: 1px solid #e2e8f0; text-align: right;">${it.discountPercentage}%</td>
          <td style="padding: 8px; border: 1px solid #e2e8f0; text-align: right; font-weight: bold;">LKR ${it.lineTotal.toLocaleString()}</td>
        </tr>
      `
      )
      .join('');

    const quotationHtml = `
      <!DOCTYPE html>
      <html>
        <head>
          <title>Quotation - ${quotation.quotationNumber}</title>
          <style>
            body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Arial, sans-serif; padding: 24px; color: #1e293b; font-size: 13px; }
            .header { display: flex; justify-content: space-between; border-bottom: 2px solid #1e3a8a; padding-bottom: 16px; margin-bottom: 20px; }
            .company { font-size: 20px; font-weight: bold; color: #1e3a8a; }
            .meta-table { width: 100%; border-collapse: collapse; margin-bottom: 20px; }
            .meta-table td { vertical-align: top; padding: 4px 8px; }
            .items-table { width: 100%; border-collapse: collapse; margin-bottom: 20px; }
            .items-table th { background: #f8fafc; border: 1px solid #cbd5e1; padding: 8px; text-align: left; font-size: 11px; text-transform: uppercase; }
            .totals { width: 320px; margin-left: auto; border-collapse: collapse; }
            .totals td { padding: 6px 12px; }
            .grand-total { font-weight: bold; font-size: 15px; border-top: 2px solid #1e3a8a; color: #1e3a8a; }
            .footer-notes { margin-top: 30px; font-size: 11px; color: #64748b; border-top: 1px solid #e2e8f0; padding-top: 12px; }
            .signature-row { display: flex; justify-content: space-between; margin-top: 50px; }
            .signature-line { width: 180px; border-top: 1px dashed #94a3b8; text-align: center; padding-top: 6px; font-size: 11px; }
          </style>
        </head>
        <body>
          <div class="header">
            <div>
              <div class="company">DNS IMPORT & EXPORT (PVT) LTD</div>
              <div style="font-size: 12px; color: #64748b;">Authorized Electrical & Automation Distributor</div>
              <div style="font-size: 11px; color: #64748b;">Colombo 11, Sri Lanka | VAT: 109847291-7000</div>
            </div>
            <div style="text-align: right;">
              <h2 style="margin: 0; color: #0f172a; font-size: 22px;">QUOTATION</h2>
              <div style="font-family: monospace; font-weight: bold; color: #4338ca; font-size: 15px;">${quotation.quotationNumber}</div>
              <div style="font-size: 11px; color: #64748b; margin-top: 4px;">Valid Until: ${quotation.validUntil}</div>
            </div>
          </div>

          <table class="meta-table">
            <tr>
              <td style="width: 50%;">
                <div style="font-size: 11px; color: #64748b; font-weight: bold; text-transform: uppercase;">Customer:</div>
                <div style="font-size: 14px; font-weight: bold;">${quotation.customerNameSnapshot}</div>
                <div style="font-size: 11px; color: #64748b;">Code: ${quotation.customerCodeSnapshot}</div>
                <div>${quotation.customerAddressSnapshot || ''}</div>
                <div>Tel: ${quotation.customerPhoneSnapshot}</div>
              </td>
              <td style="width: 50%; text-align: right;">
                <div style="font-size: 11px; color: #64748b; font-weight: bold; text-transform: uppercase;">Sales Representative:</div>
                <div style="font-size: 13px; font-weight: bold;">${quotation.salesRepNameSnapshot}</div>
                <div style="font-size: 11px; color: #64748b;">DNS Commercial Division</div>
                <div style="font-size: 11px; color: #64748b; margin-top: 6px;">Date: ${new Date(quotation.createdAt).toLocaleDateString()}</div>
              </td>
            </tr>
          </table>

          <table class="items-table">
            <thead>
              <tr>
                <th style="width: 40px; text-align: center;">#</th>
                <th>Item & Description</th>
                <th style="width: 80px; text-align: center;">Qty</th>
                <th style="width: 110px; text-align: right;">Unit Price</th>
                <th style="width: 80px; text-align: right;">Disc %</th>
                <th style="width: 120px; text-align: right;">Line Total</th>
              </tr>
            </thead>
            <tbody>
              ${itemRows}
            </tbody>
          </table>

          <table class="totals">
            <tr>
              <td style="color: #64748b;">Subtotal:</td>
              <td style="text-align: right;">LKR ${quotation.subtotal.toLocaleString()}</td>
            </tr>
            <tr>
              <td style="color: #64748b;">Discount:</td>
              <td style="text-align: right; color: #16a34a;">- LKR ${quotation.discountAmount.toLocaleString()}</td>
            </tr>
            <tr>
              <td style="color: #64748b;">${quotation.taxEnabled !== false && quotation.taxAmount > 0 ? `VAT (${quotation.taxRatePercentage ?? 18}%):` : 'Tax:'}</td>
              <td style="text-align: right; font-weight: 600;">LKR ${quotation.taxAmount.toLocaleString()}</td>
            </tr>
            <tr class="grand-total">
              <td>Grand Total:</td>
              <td style="text-align: right;">LKR ${quotation.totalAmount.toLocaleString()}</td>
            </tr>
          </table>

          <div class="footer-notes">
            <strong>Terms & Conditions:</strong>
            <p style="margin: 4px 0;">${quotation.termsAndConditions || 'Payment within agreed credit period. Prices valid until specified validity date.'}</p>
            ${quotation.notes ? `<p style="margin: 4px 0;"><strong>Remarks:</strong> ${quotation.notes}</p>` : ''}
          </div>

          <div class="signature-row">
            <div class="signature-line">Prepared By (Sales Rep)</div>
            <div class="signature-line">Authorized Signature</div>
            <div class="signature-line">Customer Acceptance</div>
          </div>

          <script>
            window.onload = function() {
              window.print();
            };
          </script>
        </body>
      </html>
    `;

    printWindow.document.write(quotationHtml);
    printWindow.document.close();
    return true;
  } catch {
    return false;
  }
}

  async printPurchaseOrder(purchaseOrder: PurchaseOrder): Promise<boolean> {
    if (typeof window === 'undefined' || !window.open) return false;
    try {
      const html = pdfService.generatePurchaseOrderHtml(purchaseOrder);
      const printWindow = window.open('', '_blank', 'width=850,height=1100');
      if (!printWindow || !printWindow.document) return false;
      printWindow.document.write(html);
      printWindow.document.close();
      return true;
    } catch {
      return false;
    }
  }

  async printSalesOrder(order: SalesOrder): Promise<boolean> {
    if (typeof window === 'undefined') return false;
    try {
      await pdfService.printSalesOrder(order);
      return true;
    } catch {
      return false;
    }
  }

  async printGRN(grn: GRN, pricingData?: CostedPriceItemInfo[]): Promise<boolean> {
    if (typeof window === 'undefined') return false;
    try {
      await pdfService.printGrn(grn, pricingData);
      return true;
    } catch {
      return false;
    }
  }

  async printDeliveryNote(note: DeliveryNote): Promise<boolean> {
    if (typeof window === 'undefined') return false;
    try {
      await pdfService.printDeliveryNote(note);
      return true;
    } catch {
      return false;
    }
  }
}

export const printerService = new ThermalPrinterService();
