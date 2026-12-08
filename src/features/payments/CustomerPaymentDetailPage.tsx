import React, { useEffect, useMemo, useState } from 'react';
import { useParams, useSearchParams } from 'react-router-dom';
import { useNavigationContext } from '../../hooks/useSmartBack';
import { useAuth } from '../../hooks/useAuth';
import { useCustomer, useCustomerFinancials } from '../../api/customers/customers.hooks';
import { useInvoices } from '../../api/invoices/invoices.hooks';
import type { InvoiceApi } from '../../api/invoices/invoices.types';
import {
  useInvoicePayments,
  useRecordBulkInvoicePayment,
} from '../../api/invoice-payments/invoice-payments.hooks';
import type { ApiPaymentMethod, InvoicePaymentRecord } from '../../api/invoice-payments/invoice-payments.types';
import { InvoiceStatusBadge } from '../invoices/InvoiceStatusBadge';
import { CollectionReceiptModal } from './components/CollectionReceiptModal';
import {
  CollectionReceiptPayload,
  downloadCollectionReceiptPdf,
  shareCollectionReceiptOnWhatsApp,
} from '../../services/CollectionReceiptService';
import { Card } from '../../components/ui/card';
import { Button } from '../../components/ui/button';
import { Badge } from '../../components/ui/badge';
import { formatCurrency, formatDate, formatDateTime } from '../../utils/formatters';
import { cn } from '../../utils/cn';
import { toast } from 'sonner';
import {
  ArrowLeft,
  Banknote,
  Building2,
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
  UserCheck,
} from 'lucide-react';

interface InvoiceLineDraft {
  selected: boolean;
  amount: string;
  paymentMethod: ApiPaymentMethod;
  referenceNumber: string;
  transferDate: string;
  chequeNumber: string;
  chequeDate: string;
  notes: string;
}

const DEFAULT_TODAY = () => new Date().toISOString().slice(0, 10);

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

