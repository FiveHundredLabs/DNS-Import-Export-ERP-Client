import { useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  AlertCircle,
  AlertTriangle,
  Barcode,
  Calendar,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Eye,
  MapPin,
  Printer,
  RotateCcw,
  Search,
  ShieldCheck,
  Truck,
  User,
  X,
} from 'lucide-react';
import { toast } from 'sonner';
import { Badge } from '../../../components/ui/badge';
import { Button } from '../../../components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '../../../components/ui/card';
import { Input } from '../../../components/ui/input';
import { PageHeader } from '../../../components/common/PageHeader';
import { Textarea } from '../../../components/ui/textarea';
import { useAuth } from '../../../hooks/useAuth';
import {
  useDeliveryNote,
  useDeliveryNoteUnits,
  useReviewDeliveryRejection,
  useSubmitDeliveryOutcome,
} from '../../../api/delivery-notes/delivery-notes.hooks';
import type {
  DeliveryNoteStatus,
  DeliveryNoteUnitStatus,
  UnitReturnCondition,
} from '../../../api/delivery-notes/delivery-notes.types';
import { extractErrorMessage } from '../../../api/client';
import { formatDate } from '../../../utils/formatters';
import { cn } from '../../../utils/cn';
import { PrintableDeliveryNote } from './PrintableDeliveryNote';
import {
  ReplacementReservationPanel,
  type AwaitingReplacementUnitItem,
} from './ReplacementReservationPanel';

const RETURN_REASON_PRESETS = [
  'Transit damage',
  'Defective unit',
  'Packaging damaged',
  'Customer refused',
  'Wrong item',
];

function statusVariant(
  status: DeliveryNoteStatus,
): 'success' | 'warning' | 'destructive' | 'info' | 'outline' {
  if (status === 'DELIVERED' || status === 'REJECTION_APPROVED') return 'success';
  if (status === 'REJECTION_PENDING_APPROVAL' || status === 'CANCELLATION_PENDING') {
    return 'warning';
  }
  if (status === 'REJECTED' || status === 'CANCELLED') return 'destructive';
  if (status === 'DISPATCHED' || status === 'PARTIALLY_REJECTED') return 'info';
  return 'outline';
}

function formatStatusLabel(status: string): string {
  return status
    .replace(/_/g, ' ')
    .toLowerCase()
    .replace(/\b\w/g, (ch) => ch.toUpperCase());
}

