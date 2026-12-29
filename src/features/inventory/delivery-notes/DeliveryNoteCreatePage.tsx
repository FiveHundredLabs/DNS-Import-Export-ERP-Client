import { FormEvent, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Barcode,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  ClipboardCheck,
  Edit3,
  Loader2,
  MapPin,
  Package,
  Phone,
  Printer,
  ScanLine,
  Search,
  Trash2,
  Truck,
  User,
  X,
} from 'lucide-react';
import { toast } from 'sonner';
import { BatchSwitchDialog } from '../../../components/inventory/BatchSwitchDialog';
import { PageHeader } from '../../../components/common/PageHeader';
import {
  useKeyboardShortcuts,
  usePageShortcuts,
  type ShortcutItem,
} from '../../../hooks/useKeyboardShortcuts';
import { ConfirmButton } from '../../../components/ui/confirm-button';
import { Badge } from '../../../components/ui/badge';
import { Button } from '../../../components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '../../../components/ui/card';
import { Input } from '../../../components/ui/input';
import { Textarea } from '../../../components/ui/textarea';
import { useAuth } from '../../../hooks/useAuth';
import { useDebounce } from '../../../hooks/useDebounce';
import {
  useCreateDeliveryNote,
  useEligibleDispatchOrders,
} from '../../../api/delivery-notes/delivery-notes.hooks';
import { useFindUnitByBarcode } from '../../../api/units/units.hooks';
import type { EligibleDispatchOrder } from '../../../api/delivery-notes/delivery-notes.types';
import type { InventoryUnitApi } from '../../../api/units/units.types';
import { apiGet, apiPost, extractErrorMessage } from '../../../api/client';
import { printerService } from '../../../services/PrinterService';
import { cn } from '../../../utils/cn';

type WizardStep = 1 | 2 | 3 | 4 | 5;

const SCANNED_PAGE_SIZE = 15;

interface ScanFeedback {
  type: 'success' | 'error' | 'warning';
  message: string;
}

type ScannedUnit = InventoryUnitApi & {
  orderProductId: string;
  batchNumberLabel?: string | null;
};

function scrollPageToTop(el: HTMLElement | null) {
  window.scrollTo({ top: 0, behavior: 'smooth' });
  let parent: HTMLElement | null = el?.parentElement ?? null;
  while (parent) {
    if (parent.scrollTop > 0) {
      parent.scrollTo({ top: 0, behavior: 'smooth' });
    }
    parent = parent.parentElement;
  }
}

