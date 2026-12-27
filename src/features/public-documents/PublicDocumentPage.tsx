import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import axios from 'axios';
import {
  AlertCircle,
  CheckCircle2,
  Download,
  FileText,
  Printer,
  ShieldCheck,
} from 'lucide-react';
import { publicDocumentsApi } from '../../api/public-documents/public-documents.api';
import type {
  PublicCustomerStatementPayload,
  PublicDocumentResponse,
  PublicInvoicePayload,
  PublicPaymentReceiptPayload,
  PublicPurchaseOrderPayload,
  PublicQuotationPayload,
} from '../../api/public-documents/public-documents.types';
import {
  documentTable,
  downloadExportFile,
  type ExportDocument,
} from '../../services/documentExport';
import { buildPdf } from '../../services/documentExport/pdf';
import { downloadCollectionReceiptPdf } from '../../services/CollectionReceiptService';
import { formatCurrency, formatDate } from '../../utils/formatters';
import { Button } from '../../components/ui/button';

const DOC_TYPE_LABELS: Record<PublicDocumentResponse['documentType'], string> = {
  SALES_INVOICE: 'Sales Invoice',
  PROFORMA_INVOICE: 'Proforma Invoice',
  PURCHASE_ORDER: 'Purchase Order',
  PAYMENT_RECEIPT: 'Payment Collection Receipt',
  QUOTATION: 'Official Quotation',
  CUSTOMER_STATEMENT: 'Customer Account Statement',
};

function sanitizeFilename(value: string): string {
  return value.replace(/[^A-Za-z0-9_-]/g, '_');
}

function buildInvoiceExportDocument(
  type: 'SALES_INVOICE' | 'PROFORMA_INVOICE',
  doc: PublicInvoicePayload,
): ExportDocument {
  const isProForma = type === 'PROFORMA_INVOICE';
  const title = isProForma ? 'Proforma Invoice' : 'Sales Invoice';
  return {
    title,
    filename: `${isProForma ? 'Proforma' : 'Invoice'}_${sanitizeFilename(doc.invoiceNumber)}`,
    details: [
      [isProForma ? 'Proforma No' : 'Invoice No', doc.invoiceNumber],
      [isProForma ? 'Order Date' : 'Invoice Date', formatDate(doc.invoiceDate)],
      ...(!isProForma && doc.dueDate ? [['Due Date', formatDate(doc.dueDate)] as [string, string]] : []),
      ['Customer', doc.customerName],
      ...(doc.customerCode ? [['Customer Code', doc.customerCode] as [string, string]] : []),
      ...(doc.terms ? [['Payment Terms', doc.terms] as [string, string]] : []),
      ...(doc.orderNumber && doc.orderNumber !== doc.invoiceNumber
        ? [['Sales Order', doc.orderNumber] as [string, string]]
        : []),
      ...(doc.billingAddress ? [['Billing Address', doc.billingAddress] as [string, string]] : []),
    ],
    tables: [
      documentTable('Line Items', doc.items, [
        { label: 'Code', value: (row) => row.productCode, width: 1.4 },
        { label: 'Description', value: (row) => row.productName, width: 2.6 },
        { label: 'Qty', value: (row) => row.qty, format: 'integer', width: 0.7 },
        { label: 'UOM', value: (row) => row.uom, width: 0.8 },
        { label: 'Unit Price', value: (row) => Number(row.unitPrice), format: 'amount', width: 1.3 },
        { label: 'Discount %', value: (row) => `${Number(row.discountPercentage).toFixed(2)}%`, width: 0.9 },
        { label: 'Line Total', value: (row) => Number(row.lineTotal), format: 'amount', width: 1.4 },
      ]),
      {
        ...documentTable(
          'Summary',
          [
            ['Subtotal', Number(doc.financials.subTotal)],
            ...(Number(doc.financials.discountTotal) > 0
              ? [['Discount', -Number(doc.financials.discountTotal)] as const]
              : []),
            ['Total Amount', Number(doc.financials.totalAmount)],
            ...(doc.financials.paidAmount !== undefined && Number(doc.financials.paidAmount) > 0
              ? [['Paid Amount', Number(doc.financials.paidAmount)] as const]
              : []),
            ...(doc.financials.balanceAmount !== undefined && !isProForma
              ? [['Balance Due', Number(doc.financials.balanceAmount)] as const]
              : []),
          ],
          [
            { label: 'Description', value: ([label]) => label, width: 3 },
            { label: 'Amount (LKR)', value: ([, amount]) => amount, format: 'amount', width: 1.5 },
          ],
        ),
        emphasizeRows: [Number(doc.financials.discountTotal) > 0 ? 2 : 1],
      },
    ],
  };
}

