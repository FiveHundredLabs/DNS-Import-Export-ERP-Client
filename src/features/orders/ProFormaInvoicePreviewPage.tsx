import { AlertCircle, ArrowLeft, Printer } from 'lucide-react';
import { useNavigate, useParams } from 'react-router-dom';
import { Button } from '../../components/ui/button';
import { useOrderQuery } from '../../api/orders/orders.hooks';
import { formatCurrency, formatDate } from '../../utils/formatters';
import type { SalesOrder } from '../../types/order';

function getOrderCreditTerms(order: SalesOrder): string {
  const days = order.requestedCreditDays ?? order.creditDaysRequested ?? order.customerCreditDaysSnapshot;
  const terms = order.paymentTerms?.trim();
  if (terms && days > 0) return `${terms} (${days} days)`;
  if (terms) return terms;
  return days > 0 ? `${days} days credit` : 'Payment on delivery';
}

function ProFormaDocument({ order }: { order: SalesOrder }) {
  const subtotal = order.items.reduce(
    (sum, item) => sum + item.unitPriceSnapshot * item.orderedQuantity,
    0,
  );
  const discounts = order.items.reduce((sum, item) => sum + item.discountAmount, 0);

  return (
    <article className="proforma-sheet" aria-label={`Pro forma invoice preview for ${order.orderNumber}`}>
      <header className="proforma-document-header">
        <div className="proforma-company">
          <img src="/logo.png" alt="DNS ERP" />
          <div>
            <h1>DNS IMPORT &amp; EXPORT (PVT) LTD</h1>
            <p>Sales order pro forma</p>
          </div>
        </div>
        <div className="proforma-title-block">
          <div className="proforma-title">PRO FORMA INVOICE</div>
          <div className="proforma-reference">{order.orderNumber}</div>
          <div className="proforma-status">PREVIEW ONLY · NOT AN ISSUED INVOICE</div>
        </div>
      </header>

      <section className="proforma-meta-grid">
        <div className="proforma-meta-card">
          <h2>Bill to</h2>
          <strong>{order.customerNameSnapshot}</strong>
          {order.customerCodeSnapshot && <span>Customer code: {order.customerCodeSnapshot}</span>}
          {order.customerPhoneSnapshot && <span>{order.customerPhoneSnapshot}</span>}
          {order.customerAddressSnapshot && <span>{order.customerAddressSnapshot}</span>}
        </div>
        <div className="proforma-meta-card">
          <h2>Order details</h2>
          <span>Sales order: <strong>{order.orderNumber}</strong></span>
          <span>Order date: <strong>{formatDate(order.createdAt)}</strong></span>
          <span>Status: <strong>{order.status.replace(/_/g, ' ')}</strong></span>
          {order.customerPoNumber && <span>Customer PO: <strong>{order.customerPoNumber}</strong></span>}
          {order.requestedDeliveryDate && <span>Requested delivery: <strong>{formatDate(order.requestedDeliveryDate)}</strong></span>}
        </div>
        <div className="proforma-meta-card">
          <h2>Delivery &amp; credit terms</h2>
          <span>{order.deliveryAddress || 'No delivery address recorded'}</span>
          <span>Terms: <strong>{getOrderCreditTerms(order)}</strong></span>
          <span>Credit limit at order: <strong>{formatCurrency(order.customerCreditLimitSnapshot)}</strong></span>
          <span>Outstanding at order: <strong>{formatCurrency(order.customerOutstandingSnapshot)}</strong></span>
        </div>
      </section>

      <section className="proforma-lines-section">
        <div className="proforma-section-heading">
          <div>
            <h2>Approved order items</h2>
            <p>Quantities, selling prices, and discounts are taken from the Sales Order.</p>
          </div>
          <span>{order.items.length} line{order.items.length === 1 ? '' : 's'}</span>
        </div>
        {order.items.length > 0 ? (
          <table className="proforma-lines-table">
            <thead>
              <tr>
                <th className="proforma-index">#</th>
                <th>Product</th>
                <th className="proforma-number">Quantity</th>
                <th className="proforma-number">Unit price</th>
                <th className="proforma-number">Discount</th>
                <th className="proforma-number">Line total</th>
              </tr>
            </thead>
            <tbody>
              {order.items.map((item, index) => (
                <tr key={item.id}>
                  <td className="proforma-index">{index + 1}</td>
                  <td>
                    <strong>{item.productNameSnapshot}</strong>
                    <span className="proforma-sku">{item.skuSnapshot}</span>
                  </td>
                  <td className="proforma-number">{item.orderedQuantity.toLocaleString()} {item.uomSnapshot || 'PCS'}</td>
                  <td className="proforma-number">{formatCurrency(item.unitPriceSnapshot)}</td>
                  <td className="proforma-number">
                    {item.discountPercentage > 0 ? `${item.discountPercentage}%` : '—'}
                    {item.discountAmount > 0 && <span className="proforma-discount-value">− {formatCurrency(item.discountAmount)}</span>}
                  </td>
                  <td className="proforma-number proforma-line-total">{formatCurrency(item.lineTotal)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <p className="proforma-no-lines">No product lines were returned for this Sales Order.</p>
        )}
      </section>

      <section className="proforma-total-area">
        <div className="proforma-amount-words">
          <span>Sales Representative</span>
          <strong>{order.salesRepNameSnapshot || '—'}</strong>
          {order.notes && <p>Order notes: {order.notes}</p>}
        </div>
        <div className="proforma-totals">
          <div><span>Subtotal</span><strong>{formatCurrency(subtotal)}</strong></div>
          <div><span>Approved discounts</span><strong>− {formatCurrency(discounts)}</strong></div>
          {order.taxAmount > 0 && <div><span>Tax</span><strong>{formatCurrency(order.taxAmount)}</strong></div>}
          <div className="proforma-grand-total"><span>Order total</span><strong>{formatCurrency(order.totalAmount)}</strong></div>
        </div>
      </section>

      <footer className="proforma-document-footer">
        This is a read-only pro forma preview based on the Sales Order. It is not an invoice and does not record a sale.
      </footer>
    </article>
  );
}

export function ProFormaInvoicePreviewPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const query = useOrderQuery(id);
  const order = query.data;

  if (query.isLoading || (query.isFetching && !query.isFetchedAfterMount)) {
    return <div className="p-6 text-sm text-slate-600" role="status">Loading Sales Order for preview…</div>;
  }

  if (query.error || !order) {
    return (
      <div className="mx-auto max-w-2xl p-6">
        <div className="rounded-xl border border-rose-200 bg-white p-6 text-center shadow-sm">
          <AlertCircle className="mx-auto h-9 w-9 text-rose-500" />
          <h1 className="mt-3 text-lg font-semibold text-slate-900">Unable to load invoice preview</h1>
          <p className="mt-2 text-sm text-slate-600" role="alert">
            {query.error instanceof Error ? query.error.message : 'The Sales Order could not be found.'}
          </p>
          <Button className="mt-5" variant="outline" onClick={() => navigate(id ? `/orders/${id}` : '/orders')}>
            <ArrowLeft className="mr-2 h-4 w-4" /> Back to Sales Order
          </Button>
        </div>
      </div>
    );
  }

  return (
    <main className="proforma-page-shell min-h-screen bg-slate-100 px-3 py-5 sm:px-6">
      <style>{`
        .proforma-page-shell { color: #172033; }
        .proforma-toolbar { width: min(100%, 210mm); margin: 0 auto 16px; display: flex; justify-content: space-between; align-items: center; gap: 12px; }
        .proforma-sheet { box-sizing: border-box; width: min(100%, 210mm); min-height: 280mm; margin: 0 auto; padding: 15mm; background: white; border: 1px solid #dbe2ea; border-radius: 12px; box-shadow: 0 8px 28px rgba(15, 23, 42, .08); color: #172033; font-family: Arial, Helvetica, sans-serif; font-size: 10pt; }
        .proforma-document-header { display: flex; justify-content: space-between; gap: 18px; align-items: flex-start; padding-bottom: 18px; border-bottom: 2px solid #1e2d75; }
        .proforma-company { display: flex; align-items: center; gap: 12px; }
        .proforma-company img { width: 48px; height: 48px; object-fit: contain; }
        .proforma-company h1 { margin: 0; color: #172554; font-size: 13pt; font-weight: 800; letter-spacing: .01em; }
        .proforma-company p { margin: 5px 0 0; color: #64748b; font-size: 9pt; }
        .proforma-title-block { text-align: right; }
        .proforma-title { color: #1e2d75; font-size: 17pt; font-weight: 800; letter-spacing: .04em; }
        .proforma-reference { margin-top: 5px; font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 10pt; }
        .proforma-status { display: inline-block; margin-top: 8px; padding: 4px 7px; border: 1px solid #c7d2fe; border-radius: 4px; background: #eef2ff; color: #3730a3; font-size: 7pt; font-weight: 700; letter-spacing: .05em; }
        .proforma-meta-grid { display: grid; grid-template-columns: 1.15fr 1fr 1.1fr; gap: 12px; margin: 18px 0 24px; }
        .proforma-meta-card { display: flex; flex-direction: column; align-items: flex-start; gap: 5px; min-width: 0; padding: 12px; border: 1px solid #e2e8f0; border-radius: 7px; color: #475569; font-size: 8.5pt; overflow-wrap: anywhere; }
        .proforma-meta-card h2 { margin: 0 0 3px; color: #64748b; font-size: 7pt; font-weight: 800; letter-spacing: .09em; text-transform: uppercase; }
        .proforma-meta-card strong { color: #172033; font-weight: 700; }
        .proforma-lines-section { margin-top: 20px; }
        .proforma-section-heading { display: flex; justify-content: space-between; align-items: flex-end; gap: 10px; margin-bottom: 10px; }
        .proforma-section-heading h2 { margin: 0; color: #172033; font-size: 12pt; }
        .proforma-section-heading p { margin: 4px 0 0; color: #64748b; font-size: 8pt; }
        .proforma-section-heading > span { color: #64748b; font-size: 8pt; white-space: nowrap; }
        .proforma-lines-table { width: 100%; border-collapse: collapse; table-layout: auto; font-size: 8.5pt; }
        .proforma-lines-table th { padding: 9px 7px; border-top: 1px solid #cbd5e1; border-bottom: 1px solid #cbd5e1; background: #f8fafc; color: #475569; font-size: 7.5pt; font-weight: 700; text-align: left; }
        .proforma-lines-table td { padding: 10px 7px; border-bottom: 1px solid #e2e8f0; vertical-align: top; }
        .proforma-lines-table td strong { display: block; color: #172033; }
        .proforma-index { width: 26px; color: #64748b; text-align: center !important; }
        .proforma-number { text-align: right !important; white-space: nowrap; font-variant-numeric: tabular-nums; }
        .proforma-sku { display: block; margin-top: 3px; color: #64748b; font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 7.5pt; }
        .proforma-discount-value { display: block; margin-top: 3px; color: #64748b; font-size: 7pt; }
        .proforma-line-total { font-weight: 700; }
        .proforma-no-lines { padding: 18px; border: 1px dashed #cbd5e1; color: #64748b; text-align: center; }
        .proforma-total-area { display: flex; justify-content: space-between; gap: 24px; margin-top: 22px; }
        .proforma-amount-words { flex: 1; color: #64748b; font-size: 8pt; }
        .proforma-amount-words span, .proforma-amount-words strong { display: block; }
        .proforma-amount-words strong { margin-top: 4px; color: #172033; }
        .proforma-amount-words p { margin-top: 12px; white-space: pre-wrap; }
        .proforma-totals { width: 255px; max-width: 50%; }
        .proforma-totals > div { display: flex; justify-content: space-between; gap: 12px; padding: 6px 0; color: #475569; font-size: 8.5pt; }
        .proforma-totals strong { color: #172033; font-variant-numeric: tabular-nums; }
        .proforma-totals .proforma-grand-total { margin-top: 5px; padding-top: 10px; border-top: 2px solid #1e2d75; color: #172554; font-size: 11pt; font-weight: 800; }
        .proforma-totals .proforma-grand-total strong { color: #172554; }
        .proforma-document-footer { margin-top: 30px; padding-top: 10px; border-top: 1px solid #e2e8f0; color: #64748b; font-size: 7.5pt; text-align: center; }
        @media (max-width: 700px) { .proforma-meta-grid { grid-template-columns: 1fr; } .proforma-document-header { flex-direction: column; } .proforma-title-block { text-align: left; } .proforma-sheet { padding: 8mm; } .proforma-lines-table { font-size: 7pt; } .proforma-lines-table th, .proforma-lines-table td { padding: 6px 4px; } .proforma-total-area { flex-direction: column; } .proforma-totals { width: 100%; max-width: none; } }
        @page { size: A4 portrait; margin: 12mm; }
        @media print { html, body { background: #fff !important; } .proforma-page-shell { min-height: 0 !important; padding: 0 !important; background: #fff !important; } .proforma-screen-only { display: none !important; } .proforma-sheet { width: auto !important; min-height: 0 !important; margin: 0 !important; padding: 0 !important; border: 0 !important; border-radius: 0 !important; box-shadow: none !important; font-size: 9pt; } .proforma-document-header, .proforma-meta-grid, .proforma-section-heading, .proforma-total-area { break-inside: avoid; } .proforma-lines-table thead { display: table-header-group; } .proforma-lines-table tr { break-inside: avoid; } .proforma-lines-table th, .proforma-lines-table td { padding: 6px 5px; } .proforma-document-footer { position: static; } }
      `}</style>
      <div className="proforma-toolbar proforma-screen-only">
        <Button variant="ghost" onClick={() => navigate(`/orders/${encodeURIComponent(order.id)}`)}>
          <ArrowLeft className="mr-2 h-4 w-4" /> Back to Sales Order
        </Button>
        <Button onClick={() => window.print()}>
          <Printer className="mr-2 h-4 w-4" /> Print / Save PDF
        </Button>
      </div>
      <ProFormaDocument order={order} />
    </main>
  );
}
