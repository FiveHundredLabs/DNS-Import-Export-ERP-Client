import { useEffect, useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useParams } from 'react-router-dom';
import { AlertCircle, Check, ChevronLeft, ChevronRight, Eye, Printer, ShieldCheck, Truck, X } from 'lucide-react';
import { toast } from 'sonner';
import { Badge } from '../../../components/ui/badge';
import { Button } from '../../../components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '../../../components/ui/card';
import { Input } from '../../../components/ui/input';
import { PageHeader } from '../../../components/common/PageHeader';
import { Textarea } from '../../../components/ui/textarea';
import { useAuth } from '../../../hooks/useAuth';
import { useDeliveryNote, useDeliveryNoteUnits, useManageDeliveryReplacements, useReviewDeliveryRejection, useSubmitDeliveryOutcome } from '../../../api/delivery-notes/delivery-notes.hooks';
import type { DeliveryNoteStatus, DeliveryNoteUnitStatus, UnitReturnCondition } from '../../../api/delivery-notes/delivery-notes.types';
import { productsApi } from '../../../api/products/products.api';
import { extractErrorMessage } from '../../../api/client';
import { formatDate } from '../../../utils/formatters';
import { PrintableDeliveryNote } from './PrintableDeliveryNote';

function variant(status: DeliveryNoteStatus): 'success' | 'warning' | 'destructive' | 'info' | 'outline' {
  if (status === 'DELIVERED' || status === 'REJECTION_APPROVED') return 'success';
  if (status === 'REJECTION_PENDING_APPROVAL' || status === 'CANCELLATION_PENDING') return 'warning';
  if (status === 'REJECTED' || status === 'CANCELLED') return 'destructive';
  if (status === 'DISPATCHED' || status === 'PARTIALLY_REJECTED') return 'info';
  return 'outline';
}

