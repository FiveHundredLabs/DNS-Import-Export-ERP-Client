import { createPortal } from 'react-dom';
import type { PurchaseOrder } from '../../../types/purchasing';
import { formatCurrency, formatDate } from '../../../utils/formatters';
import { DOCUMENT_COMPANY } from '../../../constants/documentCompany';
import { paginatePurchaseOrder, type POPageData } from '../utils/purchaseOrderPaginator';

export interface PurchaseOrderTemplateCompany {
  name: string;
  address: string;
  phone: string;
  email: string;
  logoUrl?: string;
}

interface StandardPurchaseOrderTemplateProps {
  purchaseOrder: PurchaseOrder;
  company?: PurchaseOrderTemplateCompany;
  publicFooterNote?: string;
}

const money = (value: number, currency?: string) => formatCurrency(Number.isFinite(value) ? value : 0, currency);

export function StandardPurchaseOrderTemplate({
  purchaseOrder,
  company,
  publicFooterNote,
}: StandardPurchaseOrderTemplateProps) {
  const brand: PurchaseOrderTemplateCompany = company
    ? {
        ...company,
        logoUrl: company.logoUrl || DOCUMENT_COMPANY.logoUrl,
      }
    : DOCUMENT_COMPANY;
  const pages = paginatePurchaseOrder(purchaseOrder);
  const renderPages = () => pages.map((page) => (
    <POPageSheet
      key={page.pageNumber}
      purchaseOrder={purchaseOrder}
      page={page}
      brand={brand}
      publicFooterNote={publicFooterNote}
    />
  ));

  return (
    <>
      <section className="invoice-document invoice-preview procurement-preview" aria-label="Purchase order preview">
        {renderPages()}
      </section>
      {createPortal(
        <section className="invoice-document invoice-print-output" aria-label="Printable purchase order">
          {renderPages()}
        </section>,
        document.body,
      )}
    </>
  );
}