export function DeliveryNoteDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { rawUser } = useAuth();
  const noteQuery = useDeliveryNote(id);
  const note = noteQuery.data;

  const [printOpen, setPrintOpen] = useState(false);
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<DeliveryNoteUnitStatus | ''>('');

  // Delivery outcome classification state
  const [accepted, setAccepted] = useState<Record<string, boolean>>({});
  const [returns, setReturns] = useState<
    Record<string, { group: string; condition: UnitReturnCondition; reason: string }>
  >({});
  const [remarks, setRemarks] = useState('');
  const [reviewRemarks, setReviewRemarks] = useState('');

  useEffect(() => {
    setAccepted({});
    setReturns({});
  }, [id, note?.status]);

  const unitsQuery = useDeliveryNoteUnits(id, {
    page,
    limit: 50,
    search,
    status: statusFilter || undefined,
  });
  const summaryQuery = useDeliveryNoteUnits(id, { limit: 1 });

  const summary = summaryQuery.data?.summary ?? {};
  const replacementSummaryRaw = summaryQuery.data?.replacementSummary ?? {};
  const pending = summary.DISPATCHED ?? 0;
  const delivered = summary.DELIVERED ?? 0;
  const returned = summary.REJECTED ?? 0;
  const totalUnits = pending + delivered + returned;
  const pendingReplacementCount = replacementSummaryRaw.AWAITING_RESERVATION ?? 0;
  const reservedReplacementCount =
    (replacementSummaryRaw.RESERVED ?? 0) + (replacementSummaryRaw.DISPATCHED ?? 0);
  const totalReplacementRequired =
    pendingReplacementCount +
    reservedReplacementCount +
    (replacementSummaryRaw.CLOSED_UNFULFILLED ?? 0);

  // Dedicated query so Replacement Reservation always sees all awaiting damaged units
  // regardless of Barcode Inspection's active filter or page.
  const pendingReplacementsQuery = useDeliveryNoteUnits(
    pendingReplacementCount > 0 ? id : undefined,
    { page: 1, limit: 100, status: 'REJECTED' },
  );

  const submit = useSubmitDeliveryOutcome(id ?? '');
  const review = useReviewDeliveryRejection(id ?? '');

  const role = rawUser?.role;
  const canRecord =
    ['STOCK_KEEPER', 'STOCK_MANAGER', 'SALES_MANAGER', 'MANAGER', 'DIRECTOR'].includes(
      role ?? '',
    ) && ['DISPATCHED', 'REJECTION_DECLINED'].includes(note?.status ?? '');
  const canReview =
    ['STOCK_MANAGER', 'DIRECTOR'].includes(role ?? '') &&
    note?.status === 'REJECTION_PENDING_APPROVAL';
  const canReserveReplacements = ['STOCK_MANAGER', 'SALES_MANAGER', 'MANAGER', 'DIRECTOR'].includes(
    role ?? '',
  );
  const canCloseReplacements = ['SALES_MANAGER', 'MANAGER', 'DIRECTOR'].includes(role ?? '');

  const products = useMemo(() => {
    if (!note || !summaryQuery.data) return [];
    return summaryQuery.data.unitSummary
      .filter((row) => row.status === 'DISPATCHED')
      .map((row) => {
        const line = note.order?.items?.find((item) =>
          row.orderProductId ? item.id === row.orderProductId : item.productId === row.productId,
        );
        return {
          key: row.orderProductId ?? row.productId,
          productId: row.productId,
          orderProductId: row.orderProductId ?? null,
          name: line?.product.name ?? row.productId,
          sku: line?.product.sku,
          batch: line?.batchNumberSnapshot,
          pending: row.quantity,
        };
      });
  }, [note, summaryQuery.data]);

  const returnedByGroup = useMemo(() => {
    const map = new Map<string, number>();
    for (const row of Object.values(returns)) {
      map.set(row.group, (map.get(row.group) ?? 0) + 1);
    }
    return map;
  }, [returns]);

  const markedReusableCount = useMemo(
    () => Object.values(returns).filter((r) => r.condition === 'REUSABLE').length,
    [returns],
  );
  const markedDamagedCount = useMemo(
    () => Object.values(returns).filter((r) => r.condition === 'DAMAGED').length,
    [returns],
  );
  const markedDeliverCount = useMemo(
    () =>
      products.reduce((sum, row) => {
        const retCount = returnedByGroup.get(row.key) ?? 0;
        const rem = Math.max(0, row.pending - retCount);
        return sum + (accepted[row.key] ? rem : 0);
      }, 0),
    [products, returnedByGroup, accepted],
  );

  const assigned = products.reduce(
    (sum, row) => sum + (accepted[row.key] ? row.pending : (returnedByGroup.get(row.key) ?? 0)),
    0,
  );
  const complete = pending > 0 && assigned === pending;

  const confirmAllRemainingDelivered = () => {
    const next: Record<string, boolean> = {};
    for (const row of products) {
      const rem = row.pending - (returnedByGroup.get(row.key) ?? 0);
      if (rem > 0) next[row.key] = true;
    }
    setAccepted(next);
  };

  const submitOutcome = async () => {
    if (!complete) return toast.error('Review every pending line before submitting.');
    try {
      const outcomeGroups = products
        .filter((row) => accepted[row.key])
        .map((row) => ({
          orderProductId: row.orderProductId,
          productId: row.productId,
          deliveredQuantity: row.pending - (returnedByGroup.get(row.key) ?? 0),
        }))
        .filter((g) => g.deliveredQuantity > 0);
      const returnedUnits = Object.entries(returns).map(([unitId, row]) => ({
        unitId,
        condition: row.condition,
        reason: row.reason.trim() || undefined,
      }));
      const result = await submit.mutateAsync({
        outcomeGroups,
        deliveredUnitIds: [],
        returnedUnits,
        remarks: remarks.trim() || undefined,
      });
      toast.success(
        result.status === 'REJECTION_PENDING_APPROVAL'
          ? 'Outcome submitted for Stock Manager review.'
          : 'Delivery outcome recorded.',
      );
      setAccepted({});
      setReturns({});
      setRemarks('');
    } catch (error) {
      toast.error(extractErrorMessage(error, 'Delivery outcome could not be submitted.'));
    }
  };

  const doReview = async (action: 'approve' | 'decline') => {
    if (reviewRemarks.trim().length < 3) {
      return toast.error('Enter review remarks (at least 3 characters).');
    }
    try {
      await review.mutateAsync({ action, payload: { remarks: reviewRemarks.trim() } });
      toast.success(action === 'approve' ? 'Outcome approved.' : 'Outcome declined.');
      setReviewRemarks('');
    } catch (error) {
      toast.error(extractErrorMessage(error, 'The review could not be completed.'));
    }
  };

  const awaitingReplacementItems: AwaitingReplacementUnitItem[] = useMemo(() => {
    if (!id) return [];
    const source = pendingReplacementsQuery.data?.data ?? unitsQuery.data?.data ?? [];
    return source
      .filter(
        (row) =>
          row.status === 'REJECTED' &&
          row.returnCondition === 'DAMAGED' &&
          row.replacementStatus === 'AWAITING_RESERVATION',
      )
      .map((row) => {
        const orderLine = note?.order?.items?.find((item) =>
          row.orderProductId
            ? item.id === row.orderProductId
            : item.productId === row.unit.product.id,
        );
        return {
          deliveryNoteId: id,
          deliveryNoteNumber: note?.deliveryNoteNumber,
          unitId: row.unitId,
          barcode: row.unit.barcode,
          productId: row.unit.product.id,
          productName: row.unit.product.name,
          sku: row.unit.product.sku,
          originalBatchId: row.unit.stockBatchId ?? orderLine?.stockBatchId ?? null,
          originalBatchNumber: orderLine?.batchNumberSnapshot ?? null,
          rejectionReason: row.rejectionReason ?? null,
        };
      });
  }, [id, note, pendingReplacementsQuery.data?.data, unitsQuery.data?.data]);

  if (noteQuery.isPending) {
    return (
      <main className="w-full space-y-5 px-4 py-5 sm:px-6 lg:px-8">
        <div className="h-10 w-72 animate-pulse rounded-lg bg-slate-100" />
        <div className="h-28 animate-pulse rounded-xl bg-slate-100" />
        <div className="h-72 animate-pulse rounded-xl bg-slate-100" />
      </main>
    );
  }

  if (noteQuery.isError || !note) {
    return (
      <main className="w-full space-y-4 px-4 py-5 sm:px-6 lg:px-8">
        <PageHeader
          title="Delivery Note"
          backUrl="/inventory/delivery-notes"
          backLabel="Delivery Notes"
        />
        <div className="flex flex-col items-center gap-3 rounded-xl border border-rose-200 bg-rose-50 p-8 text-rose-800">
          <AlertCircle className="h-7 w-7 text-rose-600" />
          <p className="font-medium">Delivery Note could not be loaded.</p>
          <Button variant="outline" onClick={() => void noteQuery.refetch()}>
            Retry
          </Button>
        </div>
      </main>
    );
  }

  const rows = Array.isArray(unitsQuery.data?.data) ? unitsQuery.data.data : [];
  const unitMeta =
    unitsQuery.data?.meta && typeof unitsQuery.data.meta === 'object'
      ? unitsQuery.data.meta
      : { total: 0, page: 1, limit: 50, totalPages: 1 };

  return (
    <main className="w-full space-y-6 px-4 py-5 sm:px-6 lg:px-8">
      {/* Header */}
      <div className="screen-only">
        <PageHeader
          title={note.deliveryNoteNumber}
          subtitle={
            note.order?.orderNumber
              ? `Order ${note.order.orderNumber} · ${note.order.customer?.companyName ?? '—'}`
              : (note.order?.customer?.companyName ?? 'Delivery Note')
          }
          badge={
            <Badge variant={statusVariant(note.status)}>{formatStatusLabel(note.status)}</Badge>
          }
          backUrl="/inventory/delivery-notes"
          backLabel="Delivery Notes"
          actions={
            <div className="flex flex-wrap items-center gap-2">
              {note.orderId && (
                <Link to={`/orders/${note.orderId}`}>
                  <Button variant="outline" size="sm">
                    View Sales Order
                  </Button>
                </Link>
              )}
              <Button variant="outline" size="sm" onClick={() => setPrintOpen(true)}>
                <Printer className="mr-1.5 h-4 w-4" />
                Print Delivery Note
              </Button>
            </div>
          }
        />
      </div>

      {/* Metadata Strip */}
      <Card className="border-slate-200/90 shadow-sm">
        <CardContent className="grid gap-4 p-5 text-sm sm:grid-cols-2 lg:grid-cols-4">
          <div className="flex items-start gap-2.5">
            <User className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                Customer
              </p>
              <p className="mt-0.5 font-semibold text-slate-900">
                {note.order?.customer?.companyName ?? '—'}
              </p>
              {note.order?.customer?.customerCode && (
                <p className="font-mono text-xs text-slate-400">
                  {note.order.customer.customerCode}
                </p>
              )}
            </div>
          </div>

          <div className="flex items-start gap-2.5">
            <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                Delivery Address
              </p>
              <p className="mt-0.5 text-slate-800">{note.deliveryAddress}</p>
            </div>
          </div>

          <div className="flex items-start gap-2.5">
            <Truck className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                Delivery Person
              </p>
              <p className="mt-0.5 font-medium text-slate-900">{note.deliveryPerson}</p>
              {(note.deliveryPersonContact || note.vehicleNumber) && (
                <p className="text-xs text-slate-500">
                  {[note.deliveryPersonContact, note.vehicleNumber].filter(Boolean).join(' · ')}
                </p>
              )}
            </div>
          </div>

          <div className="flex items-start gap-2.5">
            <Calendar className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                Dispatched
              </p>
              <p className="mt-0.5 font-medium text-slate-900">
                {note.dispatchedAt ? formatDate(note.dispatchedAt) : formatDate(note.createdAt)}
              </p>
              {note.deliveredAt && (
                <p className="text-xs text-emerald-700">Delivered {formatDate(note.deliveredAt)}</p>
              )}
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Delivery Outcome KPI Tiles */}
      <div className="grid gap-4 sm:grid-cols-3">
        <div className="flex items-center justify-between rounded-xl border border-blue-200/80 bg-blue-50/60 p-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-blue-700">
              Pending Delivery
            </p>
            <p className="mt-1 text-3xl font-bold tabular-nums text-blue-950">{pending}</p>
            <p className="mt-0.5 text-xs text-blue-700/80">
              {totalUnits > 0 ? `${Math.round((pending / totalUnits) * 100)}% of dispatched` : '—'}
            </p>
          </div>
          <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-blue-100 text-blue-700">
            <Clock className="h-5 w-5" />
          </span>
        </div>

        <div className="flex items-center justify-between rounded-xl border border-emerald-200/80 bg-emerald-50/60 p-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-emerald-700">
              Delivered
            </p>
            <p className="mt-1 text-3xl font-bold tabular-nums text-emerald-950">{delivered}</p>
            <p className="mt-0.5 text-xs text-emerald-700/80">
              {totalUnits > 0
                ? `${Math.round((delivered / totalUnits) * 100)}% accepted`
                : '—'}
            </p>
          </div>
          <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-emerald-100 text-emerald-700">
            <CheckCircle2 className="h-5 w-5" />
          </span>
        </div>

        <div className="flex items-center justify-between rounded-xl border border-amber-200/80 bg-amber-50/60 p-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-amber-700">
              Returned / Rejected
            </p>
            <p className="mt-1 text-3xl font-bold tabular-nums text-amber-950">{returned}</p>
            <p className="mt-0.5 text-xs text-amber-700/80">
              {pendingReplacementCount > 0
                ? `${pendingReplacementCount} awaiting replacement`
                : reservedReplacementCount > 0
                  ? `${reservedReplacementCount} replacement reserved`
                  : 'No pending replacements'}
            </p>
          </div>
          <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-amber-100 text-amber-700">
            <RotateCcw className="h-5 w-5" />
          </span>
        </div>
      </div>

      {/* Main Responsive Content Grid */}
      <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_350px]">
        <div className="space-y-6">
          {/* Minimal, Clean Replacement Reservation Panel */}
          {pendingReplacementCount > 0 && (
            <ReplacementReservationPanel
              scopeKey={`dn:${note.id}`}
              units={awaitingReplacementItems}
              summary={{
                required: totalReplacementRequired || pendingReplacementCount,
                reserved: reservedReplacementCount,
                awaiting: pendingReplacementCount,
              }}
              canReserve={canReserveReplacements}
              canDefer={canReserveReplacements}
              canClose={canCloseReplacements}
              isLoading={pendingReplacementsQuery.isPending}
            />
          )}

          {/* Barcode Inspection & Return Classification */}
          <Card className="overflow-hidden border-slate-200/90 shadow-sm">
            <CardHeader className="border-b border-slate-100 bg-slate-50/60 pb-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Eye className="h-4 w-4 text-indigo-600" />
                  <div>
                    <CardTitle className="text-base font-semibold text-slate-900">
                      Barcode Inspection &amp; Unit Status
                    </CardTitle>
                    <p className="mt-0.5 text-xs text-slate-500">
                      {canRecord
                        ? 'Mark returned units as Reusable or Damaged with a reason, then confirm delivered quantities below.'
                        : 'Unit delivery statuses, return conditions, and reasons.'}
                    </p>
                  </div>
                </div>
                <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-600">
                  {unitMeta.total} unit{unitMeta.total === 1 ? '' : 's'}
                </span>
              </div>
            </CardHeader>

            <CardContent className="space-y-4 p-5">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="relative flex-1 sm:max-w-sm">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <Input
                    placeholder="Search barcode..."
                    value={search}
                    onChange={(event) => {
                      setSearch(event.target.value);
                      setPage(1);
                    }}
                    className="h-9 pl-9"
                  />
                </div>

                <div
                  role="group"
                  aria-label="Filter units by status"
                  className="inline-flex flex-wrap rounded-lg border border-slate-200 bg-slate-100/80 p-1"
                >
                  {(
                    [
                      { value: '', label: 'All' },
                      { value: 'DISPATCHED', label: `Pending (${pending})` },
                      { value: 'DELIVERED', label: `Delivered (${delivered})` },
                      { value: 'REJECTED', label: `Returned (${returned})` },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.value || 'ALL'}
                      type="button"
                      onClick={() => {
                        setStatusFilter(opt.value);
                        setPage(1);
                      }}
                      className={cn(
                        'rounded-md px-2.5 py-1 text-xs font-medium transition-all',
                        statusFilter === opt.value
                          ? 'bg-white text-slate-900 shadow-sm'
                          : 'text-slate-600 hover:text-slate-900',
                      )}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              {unitsQuery.isPending ? (
                <div className="space-y-2">
                  {[1, 2, 3].map((i) => (
                    <div key={i} className="h-14 animate-pulse rounded-lg bg-slate-100" />
                  ))}
                </div>
              ) : rows.length === 0 ? (
                <div className="rounded-xl border border-dashed border-slate-200 py-10 text-center text-sm text-slate-500">
                  No units match the current filter.
                </div>
              ) : (
                <div className="overflow-x-auto rounded-xl border border-slate-200">
                  <table className="w-full text-left text-sm">
                    <thead className="border-b bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
                      <tr>
                        <th className="px-4 py-2.5">Barcode &amp; Product</th>
                        <th className="px-4 py-2.5">Status / Condition</th>
                        {canRecord && <th className="px-4 py-2.5">Classify Unit</th>}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {rows.map((row) => {
                        const pendingReturn = returns[row.unitId];
                        const group = row.orderProductId ?? row.unit.product.id;

                        return (
                          <tr
                            key={row.id}
                            className={cn(
                              'align-top transition-colors',
                              pendingReturn?.condition === 'DAMAGED' && 'bg-rose-50/40',
                              pendingReturn?.condition === 'REUSABLE' && 'bg-amber-50/40',
                            )}
                          >
                            <td className="px-4 py-3">
                              <div className="flex items-center gap-2">
                                <Barcode className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                                <span className="font-mono text-xs font-semibold text-slate-900">
                                  {row.unit.barcode}
                                </span>
                              </div>
                              <p className="mt-1 text-xs font-medium text-slate-800">
                                {row.unit.product.name}
                              </p>
                              <p className="font-mono text-[11px] text-slate-500">
                                {row.unit.product.sku}
                              </p>
                            </td>

                            <td className="px-4 py-3">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <Badge
                                  variant={
                                    row.replacementStatus === 'AWAITING_RESERVATION'
                                      ? 'warning'
                                      : row.replacementStatus === 'RESERVED'
                                        ? 'info'
                                        : row.status === 'DELIVERED'
                                          ? 'success'
                                          : row.status === 'REJECTED'
                                            ? 'destructive'
                                            : 'info'
                                  }
                                >
                                  {row.replacementStatus === 'AWAITING_RESERVATION'
                                    ? 'Replacement Pending'
                                    : row.replacementStatus === 'RESERVED'
                                      ? 'Replacement Reserved'
                                      : row.replacementStatus === 'CLOSED_UNFULFILLED'
                                        ? 'Closed Unfulfilled'
                                        : row.status === 'DISPATCHED'
                                          ? 'Pending Delivery'
                                          : formatStatusLabel(row.status)}
                                </Badge>

                                {row.returnCondition && (
                                  <Badge
                                    variant={
                                      row.returnCondition === 'DAMAGED' ? 'destructive' : 'warning'
                                    }
                                  >
                                    {row.returnCondition === 'DAMAGED' ? 'Damaged' : 'Reusable'}
                                  </Badge>
                                )}
                              </div>

                              <p className="mt-1 text-[11px] text-slate-500">
                                Stock stage:{' '}
                                <span className="font-medium text-slate-700">
                                  {formatStatusLabel(row.unit.status)}
                                </span>
                              </p>

                              {row.rejectionReason && (
                                <p className="mt-1 rounded bg-slate-100 px-2 py-1 text-xs text-slate-700">
                                  <span className="font-medium text-slate-500">Reason:</span>{' '}
                                  {row.rejectionReason}
                                </p>
                              )}
                            </td>

                            {canRecord && (
                              <td className="px-4 py-3">
                                {row.status === 'DISPATCHED' ? (
                                  <div className="space-y-2">
                                    <select
                                      aria-label={`Return condition for ${row.unit.barcode}`}
                                      value={pendingReturn?.condition ?? ''}
                                      onChange={(event) => {
                                        const condition = event.target.value as
                                          | UnitReturnCondition
                                          | '';
                                        setAccepted((current) => ({ ...current, [group]: false }));
                                        setReturns((current) => {
                                          const next = { ...current };
                                          if (condition) {
                                            next[row.unitId] = {
                                              group,
                                              condition,
                                              reason: current[row.unitId]?.reason ?? '',
                                            };
                                          } else {
                                            delete next[row.unitId];
                                          }
                                          return next;
                                        });
                                      }}
                                      className={cn(
                                        'h-9 w-full min-w-[175px] rounded-md border px-2.5 text-xs font-medium',
                                        pendingReturn?.condition === 'DAMAGED'
                                          ? 'border-rose-300 bg-rose-50 text-rose-900'
                                          : pendingReturn?.condition === 'REUSABLE'
                                            ? 'border-amber-300 bg-amber-50 text-amber-900'
                                            : 'border-slate-200 bg-white text-slate-800',
                                      )}
                                    >
                                      <option value="">Delivered (No return)</option>
                                      <option value="REUSABLE">Return — Reusable</option>
                                      <option value="DAMAGED">Return — Damaged</option>
                                    </select>

                                    {pendingReturn && (
                                      <div className="space-y-1.5">
                                        <Input
                                          value={pendingReturn.reason}
                                          onChange={(event) => {
                                            const reason = event.target.value;
                                            setReturns((current) => ({
                                              ...current,
                                              [row.unitId]: {
                                                ...current[row.unitId],
                                                reason,
                                              },
                                            }));
                                          }}
                                          placeholder="Return reason (optional)..."
                                          aria-label={`Return reason for ${row.unit.barcode}`}
                                          className="h-8 bg-white text-xs"
                                        />
                                        <div className="flex flex-wrap gap-1">
                                          {RETURN_REASON_PRESETS.map((preset) => (
                                            <button
                                              key={preset}
                                              type="button"
                                              onClick={() =>
                                                setReturns((current) => ({
                                                  ...current,
                                                  [row.unitId]: {
                                                    ...current[row.unitId],
                                                    reason: preset,
                                                  },
                                                }))
                                              }
                                              className={cn(
                                                'rounded border px-1.5 py-0.5 text-[10px] transition-colors',
                                                pendingReturn.reason === preset
                                                  ? 'border-indigo-400 bg-indigo-50 text-indigo-800'
                                                  : 'border-slate-200 bg-white text-slate-500 hover:bg-slate-50',
                                              )}
                                            >
                                              {preset}
                                            </button>
                                          ))}
                                        </div>
                                      </div>
                                    )}
                                  </div>
                                ) : (
                                  <span className="text-xs text-slate-400">Recorded</span>
                                )}
                              </td>
                            )}
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}

              {unitMeta.total > 0 && (
                <div className="flex items-center justify-between text-xs text-slate-500">
                  <span>
                    {unitMeta.total} unit{unitMeta.total === 1 ? '' : 's'} · Page {unitMeta.page} of{' '}
                    {Math.max(1, unitMeta.totalPages)}
                  </span>
                  <div className="flex gap-1.5">
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={page <= 1}
                      onClick={() => setPage((value) => Math.max(1, value - 1))}
                      aria-label="Previous units page"
                    >
                      <ChevronLeft className="h-4 w-4" />
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={page >= unitMeta.totalPages}
                      onClick={() => setPage((value) => value + 1)}
                      aria-label="Next units page"
                    >
                      <ChevronRight className="h-4 w-4" />
                    </Button>
                  </div>
                </div>
              )}
            </CardContent>
          </Card>

          {/* Confirm Accepted Deliveries by Order Line */}
          {canRecord && products.length > 0 && (
            <Card className="overflow-hidden border-slate-200/90 shadow-sm">
              <CardHeader className="border-b border-slate-100 bg-slate-50/60 pb-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <CardTitle className="text-base font-semibold text-slate-900">
                      Confirm Accepted Deliveries
                    </CardTitle>
                    <p className="mt-0.5 text-xs text-slate-500">
                      Confirm remaining non-returned units for each line before submitting.
                    </p>
                  </div>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={confirmAllRemainingDelivered}
                  >
                    <Check className="mr-1.5 h-3.5 w-3.5" />
                    Confirm All Remaining
                  </Button>
                </div>
              </CardHeader>
              <CardContent className="p-5">
                <div className="overflow-x-auto rounded-xl border border-slate-200">
                  <table className="w-full text-left text-sm">
                    <thead className="border-b bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
                      <tr>
                        <th className="px-4 py-2.5">Product / Batch</th>
                        <th className="px-4 py-2.5 text-right">Pending</th>
                        <th className="px-4 py-2.5 text-right">Returned</th>
                        <th className="px-4 py-2.5">Accepted Delivery</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {products.map((product) => {
                        const returnedCount = returnedByGroup.get(product.key) ?? 0;
                        const remaining = Math.max(0, product.pending - returnedCount);
                        return (
                          <tr key={product.key}>
                            <td className="px-4 py-3">
                              <p className="font-medium text-slate-900">{product.name}</p>
                              <p className="font-mono text-xs text-slate-500">
                                {[product.sku, product.batch].filter(Boolean).join(' · ')}
                              </p>
                            </td>
                            <td className="px-4 py-3 text-right font-mono tabular-nums text-slate-700">
                              {product.pending}
                            </td>
                            <td className="px-4 py-3 text-right font-mono tabular-nums text-amber-700">
                              {returnedCount}
                            </td>
                            <td className="px-4 py-3">
                              {remaining === 0 ? (
                                <Badge variant="warning">All {product.pending} marked returned</Badge>
                              ) : (
                                <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-slate-800">
                                  <input
                                    type="checkbox"
                                    className="h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                                    checked={Boolean(accepted[product.key])}
                                    onChange={(event) =>
                                      setAccepted((current) => ({
                                        ...current,
                                        [product.key]: event.target.checked,
                                      }))
                                    }
                                  />
                                  <span>
                                    Deliver remaining{' '}
                                    <span className="font-mono font-bold">{remaining}</span>
                                  </span>
                                </label>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </CardContent>
            </Card>
          )}
        </div>

        {/* Right Sticky Action Sidebar */}
        <aside className="space-y-5 screen-only xl:sticky xl:top-6">
          {canRecord && (
            <Card className="overflow-hidden border-slate-200/90 shadow-sm">
              <CardHeader className="border-b border-slate-100 bg-slate-50/60 pb-3.5">
                <CardTitle className="text-base font-semibold text-slate-900">
                  Submit Delivery Outcome
                </CardTitle>
                <p className="mt-0.5 text-xs text-slate-500">
                  Allocated <span className="font-mono font-semibold">{assigned}</span> of{' '}
                  <span className="font-mono font-semibold">{pending}</span> pending.
                </p>
              </CardHeader>
              <CardContent className="space-y-4 p-5">
                <div className="space-y-2 rounded-lg border border-slate-100 bg-slate-50/70 p-3 text-xs">
                  <div className="flex justify-between">
                    <span className="text-slate-600">Confirmed delivered</span>
                    <span className="font-mono font-semibold text-emerald-700">
                      {markedDeliverCount}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-600">Reusable returns</span>
                    <span className="font-mono font-semibold text-amber-700">
                      {markedReusableCount}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-600">Damaged returns</span>
                    <span className="font-mono font-semibold text-rose-700">
                      {markedDamagedCount}
                    </span>
                  </div>
                </div>

                <label className="block space-y-1.5 text-xs font-semibold text-slate-700">
                  <span>Handover remarks (optional)</span>
                  <Textarea
                    rows={3}
                    value={remarks}
                    onChange={(event) => setRemarks(event.target.value)}
                    placeholder="Optional handover notes..."
                    className="text-sm"
                  />
                </label>

                {role === 'STOCK_KEEPER' &&
                  (Object.keys(returns).length > 0 || note.status === 'REJECTION_DECLINED') && (
                    <div className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
                      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
                      <span>
                        Outcomes with returns will wait for Stock Manager review before stock
                        updates.
                      </span>
                    </div>
                  )}

                <Button
                  className="w-full"
                  disabled={!complete || submit.isPending}
                  onClick={() => void submitOutcome()}
                >
                  <Truck className="mr-2 h-4 w-4" />
                  {submit.isPending ? 'Submitting...' : 'Submit Delivery Outcome'}
                </Button>
              </CardContent>
            </Card>
          )}

          {canReview && (
            <Card className="overflow-hidden border-amber-300 shadow-sm">
              <CardHeader className="border-b border-amber-200/70 bg-amber-50/70 pb-3.5">
                <CardTitle className="flex items-center gap-2 text-base font-semibold text-amber-950">
                  <ShieldCheck className="h-4 w-4 text-amber-700" />
                  Stock Manager Review
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-3 p-5">
                <label className="block space-y-1.5 text-xs font-semibold text-slate-700">
                  <span>
                    Review remarks <span className="text-rose-600">*</span>
                  </span>
                  <Textarea
                    rows={3}
                    value={reviewRemarks}
                    onChange={(event) => setReviewRemarks(event.target.value)}
                    placeholder="Enter review remarks (min 3 chars)..."
                    className="text-sm"
                  />
                </label>
                <div className="flex gap-2">
                  <Button
                    className="flex-1"
                    disabled={reviewRemarks.trim().length < 3 || review.isPending}
                    onClick={() => void doReview('approve')}
                  >
                    <Check className="mr-1.5 h-4 w-4" />
                    Approve
                  </Button>
                  <Button
                    variant="destructive"
                    className="flex-1"
                    disabled={reviewRemarks.trim().length < 3 || review.isPending}
                    onClick={() => void doReview('decline')}
                  >
                    <X className="mr-1.5 h-4 w-4" />
                    Decline
                  </Button>
                </div>
              </CardContent>
            </Card>
          )}

          {note.dispatchNote && (
            <Card className="border-slate-200/90 shadow-sm">
              <CardHeader className="pb-2">
                <CardTitle className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                  Dispatch Note
                </CardTitle>
              </CardHeader>
              <CardContent>
                <p className="whitespace-pre-wrap text-sm text-slate-700">{note.dispatchNote}</p>
              </CardContent>
            </Card>
          )}
        </aside>
      </div>

      <PrintableDeliveryNote note={note} open={printOpen} onOpenChange={setPrintOpen} />
      <style>
        {
          '@media print { .screen-only { display: none !important; } body { background: white !important; } main { padding: 0 !important; } }'
        }
      </style>
    </main>
  );
}

export default DeliveryNoteDetailPage;
