import React, { useEffect, useMemo, useState } from 'react';
import { useParams, useSearchParams } from 'react-router-dom';
import { FinanceLink } from '../finance/components/FinanceLink';
import { PaginationControls } from '../../components/common/PaginationControls';
import { useNavigationContext } from '../../hooks/useSmartBack';
import { useAuth } from '../../hooks/useAuth';
import { useCustomer, useCustomerFinancials } from '../../api/customers/customers.hooks';
import { useInvoice, useInvoices } from '../../api/invoices/invoices.hooks';
import type { InvoiceApi } from '../../api/invoices/invoices.types';
import {
  useInvoicePayments,
  useRecordBulkInvoicePayment,
} from '../../api/invoice-payments/invoice-payments.hooks';
import type {
  ApiPaymentMethod,
  InvoicePaymentRecord,
} from '../../api/invoice-payments/invoice-payments.types';
import { InvoiceStatusBadge } from '../invoices/InvoiceStatusBadge';
import { CollectionReceiptModal } from './components/CollectionReceiptModal';
import {
  CollectionReceiptPayload,
  downloadCollectionReceiptPdf,
} from '../../services/CollectionReceiptService';
import { SendWhatsAppButton } from '../../components/common/SendWhatsAppButton';
import {
  allocateFifoAcrossInvoices,
  type AllocationSettlementType,
} from './utils/paymentAllocation';
import { Card } from '../../components/ui/card';
import { Button } from '../../components/ui/button';
import { Badge } from '../../components/ui/badge';
import { formatCurrency, formatDate, formatDateTime } from '../../utils/formatters';
import { cn } from '../../utils/cn';
import { toast } from 'sonner';
import {
  ArrowLeft,
  Banknote,
  CheckCircle2,
  Clock,
  CreditCard,
  FileDown,
  FileText,
  Landmark,
  MessageSquare,
  Phone,
  Printer,
  ShieldAlert,
  Sparkles,
  UserCheck,
} from 'lucide-react';

const DEFAULT_TODAY = () => new Date().toISOString().slice(0, 10);

