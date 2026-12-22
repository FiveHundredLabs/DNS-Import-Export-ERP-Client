import { useEffect, useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  Check,
  ChevronDown,
  ChevronUp,
  Loader2,
  Lock,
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
import { ConfirmButton } from '../../../components/ui/confirm-button';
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
                Replacement Reservation (Batch-Wise)
              </CardTitle>
              <p className="text-xs text-slate-500">
                {canReserve
                  ? 'Reserve replacement stock batch-wise. Partial reservations are allowed; unreserved quantities remain pending.'
                  : 'Read-only replacement reservation status. Authorized Sales Manager, Manager, or Director users manage batch reservations.'}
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

      <CardContent className="space-y-4 p-5">
        {isLoading && groups.length === 0 ? (
          <div className="flex items-center gap-2 py-4 text-xs text-slate-500">
            <Loader2 className="h-4 w-4 animate-spin" />
            Loading replacement groups...
          </div>
        ) : groups.length > 0 ? (
          <div className="space-y-3">
            {groups.map((group) => (
              <BatchGroupCard
                key={group.key}
                group={group}
                canReserve={canReserve}
                canDefer={canDefer}
                canClose={canClose}
                showDeliveryNoteBadge={showDeliveryNoteBadge}
                onActionSuccess={onActionSuccess}
              />
            ))}
          </div>
        ) : (
          <div className="rounded-lg border border-emerald-200 bg-emerald-50/70 px-4 py-3 text-xs font-medium text-emerald-800">
            All replacement quantities for this record have been reserved or resolved.
          </div>
        )}

        {reservedBatches.length > 0 && (
          <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50/60 p-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-semibold text-slate-800">
                <Lock className="h-3.5 w-3.5 text-slate-500" />
                <span>Already Reserved Replacement Batches (Read-Only)</span>
              </div>
              <Badge variant="outline" className="bg-white font-mono text-[11px]">
                {reservedBatches.reduce((sum, b) => sum + b.quantity, 0)} reserved
              </Badge>
            </div>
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
                    <Badge className="bg-emerald-100 text-emerald-800 border-emerald-200 text-[10px]">
                      {row.status}
                    </Badge>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

function BatchGroupCard({
  group,
  canReserve,
  canDefer,
  canClose,
  showDeliveryNoteBadge,
  onActionSuccess,
}: {
  group: BatchGroup;
  canReserve: boolean;
  canDefer: boolean;
  canClose: boolean;
  showDeliveryNoteBadge: boolean;
  onActionSuccess?: () => void | Promise<void>;
}) {
  const queryClient = useQueryClient();
  const [selectedBatchId, setSelectedBatchId] = useState('');
  const [reserveQuantity, setReserveQuantity] = useState(group.pendingQuantity);
  const [showOtherActions, setShowOtherActions] = useState(false);
  const [remarks, setRemarks] = useState('');

  const batchQuery = useQuery({
    queryKey: ['orderable-batches', group.productId],
    queryFn: ({ signal }) => productsApi.getOrderableBatches(group.productId, signal),
    enabled: canReserve,
    staleTime: 10_000,
  });

  const batchData = batchQuery.data;
  const totalProductAvailable = Math.max(0, batchData?.product.totalAvailableQuantity ?? 0);

  const availableBatches = useMemo(() => {
    if (!batchData || totalProductAvailable <= 0) return [];
    return batchData.batches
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
  }, [batchData, totalProductAvailable, group.originalBatchId]);

  const originalBatchOption = useMemo(
    () => availableBatches.find((b) => b.isOriginal) ?? null,
    [availableBatches],
  );
  const alternateBatches = useMemo(
    () => availableBatches.filter((b) => !b.isOriginal),
    [availableBatches],
  );

  // Determine which batches are selectable based on business rules:
  // - REUSABLE: same batch only
  // - DAMAGED: original batch FIRST if available; alternate batches only when original batch is exhausted
  const isReusable = group.returnCondition === 'REUSABLE';
  const mustUseOriginalFirst = Boolean(originalBatchOption && originalBatchOption.usableQuantity > 0);
  const selectableBatches = isReusable
    ? originalBatchOption
      ? [originalBatchOption]
      : []
    : mustUseOriginalFirst
      ? [originalBatchOption!]
      : alternateBatches;

  useEffect(() => {
    if (selectableBatches.length === 0) {
      setSelectedBatchId('');
      return;
    }
    if (selectedBatchId && selectableBatches.some((b) => b.id === selectedBatchId)) {
      return;
    }
    setSelectedBatchId(selectableBatches[0].id);
  }, [selectableBatches, selectedBatchId]);

  const chosenBatch = useMemo(
    () => selectableBatches.find((b) => b.id === selectedBatchId) ?? null,
    [selectableBatches, selectedBatchId],
  );

  const maxReservable = chosenBatch
    ? Math.min(group.pendingQuantity, chosenBatch.usableQuantity)
    : 0;

  useEffect(() => {
    setReserveQuantity(maxReservable > 0 ? maxReservable : 0);
  }, [maxReservable, selectedBatchId, group.pendingQuantity]);

  const mutation = useMutation({
    mutationFn: async ({
      action,
      batchId,
      quantity,
      note,
    }: {
      action: 'reserve' | 'defer' | 'close';
      batchId?: string;
      quantity?: number;
      note?: string;
    }) => {
      const basePayload = {
        productId: group.productId,
        originalBatchId: group.originalBatchId ?? undefined,
        returnCondition: group.returnCondition,
        quantity: quantity ?? group.pendingQuantity,
        remarks: note,
      };
      if (action === 'reserve') {
        return deliveryNotesApi.reserveReplacements(group.deliveryNoteId, {
          ...basePayload,
          batchId: batchId!,
        });
      }
      if (action === 'defer') {
        return deliveryNotesApi.deferReplacements(group.deliveryNoteId, basePayload);
      }
      return deliveryNotesApi.closeReplacements(group.deliveryNoteId, basePayload);
    },
    onSuccess: async (_data, vars) => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: deliveryNoteQueryKeys.all }),
        queryClient.invalidateQueries({ queryKey: orderQueryKeys.all }),
        queryClient.invalidateQueries({ queryKey: inventoryQueryKeys.all }),
        queryClient.invalidateQueries({ queryKey: ['orderable-batches', group.productId] }),
      ]);
      toast.success(
        vars.action === 'reserve'
          ? `Reserved ${vars.quantity} replacement unit${vars.quantity === 1 ? '' : 's'} for ${group.productName}.`
          : vars.action === 'defer'
            ? 'Replacement reservation deferred.'
            : 'Pending replacement obligation closed as unfulfilled.',
      );
      setRemarks('');
      setShowOtherActions(false);
      await onActionSuccess?.();
    },
    onError: (error) => {
      toast.error(extractErrorMessage(error, 'Replacement action could not be saved.'));
      void batchQuery.refetch();
    },
  });

  const handleReserve = () => {
    if (!chosenBatch || reserveQuantity < 1) return;
    void mutation.mutateAsync({
      action: 'reserve',
      batchId: chosenBatch.id,
      quantity: reserveQuantity,
      note: remarks.trim() || undefined,
    });
  };

  const handleDeferOrClose = (action: 'defer' | 'close') => {
    if (remarks.trim().length < 3) {
      toast.error('Please enter a reason (at least 3 characters).');
      return;
    }
    void mutation.mutateAsync({
      action,
      quantity: group.pendingQuantity,
      note: remarks.trim(),
    });
  };

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-2xs space-y-3">
      {/* Group Header */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <Package className="h-4 w-4 text-slate-500" />
            <span className="text-sm font-bold text-slate-900">{group.productName}</span>
            {group.sku && (
              <span className="font-mono text-xs text-slate-500">{group.sku}</span>
            )}
            <Badge
              className={cn(
                'text-[10px] font-semibold',
                isReusable
                  ? 'bg-sky-100 text-sky-800 border-sky-200'
                  : 'bg-rose-100 text-rose-800 border-rose-200',
              )}
            >
              {isReusable ? 'Reusable Return' : 'Damaged Return'}
            </Badge>
            {showDeliveryNoteBadge && group.deliveryNoteNumber && (
              <Badge variant="outline" className="font-mono text-[10px] text-indigo-700 border-indigo-200 bg-indigo-50">
                {group.deliveryNoteNumber}
              </Badge>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-3 text-xs text-slate-600">
            <span>
              Original Batch:{' '}
              <span className="font-mono font-semibold text-slate-800">
                {group.originalBatchNumber ?? 'N/A'}
              </span>
            </span>
            {group.reasons.length > 0 && (
              <span className="text-slate-500">
                Reason: <span className="text-slate-700">{group.reasons.join('; ')}</span>
              </span>
            )}
          </div>
        </div>

        <Badge className="bg-amber-100 text-amber-900 border-amber-300 font-mono text-xs px-2.5 py-1">
          Pending: {group.pendingQuantity}
        </Badge>
      </div>

      {!canReserve ? (
        <div className="rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs text-slate-600">
          {group.pendingQuantity} replacement unit{group.pendingQuantity === 1 ? '' : 's'} awaiting batch reservation by Sales Manager, Manager, or Director.
        </div>
      ) : batchQuery.isPending ? (
        <div className="flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-3 text-xs text-slate-500">
          <Loader2 className="h-4 w-4 animate-spin" />
          Checking batch availability for {group.productName}...
        </div>
      ) : batchQuery.isError ? (
        <div className="flex items-center justify-between gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-700">
          <span>Could not load eligible batches.</span>
          <Button size="sm" variant="outline" onClick={() => void batchQuery.refetch()}>
            Retry
          </Button>
        </div>
      ) : isReusable ? (
        // Case A: Reusable Return — ask whether to reserve from the same batch
        originalBatchOption ? (
          <div className="space-y-3 rounded-lg border border-sky-200 bg-sky-50/50 p-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-xs text-sky-950">
                <p className="font-semibold">
                  Reserve replacement stock from the same batch ({originalBatchOption.batchNumber})?
                </p>
                <p className="text-sky-800 mt-0.5">
                  {originalBatchOption.usableQuantity} available · {formatCurrency(originalBatchOption.sellingPrice)}/unit
                </p>
              </div>
              <div className="flex items-center gap-2">
                <QuantityStepper
                  value={reserveQuantity}
                  max={maxReservable}
                  onChange={setReserveQuantity}
                />
                <ConfirmButton
                  size="sm"
                  disabled={mutation.isPending || reserveQuantity < 1}
                  confirmTitle="Confirm Same-Batch Replacement Reservation?"
                  confirmMessage={`Reserve ${reserveQuantity} replacement unit(s) of ${group.productName} from batch ${originalBatchOption.batchNumber}?`}
                  confirmText="Yes, Reserve Stock"
                  onConfirm={handleReserve}
                  className="bg-sky-700 hover:bg-sky-800 text-white"
                >
                  {mutation.isPending ? (
                    <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Check className="mr-1.5 h-3.5 w-3.5" />
                  )}
                  Reserve {reserveQuantity} from Same Batch
                </ConfirmButton>
              </div>
            </div>
          </div>
        ) : (
          <div className="rounded-lg border border-amber-200 bg-amber-50/70 px-3.5 py-2.5 text-xs text-amber-900">
            Original batch <strong>{group.originalBatchNumber ?? 'N/A'}</strong> currently has 0 available units. This reusable replacement stays in Pending Reservation.
          </div>
        )
      ) : mustUseOriginalFirst ? (
        // Case B: Damaged Return — Original Batch has available stock (must reserve first)
        <div className="space-y-2.5 rounded-lg border border-emerald-200 bg-emerald-50/50 p-3.5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="text-xs text-emerald-950">
              <div className="flex items-center gap-1.5 font-semibold">
                <Sparkles className="h-3.5 w-3.5 text-emerald-700" />
                <span>Original Batch Priority: {originalBatchOption!.batchNumber}</span>
              </div>
              <p className="mt-0.5 text-emerald-800">
                {originalBatchOption!.usableQuantity} available · {formatCurrency(originalBatchOption!.sellingPrice)}/unit
                {originalBatchOption!.usableQuantity < group.pendingQuantity && (
                  <span className="ml-1 font-medium">
                    (Reserve these {originalBatchOption!.usableQuantity} unit(s) first; remaining{' '}
                    {group.pendingQuantity - originalBatchOption!.usableQuantity} can then use another batch.)
                  </span>
                )}
              </p>
            </div>
            <div className="flex items-center gap-2">
              <QuantityStepper
                value={reserveQuantity}
                max={maxReservable}
                onChange={setReserveQuantity}
              />
              <ConfirmButton
                size="sm"
                disabled={mutation.isPending || reserveQuantity < 1}
                confirmTitle="Confirm Original-Batch Replacement Reservation?"
                confirmMessage={`Reserve ${reserveQuantity} replacement unit(s) of ${group.productName} from original batch ${originalBatchOption!.batchNumber}?`}
                confirmText="Yes, Reserve Stock"
                onConfirm={handleReserve}
                className="bg-emerald-700 hover:bg-emerald-800 text-white"
              >
                {mutation.isPending ? (
                  <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Check className="mr-1.5 h-3.5 w-3.5" />
                )}
                Reserve {reserveQuantity} from Original Batch
              </ConfirmButton>
            </div>
          </div>
        </div>
      ) : alternateBatches.length > 0 ? (
        // Case C: Damaged Return — Original Batch has 0 stock, offer other eligible batches
        <div className="space-y-3 rounded-lg border border-amber-200 bg-amber-50/40 p-3.5">
          <div className="text-xs text-amber-950">
            <p className="font-semibold">
              Original batch {group.originalBatchNumber ?? ''} has 0 available units.
            </p>
            <p className="text-amber-800 mt-0.5">
              Select another eligible batch to reserve all or part of the {group.pendingQuantity} pending unit(s):
            </p>
          </div>

          <div className="grid gap-2 sm:grid-cols-2">
            {alternateBatches.map((batch) => {
              const active = selectedBatchId === batch.id;
              return (
                <button
                  key={batch.id}
                  type="button"
                  onClick={() => setSelectedBatchId(batch.id)}
                  className={cn(
                    'flex items-center justify-between rounded-lg border px-3 py-2 text-left text-xs transition-colors cursor-pointer',
                    active
                      ? 'border-indigo-500 bg-indigo-50/80 ring-1 ring-indigo-500/30'
                      : 'border-slate-200 bg-white hover:border-slate-300',
                  )}
                >
                  <div>
                    <div className="font-mono font-semibold text-slate-900">{batch.batchNumber}</div>
                    <div className="text-[11px] text-slate-500">
                      {formatCurrency(batch.sellingPrice)}/unit
                    </div>
                  </div>
                  <Badge className="bg-slate-100 text-slate-800 border-slate-200 font-mono text-[11px]">
                    {batch.usableQuantity} avail
                  </Badge>
                </button>
              );
            })}
          </div>

          {chosenBatch && (
            <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
              <QuantityStepper
                value={reserveQuantity}
                max={maxReservable}
                onChange={setReserveQuantity}
              />
              <ConfirmButton
                size="sm"
                disabled={mutation.isPending || reserveQuantity < 1}
                confirmTitle="Confirm Alternative-Batch Replacement Reservation?"
                confirmMessage={`Reserve ${reserveQuantity} replacement unit(s) of ${group.productName} from batch ${chosenBatch.batchNumber}?`}
                confirmText="Yes, Reserve Stock"
                onConfirm={handleReserve}
                className="bg-indigo-600 hover:bg-indigo-700 text-white"
              >
                {mutation.isPending ? (
                  <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Check className="mr-1.5 h-3.5 w-3.5" />
                )}
                Reserve {reserveQuantity} from {chosenBatch.batchNumber}
              </ConfirmButton>
            </div>
          )}
        </div>
      ) : (
        // Case D: No available stock in any batch
        <div className="flex items-start gap-2.5 rounded-lg border border-rose-200 bg-rose-50/70 px-3.5 py-2.5 text-xs text-rose-900">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
          <div>
            <p className="font-semibold">No replacement stock is currently available in any batch.</p>
            <p className="text-rose-700 mt-0.5">
              These {group.pendingQuantity} unit(s) remain in Pending Reservation until stock is replenished or the order is closed.
            </p>
          </div>
        </div>
      )}

      {/* Optional Defer / Close controls */}
      {(canDefer || canClose) && (
        <div className="pt-1">
          <button
            type="button"
            onClick={() => setShowOtherActions((prev) => !prev)}
            className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-500 hover:text-slate-800 cursor-pointer"
          >
            {showOtherActions ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
            Defer or close pending replacement
          </button>

          {showOtherActions && (
            <div className="mt-2 space-y-2 rounded-lg border border-slate-200 bg-slate-50/70 p-3">
              <Textarea
                rows={2}
                value={remarks}
                onChange={(e) => setRemarks(e.target.value)}
                placeholder="Reason for deferring or closing unfulfilled replacement (min 3 chars)..."
                className="bg-white text-xs"
              />
              <div className="flex flex-wrap justify-end gap-2">
                {canDefer && (
                  <ConfirmButton
                    size="sm"
                    variant="outline"
                    disabled={mutation.isPending || remarks.trim().length < 3}
                    confirmTitle="Confirm Deferral?"
                    confirmMessage={`Defer replacement reservation for ${group.pendingQuantity} unit(s) of ${group.productName}? They will remain in Pending Reservation.`}
                    confirmText="Yes, Defer"
                    onConfirm={() => handleDeferOrClose('defer')}
                  >
                    Defer (Keep Pending)
                  </ConfirmButton>
                )}
                {canClose && (
                  <ConfirmButton
                    size="sm"
                    variant="destructive"
                    disabled={mutation.isPending || remarks.trim().length < 3}
                    confirmTitle="Close Pending Replacement as Unfulfilled?"
                    confirmMessage={`Permanently close ${group.pendingQuantity} unreserved replacement obligation(s) for ${group.productName} as unfulfilled? This cannot be undone.`}
                    confirmText="Yes, Close Unfulfilled"
                    confirmVariant="destructive"
                    onConfirm={() => handleDeferOrClose('close')}
                  >
                    Close Unfulfilled
                  </ConfirmButton>
                )}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function QuantityStepper({
  value,
  max,
  onChange,
}: {
  value: number;
  max: number;
  onChange: (next: number) => void;
}) {
  return (
    <div className="inline-flex items-center rounded-md border border-slate-200 bg-white">
      <button
        type="button"
        disabled={value <= 1}
        onClick={() => onChange(Math.max(1, value - 1))}
        className="px-2 py-1 text-slate-600 hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
        aria-label="Decrease quantity"
      >
        <Minus className="h-3.5 w-3.5" />
      </button>
      <span className="min-w-[2.25rem] text-center font-mono text-xs font-bold text-slate-900">
        {value}
      </span>
      <button
        type="button"
        disabled={value >= max}
        onClick={() => onChange(Math.min(max, value + 1))}
        className="px-2 py-1 text-slate-600 hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
        aria-label="Increase quantity"
      >
        <Plus className="h-3.5 w-3.5" />
      </button>
    </div>
  );
}
