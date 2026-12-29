import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useParams } from 'react-router-dom';
import axios from 'axios';
import { AlertCircle, Download, FileText, Loader2, Printer } from 'lucide-react';
import { toast } from 'sonner';
import { publicDocumentsApi } from '../../api/public-documents/public-documents.api';
import type {
  PublicCompanyDetails,
  PublicCustomerStatementPayload,
  PublicDocumentResponse,
  PublicInvoicePayload,
  PublicPaymentReceiptPayload,
  PublicPurchaseOrderPayload,
  PublicQuotationPayload,
} from '../../api/public-documents/public-documents.types';
import type { InvoiceDocumentData } from '../../api/invoices/invoices.types';
import type { QuotationDocumentData } from '../../api/quotations/quotations.types';
import type { PurchaseOrder, PurchaseOrderStatus } from '../../types/purchasing';
import type { QuotationStatus } from '../../types/quotation';
import { InvoicePrintDocument } from '../invoices/InvoicePrintDocument';
import { StandardPurchaseOrderTemplate } from '../purchasing/components/StandardPurchaseOrderTemplate';
import { QuotationPrintDocument } from '../quotations/QuotationPrintDocument';
import { formatCurrency, formatDate } from '../../utils/formatters';
import { Button } from '../../components/ui/button';

const PUBLIC_COMPANY_NAME = 'DNS Import & Export (Pvt) Ltd';
const PUBLIC_FOOTER_CREDIT = 'Designed and Maintained by FiveHundred Labs (Pvt) Ltd';

const DOC_TYPE_LABELS: Record<PublicDocumentResponse['documentType'], string> = {
  SALES_INVOICE: 'Sales Invoice',
  PROFORMA_INVOICE: 'Proforma Invoice',
  PURCHASE_ORDER: 'Purchase Order',
  PAYMENT_RECEIPT: 'Payment Collection Receipt',
  QUOTATION: 'Quotation',
  CUSTOMER_STATEMENT: 'Customer Account Statement',
};

const DOC_FILE_PREFIX: Record<PublicDocumentResponse['documentType'], string> = {
  SALES_INVOICE: 'Invoice',
  PROFORMA_INVOICE: 'Proforma',
  PURCHASE_ORDER: 'PurchaseOrder',
  PAYMENT_RECEIPT: 'Receipt',
  QUOTATION: 'Quotation',
  CUSTOMER_STATEMENT: 'Statement',
};

function sanitizeFilename(value: string): string {
  return value.replace(/[^A-Za-z0-9_-]/g, '_');
}

function normalizePublicCompany(company: PublicCompanyDetails): PublicCompanyDetails {
  const name = /^dns\s+import\s*&\s*export/i.test(company.name.trim())
    ? PUBLIC_COMPANY_NAME
    : company.name;
  const address = company.address
    ? company.address.replace(/,\s*Pannipitiya,\s*Pannipitiya,/i, ', Pannipitiya,')
    : '';
  return {
    ...company,
    name,
    address,
    logoUrl: company.logoUrl || `${import.meta.env.BASE_URL}logo.png`,
  };
}

function mapPublicInvoiceToPrintData(
  company: PublicCompanyDetails,
  doc: PublicInvoicePayload,
): InvoiceDocumentData {
  return {
    company,
    invoice: {
      invoiceNumber: doc.invoiceNumber,
      invoiceDate: doc.invoiceDate,
      customerName: doc.customerName,
      customerPhone: doc.customerPhone,
      customerCode: doc.customerCode,
      billingAddress: doc.billingAddress,
      orderNumber: doc.orderNumber,
      dueDate: doc.dueDate ?? undefined,
      poNumber: doc.poNumber,
      terms: doc.terms,
      representative: doc.representative || '',
      shipDate: doc.shipDate,
      shippingAddress: doc.shippingAddress,
      deliveryNoteNumber: doc.deliveryNoteNumber,
      notes: doc.notes,
      financials: {
        subTotal: doc.financials.subTotal,
        discountTotal: doc.financials.discountTotal,
        totalAmount: doc.financials.totalAmount,
      },
      items: doc.items.map((item) => ({
        id: `${item.lineNo}-${item.productCode}`,
        productName: item.productName,
        productCode: item.productCode,
        uom: item.uom,
        qty: item.qty,
        unitPrice: item.unitPrice,
        discountPercentage: item.discountPercentage,
        lineTotal: item.lineTotal,
      })),
    },
  };
}

