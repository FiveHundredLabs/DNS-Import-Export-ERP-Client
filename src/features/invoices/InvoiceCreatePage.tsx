import { FormEvent, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  Calendar,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  FilePlus2,
  Info,
  Loader2,
  Lock,
  Package,
  ReceiptText,
  Search,
  Truck,
  X,
} from 'lucide-react';
import { toast } from 'sonner';
import { PageHeader } from '../../components/common/PageHeader';
import { Badge } from '../../components/ui/badge';
import { Button } from '../../components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '../../components/ui/card';
import { Input } from '../../components/ui/input';
import { Textarea } from '../../components/ui/textarea';
import { useAuth } from '../../hooks/useAuth';
import { useDebounce } from '../../hooks/useDebounce';
import { useOrdersQuery } from '../../api/orders/orders.hooks';
import type { ApiOrderStatus } from '../../api/orders/orders.types';
import {
  useCreateInvoiceDraft,
  useEligibleInvoiceDeliveryNotes,
} from '../../api/invoices/invoices.hooks';
import { extractErrorMessage } from '../../api/client';
import { formatCurrency, formatDate } from '../../utils/formatters';
import { cn } from '../../utils/cn';

const ORDERABLE_STATUS_OPTIONS: Array<{ value: ApiOrderStatus; label: string }> = [
  { value: 'DELIVERED', label: 'Delivered' },
  { value: 'PARTIALLY_DELIVERED', label: 'Partially Delivered' },
];

function getStatusBadgeVariant(status: string): 'success' | 'warning' | 'secondary' {
  if (status === 'DELIVERED') return 'success';
  if (status === 'PARTIALLY_DELIVERED') return 'warning';
  return 'secondary';
}

function formatStatusLabel(status: string): string {
  return status
    .replace(/_/g, ' ')
    .toLowerCase()
    .replace(/\b\w/g, (ch) => ch.toUpperCase());
}