export function DeliveryNoteCreatePage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { rawUser } = useAuth();
  const queryClient = useQueryClient();
  const canSwitchBatch = rawUser && ['STOCK_MANAGER', 'MANAGER', 'DIRECTOR'].includes(rawUser.role);
  const [batchSwitch, setBatchSwitch] = useState<{
    line: EligibleDispatchOrder['order']['items'][number];
    fromBatchId: string;
    expectedSourceQuantity: number;
    maxQuantity: number;
  } | null>(null);

  const [step, setStep] = useState<WizardStep>(1);
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [selectedOrder, setSelectedOrder] = useState<EligibleDispatchOrder | null>(null);
  const [units, setUnits] = useState<ScannedUnit[]>([]);
  const [lineId, setLineId] = useState('');
  const [scanFeedback, setScanFeedback] = useState<ScanFeedback | null>(null);

  // Large-volume scanning controls (~100+ units)
  const [scannedSearch, setScannedSearch] = useState('');
  const [scannedLineFilter, setScannedLineFilter] = useState('');
  const [scannedPage, setScannedPage] = useState(1);

  // Step 3: Print / Reprint Scanned Unit Barcodes state
  const [selectedPrintUnitIds, setSelectedPrintUnitIds] = useState<string[]>([]);
  const [printSearch, setPrintSearch] = useState('');
  const [printPage, setPrintPage] = useState(1);
  const [isPrintingScanned, setIsPrintingScanned] = useState(false);

  // Secondary optional pickable barcode viewer in Step 2
  const [showBarcodeUtility, setShowBarcodeUtility] = useState(false);
  const [utilityLineId, setUtilityLineId] = useState('');
  const [pickPage, setPickPage] = useState(1);
  const [printingPickBarcode, setPrintingPickBarcode] = useState<string | null>(null);

  // Step 4: Dispatch Details
  const [barcode, setBarcode] = useState('');
  const [deliveryPerson, setDeliveryPerson] = useState('');
  const [deliveryPersonContact, setDeliveryPersonContact] = useState('');
  const [vehicleNumber, setVehicleNumber] = useState('');
  const [address, setAddress] = useState('');
  const [dispatchNote, setDispatchNote] = useState('');

  // Step 5: Review pagination for large unit lists
  const [reviewPage, setReviewPage] = useState(1);

  const pageTopRef = useRef<HTMLElement | null>(null);
  const request = useRef<{ body: string; id: string }>();
  const scannerInputRef = useRef<HTMLInputElement | null>(null);

  const debouncedSearch = useDebounce(search.trim(), 350);
  const ordersQuery = useEligibleDispatchOrders({
    page,
    limit: 10,
    search: debouncedSearch || undefined,
  });
  const lookup = useFindUnitByBarcode();
  const create = useCreateDeliveryNote();

  const orderRows = useMemo(
    () =>
      (ordersQuery.data?.data ?? []).filter(
        (row) =>
          ['APPROVED', 'DISPATCHED', 'PARTIALLY_DELIVERED', 'COMPLETED'].includes(
            row.order.status,
          ) && row.totalRemainingQty > 0,
      ),
    [ordersQuery.data?.data],
  );

  const openOrderLines = useMemo(
    () => (selectedOrder?.order.items ?? []).filter((item) => item.remainingQuantity > 0),
    [selectedOrder],
  );

  // Scroll cleanly to top on every step transition
  useEffect(() => {
    scrollPageToTop(pageTopRef.current);
    if (step === 2) {
      const timer = setTimeout(() => scannerInputRef.current?.focus(), 80);
      return () => clearTimeout(timer);
    }
    if (step === 3) {
      setPrintPage(1);
      // Pre-select all scanned units only when entering Step 3 with nothing selected yet
      setSelectedPrintUnitIds((current) => {
        const valid = current.filter((uid) => units.some((u) => u.id === uid));
        return valid.length > 0 ? valid : units.map((u) => u.id);
      });
    }
    if (step === 5) {
      setReviewPage(1);
    }
  }, [step]); // eslint-disable-line react-hooks/exhaustive-deps

  // Keep selectedPrintUnitIds pruned if units are removed in Step 2
  useEffect(() => {
    const validIds = new Set(units.map((u) => u.id));
    setSelectedPrintUnitIds((current) => current.filter((uid) => validIds.has(uid)));
  }, [units]);

  useEffect(() => {
    if (showBarcodeUtility && !utilityLineId && openOrderLines.length > 0) {
      setUtilityLineId(lineId || openOrderLines[0].id);
      setPickPage(1);
    }
  }, [showBarcodeUtility, utilityLineId, openOrderLines, lineId]);

  const activeUtilityLineId = utilityLineId || openOrderLines[0]?.id || '';
  const activeUtilityLine = useMemo(
    () => openOrderLines.find((item) => item.id === activeUtilityLineId) ?? null,
    [openOrderLines, activeUtilityLineId],
  );

  const picks = useQuery({
    queryKey: [
      'delivery-notes',
      'pickable-units',
      selectedOrder?.order.id,
      activeUtilityLineId,
      pickPage,
    ],
    enabled: Boolean(showBarcodeUtility && selectedOrder && activeUtilityLineId),
    queryFn: ({ signal }) =>
      apiGet<{
        units: Array<{ id: string; barcode: string; stockBatch: { batchNumber: string } | null }>;
        hasNext: boolean;
      }>(
        `/delivery-notes/orders/${selectedOrder!.order.id}/lines/${activeUtilityLineId}/pickable-units?page=${pickPage}`,
        { signal },
      ),
  });

  useEffect(() => {
    const preselectedId = searchParams.get('orderId');
    if (!preselectedId || selectedOrder) return;
    const match = orderRows.find(
      (row) => row.order.id === preselectedId || row.order.orderNumber === preselectedId,
    );
    if (match) {
      setSelectedOrder(match);
      setAddress(match.order.customer.registrationAddress || '');
      setStep(2);
    }
  }, [orderRows, searchParams, selectedOrder]);

  const chooseOrder = (row: EligibleDispatchOrder) => {
    if (selectedOrder?.order.id !== row.order.id) {
      setLineId('');
      setUtilityLineId('');
      setShowBarcodeUtility(false);
      setPickPage(1);
      setUnits([]);
      setSelectedPrintUnitIds([]);
      setScannedSearch('');
      setScannedLineFilter('');
      setScannedPage(1);
      setScanFeedback(null);
      setAddress(row.order.customer.registrationAddress || '');
    }
    setSelectedOrder(row);
  };

  const scanBarcode = async (overrideCode?: string) => {
    const code = (overrideCode ?? barcode).trim();
    if (!code || !selectedOrder) return;

    if (units.some((existing) => existing.barcode.toLowerCase() === code.toLowerCase())) {
      const msg = `Duplicate scan: ${code} is already in this dispatch.`;
      setScanFeedback({ type: 'warning', message: msg });
      toast.error(msg);
      setBarcode('');
      scannerInputRef.current?.focus();
      return;
    }

    try {
      const unit = await lookup.mutateAsync(code);
      if (unit.status !== 'AVAILABLE') {
        throw new Error(
          `Unit ${unit.barcode} is ${unit.status.toLowerCase()}, not available for dispatch.`,
        );
      }

      const belongsToOrderProduct = selectedOrder.order.items.some(
        (item) => item.productId === unit.productId,
      );
      if (!belongsToOrderProduct) {
        throw new Error(
          `Unit ${unit.barcode} (${unit.product.name}) does not belong to order ${selectedOrder.order.orderNumber}.`,
        );
      }

      const lines = selectedOrder.order.items.filter((item) => {
        if ((lineId && item.id !== lineId) || item.productId !== unit.productId) return false;
        const picked = units.filter((row) => row.orderProductId === item.id);
        if (picked.length >= item.remainingQuantity) return false;
        const reservation = item.reservations?.find(
          (row) => row.stockBatchId === unit.stockBatchId,
        );
        if (
          reservation &&
          picked.filter((row) => row.stockBatchId === unit.stockBatchId).length <
            reservation.quantity
        ) {
          return true;
        }
        if (item.batchId) return false;
        const namedRemaining = (item.reservations ?? []).reduce(
          (sum, hold) =>
            sum +
            Math.max(
              0,
              hold.quantity -
                picked.filter((row) => row.stockBatchId === hold.stockBatchId).length,
            ),
          0,
        );
        return item.remainingQuantity - picked.length > namedRemaining;
      });

      if (lines.length > 1) {
        throw new Error(
          'This batch is reserved on multiple order lines. Choose the target order line and scan again.',
        );
      }
      if (!lines.length) {
        const targetItem =
          selectedOrder.order.items.find((item) => item.id === lineId) ??
          selectedOrder.order.items.find((item) => item.productId === unit.productId);
        const expected = targetItem?.reservations
          ?.filter((r) => r.quantity > 0)
          .map((row) => row.stockBatch?.batchNumber)
          .filter(Boolean)
          .join(', ');
        throw new Error(
          expected
            ? `No remaining reservation for ${unit.barcode}. Reserved batch: ${expected}.`
            : `No remaining dispatchable quantity for ${unit.barcode} on this order.`,
        );
      }
      if (units.some((existing) => existing.id === unit.id)) {
        const msg = `Duplicate scan: ${unit.barcode} is already in this dispatch.`;
        setScanFeedback({ type: 'warning', message: msg });
        toast.error(msg);
        setBarcode('');
        scannerInputRef.current?.focus();
        return;
      }

      const matchedLine = lines[0];
      const matchedReservationBatch = matchedLine.reservations?.find(
        (r) => r.stockBatchId === unit.stockBatchId,
      )?.stockBatch?.batchNumber;

      // Prepend newest scan so the latest scanned item is immediately visible on Page 1
      setUnits((current) => [
        {
          ...unit,
          orderProductId: matchedLine.id,
          batchNumberLabel:
            matchedReservationBatch ?? (unit.stockBatchId === matchedLine.batchId ? matchedLine.batchNumber : null),
        },
        ...current,
      ]);
      setScannedPage(1);
      setBarcode('');
      setScanFeedback({
        type: 'success',
        message: `Added ${unit.barcode} · ${unit.product.name}`,
      });
      toast.success(`${unit.barcode} added.`);
    } catch (error) {
      const msg = extractErrorMessage(error, 'Barcode could not be validated.');
      setScanFeedback({ type: 'error', message: msg });
      toast.error(msg);
    } finally {
      scannerInputRef.current?.focus();
    }
  };

  // Filtered & paginated scanned units for Step 2 (handles ~100+ scanned units smoothly)
  const filteredScannedUnits = useMemo(() => {
    const q = scannedSearch.trim().toLowerCase();
    return units.filter((u) => {
      if (scannedLineFilter && u.orderProductId !== scannedLineFilter) return false;
      if (!q) return true;
      return (
        u.barcode.toLowerCase().includes(q) ||
        u.product.name.toLowerCase().includes(q) ||
        u.product.sku.toLowerCase().includes(q) ||
        (u.batchNumberLabel ?? '').toLowerCase().includes(q)
      );
    });
  }, [units, scannedSearch, scannedLineFilter]);

  const scannedTotalPages = Math.max(1, Math.ceil(filteredScannedUnits.length / SCANNED_PAGE_SIZE));
  const safeScannedPage = Math.min(scannedPage, scannedTotalPages);
  const pagedScannedUnits = useMemo(
    () =>
      filteredScannedUnits.slice(
        (safeScannedPage - 1) * SCANNED_PAGE_SIZE,
        safeScannedPage * SCANNED_PAGE_SIZE,
      ),
    [filteredScannedUnits, safeScannedPage],
  );

  // Step 3: Filtered & paginated scanned units for printing
  const filteredPrintUnits = useMemo(() => {
    const q = printSearch.trim().toLowerCase();
    if (!q) return units;
    return units.filter(
      (u) =>
        u.barcode.toLowerCase().includes(q) ||
        u.product.name.toLowerCase().includes(q) ||
        u.product.sku.toLowerCase().includes(q) ||
        (u.batchNumberLabel ?? '').toLowerCase().includes(q),
    );
  }, [units, printSearch]);

  const printTotalPages = Math.max(1, Math.ceil(filteredPrintUnits.length / SCANNED_PAGE_SIZE));
  const safePrintPage = Math.min(printPage, printTotalPages);
  const pagedPrintUnits = useMemo(
    () =>
      filteredPrintUnits.slice(
        (safePrintPage - 1) * SCANNED_PAGE_SIZE,
        safePrintPage * SCANNED_PAGE_SIZE,
      ),
    [filteredPrintUnits, safePrintPage],
  );

  const printScannedStickers = async (targetUnits: ScannedUnit[]) => {
    if (!targetUnits.length) return toast.error('Select at least one barcode to print.');
    setIsPrintingScanned(true);
    try {
      await printerService.printBarcodeStickers(
        targetUnits.map((u) => ({
          productName: u.product.name,
          sku: u.product.sku,
          unitBarcode: u.barcode,
        })),
      );
    } catch (error) {
      toast.error(extractErrorMessage(error, 'Failed to print barcode stickers.'));
    } finally {
      setIsPrintingScanned(false);
    }
  };

  const reprintSinglePickBarcode = async (unitBarcode: string) => {
    if (!activeUtilityLine) return;
    setPrintingPickBarcode(unitBarcode);
    try {
      await printerService.printBarcodeStickers([
        {
          productName: activeUtilityLine.productName,
          sku: activeUtilityLine.productCode,
          unitBarcode,
        },
      ]);
    } catch (error) {
      toast.error(extractErrorMessage(error, 'Failed to print barcode sticker.'));
    } finally {
      setPrintingPickBarcode(null);
    }
  };

  // Step 5: Review pagination
  const reviewTotalPages = Math.max(1, Math.ceil(units.length / SCANNED_PAGE_SIZE));
  const safeReviewPage = Math.min(reviewPage, reviewTotalPages);
  const pagedReviewUnits = useMemo(
    () =>
      units.slice((safeReviewPage - 1) * SCANNED_PAGE_SIZE, safeReviewPage * SCANNED_PAGE_SIZE),
    [units, safeReviewPage],
  );

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!selectedOrder) {
      setStep(1);
      return toast.error('Choose a sales order before dispatching units.');
    }
    if (!units.length) {
      setStep(2);
      return toast.error('Scan at least one physical unit barcode.');
    }
    if (!deliveryPerson.trim() || !address.trim()) {
      setStep(4);
      return toast.error('Delivery person and delivery address are required.');
    }
    try {
      const payload = {
        orderId: selectedOrder.order.id,
        deliveryPerson: deliveryPerson.trim(),
        deliveryPersonContact: deliveryPersonContact.trim() || undefined,
        vehicleNumber: vehicleNumber.trim() || undefined,
        dispatchNote: dispatchNote.trim() || undefined,
        deliveryAddress: address.trim(),
        unitIds: units.map((unit) => unit.id),
        assignments: units.map((unit) => ({
          unitId: unit.id,
          orderProductId: unit.orderProductId,
        })),
      };
      const body = JSON.stringify(payload);
      if (request.current?.body !== body) {
        request.current = { body, id: crypto.randomUUID() };
      }
      const note = await create.mutateAsync({ ...payload, requestId: request.current.id });
      toast.success(`${note.deliveryNoteNumber} dispatched successfully.`);
      navigate(`/inventory/delivery-notes/${note.id}`);
    } catch (error) {
      toast.error(extractErrorMessage(error, 'Delivery Note could not be created.'));
    }
  };

  const canDispatchRole = ['STOCK_KEEPER', 'STOCK_MANAGER', 'MANAGER', 'DIRECTOR'].includes(rawUser?.role ?? '');
  const dispatchDetailsValid = Boolean(deliveryPerson.trim() && address.trim());

  const canJumpToStep = (target: WizardStep) => {
    if (target === 1) return true;
    if (target === 2) return Boolean(selectedOrder);
    if (target === 3 || target === 4) return Boolean(selectedOrder && units.length > 0);
    if (target === 5) return Boolean(selectedOrder && units.length > 0 && dispatchDetailsValid);
    return false;
  };

  const deliveryNoteShortcuts: ShortcutItem[] = useMemo(
    () => [
      { keys: ['Alt', 'N'], description: 'Proceed to next wizard step' },
      { keys: ['Alt', 'B'], description: 'Go back to previous step' },
      { keys: ['Alt', 'F'], description: 'Focus barcode scanner input (Step 2)' },
      { keys: ['Ctrl', 'Enter'], description: 'Confirm & dispatch Delivery Note (Step 5)' },
      { keys: ['Esc'], description: 'Close confirmation dialog' },
    ],
    [],
  );

  usePageShortcuts(deliveryNoteShortcuts, 'Delivery Note');

  useKeyboardShortcuts(
    [
      {
        key: 'b',
        alt: true,
        allowInInputs: true,
        enabled: step > 1 && !create.isPending,
        handler: () => setStep((prev) => Math.max(1, prev - 1) as WizardStep),
      },
      {
        key: 'n',
        alt: true,
        allowInInputs: true,
        enabled: step < 5 && !create.isPending,
        handler: () => {
          const nextStep = (step + 1) as WizardStep;
          if (canJumpToStep(nextStep)) {
            setStep(nextStep);
          }
        },
      },
      {
        key: 'f',
        alt: true,
        allowInInputs: true,
        enabled: step === 2,
        handler: () => {
          scannerInputRef.current?.focus();
          scannerInputRef.current?.select();
        },
      },
      {
        key: 'Enter',
        ctrlOrMeta: true,
        allowInInputs: true,
        enabled: step === 5 && Boolean(selectedOrder && units.length > 0) && !create.isPending,
        handler: () => {
          document.getElementById('dn-dispatch-submit-btn')?.click();
        },
      },
    ],
    canDispatchRole,
  );

  if (!canDispatchRole) {
    return (
      <main className="w-full space-y-4 px-4 py-5 sm:px-6 lg:px-8">
        <PageHeader
          title="Create Delivery Note"
          backUrl="/inventory/delivery-notes"
          backLabel="Delivery Notes"
        />
        <div className="flex items-center gap-3 rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800">
          <AlertCircle className="h-5 w-5 shrink-0 text-rose-600" />
          <span>Your role cannot dispatch Delivery Notes.</span>
        </div>
      </main>
    );
  }

  const totalRemaining = selectedOrder?.totalRemainingQty ?? 0;
  const totalScanned = units.length;
  const scanPct = totalRemaining > 0 ? Math.min(100, Math.round((totalScanned / totalRemaining) * 100)) : 0;

  const stepsMeta: Array<{ num: WizardStep; title: string; subtitle: string; done: boolean }> = [
    {
      num: 1,
      title: 'Select Order',
      subtitle: selectedOrder ? selectedOrder.order.orderNumber : 'Choose order',
      done: Boolean(selectedOrder) && step > 1,
    },
    {
      num: 2,
      title: 'Scan Units',
      subtitle: selectedOrder ? `${totalScanned} / ${totalRemaining} scanned` : 'Scan barcodes',
      done: totalScanned > 0 && step > 2,
    },
    {
      num: 3,
      title: 'Print Barcodes',
      subtitle: 'Optional reprint',
      done: totalScanned > 0 && step > 3,
    },
    {
      num: 4,
      title: 'Dispatch Details',
      subtitle: dispatchDetailsValid ? deliveryPerson.trim() : 'Driver & address',
      done: dispatchDetailsValid && step > 4,
    },
    {
      num: 5,
      title: 'Review & Dispatch',
      subtitle: 'Confirm note',
      done: false,
    },
  ];

  return (
    <main ref={pageTopRef} className="w-full space-y-3.5 px-4 py-4 sm:px-6 lg:px-8">
      <PageHeader
        title="Create Delivery Note"
        subtitle="Select an order, scan physical units, optionally print barcodes, enter dispatch details, and dispatch."
        backUrl="/inventory/delivery-notes"
        backLabel="Delivery Notes"
      />

      {/* 5-Step Progress Bar */}
      <nav
        aria-label="Delivery Note creation steps"
        className="grid gap-1.5 rounded-xl border border-slate-200/90 bg-white p-2 shadow-sm sm:grid-cols-2 lg:grid-cols-5"
      >
        {stepsMeta.map((item) => {
          const isCurrent = step === item.num;
          const reachable = canJumpToStep(item.num);
          return (
            <button
              key={item.num}
              type="button"
              disabled={!reachable}
              onClick={() => reachable && setStep(item.num)}
              className={cn(
                'flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-left transition-all',
                isCurrent && 'bg-indigo-50/80 ring-1 ring-indigo-200',
                !isCurrent && item.done && 'bg-emerald-50/50 hover:bg-emerald-50',
                !isCurrent && !item.done && reachable && 'hover:bg-slate-50',
                !reachable && 'cursor-not-allowed opacity-50',
              )}
            >
              <span
                className={cn(
                  'flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[11px] font-bold',
                  item.done
                    ? 'bg-emerald-600 text-white'
                    : isCurrent
                      ? 'bg-indigo-600 text-white'
                      : 'bg-slate-100 text-slate-500',
                )}
              >
                {item.done ? <Check className="h-3.5 w-3.5" /> : item.num}
              </span>
              <span className="min-w-0">
                <span
                  className={cn(
                    'block truncate text-[11px] font-semibold uppercase tracking-wide',
                    isCurrent
                      ? 'text-indigo-900'
                      : item.done
                        ? 'text-emerald-800'
                        : 'text-slate-600',
                  )}
                >
                  {item.title}
                </span>
                <span className="block truncate text-[11px] text-slate-500">{item.subtitle}</span>
              </span>
            </button>
          );
        })}
      </nav>

      <form onSubmit={submit} className="space-y-4">
        {/* STEP 1: SELECT SALES ORDER */}
        {step === 1 && (
          <Card className="overflow-hidden border-slate-200/90 shadow-sm">
            <CardHeader className="border-b border-slate-100 bg-slate-50/60 px-4 py-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5">
                  <CardTitle className="text-sm font-semibold text-slate-900">
                    Select Eligible Sales Order
                  </CardTitle>
                  <p className="text-xs text-slate-500">
                    Orders with reserved quantities ready for dispatch.
                  </p>
                </div>
                {ordersQuery.data && (
                  <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-600">
                    {ordersQuery.data.meta.total} eligible
                  </span>
                )}
              </div>
            </CardHeader>

            <CardContent className="space-y-2.5 p-3.5">
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <Input
                  value={search}
                  onChange={(event) => {
                    setSearch(event.target.value);
                    setPage(1);
                  }}
                  placeholder="Search order number, customer, or PO..."
                  aria-label="Search eligible orders"
                  className="h-9 pl-9 pr-8 text-sm"
                />
                {search && (
                  <button
                    type="button"
                    onClick={() => {
                      setSearch('');
                      setPage(1);
                    }}
                    aria-label="Clear search"
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-0.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
                  >
                    <X className="h-4 w-4" />
                  </button>
                )}
              </div>

              {ordersQuery.isError ? (
                <div className="flex flex-col items-center gap-2 rounded-xl border border-rose-200 bg-rose-50/70 p-6 text-center text-sm text-rose-800">
                  <AlertCircle className="h-5 w-5 text-rose-600" />
                  <p>Eligible orders could not be loaded.</p>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => void ordersQuery.refetch()}
                  >
                    Retry
                  </Button>
                </div>
              ) : ordersQuery.isPending ? (
                <div className="space-y-1.5">
                  {[1, 2, 3, 4].map((i) => (
                    <div key={i} className="h-12 animate-pulse rounded-lg bg-slate-100" />
                  ))}
                </div>
              ) : orderRows.length === 0 ? (
                <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/50 py-8 text-center">
                  <Package className="mx-auto mb-2 h-7 w-7 text-slate-300" />
                  <p className="text-sm font-medium text-slate-700">No eligible orders found</p>
                </div>
              ) : (
                <div className="space-y-1.5">
                  {orderRows.map((row) => {
                    const isSelected = selectedOrder?.order.id === row.order.id;
                    const isReplacementFlow =
                      row.order.status === 'PARTIALLY_DELIVERED' ||
                      row.hasPartiallyRejectedDeliveryNote;
                    const statusLabel = isReplacementFlow
                      ? 'Replacement / Partial'
                      : row.order.status === 'COMPLETED'
                        ? 'Completed · Remaining'
                        : row.order.status === 'DISPATCHED'
                          ? 'In Dispatch'
                          : 'Approved';
                    const statusVariant = isReplacementFlow
                      ? 'warning'
                      : row.order.status === 'COMPLETED'
                        ? 'secondary'
                        : row.order.status === 'DISPATCHED'
                          ? 'info'
                          : 'success';
                    const openItems = row.order.items.filter((item) => item.remainingQuantity > 0);
                    const awaitingCount = row.totalAwaitingReplacementQty ?? 0;

                    return (
                      <button
                        type="button"
                        key={row.order.id}
                        onClick={() => chooseOrder(row)}
                        aria-pressed={isSelected}
                        className={cn(
                          'group w-full rounded-lg border px-3 py-2 text-left transition-all',
                          isSelected
                            ? 'border-indigo-600 bg-indigo-50/45 shadow-xs ring-2 ring-indigo-600/15'
                            : 'border-slate-200/90 bg-white hover:border-slate-300 hover:bg-slate-50/60',
                        )}
                      >
                        <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-x-2 gap-y-1.5 lg:grid-cols-[minmax(250px,1.05fr)_minmax(0,1.75fr)_auto] lg:items-center lg:gap-x-3 lg:gap-y-0">
                          {/* Order Identity + Customer */}
                          <div className="col-start-1 row-start-1 flex items-start gap-2 min-w-0">
                            <span
                              className={cn(
                                'mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full border',
                                isSelected
                                  ? 'border-indigo-600 bg-indigo-600 text-white'
                                  : 'border-slate-300 bg-white group-hover:border-slate-400',
                              )}
                            >
                              {isSelected && <Check className="h-2.5 w-2.5" />}
                            </span>
                            <div className="min-w-0">
                              <div className="flex flex-wrap items-center gap-1.5 leading-tight">
                                <span className="font-mono text-[13px] font-semibold text-slate-900 whitespace-nowrap">
                                  {row.order.orderNumber}
                                </span>
                                <Badge variant={statusVariant} className="px-1.5 py-0 text-[10px] leading-4">
                                  {statusLabel}
                                </Badge>
                              </div>
                              <div className="mt-0.5 flex flex-wrap items-baseline gap-x-1.5 text-xs leading-tight">
                                <span className="font-medium text-slate-800">
                                  {row.order.customer.companyName}
                                </span>
                                <span className="font-mono text-[11px] text-slate-400">
                                  {row.order.customer.customerCode}
                                </span>
                              </div>
                            </div>
                          </div>

                          {/* Compact Inline Products & Batches (No Truncation) */}
                          {openItems.length > 0 && (
                            <div className="col-span-2 row-start-2 flex flex-wrap items-center gap-1.5 pl-6 lg:col-span-1 lg:col-start-2 lg:row-start-1 lg:pl-0">
                              {openItems.map((item) => {
                                const activeBatchLabels = (item.reservations ?? [])
                                  .filter((r) => r.quantity > 0 && r.stockBatch?.batchNumber)
                                  .map((r) => `${r.stockBatch!.batchNumber} (${r.quantity})`)
                                  .join(', ');
                                return (
                                  <div
                                    key={item.id}
                                    className={cn(
                                      'inline-flex max-w-full flex-wrap items-center gap-x-1.5 gap-y-0.5 rounded-md border px-2 py-1 text-[11.5px] leading-tight',
                                      isSelected
                                        ? 'border-indigo-200/80 bg-white/95'
                                        : 'border-slate-200/75 bg-slate-50/85',
                                    )}
                                  >
                                    <span className="font-semibold text-slate-800">
                                      {item.productName}
                                    </span>
                                    <span className="font-mono text-[10.5px] text-slate-500 break-all">
                                      {activeBatchLabels || item.batchNumber || item.productCode}
                                    </span>
                                    <span className="shrink-0 rounded bg-slate-200/75 px-1.5 py-0.5 font-mono text-[10.5px] font-semibold tabular-nums text-slate-700">
                                      {item.remainingQuantity} left
                                    </span>
                                  </div>
                                );
                              })}
                            </div>
                          )}

                          {/* Single Responsive Ready & Pending Replacement Badges */}
                          <div className="col-start-2 row-start-1 flex shrink-0 flex-wrap items-center justify-end gap-1 lg:col-start-3 lg:row-start-1 lg:gap-1.5">
                            {awaitingCount > 0 && (
                              <span className="rounded-full bg-amber-50 px-2 py-0.5 text-[10.5px] font-medium text-amber-800 ring-1 ring-amber-200 whitespace-nowrap">
                                {awaitingCount} pending replacement
                              </span>
                            )}
                            <span className="inline-flex items-center gap-1 rounded-full bg-indigo-50 px-2 py-0.5 text-[11px] font-semibold tabular-nums text-indigo-700 whitespace-nowrap lg:px-2.5 lg:text-[11.5px]">
                              <Package className="h-3 w-3" />
                              {row.totalRemainingQty} ready
                            </span>
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-2.5 border-t border-slate-100 pt-3">
                {ordersQuery.data && ordersQuery.data.meta.total > 0 ? (
                  <div className="flex items-center gap-2 text-xs text-slate-500">
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={page <= 1 || ordersQuery.isPlaceholderData}
                      onClick={() => setPage((v) => Math.max(1, v - 1))}
                      aria-label="Previous orders page"
                    >
                      <ChevronLeft className="h-4 w-4" />
                    </Button>
                    <span>
                      Page {ordersQuery.data.meta.page} of{' '}
                      {Math.max(1, ordersQuery.data.meta.totalPages)}
                    </span>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={
                        page >= ordersQuery.data.meta.totalPages || ordersQuery.isPlaceholderData
                      }
                      onClick={() => setPage((v) => v + 1)}
                      aria-label="Next orders page"
                    >
                      <ChevronRight className="h-4 w-4" />
                    </Button>
                  </div>
                ) : (
                  <div />
                )}

                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => navigate('/inventory/delivery-notes')}
                  >
                    Cancel
                  </Button>
                  <Button type="button" disabled={!selectedOrder} shortcut={['Alt', 'N']} shortcutLabel="Next step" onClick={() => setStep(2)}>
                    Continue to Scan Units
                    <ArrowRight className="ml-2 h-4 w-4" />
                  </Button>
                </div>
              </div>
            </CardContent>
          </Card>
        )}

        {/* STEP 2: SCAN PHYSICAL UNITS (OPTIMIZED FOR 100+ UNITS) */}
        {step === 2 && selectedOrder && (
          <div className="space-y-5">
            {/* Compact Progress Header */}
            <div className="rounded-xl border border-slate-200/90 bg-white px-5 py-3.5 shadow-sm">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2.5">
                  <span className="font-mono text-sm font-bold text-slate-900">
                    {selectedOrder.order.orderNumber}
                  </span>
                  <span className="text-sm text-slate-600">
                    {selectedOrder.order.customer.companyName}
                  </span>
                </div>
                <div className="flex items-center gap-3">
                  <span className="font-mono text-sm font-bold tabular-nums text-indigo-700">
                    {totalScanned} / {totalRemaining} scanned ({scanPct}%)
                  </span>
                  <Button type="button" size="sm" variant="outline" onClick={() => setStep(1)}>
                    Change Order
                  </Button>
                </div>
              </div>
              <div className="mt-2.5 h-2 w-full overflow-hidden rounded-full bg-slate-100">
                <div
                  className={cn(
                    'h-full rounded-full transition-all',
                    scanPct >= 100 ? 'bg-emerald-500' : 'bg-indigo-600',
                  )}
                  style={{ width: `${scanPct}%` }}
                />
              </div>
            </div>

            <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_340px]">
              {/* Left: Primary Scanner + Compact Paginated Scanned List */}
              <div className="space-y-5">
                {/* HERO BARCODE SCANNER */}
                <Card className="overflow-hidden border-indigo-200/90 bg-gradient-to-b from-indigo-50/40 via-white to-white shadow-sm">
                  <CardContent className="space-y-3.5 p-5">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2.5">
                        <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-600 text-white">
                          <ScanLine className="h-4 w-4" />
                        </span>
                        <div>
                          <p className="text-sm font-semibold text-slate-900">
                            Scan Physical Unit Barcode
                          </p>
                          <p className="text-xs text-slate-500">
                            Focus stays active for continuous scanning.
                          </p>
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-col gap-2 sm:flex-row">
                      <div className="relative flex-1">
                        <Barcode className="pointer-events-none absolute left-3.5 top-1/2 h-5 w-5 -translate-y-1/2 text-indigo-500" />
                        <Input
                          ref={scannerInputRef}
                          autoFocus
                          disabled={lookup.isPending}
                          value={barcode}
                          onChange={(e) => setBarcode(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.preventDefault();
                              void scanBarcode();
                            }
                          }}
                          placeholder="Scan or enter barcode and press Enter..."
                          aria-label="Unit barcode"
                          className="h-11 border-indigo-200 bg-white pl-11 font-mono text-sm shadow-sm focus:border-indigo-500"
                        />
                      </div>
                      <Button
                        type="button"
                        disabled={!barcode.trim() || lookup.isPending}
                        onClick={() => void scanBarcode()}
                        className="h-11 px-5"
                      >
                        {lookup.isPending ? (
                          <Loader2 className="h-4 w-4 animate-spin" />
                        ) : (
                          'Add Unit'
                        )}
                      </Button>
                    </div>

                    {openOrderLines.length > 1 && (
                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        <label htmlFor="scan-target-line" className="text-slate-500">
                          Target line:
                        </label>
                        <select
                          id="scan-target-line"
                          value={lineId}
                          onChange={(e) => setLineId(e.target.value)}
                          className="h-8 max-w-full rounded-md border border-slate-200 bg-white px-2 text-xs text-slate-700"
                        >
                          <option value="">Auto-match scanned batch</option>
                          {openOrderLines.map((item) => (
                            <option key={item.id} value={item.id}>
                              {item.productName} ({item.remainingQuantity} left)
                            </option>
                          ))}
                        </select>
                      </div>
                    )}

                    {canSwitchBatch && openOrderLines.some(item => item.reservations?.length) && (
                      <details className="rounded-md border bg-white px-3 py-2 text-sm">
                        <summary className="cursor-pointer font-medium">Reserved batch short?</summary>
                        <div className="mt-2 flex flex-wrap gap-2">
                          {openOrderLines.flatMap(line => (line.reservations ?? []).map(reservation => {
                            const alreadyScanned = units.filter(unit =>
                              unit.orderProductId === line.id && unit.stockBatchId === reservation.stockBatchId,
                            ).length;
                            const maxQuantity = reservation.quantity - alreadyScanned;
                            return (
                              <Button key={`${line.id}:${reservation.stockBatchId}`} type="button" variant="outline" size="sm"
                                disabled={maxQuantity < 1}
                                onClick={() => setBatchSwitch({
                                  line, fromBatchId: reservation.stockBatchId,
                                  expectedSourceQuantity: reservation.quantity, maxQuantity,
                                })}>
                                Switch {line.productName} · {reservation.stockBatch?.batchNumber ?? line.batchNumber}
                              </Button>
                            );
                          }))}
                        </div>
                      </details>
                    )}

                    {scanFeedback && (
                      <div
                        role={scanFeedback.type === 'error' ? 'alert' : 'status'}
                        className={cn(
                          'flex items-center justify-between gap-2 rounded-lg border px-3 py-2 text-xs font-medium',
                          scanFeedback.type === 'success' &&
                            'border-emerald-200 bg-emerald-50 text-emerald-800',
                          scanFeedback.type === 'warning' &&
                            'border-amber-200 bg-amber-50 text-amber-800',
                          scanFeedback.type === 'error' &&
                            'border-rose-200 bg-rose-50 text-rose-800',
                        )}
                      >
                        <span className="flex items-center gap-2">
                          {scanFeedback.type === 'success' ? (
                            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
                          ) : (
                            <AlertCircle className="h-4 w-4 shrink-0" />
                          )}
                          {scanFeedback.message}
                        </span>
                        <button
                          type="button"
                          onClick={() => setScanFeedback(null)}
                          aria-label="Dismiss feedback"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    )}
                  </CardContent>
                </Card>

                {/* COMPACT SCANNED UNITS TABLE WITH SEARCH, FILTER & PAGINATION */}
                <Card className="border-slate-200/90 shadow-sm">
                  <CardHeader className="border-b border-slate-100 bg-slate-50/60 pb-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <CardTitle className="text-sm font-semibold text-slate-900">
                        Scanned Units ({units.length})
                      </CardTitle>
                      {units.length > 0 && (
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          className="h-7 text-xs text-rose-600 hover:bg-rose-50"
                          onClick={() => {
                            setUnits([]);
                            setScanFeedback(null);
                            setScannedPage(1);
                          }}
                        >
                          Clear all
                        </Button>
                      )}
                    </div>
                  </CardHeader>

                  <CardContent className="space-y-3 p-4">
                    {units.length > 0 && (
                      <div className="flex flex-col gap-2 sm:flex-row">
                        <div className="relative flex-1">
                          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                          <Input
                            value={scannedSearch}
                            onChange={(e) => {
                              setScannedSearch(e.target.value);
                              setScannedPage(1);
                            }}
                            placeholder="Filter scanned barcodes, product, or batch..."
                            className="h-8 pl-8 text-xs"
                          />
                        </div>
                        {openOrderLines.length > 1 && (
                          <select
                            aria-label="Filter scanned units by product"
                            value={scannedLineFilter}
                            onChange={(e) => {
                              setScannedLineFilter(e.target.value);
                              setScannedPage(1);
                            }}
                            className="h-8 rounded-md border border-slate-200 bg-white px-2 text-xs text-slate-700"
                          >
                            <option value="">All products</option>
                            {openOrderLines.map((item) => (
                              <option key={item.id} value={item.id}>
                                {item.productName}
                              </option>
                            ))}
                          </select>
                        )}
                      </div>
                    )}

                    {units.length === 0 ? (
                      <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/50 py-8 text-center">
                        <Barcode className="mx-auto mb-1.5 h-7 w-7 text-slate-300" />
                        <p className="text-xs font-medium text-slate-600">No units scanned yet</p>
                      </div>
                    ) : filteredScannedUnits.length === 0 ? (
                      <p className="py-6 text-center text-xs text-slate-500">
                        No scanned units match your filter.
                      </p>
                    ) : (
                      <>
                        <div className="overflow-x-auto rounded-lg border border-slate-200">
                          <table className="w-full text-left text-xs">
                            <thead className="border-b bg-slate-50 uppercase tracking-wide text-slate-500">
                              <tr>
                                <th className="px-3 py-2">#</th>
                                <th className="px-3 py-2">Barcode</th>
                                <th className="px-3 py-2">Product</th>
                                <th className="px-3 py-2">Batch</th>
                                <th className="px-3 py-2 text-right" />
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100">
                              {pagedScannedUnits.map((unit, idx) => (
                                <tr key={unit.id} className="hover:bg-slate-50/70">
                                  <td className="px-3 py-2 font-mono text-slate-400">
                                    {(safeScannedPage - 1) * SCANNED_PAGE_SIZE + idx + 1}
                                  </td>
                                  <td className="px-3 py-2 font-mono font-semibold text-slate-900">
                                    {unit.barcode}
                                  </td>
                                  <td className="px-3 py-2 text-slate-700">
                                    {unit.product.name}{' '}
                                    <span className="font-mono text-[11px] text-slate-400">
                                      {unit.product.sku}
                                    </span>
                                  </td>
                                  <td className="px-3 py-2 font-mono text-slate-600">
                                    {unit.batchNumberLabel || '—'}
                                  </td>
                                  <td className="px-3 py-2 text-right">
                                    <button
                                      type="button"
                                      aria-label={`Remove ${unit.barcode}`}
                                      onClick={() =>
                                        setUnits((c) => c.filter((item) => item.id !== unit.id))
                                      }
                                      className="rounded p-1 text-rose-500 hover:bg-rose-50 hover:text-rose-700"
                                    >
                                      <Trash2 className="h-3.5 w-3.5" />
                                    </button>
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>

                        {scannedTotalPages > 1 && (
                          <div className="flex items-center justify-between text-xs text-slate-500">
                            <span>
                              Showing {(safeScannedPage - 1) * SCANNED_PAGE_SIZE + 1}–
                              {Math.min(
                                safeScannedPage * SCANNED_PAGE_SIZE,
                                filteredScannedUnits.length,
                              )}{' '}
                              of {filteredScannedUnits.length}
                            </span>
                            <div className="flex items-center gap-1">
                              <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                disabled={safeScannedPage <= 1}
                                onClick={() => setScannedPage((p) => Math.max(1, p - 1))}
                              >
                                <ChevronLeft className="h-3.5 w-3.5" />
                              </Button>
                              <span className="px-2">
                                {safeScannedPage} / {scannedTotalPages}
                              </span>
                              <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                disabled={safeScannedPage >= scannedTotalPages}
                                onClick={() =>
                                  setScannedPage((p) => Math.min(scannedTotalPages, p + 1))
                                }
                              >
                                <ChevronRight className="h-3.5 w-3.5" />
                              </Button>
                            </div>
                          </div>
                        )}
                      </>
                    )}
                  </CardContent>
                </Card>

                {/* SECONDARY COLLAPSIBLE PANEL: BROWSE AVAILABLE PICKABLE BARCODES */}
                <div className="overflow-hidden rounded-xl border border-slate-200 bg-slate-50/50">
                  <button
                    type="button"
                    onClick={() => setShowBarcodeUtility((prev) => !prev)}
                    aria-expanded={showBarcodeUtility}
                    className="flex w-full items-center justify-between gap-2 px-4 py-2.5 text-left text-xs font-medium text-slate-600 hover:bg-slate-100/70"
                  >
                    <span className="flex items-center gap-2">
                      <Barcode className="h-4 w-4 text-slate-400" />
                      Browse available unit barcodes by batch (Optional)
                    </span>
                    {showBarcodeUtility ? (
                      <ChevronUp className="h-4 w-4 text-slate-400" />
                    ) : (
                      <ChevronDown className="h-4 w-4 text-slate-400" />
                    )}
                  </button>

                  {showBarcodeUtility && (
                    <div className="space-y-3 border-t border-slate-200 bg-white p-4">
                      <select
                        className="h-8 w-full rounded-md border border-slate-200 bg-white px-2 text-xs text-slate-800"
                        value={activeUtilityLineId}
                        onChange={(e) => {
                          setUtilityLineId(e.target.value);
                          setPickPage(1);
                        }}
                      >
                        {openOrderLines.map((item) => (
                          <option key={item.id} value={item.id}>
                            {item.productName} ({item.productCode}) · {item.remainingQuantity} left
                          </option>
                        ))}
                      </select>

                      {picks.isPending ? (
                        <div className="h-16 animate-pulse rounded bg-slate-100" />
                      ) : picks.isError ? (
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          onClick={() => void picks.refetch()}
                        >
                          Retry
                        </Button>
                      ) : !picks.data?.units.length ? (
                        <p className="text-center text-xs text-slate-500">
                          No available barcodes on this page.
                        </p>
                      ) : (
                        <div className="divide-y divide-slate-100 rounded-lg border border-slate-200">
                          {picks.data.units.map((row) => {
                            const scanned = units.some((u) => u.id === row.id);
                            return (
                              <div
                                key={row.id}
                                className="flex flex-wrap items-center justify-between gap-2 px-3 py-1.5 text-xs"
                              >
                                <div>
                                  <span className="font-mono font-semibold text-slate-900">
                                    {row.barcode}
                                  </span>
                                  {row.stockBatch?.batchNumber && (
                                    <span className="ml-2 font-mono text-[11px] text-slate-400">
                                      {row.stockBatch.batchNumber}
                                    </span>
                                  )}
                                  {scanned && (
                                    <Badge variant="success" className="ml-2">
                                      Scanned
                                    </Badge>
                                  )}
                                </div>
                                <div className="flex items-center gap-1">
                                  {!scanned && (
                                    <Button
                                      type="button"
                                      size="sm"
                                      variant="ghost"
                                      className="h-6 px-2 text-[11px] text-indigo-700"
                                      onClick={() => {
                                        setBarcode(row.barcode);
                                        scannerInputRef.current?.focus();
                                      }}
                                    >
                                      Use
                                    </Button>
                                  )}
                                  <Button
                                    type="button"
                                    size="sm"
                                    variant="outline"
                                    className="h-6 px-2 text-[11px]"
                                    disabled={printingPickBarcode !== null}
                                    onClick={() => void reprintSinglePickBarcode(row.barcode)}
                                  >
                                    <Printer className="mr-1 h-3 w-3" />
                                    Print
                                  </Button>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}

                      {picks.data && (pickPage > 1 || picks.data.hasNext) && (
                        <div className="flex justify-end gap-1.5">
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            disabled={pickPage === 1}
                            onClick={() => setPickPage((p) => Math.max(1, p - 1))}
                          >
                            Previous
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            disabled={!picks.data.hasNext}
                            onClick={() => setPickPage((p) => p + 1)}
                          >
                            Next
                          </Button>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </div>

              {/* Right Sidebar: Compact Product Progress + Step Navigation */}
              <aside className="space-y-4 xl:sticky xl:top-6">
                <Card className="border-slate-200/90 shadow-sm">
                  <CardHeader className="border-b border-slate-100 bg-slate-50/60 pb-3">
                    <CardTitle className="text-xs font-semibold uppercase tracking-wide text-slate-600">
                      Required vs Scanned
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-2.5 p-4">
                    {openOrderLines.map((item) => {
                      const scannedCount = units.filter((u) => u.orderProductId === item.id).length;
                      const pct = Math.min(
                        100,
                        Math.round((scannedCount / Math.max(1, item.remainingQuantity)) * 100),
                      );
                      const complete = scannedCount >= item.remainingQuantity;
                      const reservedBatches = (item.reservations ?? [])
                        .filter((r) => r.quantity > 0 && r.stockBatch?.batchNumber)
                        .map((r) => `${r.stockBatch!.batchNumber} (${r.quantity})`)
                        .join(', ');
                      return (
                        <div key={item.id} className="space-y-1.5 rounded-lg border border-slate-100 p-2.5">
                          <div className="flex items-start justify-between gap-2 text-xs">
                            <div className="min-w-0">
                              <p className="truncate font-semibold text-slate-900">
                                {item.productName}
                              </p>
                              <p className="truncate font-mono text-[11px] text-slate-500">
                                {reservedBatches || item.batchNumber || item.productCode}
                              </p>
                            </div>
                            <span
                              className={cn(
                                'shrink-0 font-mono font-bold tabular-nums',
                                complete ? 'text-emerald-700' : 'text-slate-800',
                              )}
                            >
                              {scannedCount}/{item.remainingQuantity}
                            </span>
                          </div>
                          <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                            <div
                              className={cn(
                                'h-full rounded-full transition-all',
                                complete ? 'bg-emerald-500' : 'bg-indigo-600',
                              )}
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </CardContent>
                </Card>

                <div className="flex flex-col gap-2">
                  <Button
                    type="button"
                    disabled={units.length === 0}
                    shortcut={['Alt', 'N']}
                    shortcutLabel="Next step"
                    onClick={() => setStep(3)}
                    className="w-full"
                  >
                    Next: Print Barcodes
                    <ArrowRight className="ml-2 h-4 w-4" />
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    disabled={units.length === 0}
                    onClick={() => setStep(4)}
                    className="w-full"
                  >
                    Skip to Dispatch Details
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    shortcut={['Alt', 'B']}
                    shortcutLabel="Previous step"
                    onClick={() => setStep(1)}
                    className="w-full text-xs text-slate-500"
                  >
                    <ArrowLeft className="mr-1.5 h-3.5 w-3.5" />
                    Back to Sales Orders
                  </Button>
                </div>
              </aside>
            </div>
          </div>
        )}

        {/* STEP 3: PRINT / REPRINT SCANNED UNIT BARCODES (DEDICATED OPTIONAL STEP) */}
        {step === 3 && selectedOrder && (
          <Card className="overflow-hidden border-slate-200/90 shadow-sm">
            <CardHeader className="border-b border-slate-100 bg-slate-50/60 pb-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-slate-100 text-slate-700">
                    <Printer className="h-4 w-4" />
                  </span>
                  <div>
                    <CardTitle className="text-base font-semibold text-slate-900">
                      Print or Reprint Scanned Barcodes{' '}
                      <span className="text-xs font-normal text-slate-400">(Optional)</span>
                    </CardTitle>
                    <p className="mt-0.5 text-xs text-slate-500">
                      Select specific scanned units or print all {units.length} barcode sticker
                      {units.length === 1 ? '' : 's'} before dispatch.
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={selectedPrintUnitIds.length === 0 || isPrintingScanned}
                    onClick={() =>
                      void printScannedStickers(
                        units.filter((u) => selectedPrintUnitIds.includes(u.id)),
                      )
                    }
                  >
                    <Printer className="mr-1.5 h-3.5 w-3.5" />
                    Print Selected ({selectedPrintUnitIds.length})
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    disabled={units.length === 0 || isPrintingScanned}
                    onClick={() => void printScannedStickers(units)}
                  >
                    {isPrintingScanned ? (
                      <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Printer className="mr-1.5 h-3.5 w-3.5" />
                    )}
                    Print All ({units.length})
                  </Button>
                </div>
              </div>
            </CardHeader>

            <CardContent className="space-y-4 p-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="relative flex-1 sm:max-w-sm">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                  <Input
                    value={printSearch}
                    onChange={(e) => {
                      setPrintSearch(e.target.value);
                      setPrintPage(1);
                    }}
                    placeholder="Search scanned barcodes or product..."
                    className="h-9 pl-8 text-xs"
                  />
                </div>
                <div className="flex items-center gap-3 text-xs">
                  <button
                    type="button"
                    onClick={() => setSelectedPrintUnitIds(units.map((u) => u.id))}
                    className="font-medium text-indigo-600 hover:underline"
                  >
                    Select all ({units.length})
                  </button>
                  <span className="text-slate-300">·</span>
                  <button
                    type="button"
                    onClick={() => setSelectedPrintUnitIds([])}
                    className="font-medium text-slate-500 hover:underline"
                  >
                    Clear selection
                  </button>
                </div>
              </div>

              <div className="overflow-x-auto rounded-xl border border-slate-200">
                <table className="w-full text-left text-xs">
                  <thead className="border-b bg-slate-50 uppercase tracking-wide text-slate-500">
                    <tr>
                      <th className="w-10 px-3.5 py-2.5">
                        <input
                          type="checkbox"
                          aria-label="Select all scanned units on this page"
                          checked={
                            pagedPrintUnits.length > 0 &&
                            pagedPrintUnits.every((u) => selectedPrintUnitIds.includes(u.id))
                          }
                          onChange={(e) => {
                            const pageIds = pagedPrintUnits.map((u) => u.id);
                            if (e.target.checked) {
                              setSelectedPrintUnitIds((c) => [...new Set([...c, ...pageIds])]);
                            } else {
                              const pageSet = new Set(pageIds);
                              setSelectedPrintUnitIds((c) => c.filter((id) => !pageSet.has(id)));
                            }
                          }}
                          className="h-4 w-4 rounded border-slate-300 text-indigo-600"
                        />
                      </th>
                      <th className="px-3.5 py-2.5">Barcode</th>
                      <th className="px-3.5 py-2.5">Product</th>
                      <th className="px-3.5 py-2.5">Batch</th>
                      <th className="px-3.5 py-2.5 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {pagedPrintUnits.map((unit) => {
                      const checked = selectedPrintUnitIds.includes(unit.id);
                      return (
                        <tr
                          key={unit.id}
                          className={cn(checked ? 'bg-indigo-50/30' : 'hover:bg-slate-50/60')}
                        >
                          <td className="px-3.5 py-2.5">
                            <input
                              type="checkbox"
                              aria-label={`Select ${unit.barcode} for printing`}
                              checked={checked}
                              onChange={() =>
                                setSelectedPrintUnitIds((c) =>
                                  c.includes(unit.id)
                                    ? c.filter((id) => id !== unit.id)
                                    : [...c, unit.id],
                                )
                              }
                              className="h-4 w-4 rounded border-slate-300 text-indigo-600"
                            />
                          </td>
                          <td className="px-3.5 py-2.5 font-mono font-semibold text-slate-900">
                            {unit.barcode}
                          </td>
                          <td className="px-3.5 py-2.5 text-slate-700">
                            {unit.product.name}{' '}
                            <span className="font-mono text-[11px] text-slate-400">
                              {unit.product.sku}
                            </span>
                          </td>
                          <td className="px-3.5 py-2.5 font-mono text-slate-600">
                            {unit.batchNumberLabel || '—'}
                          </td>
                          <td className="px-3.5 py-2.5 text-right">
                            <Button
                              type="button"
                              size="sm"
                              variant="ghost"
                              className="h-7 px-2 text-xs"
                              disabled={isPrintingScanned}
                              onClick={() => void printScannedStickers([unit])}
                            >
                              <Printer className="mr-1 h-3 w-3" />
                              Print
                            </Button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {printTotalPages > 1 && (
                <div className="flex items-center justify-between text-xs text-slate-500">
                  <span>
                    Page {safePrintPage} of {printTotalPages} ({filteredPrintUnits.length} units)
                  </span>
                  <div className="flex items-center gap-1">
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={safePrintPage <= 1}
                      onClick={() => setPrintPage((p) => Math.max(1, p - 1))}
                    >
                      <ChevronLeft className="h-3.5 w-3.5" />
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={safePrintPage >= printTotalPages}
                      onClick={() => setPrintPage((p) => Math.min(printTotalPages, p + 1))}
                    >
                      <ChevronRight className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-4">
                <Button type="button" variant="outline" shortcut={['Alt', 'B']} shortcutLabel="Previous step" onClick={() => setStep(2)}>
                  <ArrowLeft className="mr-2 h-4 w-4" />
                  Back to Scanning
                </Button>
                <Button type="button" shortcut={['Alt', 'N']} shortcutLabel="Next step" onClick={() => setStep(4)}>
                  Continue to Dispatch Details
                  <ArrowRight className="ml-2 h-4 w-4" />
                </Button>
              </div>
            </CardContent>
          </Card>
        )}

        {/* STEP 4: DISPATCH DETAILS */}
        {step === 4 && selectedOrder && (
          <Card className="mx-auto max-w-3xl overflow-hidden border-slate-200/90 shadow-sm">
            <CardHeader className="border-b border-slate-100 bg-slate-50/60 pb-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <CardTitle className="text-base font-semibold text-slate-900">
                    Dispatch Details
                  </CardTitle>
                  <p className="mt-0.5 text-xs text-slate-500">
                    Driver, vehicle, and delivery destination for{' '}
                    <span className="font-mono font-medium text-slate-700">
                      {selectedOrder.order.orderNumber}
                    </span>
                    .
                  </p>
                </div>
                <Badge variant="info">{totalScanned} units</Badge>
              </div>
            </CardHeader>

            <CardContent className="space-y-5 p-6">
              <div className="grid gap-4 sm:grid-cols-2">
                <label className="space-y-1.5 text-xs font-semibold text-slate-700">
                  <span>
                    Delivery person <span className="text-rose-600">*</span>
                  </span>
                  <div className="relative">
                    <User className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <Input
                      required
                      maxLength={255}
                      value={deliveryPerson}
                      onChange={(e) => setDeliveryPerson(e.target.value)}
                      placeholder="Full name of driver or courier"
                      className="pl-9"
                    />
                  </div>
                </label>

                <label className="space-y-1.5 text-xs font-semibold text-slate-700">
                  <span>Contact number</span>
                  <div className="relative">
                    <Phone className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <Input
                      maxLength={50}
                      value={deliveryPersonContact}
                      onChange={(e) => setDeliveryPersonContact(e.target.value)}
                      placeholder="e.g. 077 123 4567"
                      className="pl-9"
                    />
                  </div>
                </label>

                <label className="space-y-1.5 text-xs font-semibold text-slate-700 sm:col-span-2">
                  <span>Vehicle registration</span>
                  <div className="relative sm:max-w-xs">
                    <Truck className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <Input
                      maxLength={50}
                      value={vehicleNumber}
                      onChange={(e) => setVehicleNumber(e.target.value)}
                      placeholder="e.g. WP CAB-1234"
                      className="pl-9"
                    />
                  </div>
                </label>

                <label className="space-y-1.5 text-xs font-semibold text-slate-700 sm:col-span-2">
                  <span>
                    Delivery address <span className="text-rose-600">*</span>
                  </span>
                  <div className="relative">
                    <MapPin className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-slate-400" />
                    <Textarea
                      required
                      rows={3}
                      maxLength={1000}
                      value={address}
                      onChange={(e) => setAddress(e.target.value)}
                      placeholder="Delivery address"
                      className="pl-9"
                    />
                  </div>
                </label>

                <label className="space-y-1.5 text-xs font-semibold text-slate-700 sm:col-span-2">
                  <div className="flex items-center justify-between">
                    <span>
                      Dispatch notes{' '}
                      <span className="font-normal text-slate-400">(optional)</span>
                    </span>
                    <span className="text-[11px] font-normal text-slate-400">
                      {dispatchNote.length} / 2000
                    </span>
                  </div>
                  <Textarea
                    rows={3}
                    maxLength={2000}
                    value={dispatchNote}
                    onChange={(e) => setDispatchNote(e.target.value)}
                    placeholder="Handling instructions..."
                  />
                </label>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-4">
                <Button type="button" variant="outline" shortcut={['Alt', 'B']} shortcutLabel="Previous step" onClick={() => setStep(3)}>
                  <ArrowLeft className="mr-2 h-4 w-4" />
                  Back to Print Barcodes
                </Button>
                <Button
                  type="button"
                  shortcut={['Alt', 'N']}
                  shortcutLabel="Next step"
                  onClick={() => {
                    if (!deliveryPerson.trim() || !address.trim()) {
                      toast.error('Delivery person and delivery address are required.');
                      return;
                    }
                    setStep(5);
                  }}
                >
                  Review Delivery Note
                  <ArrowRight className="ml-2 h-4 w-4" />
                </Button>
              </div>
            </CardContent>
          </Card>
        )}

        {/* STEP 5: REVIEW AND CREATE DELIVERY NOTE */}
        {step === 5 && selectedOrder && (
          <div className="space-y-5">
            <div className="grid gap-5 lg:grid-cols-2">
              <Card className="border-slate-200/90 shadow-sm">
                <CardHeader className="border-b border-slate-100 bg-slate-50/60 pb-3">
                  <div className="flex items-center justify-between">
                    <CardTitle className="text-sm font-semibold text-slate-900">
                      Sales Order &amp; Customer
                    </CardTitle>
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      className="h-7 text-xs"
                      onClick={() => setStep(1)}
                    >
                      <Edit3 className="mr-1 h-3.5 w-3.5" />
                      Change
                    </Button>
                  </div>
                </CardHeader>
                <CardContent className="space-y-2 p-5 text-xs">
                  <div className="flex justify-between">
                    <span className="text-slate-500">Order</span>
                    <span className="font-mono font-semibold text-slate-900">
                      {selectedOrder.order.orderNumber}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">Customer</span>
                    <span className="font-medium text-slate-800">
                      {selectedOrder.order.customer.companyName}
                    </span>
                  </div>
                  <div className="flex justify-between border-t border-slate-100 pt-2">
                    <span className="font-medium text-slate-600">Total Dispatch Quantity</span>
                    <span className="font-mono text-sm font-bold text-indigo-700">
                      {totalScanned} unit{totalScanned === 1 ? '' : 's'}
                    </span>
                  </div>
                </CardContent>
              </Card>

              <Card className="border-slate-200/90 shadow-sm">
                <CardHeader className="border-b border-slate-100 bg-slate-50/60 pb-3">
                  <div className="flex items-center justify-between">
                    <CardTitle className="text-sm font-semibold text-slate-900">
                      Dispatch Details
                    </CardTitle>
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      className="h-7 text-xs"
                      onClick={() => setStep(4)}
                    >
                      <Edit3 className="mr-1 h-3.5 w-3.5" />
                      Edit
                    </Button>
                  </div>
                </CardHeader>
                <CardContent className="space-y-2 p-5 text-xs">
                  <div className="flex justify-between">
                    <span className="text-slate-500">Delivery Person</span>
                    <span className="font-medium text-slate-900">{deliveryPerson.trim()}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">Contact / Vehicle</span>
                    <span className="text-slate-700">
                      {[deliveryPersonContact.trim(), vehicleNumber.trim()]
                        .filter(Boolean)
                        .join(' · ') || '—'}
                    </span>
                  </div>
                  <div className="border-t border-slate-100 pt-2">
                    <span className="text-slate-500">Address:</span>{' '}
                    <span className="text-slate-800">{address.trim()}</span>
                  </div>
                  {dispatchNote.trim() && (
                    <div>
                      <span className="text-slate-500">Notes:</span>{' '}
                      <span className="text-slate-700">{dispatchNote.trim()}</span>
                    </div>
                  )}
                </CardContent>
              </Card>
            </div>

            <Card className="border-slate-200/90 shadow-sm">
              <CardHeader className="border-b border-slate-100 bg-slate-50/60 pb-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <ClipboardCheck className="h-4 w-4 text-indigo-600" />
                    <CardTitle className="text-sm font-semibold text-slate-900">
                      Scanned Units ({units.length})
                    </CardTitle>
                  </div>
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    className="h-7 text-xs"
                    onClick={() => setStep(2)}
                  >
                    <Edit3 className="mr-1 h-3.5 w-3.5" />
                    Edit Scans
                  </Button>
                </div>
              </CardHeader>
              <CardContent className="space-y-4 p-5">
                <div className="overflow-x-auto rounded-lg border border-slate-200">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b bg-slate-50 uppercase tracking-wide text-slate-500">
                      <tr>
                        <th className="px-3.5 py-2">Barcode</th>
                        <th className="px-3.5 py-2">Product</th>
                        <th className="px-3.5 py-2">Batch</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {pagedReviewUnits.map((unit) => (
                        <tr key={unit.id}>
                          <td className="px-3.5 py-2 font-mono font-semibold text-slate-900">
                            {unit.barcode}
                          </td>
                          <td className="px-3.5 py-2 text-slate-700">
                            {unit.product.name}{' '}
                            <span className="font-mono text-[11px] text-slate-400">
                              {unit.product.sku}
                            </span>
                          </td>
                          <td className="px-3.5 py-2 font-mono text-slate-600">
                            {unit.batchNumberLabel || '—'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {reviewTotalPages > 1 && (
                  <div className="flex items-center justify-between text-xs text-slate-500">
                    <span>
                      Page {safeReviewPage} of {reviewTotalPages}
                    </span>
                    <div className="flex gap-1">
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={safeReviewPage <= 1}
                        onClick={() => setReviewPage((p) => Math.max(1, p - 1))}
                      >
                        <ChevronLeft className="h-3.5 w-3.5" />
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={safeReviewPage >= reviewTotalPages}
                        onClick={() => setReviewPage((p) => Math.min(reviewTotalPages, p + 1))}
                      >
                        <ChevronRight className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4">
                  <Button type="button" variant="outline" shortcut={['Alt', 'B']} shortcutLabel="Previous step" onClick={() => setStep(4)}>
                    <ArrowLeft className="mr-2 h-4 w-4" />
                    Back to Dispatch Details
                  </Button>
                  <div className="flex flex-wrap items-center gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => navigate('/inventory/delivery-notes')}
                    >
                      Cancel
                    </Button>
                    <ConfirmButton
                      id="dn-dispatch-submit-btn"
                      type="button"
                      disabled={!selectedOrder || units.length === 0 || create.isPending}
                      shortcut={['Ctrl', 'Enter']}
                      shortcutLabel="Create & Dispatch Delivery Note"
                      confirmTitle="Confirm Delivery Note Dispatch?"
                      confirmMessage={`Create and dispatch a Delivery Note for Order ${selectedOrder?.order.orderNumber ?? ''} with ${units.length} scanned unit(s) via ${deliveryPerson.trim() || 'assigned driver'}? Physical units will immediately move to DISPATCH status.`}
                      confirmText="Yes, Create & Dispatch"
                      onConfirm={() => {
                        const form = document.querySelector('form');
                        if (form) form.requestSubmit();
                      }}
                      className="gap-1.5"
                    >
                      {create.isPending ? (
                        <>
                          <Loader2 className="mr-1 h-4 w-4 animate-spin" />
                          Dispatching...
                        </>
                      ) : (
                        <>
                          <Truck className="h-4 w-4" />
                          <span>Create &amp; Dispatch Delivery Note</span>
                        </>
                      )}
                    </ConfirmButton>
                  </div>
                </div>
              </CardContent>
            </Card>
          </div>
        )}
      </form>
      {batchSwitch && selectedOrder && (
        <BatchSwitchDialog
          fromBatchId={batchSwitch.fromBatchId}
          productId={batchSwitch.line.productId}
          maxQuantity={batchSwitch.maxQuantity}
          description={`Move outstanding ${batchSwitch.line.productName} units to another batch. The approved price and discount stay on the order.`}
          onClose={() => setBatchSwitch(null)}
          onSwitch={async payload => {
            const orderId = selectedOrder.order.id;
            const lineId = batchSwitch.line.id;
            const result = await apiPost<{ reservations: EligibleDispatchOrder['order']['items'][number]['reservations'] }>(
              `/delivery-notes/orders/${orderId}/lines/${lineId}/switch-batch`,
              { ...payload, fromBatchId: batchSwitch.fromBatchId, expectedSourceQuantity: batchSwitch.expectedSourceQuantity },
            );
            setSelectedOrder(current => current?.order.id === orderId ? {
              ...current,
              order: {
                ...current.order,
                items: current.order.items.map(line => line.id === lineId ? { ...line, reservations: result.reservations } : line),
              },
            } : current);
            setScanFeedback(null);
            void queryClient.invalidateQueries({ queryKey: ['delivery-notes'] });
            void queryClient.invalidateQueries({ queryKey: ['batch-switch-choices'] });
            void queryClient.invalidateQueries({ queryKey: ['orderable-batches'] });
            toast.success('Batch reservation switched.');
          }}
        />
      )}
    </main>
  );
}

export default DeliveryNoteCreatePage;
