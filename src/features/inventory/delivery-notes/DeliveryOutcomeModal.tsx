import { FormEvent, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  Barcode,
  Check,
  CheckCircle2,
  Edit3,
  Loader2,
  Package,
  RotateCcw,
  ScanLine,
  Search,
  Trash2,
} from 'lucide-react';
import { toast } from 'sonner';
import {
  Dialog,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '../../../components/ui/dialog';
import { Badge } from '../../../components/ui/badge';
import { Button } from '../../../components/ui/button';
import { ConfirmButton } from '../../../components/ui/confirm-button';
import { Input } from '../../../components/ui/input';
import { Textarea } from '../../../components/ui/textarea';
import { cn } from '../../../utils/cn';
import { deliveryNotesApi } from '../../../api/delivery-notes/delivery-notes.api';
import { extractErrorMessage } from '../../../api/client';
import type {
  DeliveryNoteApi,
  DeliveryNoteUnitApi,
  SubmitDeliveryOutcomeRequest,
  UnitReturnCondition,
} from '../../../api/delivery-notes/delivery-notes.types';

const REJECTION_REASON_PRESETS = [
  'Damaged in transit',
  'Defective product',
  'Packaging damaged',
  'Customer refused',
  'Wrong item delivered',
] as const;

export interface PendingProductLine {
  key: string;
  productId: string;
  orderProductId: string | null;
  name: string;
  sku?: string;
  batch?: string | null;
  pending: number;
}

export interface RejectedUnitDraft {
  unitId: string;
  barcode: string;
  productName: string;
  sku: string;
  batchNumber: string | null;
  groupKey: string;
  condition: UnitReturnCondition;
  reason: string;
}

interface IdentifiedUnit {
  unitId: string;
  barcode: string;
  productName: string;
  sku: string;
  batchNumber: string | null;
  groupKey: string;
}

export interface DeliveryOutcomeModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  note: DeliveryNoteApi;
  products: PendingProductLine[];
  totalPending: number;
  role?: string;
  isSubmitting: boolean;
  onSubmitOutcome: (payload: SubmitDeliveryOutcomeRequest) => Promise<void>;
  resolveBatchNumber: (unit: DeliveryNoteUnitApi) => string | null;
}

