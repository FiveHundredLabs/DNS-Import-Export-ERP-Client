import { useMemo } from 'react';
import { createPortal } from 'react-dom';
import { useQuery } from '@tanstack/react-query';
import { AlertCircle, Printer, Truck, X } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '../../../components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '../../../components/ui/dialog';
import { DOCUMENT_COMPANY } from '../../../constants/documentCompany';
import { deliveryNotesApi } from '../../../api/delivery-notes/delivery-notes.api';
import { deliveryNoteQueryKeys } from '../../../api/delivery-notes/delivery-notes.hooks';
import type { DeliveryNoteApi, DeliveryNoteUnitApi } from '../../../api/delivery-notes/delivery-notes.types';
import { formatDate } from '../../../utils/formatters';
import { printInvoiceDocument } from '../../invoices/InvoicePrintDocument';
import './delivery-note-document.css';
import '../../invoices/invoice-document.css';

interface PrintableDeliveryNoteProps {
  note: DeliveryNoteApi;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

const UNIT_PAGE_SIZES = { first: 8, continuation: 15 } as const;

function statusLabel(status: DeliveryNoteUnitApi['status'], condition?: DeliveryNoteUnitApi['returnCondition']) {
  if (status === 'DELIVERED') return 'Delivered';
  if (status === 'REJECTED') return condition === 'DAMAGED' ? 'Returned · damaged' : 'Returned';
  return 'In transit';
}

function statusClass(status: DeliveryNoteUnitApi['status']) {
  if (status === 'DELIVERED') return 'delivery-unit-status is-delivered';
  if (status === 'REJECTED') return 'delivery-unit-status is-returned';
  return 'delivery-unit-status is-transit';
}

function documentStatusClass(status: DeliveryNoteApi['status']) {
  if (status === 'DELIVERED' || status === 'REJECTION_APPROVED') return 'delivery-document-status is-complete';
  if (status === 'REJECTION_PENDING_APPROVAL' || status === 'CANCELLATION_PENDING') return 'delivery-document-status is-pending';
  if (status === 'REJECTED' || status === 'CANCELLED') return 'delivery-document-status is-cancelled';
  return 'delivery-document-status is-transit';
}

function findOrderLine(note: DeliveryNoteApi, unit: DeliveryNoteUnitApi) {
  const items = note.order?.items ?? [];
  if (unit.orderProductId) return items.find((item) => item.id === unit.orderProductId);
  return items.find((item) => item.productId === unit.unit.product.id &&
    (!item.stockBatchId || !unit.unit.stockBatchId || item.stockBatchId === unit.unit.stockBatchId));
}

export function PrintableDeliveryNote({ note, open, onOpenChange }: PrintableDeliveryNoteProps) {
  const unitQuery = useQuery({
    queryKey: [...deliveryNoteQueryKeys.detail(note.id), 'print-units'],
    queryFn: async ({ signal }) => {
      const firstPage = await deliveryNotesApi.units(note.id, { page: 1, limit: 100 }, signal);
      const units = [...firstPage.data];
      for (let page = 2; page <= firstPage.meta.totalPages; page += 1) {
        const result = await deliveryNotesApi.units(note.id, { page, limit: 100 }, signal);
        units.push(...result.data);
      }
      if (units.length !== firstPage.meta.total) {
        throw new Error('The complete delivery unit list could not be loaded.');
      }
      return units;
    },
    enabled: open,
    staleTime: 30_000,
  });

  const units = unitQuery.data ?? [];
  const pages = useMemo(() => {
    const chunks: DeliveryNoteUnitApi[][] = [];
    const firstSize = UNIT_PAGE_SIZES.first;
    chunks.push(units.slice(0, firstSize));
    for (let offset = firstSize; offset < units.length; offset += UNIT_PAGE_SIZES.continuation) {
      chunks.push(units.slice(offset, offset + UNIT_PAGE_SIZES.continuation));
    }
    return chunks;
  }, [units]);

  const deliveredCount = units.filter((unit) => unit.status === 'DELIVERED').length;
  const returnedCount = units.filter((unit) => unit.status === 'REJECTED').length;
  const dispatchedAt = note.dispatchedAt ?? note.createdAt;
  const customer = note.order?.customer;
  const statusText = note.status.replace(/_/g, ' ');

  const renderPages = () => pages.map((pageUnits, pageIndex) => {
    const isFirstPage = pageIndex === 0;
    const offset = pageIndex === 0 ? 0 : UNIT_PAGE_SIZES.first + (pageIndex - 1) * UNIT_PAGE_SIZES.continuation;
    const isLastPage = pageIndex === pages.length - 1;

    return (
      <article className="invoice-print-page delivery-print-page" key={`page-${pageIndex + 1}`}>
        <div>
          <header className="invoice-print-header">
            <div className="invoice-brand">
              <img src={DOCUMENT_COMPANY.logoUrl} alt={`${DOCUMENT_COMPANY.name} logo`} />
              <div>
                <h2>{DOCUMENT_COMPANY.name}</h2>
                {isFirstPage ? (
                  <>
                    <p>{DOCUMENT_COMPANY.address}</p>
                    <p>{DOCUMENT_COMPANY.phone} · {DOCUMENT_COMPANY.email}</p>
                  </>
                ) : <p>Delivery Note · {note.deliveryNoteNumber}</p>}
              </div>
            </div>
            <div className="invoice-title">
              <h1>Delivery Note</h1>
              <strong>{note.deliveryNoteNumber}</strong>
              <small>Dispatch date · {formatDate(dispatchedAt)}</small>
              {note.order?.orderNumber && <small>Sales order · {note.order.orderNumber}</small>}
              <span className={documentStatusClass(note.status)}>{statusText}</span>
            </div>
          </header>

          {isFirstPage ? (
            <>
              <section className="invoice-parties">
                <div className="invoice-info-card">
                  <h2>Customer</h2>
                  <strong>{customer?.companyName ?? ''}</strong>
                  {customer?.customerCode && <p>Customer code · {customer.customerCode}</p>}
                  {customer?.primaryContactNumber && <p>{customer.primaryContactNumber}</p>}
                  {customer?.registrationAddress && <p>{customer.registrationAddress}</p>}
                </div>
                <div className="invoice-info-card">
                  <h2>Deliver To</h2>
                  <strong>{customer?.companyName ?? ''}</strong>
                  <p>{note.deliveryAddress}</p>
                </div>
              </section>

              <dl className="invoice-meta delivery-note-meta">
                <div><dt>Sales Order</dt><dd>{note.order?.orderNumber ?? ''}</dd></div>
                <div><dt>Delivery Person</dt><dd>{note.deliveryPerson}</dd></div>
                <div><dt>Contact</dt><dd>{note.deliveryPersonContact ?? ''}</dd></div>
                <div><dt>Vehicle</dt><dd>{note.vehicleNumber ?? ''}</dd></div>
              </dl>
              {note.dispatchNote && <p className="delivery-dispatch-note"><strong>Dispatch note</strong> · {note.dispatchNote}</p>}

              <section className="delivery-summary" aria-label="Delivery quantities">
                <div><span>Dispatched</span><strong>{units.length}</strong></div>
                <div><span>Delivered</span><strong>{deliveredCount}</strong></div>
                <div><span>Returned</span><strong>{returnedCount}</strong></div>
                <div><span>Awaiting outcome</span><strong>{Math.max(0, units.length - deliveredCount - returnedCount)}</strong></div>
              </section>
            </>
          ) : (
            <dl className="invoice-meta delivery-note-meta delivery-continuation-meta">
              <div><dt>Sales Order</dt><dd>{note.order?.orderNumber ?? ''}</dd></div>
              <div><dt>Customer</dt><dd>{customer?.companyName ?? ''}</dd></div>
              <div><dt>Dispatch Date</dt><dd>{formatDate(dispatchedAt)}</dd></div>
              <div><dt>Page</dt><dd>{pageIndex + 1} of {pages.length}</dd></div>
            </dl>
          )}

          <table className="delivery-unit-table">
            <colgroup>
              <col className="delivery-number-col" />
              <col className="delivery-product-col" />
              <col className="delivery-batch-col" />
              <col className="delivery-uom-col" />
              <col className="delivery-quantity-col" />
              <col className="delivery-identifier-col" />
              <col className="delivery-status-col" />
            </colgroup>
            <thead>
              <tr>
                <th>#</th><th>Product / SKU</th><th>Batch</th><th>UOM</th><th className="numeric">Qty</th><th>Unit barcode / serial</th><th>Delivery status</th>
              </tr>
            </thead>
            <tbody>
              {pageUnits.map((unit, unitIndex) => {
                const orderLine = findOrderLine(note, unit);
                const globalIndex = offset + unitIndex + 1;
                return (
                  <tr key={unit.id}>
                    <td>{globalIndex}</td>
                    <td>{unit.unit.product.name}<small className="delivery-mono">{unit.unit.product.sku}</small></td>
                    <td>{orderLine?.batchNumberSnapshot ?? ''}</td>
                    <td>{unit.unit.product.unitOfMeasure ?? orderLine?.product.unitOfMeasure ?? ''}</td>
                    <td className="numeric">1</td>
                    <td className="delivery-mono">{unit.unit.barcode}{unit.unit.serialNumber && <small>Serial · {unit.unit.serialNumber}</small>}</td>
                    <td><span className={statusClass(unit.status)}>{statusLabel(unit.status, unit.returnCondition)}</span>
                      {unit.rejectionReason && <small>{unit.rejectionReason.replace(/_/g, ' ')}</small>}
                    </td>
                  </tr>
                );
              })}
              {pageUnits.length === 0 && (
                <tr><td colSpan={7} className="delivery-empty-units">No physical unit records are available for this Delivery Note.</td></tr>
              )}
            </tbody>
          </table>

          {isLastPage && (
            <>
              {note.deliveredAt && <p className="delivery-confirmed-date">Delivery confirmed · {formatDate(note.deliveredAt)}</p>}
              <section className="delivery-acknowledgement">
                <h2>Customer receipt confirmation</h2>
                <p>Please verify the listed goods and unit identifiers at handover. Record any quantity or condition discrepancy before signing.</p>
              </section>
              <section className="delivery-signatures" aria-label="Delivery handover signatures">
                <div><h3>Prepared / dispatched by</h3><strong>{note.creator?.fullName ?? ''}</strong><span>Signature</span><span>Date</span></div>
                <div><h3>Delivery person</h3><strong>{note.deliveryPerson}</strong><span>Signature</span><span>Date</span></div>
                <div><h3>Received by customer</h3><strong>{customer?.companyName ?? ''}</strong><span>Recipient name</span><span>Signature / date</span></div>
              </section>
            </>
          )}
        </div>

        <footer className="invoice-print-footer">
          <p>Computer-generated Delivery Note · {note.deliveryNoteNumber}</p>
          <span>Page {pageIndex + 1} of {pages.length}</span>
        </footer>
      </article>
    );
  });

  const printDocument = async () => {
    try {
      await printInvoiceDocument();
    } catch {
      toast.error('The Delivery Note could not be prepared for printing. Check the company logo and try again.');
    }
  };

  const printOutput = (
    <section className="invoice-document invoice-print-output" aria-label="Printable Delivery Note">
      {renderPages()}
    </section>
  );

  return (
    <>
      {open && !unitQuery.isPending && !unitQuery.isError && createPortal(printOutput, document.body)}
      <Dialog open={open} onOpenChange={onOpenChange} size="full" maxWidth="max-w-5xl" className="p-0 overflow-hidden bg-slate-100 max-h-[94vh] flex flex-col">
        <DialogContent className="max-w-5xl w-full max-h-[94vh] flex flex-col p-0 overflow-hidden bg-slate-100 space-y-0">
          <DialogHeader className="px-5 py-3 border-b border-slate-200 bg-white flex flex-row items-center justify-between shrink-0 print:hidden mb-0">
            <div>
              <DialogTitle className="flex items-center gap-2 text-base font-bold text-slate-900"><Truck className="h-4 w-4 text-primary" />Delivery Note preview</DialogTitle>
              <p className="mt-1 text-xs text-slate-500">{note.deliveryNoteNumber} · {statusText}</p>
            </div>
            <div className="flex items-center gap-2 pr-8">
              <Button type="button" onClick={() => void printDocument()} disabled={unitQuery.isPending || unitQuery.isError || units.length === 0} className="gap-2">
                <Printer className="h-4 w-4" /> Print / Save PDF
              </Button>
              <Button type="button" variant="ghost" onClick={() => onOpenChange(false)} aria-label="Close Delivery Note preview">
                <X className="h-4 w-4" />
              </Button>
            </div>
          </DialogHeader>
          <div className="flex-1 overflow-y-auto p-3 sm:p-5 print:hidden">
            {unitQuery.isPending ? (
              <div className="mx-auto flex min-h-48 max-w-[210mm] items-center justify-center rounded-lg border border-slate-200 bg-white text-sm text-slate-500">Loading delivery unit records…</div>
            ) : unitQuery.isError ? (
              <div className="mx-auto flex min-h-48 max-w-[210mm] flex-col items-center justify-center gap-3 rounded-lg border border-rose-200 bg-white p-6 text-center text-rose-800">
                <AlertCircle className="h-6 w-6" />
                <p>Delivery unit records could not be loaded completely. The document is not ready to print.</p>
                <Button variant="outline" onClick={() => void unitQuery.refetch()}>Retry</Button>
              </div>
            ) : units.length === 0 ? (
              <div className="mx-auto flex min-h-48 max-w-[210mm] flex-col items-center justify-center gap-3 rounded-lg border border-amber-200 bg-white p-6 text-center text-amber-900">
                <AlertCircle className="h-6 w-6" />
                <p>No physical unit records are linked to this Delivery Note, so an accurate product allocation document cannot be printed.</p>
              </div>
            ) : (
              <section className="invoice-document invoice-preview delivery-note-preview" aria-label="Delivery Note document preview">
                {renderPages()}
              </section>
            )}
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}

export default PrintableDeliveryNote;
