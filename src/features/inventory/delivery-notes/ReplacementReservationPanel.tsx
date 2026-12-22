import { useMemo, useState } from 'react';
import { useMutation, useQueries, useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  Check,
  ChevronDown,
  ChevronUp,
  Loader2,
  Lock,
  Package,
  RefreshCw,
  Search,
  Sparkles,
} from 'lucide-react';
import { toast } from 'sonner';
import { deliveryNotesApi } from '../../../api/delivery-notes/delivery-notes.api';
import { deliveryNoteQueryKeys } from '../../../api/delivery-notes/delivery-notes.hooks';
import { inventoryQueryKeys } from '../../../api/inventory/inventory.hooks';
import { orderQueryKeys } from '../../../api/orders/orders.hooks';
import { productsApi } from '../../../api/products/products.api';
import { extractErrorMessage } from '../../../api/client';
import { Badge } from '../../../components/ui/badge';
import { Button } from '../../../components/ui/button';
import { ConfirmButton } from '../../../components/ui/confirm-button';
import { Card, CardContent, CardHeader, CardTitle } from '../../../components/ui/card';
import { Input } from '../../../components/ui/input';
import { Textarea } from '../../../components/ui/textarea';
import { formatCurrency } from '../../../utils/formatters';
import { cn } from '../../../utils/cn';

export interface AwaitingReplacementUnitItem {
  deliveryNoteId: string;
  deliveryNoteNumber?: string;
  unitId: string;
  barcode: string;
  productId: string;
  productName: string;
  sku: string;
  originalBatchId?: string | null;
  originalBatchNumber?: string | null;
  returnCondition?: 'REUSABLE' | 'DAMAGED' | null;
  rejectionReason?: string | null;
}

export interface ReservedReplacementBatchItem {
  deliveryNoteId: string;
  deliveryNoteNumber?: string;
  productId: string;
  productName: string;
  sku: string;
  batchId: string;
  batchNumber: string;
  quantity: number;
  status: string;
}

export interface ReplacementSummaryCounts {
  required: number;
  reserved: number;
  awaiting: number;
}

interface ReplacementReservationPanelProps {
  scopeKey: string;
  units: AwaitingReplacementUnitItem[];
  reservedBatches?: ReservedReplacementBatchItem[];
  summary: ReplacementSummaryCounts;
  canReserve: boolean;
  canDefer: boolean;
  canClose: boolean;
  showDeliveryNoteBadge?: boolean;
  isLoading?: boolean;
  onActionSuccess?: () => void | Promise<void>;
}

interface BatchGroup {
  key: string;
  deliveryNoteId: string;
  deliveryNoteNumber?: string;
  productId: string;
  productName: string;
  sku: string;
  originalBatchId: string | null;
  originalBatchNumber: string | null;
  returnCondition: 'REUSABLE' | 'DAMAGED';
  pendingQuantity: number;
  reasons: string[];
}

type OrderableBatchItem = Awaited<ReturnType<typeof productsApi.getOrderableBatches>>['batches'][number];

interface EnrichedBatchOption extends OrderableBatchItem {
  usableQuantity: number;
  isOriginal: boolean;
}

type StatusFilter = 'ALL' | 'ORIGINAL_READY' | 'NEEDS_ALTERNATE' | 'NO_STOCK';

interface ComputedRowState {
  group: BatchGroup;
  isLoadingBatches: boolean;
  isErrorBatches: boolean;
  availableBatches: EnrichedBatchOption[];
  originalBatchOption: EnrichedBatchOption | null;
  alternateBatches: EnrichedBatchOption[];
  isOriginalSufficient: boolean;
  chosenBatch: EnrichedBatchOption | null;
  maxReservable: number;
  reserveQty: number;
  remainingQty: number;
  category: Exclude<StatusFilter, 'ALL'>;
}