function buildPurchaseOrderExportDocument(doc: PublicPurchaseOrderPayload): ExportDocument {
  return {
    title: 'Purchase Order',
    filename: `PurchaseOrder_${sanitizeFilename(doc.poNumber)}`,
    details: [
      ['PO Number', doc.poNumber],
      ['Order Date', formatDate(doc.orderDate)],
      ...(doc.expectedDeliveryDate
        ? [['Expected Delivery', formatDate(doc.expectedDeliveryDate)] as [string, string]]
        : []),
      ['Supplier', doc.supplier.name],
      ...(doc.supplier.contactPerson
        ? [['Contact Person', doc.supplier.contactPerson] as [string, string]]
        : []),
      ...(doc.supplier.phone ? [['Phone', doc.supplier.phone] as [string, string]] : []),
      ['Payment Terms', doc.paymentTerms],
      ...(doc.supplier.address ? [['Supplier Address', doc.supplier.address] as [string, string]] : []),
    ],
    tables: [
      documentTable('Order Items', doc.items, [
        { label: 'Code', value: (row) => row.productCode, width: 1.4 },
        { label: 'Product', value: (row) => row.productName, width: 2.6 },
        { label: 'Qty', value: (row) => row.quantity, format: 'integer', width: 0.7 },
        { label: 'UOM', value: (row) => row.uom, width: 0.8 },
        { label: 'Unit Cost', value: (row) => Number(row.unitPrice), format: 'amount', width: 1.3 },
        { label: 'Discount', value: (row) => Number(row.discountAmount), format: 'amount', width: 1.1 },
        { label: 'Line Total', value: (row) => Number(row.lineTotal), format: 'amount', width: 1.4 },
      ]),
      {
        ...documentTable(
          'Totals',
          [
            ['Subtotal', Number(doc.financials.subtotal)],
            ...(Number(doc.financials.totalDiscount) > 0
              ? [['PO Discount', -Number(doc.financials.totalDiscount)] as const]
              : []),
            ['Grand Total', Number(doc.financials.grandTotal)],
          ],
          [
            { label: 'Description', value: ([label]) => label, width: 3 },
            { label: 'Amount (LKR)', value: ([, amount]) => amount, format: 'amount', width: 1.5 },
          ],
        ),
        emphasizeRows: [Number(doc.financials.totalDiscount) > 0 ? 2 : 1],
      },
    ],
  };
}

function buildQuotationExportDocument(doc: PublicQuotationPayload): ExportDocument {
  const hasDiscount = Number(doc.financials.discountTotal) > 0;
  const hasTax = Number(doc.financials.taxAmount) > 0;
  const summaryRows: Array<readonly [string, number]> = [
    ['Subtotal', Number(doc.financials.subTotal)],
    ...(hasDiscount ? [['Discount', -Number(doc.financials.discountTotal)] as const] : []),
    ...(hasTax ? [['Tax', Number(doc.financials.taxAmount)] as const] : []),
    ['Grand Total', Number(doc.financials.totalAmount)],
  ];
  return {
    title: 'Official Quotation',
    filename: `Quotation_${sanitizeFilename(doc.quotationNumber)}`,
    details: [
      ['Quotation No', doc.quotationNumber],
      ['Quotation Date', formatDate(doc.quotationDate)],
      ['Valid Until', formatDate(doc.validUntil)],
      ['Customer', doc.customerName],
      ...(doc.customerCode ? [['Customer Code', doc.customerCode] as [string, string]] : []),
      ...(doc.creditDays != null ? [['Credit Terms', `${doc.creditDays} Days`] as [string, string]] : []),
      ...(doc.representative ? [['Sales Representative', doc.representative] as [string, string]] : []),
      ...(doc.customerAddress ? [['Address', doc.customerAddress] as [string, string]] : []),
    ],
    tables: [
      documentTable('Quotation Items', doc.items, [
        { label: 'Code', value: (row) => row.productCode, width: 1.4 },
        { label: 'Description', value: (row) => row.productName, width: 2.6 },
        { label: 'Qty', value: (row) => row.qty, format: 'integer', width: 0.7 },
        { label: 'UOM', value: (row) => row.uom, width: 0.8 },
        { label: 'Unit Price', value: (row) => Number(row.unitPrice), format: 'amount', width: 1.3 },
        { label: 'Discount %', value: (row) => `${Number(row.discountPercentage).toFixed(2)}%`, width: 0.9 },
        { label: 'Line Total', value: (row) => Number(row.lineTotal), format: 'amount', width: 1.4 },
      ]),
      {
        ...documentTable('Summary', summaryRows, [
          { label: 'Description', value: ([label]) => label, width: 3 },
          { label: 'Amount (LKR)', value: ([, amount]) => amount, format: 'amount', width: 1.5 },
        ]),
        emphasizeRows: [summaryRows.length - 1],
      },
    ],
  };
}

