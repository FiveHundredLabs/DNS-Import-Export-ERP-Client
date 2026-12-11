import { useState, useMemo, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  usePdcCheques,
  useClearPdcCheque,
  useBouncePdcCheque,
  PdcChequeRecord,
} from '../../../../api/finance';
import { PostDatedCheque } from '../../api/types';
import { useFinanceLedger } from '../../hooks/useFinanceLedger';
import { useCustomers } from '../../../../hooks/useCustomers';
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
  RotateCcw,
  ArrowRight,
  Receipt,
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
      || r.invoice?.invoiceNumber || r.payment?.paymentNumber,
    customerId: r.customerId,
    customerName: r.customer?.displayName || r.customer?.companyName || r.customer?.name || 'Unknown Customer',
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
  const navigate = useNavigate();
  const { accounts } = useFinanceLedger();
  const { customers } = useCustomers({ status: 'ACTIVE', page: 1, pageSize: 100 });
  const { data: pdcResponse, refetch: refetchPdc } = usePdcCheques({ limit: 100 });
  const clearPdcMutation = useClearPdcCheque();
  const bouncePdcMutation = useBouncePdcCheque();
  const cheques: PostDatedCheque[] = useMemo(
    () => (pdcResponse?.items ?? []).map(mapPdcRecordToUi),
    [pdcResponse],
  );
  const [search, setSearch] = useState('');
  const [filterTab, setFilterTab] = useState<'ALL' | 'IN_HAND' | 'MATURED' | 'FUTURE' | 'CLEARED'>('IN_HAND');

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

  // Register Cheque Modal State
  const [isRegisterModalOpen, setIsRegisterModalOpen] = useState(false);
  const [newCustomerId, setNewCustomerId] = useState('');
  const [newChequeNumber, setNewChequeNumber] = useState('');
  const [newDrawerBank, setNewDrawerBank] = useState('Commercial Bank of Ceylon');
  const [newChequeDate, setNewChequeDate] = useState(new Date().toISOString().slice(0, 10));
  const [newAmount, setNewAmount] = useState<number | ''>('');
  const [newNotes, setNewNotes] = useState('');

  useEffect(() => {
    if (!newCustomerId && customers.length > 0) {
      setNewCustomerId(customers[0].id);
    }
  }, [customers, newCustomerId]);

  // Selected for Details Sheet
  const [selectedCheque, setSelectedCheque] = useState<PostDatedCheque | null>(null);

  const refreshCheques = () => {
    void refetchPdc();
  };

  const handleRegisterCheque = (e: React.FormEvent) => {
    e.preventDefault();
    toast.info('Post-dated cheques enter the PDC Vault automatically when a cheque invoice payment is approved.');
    setIsRegisterModalOpen(false);
    navigate('/finance/ar/approvals');
  };

  const todayStr = new Date().toISOString().slice(0, 10);

  const filteredCheques = useMemo(() => {
    return cheques.filter((c) => {
      if (filterTab === 'IN_HAND' && c.status !== 'IN_HAND') return false;
      if (filterTab === 'CLEARED' && c.status !== 'CLEARED') return false;
      if (filterTab === 'MATURED' && (c.status !== 'IN_HAND' || c.chequeDate > todayStr)) return false;
      if (filterTab === 'FUTURE' && (c.status !== 'IN_HAND' || c.chequeDate <= todayStr)) return false;

      if (!search.trim()) return true;
      const q = search.toLowerCase();
      return (
        c.chequeNumber.toLowerCase().includes(q) ||
        c.customerName.toLowerCase().includes(q) ||
        c.drawerBank.toLowerCase().includes(q) ||
        (c.receiptNumber && c.receiptNumber.toLowerCase().includes(q))
      );
    });
  }, [cheques, filterTab, search, todayStr]);

  const metrics = useMemo(() => {
    const inHand = cheques.filter((c) => c.status === 'IN_HAND');
    const matured = inHand.filter((c) => c.chequeDate <= todayStr);
    const future = inHand.filter((c) => c.chequeDate > todayStr);
    const cleared = cheques.filter((c) => c.status === 'CLEARED');
    const bounced = cheques.filter((c) => c.status === 'BOUNCED');
    return {
      totalInHandAmount: inHand.reduce((s, c) => s + c.amount, 0),
      totalInHandCount: inHand.length,
      maturedAmount: matured.reduce((s, c) => s + c.amount, 0),
      maturedCount: matured.length,
      futureAmount: future.reduce((s, c) => s + c.amount, 0),
      futureCount: future.length,
      clearedAmount: cleared.reduce((s, c) => s + c.amount, 0),
      clearedCount: cleared.length,
      bouncedAmount: bounced.reduce((s, c) => s + c.amount, 0),
      bouncedCount: bounced.length,
    };
  }, [cheques, todayStr]);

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
      refreshCheques();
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
    setBounceReason('Insufficient funds / payment stopped by drawer');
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
      refreshCheques();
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

  const bankAccounts = useMemo(() => {
    return accounts.filter((a) => a.isActive && a.name.toLowerCase().includes('bank'));
  }, [accounts]);

  return (
    <div className="space-y-6 w-full pb-16">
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
          { label: 'Accounts Receivable', href: '/finance/income' },
          { label: 'PDC Vault (1018)' },
        ]}
        onBack={() => navigate('/finance/income')}
        actions={
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => navigate('/finance/ar/approvals')}
              className="text-xs h-8 gap-1.5 font-medium border-border"
            >
              <Receipt className="h-3.5 w-3.5 text-primary" />
              <span>Receipt Approvals</span>
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => navigate('/finance/ar/credit-notes')}
              className="text-xs h-8 gap-1.5 font-medium border-border"
            >
              <RotateCcw className="h-3.5 w-3.5 text-primary" />
              <span>Customer Credit Notes</span>
            </Button>
          </div>
        }
      />

      {/* Uniform Segmented Desk Switcher & Action Row */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-1 border-b border-border/60">
        <div className="flex items-center p-1 bg-muted/60 rounded-xl border border-border/80 overflow-x-auto">
          <button
            type="button"
            onClick={() => setFilterTab('IN_HAND')}
            className={cn(
              'flex items-center gap-2 px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all whitespace-nowrap',
              filterTab === 'IN_HAND'
                ? 'bg-background text-foreground shadow-xs border border-border/50'
                : 'text-muted-foreground hover:text-foreground'
            )}
          >
            <span>In Vault (Un-cleared)</span>
            <span className="rounded-full bg-amber-100 text-amber-800 px-1.5 py-0.2 text-[10px] font-bold">
              {metrics.totalInHandCount}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setFilterTab('MATURED')}
            className={cn(
              'flex items-center gap-2 px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all whitespace-nowrap',
              filterTab === 'MATURED'
                ? 'bg-background text-foreground shadow-xs border border-border/50'
                : 'text-muted-foreground hover:text-foreground'
            )}
          >
            <span>Due for Clearing</span>
            <span className="rounded-full bg-emerald-100 text-emerald-800 px-1.5 py-0.2 text-[10px] font-bold">
              {metrics.maturedCount}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setFilterTab('FUTURE')}
            className={cn(
              'flex items-center gap-2 px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all whitespace-nowrap',
              filterTab === 'FUTURE'
                ? 'bg-background text-foreground shadow-xs border border-border/50'
                : 'text-muted-foreground hover:text-foreground'
            )}
          >
            <span>Future Dated</span>
            <span className="rounded-full bg-blue-100 text-blue-800 px-1.5 py-0.2 text-[10px] font-bold">
              {metrics.futureCount}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setFilterTab('CLEARED')}
            className={cn(
              'flex items-center gap-2 px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all whitespace-nowrap',
              filterTab === 'CLEARED'
                ? 'bg-background text-foreground shadow-xs border border-border/50'
                : 'text-muted-foreground hover:text-foreground'
            )}
          >
            <span>Cleared to Bank</span>
            <span className="rounded-full bg-slate-200 text-slate-800 px-1.5 py-0.2 text-[10px] font-bold">
              {metrics.clearedCount}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setFilterTab('ALL')}
            className={cn(
              'flex items-center gap-2 px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all whitespace-nowrap',
              filterTab === 'ALL'
                ? 'bg-background text-foreground shadow-xs border border-border/50'
                : 'text-muted-foreground hover:text-foreground'
            )}
          >
            All Cheques
          </button>
        </div>

        {/* Primary Action Button - Uniform top-right positioning */}
        <div className="flex items-center gap-2">
          <Button
            size="sm"
            onClick={() => setIsRegisterModalOpen(true)}
            className="h-8 px-3 text-xs bg-primary hover:bg-primary-hover text-white font-semibold gap-1.5 shadow-2xs cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Register Received PDC</span>
          </Button>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card className="p-4 border-amber-200 bg-amber-50/40 shadow-2xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase text-amber-800">1018 Cheques in Hand</span>
            <Clock className="h-4 w-4 text-amber-600" />
          </div>
          <div className="text-2xl font-bold font-mono text-amber-950 mt-1.5 tabular-nums">
            {formatCurrency(metrics.totalInHandAmount)}
          </div>
          <div className="text-[11px] text-amber-700 mt-1 flex items-center justify-between">
            <span>{metrics.totalInHandCount} un-cleared cheques in vault</span>
            <span className="font-semibold">In Hand</span>
          </div>
        </Card>

        <Card className="p-4 border-emerald-200 bg-emerald-50/40 shadow-2xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase text-emerald-800">Matured / Due for Clearing</span>
            <CheckCircle2 className="h-4 w-4 text-emerald-600" />
          </div>
          <div className="text-2xl font-bold font-mono text-emerald-950 mt-1.5 tabular-nums">
            {formatCurrency(metrics.maturedAmount)}
          </div>
          <div className="text-[11px] text-emerald-700 mt-1 flex items-center justify-between">
            <span>{metrics.maturedCount} cheques ready for bank deposit</span>
            <span className="font-semibold text-emerald-800">Ready to Clear</span>
          </div>
        </Card>

        <Card className="p-4 border-blue-200 bg-blue-50/40 shadow-2xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase text-blue-800">Future Post-Dated</span>
            <Calendar className="h-4 w-4 text-blue-600" />
          </div>
          <div className="text-2xl font-bold font-mono text-blue-950 mt-1.5 tabular-nums">
            {formatCurrency(metrics.futureAmount)}
          </div>
          <div className="text-[11px] text-blue-700 mt-1 flex items-center justify-between">
            <span>{metrics.futureCount} cheques pending future maturity</span>
            <span className="font-semibold">Future Dated</span>
          </div>
        </Card>

        <Card className="p-4 border-slate-200 bg-white shadow-2xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase text-slate-600">Realized to Bank (1010)</span>
            <Landmark className="h-4 w-4 text-primary" />
          </div>
          <div className="text-2xl font-bold font-mono text-slate-900 mt-1.5 tabular-nums">
            {formatCurrency(metrics.clearedAmount)}
          </div>
          <div className="text-[11px] text-slate-500 mt-1 flex items-center justify-between">
            <span>{metrics.clearedCount} realized into bank float</span>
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
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search cheque #, customer, bank..."
            className="pl-8 text-xs h-9"
          />
        </div>
      </div>

      {/* Cheques Table */}
      <div className="overflow-hidden rounded-lg border border-slate-200 bg-white shadow-2xs">
        <div className="overflow-x-auto w-full">
          <table className="w-full min-w-[950px] text-left text-xs">
            <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-bold uppercase tracking-wider text-slate-600">
              <tr>
                <th className="px-4 py-3">Cheque Number</th>
                <th className="px-4 py-3">Customer</th>
                <th className="px-4 py-3">Drawer Bank</th>
                <th className="px-4 py-3">Realization Date</th>
                <th className="px-4 py-3 text-right">Amount (LKR)</th>
                <th className="px-4 py-3 text-center">GL Holding Status</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredCheques.length === 0 ? (
                <tr>
                  <td colSpan={7} className="p-8 text-center text-xs text-slate-400">
                    No cheques found matching the current filter.
                  </td>
                </tr>
              ) : (
                filteredCheques.map((cheque) => {
                  const isMatured = cheque.chequeDate <= todayStr;
                  const isInHand = cheque.status === 'IN_HAND';

                  return (
                    <tr
                      key={cheque.id}
                      onClick={() => setSelectedCheque(cheque)}
                      className="hover:bg-slate-50/70 transition-colors cursor-pointer"
                    >
                      <td className="px-4 py-3 font-mono font-bold text-primary">
                        {cheque.chequeNumber}
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-semibold text-slate-900">{cheque.customerName}</div>
                        {cheque.receiptNumber && <div className="text-xs text-muted-foreground">{cheque.receiptNumber}</div>}
                        {cheque.customerCode && (
                          <span className="font-mono text-[11px] text-slate-400">{cheque.customerCode}</span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-slate-700">
                        <div className="flex items-center gap-1.5">
                          <Building2 className="h-3 w-3 text-slate-400" />
                          <span>{cheque.drawerBank}</span>
                        </div>
                      </td>
                      <td className="px-4 py-3">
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
                      <td className="px-4 py-3 text-right font-mono font-bold tabular-nums text-slate-900">
                        {formatCurrency(cheque.amount)}
                      </td>
                      <td className="px-4 py-3 text-center">
                        {cheque.status === 'IN_HAND' ? (
                          <Badge variant="outline" className="text-[10px] border-amber-300 bg-amber-50 text-amber-900 font-mono">
                            1018 Cheques in Hand
                          </Badge>
                        ) : cheque.status === 'CLEARED' ? (
                          <Badge variant="outline" className="text-[10px] border-emerald-300 bg-emerald-50 text-emerald-900 font-mono">
                            1010 Bank Account
                          </Badge>
                        ) : (
                          <Badge variant="destructive" className="text-[10px]">
                            Dishonored
                          </Badge>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right" onClick={(e) => e.stopPropagation()}>
                        <div className="inline-flex items-center gap-1 justify-end">
                          {isInHand && (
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
                                      accountCode: '1020',
                                      accountName: `Accounts Receivable (${cheque.customerName})`,
                                      type: 'DEBIT',
                                      amount: cheque.amount,
                                    },
                                    {
                                      accountCode: '1018',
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
                                    accountCode: '1010',
                                    accountName: 'Operating Bank Account (Cash Inflow)',
                                    type: 'DEBIT',
                                    amount: cheque.amount,
                                  },
                                  {
                                    accountCode: '1018',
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

      {/* Clear Cheque Modal */}
      <Dialog
        open={Boolean(clearingCheque)}
        onOpenChange={(open) => !open && setClearingCheque(null)}
      >
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Landmark className="h-5 w-5 text-emerald-600" />
            <span>Manually Clear Cheque to Bank Operating Account</span>
          </DialogTitle>
          <DialogDescription>
            On realization date, execute double-entry transfer from Asset 1018 Cheques in Hand into Asset 1010 Bank cash.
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
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Receiving Bank Account <span className="text-rose-500">*</span>
                </label>
                <select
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
                </select>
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
                  Dr {bankAccounts.find((a) => a.id === targetBankAccountId)?.code || ''} {bankAccounts.find((a) => a.id === targetBankAccountId)?.name || 'Configured bank account'}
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
            disabled={clearingProcessing}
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
                  accountCode: bankAccounts.find((a) => a.id === targetBankAccountId)?.code || '',
                  accountName: bankAccounts.find((a) => a.id === targetBankAccountId)?.name || 'Configured bank account',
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
            <span>Mark Cheque as Dishonored / Bounced</span>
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
              <span>Dr 1020 Accounts Receivable ({bouncingCheque?.customerName})</span>
              <span>{formatCurrency(bouncingCheque?.amount || 0)}</span>
            </div>
            <div className="flex justify-between">
              <span>Cr 1018 Cheques in Hand</span>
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
            confirmMessage={`Are you sure you want to mark cheque ${bouncingCheque?.chequeNumber} as dishonored / bounced? This will reverse clearance and reinstate Accounts Receivable debt.`}
            confirmLabel="Confirm Dishonor"
            dialogVariant="destructive"
            onConfirm={handleConfirmBounce}
            disabled={bounceProcessing}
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

      {/* Register Received PDC Modal */}
      <Dialog open={isRegisterModalOpen} onOpenChange={setIsRegisterModalOpen}>
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-slate-900">
            <Clock className="h-5 w-5 text-amber-600" />
            <span>Register Received Customer Cheque (PDC Vault)</span>
          </DialogTitle>
          <DialogDescription className="text-xs text-slate-500">
            Log physical custody of customer post-dated cheque under GL Asset 1018 (Cheques in Hand).
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleRegisterCheque} className="space-y-4 py-2 text-xs">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Customer / Dealer <span className="text-rose-500">*</span>
            </label>
            <select
              value={newCustomerId}
              onChange={(e) => setNewCustomerId(e.target.value)}
              className="w-full h-9 text-xs rounded-md border border-slate-300 px-2.5 bg-white text-slate-800"
              required
            >
              {customers.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} ({c.code})
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Cheque Number <span className="text-rose-500">*</span>
              </label>
              <Input
                value={newChequeNumber}
                onChange={(e) => setNewChequeNumber(e.target.value)}
                placeholder="e.g. CHQ-991204"
                className="h-9 text-xs font-mono"
                required
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Drawer Bank <span className="text-rose-500">*</span>
              </label>
              <Input
                value={newDrawerBank}
                onChange={(e) => setNewDrawerBank(e.target.value)}
                placeholder="e.g. Commercial Bank of Ceylon"
                className="h-9 text-xs"
                required
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Cheque Realization Date <span className="text-rose-500">*</span>
              </label>
              <Input
                type="date"
                value={newChequeDate}
                onChange={(e) => setNewChequeDate(e.target.value)}
                className="h-9 text-xs"
                required
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Cheque Amount (LKR) <span className="text-rose-500">*</span>
              </label>
              <Input
                type="number"
                min="1"
                step="0.01"
                value={newAmount}
                onChange={(e) => setNewAmount(e.target.value === '' ? '' : parseFloat(e.target.value) || 0)}
                placeholder="e.g. 500000.00"
                className="h-9 text-xs font-mono font-bold"
                required
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Custody Notes / Receipt Reference
            </label>
            <Textarea
              value={newNotes}
              onChange={(e) => setNewNotes(e.target.value)}
              placeholder="e.g. Post-dated cheque collected by counter cashier for showroom delivery..."
              rows={2}
              className="text-xs"
            />
          </div>

          <div className="p-3 rounded-lg bg-amber-50/70 border border-amber-200 text-amber-900 text-[11px] font-mono space-y-1">
            <span className="font-bold block font-sans">GL Asset Custody Holding:</span>
            <div className="flex justify-between">
              <span>Holding Account: 1018 Cheques in Hand (Safe Custody)</span>
              <span>{typeof newAmount === 'number' && newAmount > 0 ? formatCurrency(newAmount) : 'Pending'}</span>
            </div>
          </div>

          <DialogFooter className="flex items-center justify-end gap-2">
            <Button type="button" variant="outline" size="sm" onClick={() => setIsRegisterModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" size="sm" className="bg-primary hover:bg-primary-hover text-white">
              Register into PDC Vault
            </Button>
            <DoubleEntryHoverBadge
              align="right"
              title="PDC Vault Registration GL Impact"
              description="Taking physical custody of cheque moves amount to Asset 1018:"
              lines={[
                {
                  accountCode: '1018',
                  accountName: 'Cheques in Hand (PDC Vault Custody)',
                  type: 'DEBIT',
                  amount: typeof newAmount === 'number' && newAmount > 0 ? newAmount : 'Cheque Amount',
                },
                {
                  accountCode: '1020',
                  accountName: `Accounts Receivable (${customers.find((c) => c.id === newCustomerId)?.name || 'Selected Customer'})`,
                  type: 'CREDIT',
                  amount: typeof newAmount === 'number' && newAmount > 0 ? newAmount : 'Cheque Amount',
                },
              ]}
            />
          </DialogFooter>
        </form>
      </Dialog>
    </div>
  );
}