export function ReplacementReservationPanel({
  units,
  reservedBatches = [],
  summary,
  canReserve,
  canDefer,
  canClose,
  showDeliveryNoteBadge = false,
  isLoading = false,
  onActionSuccess,
}: ReplacementReservationPanelProps) {
  const queryClient = useQueryClient();

  const [statusFilter, setStatusFilter] = useState<StatusFilter>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [batchOverrides, setBatchOverrides] = useState<Record<string, string>>({});
  const [qtyOverrides, setQtyOverrides] = useState<Record<string, number>>({});
  const [selectedKeys, setSelectedKeys] = useState<Record<string, boolean>>({});
  const [expandedDeferKey, setExpandedDeferKey] = useState<string | null>(null);
  const [remarksByKey, setRemarksByKey] = useState<Record<string, string>>({});
  const [reservedCollapsed, setReservedCollapsed] = useState(false);

  // Aggregate strictly at Product + Original Batch + Condition level (never unit/barcode level)
  const groups = useMemo<BatchGroup[]>(() => {
    const map = new Map<string, BatchGroup>();
    for (const u of units) {
      const condition: 'REUSABLE' | 'DAMAGED' = u.returnCondition === 'REUSABLE' ? 'REUSABLE' : 'DAMAGED';
      const batchKey = u.originalBatchId ?? 'unknown';
      const key = `${u.deliveryNoteId}:${u.productId}:${batchKey}:${condition}`;
      const existing = map.get(key);
      if (existing) {
        existing.pendingQuantity += 1;
        if (u.rejectionReason && !existing.reasons.includes(u.rejectionReason)) {
          existing.reasons.push(u.rejectionReason);
        }
      } else {
        map.set(key, {
          key,
          deliveryNoteId: u.deliveryNoteId,
          deliveryNoteNumber: u.deliveryNoteNumber,
          productId: u.productId,
          productName: u.productName,
          sku: u.sku,
          originalBatchId: u.originalBatchId ?? null,
          originalBatchNumber: u.originalBatchNumber ?? null,
          returnCondition: condition,
          pendingQuantity: 1,
          reasons: u.rejectionReason ? [u.rejectionReason] : [],
        });
      }
    }
    return [...map.values()];
  }, [units]);

  // Deduplicate batch availability queries per unique productId (efficient for 50+ rejected items)
  const uniqueProductIds = useMemo(
    () => [...new Set(groups.map((g) => g.productId))],
    [groups],
  );

  const batchQueries = useQueries({
    queries: uniqueProductIds.map((productId) => ({
      queryKey: ['orderable-batches', productId] as const,
      queryFn: ({ signal }: { signal: AbortSignal }) => productsApi.getOrderableBatches(productId, signal),
      enabled: canReserve,
      staleTime: 10_000,
    })),
  });

  const batchQueryMap = useMemo(() => {
    const map = new Map<string, (typeof batchQueries)[number]>();
    uniqueProductIds.forEach((productId, index) => {
      if (batchQueries[index]) {
        map.set(productId, batchQueries[index]);
      }
    });
    return map;
  }, [uniqueProductIds, batchQueries]);

  const rows = useMemo<ComputedRowState[]>(() => {
    return groups.map((group) => {
      const q = batchQueryMap.get(group.productId);
      const batchData = q?.data;
      const totalProductAvailable = Math.max(0, batchData?.product.totalAvailableQuantity ?? 0);

      const availableBatches: EnrichedBatchOption[] =
        !batchData || totalProductAvailable <= 0
          ? []
          : batchData.batches
              .filter(
                (batch) =>
                  batch.availableQuantity > 0 &&
                  batch.sellingPrice >= batchData.product.minimumSellingPrice,
              )
              .map((batch) => ({
                ...batch,
                usableQuantity: Math.min(batch.availableQuantity, totalProductAvailable),
                isOriginal: Boolean(group.originalBatchId && batch.id === group.originalBatchId),
              }))
              .filter((batch) => batch.usableQuantity > 0)
              .sort((a, b) => Number(b.isOriginal) - Number(a.isOriginal));

      const originalBatchOption = availableBatches.find((b) => b.isOriginal) ?? null;
      const alternateBatches = availableBatches.filter((b) => !b.isOriginal);

      // Core rule: Original batch is locked & auto-selected whenever it has sufficient stock.
      // Alternative batches are unlocked ONLY when the original batch lacks sufficient stock.
      const isOriginalSufficient = Boolean(
        originalBatchOption && originalBatchOption.usableQuantity >= group.pendingQuantity,
      );

      let chosenBatch: EnrichedBatchOption | null = null;
      if (isOriginalSufficient && originalBatchOption) {
        chosenBatch = originalBatchOption;
      } else if (availableBatches.length > 0) {
        const overrideId = batchOverrides[group.key];
        const overridden = overrideId ? availableBatches.find((b) => b.id === overrideId) : undefined;
        // Prioritise original batch (if it has partial stock) as default, else first eligible alternative
        chosenBatch = overridden ?? originalBatchOption ?? alternateBatches[0] ?? null;
      }

      const maxReservable = chosenBatch
        ? Math.min(group.pendingQuantity, chosenBatch.usableQuantity)
        : 0;

      const rawQty = qtyOverrides[group.key];
      const reserveQty =
        maxReservable <= 0
          ? 0
          : rawQty !== undefined
            ? Math.max(1, Math.min(maxReservable, Math.floor(rawQty)))
            : maxReservable;

      const remainingQty = Math.max(0, group.pendingQuantity - reserveQty);

      const category: Exclude<StatusFilter, 'ALL'> = isOriginalSufficient
        ? 'ORIGINAL_READY'
        : availableBatches.length > 0
          ? 'NEEDS_ALTERNATE'
          : 'NO_STOCK';

      return {
        group,
        isLoadingBatches: Boolean(canReserve && q?.isPending),
        isErrorBatches: Boolean(canReserve && q?.isError),
        availableBatches,
        originalBatchOption,
        alternateBatches,
        isOriginalSufficient,
        chosenBatch,
        maxReservable,
        reserveQty,
        remainingQty,
        category,
      };
    });
  }, [groups, batchQueryMap, canReserve, batchOverrides, qtyOverrides]);

  const filterCounts = useMemo(() => {
    let originalReady = 0;
    let needsAlt = 0;
    let noStock = 0;
    for (const r of rows) {
      if (r.category === 'ORIGINAL_READY') originalReady += 1;
      else if (r.category === 'NEEDS_ALTERNATE') needsAlt += 1;
      else noStock += 1;
    }
    return { all: rows.length, originalReady, needsAlt, noStock };
  }, [rows]);

  const filteredRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return rows.filter((r) => {
      if (statusFilter !== 'ALL' && r.category !== statusFilter) return false;
      if (!q) return true;
      return (
        r.group.productName.toLowerCase().includes(q) ||
        r.group.sku.toLowerCase().includes(q) ||
        (r.group.originalBatchNumber ?? '').toLowerCase().includes(q) ||
        (r.group.deliveryNoteNumber ?? '').toLowerCase().includes(q)
      );
    });
  }, [rows, statusFilter, searchQuery]);

  const readyRows = useMemo(
    () => rows.filter((r) => r.isOriginalSufficient && r.chosenBatch && r.reserveQty >= 1),
    [rows],
  );

  const selectedReservableRows = useMemo(
    () => rows.filter((r) => selectedKeys[r.group.key] && r.chosenBatch && r.reserveQty >= 1),
    [rows, selectedKeys],
  );

  const invalidateAfterMutation = async (productIds: string[]) => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: deliveryNoteQueryKeys.all }),
      queryClient.invalidateQueries({ queryKey: orderQueryKeys.all }),
      queryClient.invalidateQueries({ queryKey: inventoryQueryKeys.all }),
      ...productIds.map((pid) => queryClient.invalidateQueries({ queryKey: ['orderable-batches', pid] })),
    ]);
  };

  const singleActionMutation = useMutation({
    mutationFn: async (vars: {
      row: ComputedRowState;
      action: 'reserve' | 'defer' | 'close';
      note?: string;
    }) => {
      const { group, chosenBatch, reserveQty } = vars.row;
      const basePayload = {
        productId: group.productId,
        originalBatchId: group.originalBatchId ?? undefined,
        returnCondition: group.returnCondition,
        quantity: vars.action === 'reserve' ? reserveQty : group.pendingQuantity,
        remarks: vars.note,
      };
      if (vars.action === 'reserve') {
        return deliveryNotesApi.reserveReplacements(group.deliveryNoteId, {
          ...basePayload,
          batchId: chosenBatch!.id,
        });
      }
      if (vars.action === 'defer') {
        return deliveryNotesApi.deferReplacements(group.deliveryNoteId, basePayload);
      }
      return deliveryNotesApi.closeReplacements(group.deliveryNoteId, basePayload);
    },
    onSuccess: async (_data, vars) => {
      await invalidateAfterMutation([vars.row.group.productId]);
      toast.success(
        vars.action === 'reserve'
          ? `Reserved ${vars.row.reserveQty} replacement unit${vars.row.reserveQty === 1 ? '' : 's'} for ${vars.row.group.productName}.`
          : vars.action === 'defer'
            ? `Deferred replacement reservation for ${vars.row.group.productName}.`
            : `Closed pending replacement for ${vars.row.group.productName} as unfulfilled.`,
      );
      setExpandedDeferKey((cur) => (cur === vars.row.group.key ? null : cur));
      setRemarksByKey((prev) => {
        const next = { ...prev };
        delete next[vars.row.group.key];
        return next;
      });
      setSelectedKeys((prev) => {
        const next = { ...prev };
        delete next[vars.row.group.key];
        return next;
      });
      await onActionSuccess?.();
    },
    onError: (error, vars) => {
      toast.error(extractErrorMessage(error, 'Replacement action could not be saved.'));
      void batchQueryMap.get(vars.row.group.productId)?.refetch();
    },
  });

  const bulkReserveMutation = useMutation({
    mutationFn: async (targetRows: ComputedRowState[]) => {
      let reservedRows = 0;
      let reservedUnits = 0;
      const failed: string[] = [];
      for (const row of targetRows) {
        if (!row.chosenBatch || row.reserveQty < 1) continue;
        try {
          await deliveryNotesApi.reserveReplacements(row.group.deliveryNoteId, {
            productId: row.group.productId,
            originalBatchId: row.group.originalBatchId ?? undefined,
            returnCondition: row.group.returnCondition,
            quantity: row.reserveQty,
            batchId: row.chosenBatch.id,
          });
          reservedRows += 1;
          reservedUnits += row.reserveQty;
        } catch (err) {
          failed.push(`${row.group.productName}: ${extractErrorMessage(err, 'Failed')}`);
        }
      }
      return { reservedRows, reservedUnits, failed, productIds: [...new Set(targetRows.map((r) => r.group.productId))] };
    },
    onSuccess: async (res) => {
      await invalidateAfterMutation(res.productIds);
      if (res.reservedRows > 0) {
        toast.success(
          `Reserved ${res.reservedUnits} replacement unit${res.reservedUnits === 1 ? '' : 's'} across ${res.reservedRows} product group${res.reservedRows === 1 ? '' : 's'}.`,
        );
      }
      if (res.failed.length > 0) {
        toast.error(`${res.failed.length} item(s) could not be reserved: ${res.failed[0]}`);
      }
      setSelectedKeys({});
      await onActionSuccess?.();
    },
  });

  const isMutating = singleActionMutation.isPending || bulkReserveMutation.isPending;

  const toggleSelectAllVisible = () => {
    const reservableVisible = filteredRows.filter((r) => r.chosenBatch && r.reserveQty >= 1);
    if (reservableVisible.length === 0) return;
    const allSelected = reservableVisible.every((r) => selectedKeys[r.group.key]);
    setSelectedKeys((prev) => {
      const next = { ...prev };
      for (const r of reservableVisible) {
        if (allSelected) delete next[r.group.key];
        else next[r.group.key] = true;
      }
      return next;
    });
  };

  const handleDeferOrClose = (row: ComputedRowState, action: 'defer' | 'close') => {
    const note = (remarksByKey[row.group.key] ?? '').trim();
    if (note.length < 3) {
      toast.error('Please enter a reason (at least 3 characters).');
      return;
    }
    void singleActionMutation.mutateAsync({ row, action, note });
  };

  const selectedUnitsTotal = selectedReservableRows.reduce((s, r) => s + r.reserveQty, 0);
  const readyUnitsTotal = readyRows.reduce((s, r) => s + r.reserveQty, 0);
  const reservableVisibleCount = filteredRows.filter((r) => r.chosenBatch && r.reserveQty >= 1).length;
  const allVisibleSelected =
    reservableVisibleCount > 0 &&
    filteredRows
      .filter((r) => r.chosenBatch && r.reserveQty >= 1)
      .every((r) => selectedKeys[r.group.key]);

  return (
    <Card className="overflow-hidden border-slate-200/90 shadow-sm">
      <CardHeader className="border-b border-slate-100 bg-slate-50/70 pb-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-amber-100 text-amber-800">
              <RefreshCw className="h-4 w-4" />
            </span>
            <div>
              <CardTitle className="text-base font-semibold text-slate-900">
                Replacement Reservation (Product &amp; Batch-Wise)
              </CardTitle>
              <p className="text-xs text-slate-500">
                {canReserve
                  ? 'Original batches are auto-selected when sufficient stock exists. Alternative batches unlock only when the original batch is insufficient.'
                  : 'Read-only replacement reservation status. Sales Manager, Manager, or Director users manage batch reservations.'}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="rounded-md border border-slate-200 bg-white px-2.5 py-1 font-medium text-slate-700">
              Required: <span className="font-mono font-bold text-slate-900">{summary.required}</span>
            </span>
            <span className="rounded-md border border-emerald-200 bg-emerald-50 px-2.5 py-1 font-medium text-emerald-800">
              Reserved: <span className="font-mono font-bold">{summary.reserved}</span>
            </span>
            <span className="rounded-md border border-amber-200 bg-amber-50 px-2.5 py-1 font-medium text-amber-800">
              Pending: <span className="font-mono font-bold">{summary.awaiting}</span>
            </span>
          </div>
        </div>
      </CardHeader>

      <CardContent className="space-y-4 p-4 sm:p-5">
        {isLoading && groups.length === 0 ? (
          <div className="flex items-center gap-2 py-4 text-xs text-slate-500">
            <Loader2 className="h-4 w-4 animate-spin" />
            Loading replacement groups...
          </div>
        ) : groups.length > 0 ? (
          <>
            {/* Filter, Search, and Bulk Action Toolbar */}
            <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-slate-50/60 p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  <FilterChip
                    active={statusFilter === 'ALL'}
                    onClick={() => setStatusFilter('ALL')}
                    label={`All Pending (${filterCounts.all})`}
                  />
                  <FilterChip
                    active={statusFilter === 'ORIGINAL_READY'}
                    onClick={() => setStatusFilter('ORIGINAL_READY')}
                    tone="emerald"
                    label={`Original Ready (${filterCounts.originalReady})`}
                  />
                  <FilterChip
                    active={statusFilter === 'NEEDS_ALTERNATE'}
                    onClick={() => setStatusFilter('NEEDS_ALTERNATE')}
                    tone="amber"
                    label={`Alt / Partial (${filterCounts.needsAlt})`}
                  />
                  <FilterChip
                    active={statusFilter === 'NO_STOCK'}
                    onClick={() => setStatusFilter('NO_STOCK')}
                    tone="rose"
                    label={`No Stock (${filterCounts.noStock})`}
                  />
                </div>

                <div className="relative w-full sm:w-64">
                  <Search className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-slate-400" />
                  <Input
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Filter product, SKU, batch..."
                    className="h-8 bg-white pl-8 text-xs"
                  />
                </div>
              </div>

              {canReserve && (readyRows.length > 1 || selectedReservableRows.length > 0) && (
                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200/80 pt-2.5">
                  <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600">
                    {selectedReservableRows.length > 0 ? (
                      <>
                        <span className="font-semibold text-slate-900">
                          {selectedReservableRows.length} product group{selectedReservableRows.length === 1 ? '' : 's'} selected ({selectedUnitsTotal} units)
                        </span>
                        <button
                          type="button"
                          onClick={() => setSelectedKeys({})}
                          className="text-xs font-medium text-indigo-600 hover:underline cursor-pointer"
                        >
                          Clear
                        </button>
                      </>
                    ) : (
                      <span>
                        {readyRows.length} group{readyRows.length === 1 ? '' : 's'} ready in original batch ({readyUnitsTotal} units).
                      </span>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {selectedReservableRows.length > 0 && (
                      <ConfirmButton
                        size="sm"
                        disabled={isMutating}
                        confirmTitle="Confirm Bulk Replacement Reservation?"
                        confirmMessage={`Reserve ${selectedUnitsTotal} replacement unit(s) across ${selectedReservableRows.length} selected product group(s)?`}
                        confirmText="Yes, Reserve Selected"
                        onConfirm={async () => {
                          await bulkReserveMutation.mutateAsync(selectedReservableRows);
                        }}
                        className="h-8 bg-indigo-600 text-xs text-white hover:bg-indigo-700"
                      >
                        {bulkReserveMutation.isPending ? (
                          <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <Check className="mr-1.5 h-3.5 w-3.5" />
                        )}
                        Reserve Selected ({selectedUnitsTotal})
                      </ConfirmButton>
                    )}

                    {readyRows.length > 1 && selectedReservableRows.length === 0 && (
                      <ConfirmButton
                        size="sm"
                        disabled={isMutating}
                        confirmTitle="Reserve All Original-Batch Ready Replacements?"
                        confirmMessage={`Reserve ${readyUnitsTotal} replacement unit(s) across ${readyRows.length} product group(s) from their original batches?`}
                        confirmText="Yes, Reserve All Ready"
                        onConfirm={async () => {
                          await bulkReserveMutation.mutateAsync(readyRows);
                        }}
                        className="h-8 bg-emerald-600 text-xs text-white hover:bg-emerald-700"
                      >
                        {bulkReserveMutation.isPending ? (
                          <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <Sparkles className="mr-1.5 h-3.5 w-3.5" />
                        )}
                        Reserve All Ready ({readyRows.length})
                      </ConfirmButton>
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* Compact Product & Batch-Wise Table */}
            <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
              <table className="w-full min-w-[820px] text-left text-xs">
                <thead className="border-b border-slate-200 bg-slate-50/90 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                  <tr>
                    {canReserve && (
                      <th className="w-9 px-3 py-2.5 text-center">
                        <input
                          type="checkbox"
                          checked={allVisibleSelected}
                          disabled={reservableVisibleCount === 0 || isMutating}
                          onChange={toggleSelectAllVisible}
                          aria-label="Select all reservable rows"
                          className="h-3.5 w-3.5 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500 cursor-pointer"
                        />
                      </th>
                    )}
                    <th className="px-3 py-2.5">Product &amp; Return</th>
                    <th className="w-20 px-3 py-2.5 text-center">Pending</th>
                    <th className="w-44 px-3 py-2.5">Original Batch</th>
                    <th className="w-64 px-3 py-2.5">Replacement Batch</th>
                    <th className="w-36 px-3 py-2.5">Reserve Qty</th>
                    <th className="w-44 px-3 py-2.5 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredRows.length === 0 ? (
                    <tr>
                      <td colSpan={canReserve ? 7 : 6} className="px-4 py-6 text-center text-xs text-slate-500">
                        No pending replacement groups match the current filter.
                      </td>
                    </tr>
                  ) : (
                    filteredRows.map((row) => {
                      const { group } = row;
                      const isReusable = group.returnCondition === 'REUSABLE';
                      const isDeferOpen = expandedDeferKey === group.key;
                      const rowRemarks = remarksByKey[group.key] ?? '';

                      return (
                        <FragmentRow
                          key={group.key}
                          row={row}
                          isReusable={isReusable}
                          showDeliveryNoteBadge={showDeliveryNoteBadge}
                          canReserve={canReserve}
                          canDefer={canDefer}
                          canClose={canClose}
                          checked={Boolean(selectedKeys[group.key])}
                          isDeferOpen={isDeferOpen}
                          rowRemarks={rowRemarks}
                          isMutating={isMutating}
                          onToggleChecked={() =>
                            setSelectedKeys((prev) => ({
                              ...prev,
                              [group.key]: !prev[group.key],
                            }))
                          }
                          onSelectBatch={(batchId) => {
                            setBatchOverrides((prev) => ({ ...prev, [group.key]: batchId }));
                            setQtyOverrides((prev) => {
                              const next = { ...prev };
                              delete next[group.key];
                              return next;
                            });
                          }}
                          onChangeQty={(qty) =>
                            setQtyOverrides((prev) => ({ ...prev, [group.key]: qty }))
                          }
                          onRetryBatches={() => void batchQueryMap.get(group.productId)?.refetch()}
                          onReserve={() => void singleActionMutation.mutateAsync({ row, action: 'reserve' })}
                          onToggleDefer={() =>
                            setExpandedDeferKey((cur) => (cur === group.key ? null : group.key))
                          }
                          onChangeRemarks={(val) =>
                            setRemarksByKey((prev) => ({ ...prev, [group.key]: val }))
                          }
                          onDefer={() => handleDeferOrClose(row, 'defer')}
                          onClose={() => handleDeferOrClose(row, 'close')}
                        />
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </>
        ) : (
          <div className="rounded-lg border border-emerald-200 bg-emerald-50/70 px-4 py-3 text-xs font-medium text-emerald-800">
            All replacement quantities for this record have been reserved or resolved.
          </div>
        )}

        {reservedBatches.length > 0 && (
          <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50/60 p-3.5">
            <button
              type="button"
              onClick={() => setReservedCollapsed((prev) => !prev)}
              className="flex w-full items-center justify-between gap-2 text-left cursor-pointer"
            >
              <div className="flex items-center gap-2 text-xs font-semibold text-slate-800">
                <Lock className="h-3.5 w-3.5 text-slate-500" />
                <span>Already Reserved Replacement Batches (Read-Only)</span>
              </div>
              <div className="flex items-center gap-2">
                <Badge variant="outline" className="bg-white font-mono text-[11px]">
                  {reservedBatches.reduce((sum, b) => sum + b.quantity, 0)} reserved
                </Badge>
                {reservedCollapsed ? (
                  <ChevronDown className="h-3.5 w-3.5 text-slate-500" />
                ) : (
                  <ChevronUp className="h-3.5 w-3.5 text-slate-500" />
                )}
              </div>
            </button>
            {!reservedCollapsed && (
              <div className="divide-y divide-slate-200/70 rounded-lg border border-slate-200/80 bg-white">
                {reservedBatches.map((row) => (
                  <div
                    key={`${row.deliveryNoteId}:${row.productId}:${row.batchId}:${row.status}`}
                    className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-xs"
                  >
                    <div className="min-w-0">
                      <span className="font-semibold text-slate-900">{row.productName}</span>
                      {row.sku && <span className="ml-1.5 font-mono text-[11px] text-slate-500">({row.sku})</span>}
                      {showDeliveryNoteBadge && row.deliveryNoteNumber && (
                        <span className="ml-2 font-mono text-[11px] text-indigo-700">{row.deliveryNoteNumber}</span>
                      )}
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="rounded bg-slate-100 px-2 py-0.5 font-mono text-[11px] font-medium text-slate-700">
                        Batch {row.batchNumber}
                      </span>
                      <span className="font-mono font-bold text-emerald-700">Qty {row.quantity}</span>
                      <Badge className="border-emerald-200 bg-emerald-100 text-[10px] text-emerald-800">
                        {row.status}
                      </Badge>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  );
}

function FilterChip({
  active,
  onClick,
  label,
  tone = 'slate',
}: {
  active: boolean;
  onClick: () => void;
  label: string;
  tone?: 'slate' | 'emerald' | 'amber' | 'rose';
}) {
  const activeStyles = {
    slate: 'bg-slate-900 text-white border-slate-900',
    emerald: 'bg-emerald-600 text-white border-emerald-600',
    amber: 'bg-amber-600 text-white border-amber-600',
    rose: 'bg-rose-600 text-white border-rose-600',
  }[tone];

  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        'rounded-full border px-2.5 py-1 text-[11px] font-semibold transition-colors cursor-pointer',
        active
          ? activeStyles
          : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-100',
      )}
    >
      {label}
    </button>
  );
}

function FragmentRow({
  row,
  isReusable,
  showDeliveryNoteBadge,
  canReserve,
  canDefer,
  canClose,
  checked,
  isDeferOpen,
  rowRemarks,
  isMutating,
  onToggleChecked,
  onSelectBatch,
  onChangeQty,
  onRetryBatches,
  onReserve,
  onToggleDefer,
  onChangeRemarks,
  onDefer,
  onClose,
}: {
  row: ComputedRowState;
  isReusable: boolean;
  showDeliveryNoteBadge: boolean;
  canReserve: boolean;
  canDefer: boolean;
  canClose: boolean;
  checked: boolean;
  isDeferOpen: boolean;
  rowRemarks: string;
  isMutating: boolean;
  onToggleChecked: () => void;
  onSelectBatch: (batchId: string) => void;
  onChangeQty: (qty: number) => void;
  onRetryBatches: () => void;
  onReserve: () => void;
  onToggleDefer: () => void;
  onChangeRemarks: (value: string) => void;
  onDefer: () => void;
  onClose: () => void;
}) {
  const { group, originalBatchOption, isOriginalSufficient, availableBatches, chosenBatch, maxReservable, reserveQty, remainingQty } = row;
  const colSpan = canReserve ? 7 : 6;

  return (
    <>
      <tr className={cn('align-top transition-colors hover:bg-slate-50/70', checked && 'bg-indigo-50/35')}>
        {canReserve && (
          <td className="px-3 py-3 text-center">
            <input
              type="checkbox"
              checked={checked}
              disabled={!chosenBatch || maxReservable < 1 || isMutating}
              onChange={onToggleChecked}
              aria-label={`Select ${group.productName}`}
              className="mt-0.5 h-3.5 w-3.5 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500 cursor-pointer disabled:opacity-40"
            />
          </td>
        )}

        {/* Product & Return */}
        <td className="px-3 py-2.5">
          <div className="flex flex-wrap items-center gap-1.5">
            <Package className="h-3.5 w-3.5 shrink-0 text-slate-400" />
            <span className="font-semibold text-slate-900">{group.productName}</span>
            <Badge
              className={cn(
                'text-[10px] font-semibold',
                isReusable
                  ? 'border-sky-200 bg-sky-100 text-sky-800'
                  : 'border-rose-200 bg-rose-100 text-rose-800',
              )}
            >
              {isReusable ? 'Reusable' : 'Damaged'}
            </Badge>
            {showDeliveryNoteBadge && group.deliveryNoteNumber && (
              <Badge variant="outline" className="border-indigo-200 bg-indigo-50 font-mono text-[10px] text-indigo-700">
                {group.deliveryNoteNumber}
              </Badge>
            )}
          </div>
          <div className="mt-0.5 flex flex-wrap items-center gap-2 text-[11px] text-slate-500">
            {group.sku && <span className="font-mono">{group.sku}</span>}
            {group.reasons.length > 0 && (
              <span className="truncate max-w-[260px]" title={group.reasons.join('; ')}>
                • {group.reasons.join('; ')}
              </span>
            )}
          </div>
        </td>

        {/* Pending Qty */}
        <td className="px-3 py-2.5 text-center">
          <span className="inline-flex min-w-[2rem] items-center justify-center rounded-md bg-amber-100 px-2 py-0.5 font-mono text-xs font-bold text-amber-900">
            {group.pendingQuantity}
          </span>
        </td>

        {/* Original Batch & Stock */}
        <td className="px-3 py-2.5">
          <div className="font-mono font-semibold text-slate-800">
            {group.originalBatchNumber ?? 'N/A'}
          </div>
          {canReserve && !row.isLoadingBatches && !row.isErrorBatches && (
            <div className="mt-0.5">
              {originalBatchOption ? (
                <span
                  className={cn(
                    'inline-block rounded px-1.5 py-0.5 font-mono text-[10px] font-semibold',
                    isOriginalSufficient
                      ? 'bg-emerald-100 text-emerald-800'
                      : 'bg-amber-100 text-amber-800',
                  )}
                >
                  {originalBatchOption.usableQuantity} avail {isOriginalSufficient ? '(sufficient)' : '(partial)'}
                </span>
              ) : (
                <span className="inline-block rounded bg-rose-100 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-rose-800">
                  0 avail
                </span>
              )}
            </div>
          )}
        </td>

        {/* Replacement Batch Selector */}
        <td className="px-3 py-2.5">
          {!canReserve ? (
            <span className="text-[11px] text-slate-500">Awaiting authorized reservation</span>
          ) : row.isLoadingBatches ? (
            <span className="inline-flex items-center gap-1.5 text-[11px] text-slate-500">
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
              Checking batches...
            </span>
          ) : row.isErrorBatches ? (
            <div className="flex items-center gap-2 text-[11px] text-rose-700">
              <span>Load failed</span>
              <button
                type="button"
                onClick={onRetryBatches}
                className="font-semibold underline cursor-pointer"
              >
                Retry
              </button>
            </div>
          ) : availableBatches.length === 0 ? (
            <span className="inline-flex items-center gap-1 rounded-md border border-rose-200 bg-rose-50 px-2 py-1 text-[11px] font-medium text-rose-800">
              <AlertTriangle className="h-3 w-3 shrink-0" />
              No stock in any batch
            </span>
          ) : isOriginalSufficient && originalBatchOption ? (
            <div className="rounded-lg border border-emerald-200 bg-emerald-50/70 px-2.5 py-1.5">
              <div className="flex items-center gap-1.5">
                <Sparkles className="h-3 w-3 shrink-0 text-emerald-700" />
                <span className="font-mono font-semibold text-slate-900">
                  {originalBatchOption.batchNumber}
                </span>
                <span className="rounded bg-emerald-100 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-800">
                  Auto-selected
                </span>
              </div>
              <div className="mt-0.5 text-[10px] text-slate-600">
                Original batch has sufficient stock ({originalBatchOption.usableQuantity} avail • {formatCurrency(originalBatchOption.sellingPrice)})
              </div>
            </div>
          ) : (
            <div className="space-y-1">
              <select
                aria-label={`Select replacement batch for ${group.productName}`}
                value={chosenBatch?.id ?? ''}
                disabled={isMutating}
                onChange={(e) => onSelectBatch(e.target.value)}
                className="h-8 w-full rounded-md border border-slate-300 bg-white px-2 font-mono text-xs text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
              >
                {availableBatches.map((batch) => (
                  <option key={batch.id} value={batch.id}>
                    {batch.batchNumber}
                    {batch.isOriginal ? ' (Original)' : ''} — {batch.usableQuantity} avail ({formatCurrency(batch.sellingPrice)})
                  </option>
                ))}
              </select>
              <p className="text-[10px] text-amber-700">
                {originalBatchOption
                  ? `Original batch has only ${originalBatchOption.usableQuantity} of ${group.pendingQuantity} needed.`
                  : 'Original batch has 0 available; alternative batch enabled.'}
              </p>
            </div>
          )}
        </td>

        {/* Reserve Qty & Remaining */}
        <td className="px-3 py-2.5">
          {canReserve && chosenBatch && maxReservable > 0 ? (
            <div className="space-y-1">
              <div className="flex items-center gap-1.5">
                <Input
                  type="number"
                  min={1}
                  max={maxReservable}
                  value={reserveQty}
                  disabled={isMutating}
                  aria-label={`Reserve quantity for ${group.productName}`}
                  onChange={(e) => {
                    const parsed = Number.parseInt(e.target.value, 10);
                    if (Number.isNaN(parsed)) {
                      onChangeQty(1);
                    } else {
                      onChangeQty(Math.max(1, Math.min(maxReservable, parsed)));
                    }
                  }}
                  className="h-8 w-20 font-mono text-xs font-bold"
                />
                <span className="text-[11px] text-slate-500">/ {group.pendingQuantity}</span>
              </div>
              {remainingQty > 0 && (
                <p className="text-[10px] font-medium text-amber-700">
                  Remaining: {remainingQty} (deferred)
                </p>
              )}
            </div>
          ) : (
            <span className="font-mono text-xs text-slate-400">0 / {group.pendingQuantity}</span>
          )}
        </td>

        {/* Row Actions */}
        <td className="px-3 py-2.5 text-right">
          <div className="flex items-center justify-end gap-1.5">
            {canReserve && chosenBatch && maxReservable > 0 && (
              <ConfirmButton
                size="sm"
                disabled={isMutating || reserveQty < 1}
                confirmTitle="Confirm Replacement Reservation?"
                confirmMessage={`Reserve ${reserveQty} replacement unit(s) of ${group.productName} from batch ${chosenBatch.batchNumber}${remainingQty > 0 ? ` (${remainingQty} will remain pending)` : ''}?`}
                confirmText="Yes, Reserve Stock"
                onConfirm={onReserve}
                className="h-7 bg-indigo-600 px-2.5 text-[11px] text-white hover:bg-indigo-700"
              >
                Reserve
              </ConfirmButton>
            )}
            {(canDefer || canClose) && (
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={isMutating}
                onClick={onToggleDefer}
                className="h-7 px-2 text-[11px]"
              >
                Defer
                {isDeferOpen ? (
                  <ChevronUp className="ml-1 h-3 w-3" />
                ) : (
                  <ChevronDown className="ml-1 h-3 w-3" />
                )}
              </Button>
            )}
          </div>
        </td>
      </tr>

      {isDeferOpen && (canDefer || canClose) && (
        <tr className="bg-slate-50/90">
          <td colSpan={colSpan} className="px-4 py-3">
            <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
              <div className="flex-1">
                <Textarea
                  rows={2}
                  value={rowRemarks}
                  onChange={(e) => onChangeRemarks(e.target.value)}
                  placeholder={`Reason for deferring or closing ${group.pendingQuantity} unit(s) of ${group.productName} (min 3 chars)...`}
                  className="bg-white text-xs"
                />
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {canDefer && (
                  <ConfirmButton
                    size="sm"
                    variant="outline"
                    disabled={isMutating || rowRemarks.trim().length < 3}
                    confirmTitle="Confirm Deferral?"
                    confirmMessage={`Defer replacement reservation for ${group.pendingQuantity} unit(s) of ${group.productName}? They will remain in Pending Reservation.`}
                    confirmText="Yes, Defer"
                    onConfirm={onDefer}
                    className="h-8 text-xs"
                  >
                    Defer (Keep Pending)
                  </ConfirmButton>
                )}
                {canClose && (
                  <ConfirmButton
                    size="sm"
                    variant="destructive"
                    disabled={isMutating || rowRemarks.trim().length < 3}
                    confirmTitle="Close Pending Replacement as Unfulfilled?"
                    confirmMessage={`Permanently close ${group.pendingQuantity} unreserved replacement obligation(s) for ${group.productName} as unfulfilled? This cannot be undone.`}
                    confirmText="Yes, Close Unfulfilled"
                    confirmVariant="destructive"
                    onConfirm={onClose}
                    className="h-8 text-xs"
                  >
                    Close Unfulfilled
                  </ConfirmButton>
                )}
              </div>
            </div>
          </td>
        </tr>
      )}
    </>
  );
}
