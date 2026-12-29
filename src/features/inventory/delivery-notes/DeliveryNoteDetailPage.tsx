import { useCallback, useEffect, useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link, useParams } from 'react-router-dom';
import {
  AlertCircle,
  Barcode,
  Calendar,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  ClipboardCheck,
  FileText,
  Hash,
  MapPin,
  Package,
  Printer,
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
import { ConfirmButton } from '../../../components/ui/confirm-button';
import { Textarea } from '../../../components/ui/textarea';
import { useAuth } from '../../../hooks/useAuth';
import { deliveryNotesApi } from '../../../api/delivery-notes/delivery-notes.api';
import {
  useDeliveryNote,
  useDeliveryNoteUnits,
  useReviewDeliveryRejection,
  useSubmitDeliveryOutcome,
} from '../../../api/delivery-notes/delivery-notes.hooks';
import type {
  DeliveryNoteStatus,
  DeliveryNoteUnitApi,
  DeliveryNoteUnitStatus,
  SubmitDeliveryOutcomeRequest,
} from '../../../api/delivery-notes/delivery-notes.types';
import { extractErrorMessage } from '../../../api/client';
import { formatDate } from '../../../utils/formatters';
import { cn } from '../../../utils/cn';
import { PrintableDeliveryNote } from './PrintableDeliveryNote';
import {
  ReplacementReservationPanel,
  type AwaitingReplacementUnitItem,
  type ReservedReplacementBatchItem,
} from './ReplacementReservationPanel';
import {
  DeliveryOutcomeModal,
  type PendingProductLine,
} from './DeliveryOutcomeModal';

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
  const [outcomeModalOpen, setOutcomeModalOpen] = useState(false);
  const [unitsExpanded, setUnitsExpanded] = useState(false);

  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<DeliveryNoteUnitStatus | ''>('');
  const [reviewRemarks, setReviewRemarks] = useState('');

  // Keep Dispatched Units collapsed by default whenever switching Delivery Notes
  useEffect(() => {
    setUnitsExpanded(false);
    setOutcomeModalOpen(false);
    setPage(1);
    setSearch('');
    setStatusFilter('');
  }, [id]);

  // Lightweight summary query always runs; full paginated units list runs when expanded
  const summaryQuery = useDeliveryNoteUnits(id, { limit: 1 });
  const unitsQuery = useDeliveryNoteUnits(unitsExpanded ? id : undefined, {
    page,
    limit: 50,
    search,
    status: statusFilter || undefined,
  });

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

  // Dedicated query for pending rejection review AND Step 2 replacement reservation
  const shouldLoadRejected =
    note?.status === 'REJECTION_PENDING_APPROVAL' ||
    pendingReplacementCount > 0 ||
    reservedReplacementCount > 0;
  const pendingReplacementsQuery = useDeliveryNoteUnits(
    shouldLoadRejected ? id : undefined,
    { page: 1, limit: 100, status: 'REJECTED' },
  );

  // If > 100 rejected units exist (e.g. 50+ products), fetch remaining pages automatically
  const rejectedTotalPages = pendingReplacementsQuery.data?.meta?.totalPages ?? 1;
  const extraRejectedPagesQuery = useQuery({
    queryKey: ['delivery-notes', 'detail', id ?? '', 'units', 'rejected-extra', rejectedTotalPages],
    enabled: Boolean(id && shouldLoadRejected && rejectedTotalPages > 1),
    staleTime: 10_000,
    queryFn: async ({ signal }) => {
      const pages = await Promise.all(
        Array.from({ length: rejectedTotalPages - 1 }, (_, i) =>
          deliveryNotesApi.units(id!, { page: i + 2, limit: 100, status: 'REJECTED' }, signal),
        ),
      );
      return pages.flatMap((p) => p.data);
    },
  });

  const allRejectedRows = useMemo(
    () => [
      ...(pendingReplacementsQuery.data?.data ?? []),
      ...(extraRejectedPagesQuery.data ?? []),
    ],
    [pendingReplacementsQuery.data?.data, extraRejectedPagesQuery.data],
  );

  const submit = useSubmitDeliveryOutcome(id ?? '');
  const review = useReviewDeliveryRejection(id ?? '');

  const role = rawUser?.role;
  const canViewSalesOrder = !['STOCK_KEEPER', 'STOCK_MANAGER'].includes(role ?? '');
  const canRecord =
    ['STOCK_KEEPER', 'STOCK_MANAGER', 'MANAGER', 'DIRECTOR'].includes(role ?? '') &&
    ['DISPATCHED', 'REJECTION_DECLINED'].includes(note?.status ?? '');
  const canReview =
    ['SALES_MANAGER', 'MANAGER', 'DIRECTOR'].includes(role ?? '') &&
    note?.status === 'REJECTION_PENDING_APPROVAL';
  const requiresIndependentReviewer = role === 'SALES_MANAGER';
  const isSelfSubmittedRejection = Boolean(
    note?.rejectionSubmittedBy && rawUser?.id && note.rejectionSubmittedBy === rawUser.id,
  );
  const canManageReplacements = ['SALES_MANAGER', 'MANAGER', 'DIRECTOR'].includes(role ?? '');

  const resolveBatchNumber = useCallback(
    (row: DeliveryNoteUnitApi): string | null => {
      const items = note?.order?.items ?? [];
      const byOrderLine = row.orderProductId
        ? items.find((item) => item.id === row.orderProductId)
        : undefined;
      if (byOrderLine?.batchNumberSnapshot) return byOrderLine.batchNumberSnapshot;

      const byBatchId = row.unit.stockBatchId
        ? items.find((item) => item.stockBatchId === row.unit.stockBatchId)
        : undefined;
      if (byBatchId?.batchNumberSnapshot) return byBatchId.batchNumberSnapshot;

      const byProduct = items.find((item) => item.productId === row.unit.product.id);
      return byProduct?.batchNumberSnapshot ?? null;
    },
    [note?.order?.items],
  );

  const products: PendingProductLine[] = useMemo(() => {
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

  const handleSubmitOutcome = async (payload: SubmitDeliveryOutcomeRequest) => {
    try {
      const result = await submit.mutateAsync(payload);
      const hasReturnedUnits =
        (payload.returnedUnits?.length ?? 0) > 0 ||
        (payload.outcomeGroups ?? []).some(
          (group) => (group.reusableQuantity ?? 0) > 0 || (group.damagedQuantity ?? 0) > 0,
        );
      toast.success(result.status === 'REJECTION_PENDING_APPROVAL'
        ? 'Outcome submitted for Sales Manager review.'
        : hasReturnedUnits && ['MANAGER', 'DIRECTOR'].includes(role ?? '')
          ? 'Delivery outcome recorded and rejection automatically approved. Replacement batch selection remains available below.'
          : 'Delivery outcome recorded.');
      setOutcomeModalOpen(false);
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

  const rejectedSummaryRows = useMemo(() => {
    const rows = allRejectedRows;
    const map = new Map<
      string,
      {
        key: string;
        productName: string;
        sku: string;
        batchNumber: string;
        condition: 'REUSABLE' | 'DAMAGED';
        reason: string;
        quantity: number;
      }
    >();
    for (const row of rows) {
      if (row.status !== 'REJECTED') continue;
      const cond: 'REUSABLE' | 'DAMAGED' = row.returnCondition === 'REUSABLE' ? 'REUSABLE' : 'DAMAGED';
      const batchNo = row.unit.stockBatch?.batchNumber ?? resolveBatchNumber(row) ?? 'N/A';
      const reason = row.rejectionReason?.trim() || '—';
      const key = `${row.unit.product.id}:${batchNo}:${cond}:${reason}`;
      const existing = map.get(key);
      if (existing) {
        existing.quantity += 1;
      } else {
        map.set(key, {
          key,
          productName: row.unit.product.name,
          sku: row.unit.product.sku,
          batchNumber: batchNo,
          condition: cond,
          reason,
          quantity: 1,
        });
      }
    }
    return [...map.values()];
  }, [allRejectedRows, resolveBatchNumber]);

  const awaitingReplacementItems: AwaitingReplacementUnitItem[] = useMemo(() => {
    if (!id) return [];
    const source = allRejectedRows.length > 0 ? allRejectedRows : (unitsQuery.data?.data ?? []);
    return source
      .filter(
        (row) =>
          row.status === 'REJECTED' &&
          (row.returnCondition === 'DAMAGED' || row.returnCondition === 'REUSABLE') &&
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
          originalBatchNumber:
            row.unit.stockBatch?.batchNumber ?? orderLine?.batchNumberSnapshot ?? null,
          returnCondition: row.returnCondition ?? 'DAMAGED',
          rejectionReason: row.rejectionReason ?? null,
        };
      });
  }, [id, note, allRejectedRows, unitsQuery.data?.data]);

  const reservedReplacementBatches: ReservedReplacementBatchItem[] = useMemo(() => {
    if (!id) return [];
    const source = allRejectedRows;
    const map = new Map<string, ReservedReplacementBatchItem>();
    for (const row of source) {
      if (
        (row.replacementStatus === 'RESERVED' || row.replacementStatus === 'DISPATCHED') &&
        row.replacementBatchId
      ) {
        const key = `${row.unit.product.id}:${row.replacementBatchId}:${row.replacementStatus}`;
        const existing = map.get(key);
        if (existing) {
          existing.quantity += 1;
        } else {
          map.set(key, {
            deliveryNoteId: id,
            deliveryNoteNumber: note?.deliveryNoteNumber,
            productId: row.unit.product.id,
            productName: row.unit.product.name,
            sku: row.unit.product.sku,
            batchId: row.replacementBatchId,
            batchNumber: row.replacementBatch?.batchNumber ?? row.replacementBatchId,
            quantity: 1,
            status: row.replacementStatus,
          });
        }
      }
    }
    return [...map.values()];
  }, [id, note?.deliveryNoteNumber, pendingReplacementsQuery.data?.data]);

  if (noteQuery.isPending) {
    return (
      <main className="w-full space-y-4 px-4 py-5 sm:px-6 lg:px-8">
        <div className="h-10 w-72 animate-pulse rounded-lg bg-slate-100" />
        <div className="h-36 animate-pulse rounded-xl bg-slate-100" />
        <div className="h-20 animate-pulse rounded-xl bg-slate-100" />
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
    <main className="mx-auto w-full max-w-6xl space-y-5 px-4 py-5 sm:px-6 lg:px-8">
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
              {note.orderId && canViewSalesOrder && (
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

      {/* 1. Clean Delivery Note Summary */}
      <Card className="overflow-hidden border-slate-200/90 shadow-sm">
        <CardContent className="p-0">
          <div className="grid gap-4 p-5 text-sm sm:grid-cols-2 lg:grid-cols-3">
            <div className="flex items-start gap-2.5">
              <Hash className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                  Delivery Note
                </p>
                <p className="mt-0.5 font-mono font-semibold text-slate-900">
                  {note.deliveryNoteNumber}
                </p>
              </div>
            </div>

            <div className="flex items-start gap-2.5">
              <FileText className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                  Sales Order
                </p>
                {note.orderId && note.order?.orderNumber ? (
                  canViewSalesOrder ? (
                    <Link
                      to={`/orders/${note.orderId}`}
                      className="mt-0.5 inline-block font-mono font-semibold text-indigo-600 hover:underline"
                    >
                      {note.order.orderNumber}
                    </Link>
                  ) : (
                    <p className="mt-0.5 font-mono font-semibold text-slate-900">
                      {note.order.orderNumber}
                    </p>
                  )
                ) : (
                  <p className="mt-0.5 font-mono font-semibold text-slate-900">—</p>
                )}
              </div>
            </div>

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
              <Calendar className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                  Dispatch Date
                </p>
                <p className="mt-0.5 font-medium text-slate-900">
                  {note.dispatchedAt ? formatDate(note.dispatchedAt) : formatDate(note.createdAt)}
                </p>
                {note.deliveredAt && (
                  <p className="text-xs text-emerald-700">
                    Delivered {formatDate(note.deliveredAt)}
                  </p>
                )}
              </div>
            </div>

            <div className="flex items-start gap-2.5">
              <Truck className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                  Delivery Person / Driver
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
              <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                  Delivery Address
                </p>
                <p className="mt-0.5 text-slate-800">{note.deliveryAddress}</p>
              </div>
            </div>
          </div>

          {/* Compact Unit Status Tally Footer */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 bg-slate-50/70 px-5 py-3 text-xs">
            <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5">
              <span className="inline-flex items-center gap-1.5 font-medium text-slate-700">
                <Package className="h-3.5 w-3.5 text-slate-400" />
                <span className="font-mono font-bold text-slate-900">{totalUnits}</span> Total
                Dispatched
              </span>
              {pending > 0 && (
                <span className="inline-flex items-center gap-1.5 font-medium text-blue-700">
                  <span className="h-2 w-2 rounded-full bg-blue-500" />
                  <span className="font-mono font-bold">{pending}</span> Pending
                </span>
              )}
              {delivered > 0 && (
                <span className="inline-flex items-center gap-1.5 font-medium text-emerald-700">
                  <span className="h-2 w-2 rounded-full bg-emerald-500" />
                  <span className="font-mono font-bold">{delivered}</span> Delivered
                </span>
              )}
              {returned > 0 && (
                <span className="inline-flex items-center gap-1.5 font-medium text-amber-800">
                  <span className="h-2 w-2 rounded-full bg-amber-500" />
                  <span className="font-mono font-bold">{returned}</span> Returned / Rejected
                </span>
              )}
            </div>

            {note.dispatchNote && (
              <p className="text-xs text-slate-600">
                <span className="font-semibold text-slate-500">Note:</span> {note.dispatchNote}
              </p>
            )}
          </div>
        </CardContent>
      </Card>

      {/* 2. Highlighted Main Action: Record Delivery Outcome */}
      {canRecord && pending > 0 && (
        <div className="screen-only flex flex-col gap-4 rounded-2xl border border-indigo-200/90 bg-gradient-to-r from-indigo-50/80 via-white to-white p-5 shadow-sm sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3.5">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-indigo-600 text-white shadow-sm">
              <ClipboardCheck className="h-5 w-5" />
            </span>
            <div>
              <h2 className="text-base font-bold text-slate-900">
                {note.status === 'REJECTION_DECLINED'
                  ? 'Resubmit Delivery Outcome'
                  : 'Confirm Delivery Outcome'}
              </h2>
              <p className="mt-0.5 text-xs text-slate-600">
                {pending} dispatched unit{pending === 1 ? '' : 's'} pending confirmation. Mark all
                as delivered or scan any rejected barcodes.
              </p>
            </div>
          </div>

          <Button
            type="button"
            size="lg"
            onClick={() => setOutcomeModalOpen(true)}
            className="shrink-0 bg-indigo-600 px-5 font-semibold text-white shadow-sm hover:bg-indigo-700"
          >
            <CheckCircle2 className="mr-2 h-4 w-4" />
            Record Delivery Outcome
          </Button>
        </div>
      )}

      {/* Step 1: Sales Manager Rejection Approval Decision OR Read-Only Pending View */}
      {note.status === 'REJECTION_PENDING_APPROVAL' && (
        <Card className="screen-only overflow-hidden border-amber-300 shadow-sm">
          <CardHeader className="border-b border-amber-200/70 bg-amber-50/70 py-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <CardTitle className="flex items-center gap-2 text-sm font-semibold text-amber-950">
                <ShieldCheck className="h-4 w-4 text-amber-700" />
                {canReview
                  ? 'Delivery Rejection Approval Decision'
                  : 'Rejection Submitted — Awaiting Sales Manager Approval'}
              </CardTitle>
              <Badge className="bg-amber-100 text-amber-900 border-amber-300 text-[11px]">
                Approval Pending
              </Badge>
            </div>
          </CardHeader>
          <CardContent className="space-y-4 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50/70 px-3.5 py-2.5 text-xs text-slate-700">
              <span>
                <strong className="text-slate-900">{returned}</strong> unit{returned === 1 ? '' : 's'} marked for rejection
                {delivered > 0 && (
                  <span className="ml-1.5 text-emerald-700">
                    · <strong>{delivered}</strong> delivered unit{delivered === 1 ? '' : 's'} will remain delivered
                  </span>
                )}
              </span>
              {note.rejectionReviewRemarks && (
                <span className="text-slate-600">
                  Submission note: <em>"{note.rejectionReviewRemarks}"</em>
                </span>
              )}
            </div>

            {rejectedSummaryRows.length > 0 && (
              <div className="overflow-x-auto rounded-lg border border-slate-200">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 text-[11px] font-semibold uppercase tracking-wide text-slate-500 border-b border-slate-200">
                    <tr>
                      <th className="px-3 py-2">Product</th>
                      <th className="px-3 py-2">Original Batch</th>
                      <th className="px-3 py-2">Condition</th>
                      <th className="px-3 py-2 text-right">Rejected Qty</th>
                      <th className="px-3 py-2">Rejection Reason</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 bg-white">
                    {rejectedSummaryRows.map((row) => (
                      <tr key={row.key}>
                        <td className="px-3 py-2">
                          <div className="font-semibold text-slate-900">{row.productName}</div>
                          {row.sku && <div className="font-mono text-[11px] text-slate-500">{row.sku}</div>}
                        </td>
                        <td className="px-3 py-2 font-mono text-slate-700">{row.batchNumber}</td>
                        <td className="px-3 py-2">
                          <Badge
                            className={cn(
                              'text-[10px]',
                              row.condition === 'REUSABLE'
                                ? 'bg-sky-100 text-sky-800 border-sky-200'
                                : 'bg-rose-100 text-rose-800 border-rose-200',
                            )}
                          >
                            {row.condition}
                          </Badge>
                        </td>
                        <td className="px-3 py-2 text-right font-mono font-bold text-slate-900">
                          {row.quantity}
                        </td>
                        <td className="px-3 py-2 text-slate-600">{row.reason}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {canReview ? (
              <>
                <label className="block space-y-1.5 text-xs font-semibold text-slate-700">
                  <span>
                    Review remarks <span className="text-rose-600">*</span>
                  </span>
                  <Textarea
                    rows={2}
                    value={reviewRemarks}
                    onChange={(event) => setReviewRemarks(event.target.value)}
                    placeholder="Enter approval or decline remarks (min 3 chars)..."
                    className="text-sm"
                  />
                </label>
                {isSelfSubmittedRejection && requiresIndependentReviewer && (
                  <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
                    You submitted this rejection outcome. Another authorized reviewer (Sales Manager, Manager, or Director) must approve it.
                  </p>
                )}
                <div className="flex flex-wrap justify-end gap-2">
                  <ConfirmButton
                    variant="destructive"
                    size="sm"
                    disabled={reviewRemarks.trim().length < 3 || review.isPending}
                    confirmTitle="Reject Delivery Rejection Request?"
                    confirmMessage={`Are you sure you want to reject this request for ${note.deliveryNoteNumber}? All affected units will return to DISPATCH status for warehouse re-inspection.`}
                    confirmText="Yes, Reject Request"
                    confirmVariant="destructive"
                    onConfirm={async () => { await doReview('decline'); }}
                  >
                    <X className="mr-1.5 h-4 w-4" />
                    Reject Request (Return to Dispatch)
                  </ConfirmButton>
                  <ConfirmButton
                    size="sm"
                    disabled={reviewRemarks.trim().length < 3 || review.isPending || (isSelfSubmittedRejection && requiresIndependentReviewer)}
                    confirmTitle="Approve Delivery Rejection?"
                    confirmMessage={`Confirm approval of ${returned} rejected unit(s) on ${note.deliveryNoteNumber}${delivered > 0 ? ` (${delivered} delivered unit(s) will remain delivered)` : ''}? Approved returns will be processed and queued for Step 2 replacement reservation.`}
                    confirmText="Yes, Approve Rejection"
                    onConfirm={async () => { await doReview('approve'); }}
                  >
                    <Check className="mr-1.5 h-4 w-4" />
                    Approve Rejection
                  </ConfirmButton>
                </div>
              </>
            ) : (
              <p className="text-xs text-amber-900">
                This rejection request is awaiting Sales Manager approval. Replacement batch reservations cannot be modified until it is approved.
              </p>
            )}
          </CardContent>
        </Card>
      )}

      {/* Step 2: Replacement Reservation (Only after approval) */}
      {note.status !== 'REJECTION_PENDING_APPROVAL' &&
        (pendingReplacementCount > 0 || reservedReplacementBatches.length > 0) && (
          <ReplacementReservationPanel
            scopeKey={`dn:${note.id}`}
            units={awaitingReplacementItems}
            reservedBatches={reservedReplacementBatches}
            summary={{
              required: totalReplacementRequired || pendingReplacementCount,
              reserved: reservedReplacementCount,
              awaiting: pendingReplacementCount,
            }}
            canReserve={canManageReplacements}
            canDefer={canManageReplacements}
            canClose={canManageReplacements}
            isLoading={pendingReplacementsQuery.isPending}
          />
        )}

      {/* 3. Collapsible Dispatched Units Section (Collapsed by Default) */}
      <Card className="overflow-hidden border-slate-200/90 shadow-sm">
        <button
          type="button"
          onClick={() => setUnitsExpanded((prev) => !prev)}
          aria-expanded={unitsExpanded}
          className="flex w-full items-center justify-between gap-3 bg-slate-50/60 px-5 py-3.5 text-left transition-colors hover:bg-slate-100/70 cursor-pointer"
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <Barcode className="h-4 w-4 shrink-0 text-slate-500" />
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-sm font-semibold text-slate-900">Dispatched Units</span>
                <span className="rounded-full bg-slate-200/80 px-2 py-0.5 font-mono text-[11px] font-semibold text-slate-700">
                  {totalUnits} unit{totalUnits === 1 ? '' : 's'}
                </span>
              </div>
              <p className="text-xs text-slate-500">
                View all dispatched barcodes, products, and batch numbers.
              </p>
            </div>
          </div>

          <span className="inline-flex shrink-0 items-center gap-1 text-xs font-semibold text-slate-600">
            {unitsExpanded ? 'Hide units' : 'Show units'}
            {unitsExpanded ? (
              <ChevronUp className="h-4 w-4" />
            ) : (
              <ChevronDown className="h-4 w-4" />
            )}
          </span>
        </button>

        {unitsExpanded && (
          <CardContent className="space-y-3 border-t border-slate-100 p-4">
            <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
              <div className="relative flex-1 sm:max-w-xs">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                <Input
                  placeholder="Search barcode..."
                  value={search}
                  onChange={(event) => {
                    setSearch(event.target.value);
                    setPage(1);
                  }}
                  className="h-8 pl-8 text-xs"
                />
              </div>

              <div
                role="group"
                aria-label="Filter units by status"
                className="inline-flex flex-wrap rounded-lg border border-slate-200 bg-slate-100/80 p-0.5"
              >
                {(
                  [
                    { value: '', label: `All (${totalUnits})` },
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
                      'rounded-md px-2.5 py-1 text-[11px] font-medium transition-all cursor-pointer',
                      statusFilter === opt.value
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900',
                    )}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            {unitsQuery.isPending ? (
              <div className="space-y-1.5">
                {[1, 2, 3].map((i) => (
                  <div key={i} className="h-10 animate-pulse rounded-lg bg-slate-100" />
                ))}
              </div>
            ) : rows.length === 0 ? (
              <div className="rounded-lg border border-dashed border-slate-200 py-8 text-center text-xs text-slate-500">
                No units match the current filter.
              </div>
            ) : (
              <div className="overflow-x-auto rounded-lg border border-slate-200">
                <table className="w-full text-left text-xs">
                  <thead className="border-b bg-slate-50 text-[11px] uppercase tracking-wide text-slate-500">
                    <tr>
                      <th className="px-3.5 py-2">Barcode</th>
                      <th className="px-3.5 py-2">Product</th>
                      <th className="px-3.5 py-2">Batch Number</th>
                      <th className="px-3.5 py-2">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {rows.map((row) => {
                      const batchNumber = resolveBatchNumber(row);
                      return (
                        <tr key={row.id} className="hover:bg-slate-50/70">
                          <td className="px-3.5 py-2 font-mono font-semibold text-slate-900 whitespace-nowrap">
                            {row.unit.barcode}
                          </td>
                          <td className="px-3.5 py-2">
                            <span className="font-medium text-slate-800">
                              {row.unit.product.name}
                            </span>
                            <span className="ml-1.5 font-mono text-[10.5px] text-slate-400">
                              {row.unit.product.sku}
                            </span>
                          </td>
                          <td className="px-3.5 py-2 font-mono text-slate-600 whitespace-nowrap">
                            {batchNumber ?? '—'}
                          </td>
                          <td className="px-3.5 py-2">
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
                                className="px-1.5 py-0 text-[10px]"
                              >
                                {row.replacementStatus === 'AWAITING_RESERVATION'
                                  ? 'Replacement Pending'
                                  : row.replacementStatus === 'RESERVED'
                                    ? 'Replacement Reserved'
                                    : row.replacementStatus === 'CLOSED_UNFULFILLED'
                                      ? 'Closed Unfulfilled'
                                      : row.status === 'DISPATCHED'
                                        ? 'Dispatched'
                                        : formatStatusLabel(row.status)}
                              </Badge>

                              {row.returnCondition && (
                                <Badge
                                  variant={
                                    row.returnCondition === 'DAMAGED' ? 'destructive' : 'warning'
                                  }
                                  className="px-1.5 py-0 text-[10px]"
                                >
                                  {row.returnCondition === 'DAMAGED' ? 'Damaged' : 'Reusable'}
                                </Badge>
                              )}

                              {row.rejectionReason && (
                                <span className="text-[11px] text-slate-500">
                                  · {row.rejectionReason}
                                </span>
                              )}
                            </div>
                          </td>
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
                    <ChevronLeft className="h-3.5 w-3.5" />
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={page >= unitMeta.totalPages}
                    onClick={() => setPage((value) => value + 1)}
                    aria-label="Next units page"
                  >
                    <ChevronRight className="h-3.5 w-3.5" />
                  </Button>
                </div>
              </div>
            )}
          </CardContent>
        )}
      </Card>

      {/* Scanning-First Delivery Outcome Modal */}
      {canRecord && pending > 0 && (
        <DeliveryOutcomeModal
          open={outcomeModalOpen}
          onOpenChange={setOutcomeModalOpen}
          note={note}
          products={products}
          totalPending={pending}
          role={role}
          isSubmitting={submit.isPending}
          onSubmitOutcome={handleSubmitOutcome}
          resolveBatchNumber={resolveBatchNumber}
        />
      )}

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