function roundMoney(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

function getHandoverBadge(status?: string) {
  if (status === 'HANDED_OVER') {
    return <Badge variant="success">Handed Over</Badge>;
  }
  if (status === 'HANDOVER_REQUESTED') {
    return <Badge variant="info">Handover Requested</Badge>;
  }
  return <Badge variant="warning">Not Handed Over</Badge>;
}

function getPaymentApprovalBadge(status: string) {
  if (status === 'APPROVED') return <Badge variant="success">Approved</Badge>;
  if (status === 'REJECTED') return <Badge variant="destructive">Rejected</Badge>;
  if (status === 'REVERSED') return <Badge variant="outline">Reversed</Badge>;
  if (status === 'BOUNCED') return <Badge variant="destructive">Bounced</Badge>;
  return <Badge variant="warning">Pending Finance</Badge>;
}

function getSettlementBadge(type: AllocationSettlementType) {
  if (type === 'FULL') {
    return (
      <Badge variant="success" className="text-[10px]">
        Full Settlement
      </Badge>
    );
  }
  if (type === 'PARTIAL') {
    return (
      <Badge variant="warning" className="text-[10px]">
        Partial Settlement
      </Badge>
    );
  }
  return (
    <Badge variant="outline" className="text-[10px] text-slate-500">
      Unpaid
    </Badge>
  );
}

interface HistoryBatchGroup {
  key: string;
  receiptNumber: string;
  collectionDate: string;
  paymentMethod: ApiPaymentMethod;
  referenceNumber?: string | null;
  transferDate?: string | null;
  chequeNumber?: string | null;
  chequeDate?: string | null;
  collectorName: string;
  collectorRole?: string | null;
  totalAmount: number;
  items: InvoicePaymentRecord[];
}

export function CustomerPaymentDetailPage() {
  const { customerId, id } = useParams<{ customerId?: string; id?: string }>();
  const effectiveCustomerId = customerId || id || '';
  const { goBack } = useNavigationContext('/payments/collect');
  const [searchParams] = useSearchParams();
  const targetInvoiceId = searchParams.get('invoiceId');
  const requestedAmount = Number(searchParams.get('amount'));
  const { currentUser, role } = useAuth();

  const isDirector = role === 'DIRECTOR';
  const financeView = role === 'FINANCE_MANAGER' || role === 'FINANCE_OFFICER';
  const [financeInvoicePage, setFinanceInvoicePage] = useState(1);
  const canCollect = ['SALES_REP', 'AREA_MANAGER', 'SALES_MANAGER', 'MANAGER'].includes(role ?? '');

  const { data: customer, isLoading: customerLoading } = useCustomer(effectiveCustomerId);
  const { data: financials } = useCustomerFinancials(effectiveCustomerId);
  const { data: invoicesRes, isLoading: invoicesLoading } = useInvoices({
    customerId: effectiveCustomerId,
    ...(financeView
      ? { collectibleOnly: true, page: financeInvoicePage, limit: 10 }
      : { limit: 100 }),
  });
  const targetInList = invoicesRes?.data.some((invoice) =>
    invoice.customerId === effectiveCustomerId &&
    (invoice.id === targetInvoiceId || invoice.invoiceNumber === targetInvoiceId));
  const targetLookupId = !financeView && !invoicesLoading && !targetInList &&
    targetInvoiceId && /^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i.test(targetInvoiceId)
    ? targetInvoiceId : undefined;
  const { data: targetInvoice, isLoading: targetLoading } = useInvoice(targetLookupId);
  const { data: paymentsRes, isLoading: paymentsLoading, isError: paymentsError, refetch: refetchPayments } = useInvoicePayments({
    limit: 100,
    ...(financeView && effectiveCustomerId ? { customerId: effectiveCustomerId } : {}),
  });

  const bulkMutation = useRecordBulkInvoicePayment();

  const [activeTab, setActiveTab] = useState<'collect' | 'history'>(
    isDirector ? 'history' : 'collect',
  );
  const [historyStatusFilter, setHistoryStatusFilter] = useState<
    'ALL' | 'PENDING' | 'APPROVED' | 'OTHER'
  >('ALL');
  const [receiptModalOpen, setReceiptModalOpen] = useState(false);
  const [activeReceipt, setActiveReceipt] = useState<CollectionReceiptPayload | null>(null);

  // Invoice selection & allocation state
  const [initializedSelection, setInitializedSelection] = useState(false);
  const [selectedInvoiceIds, setSelectedInvoiceIds] = useState<Set<string>>(new Set());
  const [totalCollectionInput, setTotalCollectionInput] = useState<string>('');
  const [manualAllocations, setManualAllocations] = useState<Record<string, string>>({});
  const [isManualMode, setIsManualMode] = useState(false);

  // Payment method & reference fields
  const [paymentMethod, setPaymentMethod] = useState<ApiPaymentMethod>('CASH');
  const [referenceNumber, setReferenceNumber] = useState('');
  const [transferDate, setTransferDate] = useState(DEFAULT_TODAY);
  const [chequeNumber, setChequeNumber] = useState('');
  const [chequeDate, setChequeDate] = useState(DEFAULT_TODAY);
  const [drawerBank, setDrawerBank] = useState('');
  const [notes, setNotes] = useState('');

  const issuedInvoices = useMemo(() => {
    const list = targetInvoice ? [...(invoicesRes?.data ?? []), targetInvoice] : invoicesRes?.data ?? [];
    return list
      .filter((inv) => inv.customerId === effectiveCustomerId && ['ISSUED', 'PARTIALLY_PAID', 'PAID'].includes(inv.status))
      .sort((a, b) => {
        const dueDiff = new Date(a.dueDate).getTime() - new Date(b.dueDate).getTime();
        if (dueDiff !== 0) return dueDiff;
        return new Date(a.invoiceDate).getTime() - new Date(b.invoiceDate).getTime();
      });
  }, [invoicesRes, effectiveCustomerId, targetInvoice]);

  const collectibleInvoices = useMemo(
    () =>
      issuedInvoices.filter((inv) => {
        const uncollected = Number(inv.uncollectedAmount ?? inv.balanceAmount ?? 0);
        return uncollected > 0 && inv.status !== 'PAID';
      }),
    [issuedInvoices],
  );

  // Reset initialization when customer changes
  useEffect(() => {
    setInitializedSelection(false);
    setSelectedInvoiceIds(new Set());
    setTotalCollectionInput('');
    setManualAllocations({});
    setIsManualMode(false);
  }, [effectiveCustomerId, targetInvoiceId, requestedAmount]);

  // Default selection: ALL outstanding invoices selected (or targeted ?invoiceId= when present)
  useEffect(() => {
    if (initializedSelection || invoicesLoading || targetLoading || collectibleInvoices.length === 0) return;

    if (targetInvoiceId) {
      const target = collectibleInvoices.find(
        (i) => i.id === targetInvoiceId || i.invoiceNumber === targetInvoiceId,
      );
      if (target) {
        const uncollected = Number(target.uncollectedAmount ?? target.balanceAmount ?? 0);
        setSelectedInvoiceIds(new Set([target.id]));
        setTotalCollectionInput(String(roundMoney(
          Number.isFinite(requestedAmount) && requestedAmount > 0 ? requestedAmount : uncollected,
        )));
        setIsManualMode(false);
        setInitializedSelection(true);
        return;
      } else {
        setSelectedInvoiceIds(new Set());
        setTotalCollectionInput('');
        setInitializedSelection(true);
        return;
      }
    }

    setSelectedInvoiceIds(new Set(collectibleInvoices.map((i) => i.id)));
    if (Number.isFinite(requestedAmount) && requestedAmount > 0) {
      setTotalCollectionInput(String(roundMoney(requestedAmount)));
    }
    setInitializedSelection(true);
  }, [initializedSelection, collectibleInvoices, targetInvoiceId, requestedAmount, invoicesLoading, targetLoading]);

  const targetUnavailable = Boolean(targetInvoiceId) && !invoicesLoading && !targetLoading &&
    !collectibleInvoices.some((invoice) => invoice.id === targetInvoiceId || invoice.invoiceNumber === targetInvoiceId);

  // Keep selectedInvoiceIds pruned to valid collectible invoices after mutations
  useEffect(() => {
    if (!initializedSelection) return;
    const validIds = new Set(collectibleInvoices.map((i) => i.id));
    setSelectedInvoiceIds((prev) => {
      let changed = false;
      const next = new Set<string>();
      for (const itemId of prev) {
        if (validIds.has(itemId)) {
          next.add(itemId);
        } else {
          changed = true;
        }
      }
      return changed ? next : prev;
    });
  }, [collectibleInvoices, initializedSelection]);

  const allocatableInvoices = useMemo(
    () =>
      collectibleInvoices.map((inv) => ({
        id: inv.id,
        dueDate: inv.dueDate,
        invoiceDate: inv.invoiceDate,
        uncollectedBalance: Number(inv.uncollectedAmount ?? inv.balanceAmount ?? 0),
      })),
    [collectibleInvoices],
  );

  const selectedCollectibleTotal = useMemo(
    () =>
      roundMoney(
        allocatableInvoices
          .filter((inv) => selectedInvoiceIds.has(inv.id))
          .reduce((sum, inv) => sum + inv.uncollectedBalance, 0),
      ),
    [allocatableInvoices, selectedInvoiceIds],
  );

  const enteredTotalAmount = useMemo(() => {
    const parsed = Number(totalCollectionInput);
    return Number.isFinite(parsed) && parsed > 0 ? roundMoney(parsed) : 0;
  }, [totalCollectionInput]);

  // Compute live allocation per invoice (FIFO automatic mode vs manual per-invoice override)
  const allocationsByInvoiceId = useMemo(() => {
    if (!isManualMode) {
      return allocateFifoAcrossInvoices(
        allocatableInvoices,
        selectedInvoiceIds,
        enteredTotalAmount,
      );
    }

    const result: Record<
      string,
      { invoiceId: string; allocatedAmount: number; settlementType: AllocationSettlementType }
    > = {};
    for (const inv of allocatableInvoices) {
      const isSelected = selectedInvoiceIds.has(inv.id);
      const rawAmt = isSelected ? Number(manualAllocations[inv.id] ?? 0) : 0;
      const alloc = Number.isFinite(rawAmt) && rawAmt > 0 ? roundMoney(Math.min(rawAmt, inv.uncollectedBalance)) : 0;
      const settlementType: AllocationSettlementType =
        alloc <= 0
          ? 'UNPAID'
          : alloc >= inv.uncollectedBalance - 0.009
            ? 'FULL'
            : 'PARTIAL';
      result[inv.id] = {
        invoiceId: inv.id,
        allocatedAmount: alloc,
        settlementType,
      };
    }
    return result;
  }, [isManualMode, allocatableInvoices, selectedInvoiceIds, enteredTotalAmount, manualAllocations]);

  const allocationSummary = useMemo(() => {
    let totalAllocated = 0;
    let fullCount = 0;
    let partialCount = 0;
    const allocatedLines: Array<{ invoice: InvoiceApi; allocatedAmount: number }> = [];

    for (const inv of collectibleInvoices) {
      const alloc = allocationsByInvoiceId[inv.id];
      if (!alloc || alloc.allocatedAmount <= 0) continue;
      totalAllocated = roundMoney(totalAllocated + alloc.allocatedAmount);
      if (alloc.settlementType === 'FULL') fullCount += 1;
      else if (alloc.settlementType === 'PARTIAL') partialCount += 1;
      allocatedLines.push({ invoice: inv, allocatedAmount: alloc.allocatedAmount });
    }

    const unallocatedRemainder = roundMoney(Math.max(0, enteredTotalAmount - totalAllocated));
    const overAllocated = totalAllocated > enteredTotalAmount + 0.009;

    return {
      totalAllocated,
      fullCount,
      partialCount,
      allocatedLines,
      unallocatedRemainder,
      overAllocated,
    };
  }, [collectibleInvoices, allocationsByInvoiceId, enteredTotalAmount]);

  const handleTotalCollectionChange = (value: string) => {
    setIsManualMode(false);
    setManualAllocations({});
    setTotalCollectionInput(value);
  };

  const handleFillSelectedBalance = () => {
    setIsManualMode(false);
    setManualAllocations({});
    setTotalCollectionInput(selectedCollectibleTotal > 0 ? String(selectedCollectibleTotal) : '');
  };

  const toggleInvoice = (invId: string) => {
    setIsManualMode(false);
    setManualAllocations({});
    setSelectedInvoiceIds((prev) => {
      const next = new Set(prev);
      if (next.has(invId)) {
        next.delete(invId);
      } else {
        next.add(invId);
      }
      return next;
    });
  };

  const handleSelectAllCollectible = () => {
    setIsManualMode(false);
    setManualAllocations({});
    const allSelected =
      collectibleInvoices.length > 0 &&
      collectibleInvoices.every((inv) => selectedInvoiceIds.has(inv.id));
    if (allSelected) {
      setSelectedInvoiceIds(new Set());
    } else {
      setSelectedInvoiceIds(new Set(collectibleInvoices.map((inv) => inv.id)));
    }
  };

  const handleManualInvoiceAllocationChange = (inv: InvoiceApi, rawValue: string) => {
    const maxInv = roundMoney(Number(inv.uncollectedAmount ?? inv.balanceAmount ?? 0));
    if (rawValue === '') {
      const nextManual: Record<string, string> = {};
      for (const item of collectibleInvoices) {
        if (!selectedInvoiceIds.has(item.id)) continue;
        nextManual[item.id] =
          item.id === inv.id
            ? ''
            : String(allocationsByInvoiceId[item.id]?.allocatedAmount ?? 0);
      }
      setIsManualMode(true);
      setManualAllocations(nextManual);
      return;
    }

    const parsed = Number(rawValue);
    if (!Number.isFinite(parsed) || parsed < 0) return;

    // Build baseline from current allocations so switching from FIFO to manual keeps other lines intact
    let otherAllocated = 0;
    const nextManual: Record<string, string> = {};
    for (const item of collectibleInvoices) {
      if (!selectedInvoiceIds.has(item.id)) continue;
      if (item.id === inv.id) continue;
      const curAmt = allocationsByInvoiceId[item.id]?.allocatedAmount ?? 0;
      otherAllocated = roundMoney(otherAllocated + curAmt);
      nextManual[item.id] = String(curAmt);
    }

    let capped = roundMoney(Math.min(parsed, maxInv));
    if (enteredTotalAmount > 0) {
      const maxByEnteredTotal = roundMoney(Math.max(0, enteredTotalAmount - otherAllocated));
      if (capped > maxByEnteredTotal) {
        capped = maxByEnteredTotal;
        toast.info(
          `Allocation capped at ${formatCurrency(capped)} so total allocated does not exceed ${formatCurrency(enteredTotalAmount)}.`,
        );
      }
    } else {
      // If user edits per-invoice before entering a total, sync totalCollectionInput to the sum
      const newTotal = roundMoney(otherAllocated + capped);
      setTotalCollectionInput(newTotal > 0 ? String(newTotal) : '');
    }

    nextManual[inv.id] = String(capped);
    setIsManualMode(true);
    setManualAllocations(nextManual);
  };

  // Group customer payment history by batchReceiptNumber so bulk collections show all allocations together
  const customerPaymentGroups = useMemo<HistoryBatchGroup[]>(() => {
    const raw: InvoicePaymentRecord[] = paymentsRes?.data ?? paymentsRes?.items ?? [];
    const filtered = raw.filter((p) => p.invoice?.customerId === effectiveCustomerId);

    const groups = new Map<string, HistoryBatchGroup>();
    for (const p of filtered) {
      const key = p.batchReceiptNumber || p.id;
      const existing = groups.get(key);
      if (!existing) {
        groups.set(key, {
          key,
          receiptNumber: p.batchReceiptNumber || p.paymentNumber || p.receiptNumber || p.id,
          collectionDate: p.collectionDate || p.createdAt,
          paymentMethod: p.paymentMethod,
          referenceNumber: p.referenceNumber,
          transferDate: p.transferDate,
          chequeNumber: p.chequeNumber,
          chequeDate: p.chequeDate,
          collectorName: p.collector?.fullName || 'Collector',
          collectorRole: p.collector?.role?.name ?? null,
          totalAmount: Number(p.amount),
          items: [p],
        });
      } else {
        existing.totalAmount = roundMoney(existing.totalAmount + Number(p.amount));
        existing.items.push(p);
      }
    }

    return Array.from(groups.values()).sort(
      (a, b) => new Date(b.collectionDate).getTime() - new Date(a.collectionDate).getTime(),
    );
  }, [paymentsRes, effectiveCustomerId]);

  const filteredHistoryGroups = useMemo(() => {
    if (historyStatusFilter === 'ALL') return customerPaymentGroups;
    return customerPaymentGroups.filter((group) =>
      group.items.some((item) => {
        if (historyStatusFilter === 'PENDING') return item.status === 'PENDING';
        if (historyStatusFilter === 'APPROVED') return item.status === 'APPROVED';
        return item.status !== 'PENDING' && item.status !== 'APPROVED';
      }),
    );
  }, [customerPaymentGroups, historyStatusFilter]);

  const totalHistoryCount = useMemo(
    () => customerPaymentGroups.reduce((sum, g) => sum + g.items.length, 0),
    [customerPaymentGroups],
  );

  const handleSubmitCollection = async () => {
    if (!canCollect) {
      toast.error('You do not have permission to collect payments.');
      return;
    }
    if (selectedInvoiceIds.size === 0) {
      toast.error('Select at least one outstanding invoice to collect.');
      return;
    }
    if (enteredTotalAmount <= 0 || allocationSummary.allocatedLines.length === 0) {
      toast.error('Enter a valid positive collection amount to allocate across selected invoices.');
      return;
    }
    if (allocationSummary.overAllocated) {
      toast.error('Total allocated amount cannot exceed the entered collection amount.');
      return;
    }
    if (allocationSummary.unallocatedRemainder > 0) {
      toast.error('Allocate the full collection amount before submitting.');
      return;
    }
    if (enteredTotalAmount > selectedCollectibleTotal + 0.01) {
      toast.error(
        `Collection amount (${formatCurrency(enteredTotalAmount)}) exceeds selected invoices' collectible balance (${formatCurrency(selectedCollectibleTotal)}).`,
      );
      return;
    }

    if (paymentMethod === 'BANK_TRANSFER') {
      if (!referenceNumber.trim()) {
        toast.error('Transfer Reference Number is mandatory for Bank Transfer.');
        return;
      }
      if (!transferDate) {
        toast.error('Transfer Date is mandatory for Bank Transfer.');
        return;
      }
    }
    if (paymentMethod === 'CHEQUE') {
      if (!chequeNumber.trim()) {
        toast.error('Cheque Number is mandatory for Cheque.');
        return;
      }
      if (!chequeDate) {
        toast.error('Cheque Date is mandatory for Cheque.');
        return;
      }
    }

    try {
      const res = await bulkMutation.mutateAsync({
        customerId: effectiveCustomerId,
        items: allocationSummary.allocatedLines.map(({ invoice, allocatedAmount }) => ({
          invoiceId: invoice.id,
          amount: allocatedAmount,
          paymentMethod,
          referenceNumber: paymentMethod === 'BANK_TRANSFER' ? referenceNumber.trim() : undefined,
          transferDate: paymentMethod === 'BANK_TRANSFER' ? transferDate : undefined,
          chequeNumber: paymentMethod === 'CHEQUE' ? chequeNumber.trim() : undefined,
          chequeDate: paymentMethod === 'CHEQUE' ? chequeDate : undefined,
          bankName: paymentMethod === 'CHEQUE' ? drawerBank.trim() || undefined : undefined,
          notes: notes.trim() || undefined,
        })),
      });

      const receiptPayload: CollectionReceiptPayload = {
        receiptNumber: res.batchReceiptNumber || res.payments[0]?.paymentNumber || 'RCP-COLLECTION',
        collectionDate: res.collectionDate || new Date().toISOString(),
        customerName:
          customer?.displayName ||
          customer?.companyName ||
          res.customer.displayName ||
          res.customer.companyName,
        customerCode: customer?.customerCode ?? null,
        customerPhone: customer?.primaryContactNumber || res.customer.primaryContactNumber,
        customerWhatsapp: customer?.whatsappNumber || res.customer.whatsappNumber,
        collectorName: currentUser?.fullName || currentUser?.name || 'Collector',
        totalAmount: res.totalCollected,
        remainingCustomerBalance: Math.max(
          0,
          (financials?.uncollectedBalance ?? 0) - res.totalCollected,
        ),
        lines: res.payments.map((p) => ({
          invoiceId: p.invoiceId,
          invoiceNumber: p.invoice?.invoiceNumber || p.invoiceId,
          paymentNumber: p.paymentNumber || p.id,
          paymentMethod: p.paymentMethod,
          amount: Number(p.amount),
          referenceNumber: p.referenceNumber,
          transferDate: p.transferDate,
          chequeNumber: p.chequeNumber,
          chequeDate: p.chequeDate,
        })),
      };

      setTotalCollectionInput('');
      setManualAllocations({});
      setIsManualMode(false);
      setReferenceNumber('');
      setChequeNumber('');
      setDrawerBank('');
      setNotes('');
      setActiveReceipt(receiptPayload);
      setReceiptModalOpen(true);
    } catch {
      // Error toast is already surfaced by api client
    }
  };

  const buildGroupReceipt = (group: HistoryBatchGroup): CollectionReceiptPayload => ({
    receiptNumber: group.receiptNumber,
    collectionDate: group.collectionDate,
    customerName:
      customer?.displayName ||
      customer?.companyName ||
      group.items[0]?.invoice?.customerName ||
      'Customer',
    customerCode: customer?.customerCode ?? null,
    customerPhone: customer?.primaryContactNumber ?? null,
    customerWhatsapp: customer?.whatsappNumber ?? null,
    collectorName: group.collectorName,
    totalAmount: group.totalAmount,
    remainingCustomerBalance: financials?.totalOutstanding,
    lines: group.items.map((p) => ({
      invoiceId: p.invoiceId,
      invoiceNumber: p.invoice?.invoiceNumber || p.invoiceId,
      paymentNumber: p.paymentNumber || p.id,
      paymentMethod: p.paymentMethod,
      amount: Number(p.amount),
      referenceNumber: p.referenceNumber,
      transferDate: p.transferDate,
      chequeNumber: p.chequeNumber,
      chequeDate: p.chequeDate,
    })),
  });

  if (customerLoading || invoicesLoading) {
    return (
      <div className="p-4 sm:p-6 text-sm text-slate-500">
        Loading customer collection ledger...
      </div>
    );
  }

  if (!customer) {
    return (
      <div className="p-4 sm:p-6 space-y-3">
        <Button type="button" variant="outline" size="sm" onClick={goBack}>
          <ArrowLeft className="h-4 w-4 mr-1" /> Back
        </Button>
        <Card className="p-6 text-center text-sm text-red-600">
          Customer not found or outside your assigned territory.
        </Card>
      </div>
    );
  }

  return (
    <div className="p-3 sm:p-6 pb-28 sm:pb-10 max-w-6xl mx-auto space-y-4">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <Button type="button" variant="outline" size="sm" onClick={goBack} aria-label="Back to Customer Collections" className="h-9 px-2.5">
            <ArrowLeft className="h-4 w-4" />
          </Button>
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h1 className="text-lg sm:text-xl font-bold text-slate-900 truncate">
                {customer.displayName || customer.companyName}
              </h1>
              {customer.customerCode && (
                <Badge variant="outline" className="font-mono text-xs">
                  {customer.customerCode}
                </Badge>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-3 text-xs text-slate-500 mt-0.5">
              <span className="inline-flex items-center gap-1">
                <Phone className="h-3.5 w-3.5" /> {customer.primaryContactNumber}
              </span>
              {customer.whatsappNumber && (
                <span className="inline-flex items-center gap-1 text-emerald-700 font-medium">
                  <MessageSquare className="h-3.5 w-3.5" /> WA: {customer.whatsappNumber}
                </span>
              )}
            </div>
          </div>
        </div>

        {financeView && Number(financials?.uncollectedBalance ?? 0) > 0 && (
          <FinanceLink fromLabel="Customer Collections" to={`/finance/receipts/new?${new URLSearchParams({ customerId: effectiveCustomerId })}`}>
            Record payment for this customer
          </FinanceLink>
        )}

        {isDirector && (
          <Badge variant="info" className="gap-1.5 py-1 px-2.5 text-xs">
            <ShieldAlert className="h-3.5 w-3.5" />
            Director Read-Only View
          </Badge>
        )}
      </div>

      {/* Financial Overview Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 sm:gap-3">
        <Card className="p-3 border-slate-200">
          <div className="text-[11px] text-slate-500">Total Invoiced</div>
          <div className="text-sm sm:text-base font-bold text-slate-900 mt-0.5 tabular-nums">
            {formatCurrency(financials?.totalInvoiced ?? 0)}
          </div>
        </Card>
        <Card className="p-3 border-slate-200">
          <div className="text-[11px] text-slate-500">Approved Paid</div>
          <div className="text-sm sm:text-base font-bold text-emerald-700 mt-0.5 tabular-nums">
            {formatCurrency(financials?.approvedPaidAmount ?? 0)}
          </div>
        </Card>
        <Card className="p-3 border-sky-200 bg-sky-50/40">
          <div className="text-[11px] text-sky-700">Pending Finance Approval</div>
          <div className="text-sm sm:text-base font-bold text-sky-800 mt-0.5 tabular-nums">
            {formatCurrency(financials?.pendingApprovalAmount ?? 0)}
          </div>
        </Card>
        <Card className="p-3 border-amber-200 bg-amber-50/40">
          <div className="text-[11px] text-amber-800">Remaining Collectible</div>
          <div className="text-sm sm:text-base font-bold text-amber-900 mt-0.5 tabular-nums">
            {formatCurrency(financials?.uncollectedBalance ?? 0)}
          </div>
          {(financials?.overdue ?? 0) > 0 && (
            <div className="text-[10.5px] text-red-700 font-semibold">
              Overdue: {formatCurrency(financials?.overdue ?? 0)}
            </div>
          )}
        </Card>
      </div>

      {/* Mobile & Desktop Tabs */}
      <div className="flex items-center gap-2 border-b border-slate-200 pb-2">
        {canCollect && (
          <button
            type="button"
            onClick={() => setActiveTab('collect')}
            className={cn(
              'px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer',
              activeTab === 'collect'
                ? 'bg-primary text-white shadow-xs'
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200',
            )}
          >
            Collect Invoices ({collectibleInvoices.length})
          </button>
        )}
        <button
          type="button"
          onClick={() => setActiveTab('history')}
          className={cn(
            'px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer',
            activeTab === 'history'
              ? 'bg-primary text-white shadow-xs'
              : 'bg-slate-100 text-slate-700 hover:bg-slate-200',
          )}
        >
          Collection History ({financeView ? (paymentsRes?.meta.total ?? 0) : totalHistoryCount})
        </button>
        {(isDirector || financeView) && (
          <button
            type="button"
            onClick={() => setActiveTab('collect')}
            className={cn(
              'px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer',
              activeTab === 'collect'
                ? 'bg-primary text-white shadow-xs'
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200',
            )}
          >
            Outstanding Invoices ({financeView ? (invoicesRes?.meta.total ?? 0) : issuedInvoices.length})
          </button>
        )}
      </div>

      {/* TAB 1: Invoice Selection & FIFO / Manual Payment Allocation */}
      {activeTab === 'collect' && (
        <div className="space-y-4">
          {canCollect && targetUnavailable && !activeReceipt && (
            <p role="alert" className="rounded-lg bg-amber-50 p-3 text-sm text-amber-900">
              The linked invoice is unavailable for collection. Choose an invoice explicitly to record a different payment.
            </p>
          )}
          {(canCollect ? collectibleInvoices : issuedInvoices).length === 0 ? (
            <Card className="p-8 text-center space-y-2">
              <CheckCircle2 className="h-8 w-8 text-emerald-500 mx-auto" />
              <div className="text-sm font-semibold text-slate-800">
                No collectible invoices remaining
              </div>
              <p className="text-xs text-slate-500">
                {financeView ? 'There is no balance available for a new collection. Review Collection History for recorded payments.' : 'All issued invoices for this customer are either collected or paid.'}
              </p>
            </Card>
          ) : (
            <>
              {/* Payment Amount & Method Controls (FIFO Auto-Allocator) */}
              {canCollect && (
                <Card className="p-4 border-slate-200 space-y-4 bg-white shadow-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Sparkles className="h-4 w-4 text-primary" />
                      <h2 className="text-sm font-bold text-slate-900">
                        Payment Collection &amp; FIFO Allocation
                      </h2>
                    </div>
                    <span className="text-xs text-slate-500">
                      Selected Collectible:{' '}
                      <strong className="text-slate-900 tabular-nums">
                        {formatCurrency(selectedCollectibleTotal)}
                      </strong>
                    </span>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div>
                      <label htmlFor="collection-amount" className="block text-[11px] font-semibold uppercase tracking-wide text-slate-600 mb-1.5">
                        Collected Amount (LKR) *
                      </label>
                      <div className="flex gap-2">
                        <input
                          id="collection-amount"
                          type="number"
                          min="0"
                          step="0.01"
                          value={totalCollectionInput}
                          onChange={(e) => handleTotalCollectionChange(e.target.value)}
                          placeholder="Enter total payment received..."
                          className="flex-1 h-11 px-3 text-base font-bold rounded-lg border border-slate-300 bg-white focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary tabular-nums"
                        />
                        <Button
                          type="button"
                          variant="outline"
                          onClick={handleFillSelectedBalance}
                          disabled={selectedCollectibleTotal <= 0}
                          className="h-11 px-3 text-xs font-semibold shrink-0"
                        >
                          Full ({formatCurrency(selectedCollectibleTotal)})
                        </Button>
                      </div>
                      <p className="text-[11px] text-slate-500 mt-1.5">
                        Automatically allocates oldest due date first (FIFO) across selected invoices.
                      </p>
                      {enteredTotalAmount > selectedCollectibleTotal + 0.01 && (
                        <p className="text-[11px] text-red-600 font-semibold mt-1">
                          Entered amount exceeds selected invoices&apos; collectible balance by{' '}
                          {formatCurrency(enteredTotalAmount - selectedCollectibleTotal)}.
                        </p>
                      )}
                    </div>

                    <div>
                      <label className="block text-[11px] font-semibold uppercase tracking-wide text-slate-600 mb-1.5">
                        Payment Method *
                      </label>
                      <div className="grid grid-cols-3 gap-2">
                        {(
                          [
                            { value: 'CASH', label: 'Cash', icon: Banknote },
                            { value: 'BANK_TRANSFER', label: 'Bank Transfer', icon: Landmark },
                            { value: 'CHEQUE', label: 'Cheque', icon: CreditCard },
                          ] as const
                        ).map(({ value, label, icon: Icon }) => (
                          <button
                            key={value}
                            type="button"
                            onClick={() => setPaymentMethod(value)}
                            className={cn(
                              'h-11 px-2 rounded-lg border text-xs font-semibold flex items-center justify-center gap-1.5 transition-all cursor-pointer',
                              paymentMethod === value
                                ? 'bg-primary text-white border-primary shadow-xs'
                                : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50',
                            )}
                          >
                            <Icon className="h-4 w-4 shrink-0" />
                            <span className="truncate">{label}</span>
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>

                  {paymentMethod === 'BANK_TRANSFER' && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 rounded-lg bg-sky-50/70 p-3 border border-sky-200">
                      <div>
                        <label className="block text-[11px] font-semibold text-sky-900 mb-1">
                          Transfer Reference Number *
                        </label>
                        <input
                          type="text"
                          value={referenceNumber}
                          onChange={(e) => setReferenceNumber(e.target.value)}
                          placeholder="e.g. TXN-984210"
                          className="w-full h-10 px-3 text-sm rounded-lg border border-sky-300 bg-white"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-sky-900 mb-1">
                          Transfer Date *
                        </label>
                        <input
                          type="date"
                          value={transferDate}
                          onChange={(e) => setTransferDate(e.target.value)}
                          className="w-full h-10 px-3 text-sm rounded-lg border border-sky-300 bg-white"
                        />
                      </div>
                    </div>
                  )}

                  {paymentMethod === 'CHEQUE' && (
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 rounded-lg bg-amber-50/70 p-3 border border-amber-200">
                      <div>
                        <label className="block text-[11px] font-semibold text-amber-900 mb-1">
                          Cheque Number *
                        </label>
                        <input
                          type="text"
                          value={chequeNumber}
                          onChange={(e) => setChequeNumber(e.target.value)}
                          placeholder="e.g. CHQ-882194"
                          className="w-full h-10 px-3 text-sm rounded-lg border border-amber-300 bg-white"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-amber-900 mb-1">
                          Cheque Date *
                        </label>
                        <input
                          type="date"
                          value={chequeDate}
                          onChange={(e) => setChequeDate(e.target.value)}
                          className="w-full h-10 px-3 text-sm rounded-lg border border-amber-300 bg-white"
                        />
                      </div>
                      <label className="block text-[11px] font-semibold text-amber-900">
                        Drawer bank
                        <input
                          value={drawerBank}
                          onChange={(event) => setDrawerBank(event.target.value)}
                          className="mt-1 h-10 w-full rounded-lg border border-amber-300 bg-white px-3 text-sm"
                        />
                      </label>
                    </div>
                  )}

                  <div>
                    <input
                      type="text"
                      value={notes}
                      onChange={(e) => setNotes(e.target.value)}
                      placeholder="Optional collection remarks..."
                      className="w-full h-9 px-3 text-xs rounded-lg border border-slate-200 bg-slate-50 focus:bg-white"
                    />
                  </div>

                  {/* Live Allocation Distribution Summary */}
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-slate-50 border border-slate-200 px-3 py-2 text-xs">
                    <div className="flex flex-wrap items-center gap-3">
                      <span>
                        Allocated:{' '}
                        <strong className="text-slate-900 tabular-nums">
                          {formatCurrency(allocationSummary.totalAllocated)}
                        </strong>
                      </span>
                      <span className="text-emerald-700 font-medium">
                        {allocationSummary.fullCount} Full
                      </span>
                      <span className="text-amber-700 font-medium">
                        {allocationSummary.partialCount} Partial
                      </span>
                      {allocationSummary.unallocatedRemainder > 0 && (
                        <span className="text-sky-700 font-medium">
                          Unallocated: {formatCurrency(allocationSummary.unallocatedRemainder)}
                        </span>
                      )}
                    </div>
                    {isManualMode && (
                      <button
                        type="button"
                        onClick={() => {
                          setIsManualMode(false);
                          setManualAllocations({});
                        }}
                        className="text-primary font-semibold hover:underline cursor-pointer"
                      >
                        Reset to FIFO Auto-Allocation
                      </button>
                    )}
                  </div>
                </Card>
              )}

              {/* Selection Header */}
              {canCollect && collectibleInvoices.length > 0 && (
                <div className="flex items-center justify-between gap-2 bg-slate-50 px-3.5 py-2.5 rounded-xl border border-slate-200">
                  <div className="text-xs text-slate-700">
                    <strong>{selectedInvoiceIds.size}</strong> of{' '}
                    <strong>{collectibleInvoices.length}</strong> outstanding invoice(s) selected
                    (sorted oldest due date first).
                  </div>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={handleSelectAllCollectible}
                    className="h-8 text-xs shrink-0"
                  >
                    {collectibleInvoices.every((i) => selectedInvoiceIds.has(i.id))
                      ? 'Deselect All'
                      : 'Select All'}
                  </Button>
                </div>
              )}

              {/* Invoice Cards */}
              <div className="space-y-3">
                {(canCollect ? collectibleInvoices : issuedInvoices).map((inv) => {
                  const isSelected = selectedInvoiceIds.has(inv.id);
                  const alloc = allocationsByInvoiceId[inv.id] ?? {
                    invoiceId: inv.id,
                    allocatedAmount: 0,
                    settlementType: 'UNPAID' as const,
                  };
                  const uncollected = Number(inv.uncollectedAmount ?? inv.balanceAmount ?? 0);
                  const pendingAmt = Number(inv.pendingPaymentAmount ?? 0);
                  const paidAmt = Number(inv.paidAmount ?? 0);
                  const totalAmt = Number(inv.totalAmount ?? 0);

                  return (
                    <Card
                      key={inv.id}
                      className={cn(
                        'p-3.5 sm:p-4 border transition-all',
                        isSelected && canCollect
                          ? alloc.allocatedAmount > 0
                            ? 'border-primary ring-2 ring-primary/15 bg-primary/[0.02]'
                            : 'border-slate-300 bg-white'
                          : 'border-slate-200 opacity-75 bg-slate-50/40',
                      )}
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex items-start gap-3 min-w-0">
                          {canCollect && (
                            <input
                              type="checkbox"
                              checked={isSelected}
                              onChange={() => toggleInvoice(inv.id)}
                              aria-label={`Select ${inv.invoiceNumber}`}
                              className="mt-1 h-5 w-5 rounded border-slate-300 text-primary cursor-pointer shrink-0"
                            />
                          )}
                          <div className="min-w-0">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="font-mono font-bold text-sm text-slate-900">
                                {inv.invoiceNumber}
                              </span>
                              <InvoiceStatusBadge
                                status={(inv.collectionStatus || inv.status) as any}
                              />
                              {canCollect && isSelected && getSettlementBadge(alloc.settlementType)}
                            </div>
                            <div className="text-xs text-slate-500 mt-1 flex flex-wrap gap-x-3 gap-y-0.5">
                              <span>Invoice Date: {formatDate(inv.invoiceDate)}</span>
                              <span className="font-medium text-slate-700">
                                Due Date: {formatDate(inv.dueDate)}
                              </span>
                            </div>
                          </div>
                        </div>

                        <div className="text-right shrink-0">
                          <div className="text-[11px] text-slate-500">Outstanding</div>
                          <div className="text-sm sm:text-base font-bold text-slate-900 tabular-nums">
                            {formatCurrency(uncollected)}
                          </div>
                          <div className="text-[10.5px] text-slate-500 tabular-nums">
                            Original: {formatCurrency(totalAmt)}
                          </div>
                        </div>
                      </div>

                      {/* Financial Breakdown & Per-Invoice Allocation Input */}
                      <div className="mt-3 pt-2.5 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3">
                        <div className="flex flex-wrap gap-x-4 gap-y-1 text-[11px]">
                          <span className="text-emerald-700 font-medium">
                            Approved Paid: {formatCurrency(paidAmt)}
                          </span>
                          {pendingAmt > 0 && (
                            <span className="text-sky-700 font-medium">
                              Pending Finance: {formatCurrency(pendingAmt)}
                            </span>
                          )}
                        </div>

                        {canCollect && isSelected && (
                          <div className="flex items-center gap-2 ml-auto">
                            <span className="text-[11px] font-semibold text-slate-600">
                              Allocated (LKR):
                            </span>
                            <input
                              aria-label={`Allocation for ${inv.invoiceNumber}`}
                              type="number"
                              min="0"
                              max={uncollected}
                              step="0.01"
                              value={
                                isManualMode
                                  ? manualAllocations[inv.id] ?? String(alloc.allocatedAmount)
                                  : alloc.allocatedAmount > 0
                                    ? String(alloc.allocatedAmount)
                                    : ''
                              }
                              placeholder="0.00"
                              onChange={(e) =>
                                handleManualInvoiceAllocationChange(inv, e.target.value)
                              }
                              className="w-32 h-9 px-2.5 text-right text-sm font-bold rounded-lg border border-slate-300 bg-white focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary tabular-nums"
                            />
                          </div>
                        )}
                      </div>
                    </Card>
                  );
                })}
              </div>
            </>
          )}
          {financeView && invoicesRes && invoicesRes.meta.total > 10 && (
            <PaginationControls currentPage={financeInvoicePage} pageSize={10} totalItems={invoicesRes.meta.total}
              onPageChange={setFinanceInvoicePage} label="invoices" />
          )}
        </div>
      )}

      {/* TAB 2: Collected Payment History (Showing Pending Finance & Approved Collections Grouped by Batch Receipt) */}
      {activeTab === 'history' && (
        <div className="space-y-3">
          {customerPaymentGroups.length > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-2 bg-slate-50 px-3.5 py-2.5 rounded-xl border border-slate-200">
              <div className="flex flex-wrap items-center gap-1.5">
                {(
                  [
                    { id: 'ALL', label: 'All' },
                    { id: 'PENDING', label: 'Pending Finance' },
                    { id: 'APPROVED', label: 'Approved' },
                    { id: 'OTHER', label: 'Rejected / Reversed' },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setHistoryStatusFilter(tab.id)}
                    className={cn(
                      'px-2.5 py-1 rounded-md text-xs font-semibold transition-colors cursor-pointer',
                      historyStatusFilter === tab.id
                        ? 'bg-slate-900 text-white'
                        : 'bg-white text-slate-700 border border-slate-200 hover:bg-slate-100',
                    )}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
              <span className="text-xs text-slate-500">
                Showing {filteredHistoryGroups.length} collection(s)
              </span>
            </div>
          )}

          {financeView && (paymentsRes?.meta.total ?? 0) > 100 && (
            <p className="text-sm text-muted-foreground">Showing the latest 100 payment allocations. Use Sales Collection Tracking to search older payments.</p>
          )}
          {financeView && paymentsLoading ? <p role="status" className="text-sm text-muted-foreground">Loading payment history…</p>
            : financeView && paymentsError ? <p role="alert" className="text-sm text-destructive">Could not load payment history. <Button variant="outline" onClick={() => void refetchPayments()}>Retry</Button></p>
            : filteredHistoryGroups.length === 0 ? (
            <Card className="p-8 text-center text-sm text-slate-500">
              {customerPaymentGroups.length === 0
                ? 'No payment collections recorded for this customer yet.'
                : 'No payment collections match the selected status filter.'}
            </Card>
          ) : (
            filteredHistoryGroups.map((group) => {
              const receipt = buildGroupReceipt(group);
              const isBulk = group.items.length > 1;
              return (
                <Card key={group.key} className="p-3.5 sm:p-4 border-slate-200 space-y-3">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-mono font-bold text-sm text-slate-900">
                          {group.receiptNumber}
                        </span>
                        {isBulk && (
                          <Badge variant="info" className="text-[10px]">
                            Bulk ({group.items.length} invoices)
                          </Badge>
                        )}
                        {!isBulk && (
                          <>
                            {getPaymentApprovalBadge(group.items[0].status)}
                            {getHandoverBadge(group.items[0].handoverStatus)}
                          </>
                        )}
                      </div>
                      <div className="text-xs text-slate-500 mt-1 flex flex-wrap gap-x-3 gap-y-0.5">
                        <span className="inline-flex items-center gap-1">
                          <Clock className="h-3.5 w-3.5" />
                          {formatDateTime(group.collectionDate)}
                        </span>
                        {!isBulk && (
                          <span className="inline-flex items-center gap-1">
                            <FileText className="h-3.5 w-3.5" />
                            Invoice: <strong>{group.items[0].invoice?.invoiceNumber}</strong>
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="text-right">
                      <div className="text-base font-bold text-slate-900 tabular-nums">
                        {formatCurrency(group.totalAmount)}
                      </div>
                      <div className="text-[11px] font-semibold text-slate-600">
                        {group.paymentMethod === 'BANK_TRANSFER'
                          ? `Bank Transfer (${group.referenceNumber || '-'})`
                          : group.paymentMethod === 'CHEQUE'
                            ? `Cheque (${group.chequeNumber || '-'})`
                            : 'Cash'}
                      </div>
                    </div>
                  </div>

                  {/* Individual Invoice Allocations inside a Bulk Collection */}
                  {isBulk && (
                    <div className="rounded-lg bg-slate-50 border border-slate-200 divide-y divide-slate-200">
                      {group.items.map((item) => (
                        <div
                          key={item.id}
                          className="px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-xs"
                        >
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="font-mono font-semibold text-slate-900">
                              {item.invoice?.invoiceNumber || item.invoiceId}
                            </span>
                            <span className="text-[11px] text-slate-500 font-mono">
                              ({item.paymentNumber})
                            </span>
                            {getPaymentApprovalBadge(item.status)}
                            {getHandoverBadge(item.handoverStatus)}
                          </div>
                          <span className="font-bold text-slate-900 tabular-nums">
                            {formatCurrency(Number(item.amount))}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 text-xs">
                    <div className="flex items-center gap-1.5 text-slate-700">
                      <UserCheck className="h-3.5 w-3.5 text-primary" />
                      <span>
                        Collected by: <strong>{group.collectorName}</strong>
                        {group.collectorRole ? ` (${group.collectorRole})` : ''}
                      </span>
                    </div>

                    <div className="flex items-center gap-1.5">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => {
                          setActiveReceipt(receipt);
                          setReceiptModalOpen(true);
                        }}
                        className="h-8 text-xs gap-1"
                      >
                        <Printer className="h-3.5 w-3.5" /> Receipt
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => {
                          const f = downloadCollectionReceiptPdf(receipt);
                          toast.success(`Downloaded ${f}`);
                        }}
                        className="h-8 text-xs gap-1"
                      >
                        <FileDown className="h-3.5 w-3.5" /> PDF
                      </Button>
                      <SendWhatsAppButton
                        documentType="PAYMENT_RECEIPT"
                        documentId={receipt.receiptNumber}
                        fallbackPhone={receipt.customerWhatsapp || receipt.customerPhone}
                        fallbackRecipientName={receipt.customerName}
                        size="sm"
                        className="h-8 text-xs"
                      />
                    </div>
                  </div>
                </Card>
              );
            })
          )}
        </div>
      )}

      {/* Sticky Bottom Collection Bar */}
      {canCollect && activeTab === 'collect' && collectibleInvoices.length > 0 && (
        <div className="fixed bottom-0 left-0 right-0 z-40 border-t border-slate-200 bg-white/95 backdrop-blur-md shadow-2xl px-3 py-3 sm:px-6">
          <div className="max-w-6xl mx-auto flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs">
              <span className="font-bold text-slate-900">
                {allocationSummary.allocatedLines.length} invoice(s) allocated
              </span>
              <span className="text-slate-600">
                Method:{' '}
                <strong className="text-slate-900">
                  {paymentMethod === 'BANK_TRANSFER'
                    ? 'Bank Transfer'
                    : paymentMethod === 'CHEQUE'
                      ? 'Cheque'
                      : 'Cash'}
                </strong>
              </span>
              {allocationSummary.unallocatedRemainder > 0 && (
                <span className="text-sky-700 font-semibold">
                  Unallocated: {formatCurrency(allocationSummary.unallocatedRemainder)}
                </span>
              )}
            </div>

            <div className="flex items-center justify-between sm:justify-end gap-3">
              <div className="text-left sm:text-right">
                <div className="text-[10.5px] text-slate-500 uppercase font-semibold">
                  Total Collection
                </div>
                <div className="text-base font-black text-slate-900 tabular-nums">
                  {formatCurrency(allocationSummary.totalAllocated)}
                </div>
              </div>
              <Button
                type="button"
                disabled={
                  bulkMutation.isPending ||
                  allocationSummary.allocatedLines.length === 0 ||
                  allocationSummary.overAllocated ||
                  allocationSummary.unallocatedRemainder > 0 ||
                  enteredTotalAmount > selectedCollectibleTotal + 0.01
                }
                onClick={handleSubmitCollection}
                className="h-11 px-5 text-sm font-bold shadow-md"
              >
                {bulkMutation.isPending ? 'Submitting...' : 'Submit Collection'}
              </Button>
            </div>
          </div>
        </div>
      )}

      <CollectionReceiptModal
        open={receiptModalOpen}
        onClose={() => setReceiptModalOpen(false)}
        receipt={activeReceipt}
      />
    </div>
  );
}