function mapPublicPoToTemplate(doc: PublicPurchaseOrderPayload): PurchaseOrder {
  const formattedAddress =
    doc.supplier.address?.trim() ||
    [doc.supplier.city?.trim(), doc.supplier.country?.trim()].filter(Boolean).join(', ') ||
    undefined;

  return {
    id: doc.poNumber,
    createdAt: doc.createdAt || doc.orderDate,
    updatedAt: doc.approvedAt || doc.orderDate,
    poNumber: doc.poNumber,
    supplierId: doc.supplier.supplierCode || doc.supplier.name,
    supplierName: doc.supplier.name,
    supplierCode: doc.supplier.supplierCode || '',
    supplierContactPerson: doc.supplier.contactPerson ?? undefined,
    supplierEmail: doc.supplier.email ?? undefined,
    supplierPhone: doc.supplier.phone ?? undefined,
    supplierWhatsappNumber: doc.supplier.whatsappNumber ?? undefined,
    supplierAddress: formattedAddress,
    supplierCity: doc.supplier.city ?? undefined,
    supplierCountry: doc.supplier.country ?? undefined,
    orderDate: doc.orderDate,
    expectedDeliveryDate: doc.expectedDeliveryDate || '',
    paymentTerms: doc.paymentTerms || 'As agreed',
    currency: doc.currency || 'LKR',
    status: doc.status as PurchaseOrderStatus,
    items: doc.items.map((item) => ({
      id: `${item.lineNo}-${item.productCode}`,
      productId: item.productCode,
      productCode: item.productCode,
      productName: item.productName,
      quantity: item.quantity,
      unitPrice: Number(item.unitPrice),
      discountPercent: 0,
      discountAmount: Number(item.discountAmount),
      taxRate: 0,
      taxAmount: 0,
      total: Number(item.lineTotal),
      notes: item.notes ?? undefined,
    })),
    subtotal: Number(doc.financials.subtotal),
    totalDiscount: Number(doc.financials.totalDiscount),
    taxTotal: 0,
    shippingCharges: 0,
    otherCharges: 0,
    grandTotal: Number(doc.financials.grandTotal),
    notes: doc.note ?? undefined,
    deliveryInstructions: doc.deliveryInstructions ?? undefined,
    createdBy: doc.createdByName || '',
    createdByName: doc.createdByName || '',
    approvedByName: doc.approvedByName ?? undefined,
    approvedAt: doc.approvedAt ?? undefined,
  };
}

function mapPublicQuotationToPrintData(
  company: PublicCompanyDetails,
  doc: PublicQuotationPayload,
): QuotationDocumentData {
  return {
    company,
    quotation: {
      id: doc.quotationNumber,
      quotationNumber: doc.quotationNumber,
      customerId: doc.customerCode || doc.customerName,
      customerCodeSnapshot: doc.customerCode || '',
      customerNameSnapshot: doc.customerName,
      customerPhoneSnapshot: doc.customerPhone || '',
      customerAddressSnapshot: doc.customerAddress ?? undefined,
      salesRepId: doc.representative || '',
      salesRepNameSnapshot: doc.representative || '',
      items: doc.items.map((item) => ({
        id: `${item.lineNo}-${item.productCode}`,
        productId: item.productCode,
        skuSnapshot: item.productCode,
        productNameSnapshot: item.productName,
        uomSnapshot: item.uom,
        unitPriceSnapshot: Number(item.unitPrice),
        quantity: item.qty,
        discountPercentage: Number(item.discountPercentage),
        discountAmount: Number(item.discountAmount),
        taxPercentage: 0,
        taxAmount: 0,
        lineTotal: Number(item.lineTotal),
      })),
      subtotal: Number(doc.financials.subTotal),
      discountAmount: Number(doc.financials.discountTotal),
      taxAmount: Number(doc.financials.taxAmount),
      totalAmount: Number(doc.financials.totalAmount),
      status: doc.status as QuotationStatus,
      validUntil: doc.validUntil,
      creditDays: doc.creditDays ?? undefined,
      notes: doc.notes ?? undefined,
      termsAndConditions: doc.termsAndConditions ?? undefined,
      requiresApproval: false,
      createdAt: doc.quotationDate,
      updatedAt: doc.quotationDate,
    },
  };
}