export function CustomerPaymentDetailPage() {
  const { customerId, id } = useParams<{ customerId?: string; id?: string }>();
  const effectiveCustomerId = customerId || id || '';
  const { goBack } = useNavigationContext('/payments/collect');
  const [searchParams] = useSearchParams();
  const { currentUser, role } = useAuth();

  const isDirector = role === 'DIRECTOR';
  const canCollect = ['SALES_REP', 'AREA_MANAGER', 'SALES_MANAGER', 'MANAGER'].includes(role ?? '');

  const { data: customer, isLoading: customerLoading } = useCustomer(effectiveCustomerId);
  const { data: financials } = useCustomerFinancials(effectiveCustomerId);
  const { data: invoicesRes, isLoading: invoicesLoading } = useInvoices({
    customerId: effectiveCustomerId,
    limit: 100,
  });
  const { data: paymentsRes } = useInvoicePayments({
    limit: 100,
  });

  const bulkMutation = useRecordBulkInvoicePayment();

  const [drafts, setDrafts] = useState<Record<string, InvoiceLineDraft>>({});
  const [activeTab, setActiveTab] = useState<'collect' | 'history'>(
    isDirector ? 'history' : 'collect',
  );
  const [receiptModalOpen, setReceiptModalOpen] = useState(false);
  const [activeReceipt, setActiveReceipt] = useState<CollectionReceiptPayload | null>(null);

  const issuedInvoices = useMemo(() => {
    const list = invoicesRes?.data ?? [];
    return list
      .filter((inv) => ['ISSUED', 'PARTIALLY_PAID', 'PAID'].includes(inv.status))
      .sort((a, b) => new Date(a.dueDate).getTime() - new Date(b.dueDate).getTime());
  }, [invoicesRes]);

  const collectibleInvoices = useMemo(
    () =>
      issuedInvoices.filter((inv) => {
        const uncollected = Number(inv.uncollectedAmount ?? inv.balanceAmount ?? 0);
        return uncollected > 0 && inv.status !== 'PAID';
      }),
    [issuedInvoices],
  );

  const customerPayments = useMemo(() => {
    const raw: InvoicePaymentRecord[] = paymentsRes?.data ?? paymentsRes?.items ?? [];
    return raw.filter((p) => p.invoice?.customerId === effectiveCustomerId);
  }, [paymentsRes, effectiveCustomerId]);

  // Pre-select invoice if ?invoiceId= is in URL
  useEffect(() => {
    const targetInvoiceId = searchParams.get('invoiceId');
    if (!targetInvoiceId || collectibleInvoices.length === 0) return;
    const target = collectibleInvoices.find(
      (i) => i.id === targetInvoiceId || i.invoiceNumber === targetInvoiceId,
    );
    if (!target) return;
    const uncollected = Number(target.uncollectedAmount ?? target.balanceAmount ?? 0);
    setDrafts((prev) => {
      if (prev[target.id]?.selected) return prev;
      return {
        ...prev,
        [target.id]: {
          selected: true,
          amount: uncollected > 0 ? String(uncollected) : '',
          paymentMethod: 'CASH',
          referenceNumber: '',
          transferDate: DEFAULT_TODAY(),
          chequeNumber: '',
          chequeDate: DEFAULT_TODAY(),
          notes: '',
        },
      };
    });
  }, [searchParams, collectibleInvoices]);

  const getDraft = (inv: InvoiceApi): InvoiceLineDraft => {
    const uncollected = Number(inv.uncollectedAmount ?? inv.balanceAmount ?? 0);
    return (
      drafts[inv.id] ?? {
        selected: false,
        amount: uncollected > 0 ? String(uncollected) : '',
        paymentMethod: 'CASH',
        referenceNumber: '',
        transferDate: DEFAULT_TODAY(),
        chequeNumber: '',
        chequeDate: DEFAULT_TODAY(),
        notes: '',
      }
    );
  };

  const updateDraft = (inv: InvoiceApi, patch: Partial<InvoiceLineDraft>) => {
    setDrafts((prev) => ({
      ...prev,
      [inv.id]: {
        ...getDraft(inv),
        ...patch,
      },
    }));
  };

  const toggleInvoice = (inv: InvoiceApi) => {
    const current = getDraft(inv);
    updateDraft(inv, { selected: !current.selected });
  };

  const handleSelectAllCollectible = () => {
    const allSelected =
      collectibleInvoices.length > 0 &&
      collectibleInvoices.every((inv) => getDraft(inv).selected);

    setDrafts((prev) => {
      const next = { ...prev };
      for (const inv of collectibleInvoices) {
        const current = next[inv.id] ?? getDraft(inv);
        next[inv.id] = { ...current, selected: !allSelected };
      }
      return next;
    });
  };

  const selectedLines = useMemo(
    () =>
      collectibleInvoices
        .map((inv) => ({ invoice: inv, draft: getDraft(inv) }))
        .filter((x) => x.draft.selected),
    [collectibleInvoices, drafts],
  );

  const selectedSummary = useMemo(() => {
    let cash = 0;
    let bank = 0;
    let cheque = 0;
    for (const { draft } of selectedLines) {
      const amt = Number(draft.amount) || 0;
      if (draft.paymentMethod === 'CASH') cash += amt;
      else if (draft.paymentMethod === 'BANK_TRANSFER') bank += amt;
      else if (draft.paymentMethod === 'CHEQUE') cheque += amt;
    }
    return {
      cash,
      bank,
      cheque,
      total: cash + bank + cheque,
      hasCash: cash > 0,
    };
  }, [selectedLines]);

  const handleSubmitCollection = async () => {
    if (!canCollect) {
      toast.error('You do not have permission to collect payments.');
      return;
    }
    if (selectedLines.length === 0) {
      toast.error('Select at least one outstanding invoice to collect.');
      return;
    }

    for (const { invoice, draft } of selectedLines) {
      const amt = Number(draft.amount);
      const maxCollectible = Number(invoice.uncollectedAmount ?? invoice.balanceAmount ?? 0);
      if (!Number.isFinite(amt) || amt <= 0) {
        toast.error(`Enter a valid positive amount for ${invoice.invoiceNumber}.`);
        return;
      }
      if (amt > maxCollectible + 0.0001) {
        toast.error(
          `Amount for ${invoice.invoiceNumber} (${formatCurrency(amt)}) exceeds collectible balance (${formatCurrency(maxCollectible)}).`,
        );
        return;
      }
      if (draft.paymentMethod === 'BANK_TRANSFER') {
        if (!draft.referenceNumber.trim()) {
          toast.error(`Transfer Reference Number is mandatory for ${invoice.invoiceNumber}.`);
          return;
        }
        if (!draft.transferDate) {
          toast.error(`Transfer Date is mandatory for ${invoice.invoiceNumber}.`);
          return;
        }
      }
      if (draft.paymentMethod === 'CHEQUE') {
        if (!draft.chequeNumber.trim()) {
          toast.error(`Cheque Number is mandatory for ${invoice.invoiceNumber}.`);
          return;
        }
        if (!draft.chequeDate) {
          toast.error(`Cheque Date is mandatory for ${invoice.invoiceNumber}.`);
          return;
        }
      }
    }

    try {
      const res = await bulkMutation.mutateAsync({
        customerId: effectiveCustomerId,
        items: selectedLines.map(({ invoice, draft }) => ({
          invoiceId: invoice.id,
          amount: Number(draft.amount),
          paymentMethod: draft.paymentMethod,
          referenceNumber:
            draft.paymentMethod === 'BANK_TRANSFER' ? draft.referenceNumber.trim() : undefined,
          transferDate:
            draft.paymentMethod === 'BANK_TRANSFER' ? draft.transferDate : undefined,
          chequeNumber: draft.paymentMethod === 'CHEQUE' ? draft.chequeNumber.trim() : undefined,
          chequeDate: draft.paymentMethod === 'CHEQUE' ? draft.chequeDate : undefined,
          notes: draft.notes.trim() || undefined,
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

      setDrafts({});
      setActiveReceipt(receiptPayload);
      // Automatically open Thermal Receipt modal on Cash collection (or let user print/save PDF/WhatsApp)
      if (selectedSummary.hasCash) {
        setReceiptModalOpen(true);
      } else {
        setReceiptModalOpen(true);
      }
    } catch {
      // Error toast is already surfaced by api client
    }
  };

  const buildSingleHistoryReceipt = (p: InvoicePaymentRecord): CollectionReceiptPayload => ({
    receiptNumber: p.batchReceiptNumber || p.paymentNumber || p.id,
    collectionDate: p.collectionDate || p.createdAt,
    customerName: customer?.displayName || customer?.companyName || p.invoice?.customerName || 'Customer',
    customerCode: customer?.customerCode ?? null,
    customerPhone: customer?.primaryContactNumber ?? null,
    customerWhatsapp: customer?.whatsappNumber ?? null,
    collectorName: p.collector?.fullName || 'Collector',
    totalAmount: Number(p.amount),
    remainingCustomerBalance: financials?.totalOutstanding,
    lines: [
      {
        invoiceId: p.invoiceId,
        invoiceNumber: p.invoice?.invoiceNumber || p.invoiceId,
        paymentNumber: p.paymentNumber || p.id,
        paymentMethod: p.paymentMethod,
        amount: Number(p.amount),
        referenceNumber: p.referenceNumber,
        transferDate: p.transferDate,
        chequeNumber: p.chequeNumber,
        chequeDate: p.chequeDate,
      },
    ],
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
    <div className="p-3 sm:p-6 pb-28 sm:pb-8 max-w-6xl mx-auto space-y-4">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <Button type="button" variant="outline" size="sm" onClick={goBack} className="h-9 px-2.5">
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
          Collection History ({customerPayments.length})
        </button>
        {isDirector && (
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
            Outstanding Invoices ({issuedInvoices.length})
          </button>
        )}
      </div>

      {/* TAB 1: Invoice-Wise & Bulk Invoice-Wise Collection (or Director Read-Only Invoices) */}
      {activeTab === 'collect' && (
        <div className="space-y-3">
          {canCollect && collectibleInvoices.length > 0 && (
            <div className="flex items-center justify-between gap-2 bg-slate-50 px-3.5 py-2.5 rounded-xl border border-slate-200">
              <div className="text-xs text-slate-700">
                Select one or multiple invoices below to record payments in a single submission.
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={handleSelectAllCollectible}
                className="h-8 text-xs shrink-0"
              >
                {collectibleInvoices.every((i) => getDraft(i).selected)
                  ? 'Clear Selection'
                  : 'Select All'}
              </Button>
            </div>
          )}

          {(canCollect ? collectibleInvoices : issuedInvoices).length === 0 ? (
            <Card className="p-8 text-center space-y-2">
              <CheckCircle2 className="h-8 w-8 text-emerald-500 mx-auto" />
              <div className="text-sm font-semibold text-slate-800">
                No collectible invoices remaining
              </div>
              <p className="text-xs text-slate-500">
                All issued invoices for this customer are either collected or paid.
              </p>
            </Card>
          ) : (
            <div className="space-y-3">
              {(canCollect ? collectibleInvoices : issuedInvoices).map((inv) => {
                const draft = getDraft(inv);
                const uncollected = Number(inv.uncollectedAmount ?? inv.balanceAmount ?? 0);
                const pendingAmt = Number(inv.pendingPaymentAmount ?? 0);
                const paidAmt = Number(inv.paidAmount ?? 0);
                const totalAmt = Number(inv.totalAmount ?? 0);

                return (
                  <Card
                    key={inv.id}
                    className={cn(
                      'p-3.5 sm:p-4 border transition-all',
                      draft.selected && canCollect
                        ? 'border-primary ring-2 ring-primary/15 bg-primary/[0.02]'
                        : 'border-slate-200',
                    )}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-start gap-3 min-w-0">
                        {canCollect && (
                          <input
                            type="checkbox"
                            checked={draft.selected}
                            onChange={() => toggleInvoice(inv)}
                            className="mt-1 h-5 w-5 rounded border-slate-300 text-primary cursor-pointer shrink-0"
                          />
                        )}
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="font-mono font-bold text-sm text-slate-900">
                              {inv.invoiceNumber}
                            </span>
                            <InvoiceStatusBadge
                              status={inv.collectionStatus || inv.status}
                            />
                          </div>
                          <div className="text-xs text-slate-500 mt-1 flex flex-wrap gap-x-3 gap-y-0.5">
                            <span>Issued: {formatDate(inv.invoiceDate)}</span>
                            <span>Due: {formatDate(inv.dueDate)}</span>
                          </div>
                        </div>
                      </div>

                      <div className="text-right shrink-0">
                        <div className="text-[11px] text-slate-500">Collectible</div>
                        <div className="text-sm sm:text-base font-bold text-slate-900 tabular-nums">
                          {formatCurrency(uncollected)}
                        </div>
                        <div className="text-[10.5px] text-slate-500 tabular-nums">
                          of {formatCurrency(totalAmt)}
                        </div>
                      </div>
                    </div>

                    {(paidAmt > 0 || pendingAmt > 0) && (
                      <div className="mt-2 pt-2 border-t border-slate-100 flex flex-wrap gap-3 text-[11px]">
                        {paidAmt > 0 && (
                          <span className="text-emerald-700 font-medium">
                            Approved Paid: {formatCurrency(paidAmt)}
                          </span>
                        )}
                        {pendingAmt > 0 && (
                          <span className="text-sky-700 font-medium">
                            Pending Finance: {formatCurrency(pendingAmt)}
                          </span>
                        )}
                      </div>
                    )}

                    {/* Per-Invoice Collection Form when selected */}
                    {canCollect && draft.selected && (
                      <div className="mt-3 pt-3 border-t border-slate-200 space-y-3">
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <div>
                            <label className="block text-[11px] font-semibold uppercase tracking-wide text-slate-600 mb-1">
                              Collected Amount (LKR) *
                            </label>
                            <div className="flex gap-1.5">
                              <input
                                type="number"
                                min="0.01"
                                step="0.01"
                                max={uncollected}
                                value={draft.amount}
                                onChange={(e) => updateDraft(inv, { amount: e.target.value })}
                                className="flex-1 h-10 px-3 text-sm font-bold rounded-lg border border-slate-300 bg-white focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary"
                              />
                              <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                onClick={() => updateDraft(inv, { amount: String(uncollected) })}
                                className="h-10 text-xs px-3"
                              >
                                Full
                              </Button>
                            </div>
                          </div>

                          <div>
                            <label className="block text-[11px] font-semibold uppercase tracking-wide text-slate-600 mb-1">
                              Payment Method *
                            </label>
                            <div className="grid grid-cols-3 gap-1.5">
                              {(
                                [
                                  { value: 'CASH', label: 'Cash', icon: Banknote },
                                  { value: 'BANK_TRANSFER', label: 'Bank', icon: Landmark },
                                  { value: 'CHEQUE', label: 'Cheque', icon: CreditCard },
                                ] as const
                              ).map(({ value, label, icon: Icon }) => (
                                <button
                                  key={value}
                                  type="button"
                                  onClick={() => updateDraft(inv, { paymentMethod: value })}
                                  className={cn(
                                    'h-10 px-2 rounded-lg border text-xs font-semibold flex items-center justify-center gap-1 transition-all cursor-pointer',
                                    draft.paymentMethod === value
                                      ? 'bg-primary text-white border-primary shadow-xs'
                                      : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50',
                                  )}
                                >
                                  <Icon className="h-3.5 w-3.5 shrink-0" />
                                  <span>{label}</span>
                                </button>
                              ))}
                            </div>
                          </div>
                        </div>

                        {draft.paymentMethod === 'BANK_TRANSFER' && (
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 rounded-lg bg-sky-50/70 p-3 border border-sky-200">
                            <div>
                              <label className="block text-[11px] font-semibold text-sky-900 mb-1">
                                Transfer Reference Number *
                              </label>
                              <input
                                type="text"
                                value={draft.referenceNumber}
                                onChange={(e) =>
                                  updateDraft(inv, { referenceNumber: e.target.value })
                                }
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
                                value={draft.transferDate}
                                onChange={(e) =>
                                  updateDraft(inv, { transferDate: e.target.value })
                                }
                                className="w-full h-10 px-3 text-sm rounded-lg border border-sky-300 bg-white"
                              />
                            </div>
                          </div>
                        )}

                        {draft.paymentMethod === 'CHEQUE' && (
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 rounded-lg bg-amber-50/70 p-3 border border-amber-200">
                            <div>
                              <label className="block text-[11px] font-semibold text-amber-900 mb-1">
                                Cheque Number *
                              </label>
                              <input
                                type="text"
                                value={draft.chequeNumber}
                                onChange={(e) =>
                                  updateDraft(inv, { chequeNumber: e.target.value })
                                }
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
                                value={draft.chequeDate}
                                onChange={(e) =>
                                  updateDraft(inv, { chequeDate: e.target.value })
                                }
                                className="w-full h-10 px-3 text-sm rounded-lg border border-amber-300 bg-white"
                              />
                            </div>
                          </div>
                        )}

                        <div>
                          <input
                            type="text"
                            value={draft.notes}
                            onChange={(e) => updateDraft(inv, { notes: e.target.value })}
                            placeholder="Optional remarks for this invoice..."
                            className="w-full h-9 px-3 text-xs rounded-lg border border-slate-200 bg-slate-50 focus:bg-white"
                          />
                        </div>
                      </div>
                    )}
                  </Card>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB 2: Payment Collection History (Showing Collector Name, Handover Status & Receipt Actions) */}
      {activeTab === 'history' && (
        <div className="space-y-3">
          {customerPayments.length === 0 ? (
            <Card className="p-8 text-center text-sm text-slate-500">
              No payment collections recorded for this customer yet.
            </Card>
          ) : (
            customerPayments.map((p) => {
              const receipt = buildSingleHistoryReceipt(p);
              return (
                <Card key={p.id} className="p-3.5 sm:p-4 border-slate-200 space-y-2.5">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-mono font-bold text-sm text-slate-900">
                          {p.paymentNumber || p.receiptNumber}
                        </span>
                        {getPaymentApprovalBadge(p.status)}
                        {getHandoverBadge(p.handoverStatus)}
                      </div>
                      <div className="text-xs text-slate-500 mt-1 flex flex-wrap gap-x-3 gap-y-0.5">
                        <span className="inline-flex items-center gap-1">
                          <FileText className="h-3.5 w-3.5" />
                          Invoice: <strong>{p.invoice?.invoiceNumber}</strong>
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <Clock className="h-3.5 w-3.5" />
                          {formatDateTime(p.collectionDate)}
                        </span>
                      </div>
                    </div>

                    <div className="text-right">
                      <div className="text-base font-bold text-slate-900 tabular-nums">
                        {formatCurrency(Number(p.amount))}
                      </div>
                      <div className="text-[11px] font-semibold text-slate-600">
                        {p.paymentMethod === 'BANK_TRANSFER'
                          ? `Bank Transfer (${p.referenceNumber || '-'})`
                          : p.paymentMethod === 'CHEQUE'
                            ? `Cheque (${p.chequeNumber || '-'})`
                            : 'Cash'}
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 text-xs">
                    <div className="flex items-center gap-1.5 text-slate-700">
                      <UserCheck className="h-3.5 w-3.5 text-primary" />
                      <span>
                        Collected by: <strong>{p.collector?.fullName || 'Collector'}</strong>
                        {p.collector?.role?.name ? ` (${p.collector.role.name})` : ''}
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
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => shareCollectionReceiptOnWhatsApp(receipt)}
                        className="h-8 text-xs gap-1 text-emerald-700 border-emerald-200 hover:bg-emerald-50"
                      >
                        <MessageSquare className="h-3.5 w-3.5" /> WhatsApp
                      </Button>
                    </div>
                  </div>
                </Card>
              );
            })
          )}
        </div>
      )}

      {/* Sticky Bottom Collection Bar (Mobile & Desktop) when invoices are selected */}
      {canCollect && activeTab === 'collect' && selectedLines.length > 0 && (
        <div className="fixed bottom-0 left-0 right-0 z-40 border-t border-slate-200 bg-white/95 backdrop-blur-md shadow-2xl px-3 py-3 sm:px-6">
          <div className="max-w-6xl mx-auto flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs">
              <span className="font-bold text-slate-900">
                {selectedLines.length} invoice(s) selected
              </span>
              {selectedSummary.cash > 0 && (
                <span className="text-emerald-700 font-semibold">
                  Cash: {formatCurrency(selectedSummary.cash)}
                </span>
              )}
              {selectedSummary.bank > 0 && (
                <span className="text-sky-700 font-semibold">
                  Bank: {formatCurrency(selectedSummary.bank)}
                </span>
              )}
              {selectedSummary.cheque > 0 && (
                <span className="text-amber-700 font-semibold">
                  Cheque: {formatCurrency(selectedSummary.cheque)}
                </span>
              )}
            </div>

            <div className="flex items-center justify-between sm:justify-end gap-3">
              <div className="text-left sm:text-right">
                <div className="text-[10.5px] text-slate-500 uppercase font-semibold">
                  Total Collection
                </div>
                <div className="text-base font-black text-slate-900 tabular-nums">
                  {formatCurrency(selectedSummary.total)}
                </div>
              </div>
              <Button
                type="button"
                disabled={bulkMutation.isPending}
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