export function DeliveryNoteDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { rawUser } = useAuth();
  const noteQuery = useDeliveryNote(id);
  const note = noteQuery.data;
  const [printOpen, setPrintOpen] = useState(false);
  const [page, setPage] = useState(1); const [search, setSearch] = useState(''); const [status, setStatus] = useState<DeliveryNoteUnitStatus | ''>('');
  const [accepted, setAccepted] = useState<Record<string, boolean>>({});
  const [returns, setReturns] = useState<Record<string, { group: string; condition: UnitReturnCondition }>>({});
  const [remarks, setRemarks] = useState(''); const [reviewRemarks, setReviewRemarks] = useState('');
  const [selectedReturnIds, setSelectedReturnIds] = useState<string[]>([]); const [replacementBatchId, setReplacementBatchId] = useState(''); const [replacementRemarks, setReplacementRemarks] = useState('');
  useEffect(() => {
    setSelectedReturnIds([]);
    setReplacementBatchId('');
  }, [page, search, status, id]);
  useEffect(() => {
    setAccepted({});
    setReturns({});
  }, [id, note?.status]);
  const unitsQuery = useDeliveryNoteUnits(id, { page, limit: 50, search, status: status || undefined });
  const summaryQuery = useDeliveryNoteUnits(id, { limit: 1 });
  const submit = useSubmitDeliveryOutcome(id ?? ''); const review = useReviewDeliveryRejection(id ?? ''); const replacementMutation = useManageDeliveryReplacements(id ?? ''); const role = rawUser?.role;
  const canRecord = ['STOCK_KEEPER', 'STOCK_MANAGER', 'SALES_MANAGER', 'MANAGER', 'DIRECTOR'].includes(role ?? '') && ['DISPATCHED', 'REJECTION_DECLINED'].includes(note?.status ?? '');
  const canReview = ['STOCK_MANAGER', 'DIRECTOR'].includes(role ?? '') && note?.status === 'REJECTION_PENDING_APPROVAL';
  const products = useMemo(() => {
    if (!note || !summaryQuery.data) return [];
    return summaryQuery.data.unitSummary.filter(row => row.status === 'DISPATCHED').map(row => {
      const line = note.order?.items?.find(item => row.orderProductId ? item.id === row.orderProductId : item.productId === row.productId);
      return { key: row.orderProductId ?? row.productId, productId: row.productId, orderProductId: row.orderProductId ?? null,
        name: line?.product.name ?? row.productId, sku: line?.product.sku, batch: line?.batchNumberSnapshot, pending: row.quantity };
    });
  }, [note, summaryQuery.data]);
  const summary = summaryQuery.data?.summary ?? {};
  const pending = summary.DISPATCHED ?? 0;
  const returnedByGroup = new Map<string, number>();
  for (const row of Object.values(returns)) returnedByGroup.set(row.group, (returnedByGroup.get(row.group) ?? 0) + 1);
  const assigned = products.reduce((sum, row) => sum + (accepted[row.key] ? row.pending : returnedByGroup.get(row.key) ?? 0), 0);
  const complete = pending > 0 && assigned === pending;
  const submitOutcome = async () => {
    if (!complete) return toast.error('Review every pending line before submitting.');
    try {
      const outcomeGroups = products.filter(row => accepted[row.key]).map(row => ({
        orderProductId: row.orderProductId, productId: row.productId, deliveredQuantity: row.pending - (returnedByGroup.get(row.key) ?? 0),
      }));
      const returnedUnits = Object.entries(returns).map(([unitId, row]) => ({ unitId, condition: row.condition }));
      const result = await submit.mutateAsync({ outcomeGroups, deliveredUnitIds: [], returnedUnits, remarks: remarks.trim() || undefined });
      toast.success(result.status === 'REJECTION_PENDING_APPROVAL' ? 'Outcome submitted for Stock Manager review.' : 'Delivery outcome recorded.');
      setAccepted({}); setReturns({}); setRemarks('');
    } catch (error) { toast.error(extractErrorMessage(error, 'Delivery outcome could not be submitted.')); }
  };
  const rejectedRows = (unitsQuery.data?.data ?? []).filter((row) => row.status === 'REJECTED' && row.returnCondition === 'DAMAGED' && row.replacementStatus === 'AWAITING_RESERVATION');
  const selectedReturnRows = rejectedRows.filter((row) => selectedReturnIds.includes(row.unitId));
  const replacementProductId = selectedReturnRows[0]?.unit.product.id;
  const canManageReplacements = ['STOCK_MANAGER', 'DIRECTOR'].includes(role ?? '');
  const replacementBatches = useQuery({ queryKey: ['orderable-batches', replacementProductId], queryFn: ({ signal }) => productsApi.getOrderableBatches(replacementProductId!, signal), enabled: Boolean(replacementProductId && canManageReplacements) });
  const canCloseReplacements = ['SALES_MANAGER', 'MANAGER', 'DIRECTOR'].includes(role ?? '');
  const replacementProductConsistent = selectedReturnRows.every((row) => row.unit.product.id === replacementProductId);
  const batchData = replacementBatches.data;
  const eligibleBatches = batchData?.batches.filter(batch =>
    Math.min(batch.availableQuantity, batchData.product.totalAvailableQuantity) >= Math.max(1, selectedReturnRows.length) &&
    batch.sellingPrice >= batchData.product.minimumSellingPrice
  ) ?? [];
  const canReserve = replacementProductConsistent && selectedReturnRows.length > 0 && eligibleBatches.some(batch => batch.id === replacementBatchId);
  const manageReplacements = async (action: 'reserve' | 'defer' | 'close') => {
    if (!selectedReturnRows.length) return toast.error('Select at least one pending damaged return unit.');
    if ((action !== 'reserve' || replacementRemarks.trim()) && replacementRemarks.trim().length < 3) return toast.error('Add a reason with at least 3 characters.');
    if (action === 'reserve' && !canReserve) return toast.error('Select an eligible batch.');
    try {
      await replacementMutation.mutateAsync({ action, payload: { returnUnitIds: selectedReturnRows.map(row => row.unitId), remarks: replacementRemarks.trim() || undefined, ...(action === 'reserve' ? { batchId: replacementBatchId } : {}) } });
      toast.success(action === 'reserve' ? 'Replacement stock reserved.' : action === 'defer' ? 'Replacement remains pending.' : 'Unreserved replacement obligation closed.');
      setSelectedReturnIds([]); setReplacementBatchId(''); setReplacementRemarks('');
    } catch (error) {
      toast.error(extractErrorMessage(error, 'Replacement decision could not be saved.'));
      if (replacementProductId && canManageReplacements) void replacementBatches.refetch();
    }
  };
  const doReview = async (action: 'approve' | 'decline') => { if (reviewRemarks.trim().length < 3) return toast.error('Enter review remarks (at least 3 characters).'); try { await review.mutateAsync({ action, payload: { remarks: reviewRemarks.trim() } }); toast.success(action === 'approve' ? 'Outcome approved.' : 'Outcome declined.'); setReviewRemarks(''); } catch (error) { toast.error(extractErrorMessage(error, 'The review could not be completed.')); } };
  if (noteQuery.isPending) return <main className="p-6"><div className="h-64 animate-pulse rounded-xl bg-slate-100" /></main>;
  if (noteQuery.isError || !note) return <main className="space-y-4 p-5"><PageHeader title="Delivery Note" backUrl="/inventory/delivery-notes" backLabel="Delivery Notes" /><div className="flex flex-col items-center gap-3 rounded-xl border border-rose-200 bg-rose-50 p-8 text-rose-800"><AlertCircle /><p>Delivery Note could not be loaded.</p><Button onClick={() => void noteQuery.refetch()}>Retry</Button></div></main>;
  const rows = Array.isArray(unitsQuery.data?.data) ? unitsQuery.data.data : [];
  const unitMeta = unitsQuery.data?.meta && typeof unitsQuery.data.meta === 'object' ? unitsQuery.data.meta : { total: 0, page: 1, limit: 50, totalPages: 1 };
  const delivered = summary.DELIVERED ?? 0; const returned = summary.REJECTED ?? 0;
  const pendingReplacementCount = summaryQuery.data?.replacementSummary?.AWAITING_RESERVATION ?? 0;
  return <main className="w-full space-y-5 px-4 py-5 sm:px-6 lg:px-8"><div className="screen-only"><PageHeader title={note.deliveryNoteNumber} subtitle={`Order ${note.order?.orderNumber ?? 'Ã¢â‚¬â€'}  /  ${note.order?.customer?.companyName ?? 'Ã¢â‚¬â€'}`} badge={<Badge variant={variant(note.status)}>{note.status.replace(/_/g, ' ')}</Badge>} backUrl="/inventory/delivery-notes" backLabel="Delivery Notes" actions={<Button variant="outline" onClick={() => setPrintOpen(true)}><Printer className="mr-2 h-4 w-4" />Print Delivery Note</Button>} /></div>
    <Card><CardContent className="grid gap-4 p-5 text-sm sm:grid-cols-4"><div><p className="text-xs uppercase text-slate-500">Customer</p><p className="mt-1 font-medium">{note.order?.customer?.companyName ?? 'Ã¢â‚¬â€'}</p></div><div><p className="text-xs uppercase text-slate-500">Delivery address</p><p className="mt-1">{note.deliveryAddress}</p></div><div><p className="text-xs uppercase text-slate-500">Delivery person</p><p className="mt-1">{note.deliveryPerson}</p></div><div><p className="text-xs uppercase text-slate-500">Dispatched</p><p className="mt-1">{note.dispatchedAt ? formatDate(note.dispatchedAt) : formatDate(note.createdAt)}</p></div></CardContent></Card>
    <div className="grid gap-5 lg:grid-cols-[minmax(0,1.5fr)_minmax(320px,.85fr)]"><Card><CardHeader><CardTitle>Delivery outcome summary</CardTitle><p className="text-sm text-slate-500">Classify each dispatched batch-specific order line. Barcode inspection is available for individual units.</p></CardHeader><CardContent><div className="grid grid-cols-3 gap-3 pb-5"><div className="rounded-lg bg-blue-50 p-3"><p className="text-xs text-blue-700">Pending</p><p className="text-2xl font-semibold text-blue-900">{pending}</p></div><div className="rounded-lg bg-emerald-50 p-3"><p className="text-xs text-emerald-700">Delivered</p><p className="text-2xl font-semibold text-emerald-900">{delivered}</p></div><div className="rounded-lg bg-amber-50 p-3"><p className="text-xs text-amber-700">Returned</p><p className="text-2xl font-semibold text-amber-900">{returned}</p></div></div><div className="overflow-x-auto"><table className="w-full min-w-[700px] text-left text-sm"><thead className="border-b bg-slate-50 text-xs uppercase text-slate-500"><tr><th className="px-3 py-2">Product / batch line</th><th className="px-3 py-2 text-right">Pending</th><th className="px-3 py-2">Returned</th><th className="px-3 py-2">Accepted delivery</th></tr></thead><tbody>{products.map(product => {
      const returnedCount = returnedByGroup.get(product.key) ?? 0;
      const remaining = product.pending - returnedCount;
      return <tr key={product.key}><td className="px-3 py-3">{product.name}<div className="text-xs text-slate-500">{[product.sku, product.batch].filter(Boolean).join(' / ')}</div></td>
        <td className="px-3 text-right">{product.pending}</td><td className="px-3">{returnedCount}</td><td className="px-3"><label className="flex items-center gap-2">
        <input type="checkbox" disabled={!canRecord || remaining === 0} checked={Boolean(accepted[product.key])} onChange={event => setAccepted({ ...accepted, [product.key]: event.target.checked })} />Deliver remaining {remaining}</label></td></tr>;
    })}</tbody></table></div></CardContent></Card>
      <Card><CardHeader><CardTitle className="flex items-center gap-2"><Eye className="h-4 w-4" />Barcode inspection</CardTitle><p className="text-sm text-slate-500">Select the condition of each returned barcode. Then confirm delivery of the remaining units above.</p></CardHeader><CardContent className="space-y-3"><div className="flex gap-2"><Input placeholder="Search barcode" value={search} onChange={(event) => { setSearch(event.target.value); setPage(1); }} /><select className="h-10 rounded-md border border-slate-200 bg-white px-2 text-sm" value={status} onChange={(event) => { setStatus(event.target.value as DeliveryNoteUnitStatus | ''); setPage(1); }}><option value="">All</option><option value="DISPATCHED">Pending</option><option value="DELIVERED">Delivered</option><option value="REJECTED">Returned</option></select></div><div className="max-h-[430px] overflow-auto rounded-lg border"><table className="w-full text-left text-xs"><thead className="sticky top-0 border-b bg-slate-50 text-slate-500"><tr><th className="px-3 py-2">Select</th><th className="px-3 py-2">Barcode</th><th className="px-3 py-2">Product</th><th className="px-3 py-2">Status</th></tr></thead><tbody className="divide-y divide-slate-100">{rows.map((row) => <tr key={row.id}><td className="px-3 py-2">{canRecord && row.status === 'DISPATCHED' ? <select aria-label={'Return condition for ' + row.unit.barcode} value={returns[row.unitId]?.condition ?? ''} onChange={event => {
      const condition = event.target.value as UnitReturnCondition | '';
      const group = row.orderProductId ?? row.unit.product.id;
      setAccepted(current => ({ ...current, [group]: false }));
      setReturns(current => {
        const next = { ...current };
        if (condition) next[row.unitId] = { group, condition };
        else delete next[row.unitId];
        return next;
      });
    }}><option value="">No return</option><option value="REUSABLE">Reusable return</option><option value="DAMAGED">Damaged return</option></select> : <input type="checkbox" aria-label="Select pending replacement" checked={selectedReturnIds.includes(row.unitId)} disabled={!(canManageReplacements || canCloseReplacements) || row.status !== 'REJECTED' || row.returnCondition !== 'DAMAGED' || row.replacementStatus !== 'AWAITING_RESERVATION'} onChange={(event) => setSelectedReturnIds((current) => event.target.checked ? [...new Set([...current, row.unitId])] : current.filter((value) => value !== row.unitId))} />}</td><td className="px-3 py-2 font-mono">{row.unit.barcode}</td><td className="px-3 py-2">{row.unit.product.name}</td><td className="px-3 py-2"><Badge variant={row.replacementStatus === 'AWAITING_RESERVATION' ? 'warning' : row.status === 'DELIVERED' ? 'success' : row.status === 'REJECTED' ? 'warning' : 'info'}>{row.replacementStatus === 'AWAITING_RESERVATION' ? 'REPLACEMENT PENDING' : row.replacementStatus === 'RESERVED' ? 'REPLACEMENT RESERVED' : row.replacementStatus === 'CLOSED_UNFULFILLED' ? 'Closed unfulfilled' : row.status}</Badge>{row.returnCondition && <p>{row.returnCondition === 'DAMAGED' ? 'Reported damaged' : 'Reported reusable'} / Stock stage: {row.unit.status}</p>}</td></tr>)}</tbody></table></div><div className="flex items-center justify-between text-xs text-slate-500"><span>{unitMeta.total} units  /  page {unitMeta.page} of {unitMeta.totalPages}</span><div className="flex gap-1"><Button size="sm" variant="outline" disabled={page <= 1} onClick={() => setPage((value) => value - 1)}><ChevronLeft className="h-4 w-4" /></Button><Button size="sm" variant="outline" disabled={page >= unitMeta.totalPages} onClick={() => setPage((value) => value + 1)}><ChevronRight className="h-4 w-4" /></Button></div></div></CardContent></Card></div>
    {pendingReplacementCount > 0 && <Card className="border-amber-200"><CardHeader><CardTitle>Replacement tracking</CardTitle><p className="text-sm text-slate-600">Damaged returns can remain pending without reserving stock. Filter barcode inspection to REJECTED to select returned units.</p></CardHeader><CardContent className="space-y-4"><Badge variant="warning">{pendingReplacementCount} replacement unit(s) awaiting reservation</Badge>{(canManageReplacements || canCloseReplacements) && rejectedRows.length > 0 && <><div className="grid gap-3 sm:grid-cols-2">{canManageReplacements && <select className="h-10 rounded-md border border-slate-200 bg-white px-3 text-sm" value={replacementBatchId} onChange={(event) => setReplacementBatchId(event.target.value)} disabled={!replacementProductId || replacementBatches.isPending}><option value="">Choose replacement batch</option>{eligibleBatches.map((batch) => <option key={batch.id} value={batch.id}>{batch.batchNumber}  /  available {batch.availableQuantity}  /  {batch.sellingPrice.toLocaleString()}</option>)}</select>}<Textarea value={replacementRemarks} onChange={(event) => setReplacementRemarks(event.target.value)} placeholder="Reason (required to defer or close)" /></div><div className="flex flex-wrap gap-2">{canManageReplacements && <><Button disabled={!canReserve || replacementMutation.isPending} onClick={() => void manageReplacements('reserve')}>Reserve selected</Button><Button variant="outline" disabled={!selectedReturnIds.length || replacementRemarks.trim().length < 3 || replacementMutation.isPending} onClick={() => void manageReplacements('defer')}>Defer reservation</Button></>}{canCloseReplacements && <Button variant="destructive" disabled={!selectedReturnIds.length || replacementRemarks.trim().length < 3 || replacementMutation.isPending} onClick={() => void manageReplacements('close')}>Close unfulfilled</Button>}</div>{selectedReturnRows.length > 0 && <p className="text-sm" aria-live="polite">Reserving {selectedReturnRows.length} would leave {Math.max(0, pendingReplacementCount - selectedReturnRows.length)} awaiting reservation.</p>}{selectedReturnRows.length > 0 && !replacementProductConsistent && <p className="text-sm text-rose-700">Select returned units for one product at a time.</p>}</>}</CardContent></Card>}    <div className="grid gap-5 lg:grid-cols-[minmax(0,1.5fr)_minmax(320px,.85fr)]"><div /><aside className="space-y-5 screen-only">{canRecord && <Card><CardHeader><CardTitle>Submit outcome</CardTitle><p className="text-sm text-slate-500">Allocated {assigned} of {pending} pending units.</p></CardHeader><CardContent className="space-y-3"><Textarea value={remarks} onChange={(event) => setRemarks(event.target.value)} placeholder="Optional handover remarks" />{role === 'STOCK_KEEPER' && (Object.keys(returns).length > 0 || note.status === 'REJECTION_DECLINED') && <p className="rounded-md bg-amber-50 p-2 text-xs text-amber-800">Submission will wait for Stock Manager review.</p>}<Button className="w-full" disabled={!complete || submit.isPending} onClick={() => void submitOutcome()}><Truck className="mr-2 h-4 w-4" />{submit.isPending ? 'Submitting...' : 'Submit delivery outcome'}</Button></CardContent></Card>}{canReview && <Card className="border-amber-200"><CardHeader><CardTitle className="flex items-center gap-2"><ShieldCheck className="h-4 w-4" />Stock Manager review</CardTitle></CardHeader><CardContent className="space-y-3"><Textarea value={reviewRemarks} onChange={(event) => setReviewRemarks(event.target.value)} placeholder="Review remarks (required)" /><div className="flex gap-2"><Button className="flex-1" disabled={reviewRemarks.trim().length < 3 || review.isPending} onClick={() => void doReview('approve')}><Check className="mr-2 h-4 w-4" />Approve</Button><Button variant="destructive" className="flex-1" disabled={reviewRemarks.trim().length < 3 || review.isPending} onClick={() => void doReview('decline')}><X className="mr-2 h-4 w-4" />Decline</Button></div></CardContent></Card>}</aside></div><PrintableDeliveryNote note={note} open={printOpen} onOpenChange={setPrintOpen} /><style>{'@media print { .screen-only { display: none !important; } body { background: white !important; } main { padding: 0 !important; } }'}</style></main>;
}
export default DeliveryNoteDetailPage;