function buildCustomerStatementExportDocument(doc: PublicCustomerStatementPayload): ExportDocument {
  const summaryRows: Array<readonly [string, number]> = [
    ['Total Invoiced', Number(doc.summary.totalInvoiced)],
    ['Total Paid', Number(doc.summary.totalPaid)],
    ['Overdue Amount', Number(doc.summary.overdueAmount)],
    ['Total Outstanding Balance', Number(doc.summary.totalOutstanding)],
  ];
  return {
    title: 'Customer Account Statement',
    filename: `Statement_${sanitizeFilename(doc.statementNumber)}`,
    details: [
      ['Statement Ref', doc.statementNumber],
      ['Statement Date', formatDate(doc.generatedAt)],
      ['Customer', doc.customerName],
      ...(doc.customerCode ? [['Customer Code', doc.customerCode] as [string, string]] : []),
      ...(doc.contactPerson ? [['Contact Person', doc.contactPerson] as [string, string]] : []),
      ...(doc.customerPhone ? [['Phone', doc.customerPhone] as [string, string]] : []),
      ...(doc.creditDays != null ? [['Credit Terms', `${doc.creditDays} Days`] as [string, string]] : []),
      ...(doc.billingAddress ? [['Billing Address', doc.billingAddress] as [string, string]] : []),
    ],
    tables: [
      documentTable('Open Invoices', doc.openInvoices, [
        { label: 'Invoice No', value: (row) => row.invoiceNumber, width: 1.6 },
        { label: 'Invoice Date', value: (row) => formatDate(row.invoiceDate), width: 1.2 },
        { label: 'Due Date', value: (row) => (row.dueDate ? formatDate(row.dueDate) : '—'), width: 1.2 },
        { label: 'Status', value: (row) => row.status.replace(/_/g, ' '), width: 1.1 },
        { label: 'Invoice Total', value: (row) => Number(row.totalAmount), format: 'amount', width: 1.3 },
        { label: 'Paid', value: (row) => Number(row.paidAmount), format: 'amount', width: 1.2 },
        { label: 'Balance Due', value: (row) => Number(row.balanceAmount), format: 'amount', width: 1.4 },
      ]),
      {
        ...documentTable('Account Summary', summaryRows, [
          { label: 'Description', value: ([label]) => label, width: 3 },
          { label: 'Amount (LKR)', value: ([, amount]) => amount, format: 'amount', width: 1.5 },
        ]),
        emphasizeRows: [summaryRows.length - 1],
      },
    ],
  };
}

function downloadPublicDocumentPdf(payload: PublicDocumentResponse) {
  if (payload.documentType === 'PAYMENT_RECEIPT') {
    const doc = payload.document;
    downloadCollectionReceiptPdf({
      receiptNumber: doc.receiptNumber,
      collectionDate: doc.collectionDate,
      customerName: doc.customerName,
      customerCode: doc.customerCode,
      collectorName: doc.collectorName,
      totalAmount: Number(doc.totalAmount),
      lines: doc.lines.map((line) => ({
        invoiceId: line.invoiceNumber,
        invoiceNumber: line.invoiceNumber,
        paymentNumber: line.paymentNumber,
        paymentMethod: line.paymentMethod,
        amount: Number(line.amount),
        referenceNumber: line.referenceNumber,
        transferDate: line.transferDate,
        chequeNumber: line.chequeNumber,
        chequeDate: line.chequeDate,
      })),
    });
    return;
  }

  let exportDoc: ExportDocument;
  if (payload.documentType === 'PURCHASE_ORDER') {
    exportDoc = buildPurchaseOrderExportDocument(payload.document);
  } else if (payload.documentType === 'QUOTATION') {
    exportDoc = buildQuotationExportDocument(payload.document);
  } else if (payload.documentType === 'CUSTOMER_STATEMENT') {
    exportDoc = buildCustomerStatementExportDocument(payload.document);
  } else {
    exportDoc = buildInvoiceExportDocument(payload.documentType, payload.document);
  }
  const blob = buildPdf(exportDoc).output('blob');
  downloadExportFile(blob, `${exportDoc.filename}.pdf`);
}

function CompanyHeader({
  company,
  title,
  documentNumber,
  dateLabel,
  dateValue,
  extraMeta,
}: {
  company: PublicDocumentResponse['company'];
  title: string;
  documentNumber: string;
  dateLabel: string;
  dateValue: string;
  extraMeta?: Array<{ label: string; value: string }>;
}) {
  return (
    <header className="flex flex-col gap-5 border-b border-slate-200 pb-6 sm:flex-row sm:items-start sm:justify-between">
      <div className="flex items-start gap-3.5">
        <img
          src={company.logoUrl || '/logo.png'}
          alt={company.name}
          className="h-12 w-12 rounded-xl border border-slate-200 bg-white object-contain p-1 shrink-0"
        />
        <div className="min-w-0">
          <h2 className="text-base font-bold tracking-tight text-slate-900">{company.name}</h2>
          <p className="mt-0.5 text-xs text-slate-500 max-w-sm leading-relaxed">{company.address}</p>
          <p className="mt-0.5 text-xs text-slate-500">
            {company.phone} · {company.email}
          </p>
        </div>
      </div>

      <div className="sm:text-right">
        <span className="inline-flex items-center rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-wider text-slate-600">
          {title}
        </span>
        <div className="mt-1.5 font-mono text-xl font-bold text-slate-900">{documentNumber}</div>
        <div className="mt-1 text-xs text-slate-500">
          {dateLabel}: <span className="font-medium text-slate-700">{dateValue}</span>
        </div>
        {extraMeta?.map((item) => (
          <div key={item.label} className="mt-0.5 text-xs text-slate-500">
            {item.label}: <span className="font-medium text-slate-700">{item.value}</span>
          </div>
        ))}
      </div>
    </header>
  );
}