export function DeliveryOutcomeModal({
  open,
  onOpenChange,
  note,
  products,
  totalPending,
  role,
  isSubmitting,
  onSubmitOutcome,
  resolveBatchNumber,
}: DeliveryOutcomeModalProps) {
  const [confirmAllStep, setConfirmAllStep] = useState(false);
  const [scanValue, setScanValue] = useState('');
  const [scanning, setScanning] = useState(false);
  const [scanError, setScanError] = useState<string | null>(null);

  // Active unit being classified or edited
  const [activeUnit, setActiveUnit] = useState<IdentifiedUnit | null>(null);
  const [editingUnitId, setEditingUnitId] = useState<string | null>(null);
  const [selectedCondition, setSelectedCondition] = useState<UnitReturnCondition | null>(null);
  const [selectedPreset, setSelectedPreset] = useState<string>('');
  const [customReason, setCustomReason] = useState('');
  const [classifyError, setClassifyError] = useState<string | null>(null);

  // Collected rejected units & remarks
  const [rejectedUnits, setRejectedUnits] = useState<RejectedUnitDraft[]>([]);
  const [remarks, setRemarks] = useState('');

  // Optional quick lookup list (helpful if a physical barcode sticker is torn/unreadable)
  const [browseOpen, setBrowseOpen] = useState(false);
  const [browseSearch, setBrowseSearch] = useState('');
  const [browseUnits, setBrowseUnits] = useState<DeliveryNoteUnitApi[]>([]);
  const [browseLoading, setBrowseLoading] = useState(false);

  const scanInputRef = useRef<HTMLInputElement | null>(null);

  // Reset modal state cleanly each time it opens
  useEffect(() => {
    if (!open) return;
    setConfirmAllStep(false);
    setScanValue('');
    setScanError(null);
    setActiveUnit(null);
    setEditingUnitId(null);
    setSelectedCondition(null);
    setSelectedPreset('');
    setCustomReason('');
    setClassifyError(null);
    setRejectedUnits([]);
    setRemarks('');
    setBrowseOpen(false);
    setBrowseSearch('');
    setBrowseUnits([]);
  }, [open, note.id]);

  // Fetch pending units when the optional "Pick from list" helper is expanded
  useEffect(() => {
    if (!open || !browseOpen) return;
    let active = true;
    setBrowseLoading(true);
    deliveryNotesApi
      .units(note.id, {
        page: 1,
        limit: 25,
        status: 'DISPATCHED',
        search: browseSearch.trim() || undefined,
      })
      .then((res) => {
        if (active) setBrowseUnits(res.data ?? []);
      })
      .catch(() => {
        if (active) setBrowseUnits([]);
      })
      .finally(() => {
        if (active) setBrowseLoading(false);
      });
    return () => {
      active = false;
    };
  }, [open, browseOpen, browseSearch, note.id]);

  const rejectedIds = useMemo(
    () => new Set(rejectedUnits.map((item) => item.unitId)),
    [rejectedUnits],
  );

  const damagedCount = useMemo(
    () => rejectedUnits.filter((item) => item.condition === 'DAMAGED').length,
    [rejectedUnits],
  );
  const reusableCount = useMemo(
    () => rejectedUnits.filter((item) => item.condition === 'REUSABLE').length,
    [rejectedUnits],
  );
  const willDeliverCount = Math.max(0, totalPending - rejectedUnits.length);

  const focusScanner = () => {
    setTimeout(() => {
      scanInputRef.current?.focus();
    }, 30);
  };

  const startClassifyingUnit = (row: DeliveryNoteUnitApi) => {
    const existing = rejectedUnits.find((item) => item.unitId === row.unitId);
    if (existing) {
      beginEditRejected(existing);
      return;
    }
    setScanError(null);
    setClassifyError(null);
    setEditingUnitId(null);
    setActiveUnit({
      unitId: row.unitId,
      barcode: row.unit.barcode,
      productName: row.unit.product.name,
      sku: row.unit.product.sku,
      batchNumber: resolveBatchNumber(row),
      groupKey: row.orderProductId ?? row.unit.product.id,
    });
    setSelectedCondition(null);
    setSelectedPreset('');
    setCustomReason('');
    setBrowseOpen(false);
  };

  const beginEditRejected = (draft: RejectedUnitDraft) => {
    setConfirmAllStep(false);
    setScanError(null);
    setClassifyError(null);
    setEditingUnitId(draft.unitId);
    setActiveUnit({
      unitId: draft.unitId,
      barcode: draft.barcode,
      productName: draft.productName,
      sku: draft.sku,
      batchNumber: draft.batchNumber,
      groupKey: draft.groupKey,
    });
    setSelectedCondition(draft.condition);
    const matchesPreset = (REJECTION_REASON_PRESETS as readonly string[]).includes(draft.reason);
    if (matchesPreset) {
      setSelectedPreset(draft.reason);
      setCustomReason('');
    } else {
      setSelectedPreset('OTHER');
      setCustomReason(draft.reason);
    }
  };

  const handleScanBarcode = async (event?: FormEvent) => {
    event?.preventDefault();
    const raw = scanValue.trim();
    if (!raw) {
      setScanError('Scan or enter a unit barcode to identify it.');
      focusScanner();
      return;
    }

    const alreadyAdded = rejectedUnits.find(
      (item) => item.barcode.toLowerCase() === raw.toLowerCase(),
    );
    if (alreadyAdded) {
      setScanError(`Barcode ${alreadyAdded.barcode} is already marked as rejected. Use Edit below to change it.`);
      setScanValue('');
      focusScanner();
      return;
    }

    setScanning(true);
    setScanError(null);
    try {
      const result = await deliveryNotesApi.units(note.id, {
        page: 1,
        limit: 25,
        search: raw,
      });
      const exact = result.data.find(
        (row) => row.unit.barcode.toLowerCase() === raw.toLowerCase(),
      );
      const match = exact ?? (result.data.length === 1 ? result.data[0] : undefined);

      if (!match) {
        setScanError(
          `Barcode "${raw}" does not belong to Delivery Note ${note.deliveryNoteNumber}.`,
        );
        return;
      }

      if (match.status !== 'DISPATCHED') {
        setScanError(
          `Barcode ${match.unit.barcode} is already recorded as ${match.status.toLowerCase()}.`,
        );
        return;
      }

      setScanValue('');
      startClassifyingUnit(match);
    } catch (error) {
      setScanError(extractErrorMessage(error, 'Unable to look up barcode on this Delivery Note.'));
    } finally {
      setScanning(false);
    }
  };

  const resolvedReason =
    selectedPreset === 'OTHER' ? customReason.trim() : selectedPreset.trim();

  const handleSaveClassifiedUnit = () => {
    if (!activeUnit) return;
    if (!selectedCondition) {
      setClassifyError('Select whether the returned unit is Damaged or Reusable.');
      return;
    }
    if (!resolvedReason) {
      setClassifyError('Select or enter a rejection reason.');
      return;
    }

    const nextDraft: RejectedUnitDraft = {
      ...activeUnit,
      condition: selectedCondition,
      reason: resolvedReason,
    };

    setRejectedUnits((current) => {
      if (editingUnitId) {
        return current.map((item) => (item.unitId === editingUnitId ? nextDraft : item));
      }
      return [nextDraft, ...current];
    });

    toast.success(
      editingUnitId
        ? `Updated ${nextDraft.barcode}.`
        : `Marked ${nextDraft.barcode} as ${nextDraft.condition === 'DAMAGED' ? 'Damaged' : 'Reusable'}.`,
    );

    setActiveUnit(null);
    setEditingUnitId(null);
    setSelectedCondition(null);
    setSelectedPreset('');
    setCustomReason('');
    setClassifyError(null);
    focusScanner();
  };

  const handleRemoveRejected = (unitId: string) => {
    setRejectedUnits((current) => current.filter((item) => item.unitId !== unitId));
    if (editingUnitId === unitId) {
      setActiveUnit(null);
      setEditingUnitId(null);
    }
  };

  const handleConfirmAllDelivered = async () => {
    const outcomeGroups = products
      .map((row) => ({
        orderProductId: row.orderProductId,
        productId: row.productId,
        deliveredQuantity: row.pending,
      }))
      .filter((group) => group.deliveredQuantity > 0);

    await onSubmitOutcome({
      outcomeGroups,
      deliveredUnitIds: [],
      returnedUnits: [],
      remarks: remarks.trim() || undefined,
    });
  };

  const handleSubmitWithRejections = async () => {
    if (activeUnit) {
      toast.error('Finish adding or cancel the currently scanned unit before saving.');
      return;
    }

    const rejectedByGroup = new Map<string, number>();
    for (const item of rejectedUnits) {
      rejectedByGroup.set(item.groupKey, (rejectedByGroup.get(item.groupKey) ?? 0) + 1);
    }

    const outcomeGroups = products
      .map((row) => ({
        orderProductId: row.orderProductId,
        productId: row.productId,
        deliveredQuantity: Math.max(0, row.pending - (rejectedByGroup.get(row.key) ?? 0)),
      }))
      .filter((group) => group.deliveredQuantity > 0);

    const returnedUnits = rejectedUnits.map((item) => ({
      unitId: item.unitId,
      condition: item.condition,
      reason: item.reason,
    }));

    await onSubmitOutcome({
      outcomeGroups,
      deliveredUnitIds: [],
      returnedUnits,
      remarks: remarks.trim() || undefined,
    });
  };

  const needsStockManagerApproval =
    role === 'STOCK_KEEPER' &&
    (rejectedUnits.length > 0 || note.status === 'REJECTION_DECLINED');

  return (
    <Dialog
      open={open}
      onOpenChange={(nextOpen) => {
        if (!isSubmitting) onOpenChange(nextOpen);
      }}
      className="max-w-2xl"
    >
      <DialogHeader className="mb-3">
        <DialogTitle className="flex items-center gap-2 text-base font-bold text-slate-900">
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600">
            <ScanLine className="h-4 w-4" />
          </span>
          <span>
            {confirmAllStep ? 'Confirm All Units as Delivered' : 'Record Delivery Outcome'}
          </span>
        </DialogTitle>
        <DialogDescription className="text-xs text-slate-500">
          <span className="font-mono font-semibold text-slate-700">{note.deliveryNoteNumber}</span>
          {' · '}
          {note.order?.customer?.companyName ?? 'Customer'} ·{' '}
          <span className="font-semibold text-slate-700">
            {totalPending} pending unit{totalPending === 1 ? '' : 's'}
          </span>
        </DialogDescription>
      </DialogHeader>

      {confirmAllStep ? (
        /* SECOND CONFIRMATION STEP FOR "CONFIRM ALL AS DELIVERED" */
        <div className="space-y-4">
          <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-4">
            <div className="flex items-start gap-3">
              <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-emerald-100 text-emerald-700">
                <CheckCircle2 className="h-5 w-5" />
              </span>
              <div className="space-y-1 text-sm">
                <p className="font-semibold text-emerald-950">
                  Mark all {totalPending} dispatched unit{totalPending === 1 ? '' : 's'} as delivered?
                </p>
                <p className="text-xs leading-relaxed text-emerald-800">
                  Every pending unit on{' '}
                  <span className="font-mono font-semibold">{note.deliveryNoteNumber}</span> will be
                  confirmed as accepted by the customer with zero returns or rejections.
                </p>
              </div>
            </div>

            {products.length > 0 && (
              <div className="mt-3 divide-y divide-emerald-200/60 rounded-lg border border-emerald-200/70 bg-white/90 text-xs">
                {products.map((product) => (
                  <div
                    key={product.key}
                    className="flex items-center justify-between gap-2 px-3 py-2"
                  >
                    <div className="min-w-0">
                      <span className="font-semibold text-slate-800">{product.name}</span>
                      {(product.batch || product.sku) && (
                        <span className="ml-2 font-mono text-[11px] text-slate-500">
                          {product.batch || product.sku}
                        </span>
                      )}
                    </div>
                    <span className="shrink-0 font-mono font-semibold text-emerald-700 tabular-nums">
                      {product.pending} unit{product.pending === 1 ? '' : 's'}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          <label className="block space-y-1.5 text-xs font-semibold text-slate-700">
            <span>Handover remarks (optional)</span>
            <Textarea
              rows={2}
              value={remarks}
              onChange={(event) => setRemarks(event.target.value)}
              placeholder="Optional delivery handover notes..."
              className="text-sm"
            />
          </label>

          <DialogFooter className="gap-2 pt-1">
            <Button
              type="button"
              variant="outline"
              disabled={isSubmitting}
              onClick={() => setConfirmAllStep(false)}
            >
              <ArrowLeft className="mr-1.5 h-4 w-4" />
              Back
            </Button>
            <Button
              type="button"
              disabled={isSubmitting}
              onClick={() => void handleConfirmAllDelivered()}
              className="bg-emerald-600 text-white hover:bg-emerald-700"
            >
              {isSubmitting ? (
                <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />
              ) : (
                <CheckCircle2 className="mr-1.5 h-4 w-4" />
              )}
              {isSubmitting
                ? 'Confirming...'
                : `Yes, Confirm All ${totalPending} Delivered`}
            </Button>
          </DialogFooter>
        </div>
      ) : (
        /* MAIN DELIVERY OUTCOME WORKFLOW */
        <div className="space-y-4">
          {/* Live Compact Outcome Summary Bar */}
          <div className="grid grid-cols-3 gap-2 rounded-xl border border-slate-200/85 bg-slate-50/80 p-2.5 text-center">
            <div className="rounded-lg bg-white px-2.5 py-1.5 shadow-2xs ring-1 ring-slate-200/60">
              <p className="text-[10.5px] font-semibold uppercase tracking-wide text-slate-500">
                Dispatched
              </p>
              <p className="font-mono text-lg font-bold tabular-nums text-slate-900">
                {totalPending}
              </p>
            </div>
            <div className="rounded-lg bg-emerald-50/80 px-2.5 py-1.5 ring-1 ring-emerald-200/70">
              <p className="text-[10.5px] font-semibold uppercase tracking-wide text-emerald-700">
                Will Deliver
              </p>
              <p className="font-mono text-lg font-bold tabular-nums text-emerald-900">
                {willDeliverCount}
              </p>
            </div>
            <div className="rounded-lg bg-amber-50/80 px-2.5 py-1.5 ring-1 ring-amber-200/70">
              <p className="text-[10.5px] font-semibold uppercase tracking-wide text-amber-800">
                Rejected
              </p>
              <p className="font-mono text-lg font-bold tabular-nums text-amber-950">
                {rejectedUnits.length}
              </p>
            </div>
          </div>

          {/* Option A: Confirm All as Delivered (Prominent Fast Path when 0 rejections) */}
          {rejectedUnits.length === 0 && !activeUnit && (
            <div className="flex flex-col gap-3 rounded-xl border border-emerald-200/90 bg-emerald-50/50 p-3.5 sm:flex-row sm:items-center sm:justify-between">
              <div className="min-w-0">
                <p className="text-sm font-semibold text-emerald-950">
                  All units accepted by the customer?
                </p>
                <p className="mt-0.5 text-xs text-emerald-800/90">
                  Confirm all {totalPending} unit{totalPending === 1 ? '' : 's'} as delivered in one
                  step.
                </p>
              </div>
              <Button
                type="button"
                disabled={isSubmitting || totalPending === 0}
                onClick={() => setConfirmAllStep(true)}
                className="shrink-0 bg-emerald-600 text-white hover:bg-emerald-700"
              >
                <CheckCircle2 className="mr-1.5 h-4 w-4" />
                Confirm All as Delivered
              </Button>
            </div>
          )}

          {/* Option B: Scan Rejected / Returned Units */}
          <div className="space-y-3 rounded-xl border border-slate-200/90 bg-white p-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-semibold text-slate-900">
                  Mark Rejected / Returned Units
                </h3>
                <p className="text-xs text-slate-500">
                  Scan only rejected barcodes. All other dispatched units will be marked delivered.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setBrowseOpen((prev) => !prev)}
                className="text-xs font-semibold text-indigo-600 hover:text-indigo-700 hover:underline cursor-pointer"
              >
                {browseOpen ? 'Hide unit picker' : 'Barcode unreadable? Pick from list'}
              </button>
            </div>

            {/* Scanner Input Form */}
            <form onSubmit={(e) => void handleScanBarcode(e)} className="flex gap-2">
              <div className="relative flex-1">
                <Barcode className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-indigo-500" />
                <Input
                  ref={scanInputRef}
                  value={scanValue}
                  onChange={(event) => {
                    setScanValue(event.target.value);
                    if (scanError) setScanError(null);
                  }}
                  placeholder="Scan or enter rejected unit barcode..."
                  aria-label="Scan rejected unit barcode"
                  className="h-10 pl-9 font-mono text-sm"
                  autoFocus
                />
              </div>
              <Button type="submit" disabled={scanning || !scanValue.trim()} className="h-10 px-4">
                {scanning ? (
                  <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />
                ) : (
                  <ScanLine className="mr-1.5 h-4 w-4" />
                )}
                Identify
              </Button>
            </form>

            {scanError && (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800"
              >
                <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-rose-600" />
                <span>{scanError}</span>
              </div>
            )}

            {/* Secondary Unreadable Barcode Picker */}
            {browseOpen && (
              <div className="space-y-2 rounded-lg border border-slate-200 bg-slate-50/70 p-2.5">
                <div className="relative">
                  <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                  <Input
                    value={browseSearch}
                    onChange={(event) => setBrowseSearch(event.target.value)}
                    placeholder="Filter pending barcodes..."
                    aria-label="Filter pending barcodes"
                    className="h-8 bg-white pl-8 text-xs"
                  />
                </div>
                {browseLoading ? (
                  <p className="py-3 text-center text-xs text-slate-500">Loading pending units...</p>
                ) : browseUnits.length === 0 ? (
                  <p className="py-3 text-center text-xs text-slate-500">
                    No matching pending units found.
                  </p>
                ) : (
                  <div className="max-h-36 divide-y divide-slate-200/70 overflow-y-auto rounded-md border border-slate-200 bg-white">
                    {browseUnits.map((row) => {
                      const isAdded = rejectedIds.has(row.unitId);
                      const batchLabel = resolveBatchNumber(row);
                      return (
                        <button
                          key={row.id}
                          type="button"
                          onClick={() => startClassifyingUnit(row)}
                          className="flex w-full items-center justify-between gap-2 px-2.5 py-1.5 text-left text-xs hover:bg-slate-50 cursor-pointer"
                        >
                          <div className="min-w-0">
                            <span className="font-mono font-semibold text-slate-900">
                              {row.unit.barcode}
                            </span>
                            <span className="ml-2 text-slate-600">{row.unit.product.name}</span>
                            {batchLabel && (
                              <span className="ml-1.5 font-mono text-[10.5px] text-slate-400">
                                ({batchLabel})
                              </span>
                            )}
                          </div>
                          <span
                            className={cn(
                              'shrink-0 text-[11px] font-semibold',
                              isAdded ? 'text-amber-700' : 'text-indigo-600',
                            )}
                          >
                            {isAdded ? 'Edit' : 'Select'}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {/* Active Scanned Unit Classification Panel */}
            {activeUnit && (
              <div className="space-y-3 rounded-xl border border-indigo-200 bg-indigo-50/40 p-3.5">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="inline-flex items-center gap-1 rounded bg-indigo-100 px-2 py-0.5 font-mono text-xs font-bold text-indigo-900">
                        <Barcode className="h-3.5 w-3.5" />
                        {activeUnit.barcode}
                      </span>
                      {activeUnit.batchNumber && (
                        <span className="font-mono text-[11px] text-slate-500">
                          Batch: {activeUnit.batchNumber}
                        </span>
                      )}
                    </div>
                    <p className="mt-1 text-xs font-semibold text-slate-900">
                      {activeUnit.productName}{' '}
                      <span className="font-mono font-normal text-slate-500">
                        ({activeUnit.sku})
                      </span>
                    </p>
                  </div>
                  <Badge variant="info" className="text-[10.5px]">
                    {editingUnitId ? 'Editing Unit' : 'Unit Identified'}
                  </Badge>
                </div>

                {/* Condition Selector */}
                <div className="space-y-1.5">
                  <p className="text-xs font-semibold text-slate-700">
                    Return Condition <span className="text-rose-600">*</span>
                  </p>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      aria-pressed={selectedCondition === 'DAMAGED'}
                      onClick={() => {
                        setSelectedCondition('DAMAGED');
                        setClassifyError(null);
                      }}
                      className={cn(
                        'flex items-center justify-center gap-2 rounded-lg border px-3 py-2 text-xs font-semibold transition-all cursor-pointer',
                        selectedCondition === 'DAMAGED'
                          ? 'border-rose-500 bg-rose-50 text-rose-800 ring-2 ring-rose-500/20'
                          : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300',
                      )}
                    >
                      <AlertTriangle className="h-4 w-4 text-rose-600" />
                      <span>Damaged</span>
                    </button>
                    <button
                      type="button"
                      aria-pressed={selectedCondition === 'REUSABLE'}
                      onClick={() => {
                        setSelectedCondition('REUSABLE');
                        setClassifyError(null);
                      }}
                      className={cn(
                        'flex items-center justify-center gap-2 rounded-lg border px-3 py-2 text-xs font-semibold transition-all cursor-pointer',
                        selectedCondition === 'REUSABLE'
                          ? 'border-amber-500 bg-amber-50 text-amber-900 ring-2 ring-amber-500/20'
                          : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300',
                      )}
                    >
                      <RotateCcw className="h-4 w-4 text-amber-600" />
                      <span>Reusable</span>
                    </button>
                  </div>
                </div>

                {/* Required Rejection Reason */}
                <div className="space-y-1.5">
                  <p className="text-xs font-semibold text-slate-700">
                    Rejection Reason <span className="text-rose-600">*</span>
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {REJECTION_REASON_PRESETS.map((preset) => (
                      <button
                        key={preset}
                        type="button"
                        aria-pressed={selectedPreset === preset}
                        onClick={() => {
                          setSelectedPreset(preset);
                          setClassifyError(null);
                        }}
                        className={cn(
                          'rounded-full border px-2.5 py-1 text-[11px] font-medium transition-colors cursor-pointer',
                          selectedPreset === preset
                            ? 'border-indigo-600 bg-indigo-600 text-white'
                            : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300',
                        )}
                      >
                        {preset}
                      </button>
                    ))}
                    <button
                      type="button"
                      aria-pressed={selectedPreset === 'OTHER'}
                      onClick={() => {
                        setSelectedPreset('OTHER');
                        setClassifyError(null);
                      }}
                      className={cn(
                        'rounded-full border px-2.5 py-1 text-[11px] font-medium transition-colors cursor-pointer',
                        selectedPreset === 'OTHER'
                          ? 'border-indigo-600 bg-indigo-600 text-white'
                          : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300',
                      )}
                    >
                      Other
                    </button>
                  </div>

                  {selectedPreset === 'OTHER' && (
                    <Input
                      value={customReason}
                      onChange={(event) => {
                        setCustomReason(event.target.value);
                        if (classifyError) setClassifyError(null);
                      }}
                      placeholder="Specify rejection reason..."
                      aria-label="Custom rejection reason"
                      className="h-9 bg-white text-xs"
                    />
                  )}
                </div>

                {classifyError && (
                  <p role="alert" className="text-xs font-medium text-rose-700">
                    {classifyError}
                  </p>
                )}

                <div className="flex justify-end gap-2 pt-1">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      setActiveUnit(null);
                      setEditingUnitId(null);
                      setClassifyError(null);
                      focusScanner();
                    }}
                  >
                    Cancel
                  </Button>
                  <Button type="button" size="sm" onClick={handleSaveClassifiedUnit}>
                    <Check className="mr-1.5 h-3.5 w-3.5" />
                    {editingUnitId ? 'Update Unit' : 'Add Rejected Unit'}
                  </Button>
                </div>
              </div>
            )}
          </div>

          {/* Compact Summary List of Marked Rejected Units */}
          {rejectedUnits.length > 0 && (
            <div className="space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h4 className="text-xs font-bold uppercase tracking-wide text-slate-700">
                  Marked Rejected Units ({rejectedUnits.length})
                </h4>
                <div className="flex items-center gap-2 text-[11px] font-medium">
                  {damagedCount > 0 && (
                    <span className="rounded-full bg-rose-50 px-2 py-0.5 text-rose-700 ring-1 ring-rose-200">
                      {damagedCount} Damaged
                    </span>
                  )}
                  {reusableCount > 0 && (
                    <span className="rounded-full bg-amber-50 px-2 py-0.5 text-amber-800 ring-1 ring-amber-200">
                      {reusableCount} Reusable
                    </span>
                  )}
                </div>
              </div>

              <div className="max-h-48 divide-y divide-slate-100 overflow-y-auto rounded-xl border border-slate-200 bg-white">
                {rejectedUnits.map((item) => (
                  <div
                    key={item.unitId}
                    className="flex items-center justify-between gap-2.5 px-3 py-2 text-xs"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-mono font-semibold text-slate-900">
                          {item.barcode}
                        </span>
                        <Badge
                          variant={item.condition === 'DAMAGED' ? 'destructive' : 'warning'}
                          className="px-1.5 py-0 text-[10px]"
                        >
                          {item.condition === 'DAMAGED' ? 'Damaged' : 'Reusable'}
                        </Badge>
                        {item.batchNumber && (
                          <span className="font-mono text-[10.5px] text-slate-400">
                            {item.batchNumber}
                          </span>
                        )}
                      </div>
                      <p className="mt-0.5 text-[11px] text-slate-600">
                        <span className="font-medium text-slate-800">{item.productName}</span>
                        {' · '}
                        {item.reason}
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-1">
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        onClick={() => beginEditRejected(item)}
                        aria-label={`Edit ${item.barcode}`}
                        className="h-7 w-7 p-0 text-slate-500 hover:text-indigo-700"
                      >
                        <Edit3 className="h-3.5 w-3.5" />
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        onClick={() => handleRemoveRejected(item.unitId)}
                        aria-label={`Remove ${item.barcode}`}
                        className="h-7 w-7 p-0 text-slate-500 hover:text-rose-600"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  </div>
                ))}
              </div>

              <label className="block space-y-1 text-xs font-semibold text-slate-700">
                <span>Handover remarks (optional)</span>
                <Textarea
                  rows={2}
                  value={remarks}
                  onChange={(event) => setRemarks(event.target.value)}
                  placeholder="Optional handover notes..."
                  className="text-sm"
                />
              </label>

              {needsStockManagerApproval && (
                <div className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
                  <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-600" />
                  <span>
                    Outcomes with rejected units will wait for Sales Manager approval before stock
                    updates.
                  </span>
                </div>
              )}
            </div>
          )}

          <DialogFooter className="gap-2 border-t border-slate-100 pt-3">
            <Button
              type="button"
              variant="outline"
              disabled={isSubmitting}
              onClick={() => onOpenChange(false)}
            >
              Close
            </Button>
            {rejectedUnits.length > 0 && (
              <ConfirmButton
                type="button"
                disabled={isSubmitting || Boolean(activeUnit)}
                confirmTitle="Confirm Delivery Outcome Submission?"
                confirmMessage={
                  willDeliverCount > 0
                    ? `Submit ${willDeliverCount} delivered unit(s) and ${rejectedUnits.length} rejected unit(s) for Sales Manager review?`
                    : `Submit ${rejectedUnits.length} rejected unit(s) for Sales Manager review?`
                }
                confirmText="Yes, Submit Outcome"
                onConfirm={() => handleSubmitWithRejections()}
              >
                {isSubmitting ? (
                  <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />
                ) : (
                  <Package className="mr-1.5 h-4 w-4" />
                )}
                {isSubmitting
                  ? 'Saving...'
                  : willDeliverCount > 0
                    ? `Save Outcome (${willDeliverCount} Delivered, ${rejectedUnits.length} Rejected)`
                    : `Save Outcome (${rejectedUnits.length} Rejected)`}
              </ConfirmButton>
            )}
          </DialogFooter>
        </div>
      )}
    </Dialog>
  );
}
