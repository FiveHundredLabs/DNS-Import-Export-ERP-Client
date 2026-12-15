import { useMemo } from 'react';
import { createPortal } from 'react-dom';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '../../components/ui/dialog';
import { Button } from '../../components/ui/button';
import { GRN } from '../../types/inventory';
import { formatCurrency, formatDate } from '../../utils/formatters';
import type { CostedPriceItemInfo } from '../../services/PdfService';
import { DOCUMENT_COMPANY } from '../../constants/documentCompany';
import { printInvoiceDocument } from '../invoices/InvoicePrintDocument';
import { getGrnCostingExpenses, getGrnReceivingRemarks } from './utils/grnDocumentNotes';
import '../purchasing/purchasing-document.css';
import '../invoices/invoice-document.css';
import { Printer, X, ShieldCheck } from 'lucide-react';

export type { CostedPriceItemInfo };

interface PrintableGRNProps {
  grn: GRN;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  pricingData?: CostedPriceItemInfo[];
}

const money = (value: number) => formatCurrency(Number.isFinite(value) ? value : 0);

export function PrintableGRN({ grn, open, onOpenChange, pricingData }: PrintableGRNProps) {
  const allItems = grn.items || [];
  const totalReceived = allItems.reduce((sum, item) => sum + (item.receivedQuantity || 0), 0);
  const totalDamaged = allItems.reduce((sum, item) => sum + (item.damagedQuantity || 0), 0);
  const totalAccepted = Math.max(0, totalReceived - totalDamaged);
  const receivingRemarks = getGrnReceivingRemarks(grn.notes);
  const costingExpenses = getGrnCostingExpenses(grn.notes, grn.costing);
  const totalValue = grn.totalValue || allItems.reduce((sum, item) => {
    const unitCost = pricingData?.find((price) => price.productId === item.productId)?.unitCost ?? item.unitCostSnapshot ?? 0;
    return sum + Math.max(0, item.receivedQuantity - (item.damagedQuantity || 0)) * unitCost;
  }, 0);
  const pages = useMemo(() => {
    const items = grn.items || [];
    const chunks: typeof items[] = [items.slice(0, 10)];
    for (let offset = 10; offset < items.length; offset += 15) chunks.push(items.slice(offset, offset + 15));
    return chunks;
  }, [grn.items]);

  const renderPages = () => pages.map((items, pageIndex) => {
    const isFirst = pageIndex === 0;
    const isLast = pageIndex === pages.length - 1;
    return (
      <article className="invoice-print-page procurement-print-page" key={`page-${pageIndex + 1}`}>
        <div>
          <header className="invoice-print-header">
            <div className="invoice-brand">
              <img src={DOCUMENT_COMPANY.logoUrl} alt={`${DOCUMENT_COMPANY.name} logo`} />
              <div>
                <h2>{DOCUMENT_COMPANY.name}</h2>
                <p>{DOCUMENT_COMPANY.address}</p>
                <p>{DOCUMENT_COMPANY.phone} · {DOCUMENT_COMPANY.email}</p>
              </div>
            </div>
            <div className="invoice-title">
              <h1>Goods Received Note</h1>
              <strong>{grn.grnNumber || grn.id}</strong>
              <small>Received · {grn.receivedDate ? formatDate(grn.receivedDate) : '—'}</small>
              <span className="procurement-status">{grn.status.replaceAll('_', ' ')}</span>
            </div>
          </header>

          {isFirst ? (
            <>
              <section className="invoice-parties">
                <div className="invoice-info-card">
                  <h2>Supplier</h2>
                  <strong>{grn.supplierName || ''}</strong>
                  {grn.supplierAddress && <p>{grn.supplierAddress}</p>}
                  {grn.supplierContact && <p>{grn.supplierContact}</p>}
                  {grn.supplierEmail && <p>{grn.supplierEmail}</p>}
                </div>
                <div className="invoice-info-card">
                  <h2>Receiving Location</h2>
                  <strong>{grn.warehouseId || ''}</strong>
                  {grn.receivingLocationBay && <p>Bay · {grn.receivingLocationBay}</p>}
                  {grn.receivedByName && <p>Received by · {grn.receivedByName}</p>}
                </div>
              </section>

              <dl className="procurement-meta">
                <div><dt>GRN Number</dt><dd>{grn.grnNumber || grn.id}</dd></div>
                <div><dt>Purchase Order</dt><dd>{grn.purchaseOrderNumber || grn.poNumber || ''}</dd></div>
                <div><dt>Supplier Invoice</dt><dd>{grn.supplierInvoiceNumber || ''}</dd></div>
                <div><dt>Supplier Delivery Note</dt><dd>{grn.supplierDeliveryNoteNumber || ''}</dd></div>
              </dl>
              {grn.referenceNumber && <dl className="procurement-meta"><div><dt>Reference</dt><dd>{grn.referenceNumber}</dd></div><div><dt>Created</dt><dd>{grn.createdAt ? formatDate(grn.createdAt) : ''}</dd></div><div><dt>Received</dt><dd>{grn.receivedDate ? formatDate(grn.receivedDate) : ''}</dd></div><div><dt>Source</dt><dd>{grn.sourceType || ''}</dd></div></dl>}
            </>
          ) : (
            <dl className="procurement-meta">
              <div><dt>GRN Number</dt><dd>{grn.grnNumber || grn.id}</dd></div>
              <div><dt>Purchase Order</dt><dd>{grn.purchaseOrderNumber || grn.poNumber || ''}</dd></div>
              <div><dt>Page</dt><dd>{pageIndex + 1} of {pages.length}</dd></div>
              <div><dt>Status</dt><dd>{grn.status.replaceAll('_', ' ')}</dd></div>
            </dl>
          )}

          <table className="procurement-items-table grn-items-table">
            <colgroup>
              <col style={{ width: '5%' }} /><col style={{ width: '28%' }} /><col style={{ width: '7%' }} />
              <col style={{ width: '9%' }} /><col style={{ width: '9%' }} /><col style={{ width: '9%' }} />
              <col style={{ width: '9%' }} /><col style={{ width: '12%' }} /><col style={{ width: '12%' }} />
            </colgroup>
            <thead>
              <tr>
                <th>#</th><th>Product / SKU</th><th>UOM</th><th className="numeric">Expected</th>
                <th className="numeric">Received</th><th className="numeric">Damaged</th>
                <th className="numeric">Accepted</th><th className="numeric">Unit Cost</th><th className="numeric">Line Value</th>
              </tr>
            </thead>
            <tbody>
              {items.map((item) => {
                const netQuantity = Math.max(0, item.receivedQuantity - (item.damagedQuantity || 0));
                const priceInfo = pricingData?.find((price) => price.productId === item.productId);
                const unitCost = priceInfo?.unitCost ?? item.unitCostSnapshot ?? 0;
                const lineValue = netQuantity * unitCost;
                const unitCodes = item.unitRecords?.map((unit) => unit.serialNumber || unit.unitBarcode).filter(Boolean)
                  ?? item.serialNumbers ?? item.unitBarcodes ?? [];
                return (
                  <tr key={item.id || item.productId}>
                    <td>{items.indexOf(item) + 1 + (pageIndex === 0 ? 0 : 10 + (pageIndex - 1) * 15)}</td>
                    <td>{item.productNameSnapshot || item.productId}<small className="mono">{item.skuSnapshot}</small>
                      {priceInfo && <small>Selling price · {money(priceInfo.sellingPrice)}</small>}
                      {unitCodes.length > 0 && <small className="grn-serials">Unit identifiers · {unitCodes.join(', ')}</small>}
                    </td>
                    <td>{item.uom || ''}</td>
                    <td className="numeric">{item.expectedQuantity}</td>
                    <td className="numeric">{item.receivedQuantity}</td>
                    <td className="numeric">{item.damagedQuantity || 0}</td>
                    <td className="numeric">{netQuantity}</td>
                    <td className="numeric">{money(unitCost)}</td>
                    <td className="numeric">{money(lineValue)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>

          {isLast && (
            <>
              <section className="invoice-info-card grn-page-totals">
                <h2>Receiving Summary</h2>
                <div className="grn-summary-values">
                  <span>Received <strong>{totalReceived}</strong></span>
                  <span>Damaged <strong>{totalDamaged}</strong></span>
                  <span>Accepted <strong>{totalAccepted}</strong></span>
                  <span>Received value <strong>{money(totalValue)}</strong></span>
                </div>
              </section>
              {receivingRemarks && <div className="procurement-note"><strong>Receiving remarks</strong><p>{receivingRemarks}</p></div>}
              {costingExpenses.length > 0 && (
                <section className="invoice-info-card grn-costing-expenses" aria-label="Landed cost expenses">
                  <h2>Landed Cost Expenses</h2>
                  <table className="procurement-items-table">
                    <thead><tr><th>Expense</th><th className="numeric">Amount</th></tr></thead>
                    <tbody>
                      {costingExpenses.map((expense, index) => (
                        <tr key={`${expense.name}-${index}`}>
                          <td>{expense.name}</td>
                          <td className="numeric">{money(expense.amount)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </section>
              )}
              {grn.deliveryNotes && <div className="procurement-note"><strong>Delivery notes</strong><br />{grn.deliveryNotes}</div>}
              {grn.inspection?.notes && <div className="procurement-note"><strong>Inspection notes</strong><br />{grn.inspection.notes}</div>}

              <section className="procurement-approval-grid" aria-label="GRN receipt and approval record">
                <div className="procurement-approval-card">
                  <h3>Received and recorded by</h3>
                  <p>{grn.receivedByName || ''}</p>
                  {grn.receivedDate && <small>{formatDate(grn.receivedDate)}</small>}
                </div>
                <div className="procurement-approval-card">
                  <h3>Stock Manager approval</h3>
                  <p>{grn.stockManagerApproval?.approvedByName || grn.approvedByName || ''}</p>
                  {(grn.stockManagerApproval?.approvedAt || grn.approvedAt) && <small>{formatDate(grn.stockManagerApproval?.approvedAt || grn.approvedAt || '')} · Approved</small>}
                  {!grn.stockManagerApproval?.approvedAt && !grn.approvedAt && <small>Approval not recorded</small>}
                </div>
              </section>
              {grn.status === 'APPROVED' || grn.status === 'COSTED' || grn.status === 'PRICED' ? (
                <p className="grn-approved-note"><ShieldCheck aria-hidden="true" /> Stock Manager approved · {grn.approvedAt ? formatDate(grn.approvedAt) : 'approval recorded'}</p>
              ) : (
                <p className="grn-draft-note">Preview · This GRN has not reached an approved status.</p>
              )}
            </>
          )}
        </div>

        <footer className="invoice-print-footer">
          <p>Computer-generated Goods Received Note · {grn.grnNumber || grn.id}</p>
          <span>Page {pageIndex + 1} of {pages.length}</span>
        </footer>
      </article>
    );
  });

  const content = (
    <section className="invoice-document invoice-print-output" aria-label="Printable Goods Received Note">
      {renderPages()}
    </section>
  );

  const handlePrint = async () => {
    try {
      await printInvoiceDocument();
    } catch {
      window.print();
    }
  };

  return (
    <>
      {open && createPortal(content, document.body)}
      <Dialog open={open} onOpenChange={onOpenChange} size="full" maxWidth="max-w-5xl" className="p-0 overflow-hidden bg-slate-100 max-h-[94vh] flex flex-col">
        <DialogContent className="max-w-5xl w-full max-h-[94vh] flex flex-col p-0 overflow-hidden bg-slate-100 space-y-0">
          <DialogHeader className="px-5 py-3 border-b border-slate-200 bg-white flex flex-row items-center justify-between shrink-0 print:hidden mb-0">
            <div>
              <DialogTitle className="text-base font-bold text-slate-900">GRN document preview</DialogTitle>
              <p className="mt-1 text-xs text-slate-500">{grn.grnNumber || grn.id} · {grn.status.replaceAll('_', ' ')}</p>
            </div>
            <div className="flex items-center gap-2 pr-8">
              <Button type="button" onClick={() => void handlePrint()} className="gap-2">
                <Printer className="h-4 w-4" /> Print / Save PDF
              </Button>
              <Button type="button" variant="ghost" onClick={() => onOpenChange(false)} aria-label="Close GRN preview">
                <X className="h-4 w-4" />
              </Button>
            </div>
          </DialogHeader>
          <div className="flex-1 overflow-y-auto p-3 sm:p-5 print:hidden">
            <section className="invoice-document invoice-preview procurement-preview" aria-label="GRN print preview">
              {renderPages()}
            </section>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}

export default PrintableGRN;