function InvoicePublicBody({
  type,
  company,
  doc,
}: {
  type: 'SALES_INVOICE' | 'PROFORMA_INVOICE';
  company: PublicDocumentResponse['company'];
  doc: PublicInvoicePayload;
}) {
  const isProForma = type === 'PROFORMA_INVOICE';
  return (
    <div className="space-y-6">
      <CompanyHeader
        company={company}
        title={isProForma ? 'Proforma Invoice' : 'Sales Invoice'}
        documentNumber={doc.invoiceNumber}
        dateLabel={isProForma ? 'Order Date' : 'Invoice Date'}
        dateValue={formatDate(doc.invoiceDate)}
        extraMeta={[
          ...(!isProForma && doc.dueDate ? [{ label: 'Due Date', value: formatDate(doc.dueDate) }] : []),
          ...(doc.orderNumber && doc.orderNumber !== doc.invoiceNumber
            ? [{ label: 'Sales Order', value: doc.orderNumber }]
            : []),
          ...(doc.deliveryNoteNumber ? [{ label: 'Delivery Note', value: doc.deliveryNoteNumber }] : []),
        ]}
      />

      <section className="grid gap-4 sm:grid-cols-2">
        <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-4 text-xs space-y-1">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">Bill To</div>
          <div className="text-sm font-bold text-slate-900">{doc.customerName}</div>
          {doc.customerCode && <div className="font-mono text-slate-500">{doc.customerCode}</div>}
          {doc.billingAddress && <div className="text-slate-600 whitespace-pre-wrap">{doc.billingAddress}</div>}
          {doc.customerPhone && <div className="text-slate-600">{doc.customerPhone}</div>}
        </div>

        <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-4 text-xs space-y-1.5">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
            Document Details
          </div>
          <div className="flex justify-between gap-2">
            <span className="text-slate-500">Payment Terms</span>
            <span className="font-semibold text-slate-800">{doc.terms}</span>
          </div>
          {doc.poNumber && (
            <div className="flex justify-between gap-2">
              <span className="text-slate-500">Customer PO</span>
              <span className="font-mono font-semibold text-slate-800">{doc.poNumber}</span>
            </div>
          )}
          {doc.representative && (
            <div className="flex justify-between gap-2">
              <span className="text-slate-500">Sales Representative</span>
              <span className="font-semibold text-slate-800">{doc.representative}</span>
            </div>
          )}
          {doc.shipDate && (
            <div className="flex justify-between gap-2">
              <span className="text-slate-500">{isProForma ? 'Requested Delivery' : 'Delivered Date'}</span>
              <span className="font-semibold text-slate-800">{formatDate(doc.shipDate)}</span>
            </div>
          )}
        </div>
      </section>

      <div className="overflow-x-auto rounded-xl border border-slate-200">
        <table className="w-full min-w-[580px] text-left text-xs">
          <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
            <tr>
              <th className="px-4 py-3">#</th>
              <th className="px-4 py-3">Item</th>
              <th className="px-4 py-3 text-right">Qty</th>
              <th className="px-4 py-3 text-right">Unit Price</th>
              <th className="px-4 py-3 text-right">Discount</th>
              <th className="px-4 py-3 text-right">Amount</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {doc.items.map((item) => (
              <tr key={item.lineNo}>
                <td className="px-4 py-3 font-mono text-slate-400">{item.lineNo}</td>
                <td className="px-4 py-3">
                  <div className="font-semibold text-slate-900">{item.productName}</div>
                  <div className="text-[11px] text-slate-500">
                    {item.productCode}
                    {item.uom ? ` · ${item.uom}` : ''}
                  </div>
                </td>
                <td className="px-4 py-3 text-right font-mono tabular-nums">{item.qty}</td>
                <td className="px-4 py-3 text-right font-mono tabular-nums">
                  {formatCurrency(Number(item.unitPrice))}
                </td>
                <td className="px-4 py-3 text-right font-mono tabular-nums text-slate-600">
                  {Number(item.discountPercentage) > 0
                    ? `${Number(item.discountPercentage).toFixed(2)}%`
                    : '—'}
                </td>
                <td className="px-4 py-3 text-right font-mono font-semibold text-slate-900 tabular-nums">
                  {formatCurrency(Number(item.lineTotal))}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="ml-auto max-w-xs space-y-2 text-sm">
        <div className="flex justify-between text-slate-600">
          <span>Subtotal</span>
          <span className="font-mono tabular-nums">{formatCurrency(Number(doc.financials.subTotal))}</span>
        </div>
        {Number(doc.financials.discountTotal) > 0 && (
          <div className="flex justify-between text-slate-600">
            <span>Discount</span>
            <span className="font-mono tabular-nums">
              − {formatCurrency(Number(doc.financials.discountTotal))}
            </span>
          </div>
        )}
        <div className="flex justify-between border-t border-slate-200 pt-2.5 text-base font-bold text-slate-900">
          <span>Total Amount</span>
          <span className="font-mono tabular-nums">
            {formatCurrency(Number(doc.financials.totalAmount))}
          </span>
        </div>
        {!isProForma && doc.financials.paidAmount !== undefined && Number(doc.financials.paidAmount) > 0 && (
          <div className="flex justify-between text-xs text-emerald-700">
            <span>Paid to Date</span>
            <span className="font-mono font-semibold tabular-nums">
              {formatCurrency(Number(doc.financials.paidAmount))}
            </span>
          </div>
        )}
        {!isProForma && doc.financials.balanceAmount !== undefined && (
          <div className="flex justify-between text-xs font-semibold text-slate-700">
            <span>Balance Due</span>
            <span className="font-mono tabular-nums">
              {formatCurrency(Number(doc.financials.balanceAmount))}
            </span>
          </div>
        )}
      </div>

      {doc.notes && (
        <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 text-xs text-slate-600">
          <div className="font-semibold text-slate-800 mb-1">Notes</div>
          <p className="whitespace-pre-wrap">{doc.notes}</p>
        </div>
      )}
    </div>
  );
}

function PurchaseOrderPublicBody({
  company,
  doc,
}: {
  company: PublicDocumentResponse['company'];
  doc: PublicPurchaseOrderPayload;
}) {
  return (
    <div className="space-y-6">
      <CompanyHeader
        company={company}
        title="Approved Purchase Order"
        documentNumber={doc.poNumber}
        dateLabel="Order Date"
        dateValue={formatDate(doc.orderDate)}
        extraMeta={[
          ...(doc.expectedDeliveryDate
            ? [{ label: 'Expected Delivery', value: formatDate(doc.expectedDeliveryDate) }]
            : []),
          { label: 'Payment Terms', value: doc.paymentTerms },
        ]}
      />

      <section className="grid gap-4 sm:grid-cols-2">
        <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-4 text-xs space-y-1">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">Supplier</div>
          <div className="text-sm font-bold text-slate-900">{doc.supplier.name}</div>
          {doc.supplier.supplierCode && <div className="font-mono text-slate-500">{doc.supplier.supplierCode}</div>}
          {doc.supplier.contactPerson && (
            <div className="text-slate-700">Attn: {doc.supplier.contactPerson}</div>
          )}
          {doc.supplier.phone && <div className="text-slate-600">{doc.supplier.phone}</div>}
          {doc.supplier.email && <div className="text-slate-600">{doc.supplier.email}</div>}
          {doc.supplier.address && (
            <div className="text-slate-600 whitespace-pre-wrap">{doc.supplier.address}</div>
          )}
        </div>

        <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-4 text-xs space-y-1.5">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
            Deliver To
          </div>
          <div className="text-sm font-bold text-slate-900">{company.name}</div>
          <div className="text-slate-600">{company.address}</div>
          <div className="text-slate-600">{company.phone}</div>
          {doc.deliveryInstructions && (
            <div className="mt-2 border-t border-slate-200 pt-2 text-slate-600">
              <span className="font-semibold text-slate-800">Instructions: </span>
              {doc.deliveryInstructions}
            </div>
          )}
        </div>
      </section>

      <div className="overflow-x-auto rounded-xl border border-slate-200">
        <table className="w-full min-w-[580px] text-left text-xs">
          <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
            <tr>
              <th className="px-4 py-3">#</th>
              <th className="px-4 py-3">Product</th>
              <th className="px-4 py-3 text-right">Qty</th>
              <th className="px-4 py-3 text-right">Unit Cost</th>
              <th className="px-4 py-3 text-right">Discount</th>
              <th className="px-4 py-3 text-right">Line Total</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {doc.items.map((item) => (
              <tr key={item.lineNo}>
                <td className="px-4 py-3 font-mono text-slate-400">{item.lineNo}</td>
                <td className="px-4 py-3">
                  <div className="font-semibold text-slate-900">{item.productName}</div>
                  <div className="text-[11px] text-slate-500">
                    {item.productCode}
                    {item.uom ? ` · ${item.uom}` : ''}
                  </div>
                  {item.notes && <div className="mt-0.5 text-[11px] text-slate-500">{item.notes}</div>}
                </td>
                <td className="px-4 py-3 text-right font-mono tabular-nums">{item.quantity}</td>
                <td className="px-4 py-3 text-right font-mono tabular-nums">
                  {formatCurrency(Number(item.unitPrice))}
                </td>
                <td className="px-4 py-3 text-right font-mono tabular-nums text-slate-600">
                  {Number(item.discountAmount) > 0
                    ? formatCurrency(Number(item.discountAmount))
                    : '—'}
                </td>
                <td className="px-4 py-3 text-right font-mono font-semibold text-slate-900 tabular-nums">
                  {formatCurrency(Number(item.lineTotal))}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="ml-auto max-w-xs space-y-2 text-sm">
        <div className="flex justify-between text-slate-600">
          <span>Subtotal</span>
          <span className="font-mono tabular-nums">{formatCurrency(Number(doc.financials.subtotal))}</span>
        </div>
        {Number(doc.financials.totalDiscount) > 0 && (
          <div className="flex justify-between text-slate-600">
            <span>PO Discount</span>
            <span className="font-mono tabular-nums">
              − {formatCurrency(Number(doc.financials.totalDiscount))}
            </span>
          </div>
        )}
        <div className="flex justify-between border-t border-slate-200 pt-2.5 text-base font-bold text-slate-900">
          <span>Grand Total</span>
          <span className="font-mono tabular-nums">
            {formatCurrency(Number(doc.financials.grandTotal))}
          </span>
        </div>
      </div>

      {doc.note && (
        <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 text-xs text-slate-600">
          <div className="font-semibold text-slate-800 mb-1">Order Notes</div>
          <p className="whitespace-pre-wrap">{doc.note}</p>
        </div>
      )}
    </div>
  );
}

function PaymentReceiptPublicBody({
  company,
  doc,
}: {
  company: PublicDocumentResponse['company'];
  doc: PublicPaymentReceiptPayload;
}) {
  return (
    <div className="space-y-6">
      <CompanyHeader
        company={company}
        title="Payment Collection Receipt"
        documentNumber={doc.receiptNumber}
        dateLabel="Collection Date"
        dateValue={formatDate(doc.collectionDate)}
        extraMeta={[
          { label: 'Collected By', value: doc.collectorName },
        ]}
      />

      <section className="flex flex-col gap-3 rounded-xl border border-emerald-200 bg-emerald-50/60 p-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-600 text-white shrink-0">
            <CheckCircle2 className="h-5 w-5" />
          </div>
          <div>
            <div className="text-xs font-semibold uppercase tracking-wider text-emerald-700">
              Received From
            </div>
            <div className="text-base font-bold text-slate-900">{doc.customerName}</div>
            {doc.customerCode && (
              <div className="font-mono text-xs text-slate-500">{doc.customerCode}</div>
            )}
          </div>
        </div>

        <div className="sm:text-right">
          <div className="text-xs font-semibold uppercase tracking-wider text-emerald-700">
            Total Amount Received
          </div>
          <div className="font-mono text-2xl font-bold text-slate-900 tabular-nums">
            {formatCurrency(Number(doc.totalAmount))}
          </div>
        </div>
      </section>

      <div className="overflow-x-auto rounded-xl border border-slate-200">
        <table className="w-full min-w-[540px] text-left text-xs">
          <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
            <tr>
              <th className="px-4 py-3">Invoice</th>
              <th className="px-4 py-3">Payment Ref</th>
              <th className="px-4 py-3">Method</th>
              <th className="px-4 py-3">Reference / Cheque</th>
              <th className="px-4 py-3 text-right">Amount</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {doc.lines.map((line) => (
              <tr key={line.lineNo}>
                <td className="px-4 py-3 font-mono font-semibold text-slate-900">{line.invoiceNumber}</td>
                <td className="px-4 py-3 font-mono text-slate-600">{line.paymentNumber}</td>
                <td className="px-4 py-3 font-medium text-slate-700">
                  {line.paymentMethod === 'BANK_TRANSFER'
                    ? 'Bank Transfer'
                    : line.paymentMethod === 'CHEQUE'
                    ? 'Cheque'
                    : 'Cash'}
                </td>
                <td className="px-4 py-3 text-slate-600">
                  {line.paymentMethod === 'CHEQUE'
                    ? [line.chequeNumber, line.chequeDate ? formatDate(line.chequeDate) : null]
                        .filter(Boolean)
                        .join(' · ') || '—'
                    : line.paymentMethod === 'BANK_TRANSFER'
                    ? [line.referenceNumber, line.transferDate ? formatDate(line.transferDate) : null]
                        .filter(Boolean)
                        .join(' · ') || '—'
                    : 'Cash'}
                </td>
                <td className="px-4 py-3 text-right font-mono font-semibold text-slate-900 tabular-nums">
                  {formatCurrency(Number(line.amount))}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function QuotationPublicBody({
  company,
  doc,
}: {
  company: PublicDocumentResponse['company'];
  doc: PublicQuotationPayload;
}) {
  return (
    <div className="space-y-6">
      <CompanyHeader
        company={company}
        title="Official Quotation"
        documentNumber={doc.quotationNumber}
        dateLabel="Quotation Date"
        dateValue={formatDate(doc.quotationDate)}
        extraMeta={[
          { label: 'Valid Until', value: formatDate(doc.validUntil) },
          ...(doc.creditDays != null ? [{ label: 'Credit Terms', value: `${doc.creditDays} Days` }] : []),
        ]}
      />

      <section className="grid gap-4 sm:grid-cols-2">
        <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-4 text-xs space-y-1">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">Quoted To</div>
          <div className="text-sm font-bold text-slate-900">{doc.customerName}</div>
          {doc.customerCode && <div className="font-mono text-slate-500">{doc.customerCode}</div>}
          {doc.customerAddress && <div className="text-slate-600 whitespace-pre-wrap">{doc.customerAddress}</div>}
          {doc.customerPhone && <div className="text-slate-600">{doc.customerPhone}</div>}
        </div>

        <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-4 text-xs space-y-1.5">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
            Quotation Details
          </div>
          <div className="flex justify-between gap-2">
            <span className="text-slate-500">Status</span>
            <span className="font-semibold text-slate-800">{doc.status.replace(/_/g, ' ')}</span>
          </div>
          <div className="flex justify-between gap-2">
            <span className="text-slate-500">Valid Until</span>
            <span className="font-semibold text-slate-800">{formatDate(doc.validUntil)}</span>
          </div>
          {doc.representative && (
            <div className="flex justify-between gap-2">
              <span className="text-slate-500">Sales Representative</span>
              <span className="font-semibold text-slate-800">{doc.representative}</span>
            </div>
          )}
        </div>
      </section>

      <div className="overflow-x-auto rounded-xl border border-slate-200">
        <table className="w-full min-w-[580px] text-left text-xs">
          <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
            <tr>
              <th className="px-4 py-3">#</th>
              <th className="px-4 py-3">Item</th>
              <th className="px-4 py-3 text-right">Qty</th>
              <th className="px-4 py-3 text-right">Unit Price</th>
              <th className="px-4 py-3 text-right">Discount</th>
              <th className="px-4 py-3 text-right">Amount</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {doc.items.map((item) => (
              <tr key={item.lineNo}>
                <td className="px-4 py-3 font-mono text-slate-400">{item.lineNo}</td>
                <td className="px-4 py-3">
                  <div className="font-semibold text-slate-900">{item.productName}</div>
                  <div className="text-[11px] text-slate-500">
                    {item.productCode}
                    {item.uom ? ` · ${item.uom}` : ''}
                  </div>
                </td>
                <td className="px-4 py-3 text-right font-mono tabular-nums">{item.qty}</td>
                <td className="px-4 py-3 text-right font-mono tabular-nums">
                  {formatCurrency(Number(item.unitPrice))}
                </td>
                <td className="px-4 py-3 text-right font-mono tabular-nums text-slate-500">
                  {Number(item.discountAmount) > 0
                    ? `- ${formatCurrency(Number(item.discountAmount))}`
                    : '—'}
                </td>
                <td className="px-4 py-3 text-right font-mono font-semibold text-slate-900 tabular-nums">
                  {formatCurrency(Number(item.lineTotal))}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="flex justify-end">
        <div className="w-full max-w-xs space-y-2 rounded-xl border border-slate-200 bg-slate-50/80 p-4 text-xs">
          <div className="flex justify-between text-slate-600">
            <span>Subtotal</span>
            <span className="font-mono font-medium">{formatCurrency(Number(doc.financials.subTotal))}</span>
          </div>
          {Number(doc.financials.discountTotal) > 0 && (
            <div className="flex justify-between text-emerald-700">
              <span>Discount</span>
              <span className="font-mono font-medium">
                - {formatCurrency(Number(doc.financials.discountTotal))}
              </span>
            </div>
          )}
          {Number(doc.financials.taxAmount) > 0 && (
            <div className="flex justify-between text-slate-600">
              <span>Tax</span>
              <span className="font-mono font-medium">{formatCurrency(Number(doc.financials.taxAmount))}</span>
            </div>
          )}
          <div className="flex justify-between border-t border-slate-200 pt-2 text-sm font-bold text-slate-900">
            <span>Grand Total</span>
            <span className="font-mono">{formatCurrency(Number(doc.financials.totalAmount))}</span>
          </div>
        </div>
      </div>

      {(doc.notes || doc.termsAndConditions) && (
        <section className="grid gap-4 sm:grid-cols-2 text-xs">
          {doc.notes && (
            <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-4 space-y-1">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">Notes</div>
              <p className="text-slate-600 whitespace-pre-wrap">{doc.notes}</p>
            </div>
          )}
          {doc.termsAndConditions && (
            <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-4 space-y-1">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                Terms &amp; Conditions
              </div>
              <p className="text-slate-600 whitespace-pre-wrap">{doc.termsAndConditions}</p>
            </div>
          )}
        </section>
      )}
    </div>
  );
}

function CustomerStatementPublicBody({
  company,
  doc,
}: {
  company: PublicDocumentResponse['company'];
  doc: PublicCustomerStatementPayload;
}) {
  return (
    <div className="space-y-6">
      <CompanyHeader
        company={company}
        title="Customer Account Statement"
        documentNumber={doc.statementNumber}
        dateLabel="Statement Date"
        dateValue={formatDate(doc.generatedAt)}
        extraMeta={[
          { label: 'Open Invoices', value: String(doc.summary.openInvoiceCount) },
          ...(doc.creditDays != null ? [{ label: 'Credit Terms', value: `${doc.creditDays} Days` }] : []),
        ]}
      />

      <section className="grid gap-4 sm:grid-cols-2">
        <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-4 text-xs space-y-1">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
            Account Holder
          </div>
          <div className="text-sm font-bold text-slate-900">{doc.customerName}</div>
          {doc.customerCode && <div className="font-mono text-slate-500">{doc.customerCode}</div>}
          {doc.contactPerson && <div className="text-slate-600">Attn: {doc.contactPerson}</div>}
          {doc.billingAddress && <div className="text-slate-600 whitespace-pre-wrap">{doc.billingAddress}</div>}
          {doc.customerPhone && <div className="text-slate-600">{doc.customerPhone}</div>}
        </div>

        <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-4 text-xs space-y-1.5">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
            Balance Summary
          </div>
          <div className="flex justify-between gap-2">
            <span className="text-slate-500">Total Invoiced</span>
            <span className="font-mono font-semibold text-slate-800">
              {formatCurrency(Number(doc.summary.totalInvoiced))}
            </span>
          </div>
          <div className="flex justify-between gap-2">
            <span className="text-slate-500">Total Paid</span>
            <span className="font-mono font-semibold text-emerald-700">
              {formatCurrency(Number(doc.summary.totalPaid))}
            </span>
          </div>
          {Number(doc.summary.overdueAmount) > 0 && (
            <div className="flex justify-between gap-2">
              <span className="text-rose-600 font-medium">Overdue Balance</span>
              <span className="font-mono font-bold text-rose-700">
                {formatCurrency(Number(doc.summary.overdueAmount))}
              </span>
            </div>
          )}
          <div className="flex justify-between gap-2 border-t border-slate-200 pt-1.5 text-sm font-bold text-slate-900">
            <span>Total Outstanding</span>
            <span className="font-mono">{formatCurrency(Number(doc.summary.totalOutstanding))}</span>
          </div>
        </div>
      </section>

      <div className="overflow-x-auto rounded-xl border border-slate-200">
        {doc.openInvoices.length === 0 ? (
          <div className="p-8 text-center text-xs text-emerald-700 bg-emerald-50/40 font-medium">
            All issued invoices are currently settled with zero balance due.
          </div>
        ) : (
          <table className="w-full min-w-[600px] text-left text-xs">
            <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              <tr>
                <th className="px-4 py-3">#</th>
                <th className="px-4 py-3">Invoice</th>
                <th className="px-4 py-3">Invoice Date</th>
                <th className="px-4 py-3">Due Date</th>
                <th className="px-4 py-3 text-right">Total</th>
                <th className="px-4 py-3 text-right">Paid</th>
                <th className="px-4 py-3 text-right">Balance Due</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {doc.openInvoices.map((inv) => (
                <tr key={inv.invoiceNumber}>
                  <td className="px-4 py-3 font-mono text-slate-400">{inv.lineNo}</td>
                  <td className="px-4 py-3">
                    <div className="font-mono font-semibold text-slate-900">{inv.invoiceNumber}</div>
                    {inv.isOverdue && (
                      <span className="inline-block mt-0.5 rounded bg-rose-50 px-1.5 py-0.5 text-[10px] font-semibold text-rose-700">
                        OVERDUE
                      </span>
                    )}
                  </td>
                  <td className="px-4 py-3 text-slate-600">{formatDate(inv.invoiceDate)}</td>
                  <td className="px-4 py-3 text-slate-600">
                    {inv.dueDate ? formatDate(inv.dueDate) : '—'}
                  </td>
                  <td className="px-4 py-3 text-right font-mono tabular-nums">
                    {formatCurrency(Number(inv.totalAmount))}
                  </td>
                  <td className="px-4 py-3 text-right font-mono tabular-nums text-emerald-700">
                    {formatCurrency(Number(inv.paidAmount))}
                  </td>
                  <td className="px-4 py-3 text-right font-mono font-semibold text-slate-900 tabular-nums">
                    {formatCurrency(Number(inv.balanceAmount))}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}

export function PublicDocumentPage() {
  const { token } = useParams<{ token: string }>();
  const [data, setData] = useState<PublicDocumentResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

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

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-100 flex items-center justify-center p-6">
        <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-sm space-y-3">
          <FileText className="mx-auto h-9 w-9 animate-pulse text-primary" />
          <p className="text-sm font-semibold text-slate-800">Loading official document…</p>
          <p className="text-xs text-slate-500">Verifying secure share link with DNS Import &amp; Export</p>
        </div>
      </div>
    );
  }

  if (errorMessage || !data) {
    return (
      <div className="min-h-screen bg-slate-100 flex items-center justify-center p-6">
        <div className="w-full max-w-md rounded-2xl border border-rose-200 bg-white p-8 text-center shadow-sm space-y-3">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-rose-50 text-rose-600">
            <AlertCircle className="h-6 w-6" />
          </div>
          <h1 className="text-lg font-bold text-slate-900">Document Unavailable</h1>
          <p className="text-sm text-slate-600" role="alert">
            {errorMessage || 'This document link is invalid or no longer available.'}
          </p>
          <p className="pt-2 text-xs text-slate-400">
            Please contact DNS Import &amp; Export (Pvt) Ltd if you need a fresh copy of this document.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-100 print:bg-white">
      {/* Public Action Bar */}
      <div className="sticky top-0 z-20 border-b border-slate-200 bg-white/95 backdrop-blur-md print:hidden">
        <div className="mx-auto flex max-w-4xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-2.5 min-w-0">
            <img
              src={data.company.logoUrl || '/logo.png'}
              alt={data.company.name}
              className="h-8 w-8 rounded-lg border border-slate-200 bg-white object-contain p-0.5 shrink-0"
            />
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 text-xs font-bold text-slate-900">
                <ShieldCheck className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
                <span>{DOC_TYPE_LABELS[data.documentType]}</span>
              </div>
              <div className="font-mono text-[11px] text-slate-500">{data.documentNumber}</div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => window.print()}
              className="gap-1.5 text-xs"
            >
              <Printer className="h-3.5 w-3.5" />
              <span>Print</span>
            </Button>
            <Button
              type="button"
              size="sm"
              onClick={() => downloadPublicDocumentPdf(data)}
              className="gap-1.5 bg-primary hover:bg-primary-hover text-primary-foreground text-xs font-semibold"
            >
              <Download className="h-3.5 w-3.5" />
              <span>Download PDF</span>
            </Button>
          </div>
        </div>
      </div>

      {/* Public Document Sheet */}
      <main className="mx-auto max-w-4xl px-3 py-6 sm:px-6 print:max-w-none print:p-0">
        <article className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-8 shadow-sm print:rounded-none print:border-0 print:shadow-none">
          {(data.documentType === 'SALES_INVOICE' || data.documentType === 'PROFORMA_INVOICE') && (
            <InvoicePublicBody
              type={data.documentType}
              company={data.company}
              doc={data.document}
            />
          )}
          {data.documentType === 'PURCHASE_ORDER' && (
            <PurchaseOrderPublicBody company={data.company} doc={data.document} />
          )}
          {data.documentType === 'PAYMENT_RECEIPT' && (
            <PaymentReceiptPublicBody company={data.company} doc={data.document} />
          )}
          {data.documentType === 'QUOTATION' && (
            <QuotationPublicBody company={data.company} doc={data.document} />
          )}
          {data.documentType === 'CUSTOMER_STATEMENT' && (
            <CustomerStatementPublicBody company={data.company} doc={data.document} />
          )}

          <footer className="mt-8 border-t border-slate-100 pt-4 text-center text-[11px] text-slate-400">
            Official document issued by {data.company.name} · {data.company.phone} · {data.company.email}
          </footer>
        </article>
      </main>
    </div>
  );
}

export default PublicDocumentPage;
