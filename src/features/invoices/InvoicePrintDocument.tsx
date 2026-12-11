import type { InvoicePdfData } from '../../api/invoices/invoices.types';
import { formatCurrency, formatDate } from '../../utils/formatters';

interface InvoicePrintDocumentProps { data: InvoicePdfData }

export function InvoicePrintDocument({ data }: InvoicePrintDocumentProps) {
  const pages: InvoicePdfData['invoice']['items'][] = [data.invoice.items.slice(0, 10)];
  for (let offset = 10; offset < data.invoice.items.length; offset += 15) {
    pages.push(data.invoice.items.slice(offset, offset + 15));
  }

  return <>
    <section id="invoice-print" aria-label="Printable invoice">
      {pages.map((items, index) => {
        const page = index + 1;
        const last = page === pages.length;
        return <article className="invoice-print-page" key={page}>
          <header className="invoice-print-header">
            <div className="invoice-brand"><img src={data.company.logoUrl} alt="DNS company logo" /><div>
              <h1>{data.company.name}</h1><p>{data.company.address}</p><p>{data.company.phone} · {data.company.email}</p><p>{data.company.website}</p>
            </div></div>
            <div className="invoice-title"><span>INVOICE</span><strong>{data.invoice.invoiceNumber}</strong><small>Invoice date&nbsp; {formatDate(data.invoice.invoiceDate)}</small><small>Order&nbsp; {data.invoice.orderNumber}</small></div>
          </header>
          <section className="invoice-parties">
            <div className="invoice-info-card"><h2>Bill To</h2><strong>{data.invoice.customerName}</strong><p>{data.invoice.billingAddress || ''}</p></div>
            <div className="invoice-info-card"><h2>Ship To</h2><strong>{data.invoice.shippingAddress ? data.invoice.customerName : ''}</strong><p>{data.invoice.shippingAddress || ''}</p></div>
          </section>
          <section className="invoice-meta">
            <div><span>P.O. Number</span><strong>{data.invoice.poNumber || ''}</strong></div>
            <div><span>Terms</span><strong>{data.invoice.terms}</strong></div>
            <div><span>Rep</span><strong>{data.invoice.representative || ''}</strong></div>
            <div><span>Ship</span><strong>{data.invoice.shipDate ? formatDate(data.invoice.shipDate) : ''}</strong></div>
          </section>
          <table className="invoice-items-table"><colgroup><col className="qty-col"/><col className="code-col"/><col/><col className="uom-col"/><col className="price-col"/><col className="amount-col"/></colgroup>
            <thead><tr><th>Quantity</th><th>Item Code</th><th>Description</th><th>UOM</th><th>Price Each</th><th>Amount</th></tr></thead>
            <tbody>{items.map((item) => <tr key={item.id}><td>{item.qty}</td><td>{item.productCode}</td><td>{item.productName}{Number(item.discountPercentage) > 0 && <small>Discount {Number(item.discountPercentage).toFixed(2)}%</small>}</td><td>{item.uom || ''}</td><td>{formatCurrency(Number(item.unitPrice))}</td><td>{formatCurrency(Number(item.lineTotal))}</td></tr>)}</tbody>
          </table>
          {last && <div className="invoice-summary"><div><span>Subtotal</span><strong>{formatCurrency(Number(data.invoice.financials.subTotal))}</strong></div><div><span>Discount</span><strong>− {formatCurrency(Number(data.invoice.financials.discountTotal))}</strong></div><div className="invoice-total"><span>Total</span><strong>{formatCurrency(Number(data.invoice.financials.totalAmount))}</strong></div></div>}
          {last && data.invoice.notes && <p className="invoice-notes"><strong>Notes</strong><br />{data.invoice.notes}</p>}
          <footer className="invoice-print-footer"><span>{data.company.name} · {data.company.phone} · {data.company.email}</span><span>Page {page} of {pages.length}</span></footer>
        </article>;
      })}
    </section>
    <style>{`#invoice-print{display:none;color:#172554;font-family:Arial,Helvetica,sans-serif}.invoice-print-page{box-sizing:border-box;position:relative;display:flex;flex-direction:column;background:#fff;padding:12mm 13mm 16mm;min-height:273mm;color:#172554;font-size:10pt}.invoice-print-header{display:flex;justify-content:space-between;gap:12mm;padding-bottom:7mm;border-bottom:2px solid #243b7a}.invoice-brand{display:flex;align-items:flex-start;gap:5mm;max-width:68%}.invoice-brand img{width:24mm;height:24mm;object-fit:contain}.invoice-brand h1{margin:0 0 2mm;color:#172554;font-size:12pt;font-weight:700}.invoice-brand p{margin:1mm 0;color:#52627e;font-size:8.5pt;line-height:1.35}.invoice-title{text-align:right;display:flex;flex-direction:column;gap:2mm}.invoice-title span{color:#243b7a;font-size:20pt;font-weight:700;letter-spacing:.08em}.invoice-title strong{font-family:monospace;font-size:11pt}.invoice-title small{color:#52627e}.invoice-parties{display:grid;grid-template-columns:1fr 1fr;gap:7mm;margin-top:8mm}.invoice-info-card{min-height:28mm;padding:4mm;border:1px solid #d7deeb;border-radius:2mm}.invoice-info-card h2{margin:0 0 3mm;color:#243b7a;font-size:8pt;letter-spacing:.08em;text-transform:uppercase}.invoice-info-card strong{font-size:9.5pt}.invoice-info-card p{margin:2mm 0 0;white-space:pre-line;color:#52627e;font-size:9pt;line-height:1.4}.invoice-meta{display:grid;grid-template-columns:1.3fr 1.4fr 1fr 1fr;margin-top:6mm;border:1px solid #d7deeb;border-radius:2mm;overflow:hidden}.invoice-meta div{min-height:15mm;padding:2.5mm 3mm;border-right:1px solid #d7deeb}.invoice-meta div:last-child{border:0}.invoice-meta span,.invoice-meta strong{display:block}.invoice-meta span{margin-bottom:1.5mm;color:#62718b;font-size:7.5pt;text-transform:uppercase;letter-spacing:.04em}.invoice-meta strong{font-size:8.5pt;overflow-wrap:anywhere}.invoice-items-table{width:100%;margin-top:7mm;border-collapse:collapse;table-layout:fixed;font-size:8.5pt}.invoice-items-table .qty-col{width:12%}.invoice-items-table .code-col{width:15%}.invoice-items-table .uom-col{width:9%}.invoice-items-table .price-col,.invoice-items-table .amount-col{width:16%}.invoice-items-table th{padding:3mm 2mm;background:#eef2fa;border-top:1px solid #cbd5e1;border-bottom:1px solid #cbd5e1;color:#243b7a;text-align:left;font-size:7.5pt;text-transform:uppercase;letter-spacing:.03em}.invoice-items-table th:first-child,.invoice-items-table td:first-child{text-align:center}.invoice-items-table th:nth-last-child(-n+2),.invoice-items-table td:nth-last-child(-n+2){text-align:right}.invoice-items-table td{padding:3mm 2mm;border-bottom:1px solid #e2e8f0;vertical-align:top;overflow-wrap:anywhere}.invoice-items-table tbody tr{break-inside:avoid;page-break-inside:avoid}.invoice-items-table td small{display:block;margin-top:1mm;color:#64748b;font-size:7.5pt}.invoice-summary{width:68mm;margin:8mm 0 0 auto;color:#334155;font-size:9pt}.invoice-summary>div{display:flex;justify-content:space-between;padding:1.5mm 0}.invoice-summary strong{font-variant-numeric:tabular-nums}.invoice-summary .invoice-total{margin-top:2mm;padding:3mm 0;border-top:2px solid #243b7a;color:#172554;font-size:13pt;font-weight:700}.invoice-notes{margin-top:6mm;padding:3mm;background:#f8fafc;color:#475569;font-size:8.5pt;white-space:pre-wrap}.invoice-print-footer{display:flex;justify-content:space-between;gap:5mm;margin-top:auto;padding-top:4mm;border-top:1px solid #d7deeb;color:#64748b;font-size:7.5pt}.invoice-print-page:not(:last-child){break-after:page;page-break-after:always}@media screen{#invoice-print{display:none}}@media print{@page{size:A4 portrait;margin:0}body{background:#fff!important;-webkit-print-color-adjust:exact;print-color-adjust:exact}.screen-only,main>:not(#invoice-print){display:none!important}#invoice-print{display:block!important}.invoice-print-page{height:297mm;min-height:297mm;max-height:297mm;overflow:hidden}.invoice-items-table{break-inside:auto}.invoice-print-footer{flex-shrink:0}}`}</style>
  </>;
}