function POPageSheet({
  purchaseOrder: po,
  page,
  brand,
  publicFooterNote,
}: {
  purchaseOrder: PurchaseOrder;
  page: POPageData;
  brand: PurchaseOrderTemplateCompany;
  publicFooterNote?: string;
}) {
  const approved = Boolean(po.approvedByName || po.purchasingManagerApproval?.approvedByName || po.approvedAt);

  return (
    <article className="invoice-print-page procurement-print-page">
      <div>
        {page.isFirstPage
          ? <POFirstPageHeader purchaseOrder={po} brand={brand} />
          : <POContinuationHeader purchaseOrder={po} page={page} brand={brand} />}

        {page.items.length > 0 && (
          <table className="procurement-items-table">
            <colgroup>
              <col style={{ width: '6%' }} /><col style={{ width: '18%' }} /><col />
              <col style={{ width: '8%' }} /><col style={{ width: '13%' }} />
              <col style={{ width: '10%' }} /><col style={{ width: '10%' }} /><col style={{ width: '15%' }} />
            </colgroup>
            <thead>
              <tr>
                <th>#</th><th>Item Code</th><th>Description</th><th className="numeric">Qty</th>
                <th className="numeric">Unit Price</th><th className="numeric">Discount</th>
                <th className="numeric">Tax</th><th className="numeric">Line Total</th>
              </tr>
            </thead>
            <tbody>
              {page.items.map(({ item, itemNumber }) => (
                <tr key={item.id || `${item.productCode}-${itemNumber}`}>
                  <td>{itemNumber}</td>
                  <td className="mono">{item.productCode}</td>
                  <td>{item.productName}{item.notes && <small>{item.notes}</small>}</td>
                  <td className="numeric">{item.quantity}</td>
                  <td className="numeric">{money(item.unitPrice, po.currency)}</td>
                  <td className="numeric">{item.discountAmount > 0 ? money(item.discountAmount, po.currency) : '—'}</td>
                  <td className="numeric">{item.taxAmount > 0 ? money(item.taxAmount, po.currency) : '—'}</td>
                  <td className="numeric">{money(item.total, po.currency)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}

        {page.isStandaloneSignaturesPage && (
          <p className="procurement-note">Continuation page for purchase order {po.poNumber}.</p>
        )}

        {page.showSummaryAndTerms && (
          <div className="procurement-closing">
            <dl className="procurement-summary" aria-label="Purchase order totals">
              <div><dt>Subtotal</dt><dd>{money(po.subtotal, po.currency)}</dd></div>
              {po.totalDiscount > 0 && <div><dt>Discount</dt><dd>− {money(po.totalDiscount, po.currency)}</dd></div>}
              {po.taxTotal > 0 && <div><dt>Tax</dt><dd>{money(po.taxTotal, po.currency)}</dd></div>}
              {po.shippingCharges > 0 && <div><dt>Shipping</dt><dd>{money(po.shippingCharges, po.currency)}</dd></div>}
              {po.otherCharges > 0 && <div><dt>Other charges</dt><dd>{money(po.otherCharges, po.currency)}</dd></div>}
              <div className="invoice-total"><dt>Total</dt><dd>{money(po.grandTotal, po.currency)}</dd></div>
            </dl>

            {po.notes && <div className="procurement-note"><strong>Notes</strong><br />{po.notes}</div>}
            {po.deliveryInstructions && <div className="procurement-note"><strong>Delivery instructions</strong><br />{po.deliveryInstructions}</div>}

            <section className="procurement-approval-grid" aria-label="Purchase order preparation and approval">
              <div className="procurement-approval-card">
                <h3>Prepared by</h3>
                <p>{po.createdByName || ''}</p>
                {po.createdAt && <small>{formatDate(po.createdAt)}</small>}
              </div>
              <div className="procurement-approval-card">
                <h3>Approval</h3>
                <p>{approved ? po.approvedByName || po.purchasingManagerApproval?.approvedByName || '' : 'Pending approval'}</p>
                {approved && (po.approvedAt || po.purchasingManagerApproval?.approvedAt) && (
                  <small>{formatDate(po.approvedAt || po.purchasingManagerApproval?.approvedAt || '')} · Digitally approved</small>
                )}
              </div>
            </section>
          </div>
        )}
      </div>

      <footer className={publicFooterNote ? 'invoice-print-footer invoice-print-footer--with-credit' : 'invoice-print-footer'}>
        <div className="invoice-print-footer-row">
          <p>Computer-generated purchase order · {po.poNumber}</p>
          <span>Page {page.pageNumber} of {page.totalPages}</span>
        </div>
        {publicFooterNote && <div className="public-document-credit">{publicFooterNote}</div>}
      </footer>
    </article>
  );
}

function POFirstPageHeader({
  purchaseOrder: po,
  brand,
}: {
  purchaseOrder: PurchaseOrder;
  brand: PurchaseOrderTemplateCompany;
}) {
  return (
    <>
      <header className="invoice-print-header">
        <div className="invoice-brand">
          <img src={brand.logoUrl || DOCUMENT_COMPANY.logoUrl} alt={`${brand.name} logo`} />
          <div>
            <h2>{brand.name}</h2>
            <p>{brand.address}</p>
            <p>{brand.phone} · {brand.email}</p>
          </div>
        </div>
        <div className="invoice-title">
          <h1>Purchase Order</h1>
          <strong>{po.poNumber}</strong>
          <small>Order date · {formatDate(po.orderDate)}</small>
          {po.expectedDeliveryDate && <small>Expected delivery · {formatDate(po.expectedDeliveryDate)}</small>}
          <span className="procurement-status">{po.status.replaceAll('_', ' ')}</span>
        </div>
      </header>

      <section className="invoice-parties">
        <div className="invoice-info-card">
          <h2>Supplier</h2>
          <strong>{po.supplierName}</strong>
          {po.supplierCode && <p>Supplier code: {po.supplierCode}</p>}
          {po.supplierContactPerson && <p>Attn: {po.supplierContactPerson}</p>}
          {po.supplierAddress && <p>{po.supplierAddress}</p>}
          {po.supplierPhone && <p>{po.supplierPhone}</p>}
          {po.supplierEmail && <p>{po.supplierEmail}</p>}
        </div>
        <div className="invoice-info-card">
          <h2>Deliver To</h2>
          <strong>{brand.name}</strong>
          <p>Currency: {po.currency || 'LKR'}</p>
          {po.paymentTerms && <p>Payment terms: {po.paymentTerms}</p>}
        </div>
      </section>

      <dl className="procurement-meta">
        <div><dt>PO Number</dt><dd>{po.poNumber}</dd></div>
        <div><dt>PO Date</dt><dd>{formatDate(po.orderDate)}</dd></div>
        <div><dt>Expected Delivery</dt><dd>{po.expectedDeliveryDate ? formatDate(po.expectedDeliveryDate) : '—'}</dd></div>
        <div><dt>Payment Terms</dt><dd>{po.paymentTerms}</dd></div>
      </dl>
    </>
  );
}

function POContinuationHeader({
  purchaseOrder: po,
  page,
  brand,
}: {
  purchaseOrder: PurchaseOrder;
  page: POPageData;
  brand: PurchaseOrderTemplateCompany;
}) {
  return (
    <header className="invoice-print-header">
      <div className="invoice-brand">
        <img src={brand.logoUrl || DOCUMENT_COMPANY.logoUrl} alt={`${brand.name} logo`} />
        <div><h2>{brand.name}</h2><p>Purchase order · {po.poNumber}</p></div>
      </div>
      <div className="invoice-title"><h1>Purchase Order</h1><small>Page {page.pageNumber} of {page.totalPages}</small></div>
    </header>
  );
}
