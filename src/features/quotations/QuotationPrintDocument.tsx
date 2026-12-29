import { createPortal } from 'react-dom';
import type { QuotationDocumentData } from '../../api/quotations/quotations.types';
import { formatCurrency, formatDate } from '../../utils/formatters';

interface QuotationPrintDocumentProps {
  data: QuotationDocumentData;
  preview?: boolean;
  publicFooterNote?: string;
}

const money = (amount: number) => formatCurrency(Number.isFinite(amount) ? amount : 0);

export async function printQuotationDocument() {
  const logos = document.querySelectorAll<HTMLImageElement>('.invoice-print-output .invoice-brand img');
  await Promise.all(Array.from(logos, (logo) => logo.decode().catch(() => undefined)));
  window.print();
}

export function QuotationPrintDocument({
  data,
  preview = false,
  publicFooterNote,
}: QuotationPrintDocumentProps) {
  const { company, quotation } = data;
  const pageItems = [quotation.items.slice(0, 10)];
  for (let offset = 10; offset < quotation.items.length; offset += 15) {
    pageItems.push(quotation.items.slice(offset, offset + 15));
  }

  const pages = pageItems.map((items, index) => {
    const isFirstPage = index === 0;
    const isLastPage = index === pageItems.length - 1;

    return (
      <article className="invoice-print-page" key={index}>
        <header className="invoice-print-header">
          <div className="invoice-brand">
            <img src={company.logoUrl || '/logo.png'} alt={`${company.name} logo`} />
            <div>
              <h2>{company.name}</h2>
              <p>{company.address}</p>
              <p>{company.phone} · {company.email}</p>
            </div>
          </div>
          <div className="invoice-title">
            <h1>Quotation</h1>
            <strong>{quotation.quotationNumber}</strong>
            <small>Quotation date · {formatDate(quotation.createdAt)}</small>
            <small>Valid until · {formatDate(quotation.validUntil)}</small>
          </div>
        </header>

        {isFirstPage && (
          <>
            <section className="invoice-parties">
              <div className="invoice-info-card">
                <h2>Bill To</h2>
                <strong>{quotation.customerNameSnapshot}</strong>
                {quotation.customerCodeSnapshot && <p>Customer code: {quotation.customerCodeSnapshot}</p>}
                {quotation.customerAddressSnapshot && <p>{quotation.customerAddressSnapshot}</p>}
                {quotation.customerPhoneSnapshot && <p>{quotation.customerPhoneSnapshot}</p>}
              </div>
              <div className="invoice-info-card">
                <h2>Prepared By</h2>
                <strong>{quotation.salesRepNameSnapshot}</strong>
              </div>
            </section>
            <dl className="invoice-meta quotation-meta">
              <div><dt>Quotation Date</dt><dd>{formatDate(quotation.createdAt)}</dd></div>
              <div><dt>Valid Until</dt><dd>{formatDate(quotation.validUntil)}</dd></div>
              <div>
                <dt>Credit Terms</dt>
                <dd>{quotation.creditDays != null ? `${quotation.creditDays} Days Credit` : ''}</dd>
              </div>
            </dl>
          </>
        )}

        <table className="invoice-items-table">
          <colgroup>
            <col className="qty-col" />
            <col className="code-col" />
            <col />
            <col className="uom-col" />
            <col className="price-col" />
            <col className="amount-col" />
          </colgroup>
          <thead>
            <tr>
              <th scope="col">Quantity</th>
              <th scope="col">Item Code</th>
              <th scope="col">Description</th>
              <th scope="col">UOM</th>
              <th scope="col">Price Each</th>
              <th scope="col">Amount</th>
            </tr>
          </thead>
          <tbody>
            {items.map((item) => (
              <tr key={item.id}>
                <td>{item.quantity}</td>
                <td>{item.skuSnapshot}</td>
                <td>
                  {item.productNameSnapshot}
                  {Number(item.discountPercentage) > 0 && (
                    <small>Discount {Number(item.discountPercentage).toFixed(2)}%</small>
                  )}
                </td>
                <td>{item.uomSnapshot}</td>
                <td>{money(item.unitPriceSnapshot)}</td>
                <td>{money(item.lineTotal)}</td>
              </tr>
            ))}
          </tbody>
        </table>

        {isLastPage && (
          <>
            <dl className="invoice-summary">
              <div><dt>Subtotal</dt><dd>{money(quotation.subtotal)}</dd></div>
              {quotation.discountAmount > 0 && (
                <div><dt>Discount</dt><dd>− {money(quotation.discountAmount)}</dd></div>
              )}
              {quotation.taxAmount > 0 && (
                <div><dt>Tax</dt><dd>{money(quotation.taxAmount)}</dd></div>
              )}
              <div className="invoice-total"><dt>Total</dt><dd>{money(quotation.totalAmount)}</dd></div>
            </dl>
            {quotation.termsAndConditions && (
              <p className="invoice-notes"><strong>Terms &amp; Conditions</strong><br />{quotation.termsAndConditions}</p>
            )}
            {quotation.notes && (
              <p className="invoice-notes"><strong>Notes</strong><br />{quotation.notes}</p>
            )}
          </>
        )}

        <footer className={publicFooterNote ? 'invoice-print-footer invoice-print-footer--with-credit' : 'invoice-print-footer'}>
          <div className="invoice-print-footer-row">
            <p>This is a computer-generated quotation.</p>
            <span>Page {index + 1} of {pageItems.length}</span>
          </div>
          {publicFooterNote && <div className="public-document-credit">{publicFooterNote}</div>}
        </footer>
      </article>
    );
  });

  return (
    <>
      {preview && <section className="invoice-document invoice-preview" aria-label="Quotation preview">{pages}</section>}
      {createPortal(
        <section className="invoice-document invoice-print-output" aria-label="Printable quotation">{pages}</section>,
        document.body,
      )}
    </>
  );
}
