import { useEffect, useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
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
  Package,
  Printer,
  RefreshCw,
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
  useManageDeliveryReplacements,
  useReviewDeliveryRejection,
  useSubmitDeliveryOutcome,
} from '../../../api/delivery-notes/delivery-notes.hooks';
import type {
  DeliveryNoteStatus,
  DeliveryNoteUnitStatus,
  UnitReturnCondition,
} from '../../../api/delivery-notes/delivery-notes.types';
import { productsApi } from '../../../api/products/products.api';
import { extractErrorMessage } from '../../../api/client';
import { formatCurrency, formatDate } from '../../../utils/formatters';
import { cn } from '../../../utils/cn';
import { PrintableDeliveryNote } from './PrintableDeliveryNote';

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

  // Replacement tracking & reservation state
  const [selectedReturnIds, setSelectedReturnIds] = useState<string[]>([]);
  const [replacementBatchId, setReplacementBatchId] = useState('');
  const [replacementRemarks, setReplacementRemarks] = useState('');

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
  const pending = summary.DISPATCHED ?? 0;
  const delivered = summary.DELIVERED ?? 0;
  const returned = summary.REJECTED ?? 0;
  const totalUnits = pending + delivered + returned;
  const pendingReplacementCount = summaryQuery.data?.replacementSummary?.AWAITING_RESERVATION ?? 0;

  // Dedicated query so Replacement Tracking always sees all awaiting damaged returns
  // regardless of Barcode Inspection's active filter or page.
  const pendingReplacementsQuery = useDeliveryNoteUnits(
    pendingReplacementCount > 0 ? id : undefined,
    { page: 1, limit: 100, status: 'REJECTED' },
  );

  const submit = useSubmitDeliveryOutcome(id ?? '');
  const review = useReviewDeliveryRejection(id ?? '');
  const replacementMutation = useManageDeliveryReplacements(id ?? '');

  const role = rawUser?.role;
  const canRecord =
    ['STOCK_KEEPER', 'STOCK_MANAGER', 'SALES_MANAGER', 'MANAGER', 'DIRECTOR'].includes(
      role ?? '',
    ) && ['DISPATCHED', 'REJECTION_DECLINED'].includes(note?.status ?? '');
  const canReview =
    ['STOCK_MANAGER', 'DIRECTOR'].includes(role ?? '') &&
    note?.status === 'REJECTION_PENDING_APPROVAL';
  const canManageReplacements = ['STOCK_MANAGER', 'DIRECTOR'].includes(role ?? '');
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

  // All damaged returned units awaiting replacement reservation on this Delivery Note
  const awaitingReplacementRows = useMemo(() => {
    const source = pendingReplacementsQuery.data?.data ?? unitsQuery.data?.data ?? [];
    return source.filter(
      (row) =>
        row.status === 'REJECTED' &&
        row.returnCondition === 'DAMAGED' &&
        row.replacementStatus === 'AWAITING_RESERVATION',
    );
  }, [pendingReplacementsQuery.data?.data, unitsQuery.data?.data]);

  // Auto-select the first product's awaiting replacement units so available batches load immediately
  useEffect(() => {
    if (awaitingReplacementRows.length === 0) {
      setSelectedReturnIds([]);
      setReplacementBatchId('');
      return;
    }
    setSelectedReturnIds((current) => {
      const validCurrent = current.filter((uid) =>
        awaitingReplacementRows.some((row) => row.unitId === uid),
      );
      if (validCurrent.length > 0) return validCurrent;
      const firstProductId = awaitingReplacementRows[0].unit.product.id;
      return awaitingReplacementRows
        .filter((row) => row.unit.product.id === firstProductId)
        .map((row) => row.unitId);
    });
  }, [awaitingReplacementRows]);

  const selectedReturnRows = useMemo(
    () => awaitingReplacementRows.filter((row) => selectedReturnIds.includes(row.unitId)),
    [awaitingReplacementRows, selectedReturnIds],
  );
  const replacementProductId =
    selectedReturnRows[0]?.unit.product.id ?? awaitingReplacementRows[0]?.unit.product.id;
  const replacementProductConsistent = selectedReturnRows.every(
    (row) => row.unit.product.id === replacementProductId,
  );

  const replacementBatches = useQuery({
    queryKey: ['orderable-batches', replacementProductId],
    queryFn: ({ signal }) => productsApi.getOrderableBatches(replacementProductId!, signal),
    enabled: Boolean(
      replacementProductId &&
        pendingReplacementCount > 0 &&
        (canManageReplacements || canCloseReplacements),
    ),
  });

  const batchData = replacementBatches.data;
  const totalProductAvailable = batchData?.product.totalAvailableQuantity ?? 0;

  // Active batches with > 0 available units and sellingPrice >= minimumSellingPrice
  const batchesWithAvailableStock = useMemo(() => {
    if (!batchData || totalProductAvailable <= 0) return [];
    return batchData.batches.filter(
      (batch) =>
        batch.availableQuantity > 0 &&
        batch.sellingPrice >= batchData.product.minimumSellingPrice,
    );
  }, [batchData, totalProductAvailable]);

  // Batches that can cover the exact currently selected return count
  const selectableBatches = useMemo(() => {
    const needed = Math.max(1, selectedReturnRows.length);
    return batchesWithAvailableStock.filter(
      (batch) => Math.min(batch.availableQuantity, totalProductAvailable) >= needed,
    );
  }, [batchesWithAvailableStock, totalProductAvailable, selectedReturnRows.length]);

  const maxSingleBatchAvailable = useMemo(
    () =>
      batchesWithAvailableStock.reduce(
        (max, batch) => Math.max(max, Math.min(batch.availableQuantity, totalProductAvailable)),
        0,
      ),
    [batchesWithAvailableStock, totalProductAvailable],
  );

  // Clear stale batch selection if it's no longer selectable
  useEffect(() => {
    if (replacementBatchId && !selectableBatches.some((b) => b.id === replacementBatchId)) {
      setReplacementBatchId('');
    }
  }, [replacementBatchId, selectableBatches]);

  const canReserve =
    replacementProductConsistent &&
    selectedReturnRows.length > 0 &&
    selectableBatches.some((batch) => batch.id === replacementBatchId);

  const manageReplacements = async (action: 'reserve' | 'defer' | 'close') => {
    if (!selectedReturnRows.length) {
      return toast.error('Select at least one pending damaged return unit.');
    }
    if ((action !== 'reserve' || replacementRemarks.trim()) && replacementRemarks.trim().length < 3) {
      return toast.error('Add a reason with at least 3 characters.');
    }
    if (action === 'reserve' && !canReserve) {
      return toast.error('Select an eligible replacement batch.');
    }
    try {
      await replacementMutation.mutateAsync({
        action,
        payload: {
          returnUnitIds: selectedReturnRows.map((row) => row.unitId),
          remarks: replacementRemarks.trim() || undefined,
          ...(action === 'reserve' ? { batchId: replacementBatchId } : {}),
        },
      });
      toast.success(
        action === 'reserve'
          ? 'Replacement stock reserved.'
          : action === 'defer'
            ? 'Replacement remains pending.'
            : 'Unreserved replacement obligation closed.',
      );
      setSelectedReturnIds([]);
      setReplacementBatchId('');
      setReplacementRemarks('');
      if (replacementProductId) void replacementBatches.refetch();
    } catch (error) {
      toast.error(extractErrorMessage(error, 'Replacement decision could not be saved.'));
      if (replacementProductId) void replacementBatches.refetch();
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

  const noReplacementStockInAnyBatch =
    Boolean(batchData) &&
    !replacementBatches.isPending &&
    (totalProductAvailable <= 0 || batchesWithAvailableStock.length === 0);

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
          badge={<Badge variant={statusVariant(note.status)}>{formatStatusLabel(note.status)}</Badge>}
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
                ? `${Math.round((delivered / totalUnits) * 100)}% accepted by customer`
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
                : 'No pending replacements'}
            </p>
          </div>
          <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-amber-100 text-amber-700">
            <RotateCcw className="h-5 w-5" />
          </span>
        </div>
      </div>

      {/* Main Responsive Content Grid */}
      <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_360px]">
        <div className="space-y-6">
          {/* Step 1 of Outcome: Barcode Inspection & Return Classification */}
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
                        ? 'Mark any returned units as Reusable or Damaged with a return reason, then confirm delivery of remaining units below.'
                        : 'Inspect individual physical unit statuses, return conditions, and return reasons.'}
                    </p>
                  </div>
                </div>
                <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-600">
                  {unitMeta.total} unit{unitMeta.total === 1 ? '' : 's'}
                </span>
              </div>
            </CardHeader>

            <CardContent className="space-y-4 p-5">
              {/* Filter Bar */}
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

              {/* Units Table */}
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
                                          placeholder="Enter return reason (optional)..."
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

              {/* Pagination */}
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

          {/* Step 2 of Outcome: Confirm Remaining Delivered Quantities per Order Line */}
          {canRecord && products.length > 0 && (
            <Card className="overflow-hidden border-slate-200/90 shadow-sm">
              <CardHeader className="border-b border-slate-100 bg-slate-50/60 pb-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <CardTitle className="text-base font-semibold text-slate-900">
                      Confirm Accepted Deliveries by Line
                    </CardTitle>
                    <p className="mt-0.5 text-xs text-slate-500">
                      After flagging any returned barcodes above, confirm that the remaining units
                      on each line were delivered.
                    </p>
                  </div>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={confirmAllRemainingDelivered}
                  >
                    <Check className="mr-1.5 h-3.5 w-3.5" />
                    Confirm All Remaining Delivered
                  </Button>
                </div>
              </CardHeader>
              <CardContent className="p-5">
                <div className="overflow-x-auto rounded-xl border border-slate-200">
                  <table className="w-full text-left text-sm">
                    <thead className="border-b bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
                      <tr>
                        <th className="px-4 py-2.5">Product / Batch Line</th>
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
                                    <span className="font-mono font-bold">{remaining}</span> unit
                                    {remaining === 1 ? '' : 's'}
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

          {/* REPLACEMENT TRACKING & RESERVATION (FIXED & REDESIGNED) */}
          {pendingReplacementCount > 0 && (
            <Card className="overflow-hidden border-amber-300/90 shadow-sm">
              <CardHeader className="border-b border-amber-200/70 bg-amber-50/70 pb-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-amber-100 text-amber-800">
                      <RefreshCw className="h-4 w-4" />
                    </span>
                    <div>
                      <CardTitle className="text-base font-semibold text-amber-950">
                        Replacement Tracking &amp; Reservation
                      </CardTitle>
                      <p className="mt-0.5 text-xs text-amber-800">
                        Reserve replacement stock from any eligible batch of the same product, defer
                        until stock arrives, or close unfulfilled obligations.
                      </p>
                    </div>
                  </div>
                  <Badge variant="warning">
                    {pendingReplacementCount} awaiting reservation
                  </Badge>
                </div>
              </CardHeader>

              <CardContent className="space-y-5 p-5">
                {pendingReplacementsQuery.isPending ? (
                  <div className="space-y-2">
                    {[1, 2].map((i) => (
                      <div key={i} className="h-12 animate-pulse rounded-lg bg-slate-100" />
                    ))}
                  </div>
                ) : awaitingReplacementRows.length === 0 ? (
                  <p className="text-sm text-slate-600">
                    Refresh the page to load returned units awaiting replacement reservation.
                  </p>
                ) : (
                  <>
                    {/* Step A: Select Returned Units Awaiting Replacement */}
                    <div className="space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="text-xs font-semibold uppercase tracking-wide text-slate-600">
                          1. Damaged Units Awaiting Replacement ({selectedReturnRows.length} of{' '}
                          {awaitingReplacementRows.length} selected)
                        </p>
                        {(canManageReplacements || canCloseReplacements) && (
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              className="text-xs font-medium text-indigo-700 hover:underline"
                              onClick={() => {
                                const firstProd = awaitingReplacementRows[0]?.unit.product.id;
                                setSelectedReturnIds(
                                  awaitingReplacementRows
                                    .filter((r) => r.unit.product.id === firstProd)
                                    .map((r) => r.unitId),
                                );
                              }}
                            >
                              Select all
                            </button>
                            <span className="text-slate-300">|</span>
                            <button
                              type="button"
                              className="text-xs font-medium text-slate-500 hover:underline"
                              onClick={() => setSelectedReturnIds([])}
                            >
                              Clear
                            </button>
                          </div>
                        )}
                      </div>

                      <div className="divide-y divide-slate-100 rounded-xl border border-slate-200 bg-white">
                        {awaitingReplacementRows.map((row) => {
                          const checked = selectedReturnIds.includes(row.unitId);
                          const orderLine = note.order?.items?.find((item) =>
                            row.orderProductId
                              ? item.id === row.orderProductId
                              : item.productId === row.unit.product.id,
                          );
                          return (
                            <label
                              key={row.id}
                              className={cn(
                                'flex cursor-pointer items-start gap-3 px-3.5 py-2.5 text-xs transition-colors',
                                checked ? 'bg-indigo-50/40' : 'hover:bg-slate-50',
                              )}
                            >
                              <input
                                type="checkbox"
                                aria-label={`Select pending replacement ${row.unit.barcode}`}
                                checked={checked}
                                disabled={!(canManageReplacements || canCloseReplacements)}
                                onChange={(event) =>
                                  setSelectedReturnIds((current) =>
                                    event.target.checked
                                      ? [...new Set([...current, row.unitId])]
                                      : current.filter((uid) => uid !== row.unitId),
                                  )
                                }
                                className="mt-0.5 h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                              />
                              <div className="min-w-0 flex-1">
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                  <span className="font-mono font-semibold text-slate-900">
                                    {row.unit.barcode}
                                  </span>
                                  {orderLine?.batchNumberSnapshot && (
                                    <span className="font-mono text-[11px] text-slate-500">
                                      Original batch: {orderLine.batchNumberSnapshot}
                                    </span>
                                  )}
                                </div>
                                <p className="mt-0.5 text-slate-700">
                                  {row.unit.product.name}{' '}
                                  <span className="font-mono text-slate-400">
                                    ({row.unit.product.sku})
                                  </span>
                                </p>
                                {row.rejectionReason && (
                                  <p className="mt-0.5 text-[11px] text-slate-500">
                                    Return reason: {row.rejectionReason}
                                  </p>
                                )}
                              </div>
                            </label>
                          );
                        })}
                      </div>

                      {selectedReturnRows.length > 0 && !replacementProductConsistent && (
                        <p role="alert" className="text-xs font-medium text-rose-700">
                          Select returned units for one product at a time to reserve replacements.
                        </p>
                      )}
                    </div>

                    {/* Step B: Available Replacement Batch Selection */}
                    {(canManageReplacements || canCloseReplacements) && (
                      <div className="space-y-3">
                        {canManageReplacements && (
                          <div className="space-y-2">
                            <div className="flex items-center justify-between gap-2">
                              <p className="text-xs font-semibold uppercase tracking-wide text-slate-600">
                                2. Select Available Replacement Batch
                              </p>
                              {batchData && (
                                <span className="text-xs text-slate-500">
                                  Product available stock:{' '}
                                  <span className="font-mono font-semibold text-slate-800">
                                    {totalProductAvailable}
                                  </span>
                                </span>
                              )}
                            </div>

                            {!replacementProductId || selectedReturnRows.length === 0 ? (
                              <p className="rounded-lg border border-dashed border-slate-200 px-3.5 py-3 text-xs text-slate-500">
                                Select one or more returned units above to view available batches.
                              </p>
                            ) : !replacementProductConsistent ? null : replacementBatches.isPending ? (
                              <div className="h-12 animate-pulse rounded-lg bg-slate-100" />
                            ) : replacementBatches.isError ? (
                              <div className="flex items-center justify-between rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-800">
                                <span>Could not load available batches for this product.</span>
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="outline"
                                  onClick={() => void replacementBatches.refetch()}
                                >
                                  Retry
                                </Button>
                              </div>
                            ) : noReplacementStockInAnyBatch ? (
                              <div
                                role="alert"
                                className="flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 p-3.5 text-rose-900"
                              >
                                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
                                <div className="space-y-1 text-xs">
                                  <p className="font-semibold">
                                    No available replacement units in any batch.
                                  </p>
                                  <p className="text-rose-800">
                                    All batches for{' '}
                                    <span className="font-medium">
                                      {batchData?.product.name ?? 'this product'}
                                    </span>{' '}
                                    currently have 0 eligible available units. You can defer this
                                    reservation until stock arrives or close the unfulfilled
                                    obligation with a reason below.
                                  </p>
                                </div>
                              </div>
                            ) : selectableBatches.length === 0 ? (
                              <div
                                role="alert"
                                className="flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-amber-900"
                              >
                                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
                                <div className="space-y-1 text-xs">
                                  <p className="font-semibold">
                                    No single batch has {selectedReturnRows.length} available unit
                                    {selectedReturnRows.length === 1 ? '' : 's'}.
                                  </p>
                                  <p className="text-amber-800">
                                    Maximum available in one batch is{' '}
                                    <span className="font-mono font-semibold">
                                      {maxSingleBatchAvailable}
                                    </span>
                                    . Select up to {maxSingleBatchAvailable} returned unit
                                    {maxSingleBatchAvailable === 1 ? '' : 's'} at a time to reserve
                                    across multiple batches.
                                  </p>
                                </div>
                              </div>
                            ) : (
                              <div className="space-y-2">
                                <select
                                  aria-label="Choose replacement batch"
                                  className="h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                                  value={replacementBatchId}
                                  onChange={(event) => setReplacementBatchId(event.target.value)}
                                >
                                  <option value="">Choose an available replacement batch...</option>
                                  {selectableBatches.map((batch) => {
                                    const usableQty = Math.min(
                                      batch.availableQuantity,
                                      totalProductAvailable,
                                    );
                                    return (
                                      <option key={batch.id} value={batch.id}>
                                        {batch.batchNumber} — {usableQty} available —{' '}
                                        {formatCurrency(batch.sellingPrice)}
                                      </option>
                                    );
                                  })}
                                </select>
                                <p className="text-[11px] text-slate-500">
                                  Showing {selectableBatches.length} active batch
                                  {selectableBatches.length === 1 ? '' : 'es'} with available stock
                                  for {batchData?.product.name}. Unavailable batches are hidden.
                                </p>
                              </div>
                            )}
                          </div>
                        )}

                        {/* Step C: Reason & Action Buttons */}
                        <div className="space-y-2">
                          <label className="block space-y-1 text-xs font-semibold text-slate-700">
                            <span>
                              Remarks / Reason{' '}
                              <span className="font-normal text-slate-400">
                                (required to defer or close unfulfilled)
                              </span>
                            </span>
                            <Textarea
                              rows={2}
                              value={replacementRemarks}
                              onChange={(event) => setReplacementRemarks(event.target.value)}
                              placeholder="Enter reason for deferring, closing unfulfilled, or optional reservation note..."
                              className="text-sm"
                            />
                          </label>

                          {selectedReturnRows.length > 0 && canReserve && (
                            <p className="text-xs text-slate-600" aria-live="polite">
                              Reserving {selectedReturnRows.length} unit
                              {selectedReturnRows.length === 1 ? '' : 's'} will leave{' '}
                              {Math.max(0, pendingReplacementCount - selectedReturnRows.length)}{' '}
                              awaiting reservation.
                            </p>
                          )}

                          <div className="flex flex-wrap gap-2 pt-1">
                            {canManageReplacements && (
                              <>
                                <Button
                                  type="button"
                                  disabled={!canReserve || replacementMutation.isPending}
                                  onClick={() => void manageReplacements('reserve')}
                                >
                                  <Package className="mr-1.5 h-4 w-4" />
                                  Reserve Selected
                                </Button>
                                <Button
                                  type="button"
                                  variant="outline"
                                  disabled={
                                    !selectedReturnRows.length ||
                                    replacementRemarks.trim().length < 3 ||
                                    replacementMutation.isPending
                                  }
                                  onClick={() => void manageReplacements('defer')}
                                >
                                  Defer Reservation
                                </Button>
                              </>
                            )}
                            {canCloseReplacements && (
                              <Button
                                type="button"
                                variant="destructive"
                                disabled={
                                  !selectedReturnRows.length ||
                                  replacementRemarks.trim().length < 3 ||
                                  replacementMutation.isPending
                                }
                                onClick={() => void manageReplacements('close')}
                              >
                                Close Unfulfilled
                              </Button>
                            )}
                          </div>
                        </div>
                      </div>
                    )}
                  </>
                )}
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
                  <span className="font-mono font-semibold">{pending}</span> pending unit
                  {pending === 1 ? '' : 's'}.
                </p>
              </CardHeader>
              <CardContent className="space-y-4 p-5">
                {/* Live Classification Breakdown */}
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
                    placeholder="Optional handover or delivery notes..."
                    className="text-sm"
                  />
                </label>

                {role === 'STOCK_KEEPER' &&
                  (Object.keys(returns).length > 0 || note.status === 'REJECTION_DECLINED') && (
                    <div className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
                      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
                      <span>
                        Because returns are included, this outcome will be routed to the Stock
                        Manager for review before stock changes apply.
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
                <p className="mt-0.5 text-xs text-amber-800">
                  Approve to finalize returned units and stock movements, or decline to send back
                  for re-inspection.
                </p>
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
                    placeholder="Enter inspection approval or decline remarks (min 3 characters)..."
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
