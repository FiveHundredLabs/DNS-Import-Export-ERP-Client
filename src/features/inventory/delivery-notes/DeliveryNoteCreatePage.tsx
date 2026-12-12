import { FormEvent, useEffect, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { AlertCircle, Barcode, ChevronLeft, ChevronRight, Trash2, Truck } from 'lucide-react';
import { toast } from 'sonner';
import { PageHeader } from '../../../components/common/PageHeader';
import { Button } from '../../../components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '../../../components/ui/card';
import { Input } from '../../../components/ui/input';
import { Textarea } from '../../../components/ui/textarea';
import { useAuth } from '../../../hooks/useAuth';
import { useDebounce } from '../../../hooks/useDebounce';
import { useCreateDeliveryNote, useEligibleDispatchOrders } from '../../../api/delivery-notes/delivery-notes.hooks';
import { useFindUnitByBarcode } from '../../../api/units/units.hooks';
import type { EligibleDispatchOrder } from '../../../api/delivery-notes/delivery-notes.types';
import type { InventoryUnitApi } from '../../../api/units/units.types';
import { useQuery } from '@tanstack/react-query';
import { apiGet, extractErrorMessage } from '../../../api/client';

export function DeliveryNoteCreatePage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { rawUser } = useAuth();
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [selectedOrder, setSelectedOrder] = useState<EligibleDispatchOrder | null>(null);
  const [units, setUnits] = useState<Array<InventoryUnitApi & { orderProductId: string }>>([]);
  const [lineId, setLineId] = useState('');
  const request = useRef<{ body: string; id: string }>();
  const [showPickable, setShowPickable] = useState(false);
  const [pickPage, setPickPage] = useState(1);
  const picks = useQuery({
    queryKey: ['delivery-notes', 'pickable-units', selectedOrder?.order.id, lineId, pickPage],
    enabled: Boolean(showPickable && selectedOrder && lineId),
    queryFn: ({ signal }) => apiGet<{ units: Array<{ id: string; barcode: string; stockBatch: { batchNumber: string } | null }>; hasNext: boolean }>(
      '/delivery-notes/orders/' + selectedOrder!.order.id + '/lines/' + lineId + '/pickable-units?page=' + pickPage, { signal }),
  });
  const [barcode, setBarcode] = useState('');
  const [deliveryPerson, setDeliveryPerson] = useState('');
  const [deliveryPersonContact, setDeliveryPersonContact] = useState('');
  const [vehicleNumber, setVehicleNumber] = useState('');
  const [address, setAddress] = useState('');
  const [dispatchNote, setDispatchNote] = useState('');
  const debouncedSearch = useDebounce(search.trim(), 350);
  const ordersQuery = useEligibleDispatchOrders({ page, limit: 10, search: debouncedSearch || undefined });
  const lookup = useFindUnitByBarcode();
  const create = useCreateDeliveryNote();
  const orderRows = (ordersQuery.data?.data ?? []).filter((row) =>
    ['APPROVED', 'DISPATCHED', 'PARTIALLY_DELIVERED', 'COMPLETED'].includes(row.order.status) && row.totalRemainingQty > 0,
  );

  useEffect(() => {
    const preselectedId = searchParams.get('orderId');
    if (!preselectedId || selectedOrder) return;
    const match = orderRows.find((row) => row.order.id === preselectedId || row.order.orderNumber === preselectedId);
    if (match) {
      setSelectedOrder(match);
      setAddress(match.order.customer.registrationAddress || '');
    }
  }, [orderRows, searchParams, selectedOrder]);

  const scanBarcode = async () => {
    const code = barcode.trim();
    if (!code || !selectedOrder) return;
    try {
      const unit = await lookup.mutateAsync(code);
      if (unit.status !== 'AVAILABLE') throw new Error(`This unit is ${unit.status.toLowerCase()}, not available for dispatch.`);
      const lines = selectedOrder.order.items.filter(item => {
        if ((lineId && item.id !== lineId) || item.productId !== unit.productId) return false;
        const picked = units.filter(row => row.orderProductId === item.id);
        if (picked.length >= item.remainingQuantity) return false;
        const reservation = item.reservations?.find(row => row.stockBatchId === unit.stockBatchId);
        if (reservation && picked.filter(row => row.stockBatchId === unit.stockBatchId).length < reservation.quantity) return true;
        if (item.batchId) return false;
        const namedRemaining = (item.reservations ?? []).reduce((sum, hold) =>
          sum + Math.max(0, hold.quantity - picked.filter(row => row.stockBatchId === hold.stockBatchId).length), 0);
        return item.remainingQuantity - picked.length > namedRemaining;
      });
      if (lines.length > 1) throw new Error('This batch is reserved on multiple lines. Select the intended order line and scan again.');
      if (!lines.length) {
        const expected = selectedOrder.order.items.find(item => item.id === lineId)?.reservations?.map(row => row.stockBatch?.batchNumber).filter(Boolean).join(', ');
        throw new Error(expected ? 'No remaining pick for this barcode. Expected batch: ' + expected + '. Use See available units to find an eligible barcode.' : 'This barcode has no remaining reservation on the selected order line.');
      }
      if (units.some((existing) => existing.id === unit.id)) throw new Error('This barcode is already scanned on this Delivery Note.');
      setUnits((current) => [...current, { ...unit, orderProductId: lines[0].id }]);
      setBarcode('');
      toast.success(`${unit.barcode} added to this dispatch.`);
    } catch (error) {
      toast.error(extractErrorMessage(error, 'Barcode could not be validated.'));
    }
  };

  const chooseOrder = (row: EligibleDispatchOrder) => {
    setLineId('');
    setSelectedOrder(row);
    setUnits([]);
    setAddress(row.order.customer.registrationAddress || '');
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!selectedOrder) return toast.error('Choose a sales order before dispatching units.');
    if (!units.length) return toast.error('Scan at least one physical unit barcode.');
    if (!deliveryPerson.trim() || !address.trim()) return toast.error('Delivery person and delivery address are required.');
    try {
      const payload = {
        orderId: selectedOrder.order.id,
        deliveryPerson: deliveryPerson.trim(),
        deliveryPersonContact: deliveryPersonContact.trim() || undefined,
        vehicleNumber: vehicleNumber.trim() || undefined,
        dispatchNote: dispatchNote.trim() || undefined,
        deliveryAddress: address.trim(),
        unitIds: units.map(unit => unit.id),
        assignments: units.map(unit => ({ unitId: unit.id, orderProductId: unit.orderProductId })),
      };
      const body = JSON.stringify(payload);
      if (request.current?.body !== body) request.current = { body, id: crypto.randomUUID() };
      const note = await create.mutateAsync({ ...payload, requestId: request.current.id });
      toast.success(`${note.deliveryNoteNumber} dispatched successfully.`);
      navigate(`/inventory/delivery-notes/${note.id}`);
    } catch (error) {
      toast.error(extractErrorMessage(error, 'Delivery Note could not be created.'));
    }
  };

  if (!['STOCK_KEEPER', 'STOCK_MANAGER'].includes(rawUser?.role ?? '')) {
    return <main className="p-6"><PageHeader title="Create Delivery Note" backUrl="/inventory/delivery-notes" /><p className="mt-6 rounded-lg border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800">Your role cannot dispatch Delivery Notes.</p></main>;
  }

  return (
    <main className="w-full space-y-5 px-4 py-5 sm:px-6 lg:px-8">
      <PageHeader title="Create Delivery Note" subtitle="Scan physical units against an approved or partially rejected order. Only open remaining quantities can be dispatched." backUrl="/inventory/delivery-notes" backLabel="Delivery Notes" />
      <form onSubmit={submit} className="grid gap-5 xl:grid-cols-[minmax(0,1.15fr)_minmax(360px,.85fr)]">
        <div className="space-y-5">
          <Card>
            <CardHeader><CardTitle>Eligible Sales Orders</CardTitle></CardHeader>
            <CardContent className="space-y-3">
              <Input value={search} onChange={(event) => { setSearch(event.target.value); setPage(1); }} placeholder="Search order number, customer, or PO" aria-label="Search eligible orders" />
              {ordersQuery.isError ? <div className="space-y-2 rounded-md bg-rose-50 p-3 text-sm text-rose-800"><p className="flex items-center gap-2"><AlertCircle className="h-4 w-4" />Eligible orders could not be loaded.</p><Button type="button" size="sm" variant="outline" onClick={() => void ordersQuery.refetch()}>Retry</Button></div> : ordersQuery.isPending ? <div className="space-y-2">{[1, 2, 3].map((i) => <div key={i} className="h-16 animate-pulse rounded-lg bg-slate-100" />)}</div> : orderRows.length === 0 ? <p className="rounded-md border border-dashed p-5 text-center text-sm text-slate-500">No eligible orders match this search.</p> : (
                <div className="space-y-2">
                  {orderRows.map((row) => <button type="button" key={row.order.id} onClick={() => chooseOrder(row)} className={`w-full rounded-lg border p-3 text-left transition ${selectedOrder?.order.id === row.order.id ? 'border-primary bg-primary/5 ring-1 ring-primary/20' : 'border-slate-200 hover:bg-slate-50'}`}>
                    <span className="flex flex-wrap items-center justify-between gap-2"><span className="flex items-center gap-2"><span className="font-mono font-semibold text-slate-900">{row.order.orderNumber}</span><span className={`rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide ${row.order.status === 'PARTIALLY_DELIVERED' || row.hasPartiallyRejectedDeliveryNote ? 'bg-amber-100 text-amber-800' : row.order.status === 'COMPLETED' ? 'bg-slate-100 text-slate-700' : 'bg-emerald-100 text-emerald-800'}`}>{row.order.status === 'PARTIALLY_DELIVERED' || row.hasPartiallyRejectedDeliveryNote ? 'Partially Rejected' : row.order.status === 'COMPLETED' ? 'Completed · remaining' : 'Approved'}</span></span><span className="text-xs font-medium text-slate-600">{row.totalRemainingQty} unit(s) remaining</span></span>
                    <span className="mt-1 block text-sm text-slate-700">{row.order.customer.companyName} <span className="text-slate-400">· {row.order.customer.customerCode}</span></span>
                    <span className="mt-1 block text-xs text-slate-500">{row.order.items.filter((item) => item.remainingQuantity > 0).map((item) => `${item.productName}${item.batchNumber ? ` · ${item.batchNumber}` : ''}: ${item.remainingQuantity} remaining`).join(' · ')}</span>
                  </button>)}
                </div>
              )}
              {ordersQuery.data && <div className="flex items-center justify-end gap-2 pt-2 text-xs text-slate-500"><Button type="button" size="sm" variant="outline" disabled={page <= 1 || ordersQuery.isPlaceholderData} onClick={() => setPage((value) => Math.max(1, value - 1))}><ChevronLeft className="h-4 w-4" /></Button><span>Page {ordersQuery.data.meta.page} of {Math.max(1, ordersQuery.data.meta.totalPages)}</span><Button type="button" size="sm" variant="outline" disabled={page >= ordersQuery.data.meta.totalPages || ordersQuery.isPlaceholderData} onClick={() => setPage((value) => value + 1)}><ChevronRight className="h-4 w-4" /></Button></div>}
            </CardContent>
          </Card>
          <Card>
            <CardHeader><CardTitle>Dispatch Details</CardTitle></CardHeader>
            <CardContent className="grid gap-4 sm:grid-cols-2">
              <label className="space-y-1 text-sm font-medium text-slate-700">Delivery person <span className="text-rose-600">*</span><Input required maxLength={255} value={deliveryPerson} onChange={(event) => setDeliveryPerson(event.target.value)} /></label>
              <label className="space-y-1 text-sm font-medium text-slate-700">Contact number<Input maxLength={50} value={deliveryPersonContact} onChange={(event) => setDeliveryPersonContact(event.target.value)} /></label>
              <label className="space-y-1 text-sm font-medium text-slate-700">Vehicle registration<Input maxLength={50} value={vehicleNumber} onChange={(event) => setVehicleNumber(event.target.value)} /></label>
              <label className="space-y-1 text-sm font-medium text-slate-700 sm:col-span-2">Delivery address <span className="text-rose-600">*</span><Textarea required maxLength={1000} value={address} onChange={(event) => setAddress(event.target.value)} /></label>
              <label className="space-y-1 text-sm font-medium text-slate-700 sm:col-span-2">Dispatch note<Textarea maxLength={2000} value={dispatchNote} onChange={(event) => setDispatchNote(event.target.value)} placeholder="Optional handling or dispatch instructions" /></label>
            </CardContent>
          </Card>
        </div>
        <div className="space-y-5">
          <Card>
            <CardHeader><CardTitle className="flex items-center gap-2"><Barcode className="h-4 w-4" />Physical Unit Barcodes</CardTitle></CardHeader>
            <CardContent className="space-y-4">
              {selectedOrder && <label className="block text-sm">Order line
                <select className="mt-1 w-full rounded border p-2" value={lineId} onChange={e => { setLineId(e.target.value); setPickPage(1); }}>
                  <option value="">Match scanned batch</option>
                  {selectedOrder.order.items.filter(item => item.remainingQuantity > 0).map(item =>
                    <option key={item.id} value={item.id}>{item.productCode} / {item.batchNumber ?? 'Legacy line'} / {item.remainingQuantity} remaining</option>)}
                </select></label>}
              <div className="flex gap-2">
                <Input autoFocus disabled={!selectedOrder || lookup.isPending} value={barcode} onChange={(event) => setBarcode(event.target.value)} onKeyDown={(event) => { if (event.key === 'Enter') { event.preventDefault(); void scanBarcode(); } }} placeholder="Scan or enter barcode" aria-label="Unit barcode" />
                <Button type="button" disabled={!selectedOrder || !barcode.trim() || lookup.isPending} onClick={() => void scanBarcode()}>{lookup.isPending ? 'Checking…' : 'Add unit'}</Button>
              </div>
              {lineId && <div className="space-y-2">
                <Button type="button" variant="outline" onClick={() => setShowPickable(!showPickable)}>{showPickable ? 'Hide units' : 'See available units'}</Button>
                {showPickable && (picks.isError ? <Button type="button" onClick={() => void picks.refetch()}>Retry loading units</Button> :
                  picks.isPending ? <p>Loading units...</p> : <div>
                    {picks.data.units.map(row => <button type="button" key={row.id} className="block p-1 text-sm" onClick={() => setBarcode(row.barcode)}>{row.barcode} / {row.stockBatch?.batchNumber}</button>)}
                    {!picks.data.units.length && <p>No eligible barcodes on this page.</p>}
                    <Button type="button" variant="ghost" disabled={pickPage === 1} onClick={() => setPickPage(pickPage - 1)}>Previous</Button>
                    <Button type="button" variant="ghost" disabled={!picks.data.hasNext} onClick={() => setPickPage(pickPage + 1)}>Next</Button>
                  </div>)}
              </div>}
              <p className="text-xs text-slate-500">Each barcode is validated against the selected order and must identify an available physical unit. Stock changes only when the backend records this dispatch.</p>
              {selectedOrder && <div className="space-y-2">{selectedOrder.order.items.filter((item) => item.remainingQuantity > 0).map((item) => <div key={item.id} className="flex items-center justify-between rounded-md bg-slate-50 px-3 py-2 text-sm"><span>{item.productName} <span className="text-xs text-slate-500">({item.productCode})</span><span className="block text-xs text-slate-500">{item.batchNumber ? `Batch ${item.batchNumber}` : 'Legacy product-level reservation'}</span></span><span className="tabular-nums">{units.filter(unit => unit.orderProductId === item.id).length} / {item.remainingQuantity}</span></div>)}</div>}
              {!selectedOrder ? <p className="rounded-md border border-dashed p-5 text-center text-sm text-slate-500">Select an order to start scanning.</p> : units.length === 0 ? <p className="rounded-md border border-dashed p-5 text-center text-sm text-slate-500">No units scanned yet.</p> : (
                <div className="max-h-80 space-y-2 overflow-y-auto pr-1">{units.map((unit) => <div key={unit.id} className="flex items-center justify-between gap-3 rounded-md border border-slate-200 px-3 py-2"><div className="min-w-0"><p className="truncate font-mono text-sm font-semibold">{unit.barcode}</p><p className="truncate text-xs text-slate-500">{unit.product.name} · {unit.product.sku}</p></div><Button type="button" size="icon-sm" variant="ghost" aria-label={`Remove ${unit.barcode}`} onClick={() => setUnits((current) => current.filter((item) => item.id !== unit.id))}><Trash2 className="h-4 w-4 text-rose-600" /></Button></div>)}</div>
              )}
            </CardContent>
          </Card>
          <div className="flex flex-wrap justify-end gap-2"><Button type="button" variant="outline" onClick={() => navigate('/inventory/delivery-notes')}>Cancel</Button><Button type="submit" disabled={!selectedOrder || units.length === 0 || create.isPending}><Truck className="mr-2 h-4 w-4" />{create.isPending ? 'Dispatching…' : 'Create and Dispatch'}</Button></div>
        </div>
      </form>
    </main>
  );
}

export default DeliveryNoteCreatePage;
