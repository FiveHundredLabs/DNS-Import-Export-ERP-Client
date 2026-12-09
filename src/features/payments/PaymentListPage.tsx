import { getChequeAllocationKey } from '../../api/invoice-payments';
import React, { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../hooks/useAuth';
import {
  useFinanceRecipients,
  useInvoicePayments,
  useMyHandoverCollections,
  useRequestPaymentHandover,
} from '../../api/invoice-payments/invoice-payments.hooks';
import type {
  HandoverCollectionItem,
  InvoicePaymentRecord,
} from '../../api/invoice-payments/invoice-payments.types';
import { Card } from '../../components/ui/card';
import { Button } from '../../components/ui/button';
import { Badge } from '../../components/ui/badge';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '../../components/ui/dialog';
import { formatCurrency, formatDate, formatDateTime } from '../../utils/formatters';
import { cn } from '../../utils/cn';
import { toast } from 'sonner';
import {
  AlertTriangle,
  Banknote,
  Calendar,
  CheckCircle2,
  Clock,
  CreditCard,
  Eye,
  FileText,
  Landmark,
  RefreshCw,
  Send,
  ShieldAlert,
  UserCheck,
  Wallet,
} from 'lucide-react';

function getMethodLabel(method: string) {
  if (method === 'BANK_TRANSFER') return 'Bank Transfer';
  if (method === 'CHEQUE') return 'Cheque';
  return 'Cash';
}

function getMethodRef(item: {
  paymentMethod: string;
  referenceNumber?: string | null;
  transferDate?: string | null;
  chequeNumber?: string | null;
  chequeDate?: string | null;
}) {
  if (item.paymentMethod === 'BANK_TRANSFER') {
    const dt = item.transferDate ? formatDate(item.transferDate) : '';
    return `Ref: ${item.referenceNumber || '-'}${dt ? ` (${dt})` : ''}`;
  }
  if (item.paymentMethod === 'CHEQUE') {
    const dt = item.chequeDate ? formatDate(item.chequeDate) : '';
    return `Chq: ${item.chequeNumber || '-'}${dt ? ` (${dt})` : ''}`;
  }
  return 'Cash in hand';
}

function getHandoverBadge(status?: string) {
  if (status === 'HANDED_OVER') {
    return <Badge variant="success">Handed Over / Received by Finance</Badge>;
  }
  if (status === 'HANDOVER_REQUESTED') {
    return <Badge variant="info">Handover Requested</Badge>;
  }
  return <Badge variant="warning">Collected – Not Yet Handed Over</Badge>;
}

function getApprovalBadge(status: string) {
  if (status === 'APPROVED') return <Badge variant="success">Approved</Badge>;
  if (status === 'REJECTED') return <Badge variant="destructive">Rejected</Badge>;
  if (status === 'REVERSED') return <Badge variant="outline">Reversed</Badge>;
  if (status === 'BOUNCED') return <Badge variant="destructive">Bounced</Badge>;
  return <Badge variant="outline">Pending Finance</Badge>;
}

export function PaymentListPage() {
  const navigate = useNavigate();
  const { role } = useAuth();

  const isDirector = role === 'DIRECTOR';
  const canCollectOrHandover = ['SALES_REP', 'AREA_MANAGER', 'SALES_MANAGER', 'MANAGER'].includes(
    role ?? '',
  );

  const [activeTab, setActiveTab] = useState<'handover' | 'ledger'>(
    canCollectOrHandover ? 'handover' : 'ledger',
  );
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [handoverModalOpen, setHandoverModalOpen] = useState(false);
  const [recipientFinanceUserId, setRecipientFinanceUserId] = useState('');
  const [handoverNotes, setHandoverNotes] = useState('');
  const [ledgerPage, setLedgerPage] = useState(1);

  const {
    data: handoverData,
    isLoading: handoverLoading,
    isFetching: handoverFetching,
    refetch: refetchHandover,
  } = useMyHandoverCollections(canCollectOrHandover);

  const { data: financeRecipients = [], isLoading: recipientsLoading } = useFinanceRecipients(
    canCollectOrHandover && handoverModalOpen,
  );

  const requestHandoverMutation = useRequestPaymentHandover();

  const {
    data: ledgerRes,
    isLoading: ledgerLoading,
    refetch: refetchLedger,
  } = useInvoicePayments({ page: ledgerPage, limit: 25 });

  const ledgerItems: InvoicePaymentRecord[] = ledgerRes?.data ?? ledgerRes?.items ?? [];
  const ledgerMeta = ledgerRes?.meta ?? { total: 0, page: 1, limit: 25, totalPages: 1 };

  const allItems = handoverData?.items ?? [];
  const eligibleItems = useMemo(
    () => allItems.filter((i) => i.status === 'PENDING' && i.handoverStatus === 'NOT_HANDED_OVER'),
    [allItems],
  );
  const eligibleMap = useMemo(
    () => new Map(eligibleItems.map((i) => [i.id, i])),
    [eligibleItems],
  );

  const selectedItems = useMemo(
    () => selectedIds.map((id) => eligibleMap.get(id)).filter((x): x is HandoverCollectionItem => Boolean(x)),
    [selectedIds, eligibleMap],
  );

  const selectedTotals = useMemo(() => {
    let cash = 0;
    let cheque = 0;
    let bankTransfer = 0;
    for (const item of selectedItems) {
      if (item.paymentMethod === 'CASH') cash += item.amount;
      else if (item.paymentMethod === 'CHEQUE') cheque += item.amount;
      else if (item.paymentMethod === 'BANK_TRANSFER') bankTransfer += item.amount;
    }
    return { cash, cheque, bankTransfer, total: cash + cheque + bankTransfer };
  }, [selectedItems]);

  const toggleSelect = (id: string) => {
    const item = eligibleMap.get(id);
    if (!item) return;
    const chequeKey = getChequeAllocationKey(item);
    const ids = chequeKey
      ? eligibleItems.filter((other) => getChequeAllocationKey(other) === chequeKey).map((other) => other.id)
      : [id];
    setSelectedIds((previous) => previous.includes(id)
      ? previous.filter((paymentId) => !ids.includes(paymentId))
      : [...new Set([...previous, ...ids])]);

  };

  const toggleSelectAllEligible = () => {
    if (selectedItems.length === eligibleItems.length && eligibleItems.length > 0) {
      setSelectedIds([]);
    } else {
      setSelectedIds(eligibleItems.map((i) => i.id));
    }
  };

  const handleOpenHandoverModal = () => {
    if (eligibleItems.length === 0) {
      toast.info('You have no pending collections awaiting handover.');
      return;
    }
    if (selectedItems.length === 0) {
      setSelectedIds(eligibleItems.map((i) => i.id));
    }
    setHandoverModalOpen(true);
  };

  const handleSubmitHandover = async () => {
    const idsToSubmit = selectedItems.map((i) => i.id);
    if (idsToSubmit.length === 0) {
      toast.error('Select at least one collection record for handover.');
      return;
    }
    if (!recipientFinanceUserId) {
      toast.error('Please select the receiving Finance user.');
      return;
    }

    try {
      const res = await requestHandoverMutation.mutateAsync({
        paymentIds: idsToSubmit,
        recipientFinanceUserId,
        notes: handoverNotes.trim() || undefined,
      });
      toast.success(
        `Handover ${res.handoverNumber} requested for ${res.itemCount} collection(s) (${formatCurrency(res.totalAmount)}).`,
      );
      setSelectedIds([]);
      setHandoverNotes('');
      setHandoverModalOpen(false);
    } catch {
      // Error surfaced by API client
    }
  };

  const summary = handoverData?.summary;

  return (
    <div className="p-3 sm:p-6 pb-28 sm:pb-8 max-w-6xl mx-auto space-y-4">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-lg sm:text-xl font-bold text-slate-900 flex items-center gap-2">
            <Wallet className="h-5 w-5 text-primary" />
            {canCollectOrHandover ? 'Daily Payment Handover & Collections' : 'Payment Collections Registry'}
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            {canCollectOrHandover
              ? 'Manage your recorded invoice-wise collections and submit end-of-day handovers to Finance.'
              : 'Read-only visibility into customer collections, collector details, and Finance handover statuses.'}
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => {
              if (canCollectOrHandover) void refetchHandover();
              void refetchLedger();
            }}
            disabled={handoverFetching}
            className="h-9 text-xs gap-1.5"
          >
            <RefreshCw className={cn('h-3.5 w-3.5', handoverFetching && 'animate-spin')} />
            Refresh
          </Button>
          {canCollectOrHandover && eligibleItems.length > 0 && (
            <Button
              type="button"
              size="sm"
              onClick={handleOpenHandoverModal}
              className="h-9 text-xs font-bold gap-1.5 bg-emerald-600 hover:bg-emerald-700 text-white"
            >
              <Send className="h-3.5 w-3.5" />
              Request to Handover
            </Button>
          )}
        </div>
      </div>

      {isDirector && (
        <div className="rounded-xl border border-sky-200 bg-sky-50 px-3.5 py-2.5 text-xs text-sky-900 flex items-center gap-2">
          <ShieldAlert className="h-4 w-4 text-sky-600 shrink-0" />
          <span>
            <strong>Director View:</strong> You can inspect all collections, collector names, and
            handover statuses. Payment collection and handover submission are restricted to collectors.
          </span>
        </div>
      )}

      {/* Tabs */}
      {canCollectOrHandover && (
        <div className="flex items-center gap-2 border-b border-slate-200 pb-2">
          <button
            type="button"
            onClick={() => setActiveTab('handover')}
            className={cn(
              'px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer',
              activeTab === 'handover'
                ? 'bg-primary text-white shadow-xs'
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200',
            )}
          >
            My Daily Handover ({eligibleItems.length} pending)
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('ledger')}
            className={cn(
              'px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer',
              activeTab === 'ledger'
                ? 'bg-primary text-white shadow-xs'
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200',
            )}
          >
            Visible Payment Ledger ({ledgerMeta.total})
          </button>
        </div>
      )}

      {/* TAB 1: My Daily Handover (Strictly Collector's Own Collections) */}
      {canCollectOrHandover && activeTab === 'handover' && (
        <div className="space-y-4">
          {/* Overdue Handover Warning Banner */}
          {(summary?.notHandedOverTotals.overdueCount ?? 0) > 0 && (
            <div className="rounded-xl border-2 border-red-400 bg-red-50 p-3.5 text-xs text-red-900 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-start gap-2.5">
                <AlertTriangle className="h-5 w-5 text-red-600 shrink-0 mt-0.5" />
                <div>
                  <div className="font-bold text-red-900 text-sm">
                    Overdue Handover Alert — {summary!.notHandedOverTotals.overdueCount} Collection(s) Past Same-Day Handover
                  </div>
                  <p className="text-red-800 mt-0.5">
                    Money collected on previous days totaling{' '}
                    <strong>{formatCurrency(summary!.notHandedOverTotals.overdueTotal)}</strong> is
                    still not handed over to Finance. Please submit a handover request immediately.
                  </p>
                </div>
              </div>
              <Button
                type="button"
                size="sm"
                variant="destructive"
                onClick={() => {
                  const overdueIds = eligibleItems
                    .filter((i) => i.isHandoverOverdue)
                    .map((i) => i.id);
                  setSelectedIds(overdueIds);
                  setHandoverModalOpen(true);
                }}
                className="h-9 text-xs font-bold shrink-0"
              >
                Handover Overdue Now
              </Button>
            </div>
          )}

          {/* Method-Separated Summary Cards */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-3">
            <Card className="p-3.5 border-slate-200">
              <div className="text-[11px] text-slate-500 flex items-center justify-between">
                <span>Not Handed Over Total</span>
                <Wallet className="h-4 w-4 text-slate-400" />
              </div>
              <div className="text-lg font-bold text-slate-900 mt-1 tabular-nums">
                {formatCurrency(summary?.notHandedOverTotals.total ?? 0)}
              </div>
              <div className="text-[11px] text-slate-500">
                {summary?.notHandedOverTotals.count ?? 0} invoice receipt(s)
              </div>
            </Card>

            <Card className="p-3.5 border-emerald-200 bg-emerald-50/40">
              <div className="text-[11px] text-emerald-800 flex items-center justify-between font-medium">
                <span>Cash to Handover</span>
                <Banknote className="h-4 w-4 text-emerald-600" />
              </div>
              <div className="text-lg font-bold text-emerald-900 mt-1 tabular-nums">
                {formatCurrency(summary?.notHandedOverTotals.cash ?? 0)}
              </div>
            </Card>

            <Card className="p-3.5 border-amber-200 bg-amber-50/40">
              <div className="text-[11px] text-amber-800 flex items-center justify-between font-medium">
                <span>Cheques to Handover</span>
                <CreditCard className="h-4 w-4 text-amber-600" />
              </div>
              <div className="text-lg font-bold text-amber-900 mt-1 tabular-nums">
                {formatCurrency(summary?.notHandedOverTotals.cheque ?? 0)}
              </div>
            </Card>

            <Card className="p-3.5 border-sky-200 bg-sky-50/40">
              <div className="text-[11px] text-sky-800 flex items-center justify-between font-medium">
                <span>Bank Transfers</span>
                <Landmark className="h-4 w-4 text-sky-600" />
              </div>
              <div className="text-lg font-bold text-sky-900 mt-1 tabular-nums">
                {formatCurrency(summary?.notHandedOverTotals.bankTransfer ?? 0)}
              </div>
              <div className="text-[10.5px] text-sky-700">
                Requested: {formatCurrency(summary?.handoverRequestedTotals.total ?? 0)}
              </div>
            </Card>
          </div>

          {/* Selection Action Bar */}
          {eligibleItems.length > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs">
              <span className="text-slate-700">
                Select invoice-wise collections below to include in your handover request to Finance.
              </span>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={toggleSelectAllEligible}
                className="h-8 text-xs"
              >
                {selectedItems.length === eligibleItems.length
                  ? 'Clear Selection'
                  : `Select All Eligible (${eligibleItems.length})`}
              </Button>
            </div>
          )}

          {/* Collections Grouped by Date */}
          {handoverLoading ? (
            <Card className="p-8 text-center text-sm text-slate-500">
              Loading your recorded collections...
            </Card>
          ) : (handoverData?.groupedByDate ?? []).length === 0 ? (
            <Card className="p-8 text-center space-y-2">
              <CheckCircle2 className="h-8 w-8 text-emerald-500 mx-auto" />
              <div className="text-sm font-semibold text-slate-800">No collections recorded yet</div>
              <p className="text-xs text-slate-500">
                Collections you record under Customer Collections will appear here grouped by date.
              </p>
            </Card>
          ) : (
            <div className="space-y-4">
              {handoverData!.groupedByDate.map((group) => (
                <div key={group.date} className="space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2 px-1">
                    <div className="flex items-center gap-2 text-xs font-bold text-slate-800">
                      <Calendar className="h-4 w-4 text-primary" />
                      <span>{formatDate(group.date)}</span>
                      {group.overdueCount > 0 && (
                        <Badge variant="destructive" className="text-[10px]">
                          {group.overdueCount} Overdue Handover
                        </Badge>
                      )}
                    </div>
                    <div className="text-xs font-semibold text-slate-600 tabular-nums">
                      Day Total: {formatCurrency(group.totalAmount)}
                    </div>
                  </div>

                  <div className="space-y-2">
                    {group.items.map((item) => {
                      const isEligible = item.status === 'PENDING' && item.handoverStatus === 'NOT_HANDED_OVER';
                      const isChecked = selectedIds.includes(item.id);
                      const customerLabel =
                        item.invoice?.customer?.displayName ||
                        item.invoice?.customer?.companyName ||
                        item.invoice?.customerName ||
                        'Customer';

                      return (
                        <Card
                          key={item.id}
                          className={cn(
                            'p-3.5 border transition-all',
                            item.isHandoverOverdue
                              ? 'border-red-400 bg-red-50/75 ring-1 ring-red-300'
                              : isChecked
                                ? 'border-primary ring-2 ring-primary/15 bg-primary/[0.02]'
                                : 'border-slate-200',
                          )}
                        >
                          <div className="flex items-start justify-between gap-3">
                            <div className="flex items-start gap-3 min-w-0">
                              {isEligible && (
                                <input
                                  type="checkbox"
                                  checked={isChecked}
                                  onChange={() => toggleSelect(item.id)}
                                  className="mt-1 h-5 w-5 rounded border-slate-300 text-primary cursor-pointer shrink-0"
                                />
                              )}
                              <div className="min-w-0 space-y-1">
                                <div className="flex items-center gap-2 flex-wrap">
                                  <span className="font-mono font-bold text-xs sm:text-sm text-slate-900">
                                    {item.paymentNumber}
                                  </span>
                                  {isEligible && item.handoverProcessedAt ? (
                                    <Badge variant="warning">Returned for correction</Badge>
                                  ) : item.status === 'REJECTED' ? getApprovalBadge(item.status) : getHandoverBadge(item.handoverStatus)}
                                  {item.isHandoverOverdue && (
                                    <Badge variant="destructive" className="gap-1 font-bold">
                                      <AlertTriangle className="h-3 w-3" />
                                      {item.daysPendingHandover} day(s) pending handover
                                    </Badge>
                                  )}
                                </div>

                                <div className="text-xs text-slate-700 font-medium">
                                  {customerLabel} •{' '}
                                  <span className="font-mono font-semibold">
                                    {item.invoice?.invoiceNumber}
                                  </span>
                                </div>

                                {item.rejectionReason && <p className="text-xs text-destructive">{item.rejectionReason}</p>}

                                <div className="flex flex-wrap gap-x-3 gap-y-0.5 text-[11px] text-slate-600">
                                  <span>
                                    <strong>Method:</strong> {getMethodLabel(item.paymentMethod)} (
                                    {getMethodRef(item)})
                                  </span>
                                  <span>
                                    <strong>Collected:</strong> {formatDateTime(item.collectionDate)}
                                  </span>
                                  <span>
                                    <strong>Collector:</strong> {item.collector.fullName}
                                  </span>
                                </div>

                                {item.handoverRecipient && (
                                  <div className="text-[11px] text-sky-800 font-medium">
                                    Handover Ref: <strong>{item.handoverNumber}</strong> →{' '}
                                    {item.handoverRecipient.fullName} ({item.handoverRecipient.roleName})
                                    {item.handoverRequestedAt
                                      ? ` on ${formatDateTime(item.handoverRequestedAt)}`
                                      : ''}
                                  </div>
                                )}
                              </div>
                            </div>

                            <div className="text-right shrink-0 space-y-1.5">
                              <div
                                className={cn(
                                  'text-sm sm:text-base font-bold tabular-nums',
                                  item.isHandoverOverdue ? 'text-red-700' : 'text-slate-900',
                                )}
                              >
                                {formatCurrency(item.amount)}
                              </div>
                              <div>
                                <Button
                                  type="button"
                                  variant="outline"
                                  size="sm"
                                  onClick={() => navigate(`/payments/${item.id}`)}
                                  className="h-7 px-2.5 text-[11px] gap-1"
                                >
                                  <Eye className="h-3 w-3" /> Details
                                </Button>
                              </div>
                            </div>
                          </div>
                        </Card>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 2: Visible Payment Ledger (Read-Only for Director & All Authorized Roles) */}
      {(activeTab === 'ledger' || !canCollectOrHandover) && (
        <div className="space-y-3">
          {ledgerLoading ? (
            <Card className="p-8 text-center text-sm text-slate-500">
              Loading payment ledger...
            </Card>
          ) : ledgerItems.length === 0 ? (
            <Card className="p-8 text-center text-sm text-slate-500">
              No payment collections found within your access scope.
            </Card>
          ) : (
            <div className="space-y-2.5">
              {ledgerItems.map((p) => {
                const customerName =
                  p.invoice?.customer?.displayName ||
                  p.invoice?.customer?.companyName ||
                  p.invoice?.customerName ||
                  'Customer';
                return (
                  <Card
                    key={p.id}
                    onClick={() => navigate(`/payments/${p.id}`)}
                    className="p-3.5 border-slate-200 hover:border-primary/50 cursor-pointer transition-all"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="space-y-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-mono font-bold text-sm text-slate-900">
                            {p.paymentNumber || p.receiptNumber}
                          </span>
                          {getApprovalBadge(p.status)}
                          {getHandoverBadge(p.handoverStatus)}
                        </div>
                        <div className="text-xs text-slate-700">
                          <strong>{customerName}</strong> • Invoice{' '}
                          <span className="font-mono font-semibold">
                            {p.invoice?.invoiceNumber}
                          </span>
                        </div>
                        <div className="text-[11px] text-slate-500 flex flex-wrap gap-x-3 gap-y-0.5">
                          <span className="inline-flex items-center gap-1 text-slate-700">
                            <UserCheck className="h-3.5 w-3.5 text-primary" />
                            Collected by: <strong>{p.collector?.fullName || 'Collector'}</strong>
                          </span>
                          <span>
                            {getMethodLabel(p.paymentMethod)} ({getMethodRef(p)})
                          </span>
                          <span>{formatDateTime(p.collectionDate)}</span>
                        </div>
                        {p.handoverRecipient && (
                          <div className="text-[11px] text-sky-800">
                            Handover {p.handoverNumber} →{' '}
                            <strong>{p.handoverRecipient.fullName}</strong>
                          </div>
                        )}
                      </div>

                      <div className="text-right">
                        <div className="text-base font-bold text-slate-900 tabular-nums">
                          {formatCurrency(Number(p.amount))}
                        </div>
                      </div>
                    </div>
                  </Card>
                );
              })}

              {ledgerMeta.totalPages > 1 && (
                <div className="flex items-center justify-between text-xs text-slate-600 pt-1">
                  <span>
                    Page {ledgerMeta.page} of {ledgerMeta.totalPages} ({ledgerMeta.total} total)
                  </span>
                  <div className="flex gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={ledgerMeta.page <= 1}
                      onClick={() => setLedgerPage((p) => Math.max(1, p - 1))}
                    >
                      Previous
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={ledgerMeta.page >= ledgerMeta.totalPages}
                      onClick={() => setLedgerPage((p) => p + 1)}
                    >
                      Next
                    </Button>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* Sticky Bottom Handover Bar (Mobile-First) */}
      {canCollectOrHandover && activeTab === 'handover' && selectedItems.length > 0 && (
        <div className="fixed bottom-0 left-0 right-0 z-40 border-t border-slate-200 bg-white/95 backdrop-blur-md shadow-2xl px-3 py-3 sm:px-6">
          <div className="max-w-6xl mx-auto flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs">
              <span className="font-bold text-slate-900">
                {selectedItems.length} collection(s) selected
              </span>
              {selectedTotals.cash > 0 && (
                <span className="text-emerald-700 font-semibold">
                  Cash: {formatCurrency(selectedTotals.cash)}
                </span>
              )}
              {selectedTotals.cheque > 0 && (
                <span className="text-amber-700 font-semibold">
                  Cheque: {formatCurrency(selectedTotals.cheque)}
                </span>
              )}
              {selectedTotals.bankTransfer > 0 && (
                <span className="text-sky-700 font-semibold">
                  Bank Transfer: {formatCurrency(selectedTotals.bankTransfer)}
                </span>
              )}
            </div>

            <div className="flex items-center justify-between sm:justify-end gap-3">
              <div className="text-left sm:text-right">
                <div className="text-[10.5px] text-slate-500 uppercase font-semibold">
                  Handover Total
                </div>
                <div className="text-base font-black text-slate-900 tabular-nums">
                  {formatCurrency(selectedTotals.total)}
                </div>
              </div>
              <Button
                type="button"
                onClick={() => setHandoverModalOpen(true)}
                className="h-11 px-5 text-sm font-bold bg-emerald-600 hover:bg-emerald-700 text-white gap-1.5"
              >
                <Send className="h-4 w-4" />
                Request to Handover
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* Request to Handover Modal */}
      <Dialog open={handoverModalOpen} onOpenChange={setHandoverModalOpen}>
        <DialogContent className="sm:max-w-lg max-h-[90dvh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Request Daily Payment Handover</DialogTitle>
            <DialogDescription>
              Review your selected invoice-wise collections, confirm totals by payment method, and
              select the Finance user receiving the funds.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-2 text-xs">
            {/* Method Breakdown */}
            <div className="grid grid-cols-3 gap-2 rounded-xl bg-slate-50 p-3 border border-slate-200">
              <div>
                <div className="text-slate-500">Cash</div>
                <div className="font-bold text-emerald-700 text-sm tabular-nums">
                  {formatCurrency(selectedTotals.cash)}
                </div>
              </div>
              <div>
                <div className="text-slate-500">Cheque</div>
                <div className="font-bold text-amber-700 text-sm tabular-nums">
                  {formatCurrency(selectedTotals.cheque)}
                </div>
              </div>
              <div>
                <div className="text-slate-500">Bank Transfer</div>
                <div className="font-bold text-sky-700 text-sm tabular-nums">
                  {formatCurrency(selectedTotals.bankTransfer)}
                </div>
              </div>
            </div>

            <div className="flex items-center justify-between px-3 py-2 rounded-lg bg-slate-900 text-white font-bold">
              <span>Total Handover ({selectedItems.length} invoice receipts)</span>
              <span className="text-sm tabular-nums">{formatCurrency(selectedTotals.total)}</span>
            </div>

            {/* Selected Records Preview */}
            <div className="max-h-40 overflow-y-auto divide-y divide-slate-100 rounded-lg border border-slate-200">
              {selectedItems.map((item) => (
                <div key={item.id} className="p-2 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="font-semibold text-slate-900 truncate">
                      {item.invoice?.customer?.displayName || item.invoice?.customerName} •{' '}
                      <span className="font-mono">{item.invoice?.invoiceNumber}</span>
                    </div>
                    <div className="text-[10.5px] text-slate-500">
                      {item.paymentNumber} • {getMethodLabel(item.paymentMethod)}
                    </div>
                  </div>
                  <div className="font-bold text-slate-900 tabular-nums shrink-0">
                    {formatCurrency(item.amount)}
                  </div>
                </div>
              ))}
            </div>

            {/* Real Finance Recipient Selector */}
            <div>
              <label className="block text-[11px] font-bold uppercase tracking-wide text-slate-700 mb-1">
                Receiving Finance User *
              </label>
              {recipientsLoading ? (
                <div className="text-slate-500 py-2">Loading Finance users...</div>
              ) : financeRecipients.length === 0 ? (
                <div className="text-rose-600 py-2">
                  No active Finance Officers or Finance Managers found in the system.
                </div>
              ) : (
                <select
                  value={recipientFinanceUserId}
                  onChange={(e) => setRecipientFinanceUserId(e.target.value)}
                  className="w-full h-10 px-3 rounded-lg border border-slate-300 bg-white text-sm"
                >
                  <option value="">Select Finance Officer / Finance Manager...</option>
                  {financeRecipients.map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.fullName} ({u.roleName}) — {u.email}
                    </option>
                  ))}
                </select>
              )}
            </div>

            <div>
              <label className="block text-[11px] font-bold uppercase tracking-wide text-slate-700 mb-1">
                Handover Remarks (Optional)
              </label>
              <textarea
                rows={2}
                value={handoverNotes}
                onChange={(e) => setHandoverNotes(e.target.value)}
                placeholder="e.g. End-of-day cash & cheque bundle handed over..."
                className="w-full rounded-lg border border-slate-300 p-2.5 text-xs"
              />
            </div>
          </div>

          <DialogFooter className="gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setHandoverModalOpen(false)}
              disabled={requestHandoverMutation.isPending}
            >
              Cancel
            </Button>
            <Button
              type="button"
              disabled={requestHandoverMutation.isPending || !recipientFinanceUserId}
              onClick={handleSubmitHandover}
              className="bg-emerald-600 hover:bg-emerald-700 text-white font-bold gap-1.5"
            >
              <Send className="h-4 w-4" />
              {requestHandoverMutation.isPending ? 'Submitting...' : 'Submit Handover Request'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
