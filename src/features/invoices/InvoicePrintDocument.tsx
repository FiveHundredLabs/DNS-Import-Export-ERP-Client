import { createPortal } from 'react-dom';
import type { InvoiceDocumentData } from '../../api/invoices/invoices.types';
import { formatCurrency, formatDate } from '../../utils/formatters';

interface InvoicePrintDocumentProps {
  data: InvoiceDocumentData;
  variant?: 'invoice' | 'proforma';
  preview?: boolean;
  publicFooterNote?: string;
}

const money = (amount: string | number) => formatCurrency(Number(amount));

export async function printInvoiceDocument() {
  const logos = document.querySelectorAll<HTMLImageElement>('.invoice-print-output .invoice-brand img');
  await Promise.all(Array.from(logos, (logo) => logo.decode().catch(() => undefined)));
  window.print();
}

export function InvoicePrintDocument({
  data,
  variant = 'invoice',
  preview = false,
  publicFooterNote,
}: InvoicePrintDocumentProps) {
  const { company, invoice } = data;
  const isProForma = variant === 'proforma';
  const title = isProForma ? 'Pro Forma Invoice' : 'Invoice';
  const meta = ([
    ['Purchase order', invoice.poNumber],
    ['Payment terms', invoice.terms],
    ['Rep', invoice.representative],
    ['Due date', !isProForma && invoice.dueDate && formatDate(invoice.dueDate)],
    [isProForma ? 'Requested delivery' : 'Ship date', invoice.shipDate && formatDate(invoice.shipDate)],
  ] as const).filter(([, value]) => Boolean(value));
  const pages = [invoice.items.slice(0, 10)];
  for (let offset = 10; offset < invoice.items.length; offset += 15) {
    pages.push(invoice.items.slice(offset, offset + 15));
  }

  const documentPages = pages.map((items, index) => {
    const last = index === pages.length - 1;
    return (
      <article className="invoice-print-page" key={index}>
        <header className="invoice-print-header">
          <div className="invoice-brand">
            <img src={company.logoUrl || `${import.meta.env.BASE_URL}logo.png`} alt="DNS Import & Export company logo" />
            <div>
              <h2>{company.name}</h2>
              <p>{company.address}</p>
              <p>{company.phone} · {company.email}</p>
            </div>
          </div>
          <div className="invoice-title">
            <h1>{title}</h1>
            <strong>{invoice.invoiceNumber}</strong>
            <small>{isProForma ? 'Order date' : 'Invoice date'} · {formatDate(invoice.invoiceDate)}</small>
            {invoice.orderNumber && invoice.orderNumber !== invoice.invoiceNumber && <small>Order · {invoice.orderNumber}</small>}
            {invoice.deliveryNoteNumber && <small>Delivery · {invoice.deliveryNoteNumber}</small>}
          </div>
        </header>

        {index === 0 && (
          <>
            <section className="invoice-parties">
              <div className="invoice-info-card">
                <h2>Bill To</h2>
                <strong>{invoice.customerName}</strong>
                {invoice.customerCode && <p>{invoice.customerCode}</p>}
                {invoice.billingAddress && <p>{invoice.billingAddress}</p>}
                {invoice.customerPhone && <p>{invoice.customerPhone}</p>}
              </div>
              {invoice.shippingAddress && invoice.shippingAddress !== invoice.billingAddress && (
                <div className="invoice-info-card">
                  <h2>Ship To</h2>
                  <strong>{invoice.customerName}</strong>
                  <p>{invoice.shippingAddress}</p>
                </div>
              )}
            </section>
            {meta.length > 0 && (
              <dl className="invoice-meta invoice-meta--compact">
                {meta.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}
              </dl>
            )}
          </>
        )}

        <table className="invoice-items-table">
          <colgroup><col className="qty-col" /><col className="code-col" /><col /><col className="uom-col" /><col className="price-col" /><col className="amount-col" /></colgroup>
          <thead>
            <tr>
              <th scope="col">Quantity</th><th scope="col">Item Code</th><th scope="col">Description</th>
              <th scope="col">UOM</th><th scope="col">Price Each</th><th scope="col">Amount</th>
            </tr>
          </thead>
          <tbody>
            {items.map((item) => (
              <tr key={item.id}>
                <td>{item.qty}</td>
                <td>{item.productCode}</td>
                <td>
                  {item.productName}
                  {Number(item.discountPercentage) > 0 && <small>Discount {Number(item.discountPercentage).toFixed(2)}%</small>}
                </td>
                <td>{item.uom}</td>
                <td>{money(item.unitPrice)}</td>
                <td>{money(item.lineTotal)}</td>
              </tr>
            ))}
          </tbody>
        </table>

        {last && (
          <>
            <dl className="invoice-summary">
              <div><dt>Subtotal</dt><dd>{money(invoice.financials.subTotal)}</dd></div>
              {Number(invoice.financials.discountTotal) > 0 && (
                <div><dt>Discount</dt><dd>− {money(invoice.financials.discountTotal)}</dd></div>
              )}
              <div className="invoice-total"><dt>Total</dt><dd>{money(invoice.financials.totalAmount)}</dd></div>
            </dl>
            {invoice.notes && <p className="invoice-notes"><strong>Notes</strong><br />{invoice.notes}</p>}
          </>
        )}

        <footer className={publicFooterNote ? 'invoice-print-footer invoice-print-footer--with-credit' : 'invoice-print-footer'}>
          <div className="invoice-print-footer-row">
            <p>This is a computer-generated invoice and does not require a signature.</p>
            <span>Page {index + 1} of {pages.length}</span>
          </div>
          {publicFooterNote && <div className="public-document-credit">{publicFooterNote}</div>}
        </footer>
      </article>
    );
  });

  return (
    <>
      {preview && <section className="invoice-document invoice-preview" aria-label={title}>{documentPages}</section>}
      {createPortal(
        <section className="invoice-document invoice-print-output" aria-label={title}>{documentPages}</section>,
        document.body,
      )}
    </>
  );
}
