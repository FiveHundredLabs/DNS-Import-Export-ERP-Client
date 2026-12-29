import { UpcomingPdc } from '../../components/UpcomingPdc';
import { useAuth } from '../../../../hooks/useAuth';
import { extractErrorMessage } from '../../../../api/client';
import { FinanceEmptyState } from '../../components/FinanceEmptyState';
import { Select } from '../../../../components/ui/select';
import { useState } from 'react';
import { useDebounce } from '../../../../hooks/useDebounce';
import { PaginationControls } from '../../../../components/common/PaginationControls';
import type { PdcVaultView } from '../../../../api/finance/pdc/pdc.types';
import { useLocation, useSearchParams } from 'react-router-dom';
import { FinanceLink } from '../../components/FinanceLink';
import {
  usePdcCheques,
  useClearPdcCheque,
  useBouncePdcCheque,
  useAccounts,
  PdcChequeRecord,
} from '../../../../api/finance';
import { PostDatedCheque } from '../../api/types';
import { isBankAccount } from '../../cashBankAccounts';
import { Button } from '../../../../components/ui/button';
import { ConfirmButton } from '../../../../components/ui/confirm-button';
import { Input } from '../../../../components/ui/input';
import { Badge } from '../../../../components/ui/badge';
import { Card } from '../../../../components/ui/card';
import { Dialog, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '../../../../components/ui/dialog';
import { Textarea } from '../../../../components/ui/textarea';
import { formatCurrency, formatDate } from '../../../../utils/formatters';
import { DoubleEntryHoverBadge } from '../../components/DoubleEntryHoverBadge';
import { PageHeader } from '../../../../components/common/PageHeader';
import { cn } from '../../../../utils/cn';
import {
  Clock,
  Landmark,
  ShieldCheck,
  Search,
  CheckCircle2,
  AlertTriangle,
  ArrowRight,
  Building2,
  Calendar,
  Layers,
  ChevronRight,
  Coins,
  Plus,
} from 'lucide-react';
import { toast } from 'sonner';

function mapPdcRecordToUi(r: PdcChequeRecord): PostDatedCheque {
  return {
    id: r.id,
    chequeNumber: r.chequeNumber,
    receiptId: r.paymentId || r.invoicePaymentId || undefined,
    receiptNumber: r.allocations?.flatMap((row) => row.invoice ? [row.invoice.invoiceNumber] : []).join(', ')
      || r.invoice?.invoiceNumber || r.payment?.paymentNumber || r.voucher?.voucherNumber,
    customerId: r.customerId,
    customerName: r.customer?.displayName || r.customer?.companyName || r.customer?.name || r.voucher?.partyName || 'Unknown customer',
    customerCode: r.customer?.customerCode || r.customer?.code || undefined,
    drawerBank: r.drawerBank,
    chequeDate: r.chequeDate.slice(0, 10),
    receivedDate: (r.receivedDate || r.createdAt).slice(0, 10),
    amount: Number(r.amount ?? 0),
    status: (r.status === 'CANCELLED' ? 'BOUNCED' : r.status) as PostDatedCheque['status'],
    holdingAccountCode: r.intakeJournal?.lines?.find((line) => Number(line.debit) > 0)?.account.code || '',
    receivableAccountCode: r.intakeJournal?.lines?.find((line) => Number(line.credit) > 0)?.account.code,
    journalEntryId: r.intakeJournal?.id,
    clearanceJournalId: r.clearanceJournal?.id,
    clearedAt: r.clearedAt || r.clearanceDate || undefined,
    clearanceDate: r.clearedAt || r.clearanceDate || undefined,
    bounceReason: r.bounceReason || undefined,
    notes: r.notes || r.remarks || undefined,
  };
}

export function PDCVaultPage() {
  const { data: accounts = [] } = useAccounts();
  const { hasPermission } = useAuth();
  const canSettleCheque = hasPermission('finance:voucher_approve');
  const [params, setParams] = useSearchParams();
  const location = useLocation();
  const search = params.get('search') ?? '';
  const debouncedSearch = useDebounce(search.trim(), 300);
  const tab = params.get('status');
  const filterTab: PdcVaultView = tab === 'ALL' || tab === 'MATURED' || tab === 'FUTURE' || tab === 'CLEARED' || tab === 'BOUNCED' ? tab : 'IN_HAND';
  const requestedPage = Number(params.get('page'));
  const page = Number.isSafeInteger(requestedPage) && requestedPage > 0 ? requestedPage : 1;
  const { data: pdcResponse, refetch: refetchPdc, isPending, isError, error } = usePdcCheques({
    view: filterTab, search: debouncedSearch || undefined, page, limit: 10,
  });
  const clearPdcMutation = useClearPdcCheque();
  const bouncePdcMutation = useBouncePdcCheque();
  const cheques = (pdcResponse?.items ?? []).map(mapPdcRecordToUi);
  function updateFilter(name: 'status' | 'search' | 'page', value: string) {
    setParams((current) => {
      const next = new URLSearchParams(current);
      if (name !== 'page') next.delete('page');
      if (value) next.set(name, value);
      else next.delete(name);
      return next;
    }, { state: location.state, replace: name === 'search' });
  }

  // Clearing Modal State
  const [clearingCheque, setClearingCheque] = useState<PostDatedCheque | null>(null);
  const [clearingDate, setClearingDate] = useState<string>(new Date().toISOString().slice(0, 10));
  const [targetBankAccountId, setTargetBankAccountId] = useState<string>('');
  const [clearingNotes, setClearingNotes] = useState<string>('');
  const [clearingProcessing, setClearingProcessing] = useState(false);

  // Bouncing Modal State
  const [bouncingCheque, setBouncingCheque] = useState<PostDatedCheque | null>(null);
  const [bounceReason, setBounceReason] = useState<string>('');
  const [bounceProcessing, setBounceProcessing] = useState(false);

  // Selected for Details Sheet
  const [selectedCheque, setSelectedCheque] = useState<PostDatedCheque | null>(null);

  const refreshCheques = () => {
    void refetchPdc();
  };

  const todayStr = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Colombo' }).format(new Date());
  const summary = pdcResponse?.summary;
  const count = (category: keyof NonNullable<typeof summary>) => summary?.[category].count ?? '—';
  const amount = (category: keyof NonNullable<typeof summary>) =>
    summary ? formatCurrency(Number(summary[category].amount)) : '—';

  const handleOpenClear = (cheque: PostDatedCheque) => {
    setClearingCheque(cheque);
    setClearingDate(cheque.chequeDate <= todayStr ? todayStr : cheque.chequeDate);
    setTargetBankAccountId('');
    setClearingNotes(`Realization of Cheque #${cheque.chequeNumber} for ${cheque.customerName}`);
  };

  const handleConfirmClear = async () => {
    if (!clearingCheque) return;
    try {
      setClearingProcessing(true);
      const updated = await clearPdcMutation.mutateAsync({
        id: clearingCheque.id,
        payload: {
          clearanceDate: clearingDate,
          targetAccountId: targetBankAccountId || undefined,
          remarks: clearingNotes || undefined,
        },
      });
      if (page > 1 && cheques.length === 1 && filterTab !== 'ALL') {
        updateFilter('page', String(page - 1));
      } else {
        refreshCheques();
      }
      if (selectedCheque?.id === clearingCheque.id) {
        setSelectedCheque(mapPdcRecordToUi(updated));
      }
      setClearingCheque(null);
    } catch {
      // Handled by global interceptor
    } finally {
      setClearingProcessing(false);
    }
  };

  const handleOpenBounce = (cheque: PostDatedCheque) => {
    setBouncingCheque(cheque);
    setBounceReason('');
  };

  const handleConfirmBounce = async () => {
    if (!bouncingCheque) return;
    if (!bounceReason.trim()) {
      toast.error('Dishonor reason is required');
      return;
    }
    try {
      setBounceProcessing(true);
      const updated = await bouncePdcMutation.mutateAsync({
        id: bouncingCheque.id,
        payload: {
          reason: bounceReason.trim(),
        },
      });
      if (page > 1 && cheques.length === 1 && filterTab !== 'ALL') {
        updateFilter('page', String(page - 1));
      } else {
        refreshCheques();
      }
      if (selectedCheque?.id === bouncingCheque.id) {
        setSelectedCheque(mapPdcRecordToUi(updated));
      }
      setBouncingCheque(null);
    } catch {
      // Handled by global interceptor
    } finally {
      setBounceProcessing(false);
    }
  };

  const bankAccounts = accounts.filter((account) => account.isActive && isBankAccount(account));
  const receivingAccount = bankAccounts.find((account) => account.id === targetBankAccountId);

  return (
    <div className="space-y-4 w-full pb-16">
      {/* Canonical Page Header */}
      <PageHeader
        title="Post-Dated Cheque (PDC) Vault"
        badge={
          <Badge variant="outline" className="bg-amber-50 text-amber-900 border-amber-300 font-mono text-xs">
            GL Asset Account 1018
          </Badge>
        }
        breadcrumbs={[
          { label: 'Finance', href: '/finance' },
          { label: 'Income & Collections', href: '/finance/income' },
          { label: 'PDC Vault (1018)' },
        ]}
        backUrl="/finance/income"
        backLabel="Income & Collections"
        actions={
          <FinanceLink fromLabel="PDC Vault" to="/finance/receipts/new?method=cheque"><Plus className="mr-1.5 h-4 w-4" />Record cheque collection</FinanceLink>
        }
      />

      {filterTab === 'IN_HAND' && !search && page === 1 && pdcResponse && <UpcomingPdc />}

      {/* Uniform Segmented Desk Switcher & Action Row */}
      <div className="min-w-0">
        <div className="finance-segmented w-fit">
          <button
            type="button"
            onClick={() => updateFilter('status', 'IN_HAND')}
            className={cn(
              'flex items-center gap-2 px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all whitespace-nowrap',
              filterTab === 'IN_HAND'
                ? 'bg-background text-foreground shadow-xs border border-border/50'
                : 'text-muted-foreground hover:text-foreground'
            )}
          >
            <span>In vault</span>
            <span className="rounded-full bg-amber-100 text-amber-800 px-1.5 py-0.2 text-[10px] font-bold">
              {count('inHand')}
            </span>
          </button>

          <button
            type="button"
            onClick={() => updateFilter('status', 'MATURED')}
            className={cn(
              'flex items-center gap-2 px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all whitespace-nowrap',
              filterTab === 'MATURED'
                ? 'bg-background text-foreground shadow-xs border border-border/50'
                : 'text-muted-foreground hover:text-foreground'
            )}
          >
            <span>Due for Clearing</span>
            <span className="rounded-full bg-emerald-100 text-emerald-800 px-1.5 py-0.2 text-[10px] font-bold">
              {count('matured')}
            </span>
          </button>

          <button
            type="button"
            onClick={() => updateFilter('status', 'FUTURE')}
            className={cn(
              'flex items-center gap-2 px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all whitespace-nowrap',
              filterTab === 'FUTURE'
                ? 'bg-background text-foreground shadow-xs border border-border/50'
                : 'text-muted-foreground hover:text-foreground'
            )}
          >
            <span>Future Dated</span>
            <span className="rounded-full bg-blue-100 text-blue-800 px-1.5 py-0.2 text-[10px] font-bold">
              {count('future')}
            </span>
          </button>

          <button
            type="button"
            onClick={() => updateFilter('status', 'CLEARED')}
            className={cn(
              'flex items-center gap-2 px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all whitespace-nowrap',
              filterTab === 'CLEARED'
                ? 'bg-background text-foreground shadow-xs border border-border/50'
                : 'text-muted-foreground hover:text-foreground'
            )}
          >
            <span>Cleared to Bank</span>
            <span className="rounded-full bg-slate-200 text-slate-800 px-1.5 py-0.2 text-[10px] font-bold">
              {count('cleared')}
            </span>
          </button>

          <button
            type="button"
            onClick={() => updateFilter('status', 'ALL')}
            className={cn(
              'flex items-center gap-2 px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all whitespace-nowrap',
              filterTab === 'ALL'
                ? 'bg-background text-foreground shadow-xs border border-border/50'
                : 'text-muted-foreground hover:text-foreground'
            )}
          >
            All Cheques
          </button>
          <Button type="button" variant={filterTab === 'BOUNCED' ? 'outline' : 'ghost'} size="sm"
            aria-pressed={filterTab === 'BOUNCED'} onClick={() => updateFilter('status', 'BOUNCED')}>
            Dishonored <span className="ml-1 text-rose-700">{count('bounced')}</span>
          </Button>
        </div>

      </div>

      {/* KPI Cards */}
      <div className="finance-metrics gap-3">
        <Card className="p-4 border-amber-200 bg-amber-50/40 shadow-2xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase text-amber-800">1018 Cheques in Hand</span>
            <Clock className="h-4 w-4 text-amber-600" />
          </div>
          <div className="text-2xl font-bold font-mono text-amber-950 mt-1.5 tabular-nums">
            {amount('inHand')}
          </div>
          <div className="text-[11px] text-amber-700 mt-1 flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
            <span>{count('inHand')} un-cleared cheques in vault</span>
            <span className="font-semibold">In Hand</span>
          </div>
        </Card>

        <Card className="p-4 border-emerald-200 bg-emerald-50/40 shadow-2xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase text-emerald-800">Matured / Due for Clearing</span>
            <CheckCircle2 className="h-4 w-4 text-emerald-600" />
          </div>
          <div className="text-2xl font-bold font-mono text-emerald-950 mt-1.5 tabular-nums">
            {amount('matured')}
          </div>
          <div className="text-[11px] text-emerald-700 mt-1 flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
            <span>{count('matured')} cheques ready for bank deposit</span>
            <span className="font-semibold text-emerald-800">Ready to Clear</span>
          </div>
        </Card>

        <Card className="p-4 border-blue-200 bg-blue-50/40 shadow-2xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase text-blue-800">Future Post-Dated</span>
            <Calendar className="h-4 w-4 text-blue-600" />
          </div>
          <div className="text-2xl font-bold font-mono text-blue-950 mt-1.5 tabular-nums">
            {amount('future')}
          </div>
          <div className="text-[11px] text-blue-700 mt-1 flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
            <span>{count('future')} cheques pending future maturity</span>
            <span className="font-semibold">Future Dated</span>
          </div>
        </Card>

        <Card className="p-4 border-slate-200 bg-white shadow-2xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase text-slate-600">Realized to Bank (1010)</span>
            <Landmark className="h-4 w-4 text-primary" />
          </div>
          <div className="text-2xl font-bold font-mono text-slate-900 mt-1.5 tabular-nums">
            {amount('cleared')}
          </div>
          <div className="text-[11px] text-slate-500 mt-1 flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
            <span>{count('cleared')} realized into bank float</span>
            <span className="font-semibold text-emerald-700">Cleared</span>
          </div>
        </Card>
      </div>

      {/* Cheques Filter & Search */}
      <div className="flex flex-col sm:flex-row items-center justify-end gap-3">
        <div className="relative w-full sm:w-72">
          <Search className="absolute left-3 top-2.5 h-3.5 w-3.5 text-slate-400" />
          <Input
            value={search}
            onChange={(e) => updateFilter('search', e.target.value)}
            aria-label="Search cheques"
            placeholder="Cheque, customer, bank or reference"
            className="pl-8 text-xs h-9"
          />
        </div>
      </div>

      {/* Cheques Table */}
      <div className="overflow-hidden rounded-lg border border-slate-200 bg-white shadow-2xs">
        <div className="overflow-x-auto w-full">
          <table className="finance-records w-full text-left text-xs">
            <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-bold uppercase tracking-wider text-slate-600">
              <tr>
                <th className="px-4 py-3">Cheque Number</th>
                <th className="px-4 py-3">Customer</th>
                <th className="px-4 py-3">Drawer Bank</th>
                <th className="px-4 py-3">Cheque date</th>
                <th className="px-4 py-3 text-right">Amount (LKR)</th>
                <th className="px-4 py-3 text-center">GL Holding Status</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {isPending || search.trim() !== debouncedSearch ? (
                <tr><td colSpan={7} className="p-8 text-center"><p role="status">Loading cheques…</p></td></tr>
              ) : isError ? (
                <tr><td colSpan={7} className="p-8 text-center">
                  <p role="alert">{extractErrorMessage(error) || 'Could not load the PDC Vault.'}</p>
                  <Button variant="outline" size="sm" className="mt-2" onClick={refreshCheques}>Retry</Button>
                </td></tr>
              ) : cheques.length === 0 ? (
                <tr>
                  <td colSpan={7} className="p-8 text-center text-xs text-slate-400"><FinanceEmptyState title="No matching cheques" compact
                    action={search && <Button type="button" variant="outline" onClick={() => updateFilter('search', '')}>Clear search</Button>}>
                    {search ? 'Try a different cheque, customer or reference.' : 'Choose another status to view other cheques.'}
                  </FinanceEmptyState></td>
                </tr>
              ) : (
                cheques.map((cheque) => {
                  const isMatured = cheque.chequeDate <= todayStr;
                  const isInHand = cheque.status === 'IN_HAND';

                  return (
                    <tr
                      key={cheque.id}
                      onClick={() => setSelectedCheque(cheque)}
                      className="hover:bg-slate-50/70 transition-colors cursor-pointer"
                    >
                      <td data-label="Cheque" className="px-4 py-3 font-mono font-bold text-primary">
                        {cheque.chequeNumber}
                      </td>
                      <td data-label="Customer" className="px-4 py-3">
                        <div className="font-semibold text-slate-900">{cheque.customerName}</div>
                        {cheque.receiptNumber && <div className="text-xs text-muted-foreground">{cheque.receiptNumber}</div>}
                        {cheque.customerCode && (
                          <span className="font-mono text-[11px] text-slate-400">{cheque.customerCode}</span>
                        )}
                      </td>
                      <td data-label="Drawer bank" className="px-4 py-3 text-slate-700">
                        <div className="flex items-center gap-1.5">
                          <Building2 className="h-3 w-3 text-slate-400" />
                          <span>{cheque.drawerBank}</span>
                        </div>
                      </td>
                      <td data-label="Realization" className="px-4 py-3">
                        <div className="space-y-0.5">
                          <div className="font-mono font-medium text-slate-800">{formatDate(cheque.chequeDate)}</div>
                          {isInHand ? (
                            isMatured ? (
                              <Badge variant="success" className="text-[10px] py-0 px-1.5">
                                Matured / Due Now
                              </Badge>
                            ) : (
                              <Badge variant="outline" className="text-[10px] py-0 px-1.5 border-blue-200 text-blue-700 bg-blue-50/50">
                                Post-Dated
                              </Badge>
                            )
                          ) : cheque.status === 'CLEARED' ? (
                            <Badge variant="outline" className="text-[10px] py-0 px-1.5 border-emerald-300 text-emerald-800 bg-emerald-50">
                              Cleared
                            </Badge>
                          ) : (
                            <Badge variant="destructive" className="text-[10px] py-0 px-1.5">
                              Bounced
                            </Badge>
                          )}
                        </div>
                      </td>
                      <td data-label="Amount" className="px-4 py-3 text-right font-mono font-bold tabular-nums text-slate-900">
                        {formatCurrency(cheque.amount)}
                      </td>
                      <td data-label="GL status" className="px-4 py-3 text-center">
                        {cheque.status === 'IN_HAND' ? (
                          <Badge variant="outline" className="text-[10px] border-amber-300 bg-amber-50 text-amber-900 font-mono">
                            1018 Cheques in Hand
                          </Badge>
                        ) : cheque.status === 'CLEARED' ? (
                          <Badge variant="outline" className="text-[10px] border-emerald-300 bg-emerald-50 text-emerald-900 font-mono">
                            Cleared to bank
                          </Badge>
                        ) : (
                          <Badge variant="destructive" className="text-[10px]">
                            Dishonored
                          </Badge>
                        )}
                      </td>
                      <td data-label="Actions" className="px-4 py-3 text-right" onClick={(e) => e.stopPropagation()}>
                        <div className="flex flex-wrap items-center gap-1">
                          {isInHand && canSettleCheque && (
                            <>
                              <div className="flex items-center gap-1">
                                <Button
                                  size="sm"
                                  variant="outline"
                                  onClick={() => handleOpenBounce(cheque)}
                                  className="h-7 px-2 text-rose-600 hover:bg-rose-50 border-rose-200 text-xs"
                                >
                                  Dishonor
                                </Button>
                                <DoubleEntryHoverBadge
                                  align="right"
                                  title="Cheque Dishonor GL Impact"
                                  description="Marking cheque dishonored reinstates Accounts Receivable and relieves vault:"
                                  lines={[
                                    {
                                      accountCode: cheque.receivableAccountCode || '',
                                      accountName: 'Original offset account',
                                      type: 'DEBIT',
                                      amount: cheque.amount,
                                    },
                                    {
                                      accountCode: cheque.holdingAccountCode,
                                      accountName: 'Cheques in Hand (PDC Vault Reversal)',
                                      type: 'CREDIT',
                                      amount: cheque.amount,
                                    },
                                  ]}
                                />
                              </div>
                              <Button
                                size="sm"
                                onClick={() => handleOpenClear(cheque)}
                                className="h-7 px-2.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs gap-1"
                              >
                                <CheckCircle2 className="h-3.5 w-3.5" />
                                <span>Clear to Bank</span>
                              </Button>

                              <DoubleEntryHoverBadge
                                title="Cheque Realization Impact"
                                description="Clearing this matured cheque transfers funds from Vault custody to Bank Account:"
                                lines={[
                                  {
                                    accountCode: '',
                                    accountName: 'Receiving bank account',
                                    type: 'DEBIT',
                                    amount: cheque.amount,
                                  },
                                  {
                                    accountCode: cheque.holdingAccountCode,
                                    accountName: 'Cheques in Hand (PDC Vault Release)',
                                    type: 'CREDIT',
                                    amount: cheque.amount,
                                  },
                                ]}
                              />
                            </>
                          )}
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => setSelectedCheque(cheque)}
                            className="h-7 text-xs text-slate-500 hover:text-slate-800"
                          >
                            Details <ChevronRight className="h-3 w-3 ml-0.5" />
                          </Button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {pdcResponse && pdcResponse.meta.total > 0 && (
        <PaginationControls currentPage={page} pageSize={10} totalItems={pdcResponse.meta.total}
          label="cheques" onPageChange={(nextPage) => updateFilter('page', String(nextPage))} />
      )}

      {/* Clear Cheque Modal */}
      <Dialog
        open={Boolean(clearingCheque)}
        onOpenChange={(open) => !open && setClearingCheque(null)}
      >
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Landmark className="h-5 w-5 text-emerald-600" />
            <span>Clear cheque to bank</span>
          </DialogTitle>
          <DialogDescription>
            Enter the date the bank cleared this cheque and confirm the receiving account.
          </DialogDescription>
        </DialogHeader>

        {clearingCheque && (
          <div className="space-y-4 py-2 text-xs">
            {/* Cheque Summary */}
            <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200 space-y-2">
              <div className="flex justify-between items-center">
                <div>
                  <span className="font-mono font-bold text-primary text-sm">{clearingCheque.chequeNumber}</span>
                  <div className="font-semibold text-slate-800">{clearingCheque.customerName}</div>
                </div>
                <div className="text-right">
                  <span className="text-[10px] text-slate-400 uppercase font-semibold block">Realization Amount</span>
                  <span className="text-base font-bold font-mono text-emerald-700 tabular-nums">
                    {formatCurrency(clearingCheque.amount)}
                  </span>
                </div>
              </div>

              <div className="pt-2 border-t border-slate-200/80 flex items-center justify-between text-[11px] text-slate-600">
                <span>Drawer Bank: <strong>{clearingCheque.drawerBank}</strong></span>
                <span>Cheque Date: <strong className="font-mono">{formatDate(clearingCheque.chequeDate)}</strong></span>
              </div>
            </div>

            {/* Inputs: Realization Date and Bank Account */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Bank Realization Date <span className="text-rose-500">*</span>
                </label>
                <Input
                  type="date"
                  value={clearingDate}
                  onChange={(e) => setClearingDate(e.target.value)}
                  className="h-8 text-xs bg-white"
                />
              </div>

              <div>
                <label htmlFor="pdc-receiving-bank" className="block text-xs font-semibold text-slate-700 mb-1">
                  Receiving bank account
                </label>
                <Select
                  id="pdc-receiving-bank"
                  value={targetBankAccountId}
                  onChange={(e) => setTargetBankAccountId(e.target.value)}
                  className="w-full h-8 text-xs rounded-md border border-slate-300 px-2 bg-white text-slate-800"
                >
                  <option value="">Use configured bank account</option>
                  {bankAccounts.map((acc) => (
                    <option key={acc.id} value={acc.id}>
                      {acc.code} - {acc.name}
                    </option>
                  ))}
                </Select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Clearance Reference / Bank Statement Notes
              </label>
              <Input
                value={clearingNotes}
                onChange={(e) => setClearingNotes(e.target.value)}
                placeholder="e.g. Deposit slip seal verified, cleared via SLIPS / Cheque Clearing"
                className="h-8 text-xs bg-white"
              />
            </div>

            {/* Accounting Voucher Preview */}
            <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 text-slate-800 text-[11px] space-y-1.5 font-mono">
              <div className="text-[10px] uppercase tracking-wider text-slate-500 font-sans font-bold flex items-center gap-1.5">
                <Landmark className="h-3.5 w-3.5 text-primary" />
                Transfer Journal Entry (PDC Realization)
              </div>
              <div className="flex justify-between text-emerald-700 font-medium">
                <span>
                  Dr {receivingAccount?.code} {receivingAccount?.name || 'Configured bank account'}
                </span>
                <span className="tabular-nums">+{formatCurrency(clearingCheque.amount)}</span>
              </div>
              <div className="flex justify-between text-amber-700 font-medium">
                <span>Cr {clearingCheque.holdingAccountCode} Cheques in Hand</span>
                <span className="tabular-nums">-{formatCurrency(clearingCheque.amount)}</span>
              </div>
            </div>
          </div>
        )}

        <DialogFooter className="flex items-center justify-end gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => setClearingCheque(null)}
          >
            Cancel
          </Button>
          <ConfirmButton
            size="sm"
            confirmTitle="Confirm Bank Clearance?"
            confirmMessage={`Are you sure you want to clear cheque ${clearingCheque?.chequeNumber} for ${clearingCheque ? formatCurrency(clearingCheque.amount) : ''}? This will transfer funds from Cheques in Hand to the receiving bank account.`}
            confirmLabel="Confirm Clearance"
            variant="success"
            dialogVariant="success"
            onConfirm={handleConfirmClear}
            disabled={clearingProcessing || !clearingDate}
            className="bg-emerald-600 hover:bg-emerald-700 text-white gap-1 cursor-pointer"
          >
            <CheckCircle2 className="h-3.5 w-3.5" />
            <span>Confirm Bank Clearance</span>
          </ConfirmButton>
          {clearingCheque && (
            <DoubleEntryHoverBadge
              align="right"
              title="Bank Clearance GL Impact"
              description="Realizing this cheque moves funds from Vault custody to Bank Account:"
              lines={[
                {
                  accountCode: receivingAccount?.code || '',
                  accountName: receivingAccount?.name || 'Configured bank account',
                  type: 'DEBIT',
                  amount: clearingCheque.amount,
                },
                {
                  accountCode: clearingCheque.holdingAccountCode,
                  accountName: 'Cheques in Hand (Vault Release)',
                  type: 'CREDIT',
                  amount: clearingCheque.amount,
                },
              ]}
            />
          )}
        </DialogFooter>
      </Dialog>

      {/* Dishonor / Bounce Modal */}
      <Dialog
        open={Boolean(bouncingCheque)}
        onOpenChange={(open) => !open && setBouncingCheque(null)}
      >
        <DialogHeader>
          <DialogTitle className="text-rose-600 flex items-center gap-2">
            <AlertTriangle className="h-5 w-5" />
            <span>Record cheque dishonor</span>
          </DialogTitle>
          <DialogDescription>
            Reinstates Accounts Receivable against {bouncingCheque?.customerName} and relieves 1018 Cheques in Hand vault.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-3 py-2 text-xs">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Bank Return Reason <span className="text-rose-500">*</span>
            </label>
            <Textarea
              value={bounceReason}
              onChange={(e) => setBounceReason(e.target.value)}
              placeholder="e.g. Return memo: Refer to drawer / payment stopped"
              rows={3}
            />
          </div>

          <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-900 text-[11px] font-mono space-y-1">
            <span className="font-bold block font-sans">GL Reversal Impact:</span>
            <div className="flex justify-between">
              <span>Dr {bouncingCheque?.receivableAccountCode} Original offset account</span>
              <span>{formatCurrency(bouncingCheque?.amount || 0)}</span>
            </div>
            <div className="flex justify-between">
              <span>Cr {bouncingCheque?.holdingAccountCode} Cheques in Hand</span>
              <span>{formatCurrency(bouncingCheque?.amount || 0)}</span>
            </div>
          </div>
        </div>

        <DialogFooter className="flex items-center justify-end gap-2">
          <Button variant="outline" size="sm" onClick={() => setBouncingCheque(null)}>
            Cancel
          </Button>
          <ConfirmButton
            size="sm"
            confirmTitle="Confirm Cheque Dishonor?"
            confirmMessage={`Are you sure you want to mark cheque ${bouncingCheque?.chequeNumber} as dishonored / bounced? This will remove the cheque from the vault and reinstate Accounts Receivable.`}
            confirmLabel="Confirm Dishonor"
            dialogVariant="destructive"
            onConfirm={handleConfirmBounce}
            disabled={bounceProcessing || !bounceReason.trim()}
            className="bg-rose-600 hover:bg-rose-700 text-white cursor-pointer"
          >
            Confirm Cheque Dishonor
          </ConfirmButton>
          {bouncingCheque && (
            <DoubleEntryHoverBadge
              align="right"
              title="Cheque Dishonor GL Reversal"
              description="Dishonoring this cheque reinstates A/R and reverses PDC Vault holding:"
              lines={[
                {
                  accountCode: bouncingCheque.receivableAccountCode || '',
                  accountName: `Accounts Receivable (${bouncingCheque.customerName})`,
                  type: 'DEBIT',
                  amount: bouncingCheque.amount,
                },
                {
                  accountCode: bouncingCheque.holdingAccountCode,
                  accountName: 'Cheques in Hand (PDC Vault Release)',
                  type: 'CREDIT',
                  amount: bouncingCheque.amount,
                },
              ]}
            />
          )}
        </DialogFooter>
      </Dialog>

    </div>
  );
}