export function InvoiceCreatePage() {
  const navigate = useNavigate();
  const { rawUser } = useAuth();
  const [orderStatus, setOrderStatus] = useState<ApiOrderStatus>('DELIVERED');
  const [orderPage, setOrderPage] = useState(1);
  const [orderSearch, setOrderSearch] = useState('');
  const [selectedOrderId, setSelectedOrderId] = useState('');
  const [deliveryPage, setDeliveryPage] = useState(1);
  const [selectedDeliveryNoteIds, setSelectedDeliveryNoteIds] = useState<string[]>([]);
  const [notes, setNotes] = useState('');

  const debouncedSearch = useDebounce(orderSearch.trim(), 350);
  const ordersQuery = useOrdersQuery({
    page: orderPage,
    limit: 10,
    status: orderStatus,
    search: debouncedSearch || undefined,
  });
  const notesQuery = useEligibleInvoiceDeliveryNotes(
    selectedOrderId || undefined,
    deliveryPage,
    20,
  );
  const createDraft = useCreateInvoiceDraft();

  const orders = useMemo(
    () =>
      (ordersQuery.data?.data ?? []).filter((order) =>
        ['PARTIALLY_DELIVERED', 'DELIVERED'].includes(String(order.status)),
      ),
    [ordersQuery.data?.data],
  );
  const eligibleDeliveryNotes = notesQuery.data?.data ?? [];
  const selectedOrder = useMemo(
    () => orders.find((order) => order.id === selectedOrderId) ?? null,
    [orders, selectedOrderId],
  );
  const selectedUnitCount = useMemo(
    () =>
      eligibleDeliveryNotes
        .filter((note) => selectedDeliveryNoteIds.includes(note.id))
        .reduce((sum, note) => sum + (note.eligibleUnitCount ?? 0), 0),
    [eligibleDeliveryNotes, selectedDeliveryNoteIds],
  );
  const allVisibleNotesSelected =
    eligibleDeliveryNotes.length > 0 &&
    eligibleDeliveryNotes.every((note) => selectedDeliveryNoteIds.includes(note.id));

  const canCreate = [
    'DIRECTOR',
    'MANAGER',
    'SALES_MANAGER',
    'FINANCE_MANAGER',
    'FINANCE_OFFICER',
  ].includes(rawUser?.role ?? '');

  const chooseOrder = (orderId: string) => {
    setSelectedOrderId(orderId);
    setDeliveryPage(1);
    setSelectedDeliveryNoteIds([]);
  };

  const toggleDeliveryNote = (deliveryNoteId: string) => {
    setSelectedDeliveryNoteIds((current) =>
      current.includes(deliveryNoteId)
        ? current.filter((id) => id !== deliveryNoteId)
        : [...current, deliveryNoteId],
    );
  };

  const toggleAllVisibleDeliveryNotes = () => {
    if (allVisibleNotesSelected) {
      const visibleIds = new Set(eligibleDeliveryNotes.map((note) => note.id));
      setSelectedDeliveryNoteIds((current) => current.filter((id) => !visibleIds.has(id)));
      return;
    }
    setSelectedDeliveryNoteIds((current) => {
      const merged = new Set(current);
      eligibleDeliveryNotes.forEach((note) => merged.add(note.id));
      return Array.from(merged);
    });
  };

  const onCreate = async (event: FormEvent) => {
    event.preventDefault();
    if (!selectedOrderId) return toast.error('Select a delivered Sales Order.');
    if (!selectedDeliveryNoteIds.length) {
      return toast.error('Select at least one Delivery Note with delivered units.');
    }
    try {
      const draft = await createDraft.mutateAsync({
        orderId: selectedOrderId,
        deliveryNoteIds: selectedDeliveryNoteIds,
        vatEnabled: false,
        notes: notes.trim() || undefined,
      });
      toast.success(
        `Draft ${draft.invoiceNumber} saved. No unit barcodes are assigned until it is issued.`,
      );
      navigate(`/invoices/${draft.id}`);
    } catch (error) {
      toast.error(extractErrorMessage(error, 'Invoice draft could not be created.'));
    }
  };

  if (!canCreate) {
    return (
      <main className="w-full space-y-4 px-4 py-5 sm:px-6 lg:px-8">
        <PageHeader title="Create Draft Invoice" backUrl="/invoices" backLabel="Invoices" />
        <div className="flex items-center gap-3 rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800">
          <AlertCircle className="h-5 w-5 shrink-0 text-rose-600" />
          <span>Your role cannot create invoice drafts.</span>
        </div>
      </main>
    );
  }

  const step1Done = Boolean(selectedOrderId);
  const step2Done = selectedDeliveryNoteIds.length > 0;
  const isReadyToSave = step1Done && step2Done && !createDraft.isPending;

  return (
    <main className="w-full space-y-6 px-4 py-5 sm:px-6 lg:px-8">
      <PageHeader
        title="Create Draft Invoice"
        subtitle="Select a delivered Sales Order and its uninvoiced Delivery Notes to prepare a draft invoice."
        backUrl="/invoices"
        backLabel="Invoices"
      />

      {/* Guided Workflow Step Bar */}
      <nav
        aria-label="Invoice creation steps"
        className="grid gap-3 rounded-xl border border-slate-200/90 bg-white p-3.5 shadow-sm sm:grid-cols-3"
      >
        {[
          {
            num: 1,
            title: 'Select Sales Order',
            detail: selectedOrder ? selectedOrder.orderNumber : 'Choose a delivered order',
            done: step1Done,
            active: !step1Done,
          },
          {
            num: 2,
            title: 'Pick Delivery Notes',
            detail: step2Done
              ? `${selectedDeliveryNoteIds.length} note${selectedDeliveryNoteIds.length === 1 ? '' : 's'} (${selectedUnitCount} unit${selectedUnitCount === 1 ? '' : 's'})`
              : step1Done
                ? 'Select uninvoiced deliveries'
                : 'Waiting for Sales Order',
            done: step2Done,
            active: step1Done && !step2Done,
          },
          {
            num: 3,
            title: 'Review & Save Draft',
            detail: isReadyToSave ? 'Ready to create draft' : 'Add optional notes & save',
            done: false,
            active: step1Done && step2Done,
          },
        ].map((step) => (
          <div
            key={step.num}
            className={cn(
              'flex items-center gap-3 rounded-lg px-3 py-2 transition-colors',
              step.active && 'bg-indigo-50/70 ring-1 ring-indigo-200/80',
              step.done && !step.active && 'bg-emerald-50/50',
            )}
          >
            <div
              className={cn(
                'flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-semibold transition-colors',
                step.done
                  ? 'bg-emerald-600 text-white'
                  : step.active
                    ? 'bg-indigo-600 text-white'
                    : 'bg-slate-100 text-slate-500',
              )}
            >
              {step.done ? <Check className="h-4 w-4" /> : step.num}
            </div>
            <div className="min-w-0">
              <p
                className={cn(
                  'truncate text-xs font-semibold uppercase tracking-wide',
                  step.done
                    ? 'text-emerald-800'
                    : step.active
                      ? 'text-indigo-900'
                      : 'text-slate-500',
                )}
              >
                {step.title}
              </p>
              <p className="truncate text-xs text-slate-600">{step.detail}</p>
            </div>
          </div>
        ))}
      </nav>

      <form onSubmit={onCreate} className="space-y-6">
        <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_380px]">
          {/* Left Column: Sales Order + Delivery Notes Selection */}
          <div className="space-y-6">
            {/* Step 1: Sales Order Selection */}
            <Card className="overflow-hidden border-slate-200/90 shadow-sm">
              <CardHeader className="border-b border-slate-100 bg-slate-50/60 pb-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <span className="flex h-6 w-6 items-center justify-center rounded-md bg-indigo-600 text-xs font-bold text-white">
                      1
                    </span>
                    <div>
                      <CardTitle className="text-base font-semibold text-slate-900">
                        Sales Order
                      </CardTitle>
                      <p className="mt-0.5 text-xs text-slate-500">
                        Approved order prices and discounts are carried over automatically.
                      </p>
                    </div>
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
                {/* Filter Bar */}
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
                  <div
                    role="group"
                    aria-label="Filter order delivery status"
                    className="inline-flex shrink-0 rounded-lg border border-slate-200 bg-slate-100/80 p-1"
                  >
                    {ORDERABLE_STATUS_OPTIONS.map((opt) => {
                      const active = orderStatus === opt.value;
                      return (
                        <button
                          key={opt.value}
                          type="button"
                          onClick={() => {
                            if (orderStatus === opt.value) return;
                            setOrderStatus(opt.value);
                            setOrderPage(1);
                            setSelectedOrderId('');
                            setSelectedDeliveryNoteIds([]);
                          }}
                          className={cn(
                            'rounded-md px-3 py-1.5 text-xs font-medium transition-all',
                            active
                              ? 'bg-white text-slate-900 shadow-sm'
                              : 'text-slate-600 hover:text-slate-900',
                          )}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>

                  <div className="relative flex-1">
                    <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <Input
                      value={orderSearch}
                      onChange={(event) => {
                        setOrderSearch(event.target.value);
                        setOrderPage(1);
                      }}
                      placeholder="Search by Sales Order number or customer name..."
                      aria-label="Search Sales Orders"
                      className="h-9 pl-9 pr-8"
                    />
                    {orderSearch && (
                      <button
                        type="button"
                        onClick={() => {
                          setOrderSearch('');
                          setOrderPage(1);
                        }}
                        aria-label="Clear search"
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-0.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                </div>

                {/* Orders List */}
                {ordersQuery.isError ? (
                  <div className="flex flex-col items-center gap-2.5 rounded-xl border border-rose-200 bg-rose-50/70 p-6 text-center text-sm text-rose-800">
                    <AlertCircle className="h-5 w-5 text-rose-600" />
                    <p className="font-medium">Sales Orders could not be loaded.</p>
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
                ) : orders.length === 0 ? (
                  <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-200 bg-slate-50/50 px-4 py-10 text-center">
                    <Package className="mb-2 h-8 w-8 text-slate-300" />
                    <p className="text-sm font-medium text-slate-700">
                      No {formatStatusLabel(orderStatus).toLowerCase()} orders found
                    </p>
                    <p className="mt-1 text-xs text-slate-500">
                      {orderSearch.trim()
                        ? 'Try adjusting your search query or switching the delivery status tab.'
                        : 'Switch between Delivered and Partially Delivered to find eligible orders.'}
                    </p>
                  </div>
                ) : (
                  <div className="space-y-3">
                    {orders.map((order) => {
                      const isSelected = selectedOrderId === order.id;
                      const creditDays =
                        order.requestedCreditDays ?? order.customerCreditDaysSnapshot;
                      return (
                        <button
                          type="button"
                          key={order.id}
                          onClick={() => chooseOrder(order.id)}
                          aria-pressed={isSelected}
                          className={cn(
                            'group w-full rounded-xl border p-4 text-left transition-all',
                            isSelected
                              ? 'border-indigo-600 bg-indigo-50/40 shadow-sm ring-2 ring-indigo-600/15'
                              : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50/60',
                          )}
                        >
                          {/* Order Header Row */}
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
                                {order.orderNumber}
                              </span>
                              <Badge variant={getStatusBadgeVariant(String(order.status))}>
                                {formatStatusLabel(String(order.status))}
                              </Badge>
                            </div>

                            <div className="text-right">
                              <span className="font-mono text-sm font-semibold tabular-nums text-slate-900">
                                {formatCurrency(Number(order.totalAmount ?? 0))}
                              </span>
                            </div>
                          </div>

                          {/* Customer & Metadata Row */}
                          <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 pl-7 text-xs text-slate-600">
                            <span className="text-sm font-medium text-slate-800">
                              {order.customerNameSnapshot}
                            </span>
                            {order.customerCodeSnapshot && (
                              <span className="font-mono text-[11px] text-slate-400">
                                {order.customerCodeSnapshot}
                              </span>
                            )}
                            {typeof creditDays === 'number' && (
                              <span className="inline-flex items-center gap-1 rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600">
                                <Clock className="h-3 w-3 text-slate-400" />
                                {creditDays} days credit
                              </span>
                            )}
                          </div>

                          {/* Structured Line Items */}
                          {order.items.length > 0 && (
                            <div className="mt-3 pl-7">
                              <div className="grid gap-1.5 sm:grid-cols-2">
                                {order.items.map((item) => (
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
                                        {item.productNameSnapshot}
                                      </p>
                                      <p className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px] text-slate-500">
                                        <span>{item.orderedQuantity} ordered</span>
                                        <span aria-hidden="true">·</span>
                                        <span className="font-mono tabular-nums">
                                          {formatCurrency(Number(item.unitPriceSnapshot))} each
                                        </span>
                                      </p>
                                    </div>
                                    <span
                                      className={cn(
                                        'shrink-0 rounded px-1.5 py-0.5 text-[11px] font-medium tabular-nums',
                                        item.discountPercentage > 0
                                          ? 'bg-amber-50 text-amber-700'
                                          : 'bg-slate-100 text-slate-500',
                                      )}
                                    >
                                      {item.discountPercentage}% disc
                                    </span>
                                  </div>
                                ))}
                              </div>
                            </div>
                          )}
                        </button>
                      );
                    })}
                  </div>
                )}

                {/* Order Pagination */}
                {ordersQuery.data && ordersQuery.data.meta.total > 0 && (
                  <div className="flex items-center justify-between border-t border-slate-100 pt-3 text-xs text-slate-500">
                    <span>
                      Page {ordersQuery.data.meta.page} of{' '}
                      {Math.max(1, ordersQuery.data.meta.totalPages)}
                    </span>
                    <div className="flex items-center gap-1.5">
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={orderPage <= 1 || ordersQuery.isPlaceholderData}
                        onClick={() => setOrderPage((value) => Math.max(1, value - 1))}
                        aria-label="Previous orders page"
                      >
                        <ChevronLeft className="h-4 w-4" />
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={
                          orderPage >= ordersQuery.data.meta.totalPages ||
                          ordersQuery.isPlaceholderData
                        }
                        onClick={() => setOrderPage((value) => value + 1)}
                        aria-label="Next orders page"
                      >
                        <ChevronRight className="h-4 w-4" />
                      </Button>
                    </div>
                  </div>
                )}
              </CardContent>
            </Card>

            {/* Step 2: Delivery Notes Selection */}
            <Card className="overflow-hidden border-slate-200/90 shadow-sm">
              <CardHeader className="border-b border-slate-100 bg-slate-50/60 pb-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <span
                      className={cn(
                        'flex h-6 w-6 items-center justify-center rounded-md text-xs font-bold',
                        step1Done
                          ? 'bg-indigo-600 text-white'
                          : 'bg-slate-200 text-slate-500',
                      )}
                    >
                      2
                    </span>
                    <div>
                      <CardTitle className="text-base font-semibold text-slate-900">
                        Delivery Notes
                      </CardTitle>
                      <p className="mt-0.5 text-xs text-slate-500">
                        Only delivered units not yet invoiced are shown. Partially invoiced notes
                        display remaining eligible quantities.
                      </p>
                    </div>
                  </div>

                  {selectedOrderId && eligibleDeliveryNotes.length > 0 && (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={toggleAllVisibleDeliveryNotes}
                      className="h-8 text-xs"
                    >
                      {allVisibleNotesSelected ? 'Clear Selection' : 'Select All'}
                    </Button>
                  )}
                </div>
              </CardHeader>

              <CardContent className="space-y-3 p-5">
                {!selectedOrderId ? (
                  <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-200 bg-slate-50/50 px-4 py-10 text-center">
                    <Truck className="mb-2 h-8 w-8 text-slate-300" />
                    <p className="text-sm font-medium text-slate-700">No Sales Order selected</p>
                    <p className="mt-1 text-xs text-slate-500">
                      Choose a Sales Order in Step 1 to load its eligible Delivery Notes.
                    </p>
                  </div>
                ) : notesQuery.isError ? (
                  <div className="flex items-center justify-between gap-3 rounded-xl border border-rose-200 bg-rose-50/70 p-4 text-sm text-rose-800">
                    <div className="flex items-center gap-2">
                      <AlertCircle className="h-4 w-4 shrink-0 text-rose-600" />
                      <span>Delivery Notes could not be loaded.</span>
                    </div>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => void notesQuery.refetch()}
                    >
                      Retry
                    </Button>
                  </div>
                ) : notesQuery.isPending ? (
                  <div className="space-y-2.5">
                    {[1, 2].map((i) => (
                      <div
                        key={i}
                        className="h-20 animate-pulse rounded-xl border border-slate-100 bg-slate-100/70"
                      />
                    ))}
                  </div>
                ) : eligibleDeliveryNotes.length === 0 ? (
                  <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-200 bg-slate-50/50 px-4 py-10 text-center">
                    <CheckCircle2 className="mb-2 h-8 w-8 text-emerald-400" />
                    <p className="text-sm font-medium text-slate-700">
                      All delivered units are already invoiced
                    </p>
                    <p className="mt-1 text-xs text-slate-500">
                      No uninvoiced delivered units remain on this Sales Order.
                    </p>
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    {eligibleDeliveryNotes.map((note) => {
                      const checked = selectedDeliveryNoteIds.includes(note.id);
                      const dispatchLabel = note.dispatchedAt
                        ? formatDate(note.dispatchedAt)
                        : 'Date unavailable';
                      return (
                        <label
                          key={note.id}
                          className={cn(
                            'flex cursor-pointer items-start gap-3.5 rounded-xl border p-4 transition-all',
                            checked
                              ? 'border-indigo-600 bg-indigo-50/40 shadow-sm ring-2 ring-indigo-600/15'
                              : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50/60',
                          )}
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => toggleDeliveryNote(note.id)}
                            className="mt-0.5 h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                          />
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div className="flex items-center gap-2">
                                <span className="font-mono text-sm font-semibold text-slate-900">
                                  {note.deliveryNoteNumber}
                                </span>
                                <Badge variant={getStatusBadgeVariant(note.status)}>
                                  {formatStatusLabel(note.status)}
                                </Badge>
                              </div>
                              <span
                                className={cn(
                                  'inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold tabular-nums',
                                  checked
                                    ? 'bg-indigo-600 text-white'
                                    : 'bg-slate-100 text-slate-700',
                                )}
                              >
                                <Package className="h-3 w-3" />
                                {note.eligibleUnitCount} uninvoiced unit
                                {note.eligibleUnitCount === 1 ? '' : 's'}
                              </span>
                            </div>

                            <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500">
                              <span className="inline-flex items-center gap-1">
                                <Calendar className="h-3.5 w-3.5 text-slate-400" />
                                Dispatched {dispatchLabel}
                              </span>
                              {note.deliveredAt && (
                                <>
                                  <span aria-hidden="true">·</span>
                                  <span>Delivered {formatDate(note.deliveredAt)}</span>
                                </>
                              )}
                            </div>
                          </div>
                        </label>
                      );
                    })}
                  </div>
                )}

                {/* Delivery Notes Pagination */}
                {notesQuery.data && notesQuery.data.meta.total > 0 && (
                  <div className="flex items-center justify-between border-t border-slate-100 pt-3 text-xs text-slate-500">
                    <span>
                      Page {notesQuery.data.meta.page} of{' '}
                      {Math.max(1, notesQuery.data.meta.totalPages)}
                    </span>
                    <div className="flex items-center gap-1.5">
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={deliveryPage <= 1 || notesQuery.isPlaceholderData}
                        onClick={() => setDeliveryPage((value) => Math.max(1, value - 1))}
                        aria-label="Previous delivery notes page"
                      >
                        <ChevronLeft className="h-4 w-4" />
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={
                          deliveryPage >= notesQuery.data.meta.totalPages ||
                          notesQuery.isPlaceholderData
                        }
                        onClick={() => setDeliveryPage((value) => value + 1)}
                        aria-label="Next delivery notes page"
                      >
                        <ChevronRight className="h-4 w-4" />
                      </Button>
                    </div>
                  </div>
                )}
              </CardContent>
            </Card>
          </div>

          {/* Right Column: Sticky Summary, Terms & Actions */}
          <aside className="space-y-5 xl:sticky xl:top-6">
            {/* Live Selection Summary */}
            <Card className="overflow-hidden border-slate-200/90 shadow-sm">
              <CardHeader className="border-b border-slate-100 bg-slate-50/60 pb-3.5">
                <div className="flex items-center gap-2">
                  <ReceiptText className="h-4 w-4 text-indigo-600" />
                  <CardTitle className="text-base font-semibold text-slate-900">
                    Draft Summary
                  </CardTitle>
                </div>
              </CardHeader>
              <CardContent className="space-y-3 p-5 text-sm">
                <div className="flex items-start justify-between gap-3">
                  <span className="text-xs font-medium text-slate-500">Sales Order</span>
                  {selectedOrder ? (
                    <div className="text-right">
                      <p className="font-mono text-xs font-semibold text-slate-900">
                        {selectedOrder.orderNumber}
                      </p>
                      <p className="text-xs text-slate-600">
                        {selectedOrder.customerNameSnapshot}
                      </p>
                    </div>
                  ) : (
                    <span className="text-xs italic text-slate-400">Not selected</span>
                  )}
                </div>

                <div className="flex items-center justify-between border-t border-slate-100 pt-3">
                  <span className="text-xs font-medium text-slate-500">Delivery Notes</span>
                  <span className="text-xs font-semibold tabular-nums text-slate-900">
                    {selectedDeliveryNoteIds.length} selected
                  </span>
                </div>

                <div className="flex items-center justify-between border-t border-slate-100 pt-3">
                  <span className="text-xs font-medium text-slate-500">Units to Invoice</span>
                  <span className="text-xs font-semibold tabular-nums text-slate-900">
                    {selectedUnitCount} unit{selectedUnitCount === 1 ? '' : 's'}
                  </span>
                </div>

                <div className="flex items-center justify-between border-t border-slate-100 pt-3">
                  <span className="text-xs font-medium text-slate-500">Credit Terms</span>
                  <span className="text-xs font-medium text-slate-700">
                    {selectedOrder &&
                    typeof (
                      selectedOrder.requestedCreditDays ??
                      selectedOrder.customerCreditDaysSnapshot
                    ) === 'number'
                      ? `${selectedOrder.requestedCreditDays ?? selectedOrder.customerCreditDaysSnapshot} days (inherited)`
                      : 'Inherited from Sales Order'}
                  </span>
                </div>
              </CardContent>
            </Card>

            {/* Invoice Terms & Notes */}
            <Card className="overflow-hidden border-slate-200/90 shadow-sm">
              <CardHeader className="border-b border-slate-100 bg-slate-50/60 pb-3.5">
                <CardTitle className="text-base font-semibold text-slate-900">
                  Invoice Terms &amp; Notes
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-4 p-5">
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <label
                      htmlFor="invoice-create-credit-days"
                      className="text-xs font-semibold text-slate-700"
                    >
                      Credit Days
                    </label>
                    <span className="inline-flex items-center gap-1 rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-600">
                      <Lock className="h-3 w-3" />
                      Read-only
                    </span>
                  </div>
                  <Input
                    id="invoice-create-credit-days"
                    type="text"
                    readOnly
                    disabled
                    value={
                      selectedOrder &&
                      typeof (
                        selectedOrder.requestedCreditDays ??
                        selectedOrder.customerCreditDaysSnapshot
                      ) === 'number'
                        ? `${selectedOrder.requestedCreditDays ?? selectedOrder.customerCreditDaysSnapshot} days`
                        : 'Select a Sales Order'
                    }
                    className="h-9 cursor-not-allowed bg-slate-50 font-mono text-sm font-medium text-slate-700"
                  />
                  <p className="text-[11px] leading-relaxed text-slate-500">
                    Automatically inherited from the approved Sales Order and cannot be modified.
                  </p>
                </div>
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <label
                      htmlFor="invoice-draft-notes"
                      className="text-xs font-semibold text-slate-700"
                    >
                      Invoice notes <span className="font-normal text-slate-400">(optional)</span>
                    </label>
                    <span className="text-[11px] tabular-nums text-slate-400">
                      {notes.length} / 2000
                    </span>
                  </div>
                  <Textarea
                    id="invoice-draft-notes"
                    rows={4}
                    maxLength={2000}
                    value={notes}
                    onChange={(event) => setNotes(event.target.value)}
                    placeholder="Add optional remarks or billing references for this invoice..."
                    className="resize-none text-sm"
                  />
                </div>
              </CardContent>
            </Card>

            {/* Info Notice */}
            <div className="flex items-start gap-3 rounded-xl border border-sky-200/90 bg-sky-50/60 p-4 text-slate-700">
              <Info className="mt-0.5 h-4 w-4 shrink-0 text-sky-600" />
              <div className="space-y-1">
                <p className="text-xs font-semibold text-slate-900">
                  Approved order pricing is preserved
                </p>
                <p className="text-xs leading-relaxed text-slate-600">
                  The backend calculates quantities, prices, discounts, and totals. Draft creation
                  does not assign barcode units or change stock — units are linked and moved to
                  Sold only when the invoice is issued.
                </p>
              </div>
            </div>

            {/* Submit Actions */}
            <div className="flex flex-col-reverse gap-2.5 sm:flex-row sm:justify-end">
              <Button
                type="button"
                variant="outline"
                onClick={() => navigate('/invoices')}
                className="sm:w-auto"
              >
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={!isReadyToSave}
                className="sm:flex-1"
              >
                {createDraft.isPending ? (
                  <>
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    Saving Draft...
                  </>
                ) : (
                  <>
                    <FilePlus2 className="mr-2 h-4 w-4" />
                    Save Draft Invoice
                  </>
                )}
              </Button>
            </div>
          </aside>
        </div>
      </form>
    </main>
  );
}

export default InvoiceCreatePage;
