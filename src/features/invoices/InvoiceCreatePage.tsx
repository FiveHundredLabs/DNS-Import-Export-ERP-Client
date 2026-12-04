import { FormEvent, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AlertCircle, ChevronLeft, ChevronRight, FilePlus2 } from 'lucide-react';
import { toast } from 'sonner';
import { PageHeader } from '../../components/common/PageHeader';
import { Button } from '../../components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '../../components/ui/card';
import { Input } from '../../components/ui/input';
import { Textarea } from '../../components/ui/textarea';
import { useAuth } from '../../hooks/useAuth';
import { useDebounce } from '../../hooks/useDebounce';
import { useOrdersQuery } from '../../api/orders/orders.hooks';
import type { ApiOrderStatus } from '../../api/orders/orders.types';
import { useDeliveryNotes } from '../../api/delivery-notes/delivery-notes.hooks';
import type { DeliveryNoteStatus } from '../../api/delivery-notes/delivery-notes.types';
import { useCreateInvoiceDraft } from '../../api/invoices/invoices.hooks';
import { extractErrorMessage } from '../../api/client';

const invoiceableDeliveryNoteStatuses: DeliveryNoteStatus[] = ['DELIVERED', 'REJECTION_APPROVED', 'PARTIALLY_REJECTED'];
const orderableStatuses: ApiOrderStatus[] = ['PARTIALLY_DELIVERED', 'DELIVERED'];