function formatPaymentMethodText(line: PublicPaymentReceiptPayload['lines'][number]): string {
  if (line.paymentMethod === 'BANK_TRANSFER') {
    const dt = line.transferDate ? ` · ${formatDate(line.transferDate)}` : '';
    return `Bank Transfer${line.referenceNumber ? ` (Ref: ${line.referenceNumber})` : ''}${dt}`;
  }
  if (line.paymentMethod === 'CHEQUE') {
    const dt = line.chequeDate ? ` · ${formatDate(line.chequeDate)}` : '';
    return `Cheque${line.chequeNumber ? ` (No: ${line.chequeNumber})` : ''}${dt}`;
  }
  return 'Cash';
}

function PaymentReceiptPrintDocument({
  company,
  doc,
  publicFooterNote,
}: {
  company: PublicCompanyDetails;
  doc: PublicPaymentReceiptPayload;
  publicFooterNote: string;
}) {
  const formattedTime = new Date(doc.collectionDate).toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
  });
  const pages = [doc.lines.slice(0, 14)];
  for (let offset = 14; offset < doc.lines.length; offset += 20) {
    pages.push(doc.lines.slice(offset, offset + 20));
  }

  const documentPages = pages.map((lines, index) => {
    const isFirstPage = index === 0;
    const isLastPage = index === pages.length - 1;

    return (
      <article className="invoice-print-page" key={index}>
        <header className="invoice-print-header">
          <div className="invoice-brand">
            <img src={company.logoUrl} alt={`${company.name} logo`} />
            <div>
              <h2>{company.name}</h2>
              <p>{company.address}</p>
              <p>{company.phone} · {company.email}</p>
            </div>
          </div>
          <div className="invoice-title">
            <h1>Payment Receipt</h1>
            <strong>{doc.receiptNumber}</strong>
            <small>Date · {formatDate(doc.collectionDate)} {formattedTime}</small>
            <small>Status · {doc.status.replace(/_/g, ' ')}</small>
          </div>
        </header>

        {isFirstPage && (
          <>
            <section className="invoice-parties">
              <div className="invoice-info-card">
                <h2>Received From</h2>
                <strong>{doc.customerName}</strong>
                {doc.customerCode && <p>Customer code: {doc.customerCode}</p>}
                {doc.customerPhone && <p>Contact: {doc.customerPhone}</p>}
                {doc.customerWhatsapp && <p>WhatsApp: {doc.customerWhatsapp}</p>}
              </div>
              <div className="invoice-info-card">
                <h2>Collection Acknowledgement</h2>
                <strong>Collected by: {doc.collectorName}</strong>
                <p>Receipt date: {formatDate(doc.collectionDate)} {formattedTime}</p>
                <p>Allocations: {doc.lines.length} invoice(s)</p>
              </div>
            </section>
          </>
        )}

        <table className="invoice-items-table">
          <colgroup>
            <col style={{ width: '7%' }} />
            <col style={{ width: '21%' }} />
            <col style={{ width: '20%' }} />
            <col />
            <col style={{ width: '20%' }} />
          </colgroup>
          <thead>
            <tr>
              <th scope="col">#</th>
              <th scope="col">Invoice</th>
              <th scope="col">Payment No</th>
              <th scope="col">Method &amp; Reference</th>
              <th scope="col" style={{ textAlign: 'right' }}>Amount</th>
            </tr>
          </thead>
          <tbody>
            {lines.map((line) => (
              <tr key={`${line.lineNo}-${line.paymentNumber}`}>
                <td>{line.lineNo}</td>
                <td>{line.invoiceNumber}</td>
                <td>{line.paymentNumber}</td>
                <td>{formatPaymentMethodText(line)}</td>
                <td style={{ textAlign: 'right' }}>{formatCurrency(Number(line.amount))}</td>
              </tr>
            ))}
          </tbody>
        </table>

        {isLastPage && (
          <>
            <dl className="invoice-summary">
              <div className="invoice-total">
                <dt>Total Collected</dt>
                <dd>{formatCurrency(Number(doc.totalAmount))}</dd>
              </div>
            </dl>
            <p className="invoice-notes">
              Thank you for your business! This receipt acknowledges the payment collection listed above.
            </p>
          </>
        )}

        <footer className="invoice-print-footer invoice-print-footer--with-credit">
          <div className="invoice-print-footer-row">
            <p>This is a computer-generated payment receipt and does not require a signature.</p>
            <span>Page {index + 1} of {pages.length}</span>
          </div>
          <div className="public-document-credit">{publicFooterNote}</div>
        </footer>
      </article>
    );
  });

  return (
    <>
      <section className="invoice-document invoice-preview" aria-label="Payment receipt preview">
        {documentPages}
      </section>
      {createPortal(
        <section className="invoice-document invoice-print-output" aria-label="Printable payment receipt">
          {documentPages}
        </section>,
        document.body,
      )}
    </>
  );
}

