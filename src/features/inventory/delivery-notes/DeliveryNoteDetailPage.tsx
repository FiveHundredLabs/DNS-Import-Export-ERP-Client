import { useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { AlertCircle, Check, Printer, ShieldCheck, Truck, X } from 'lucide-react';
import { toast } from 'sonner';
import { Badge } from '../../../components/ui/badge';
import { Button } from '../../../components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '../../../components/ui/card';
import { Input } from '../../../components/ui/input';
import { PageHeader } from '../../../components/common/PageHeader';
import { Textarea } from '../../../components/ui/textarea';
import { useAuth } from '../../../hooks/useAuth';
import { useDeliveryNote, useReviewDeliveryRejection, useSubmitDeliveryOutcome } from '../../../api/delivery-notes/delivery-notes.hooks';
import type { DeliveryNoteStatus, UnitReturnCondition } from '../../../api/delivery-notes/delivery-notes.types';
import { extractErrorMessage } from '../../../api/client';
import { formatDate } from '../../../utils/formatters';

type UnitOutcome = 'DELIVERED' | 'REUSABLE' | 'DAMAGED' | '';

function variant(status: DeliveryNoteStatus): 'success' | 'warning' | 'destructive' | 'info' | 'outline' {
  if (status === 'DELIVERED' || status === 'REJECTION_APPROVED') return 'success';
  if (status === 'REJECTION_PENDING_APPROVAL' || status === 'CANCELLATION_PENDING') return 'warning';
  if (status === 'REJECTED' || status === 'CANCELLED') return 'destructive';
  if (status === 'DISPATCHED' || status === 'PARTIALLY_REJECTED') return 'info';
  return 'outline';
}

export function DeliveryNoteDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { rawUser } = useAuth();
  const query = useDeliveryNote(id);
  const note = query.data;
  const [outcomes, setOutcomes] = useState<Record<string, UnitOutcome>>({});
  const [outcomeRemarks, setOutcomeRemarks] = useState('');
  const [returnReason, setReturnReason] = useState('');
  const [reviewRemarks, setReviewRemarks] = useState('');
  const submitOutcome = useSubmitDeliveryOutcome(id ?? '');
  const review = useReviewDeliveryRejection(id ?? '');
  const currentRole = rawUser?.role;
  const pendingUnits = useMemo(() => note?.deliveryNoteUnits?.filter((unit) => unit.status === 'DISPATCHED') ?? [], [note]);
  const fullyCategorized = pendingUnits.length > 0 && pendingUnits.every((unit) => outcomes[unit.unitId]);
  const canRecordOutcome = ['STOCK_KEEPER', 'STOCK_MANAGER'].includes(currentRole ?? '') && ['DISPATCHED', 'REJECTION_DECLINED'].includes(note?.status ?? '');
  const canReview = currentRole === 'STOCK_MANAGER' && note?.status === 'REJECTION_PENDING_APPROVAL';

  const onSubmitOutcome = async () => {
    if (!note || !fullyCategorized) return toast.error('Set an outcome for every unit still in dispatch.');
    const deliveredUnitIds = pendingUnits.filter((unit) => outcomes[unit.unitId] === 'DELIVERED').map((unit) => unit.unitId);
    const returnedUnits = pendingUnits.flatMap((unit) => {
      const outcome = outcomes[unit.unitId];
      if (outcome !== 'REUSABLE' && outcome !== 'DAMAGED') return [];
      return [{
        unitId: unit.unitId,
        condition: (outcome === 'REUSABLE' ? 'REUSABLE' : 'DAMAGED') as UnitReturnCondition,
        reason: returnReason.trim() || undefined,
      }];
    });
    try {
      const updated = await submitOutcome.mutateAsync({ deliveredUnitIds, returnedUnits, remarks: outcomeRemarks.trim() || undefined });
      toast.success(updated.status === 'REJECTION_PENDING_APPROVAL' ? 'Delivery outcome submitted for Stock Manager review.' : 'Delivery outcome recorded.');
      setOutcomes({});
      setOutcomeRemarks('');
      setReturnReason('');
    } catch (error) {
      toast.error(extractErrorMessage(error, 'Delivery outcome could not be submitted.'));
    }
  };

  const onReview = async (action: 'approve' | 'decline') => {
    if (!note || reviewRemarks.trim().length < 3) return toast.error('Enter review remarks (at least 3 characters).');
    try {
      await review.mutateAsync({ action, payload: { remarks: reviewRemarks.trim() } });
      toast.success(action === 'approve' ? 'Customer delivery outcome approved.' : 'Outcome declined. The Delivery Note is available for reinspection.');
      setReviewRemarks('');
    } catch (error) {
      toast.error(extractErrorMessage(error, 'The review could not be completed.'));
    }
  };

  if (query.isPending) return <main className="space-y-4 p-5"><div className="h-8 w-72 animate-pulse rounded bg-slate-100" /><div className="h-64 animate-pulse rounded-xl bg-slate-100" /></main>;
  if (query.isError || !note) return <main className="space-y-4 p-5"><PageHeader title="Delivery Note" backUrl="/inventory/delivery-notes" backLabel="Delivery Notes" /><div className="flex flex-col items-center gap-3 rounded-xl border border-rose-200 bg-rose-50 p-8 text-center text-rose-800"><AlertCircle className="h-8 w-8" /><p>Delivery Note could not be loaded.</p><Button variant="outline" onClick={() => void query.refetch()}>Retry</Button></div></main>;

  const units = note.deliveryNoteUnits ?? [];
  const deliveredCount = units.filter((unit) => unit.status === 'DELIVERED').length;
  const returnedCount = units.filter((unit) => unit.status === 'REJECTED').length;

  return (
    <main className="w-full space-y-5 px-4 py-5 sm:px-6 lg:px-8">
      <div className="screen-only">
        <PageHeader title={note.deliveryNoteNumber} subtitle={`Order ${note.order?.orderNumber ?? 'â€”'} Â· ${note.order?.customer?.companyName ?? 'â€”'}`} badge={<Badge variant={variant(note.status)}>{note.status.replace(/_/g, ' ')}</Badge>} backUrl="/inventory/delivery-notes" backLabel="Delivery Notes" actions={<Button variant="outline" onClick={() => window.print()}><Printer className="mr-2 h-4 w-4" />Print</Button>} />
      </div>
      <div className="grid gap-5 lg:grid-cols-[minmax(0,1.5fr)_minmax(280px,.8fr)]">
        <div className="space-y-5">
          <Card>
            <CardHeader><CardTitle>Dispatch and Delivery</CardTitle></CardHeader>
            <CardContent className="grid gap-4 text-sm sm:grid-cols-2">
              <div><p className="text-xs uppercase text-slate-500">Customer</p><p className="mt-1 font-medium">{note.order?.customer?.companyName ?? 'â€”'}</p><p className="text-xs text-slate-500">{note.order?.customer?.customerCode ?? ''}</p></div>
              <div><p className="text-xs uppercase text-slate-500">Delivery Address</p><p className="mt-1 whitespace-pre-wrap">{note.deliveryAddress}</p></div>
              <div><p className="text-xs uppercase text-slate-500">Delivery Person</p><p className="mt-1">{note.deliveryPerson}{note.deliveryPersonContact ? ` Â· ${note.deliveryPersonContact}` : ''}</p></div>
              <div><p className="text-xs uppercase text-slate-500">Vehicle / Dispatched</p><p className="mt-1">{note.vehicleNumber || 'â€”'} Â· {note.dispatchedAt ? formatDate(note.dispatchedAt) : formatDate(note.createdAt)}</p></div>
              {note.dispatchNote && <div className="sm:col-span-2"><p className="text-xs uppercase text-slate-500">Dispatch Note</p><p className="mt-1 whitespace-pre-wrap">{note.dispatchNote}</p></div>}
              {note.rejectionReviewRemarks && <div className="rounded-md bg-slate-50 p-3 sm:col-span-2"><p className="text-xs font-semibold uppercase text-slate-500">Review Remarks</p><p className="mt-1 whitespace-pre-wrap">{note.rejectionReviewRemarks}</p></div>}
            </CardContent>
          </Card>
          <Card>
            <CardHeader><CardTitle>Physical Units <span className="ml-2 text-xs font-normal text-slate-500">{units.length} total Â· {deliveredCount} delivered Â· {returnedCount} returned</span></CardTitle></CardHeader>
            <CardContent>
              <div className="overflow-x-auto"><table className="w-full min-w-[650px] text-left text-sm"><thead className="border-b bg-slate-50 text-xs uppercase text-slate-500"><tr><th className="px-3 py-2">Barcode</th><th className="px-3 py-2">Product</th><th className="px-3 py-2">Outcome</th><th className="px-3 py-2">Return Details</th></tr></thead><tbody className="divide-y divide-slate-100">{units.map((unit) => <tr key={unit.id}><td className="px-3 py-3 font-mono">{unit.unit.barcode}</td><td className="px-3 py-3">{unit.unit.product.name}<div className="text-xs text-slate-500">{unit.unit.product.sku}</div></td><td className="px-3 py-3"><Badge variant={unit.status === 'DELIVERED' ? 'success' : unit.status === 'REJECTED' ? 'warning' : 'info'}>{unit.status.replace(/_/g, ' ')}</Badge></td><td className="px-3 py-3 text-xs text-slate-600">{unit.returnCondition ? `${unit.returnCondition}${unit.rejectionReason ? ` Â· ${unit.rejectionReason}` : ''}` : unit.inspectionResult || 'â€”'}</td></tr>)}</tbody></table></div>
              {units.length === 0 && <p className="py-6 text-center text-sm text-slate-500">No unit rows are attached to this Delivery Note.</p>}
            </CardContent>
          </Card>
        </div>
        <aside className="space-y-5 screen-only">
          {canRecordOutcome && <Card>
            <CardHeader><CardTitle>Record Customer Outcome</CardTitle><p className="text-xs text-slate-500">Classify each unit still in dispatch. Returned items are physically inspected before the result is processed.</p></CardHeader>
            <CardContent className="space-y-4">
              {pendingUnits.length === 0 ? <p className="text-sm text-slate-500">There are no dispatched units awaiting an outcome.</p> : <div className="max-h-96 space-y-3 overflow-y-auto pr-1">{pendingUnits.map((unit) => <div key={unit.id} className="space-y-2 rounded-md border border-slate-200 p-3"><p className="font-mono text-xs font-semibold">{unit.unit.barcode}</p><p className="text-xs text-slate-500">{unit.unit.product.name}</p><div className="flex flex-wrap gap-2">{([['DELIVERED', 'Delivered'], ['REUSABLE', 'Returned Â· reusable'], ['DAMAGED', 'Returned Â· damaged']] as const).map(([value, label]) => <label key={value} className="flex cursor-pointer items-center gap-1.5 text-xs"><input type="radio" name={`outcome-${unit.unitId}`} checked={outcomes[unit.unitId] === value} onChange={() => setOutcomes((current) => ({ ...current, [unit.unitId]: value }))} />{label}</label>)}</div></div>)}</div>}
              {pendingUnits.some((unit) => outcomes[unit.unitId] === 'REUSABLE' || outcomes[unit.unitId] === 'DAMAGED') && <label className="block space-y-1 text-xs font-medium text-slate-700">Return reason (optional)<Input value={returnReason} onChange={(event) => setReturnReason(event.target.value)} maxLength={500} placeholder="Reason for customer return" /></label>}
              <label className="block space-y-1 text-xs font-medium text-slate-700">Handover remarks<Textarea value={outcomeRemarks} onChange={(event) => setOutcomeRemarks(event.target.value)} maxLength={2000} placeholder="Optional handover remarks" /></label>
              {currentRole === 'STOCK_KEEPER' && <p className="rounded-md bg-amber-50 p-2 text-xs text-amber-800">Submission will wait for Stock Manager review.</p>}
              <Button className="w-full" disabled={!fullyCategorized || submitOutcome.isPending} onClick={() => void onSubmitOutcome()}><Truck className="mr-2 h-4 w-4" />{submitOutcome.isPending ? 'Submittingâ€¦' : 'Submit Delivery Outcome'}</Button>
            </CardContent>
          </Card>}
          {canReview && <Card className="border-amber-200">
            <CardHeader><CardTitle className="flex items-center gap-2"><ShieldCheck className="h-4 w-4 text-amber-700" />Stock Manager Review</CardTitle><p className="text-xs text-slate-500">Review the delivered and returned barcode outcomes before stock is reconciled.</p></CardHeader>
            <CardContent className="space-y-3"><label className="block space-y-1 text-xs font-medium text-slate-700">Review remarks <span className="text-rose-600">*</span><Textarea required minLength={3} value={reviewRemarks} onChange={(event) => setReviewRemarks(event.target.value)} maxLength={2000} /></label><div className="flex gap-2"><Button className="flex-1" disabled={reviewRemarks.trim().length < 3 || review.isPending} onClick={() => void onReview('approve')}><Check className="mr-2 h-4 w-4" />Approve</Button><Button variant="destructive" className="flex-1" disabled={reviewRemarks.trim().length < 3 || review.isPending} onClick={() => void onReview('decline')}><X className="mr-2 h-4 w-4" />Decline</Button></div></CardContent>
          </Card>}
        </aside>
      </div>
      <style>{'@media print { .screen-only { display: none !important; } body { background: white !important; } main { padding: 0 !important; } }'}</style>
    </main>
  );
}

export default DeliveryNoteDetailPage;
