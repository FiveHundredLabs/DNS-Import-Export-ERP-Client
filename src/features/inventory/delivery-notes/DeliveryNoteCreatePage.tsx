import { FormEvent, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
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
import { PageHeader } from '../../../components/common/PageHeader';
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
import { apiGet, extractErrorMessage } from '../../../api/client';
import { printerService } from '../../../services/PrinterService';
import { cn } from '../../../utils/cn';

type WizardStep = 1 | 2 | 3 | 4;

interface ScanFeedback {
  type: 'success' | 'error' | 'warning';
  message: string;
  barcode?: string;
}

type ScannedUnit = InventoryUnitApi & {
  orderProductId: string;
  batchNumberLabel?: string | null;
};

export function DeliveryNoteCreatePage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { rawUser } = useAuth();

  const [step, setStep] = useState<WizardStep>(1);
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [selectedOrder, setSelectedOrder] = useState<EligibleDispatchOrder | null>(null);
  const [units, setUnits] = useState<ScannedUnit[]>([]);
  const [lineId, setLineId] = useState('');
  const [scanFeedback, setScanFeedback] = useState<ScanFeedback | null>(null);

  // Secondary optional barcode browse & reprint panel
  const [showBarcodeUtility, setShowBarcodeUtility] = useState(false);
  const [utilityLineId, setUtilityLineId] = useState('');
  const [pickPage, setPickPage] = useState(1);
  const [printingBarcode, setPrintingBarcode] = useState<string | null>(null);

  const [barcode, setBarcode] = useState('');
  const [deliveryPerson, setDeliveryPerson] = useState('');
  const [deliveryPersonContact, setDeliveryPersonContact] = useState('');
  const [vehicleNumber, setVehicleNumber] = useState('');
  const [address, setAddress] = useState('');
  const [dispatchNote, setDispatchNote] = useState('');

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

  // Default utility line when expanding optional barcode viewer
  useEffect(() => {
    if (showBarcodeUtility && !utilityLineId && openOrderLines.length > 0) {
      setUtilityLineId(lineId || openOrderLines[0].id);
      setPickPage(1);
    }
  }, [showBarcodeUtility, utilityLineId, openOrderLines, lineId]);

  // Autofocus scanner whenever user enters Step 2
  useEffect(() => {
    if (step === 2) {
      const timer = setTimeout(() => scannerInputRef.current?.focus(), 60);
      return () => clearTimeout(timer);
    }
  }, [step]);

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
      setScanFeedback(null);
      setAddress(row.order.customer.registrationAddress || '');
    }
    setSelectedOrder(row);
  };

  const scanBarcode = async (overrideCode?: string) => {
    const code = (overrideCode ?? barcode).trim();
    if (!code || !selectedOrder) return;

    // Quick local duplicate check before network roundtrip
    if (units.some((existing) => existing.barcode.toLowerCase() === code.toLowerCase())) {
      const msg = `Barcode ${code} is already scanned on this Delivery Note.`;
      setScanFeedback({ type: 'warning', message: msg, barcode: code });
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
          `Unit ${unit.barcode} (${unit.product.name}) does not belong to Sales Order ${selectedOrder.order.orderNumber}.`,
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
          'This batch is reserved on multiple order lines. Choose the target order line below and scan again.',
        );
      }
      if (!lines.length) {
        const targetItem =
          selectedOrder.order.items.find((item) => item.id === lineId) ??
          selectedOrder.order.items.find((item) => item.productId === unit.productId);
        const expected = targetItem?.reservations
          ?.map((row) => row.stockBatch?.batchNumber)
          .filter(Boolean)
          .join(', ');
        throw new Error(
          expected
            ? `No remaining reservation for ${unit.barcode}. Expected batch: ${expected}.`
            : `No remaining open quantity for ${unit.barcode} on this Sales Order.`,
        );
      }
      if (units.some((existing) => existing.id === unit.id)) {
        const msg = `Barcode ${unit.barcode} is already scanned on this Delivery Note.`;
        setScanFeedback({ type: 'warning', message: msg, barcode: unit.barcode });
        toast.error(msg);
        setBarcode('');
        scannerInputRef.current?.focus();
        return;
      }

      const matchedLine = lines[0];
      const matchedReservationBatch = matchedLine.reservations?.find(
        (r) => r.stockBatchId === unit.stockBatchId,
      )?.stockBatch?.batchNumber;

      setUnits((current) => [
        ...current,
        {
          ...unit,
          orderProductId: matchedLine.id,
          batchNumberLabel:
            matchedReservationBatch ?? matchedLine.batchNumber ?? unit.batchNumber ?? null,
        },
      ]);
      setBarcode('');
      setScanFeedback({
        type: 'success',
        message: `Added ${unit.barcode} (${unit.product.name})`,
        barcode: unit.barcode,
      });
      toast.success(`${unit.barcode} added to this dispatch.`);
    } catch (error) {
      const msg = extractErrorMessage(error, 'Barcode could not be validated.');
      setScanFeedback({ type: 'error', message: msg, barcode: code });
      toast.error(msg);
    } finally {
      scannerInputRef.current?.focus();
    }
  };

  const reprintSingleBarcode = async (unitBarcode: string) => {
    if (!activeUtilityLine) return;
    setPrintingBarcode(unitBarcode);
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
      setPrintingBarcode(null);
    }
  };

  const reprintVisibleBarcodes = async () => {
    if (!activeUtilityLine || !picks.data?.units.length) return;
    setPrintingBarcode('BATCH');
    try {
      await printerService.printBarcodeStickers(
        picks.data.units.map((u) => ({
          productName: activeUtilityLine.productName,
          sku: activeUtilityLine.productCode,
          unitBarcode: u.barcode,
        })),
      );
    } catch (error) {
      toast.error(extractErrorMessage(error, 'Failed to print barcode stickers.'));
    } finally {
      setPrintingBarcode(null);
    }
  };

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
      setStep(3);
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

  if (!['STOCK_KEEPER', 'STOCK_MANAGER'].includes(rawUser?.role ?? '')) {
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
  const dispatchDetailsValid = Boolean(deliveryPerson.trim() && address.trim());

  const canJumpToStep = (target: WizardStep) => {
    if (target === 1) return true;
    if (target === 2) return Boolean(selectedOrder);
    if (target === 3) return Boolean(selectedOrder && units.length > 0);
    if (target === 4) return Boolean(selectedOrder && units.length > 0 && dispatchDetailsValid);
    return false;
  };

  const stepsMeta: Array<{ num: WizardStep; title: string; subtitle: string; done: boolean }> = [
    {
      num: 1,
      title: 'Select Sales Order',
      subtitle: selectedOrder ? selectedOrder.order.orderNumber : 'Choose an eligible order',
      done: Boolean(selectedOrder) && step > 1,
    },
    {
      num: 2,
      title: 'Scan Physical Units',
      subtitle: selectedOrder
        ? `${totalScanned} of ${totalRemaining} unit${totalRemaining === 1 ? '' : 's'} scanned`
        : 'Scan unit barcodes',
      done: totalScanned > 0 && step > 2,
    },
    {
      num: 3,
      title: 'Dispatch Details',
      subtitle: dispatchDetailsValid ? deliveryPerson.trim() : 'Driver & address',
      done: dispatchDetailsValid && step > 3,
    },
    {
      num: 4,
      title: 'Review & Dispatch',
      subtitle: 'Verify & create note',
      done: false,
    },
  ];

  return (
    <main className="w-full space-y-6 px-4 py-5 sm:px-6 lg:px-8">
      <PageHeader
        title="Create Delivery Note"
        subtitle="Select an approved order, scan physical unit barcodes, enter dispatch details, and confirm delivery dispatch."
        backUrl="/inventory/delivery-notes"
        backLabel="Delivery Notes"
      />

      {/* Interactive Stepper */}
      <nav
        aria-label="Delivery Note creation steps"
        className="grid gap-2.5 rounded-xl border border-slate-200/90 bg-white p-3 shadow-sm sm:grid-cols-2 lg:grid-cols-4"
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
                'flex items-center gap-3 rounded-lg px-3 py-2.5 text-left transition-all',
                isCurrent && 'bg-indigo-50/80 ring-1 ring-indigo-200',
                !isCurrent && item.done && 'bg-emerald-50/50 hover:bg-emerald-50',
                !isCurrent && !item.done && reachable && 'hover:bg-slate-50',
                !reachable && 'cursor-not-allowed opacity-55',
              )}
            >
              <span
                className={cn(
                  'flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-bold transition-colors',
                  item.done
                    ? 'bg-emerald-600 text-white'
                    : isCurrent
                      ? 'bg-indigo-600 text-white'
                      : 'bg-slate-100 text-slate-500',
                )}
              >
                {item.done ? <Check className="h-4 w-4" /> : item.num}
              </span>
              <span className="min-w-0">
                <span
                  className={cn(
                    'block truncate text-xs font-semibold uppercase tracking-wide',
                    isCurrent
                      ? 'text-indigo-900'
                      : item.done
                        ? 'text-emerald-800'
                        : 'text-slate-600',
                  )}
                >
                  {item.title}
                </span>
                <span className="block truncate text-xs text-slate-500">{item.subtitle}</span>
              </span>
            </button>
          );
        })}
      </nav>

      <form onSubmit={submit} className="space-y-6">
        {/* STEP 1: SELECT SALES ORDER */}
        {step === 1 && (
          <Card className="overflow-hidden border-slate-200/90 shadow-sm">
            <CardHeader className="border-b border-slate-100 bg-slate-50/60 pb-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <CardTitle className="text-base font-semibold text-slate-900">
                    Step 1: Select an Eligible Sales Order
                  </CardTitle>
                  <p className="mt-0.5 text-xs text-slate-500">
                    Only approved or partially dispatched orders with open remaining quantities are
                    listed.
                  </p>
                </div>
                {ordersQuery.data && (
                  <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-600">
                    {ordersQuery.data.meta.total} eligible order
                    {ordersQuery.data.meta.total === 1 ? '' : 's'}
                  </span>
                )}
              </div>
            </CardHeader>

            <CardContent className="space-y-4 p-5">
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <Input
                  value={search}
                  onChange={(event) => {
                    setSearch(event.target.value);
                    setPage(1);
                  }}
                  placeholder="Search by order number, customer name, customer code, or PO..."
                  aria-label="Search eligible orders"
                  className="h-10 pl-9 pr-8"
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
                <div className="flex flex-col items-center gap-2.5 rounded-xl border border-rose-200 bg-rose-50/70 p-6 text-center text-sm text-rose-800">
                  <AlertCircle className="h-5 w-5 text-rose-600" />
                  <p className="font-medium">Eligible orders could not be loaded.</p>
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
                <div className="space-y-3">
                  {[1, 2, 3].map((i) => (
                    <div
                      key={i}
                      className="h-24 animate-pulse rounded-xl border border-slate-100 bg-slate-100/70"
                    />
                  ))}
                </div>
              ) : orderRows.length === 0 ? (
                <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-200 bg-slate-50/50 px-4 py-12 text-center">
                  <Package className="mb-2 h-9 w-9 text-slate-300" />
                  <p className="text-sm font-medium text-slate-700">No eligible orders found</p>
                  <p className="mt-1 text-xs text-slate-500">
                    {search.trim()
                      ? 'Try another order number, customer name, or PO reference.'
                      : 'Approved orders with remaining units to dispatch will appear here.'}
                  </p>
                </div>
              ) : (
                <div className="space-y-3">
                  {orderRows.map((row) => {
                    const isSelected = selectedOrder?.order.id === row.order.id;
                    const isPartialRejected =
                      row.order.status === 'PARTIALLY_DELIVERED' ||
                      row.hasPartiallyRejectedDeliveryNote;
                    const statusLabel = isPartialRejected
                      ? 'Partially Rejected'
                      : row.order.status === 'COMPLETED'
                        ? 'Completed · Remaining'
                        : 'Approved';
                    const statusVariant = isPartialRejected
                      ? 'warning'
                      : row.order.status === 'COMPLETED'
                        ? 'secondary'
                        : 'success';
                    const openItems = row.order.items.filter((item) => item.remainingQuantity > 0);

                    return (
                      <button
                        type="button"
                        key={row.order.id}
                        onClick={() => chooseOrder(row)}
                        aria-pressed={isSelected}
                        className={cn(
                          'group w-full rounded-xl border p-4 text-left transition-all',
                          isSelected
                            ? 'border-indigo-600 bg-indigo-50/40 shadow-sm ring-2 ring-indigo-600/15'
                            : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50/60',
                        )}
                      >
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div className="flex items-center gap-2.5">
                            <span
                              className={cn(
                                'flex h-5 w-5 shrink-0 items-center justify-center rounded-full border transition-colors',
                                isSelected
                                  ? 'border-indigo-600 bg-indigo-600 text-white'
                                  : 'border-slate-300 bg-white group-hover:border-slate-400',
                              )}
                            >
                              {isSelected && <Check className="h-3 w-3" />}
                            </span>
                            <span className="font-mono text-sm font-semibold text-slate-900">
                              {row.order.orderNumber}
                            </span>
                            <Badge variant={statusVariant}>{statusLabel}</Badge>
                          </div>

                          <span className="inline-flex items-center gap-1 rounded-full bg-indigo-50 px-2.5 py-0.5 text-xs font-semibold tabular-nums text-indigo-700">
                            <Package className="h-3 w-3" />
                            {row.totalRemainingQty} unit{row.totalRemainingQty === 1 ? '' : 's'}{' '}
                            remaining
                          </span>
                        </div>

                        <div className="mt-2 flex flex-wrap items-center gap-x-2.5 gap-y-1 pl-7 text-sm">
                          <span className="font-medium text-slate-800">
                            {row.order.customer.companyName}
                          </span>
                          <span className="font-mono text-xs text-slate-400">
                            {row.order.customer.customerCode}
                          </span>
                        </div>

                        {openItems.length > 0 && (
                          <div className="mt-3 grid gap-1.5 pl-7 sm:grid-cols-2 lg:grid-cols-3">
                            {openItems.map((item) => (
                              <div
                                key={item.id}
                                className={cn(
                                  'flex items-center justify-between gap-2 rounded-lg border px-2.5 py-1.5 text-xs',
                                  isSelected
                                    ? 'border-indigo-100 bg-white/90'
                                    : 'border-slate-100 bg-slate-50/80',
                                )}
                              >
                                <div className="min-w-0">
                                  <p className="truncate font-medium text-slate-800">
                                    {item.productName}
                                  </p>
                                  <p className="truncate font-mono text-[11px] text-slate-500">
                                    {item.batchNumber ?? item.productCode}
                                  </p>
                                </div>
                                <span className="shrink-0 rounded bg-slate-100 px-1.5 py-0.5 text-[11px] font-semibold tabular-nums text-slate-700">
                                  {item.remainingQuantity} left
                                </span>
                              </div>
                            ))}
                          </div>
                        )}
                      </button>
                    );
                  })}
                </div>
              )}

              {/* Footer: Pagination & Next */}
              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4">
                {ordersQuery.data && ordersQuery.data.meta.total > 0 ? (
                  <div className="flex items-center gap-2 text-xs text-slate-500">
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={page <= 1 || ordersQuery.isPlaceholderData}
                      onClick={() => setPage((value) => Math.max(1, value - 1))}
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
                      onClick={() => setPage((value) => value + 1)}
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
                  <Button
                    type="button"
                    disabled={!selectedOrder}
                    onClick={() => setStep(2)}
                  >
                    Continue to Scan Units
                    <ArrowRight className="ml-2 h-4 w-4" />
                  </Button>
                </div>
              </div>
            </CardContent>
          </Card>
        )}

        {/* STEP 2: SCAN PHYSICAL UNITS (+ SECONDARY COLLAPSIBLE BARCODE VIEWER/REPRINT) */}
        {step === 2 && selectedOrder && (
          <div className="space-y-5">
            {/* Selected Order Summary Banner */}
            <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-slate-200/90 bg-white px-5 py-3.5 shadow-sm">
              <div className="flex flex-wrap items-center gap-3">
                <span className="font-mono text-sm font-bold text-slate-900">
                  {selectedOrder.order.orderNumber}
                </span>
                <span className="text-sm text-slate-600">
                  {selectedOrder.order.customer.companyName}
                </span>
                <span className="font-mono text-xs text-slate-400">
                  {selectedOrder.order.customer.customerCode}
                </span>
              </div>
              <div className="flex items-center gap-3">
                <div className="text-right">
                  <span className="text-xs font-medium text-slate-500">Dispatch Progress</span>
                  <p className="font-mono text-sm font-bold tabular-nums text-indigo-700">
                    {totalScanned} / {totalRemaining} units scanned
                  </p>
                </div>
                <Button type="button" size="sm" variant="outline" onClick={() => setStep(1)}>
                  Change Order
                </Button>
              </div>
            </div>

            <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1.25fr)_380px]">
              {/* Primary Left Area: Barcode Scanner Hero + Scanned Units */}
              <div className="space-y-5">
                {/* PRIMARY ACTION: BARCODE SCANNER HERO */}
                <Card className="overflow-hidden border-indigo-200/90 bg-gradient-to-b from-indigo-50/50 via-white to-white shadow-sm">
                  <CardHeader className="pb-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2.5">
                        <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-indigo-600 text-white shadow-sm">
                          <ScanLine className="h-5 w-5" />
                        </span>
                        <div>
                          <CardTitle className="text-base font-semibold text-slate-900">
                            Scan Physical Unit Barcodes
                          </CardTitle>
                          <p className="text-xs text-slate-500">
                            Scan each item with a barcode scanner or enter the barcode and press
                            Enter.
                          </p>
                        </div>
                      </div>
                      <Badge variant={totalScanned > 0 ? 'success' : 'secondary'}>
                        {totalScanned} scanned
                      </Badge>
                    </div>
                  </CardHeader>

                  <CardContent className="space-y-4">
                    <div className="flex flex-col gap-2.5 sm:flex-row">
                      <div className="relative flex-1">
                        <Barcode className="pointer-events-none absolute left-3.5 top-1/2 h-5 w-5 -translate-y-1/2 text-indigo-500" />
                        <Input
                          ref={scannerInputRef}
                          autoFocus
                          disabled={lookup.isPending}
                          value={barcode}
                          onChange={(event) => setBarcode(event.target.value)}
                          onKeyDown={(event) => {
                            if (event.key === 'Enter') {
                              event.preventDefault();
                              void scanBarcode();
                            }
                          }}
                          placeholder="Ready to scan unit barcode..."
                          aria-label="Unit barcode"
                          className="h-12 border-indigo-200 bg-white pl-11 font-mono text-base shadow-sm focus:border-indigo-500 focus:ring-indigo-500/20"
                        />
                      </div>
                      <Button
                        type="button"
                        size="lg"
                        disabled={!barcode.trim() || lookup.isPending}
                        onClick={() => void scanBarcode()}
                        className="h-12 px-6"
                      >
                        {lookup.isPending ? (
                          <>
                            <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                            Checking...
                          </>
                        ) : (
                          'Add Unit'
                        )}
                      </Button>
                    </div>

                    {/* Subtle order-line target selector only if multiple open lines exist */}
                    {openOrderLines.length > 1 && (
                      <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600">
                        <label htmlFor="scan-target-line" className="font-medium text-slate-500">
                          Target line:
                        </label>
                        <select
                          id="scan-target-line"
                          value={lineId}
                          onChange={(e) => setLineId(e.target.value)}
                          className="h-8 max-w-full rounded-md border border-slate-200 bg-white px-2.5 text-xs text-slate-700"
                        >
                          <option value="">Auto-match scanned batch (recommended)</option>
                          {openOrderLines.map((item) => (
                            <option key={item.id} value={item.id}>
                              {item.productName} ({item.productCode}) ·{' '}
                              {item.batchNumber ?? 'Legacy'} · {item.remainingQuantity} left
                            </option>
                          ))}
                        </select>
                      </div>
                    )}

                    {/* Instant Scan Feedback Banner */}
                    {scanFeedback && (
                      <div
                        role={scanFeedback.type === 'error' ? 'alert' : 'status'}
                        className={cn(
                          'flex items-start gap-2.5 rounded-lg border px-3.5 py-2.5 text-xs font-medium',
                          scanFeedback.type === 'success' &&
                            'border-emerald-200 bg-emerald-50 text-emerald-800',
                          scanFeedback.type === 'warning' &&
                            'border-amber-200 bg-amber-50 text-amber-800',
                          scanFeedback.type === 'error' &&
                            'border-rose-200 bg-rose-50 text-rose-800',
                        )}
                      >
                        {scanFeedback.type === 'success' ? (
                          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                        ) : (
                          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                        )}
                        <span className="flex-1">{scanFeedback.message}</span>
                        <button
                          type="button"
                          onClick={() => setScanFeedback(null)}
                          aria-label="Dismiss scan message"
                          className="opacity-70 hover:opacity-100"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    )}
                  </CardContent>
                </Card>

                {/* Scanned Physical Units List */}
                <Card className="border-slate-200/90 shadow-sm">
                  <CardHeader className="border-b border-slate-100 bg-slate-50/60 pb-3.5">
                    <div className="flex items-center justify-between gap-2">
                      <CardTitle className="text-sm font-semibold text-slate-900">
                        Scanned Physical Units ({units.length})
                      </CardTitle>
                      {units.length > 0 && (
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          className="h-7 text-xs text-rose-600 hover:bg-rose-50 hover:text-rose-700"
                          onClick={() => {
                            setUnits([]);
                            setScanFeedback(null);
                          }}
                        >
                          Clear all
                        </Button>
                      )}
                    </div>
                  </CardHeader>
                  <CardContent className="p-4">
                    {units.length === 0 ? (
                      <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/50 py-10 text-center">
                        <Barcode className="mx-auto mb-2 h-8 w-8 text-slate-300" />
                        <p className="text-sm font-medium text-slate-700">No units scanned yet</p>
                        <p className="mt-1 text-xs text-slate-500">
                          Scan physical unit barcodes above. Stock changes only when the Delivery
                          Note is created.
                        </p>
                      </div>
                    ) : (
                      <div className="max-h-96 overflow-y-auto rounded-lg border border-slate-200">
                        <table className="w-full text-left text-sm">
                          <thead className="sticky top-0 border-b bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
                            <tr>
                              <th className="px-3.5 py-2.5">Barcode</th>
                              <th className="px-3.5 py-2.5">Product</th>
                              <th className="px-3.5 py-2.5">Batch</th>
                              <th className="px-3.5 py-2.5 text-right">Action</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {units.map((unit) => (
                              <tr key={unit.id} className="hover:bg-slate-50/70">
                                <td className="px-3.5 py-2.5 font-mono text-xs font-semibold text-slate-900">
                                  {unit.barcode}
                                </td>
                                <td className="px-3.5 py-2.5">
                                  <p className="text-xs font-medium text-slate-800">
                                    {unit.product.name}
                                  </p>
                                  <p className="font-mono text-[11px] text-slate-500">
                                    {unit.product.sku}
                                  </p>
                                </td>
                                <td className="px-3.5 py-2.5 font-mono text-xs text-slate-600">
                                  {unit.batchNumberLabel || '—'}
                                </td>
                                <td className="px-3.5 py-2.5 text-right">
                                  <Button
                                    type="button"
                                    size="icon-sm"
                                    variant="ghost"
                                    aria-label={`Remove ${unit.barcode}`}
                                    onClick={() =>
                                      setUnits((current) =>
                                        current.filter((item) => item.id !== unit.id),
                                      )
                                    }
                                  >
                                    <Trash2 className="h-4 w-4 text-rose-600" />
                                  </Button>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </CardContent>
                </Card>

                {/* SECONDARY COLLAPSIBLE SECTION: VIEW OR REPRINT UNIT BARCODES (OPTIONAL) */}
                <div className="overflow-hidden rounded-xl border border-slate-200 bg-slate-50/60">
                  <button
                    type="button"
                    onClick={() => setShowBarcodeUtility((prev) => !prev)}
                    aria-expanded={showBarcodeUtility}
                    className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left transition-colors hover:bg-slate-100/70"
                  >
                    <div className="flex items-center gap-2.5">
                      <Printer className="h-4 w-4 text-slate-500" />
                      <div>
                        <span className="text-xs font-semibold text-slate-700">
                          View or Reprint Available Unit Barcodes{' '}
                          <span className="font-normal text-slate-400">(Optional)</span>
                        </span>
                        <p className="text-[11px] text-slate-500">
                          Browse eligible barcodes for a product &amp; batch or reprint damaged
                          labels.
                        </p>
                      </div>
                    </div>
                    {showBarcodeUtility ? (
                      <ChevronUp className="h-4 w-4 shrink-0 text-slate-500" />
                    ) : (
                      <ChevronDown className="h-4 w-4 shrink-0 text-slate-500" />
                    )}
                  </button>

                  {showBarcodeUtility && (
                    <div className="space-y-3 border-t border-slate-200 bg-white p-4">
                      <div className="flex flex-col gap-2.5 sm:flex-row sm:items-end sm:justify-between">
                        <label className="block flex-1 space-y-1 text-xs font-medium text-slate-700">
                          Product &amp; Batch Line
                          <select
                            className="h-9 w-full rounded-md border border-slate-200 bg-white px-2.5 text-xs text-slate-800"
                            value={activeUtilityLineId}
                            onChange={(e) => {
                              setUtilityLineId(e.target.value);
                              setPickPage(1);
                            }}
                          >
                            {openOrderLines.map((item) => (
                              <option key={item.id} value={item.id}>
                                {item.productName} ({item.productCode}) ·{' '}
                                {item.batchNumber ?? 'Legacy product-level'} ·{' '}
                                {item.remainingQuantity} remaining
                              </option>
                            ))}
                          </select>
                        </label>

                        {picks.data && picks.data.units.length > 0 && (
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            disabled={printingBarcode !== null}
                            onClick={() => void reprintVisibleBarcodes()}
                            className="h-9 shrink-0 text-xs"
                          >
                            <Printer className="mr-1.5 h-3.5 w-3.5" />
                            {printingBarcode === 'BATCH'
                              ? 'Printing...'
                              : `Reprint Shown (${picks.data.units.length})`}
                          </Button>
                        )}
                      </div>

                      {picks.isError ? (
                        <div className="flex items-center justify-between rounded-lg bg-rose-50 px-3 py-2 text-xs text-rose-800">
                          <span>Could not load available unit barcodes.</span>
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            onClick={() => void picks.refetch()}
                          >
                            Retry
                          </Button>
                        </div>
                      ) : picks.isPending ? (
                        <div className="space-y-2 py-2">
                          {[1, 2, 3].map((i) => (
                            <div key={i} className="h-9 animate-pulse rounded bg-slate-100" />
                          ))}
                        </div>
                      ) : !picks.data?.units.length ? (
                        <p className="rounded-lg border border-dashed py-5 text-center text-xs text-slate-500">
                          No available pickable barcodes on this page.
                        </p>
                      ) : (
                        <div className="divide-y divide-slate-100 rounded-lg border border-slate-200">
                          {picks.data.units.map((row) => {
                            const alreadyScanned = units.some((u) => u.id === row.id);
                            return (
                              <div
                                key={row.id}
                                className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-xs"
                              >
                                <div className="min-w-0">
                                  <span className="font-mono font-semibold text-slate-900">
                                    {row.barcode}
                                  </span>
                                  {row.stockBatch?.batchNumber && (
                                    <span className="ml-2 font-mono text-[11px] text-slate-500">
                                      Batch {row.stockBatch.batchNumber}
                                    </span>
                                  )}
                                  {alreadyScanned && (
                                    <Badge variant="success" className="ml-2">
                                      Scanned
                                    </Badge>
                                  )}
                                </div>
                                <div className="flex items-center gap-1.5">
                                  {!alreadyScanned && (
                                    <Button
                                      type="button"
                                      size="sm"
                                      variant="ghost"
                                      className="h-7 px-2 text-xs text-indigo-700 hover:bg-indigo-50"
                                      onClick={() => {
                                        setBarcode(row.barcode);
                                        scannerInputRef.current?.focus();
                                      }}
                                    >
                                      Fill Scanner
                                    </Button>
                                  )}
                                  <Button
                                    type="button"
                                    size="sm"
                                    variant="outline"
                                    className="h-7 px-2 text-xs"
                                    disabled={printingBarcode !== null}
                                    onClick={() => void reprintSingleBarcode(row.barcode)}
                                  >
                                    <Printer className="mr-1 h-3 w-3" />
                                    {printingBarcode === row.barcode ? 'Printing...' : 'Reprint'}
                                  </Button>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}

                      {picks.data && (pickPage > 1 || picks.data.hasNext) && (
                        <div className="flex items-center justify-end gap-1.5">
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

              {/* Right Column: Order Line Progress + Step Actions */}
              <aside className="space-y-5 xl:sticky xl:top-6">
                <Card className="border-slate-200/90 shadow-sm">
                  <CardHeader className="border-b border-slate-100 bg-slate-50/60 pb-3.5">
                    <CardTitle className="text-sm font-semibold text-slate-900">
                      Order Items Progress
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-3 p-4">
                    {openOrderLines.map((item) => {
                      const scannedCount = units.filter(
                        (unit) => unit.orderProductId === item.id,
                      ).length;
                      const pct = Math.min(
                        100,
                        Math.round((scannedCount / Math.max(1, item.remainingQuantity)) * 100),
                      );
                      const complete = scannedCount >= item.remainingQuantity;
                      return (
                        <div
                          key={item.id}
                          className={cn(
                            'rounded-lg border p-3',
                            complete
                              ? 'border-emerald-200 bg-emerald-50/40'
                              : 'border-slate-100 bg-slate-50/60',
                          )}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <p className="truncate text-xs font-semibold text-slate-900">
                                {item.productName}
                              </p>
                              <p className="truncate font-mono text-[11px] text-slate-500">
                                {item.productCode}
                                {item.batchNumber ? ` · ${item.batchNumber}` : ''}
                              </p>
                            </div>
                            <span
                              className={cn(
                                'shrink-0 font-mono text-xs font-bold tabular-nums',
                                complete ? 'text-emerald-700' : 'text-slate-800',
                              )}
                            >
                              {scannedCount} / {item.remainingQuantity}
                            </span>
                          </div>
                          <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-200">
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
                    onClick={() => setStep(3)}
                    className="w-full"
                  >
                    Continue to Dispatch Details
                    <ArrowRight className="ml-2 h-4 w-4" />
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => setStep(1)}
                    className="w-full"
                  >
                    <ArrowLeft className="mr-2 h-4 w-4" />
                    Back to Sales Orders
                  </Button>
                </div>
              </aside>
            </div>
          </div>
        )}

        {/* STEP 3: DISPATCH DETAILS */}
        {step === 3 && selectedOrder && (
          <Card className="mx-auto max-w-3xl overflow-hidden border-slate-200/90 shadow-sm">
            <CardHeader className="border-b border-slate-100 bg-slate-50/60 pb-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <CardTitle className="text-base font-semibold text-slate-900">
                    Step 3: Enter Dispatch Details
                  </CardTitle>
                  <p className="mt-0.5 text-xs text-slate-500">
                    Provide driver, vehicle, and delivery destination details for{' '}
                    <span className="font-mono font-medium text-slate-700">
                      {selectedOrder.order.orderNumber}
                    </span>
                    .
                  </p>
                </div>
                <Badge variant="info">
                  {totalScanned} unit{totalScanned === 1 ? '' : 's'} ready
                </Badge>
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
                      onChange={(event) => setDeliveryPerson(event.target.value)}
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
                      onChange={(event) => setDeliveryPersonContact(event.target.value)}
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
                      onChange={(event) => setVehicleNumber(event.target.value)}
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
                      onChange={(event) => setAddress(event.target.value)}
                      placeholder="Street address, city, and delivery landmarks"
                      className="pl-9"
                    />
                  </div>
                </label>

                <label className="space-y-1.5 text-xs font-semibold text-slate-700 sm:col-span-2">
                  <div className="flex items-center justify-between">
                    <span>
                      Dispatch notes / handling instructions{' '}
                      <span className="font-normal text-slate-400">(optional)</span>
                    </span>
                    <span className="text-[11px] font-normal tabular-nums text-slate-400">
                      {dispatchNote.length} / 2000
                    </span>
                  </div>
                  <Textarea
                    rows={3}
                    maxLength={2000}
                    value={dispatchNote}
                    onChange={(event) => setDispatchNote(event.target.value)}
                    placeholder="Fragile handling, gate access, or receiver instructions..."
                  />
                </label>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-4">
                <Button type="button" variant="outline" onClick={() => setStep(2)}>
                  <ArrowLeft className="mr-2 h-4 w-4" />
                  Back to Scanning
                </Button>
                <Button
                  type="button"
                  onClick={() => {
                    if (!deliveryPerson.trim() || !address.trim()) {
                      toast.error('Delivery person and delivery address are required.');
                      return;
                    }
                    setStep(4);
                  }}
                >
                  Review Delivery Note
                  <ArrowRight className="ml-2 h-4 w-4" />
                </Button>
              </div>
            </CardContent>
          </Card>
        )}

        {/* STEP 4: REVIEW AND CREATE DELIVERY NOTE */}
        {step === 4 && selectedOrder && (
          <div className="space-y-5">
            <div className="grid gap-5 lg:grid-cols-2">
              {/* Order & Customer Summary */}
              <Card className="border-slate-200/90 shadow-sm">
                <CardHeader className="border-b border-slate-100 bg-slate-50/60 pb-3.5">
                  <div className="flex items-center justify-between gap-2">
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
                <CardContent className="space-y-2.5 p-5 text-sm">
                  <div className="flex justify-between gap-3">
                    <span className="text-xs text-slate-500">Order Number</span>
                    <span className="font-mono font-semibold text-slate-900">
                      {selectedOrder.order.orderNumber}
                    </span>
                  </div>
                  <div className="flex justify-between gap-3">
                    <span className="text-xs text-slate-500">Customer</span>
                    <span className="font-medium text-slate-800">
                      {selectedOrder.order.customer.companyName}
                    </span>
                  </div>
                  <div className="flex justify-between gap-3">
                    <span className="text-xs text-slate-500">Customer Code</span>
                    <span className="font-mono text-xs text-slate-600">
                      {selectedOrder.order.customer.customerCode}
                    </span>
                  </div>
                  <div className="flex justify-between gap-3 border-t border-slate-100 pt-2.5">
                    <span className="text-xs font-medium text-slate-600">
                      Total Dispatch Quantity
                    </span>
                    <span className="font-mono text-sm font-bold text-indigo-700">
                      {totalScanned} unit{totalScanned === 1 ? '' : 's'}
                    </span>
                  </div>
                </CardContent>
              </Card>

              {/* Dispatch Details Summary */}
              <Card className="border-slate-200/90 shadow-sm">
                <CardHeader className="border-b border-slate-100 bg-slate-50/60 pb-3.5">
                  <div className="flex items-center justify-between gap-2">
                    <CardTitle className="text-sm font-semibold text-slate-900">
                      Dispatch Details
                    </CardTitle>
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      className="h-7 text-xs"
                      onClick={() => setStep(3)}
                    >
                      <Edit3 className="mr-1 h-3.5 w-3.5" />
                      Edit
                    </Button>
                  </div>
                </CardHeader>
                <CardContent className="space-y-2.5 p-5 text-sm">
                  <div className="flex justify-between gap-3">
                    <span className="text-xs text-slate-500">Delivery Person</span>
                    <span className="font-medium text-slate-900">{deliveryPerson.trim()}</span>
                  </div>
                  <div className="flex justify-between gap-3">
                    <span className="text-xs text-slate-500">Contact Number</span>
                    <span className="text-slate-700">{deliveryPersonContact.trim() || '—'}</span>
                  </div>
                  <div className="flex justify-between gap-3">
                    <span className="text-xs text-slate-500">Vehicle Registration</span>
                    <span className="font-mono text-xs text-slate-700">
                      {vehicleNumber.trim() || '—'}
                    </span>
                  </div>
                  <div className="border-t border-slate-100 pt-2">
                    <span className="block text-xs text-slate-500">Delivery Address</span>
                    <p className="mt-0.5 whitespace-pre-wrap text-xs text-slate-800">
                      {address.trim()}
                    </p>
                  </div>
                  {dispatchNote.trim() && (
                    <div className="border-t border-slate-100 pt-2">
                      <span className="block text-xs text-slate-500">Dispatch Note</span>
                      <p className="mt-0.5 whitespace-pre-wrap text-xs text-slate-700">
                        {dispatchNote.trim()}
                      </p>
                    </div>
                  )}
                </CardContent>
              </Card>
            </div>

            {/* Products, Batches & Scanned Units Summary */}
            <Card className="border-slate-200/90 shadow-sm">
              <CardHeader className="border-b border-slate-100 bg-slate-50/60 pb-3.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <ClipboardCheck className="h-4 w-4 text-indigo-600" />
                    <CardTitle className="text-sm font-semibold text-slate-900">
                      Products, Batches &amp; Scanned Barcodes ({units.length} unit
                      {units.length === 1 ? '' : 's'})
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
              <CardContent className="p-5">
                <div className="overflow-x-auto rounded-lg border border-slate-200">
                  <table className="w-full text-left text-sm">
                    <thead className="border-b bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
                      <tr>
                        <th className="px-3.5 py-2.5">Barcode</th>
                        <th className="px-3.5 py-2.5">Product</th>
                        <th className="px-3.5 py-2.5">SKU</th>
                        <th className="px-3.5 py-2.5">Batch</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {units.map((unit) => (
                        <tr key={unit.id}>
                          <td className="px-3.5 py-2.5 font-mono text-xs font-semibold text-slate-900">
                            {unit.barcode}
                          </td>
                          <td className="px-3.5 py-2.5 text-xs font-medium text-slate-800">
                            {unit.product.name}
                          </td>
                          <td className="px-3.5 py-2.5 font-mono text-xs text-slate-500">
                            {unit.product.sku}
                          </td>
                          <td className="px-3.5 py-2.5 font-mono text-xs text-slate-600">
                            {unit.batchNumberLabel || '—'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4">
                  <Button type="button" variant="outline" onClick={() => setStep(3)}>
                    <ArrowLeft className="mr-2 h-4 w-4" />
                    Back to Dispatch Details
                  </Button>
                  <div className="flex flex-wrap items-center gap-2.5">
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => navigate('/inventory/delivery-notes')}
                    >
                      Cancel
                    </Button>
                    <Button
                      type="submit"
                      disabled={!selectedOrder || units.length === 0 || create.isPending}
                    >
                      {create.isPending ? (
                        <>
                          <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                          Dispatching...
                        </>
                      ) : (
                        <>
                          <Truck className="mr-2 h-4 w-4" />
                          Create &amp; Dispatch Delivery Note
                        </>
                      )}
                    </Button>
                  </div>
                </div>
              </CardContent>
            </Card>
          </div>
        )}
      </form>
    </main>
  );
}

export default DeliveryNoteCreatePage;
