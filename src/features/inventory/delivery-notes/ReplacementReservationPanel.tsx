import { useEffect, useMemo, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  Check,
  ChevronDown,
  ChevronUp,
  Loader2,
  Minus,
  Package,
  Plus,
  RefreshCw,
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
import { Card, CardContent, CardHeader, CardTitle } from '../../../components/ui/card';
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
  rejectionReason?: string | null;
}

export interface ReplacementSummaryCounts {
  required: number;
  reserved: number;
  awaiting: number;
}

interface ReplacementReservationPanelProps {
  scopeKey: string;
  units: AwaitingReplacementUnitItem[];
  summary: ReplacementSummaryCounts;
  canReserve: boolean;
  canDefer: boolean;
  canClose: boolean;
  showDeliveryNoteBadge?: boolean;
  isLoading?: boolean;
  onActionSuccess?: () => void | Promise<void>;
}

export function ReplacementReservationPanel({
  scopeKey,
  units,
  summary,
  canReserve,
  canDefer,
  canClose,
  showDeliveryNoteBadge = false,
  isLoading = false,
  onActionSuccess,
}: ReplacementReservationPanelProps) {
  const queryClient = useQueryClient();
  const [selectedUnitIds, setSelectedUnitIds] = useState<string[]>([]);
  const [selectedBatchId, setSelectedBatchId] = useState('');
  const [reserveQuantity, setReserveQuantity] = useState<number>(1);
  const [showAlternateBatches, setShowAlternateBatches] = useState(false);
  const [remarks, setRemarks] = useState('');

  // Initialize default selection ONCE per scopeKey when units first load,
  // and never re-select after the user manually unchecks or clicks Clear.
  const initializedScopeRef = useRef<string | null>(null);

  useEffect(() => {
    if (units.length === 0) {
      setSelectedUnitIds([]);
      setSelectedBatchId('');
      return;
    }
    const validIds = new Set(units.map((u) => u.unitId));
    if (initializedScopeRef.current !== scopeKey) {
      initializedScopeRef.current = scopeKey;
      const first = units[0];
      const initialGroup = units
        .filter(
          (u) => u.productId === first.productId && u.deliveryNoteId === first.deliveryNoteId,
        )
        .map((u) => u.unitId);
      setSelectedUnitIds(initialGroup);
      return;
    }
    setSelectedUnitIds((current) => current.filter((uid) => validIds.has(uid)));
  }, [scopeKey, units]);

  const canManageAny = canReserve || canDefer || canClose;

  const selectedRows = useMemo(
    () => units.filter((u) => selectedUnitIds.includes(u.unitId)),
    [units, selectedUnitIds],
  );

  const selectedProductId = selectedRows[0]?.productId;
  const selectedDeliveryNoteId = selectedRows[0]?.deliveryNoteId;
  const sameProduct = selectedRows.every((r) => r.productId === selectedProductId);
  const sameDeliveryNote = selectedRows.every((r) => r.deliveryNoteId === selectedDeliveryNoteId);
  const selectionConsistent = selectedRows.length > 0 && sameProduct && sameDeliveryNote;

  // Original batch associated with the selected damaged units (if consistent/known)
  const originalBatchId = useMemo(() => {
    const ids = [
      ...new Set(selectedRows.map((r) => r.originalBatchId).filter((v): v is string => Boolean(v))),
    ];
    return ids.length === 1 ? ids[0] : (ids[0] ?? null);
  }, [selectedRows]);

  const batchQuery = useQuery({
    queryKey: ['orderable-batches', selectedProductId],
    queryFn: ({ signal }) => productsApi.getOrderableBatches(selectedProductId!, signal),
    enabled: Boolean(selectedProductId && selectionConsistent && canReserve),
    staleTime: 10_000,
  });

  const batchData = batchQuery.data;
  const totalProductAvailable = Math.max(0, batchData?.product.totalAvailableQuantity ?? 0);

  // Only active batches with > 0 available units and sellingPrice >= minimumSellingPrice
  const availableBatches = useMemo(() => {
    if (!batchData || totalProductAvailable <= 0) return [];
    const list = batchData.batches
      .filter(
        (batch) =>
          batch.availableQuantity > 0 &&
          batch.sellingPrice >= batchData.product.minimumSellingPrice,
      )
      .map((batch) => ({
        ...batch,
        usableQuantity: Math.min(batch.availableQuantity, totalProductAvailable),
        isOriginal: Boolean(originalBatchId && batch.id === originalBatchId),
      }))
      .filter((batch) => batch.usableQuantity > 0);

    // Prioritize original batch first
    return list.sort((a, b) => Number(b.isOriginal) - Number(a.isOriginal));
  }, [batchData, totalProductAvailable, originalBatchId]);

  const originalBatchOption = useMemo(
    () => availableBatches.find((b) => b.isOriginal) ?? null,
    [availableBatches],
  );
  const alternateBatches = useMemo(
    () => availableBatches.filter((b) => !b.isOriginal),
    [availableBatches],
  );

  // Auto-select original batch when available and nothing valid is selected
  useEffect(() => {
    if (availableBatches.length === 0) {
      setSelectedBatchId('');
      return;
    }
    if (selectedBatchId && availableBatches.some((b) => b.id === selectedBatchId)) {
      return;
    }
    if (originalBatchOption) {
      setSelectedBatchId(originalBatchOption.id);
    } else {
      setSelectedBatchId('');
    }
  }, [availableBatches, originalBatchOption, selectedBatchId]);

  const chosenBatch = useMemo(
    () => availableBatches.find((b) => b.id === selectedBatchId) ?? null,
    [availableBatches, selectedBatchId],
  );

  const maxReservable = chosenBatch
    ? Math.min(selectedRows.length, chosenBatch.usableQuantity)
    : 0;

  useEffect(() => {
    if (maxReservable > 0) {
      setReserveQuantity(maxReservable);
    } else {
      setReserveQuantity(0);
    }
  }, [maxReservable, selectedBatchId, selectedRows.length]);

  const mutation = useMutation({
    mutationFn: async ({
      action,
      deliveryNoteId,
      returnUnitIds,
      batchId,
      note,
    }: {
      action: 'reserve' | 'defer' | 'close';
      deliveryNoteId: string;
      returnUnitIds: string[];
      batchId?: string;
      note?: string;
    }) => {
      if (action === 'reserve') {
        return deliveryNotesApi.reserveReplacements(deliveryNoteId, {
          returnUnitIds,
          batchId: batchId!,
          remarks: note,
        });
      }
      if (action === 'defer') {
        return deliveryNotesApi.deferReplacements(deliveryNoteId, {
          returnUnitIds,
          remarks: note,
        });
      }
      return deliveryNotesApi.closeReplacements(deliveryNoteId, {
        returnUnitIds,
        remarks: note,
      });
    },
    onSuccess: async (_data, vars) => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: deliveryNoteQueryKeys.all }),
        queryClient.invalidateQueries({ queryKey: orderQueryKeys.all }),
        queryClient.invalidateQueries({ queryKey: inventoryQueryKeys.all }),
        selectedProductId
          ? queryClient.invalidateQueries({ queryKey: ['orderable-batches', selectedProductId] })
          : Promise.resolve(),
      ]);
      toast.success(
        vars.action === 'reserve'
          ? `Reserved ${vars.returnUnitIds.length} replacement unit${vars.returnUnitIds.length === 1 ? '' : 's'}.`
          : vars.action === 'defer'
            ? 'Replacement reservation deferred.'
            : 'Unreserved replacement obligation closed.',
      );
      setRemarks('');
      setSelectedBatchId('');
      // Keep remaining unselected/unreserved items accurate
      setSelectedUnitIds((current) => current.filter((id) => !vars.returnUnitIds.includes(id)));
      await onActionSuccess?.();
    },
    onError: (error) => {
      toast.error(extractErrorMessage(error, 'Replacement action could not be saved.'));
      if (selectedProductId) void batchQuery.refetch();
    },
  });

  const handleToggleUnit = (unitId: string) => {
    setSelectedUnitIds((current) =>
      current.includes(unitId) ? current.filter((id) => id !== unitId) : [...current, unitId],
    );
  };

  const handleSelectAll = () => {
    if (units.length === 0) return;
    const anchor = selectedRows[0] ?? units[0];
    setSelectedUnitIds(
      units
        .filter((u) => u.productId === anchor.productId && u.deliveryNoteId === anchor.deliveryNoteId)
        .map((u) => u.unitId),
    );
  };

  const handleClearSelection = () => {
    setSelectedUnitIds([]);
    setSelectedBatchId('');
  };

  const handleReserve = () => {
    if (!selectionConsistent || !selectedDeliveryNoteId || !chosenBatch || reserveQuantity < 1) {
      return;
    }
    const idsToReserve = selectedRows.slice(0, reserveQuantity).map((r) => r.unitId);
    void mutation.mutateAsync({
      action: 'reserve',
      deliveryNoteId: selectedDeliveryNoteId,
      returnUnitIds: idsToReserve,
      batchId: chosenBatch.id,
      note: remarks.trim() || undefined,
    });
  };

  const handleDeferOrClose = (action: 'defer' | 'close') => {
    if (!selectionConsistent || !selectedDeliveryNoteId) return;
    if (remarks.trim().length < 3) {
      toast.error('Please enter a reason (at least 3 characters).');
      return;
    }
    void mutation.mutateAsync({
      action,
      deliveryNoteId: selectedDeliveryNoteId,
      returnUnitIds: selectedRows.map((r) => r.unitId),
      note: remarks.trim(),
    });
  };

  const noStockAvailable =
    Boolean(batchData) && !batchQuery.isPending && availableBatches.length === 0;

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
                Replacement Reservation
              </CardTitle>
              <p className="text-xs text-slate-500">
                Optional — reserve full or partial replacements now, or leave units pending.
              </p>
            </div>
          </div>

          {/* Concise Replacement Quantity Strip */}
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="rounded-md bg-slate-100 px-2.5 py-1 font-medium text-slate-700">
              Required <span className="ml-1 font-mono font-bold text-slate-900">{summary.required}</span>
            </span>
            <span className="rounded-md bg-emerald-50 px-2.5 py-1 font-medium text-emerald-700">
              Reserved <span className="ml-1 font-mono font-bold text-emerald-900">{summary.reserved}</span>
            </span>
            <span className="rounded-md bg-amber-50 px-2.5 py-1 font-medium text-amber-800 ring-1 ring-amber-200/80">
              Pending <span className="ml-1 font-mono font-bold text-amber-950">{summary.awaiting}</span>
            </span>
          </div>
        </div>
      </CardHeader>

      <CardContent className="space-y-5 p-5">
        {isLoading ? (
          <div className="space-y-2">
            {[1, 2].map((i) => (
              <div key={i} className="h-12 animate-pulse rounded-lg bg-slate-100" />
            ))}
          </div>
        ) : units.length === 0 ? (
          <p className="text-sm text-slate-500">No damaged units currently awaiting replacement.</p>
        ) : (
          <>
            {/* Damaged Units Compact List */}
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                  Damaged Units ({selectedRows.length} of {units.length} selected)
                </p>
                {canManageAny && (
                  <div className="flex items-center gap-2 text-xs">
                    <button
                      type="button"
                      onClick={handleSelectAll}
                      className="font-medium text-indigo-600 hover:underline"
                    >
                      Select all
                    </button>
                    <span className="text-slate-300">·</span>
                    <button
                      type="button"
                      onClick={handleClearSelection}
                      className="font-medium text-slate-500 hover:underline"
                    >
                      Clear
                    </button>
                  </div>
                )}
              </div>

              <div className="max-h-60 divide-y divide-slate-100 overflow-y-auto rounded-xl border border-slate-200 bg-white">
                {units.map((unit) => {
                  const checked = selectedUnitIds.includes(unit.unitId);
                  return (
                    <label
                      key={`${unit.deliveryNoteId}:${unit.unitId}`}
                      className={cn(
                        'flex cursor-pointer items-center gap-3 px-3.5 py-2.5 text-xs transition-colors',
                        checked ? 'bg-indigo-50/40' : 'hover:bg-slate-50/80',
                      )}
                    >
                      <input
                        type="checkbox"
                        aria-label={`Select damaged unit ${unit.barcode}`}
                        checked={checked}
                        disabled={!canManageAny}
                        onChange={() => handleToggleUnit(unit.unitId)}
                        className="h-4 w-4 shrink-0 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                      />
                      <div className="flex min-w-0 flex-1 flex-wrap items-center justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-mono font-semibold text-slate-900">
                              {unit.barcode}
                            </span>
                            <span className="truncate text-slate-700">{unit.productName}</span>
                            {showDeliveryNoteBadge && unit.deliveryNoteNumber && (
                              <Badge variant="outline" className="font-mono text-[10px]">
                                {unit.deliveryNoteNumber}
                              </Badge>
                            )}
                          </div>
                          {(unit.originalBatchNumber || unit.rejectionReason) && (
                            <p className="mt-0.5 truncate text-[11px] text-slate-500">
                              {[
                                unit.originalBatchNumber
                                  ? `Batch ${unit.originalBatchNumber}`
                                  : null,
                                unit.rejectionReason,
                              ]
                                .filter(Boolean)
                                .join(' · ')}
                            </p>
                          )}
                        </div>
                      </div>
                    </label>
                  );
                })}
              </div>

              {selectedRows.length > 0 && (!sameProduct || !sameDeliveryNote) && (
                <p role="alert" className="text-xs font-medium text-rose-600">
                  {!sameProduct
                    ? 'Select damaged units for one product at a time.'
                    : 'Select damaged units from one Delivery Note at a time.'}
                </p>
              )}
            </div>

            {/* Batch Selection (Original Batch First + Partial Reservation) */}
            {canReserve && selectionConsistent && (
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                    Replacement Batch
                  </p>
                  {batchData && (
                    <span className="text-xs text-slate-500">
                      Total available:{' '}
                      <span className="font-mono font-semibold text-slate-800">
                        {totalProductAvailable}
                      </span>
                    </span>
                  )}
                </div>

                {batchQuery.isPending ? (
                  <div className="h-16 animate-pulse rounded-xl bg-slate-100" />
                ) : batchQuery.isError ? (
                  <div className="flex items-center justify-between rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-800">
                    <span>Could not check batch availability.</span>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => void batchQuery.refetch()}
                    >
                      Retry
                    </Button>
                  </div>
                ) : noStockAvailable ? (
                  <div
                    role="alert"
                    className="flex items-center gap-2.5 rounded-xl border border-rose-200 bg-rose-50/80 px-4 py-3 text-xs text-rose-900"
                  >
                    <AlertTriangle className="h-4 w-4 shrink-0 text-rose-600" />
                    <span>
                      No replacement units are currently available for{' '}
                      <span className="font-semibold">
                        {batchData?.product.name ?? 'this product'}
                      </span>
                      . You can leave these units pending, defer, or close unfulfilled.
                    </span>
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    {/* Original Batch — Highlighted First When Available */}
                    {originalBatchOption && (
                      <button
                        type="button"
                        onClick={() => setSelectedBatchId(originalBatchOption.id)}
                        className={cn(
                          'flex w-full items-center justify-between gap-3 rounded-xl border px-4 py-3 text-left transition-all',
                          selectedBatchId === originalBatchOption.id
                            ? 'border-indigo-600 bg-indigo-50/50 ring-2 ring-indigo-600/15'
                            : 'border-emerald-200 bg-emerald-50/30 hover:border-emerald-300',
                        )}
                      >
                        <div className="flex items-center gap-2.5">
                          <span
                            className={cn(
                              'flex h-5 w-5 shrink-0 items-center justify-center rounded-full border',
                              selectedBatchId === originalBatchOption.id
                                ? 'border-indigo-600 bg-indigo-600 text-white'
                                : 'border-slate-300 bg-white',
                            )}
                          >
                            {selectedBatchId === originalBatchOption.id && (
                              <Check className="h-3 w-3" />
                            )}
                          </span>
                          <div>
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="font-mono text-sm font-semibold text-slate-900">
                                {originalBatchOption.batchNumber}
                              </span>
                              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-semibold text-emerald-800">
                                <Sparkles className="h-2.5 w-2.5" />
                                Original batch
                              </span>
                            </div>
                            <p className="mt-0.5 text-xs text-slate-500">
                              {formatCurrency(originalBatchOption.sellingPrice)} per unit
                            </p>
                          </div>
                        </div>
                        <span className="shrink-0 rounded-full bg-white px-2.5 py-1 font-mono text-xs font-semibold text-emerald-700 ring-1 ring-emerald-200">
                          {originalBatchOption.usableQuantity} available
                        </span>
                      </button>
                    )}

                    {/* Alternative Batches:
                        - Shown directly when original batch has 0 stock
                        - Shown in a quiet collapsible toggle when original batch has stock */}
                    {alternateBatches.length > 0 && (
                      originalBatchOption ? (
                        <div className="rounded-xl border border-slate-200/80 bg-slate-50/50">
                          <button
                            type="button"
                            onClick={() => setShowAlternateBatches((prev) => !prev)}
                            className="flex w-full items-center justify-between px-3.5 py-2 text-xs font-medium text-slate-600 hover:text-slate-900"
                          >
                            <span>
                              Other eligible batches ({alternateBatches.length})
                            </span>
                            {showAlternateBatches ? (
                              <ChevronUp className="h-3.5 w-3.5" />
                            ) : (
                              <ChevronDown className="h-3.5 w-3.5" />
                            )}
                          </button>
                          {showAlternateBatches && (
                            <div className="space-y-1.5 border-t border-slate-200/70 p-2.5">
                              {alternateBatches.map((batch) => (
                                <button
                                  key={batch.id}
                                  type="button"
                                  onClick={() => setSelectedBatchId(batch.id)}
                                  className={cn(
                                    'flex w-full items-center justify-between gap-2 rounded-lg border px-3 py-2 text-left text-xs transition-all',
                                    selectedBatchId === batch.id
                                      ? 'border-indigo-600 bg-indigo-50/50 ring-1 ring-indigo-600/20'
                                      : 'border-slate-200 bg-white hover:bg-slate-50',
                                  )}
                                >
                                  <div className="flex items-center gap-2">
                                    <span
                                      className={cn(
                                        'flex h-4 w-4 items-center justify-center rounded-full border',
                                        selectedBatchId === batch.id
                                          ? 'border-indigo-600 bg-indigo-600 text-white'
                                          : 'border-slate-300 bg-white',
                                      )}
                                    >
                                      {selectedBatchId === batch.id && (
                                        <Check className="h-2.5 w-2.5" />
                                      )}
                                    </span>
                                    <span className="font-mono font-semibold text-slate-900">
                                      {batch.batchNumber}
                                    </span>
                                    <span className="text-slate-500">
                                      {formatCurrency(batch.sellingPrice)}
                                    </span>
                                  </div>
                                  <span className="font-mono font-semibold text-slate-700">
                                    {batch.usableQuantity} available
                                  </span>
                                </button>
                              ))}
                            </div>
                          )}
                        </div>
                      ) : (
                        <div className="space-y-2">
                          {originalBatchId && (
                            <p className="text-xs text-slate-500">
                              Original batch has no available units. Select another eligible batch:
                            </p>
                          )}
                          {alternateBatches.map((batch) => (
                            <button
                              key={batch.id}
                              type="button"
                              onClick={() => setSelectedBatchId(batch.id)}
                              className={cn(
                                'flex w-full items-center justify-between gap-3 rounded-xl border px-4 py-3 text-left transition-all',
                                selectedBatchId === batch.id
                                  ? 'border-indigo-600 bg-indigo-50/50 ring-2 ring-indigo-600/15'
                                  : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50/60',
                              )}
                            >
                              <div className="flex items-center gap-2.5">
                                <span
                                  className={cn(
                                    'flex h-5 w-5 shrink-0 items-center justify-center rounded-full border',
                                    selectedBatchId === batch.id
                                      ? 'border-indigo-600 bg-indigo-600 text-white'
                                      : 'border-slate-300 bg-white',
                                  )}
                                >
                                  {selectedBatchId === batch.id && <Check className="h-3 w-3" />}
                                </span>
                                <div>
                                  <span className="font-mono text-sm font-semibold text-slate-900">
                                    {batch.batchNumber}
                                  </span>
                                  <p className="mt-0.5 text-xs text-slate-500">
                                    {formatCurrency(batch.sellingPrice)} per unit
                                  </p>
                                </div>
                              </div>
                              <span className="shrink-0 rounded-full bg-slate-100 px-2.5 py-1 font-mono text-xs font-semibold text-slate-700">
                                {batch.usableQuantity} available
                              </span>
                            </button>
                          ))}
                        </div>
                      )
                    )}

                    {/* Partial Reservation Quantity Control */}
                    {chosenBatch && maxReservable > 0 && (
                      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-indigo-100 bg-indigo-50/40 px-4 py-3">
                        <div className="text-xs">
                          <p className="font-semibold text-slate-900">
                            Reserve {reserveQuantity} of {selectedRows.length} selected unit
                            {selectedRows.length === 1 ? '' : 's'}
                          </p>
                          <p className="mt-0.5 text-slate-600">
                            {summary.awaiting - reserveQuantity > 0
                              ? `${summary.awaiting - reserveQuantity} unit${summary.awaiting - reserveQuantity === 1 ? '' : 's'} will remain pending.`
                              : 'All pending replacement units will be reserved.'}
                          </p>
                        </div>

                        {maxReservable > 1 && (
                          <div className="flex items-center gap-1.5">
                            <Button
                              type="button"
                              size="icon-sm"
                              variant="outline"
                              aria-label="Decrease reservation quantity"
                              disabled={reserveQuantity <= 1}
                              onClick={() => setReserveQuantity((q) => Math.max(1, q - 1))}
                            >
                              <Minus className="h-3.5 w-3.5" />
                            </Button>
                            <span className="w-8 text-center font-mono text-sm font-bold tabular-nums text-slate-900">
                              {reserveQuantity}
                            </span>
                            <Button
                              type="button"
                              size="icon-sm"
                              variant="outline"
                              aria-label="Increase reservation quantity"
                              disabled={reserveQuantity >= maxReservable}
                              onClick={() =>
                                setReserveQuantity((q) => Math.min(maxReservable, q + 1))
                              }
                            >
                              <Plus className="h-3.5 w-3.5" />
                            </Button>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}

            {/* Reason & Action Bar */}
            {canManageAny && (
              <div className="space-y-3 border-t border-slate-100 pt-4">
                <Textarea
                  rows={2}
                  value={remarks}
                  onChange={(e) => setRemarks(e.target.value)}
                  placeholder="Optional note for reservation; required (min 3 chars) to defer or close unfulfilled..."
                  className="resize-none text-xs"
                />

                <div className="flex flex-wrap items-center gap-2">
                  {canReserve && (
                    <Button
                      type="button"
                      size="sm"
                      disabled={
                        !selectionConsistent ||
                        !chosenBatch ||
                        reserveQuantity < 1 ||
                        mutation.isPending
                      }
                      onClick={handleReserve}
                    >
                      {mutation.isPending ? (
                        <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Package className="mr-1.5 h-3.5 w-3.5" />
                      )}
                      Reserve {reserveQuantity > 0 ? `${reserveQuantity} ` : ''}Unit
                      {reserveQuantity === 1 ? '' : 's'}
                    </Button>
                  )}

                  {canDefer && (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={
                        !selectionConsistent || remarks.trim().length < 3 || mutation.isPending
                      }
                      onClick={() => handleDeferOrClose('defer')}
                    >
                      Defer
                    </Button>
                  )}

                  {canClose && (
                    <Button
                      type="button"
                      size="sm"
                      variant="destructive"
                      disabled={
                        !selectionConsistent || remarks.trim().length < 3 || mutation.isPending
                      }
                      onClick={() => handleDeferOrClose('close')}
                    >
                      Close Unfulfilled
                    </Button>
                  )}
                </div>
              </div>
            )}
          </>
        )}
      </CardContent>
    </Card>
  );
}