function CustomerStatementPrintDocument({
  company,
  doc,
  publicFooterNote,
}: {
  company: PublicCompanyDetails;
  doc: PublicCustomerStatementPayload;
  publicFooterNote: string;
}) {
  const pages = [doc.openInvoices.slice(0, 14)];
  for (let offset = 14; offset < doc.openInvoices.length; offset += 22) {
    pages.push(doc.openInvoices.slice(offset, offset + 22));
  }

  const documentPages = pages.map((invoices, index) => {
    const isFirstPage = index === 0;
    const isLastPage = index === pages.length - 1;

    return (
      <article className="invoice-print-page" key={index}>
        <header className="invoice-print-header">
          <div className="invoice-brand">
            <img src={company.logoUrl} alt={`${company.name} logo`} />
            <div>
              <h2>{company.name}</h2>
              <p>{company.address}</p>
              <p>{company.phone} · {company.email}</p>
            </div>
          </div>
          <div className="invoice-title">
            <h1>Account Statement</h1>
            <strong>{doc.statementNumber}</strong>
            <small>Statement date · {formatDate(doc.generatedAt)}</small>
            <small>Open invoices · {doc.summary.openInvoiceCount}</small>
            {doc.creditDays != null && <small>Credit terms · {doc.creditDays} Days</small>}
          </div>
        </header>

        {isFirstPage && (
          <section className="invoice-parties">
            <div className="invoice-info-card">
              <h2>Account Holder</h2>
              <strong>{doc.customerName}</strong>
              {doc.customerCode && <p>Customer code: {doc.customerCode}</p>}
              {doc.contactPerson && <p>Attn: {doc.contactPerson}</p>}
              {doc.billingAddress && <p>{doc.billingAddress}</p>}
              {doc.customerPhone && <p>{doc.customerPhone}</p>}
            </div>
            <div className="invoice-info-card">
              <h2>Balance Summary</h2>
              <p>Total invoiced: {formatCurrency(Number(doc.summary.totalInvoiced))}</p>
              <p>Total paid: {formatCurrency(Number(doc.summary.totalPaid))}</p>
              {Number(doc.summary.overdueAmount) > 0 && (
                <p>Overdue balance: {formatCurrency(Number(doc.summary.overdueAmount))}</p>
              )}
              <strong>Total outstanding: {formatCurrency(Number(doc.summary.totalOutstanding))}</strong>
            </div>
          </section>
        )}

        {doc.openInvoices.length === 0 ? (
          <p className="invoice-notes" style={{ marginTop: '6mm', textAlign: 'center' }}>
            All issued invoices are currently settled with zero balance due.
          </p>
        ) : (
          <table className="invoice-items-table">
            <colgroup>
              <col style={{ width: '6%' }} />
              <col style={{ width: '21%' }} />
              <col style={{ width: '14%' }} />
              <col style={{ width: '14%' }} />
              <col style={{ width: '15%' }} />
              <col style={{ width: '15%' }} />
              <col style={{ width: '15%' }} />
            </colgroup>
            <thead>
              <tr>
                <th scope="col">#</th>
                <th scope="col">Invoice</th>
                <th scope="col">Invoice Date</th>
                <th scope="col">Due Date</th>
                <th scope="col" style={{ textAlign: 'right' }}>Total</th>
                <th scope="col" style={{ textAlign: 'right' }}>Paid</th>
                <th scope="col" style={{ textAlign: 'right' }}>Balance Due</th>
              </tr>
            </thead>
            <tbody>
              {invoices.map((inv) => (
                <tr key={inv.invoiceNumber}>
                  <td>{inv.lineNo}</td>
                  <td>
                    {inv.invoiceNumber}
                    {inv.isOverdue && <small style={{ color: '#be123c', fontWeight: 700 }}>OVERDUE</small>}
                  </td>
                  <td>{formatDate(inv.invoiceDate)}</td>
                  <td>{inv.dueDate ? formatDate(inv.dueDate) : '—'}</td>
                  <td style={{ textAlign: 'right' }}>{formatCurrency(Number(inv.totalAmount))}</td>
                  <td style={{ textAlign: 'right' }}>{formatCurrency(Number(inv.paidAmount))}</td>
                  <td style={{ textAlign: 'right', fontWeight: 700 }}>
                    {formatCurrency(Number(inv.balanceAmount))}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}

        {isLastPage && doc.openInvoices.length > 0 && (
          <dl className="invoice-summary">
            <div><dt>Total Invoiced</dt><dd>{formatCurrency(Number(doc.summary.totalInvoiced))}</dd></div>
            <div><dt>Total Paid</dt><dd>{formatCurrency(Number(doc.summary.totalPaid))}</dd></div>
            <div className="invoice-total">
              <dt>Outstanding</dt>
              <dd>{formatCurrency(Number(doc.summary.totalOutstanding))}</dd>
            </div>
          </dl>
        )}

        <footer className="invoice-print-footer invoice-print-footer--with-credit">
          <div className="invoice-print-footer-row">
            <p>Official account statement · {doc.statementNumber}</p>
            <span>Page {index + 1} of {pages.length}</span>
          </div>
          <div className="public-document-credit">{publicFooterNote}</div>
        </footer>
      </article>
    );
  });

  return (
    <>
      <section className="invoice-document invoice-preview" aria-label="Customer account statement preview">
        {documentPages}
      </section>
      {createPortal(
        <section className="invoice-document invoice-print-output" aria-label="Printable customer account statement">
          {documentPages}
        </section>,
        document.body,
      )}
    </>
  );
}

async function waitForDocumentImages(root: ParentNode) {
  const images = Array.from(root.querySelectorAll<HTMLImageElement>('img'));
  await Promise.all(
    images.map((img) => {
      if (typeof img.decode === 'function') {
        return img.decode().catch(() => undefined);
      }
      return Promise.resolve();
    }),
  );
}

export function PublicDocumentPage() {
  const { token } = useParams<{ token: string }>();
  const [data, setData] = useState<PublicDocumentResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [savingPdf, setSavingPdf] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const previewContainerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!token) {
      setErrorMessage('Invalid document link.');
      setLoading(false);
      return;
    }

    const controller = new AbortController();
    setLoading(true);
    setErrorMessage(null);

    publicDocumentsApi
      .getPublicDocument(token, controller.signal)
      .then((res) => {
        setData(res);
      })
      .catch((err) => {
        if (axios.isCancel(err)) return;
        const status = axios.isAxiosError(err) ? err.response?.status : undefined;
        const serverMsg = axios.isAxiosError(err) ? err.response?.data?.message : undefined;
        if (status === 410) {
          setErrorMessage(
            typeof serverMsg === 'string'
              ? serverMsg
              : 'This shared document link has expired or been revoked.',
          );
        } else {
          setErrorMessage(
            typeof serverMsg === 'string'
              ? serverMsg
              : 'This document link is invalid or no longer available.',
          );
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      });

    return () => controller.abort();
  }, [token]);

  useEffect(() => {
    if (!data) return;
    const previousTitle = document.title;
    document.title = `${data.documentNumber} — ${PUBLIC_COMPANY_NAME}`;
    return () => {
      document.title = previousTitle;
    };
  }, [data]);

  const displayCompany = useMemo(
    () => (data ? normalizePublicCompany(data.company) : null),
    [data],
  );

  const handlePrint = async () => {
    const printRoot = document.querySelector('.invoice-print-output') ?? previewContainerRef.current;
    if (printRoot) {
      await waitForDocumentImages(printRoot);
    }
    window.print();
  };

  const handleSavePdf = async () => {
    if (!data || !previewContainerRef.current || savingPdf) return;
    setSavingPdf(true);
    try {
      await waitForDocumentImages(previewContainerRef.current);
      const pageNodes = Array.from(
        previewContainerRef.current.querySelectorAll<HTMLElement>('.invoice-print-page'),
      );
      if (pageNodes.length === 0) {
        throw new Error('Document pages could not be located for PDF export.');
      }

      const [{ default: html2canvas }, { jsPDF }] = await Promise.all([
        import('html2canvas'),
        import('jspdf'),
      ]);

      const pdf = new jsPDF({
        orientation: 'portrait',
        unit: 'mm',
        format: 'a4',
        compress: true,
      });
      const pdfWidth = pdf.internal.pageSize.getWidth();
      const pdfHeight = pdf.internal.pageSize.getHeight();

      for (let i = 0; i < pageNodes.length; i += 1) {
        const pageEl = pageNodes[i];
        const canvas = await html2canvas(pageEl, {
          scale: 2,
          useCORS: true,
          backgroundColor: '#ffffff',
          logging: false,
          windowWidth: pageEl.scrollWidth,
          windowHeight: pageEl.scrollHeight,
          onclone: (clonedDoc) => {
            clonedDoc.querySelectorAll<HTMLElement>('.invoice-print-page').forEach((node) => {
              node.style.boxShadow = 'none';
              node.style.margin = '0';
            });
          },
        });

        const imgData = canvas.toDataURL('image/png');
        let renderWidth = pdfWidth;
        let renderHeight = (canvas.height * pdfWidth) / canvas.width;
        let offsetX = 0;

        if (renderHeight > pdfHeight) {
          const ratio = pdfHeight / renderHeight;
          renderWidth *= ratio;
          renderHeight = pdfHeight;
          offsetX = (pdfWidth - renderWidth) / 2;
        }

        if (i > 0) {
          pdf.addPage();
        }
        pdf.addImage(imgData, 'PNG', offsetX, 0, renderWidth, renderHeight, undefined, 'FAST');
      }

      const fileName = `${DOC_FILE_PREFIX[data.documentType]}_${sanitizeFilename(data.documentNumber)}.pdf`;
      pdf.save(fileName);
    } catch {
      toast.error('Unable to generate PDF automatically. You can also use Print to save as PDF.');
    } finally {
      setSavingPdf(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-sm space-y-3">
          <FileText className="mx-auto h-9 w-9 animate-pulse text-primary" />
          <p className="text-sm font-semibold text-slate-800">Loading official document…</p>
          <p className="text-xs text-slate-500">Verifying secure share link with {PUBLIC_COMPANY_NAME}</p>
        </div>
      </div>
    );
  }

  if (errorMessage || !data || !displayCompany) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <div className="w-full max-w-md rounded-2xl border border-rose-200 bg-white p-8 text-center shadow-sm space-y-3">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-rose-50 text-rose-600">
            <AlertCircle className="h-6 w-6" />
          </div>
          <h1 className="text-lg font-bold text-slate-900">Document Unavailable</h1>
          <p className="text-sm text-slate-600" role="alert">
            {errorMessage || 'This document link is invalid or no longer available.'}
          </p>
          <p className="pt-2 text-xs text-slate-400">
            Please contact {PUBLIC_COMPANY_NAME} if you need a fresh copy of this document.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-100/80 print:bg-white">
      {/* Minimal Public Action Bar — Save as PDF and Print only */}
      <header className="sticky top-0 z-20 border-b border-slate-200 bg-white/95 backdrop-blur-md print:hidden">
        <div className="mx-auto flex max-w-[224mm] flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="min-w-0">
            <p className="text-xs font-semibold text-slate-900 truncate">{PUBLIC_COMPANY_NAME}</p>
            <p className="text-[11px] text-slate-500 truncate">
              {DOC_TYPE_LABELS[data.documentType]} ·{' '}
              <span className="font-mono font-medium text-slate-700">{data.documentNumber}</span>
            </p>
          </div>

          <div className="flex items-center gap-2">
            <Button
              type="button"
              size="sm"
              disabled={savingPdf}
              onClick={() => void handleSavePdf()}
              className="gap-1.5 bg-primary hover:bg-primary-hover text-primary-foreground text-xs font-semibold"
            >
              {savingPdf ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Download className="h-3.5 w-3.5" />
              )}
              <span>{savingPdf ? 'Saving PDF…' : 'Save as PDF'}</span>
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => void handlePrint()}
              className="gap-1.5 bg-white text-xs font-semibold text-slate-700"
            >
              <Printer className="h-3.5 w-3.5" />
              <span>Print</span>
            </Button>
          </div>
        </div>
      </header>

      {/* Clean White Exact-Fidelity Printable Document Sheet */}
      <main className="mx-auto w-full px-3 py-6 sm:px-6 sm:py-8 print:p-0">
        <div ref={previewContainerRef} className="mx-auto">
          {(data.documentType === 'SALES_INVOICE' || data.documentType === 'PROFORMA_INVOICE') && (
            <InvoicePrintDocument
              data={mapPublicInvoiceToPrintData(displayCompany, data.document)}
              variant={data.documentType === 'PROFORMA_INVOICE' ? 'proforma' : 'invoice'}
              preview
              publicFooterNote={PUBLIC_FOOTER_CREDIT}
            />
          )}
          {data.documentType === 'PURCHASE_ORDER' && (
            <StandardPurchaseOrderTemplate
              purchaseOrder={mapPublicPoToTemplate(data.document)}
              company={displayCompany}
              publicFooterNote={PUBLIC_FOOTER_CREDIT}
            />
          )}
          {data.documentType === 'QUOTATION' && (
            <QuotationPrintDocument
              data={mapPublicQuotationToPrintData(displayCompany, data.document)}
              preview
              publicFooterNote={PUBLIC_FOOTER_CREDIT}
            />
          )}
          {data.documentType === 'PAYMENT_RECEIPT' && (
            <PaymentReceiptPrintDocument
              company={displayCompany}
              doc={data.document}
              publicFooterNote={PUBLIC_FOOTER_CREDIT}
            />
          )}
          {data.documentType === 'CUSTOMER_STATEMENT' && (
            <CustomerStatementPrintDocument
              company={displayCompany}
              doc={data.document}
              publicFooterNote={PUBLIC_FOOTER_CREDIT}
            />
          )}
        </div>
      </main>
    </div>
  );
}

export default PublicDocumentPage;