export function InvoiceCreatePage() {
  const navigate = useNavigate();
  const { rawUser } = useAuth();
  const [orderStatus, setOrderStatus] = useState<ApiOrderStatus>('DELIVERED');
  const [orderPage, setOrderPage] = useState(1);
  const [orderSearch, setOrderSearch] = useState('');
  const [selectedOrderId, setSelectedOrderId] = useState('');
  const [deliveryPage, setDeliveryPage] = useState(1);
  const [selectedDeliveryNoteIds, setSelectedDeliveryNoteIds] = useState<string[]>([]);
  const [vatEnabled, setVatEnabled] = useState(false);
  const [vatRate, setVatRate] = useState('');
  const [creditDays, setCreditDays] = useState('');
  const [notes, setNotes] = useState('');
  const debouncedSearch = useDebounce(orderSearch.trim(), 350);
  const ordersQuery = useOrdersQuery({ page: orderPage, limit: 10, status: orderStatus, search: debouncedSearch || undefined });
  const notesQuery = useDeliveryNotes({ page: deliveryPage, limit: 20, orderId: selectedOrderId || undefined });
  const createDraft = useCreateInvoiceDraft();
  const orders = (ordersQuery.data?.data ?? []).filter((order) => ['PARTIALLY_DELIVERED', 'DELIVERED'].includes(String(order.status)));
  const allDeliveryNotes = notesQuery.data?.data ?? [];
  const eligibleDeliveryNotes = allDeliveryNotes.filter((note) => invoiceableDeliveryNoteStatuses.includes(note.status));
  const canCreate = ['DIRECTOR', 'MANAGER', 'SALES_MANAGER', 'FINANCE_MANAGER', 'FINANCE_OFFICER'].includes(rawUser?.role ?? '');

  const chooseOrder = (orderId: string) => {
    setSelectedOrderId(orderId);
    setDeliveryPage(1);
    setSelectedDeliveryNoteIds([]);
  };

  const toggleDeliveryNote = (deliveryNoteId: string) => {
    setSelectedDeliveryNoteIds((current) => current.includes(deliveryNoteId)
      ? current.filter((id) => id !== deliveryNoteId)
      : [...current, deliveryNoteId]);
  };

  const onCreate = async (event: FormEvent) => {
    event.preventDefault();
    if (!selectedOrderId) return toast.error('Select a delivered Sales Order.');
    if (!selectedDeliveryNoteIds.length) return toast.error('Select at least one Delivery Note with delivered units.');
    const parsedVatRate = vatEnabled ? Number(vatRate) : undefined;
    if (vatEnabled && (!Number.isFinite(parsedVatRate) || parsedVatRate! <= 0)) return toast.error('Enter a valid VAT rate greater than zero.');
    const parsedCreditDays = creditDays.trim() ? Number(creditDays) : undefined;
    if (parsedCreditDays !== undefined && (!Number.isInteger(parsedCreditDays) || parsedCreditDays < 0)) return toast.error('Credit days must be a non-negative whole number.');
    try {
      const draft = await createDraft.mutateAsync({
        orderId: selectedOrderId,
        deliveryNoteIds: selectedDeliveryNoteIds,
        vatEnabled,
        ...(vatEnabled ? { vatRate: parsedVatRate } : {}),
        ...(parsedCreditDays !== undefined ? { creditDays: parsedCreditDays } : {}),
        notes: notes.trim() || undefined,
      });
      toast.success(`Draft ${draft.invoiceNumber} saved. No unit barcodes are assigned until it is issued.`);
      navigate(`/invoices/${draft.id}`);
    } catch (error) {
      toast.error(extractErrorMessage(error, 'Invoice draft could not be created.'));
    }
  };

  if (!canCreate) return <main className="space-y-4 p-5"><PageHeader title="Create Draft Invoice" backUrl="/invoices" backLabel="Invoices" /><p className="rounded-lg border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800">Your role cannot create invoice drafts.</p></main>;

  return (
    <main className="w-full space-y-5 px-4 py-5 sm:px-6 lg:px-8">
      <PageHeader title="Create Draft Invoice" subtitle="Invoice delivered units using the approved Sales Order prices and discounts." backUrl="/invoices" backLabel="Invoices" />
      <form onSubmit={onCreate} className="space-y-5">
        <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_minmax(340px,.7fr)]">
          <div className="space-y-5">
            <Card>
              <CardHeader><CardTitle>Sales Order</CardTitle></CardHeader>
              <CardContent className="space-y-3">
                <div className="grid gap-3 sm:grid-cols-[200px_1fr]"><select value={orderStatus} onChange={(event) => { setOrderStatus(event.target.value as ApiOrderStatus); setOrderPage(1); setSelectedOrderId(''); setSelectedDeliveryNoteIds([]); }} className="h-9 rounded-md border border-slate-200 bg-white px-3 text-sm" aria-label="Select order delivery status">{orderableStatuses.map((status) => <option key={status} value={status}>{status.replace(/_/g, ' ')}</option>)}</select><Input value={orderSearch} onChange={(event) => { setOrderSearch(event.target.value); setOrderPage(1); }} placeholder="Search Sales Order number or customer" aria-label="Search Sales Orders" /></div>
                {ordersQuery.isError ? <div className="flex flex-col items-center gap-2 rounded-md bg-rose-50 p-4 text-sm text-rose-800"><AlertCircle className="h-5 w-5" />Orders could not be loaded.<Button type="button" size="sm" variant="outline" onClick={() => void ordersQuery.refetch()}>Retry</Button></div> : ordersQuery.isPending ? <div className="space-y-2">{[1, 2, 3].map((i) => <div key={i} className="h-16 animate-pulse rounded bg-slate-100" />)}</div> : orders.length === 0 ? <p className="rounded-md border border-dashed p-5 text-center text-sm text-slate-500">No {orderStatus.replace(/_/g, ' ').toLowerCase()} orders match this search.</p> : <div className="space-y-2">{orders.map((order) => <button type="button" key={order.id} onClick={() => chooseOrder(order.id)} className={`w-full rounded-md border px-3 py-3 text-left ${selectedOrderId === order.id ? 'border-primary bg-primary/5 ring-1 ring-primary/20' : 'border-slate-200 hover:bg-slate-50'}`}><span className="flex flex-wrap items-center justify-between gap-2"><span className="font-mono font-semibold text-slate-900">{order.orderNumber}</span><span className="text-xs text-slate-500">{order.status.replace(/_/g, ' ')}</span></span><span className="mt-1 block text-sm text-slate-700">{order.customerNameSnapshot}</span><span className="mt-1 block text-xs text-slate-500">{order.items.map((item) => `${item.productNameSnapshot} Â· ${item.orderedQuantity} ordered Â· ${item.unitPriceSnapshot.toFixed(2)} each Â· ${item.discountPercentage}% discount`).join('  |  ')}</span></button>)}</div>}
                {ordersQuery.data && <div className="flex items-center justify-end gap-2 text-xs text-slate-500"><Button type="button" size="sm" variant="outline" disabled={orderPage <= 1 || ordersQuery.isPlaceholderData} onClick={() => setOrderPage((value) => Math.max(1, value - 1))}><ChevronLeft className="h-4 w-4" /></Button><span>Page {ordersQuery.data.meta.page} of {Math.max(1, ordersQuery.data.meta.totalPages)}</span><Button type="button" size="sm" variant="outline" disabled={orderPage >= ordersQuery.data.meta.totalPages || ordersQuery.isPlaceholderData} onClick={() => setOrderPage((value) => value + 1)}><ChevronRight className="h-4 w-4" /></Button></div>}
              </CardContent>
            </Card>
            <Card>
              <CardHeader><CardTitle>Delivery Notes</CardTitle><p className="text-xs text-slate-500">Only accepted, delivered units are included. Dispatched or returned units are excluded by the backend.</p></CardHeader>
              <CardContent className="space-y-3">
                {!selectedOrderId ? <p className="rounded-md border border-dashed p-5 text-center text-sm text-slate-500">Choose a Sales Order to load its Delivery Notes.</p> : notesQuery.isError ? <div className="flex items-center justify-between rounded-md bg-rose-50 p-3 text-sm text-rose-800"><span>Delivery Notes could not be loaded.</span><Button type="button" size="sm" variant="outline" onClick={() => void notesQuery.refetch()}>Retry</Button></div> : notesQuery.isPending ? <div className="space-y-2">{[1, 2].map((i) => <div key={i} className="h-14 animate-pulse rounded bg-slate-100" />)}</div> : eligibleDeliveryNotes.length === 0 ? <p className="rounded-md border border-dashed p-5 text-center text-sm text-slate-500">This page has no Delivery Notes with delivered outcomes.</p> : <div className="space-y-2">{eligibleDeliveryNotes.map((note) => <label key={note.id} className={`flex cursor-pointer items-start gap-3 rounded-md border p-3 ${selectedDeliveryNoteIds.includes(note.id) ? 'border-primary bg-primary/5' : 'border-slate-200'}`}><input type="checkbox" checked={selectedDeliveryNoteIds.includes(note.id)} onChange={() => toggleDeliveryNote(note.id)} className="mt-1" /><span className="min-w-0 flex-1"><span className="flex flex-wrap items-center justify-between gap-2"><span className="font-mono font-semibold">{note.deliveryNoteNumber}</span><span className="text-xs text-slate-500">{note.status.replace(/_/g, ' ')}</span></span><span className="mt-1 block text-xs text-slate-500">{note._count?.deliveryNoteUnits ?? 0} scanned unit(s) Â· dispatched {note.dispatchedAt ? new Date(note.dispatchedAt).toLocaleDateString() : 'date unavailable'}</span></span></label>)}</div>}
                {notesQuery.data && <div className="flex items-center justify-end gap-2 text-xs text-slate-500"><Button type="button" size="sm" variant="outline" disabled={deliveryPage <= 1 || notesQuery.isPlaceholderData} onClick={() => setDeliveryPage((value) => Math.max(1, value - 1))}><ChevronLeft className="h-4 w-4" /></Button><span>Page {notesQuery.data.meta.page} of {Math.max(1, notesQuery.data.meta.totalPages)}</span><Button type="button" size="sm" variant="outline" disabled={deliveryPage >= notesQuery.data.meta.totalPages || notesQuery.isPlaceholderData} onClick={() => setDeliveryPage((value) => value + 1)}><ChevronRight className="h-4 w-4" /></Button></div>}
              </CardContent>
            </Card>
          </div>
          <div className="space-y-5">
            <Card>
              <CardHeader><CardTitle>Invoice Terms</CardTitle></CardHeader>
              <CardContent className="space-y-4">
                <label className="flex items-center gap-2 text-sm font-medium text-slate-700"><input type="checkbox" checked={vatEnabled} onChange={(event) => setVatEnabled(event.target.checked)} />Apply VAT</label>
                {vatEnabled && <label className="block space-y-1 text-sm font-medium text-slate-700">VAT rate (%) <span className="text-rose-600">*</span><Input required type="number" min="0.01" max="100" step="0.01" value={vatRate} onChange={(event) => setVatRate(event.target.value)} placeholder="Enter applicable VAT rate" /></label>}
                <label className="block space-y-1 text-sm font-medium text-slate-700">Credit days <span className="text-xs font-normal text-slate-500">(blank uses approved order/customer terms)</span><Input type="number" min="0" step="1" value={creditDays} onChange={(event) => setCreditDays(event.target.value)} placeholder="Use approved terms" /></label>
                <label className="block space-y-1 text-sm font-medium text-slate-700">Invoice notes<Textarea maxLength={2000} value={notes} onChange={(event) => setNotes(event.target.value)} placeholder="Optional invoice remarks" /></label>
              </CardContent>
            </Card>
            <Card className="border-sky-200 bg-sky-50/40"><CardContent className="space-y-2 p-4 text-sm text-slate-700"><p className="font-semibold">Approved order pricing is preserved</p><p className="text-xs leading-relaxed text-slate-600">The backend calculates quantities, prices, discounts, tax, and totals. Draft creation does not assign barcode units or change stock. Units are linked and moved to Sold only when the invoice is issued.</p></CardContent></Card>
            <div className="flex justify-end gap-2"><Button type="button" variant="outline" onClick={() => navigate('/invoices')}>Cancel</Button><Button type="submit" disabled={!selectedOrderId || selectedDeliveryNoteIds.length === 0 || createDraft.isPending}><FilePlus2 className="mr-2 h-4 w-4" />{createDraft.isPending ? 'Saving Draftâ€¦' : 'Save Draft Invoice'}</Button></div>
          </div>
        </div>
      </form>
    </main>
  );
}

export default InvoiceCreatePage;
