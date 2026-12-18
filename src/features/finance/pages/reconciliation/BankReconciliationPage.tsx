import { isBankAccount } from '../../cashBankAccounts';
import { FinanceEmptyState } from '../../components/FinanceEmptyState';
import { useState, useMemo, useEffect, useRef } from 'react';
import { extractErrorMessage } from '../../../../api/client';
import { PageHeader } from '../../../../components/common/PageHeader';
import { useFinanceLedger } from '../../hooks/useFinanceLedger';
import { CurrencyInput } from '../../components/CurrencyInput';
import {
  useStartReconciliationSession,
  useCompleteReconciliation,
  useAddBankAdjustment,
  useReverseBankAdjustment,
  useToggleClearance,
  useReconciliationHistory,
  useReconciliationWorkspace,
} from '../../../../api/finance';
import { Button } from '../../../../components/ui/button';
import { ConfirmButton } from '../../../../components/ui/confirm-button';
import { Input } from '../../../../components/ui/input';
import { Select } from '../../../../components/ui/select';
import { Badge } from '../../../../components/ui/badge';
import { Card } from '../../../../components/ui/card';
import {
  Dialog,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '../../../../components/ui/dialog';
import { formatCurrency, formatDate } from '../../../../utils/formatters';
import Decimal from 'decimal.js';
import { DoubleEntryHoverBadge } from '../../components/DoubleEntryHoverBadge';
import {
  Landmark,
  CheckCircle2,
  AlertTriangle,
  Plus,
  ArrowRight,
  ShieldCheck,
  Sparkles,
  Lock,
  FileText,
  Search,
  History,
  CheckSquare,
  Square,
  ArrowDownLeft,
  ArrowUpRight,
  Check,
} from 'lucide-react';
import { toast } from 'sonner';

export interface BankStatementTransaction {
  id: string;
  date: string;
  reference: string;
  description: string;
  type: 'DEPOSIT' | 'PAYMENT';
  amount: number;
  debit: number; // GL: Dr Bank (Deposit) | Bank Stmt: Payment/Outflow
  credit: number; // GL: Cr Bank (Payment) | Bank Stmt: Deposit/Inflow
  isCleared: boolean;
  matchedSystemTxId?: string;
  matchedStatementLineId?: string;
  matchConfidence?: 'EXACT' | 'DATE_TOLERANCE' | 'FUZZY' | 'MANUAL';
}

export function BankReconciliationPage() {
  const {
    accounts,
    fetchAccounts,
    loading,
    error: accountsError,
  } = useFinanceLedger();

  const bankAccounts = useMemo(() => accounts.filter((account) => account.isActive && !account.protectedPostingWorkflow && isBankAccount({
    code: account.code,
    name: account.name,
    category: { rootClass: account.accountClass, name: account.accountSubType },
  })), [accounts]);

  const [selectedAccountId, setSelectedAccountId] = useState('');
  const [statementEndingDate, setStatementEndingDate] = useState('');
  const [targetStatementBalance, setTargetStatementBalance] =
    useState<number>();
  const [systemSearch, setSystemSearch] = useState('');
  const [systemFilter, setSystemFilter] = useState<
    'ALL' | 'CLEARED' | 'UNCLEARED'
  >('ALL');
  const [manualTypeFilter, setManualTypeFilter] = useState<
    'ALL' | 'DEPOSITS' | 'PAYMENTS'
  >('ALL');

  // Inline Adjustment Modal State
  const [isAdjustmentModalOpen, setIsAdjustmentModalOpen] = useState(false);
  const [adjustmentDirection, setAdjustmentDirection] = useState<
    'PAYMENT' | 'DEPOSIT'
  >('PAYMENT');
  const [adjustmentType, setAdjustmentType] = useState<
    'FEE' | 'INTEREST' | 'DIRECT_DEPOSIT' | 'DIRECT_PAYMENT'
  >('FEE');
  const [adjustmentAmount, setAdjustmentAmount] = useState<number>(0);
  const adjustmentRequest = useRef<{ signature: string; id: string } | null>(
    null,
  );
  const [adjustmentDescription, setAdjustmentDescription] = useState('');
  const [offsetAccountId, setOffsetAccountId] = useState('');
  const [isHistoryModalOpen, setIsHistoryModalOpen] = useState(false);
  const [activeSessionId, setActiveSessionId] = useState('');
  const [adjustmentToReverse, setAdjustmentToReverse] = useState<{
    journalEntryId: string;
    reference: string;
  } | null>(null);
  const [reversalReason, setReversalReason] = useState('');
  const isWorkspaceActive = Boolean(activeSessionId);
  const startSessionMutation = useStartReconciliationSession();
  const completeReconciliationMutation =
    useCompleteReconciliation(activeSessionId);
  const addAdjustmentMutation = useAddBankAdjustment(activeSessionId);
  const reverseAdjustmentMutation = useReverseBankAdjustment(activeSessionId);
  const toggleClearanceMutation = useToggleClearance(activeSessionId);
  const workspace = useReconciliationWorkspace(activeSessionId);
  const selectedBankAccount = bankAccounts.find(
    (account) => account.id === selectedAccountId,
  );
  const history = useReconciliationHistory(
    selectedAccountId ? { accountId: selectedAccountId } : undefined,
  );
  const reconciliationHistory = selectedAccountId ? (history.data ?? []) : [];
  const openSession = reconciliationHistory.find(
    (item) => item.status === 'IN_PROGRESS',
  );
  const priorReconciledPeriod = reconciliationHistory.find(
    (item) =>
      item.status === 'RECONCILED' &&
      (!statementEndingDate ||
        item.statementEndingDate.slice(0, 10) < statementEndingDate),
  );
  const isLockedFromPrior = Boolean(priorReconciledPeriod);
  const beginningBalance = Number(
    workspace.data?.metrics.beginningBalance ??
      priorReconciledPeriod?.statementEndingBalance ??
      0,
  );
  const busy =
    toggleClearanceMutation.isPending ||
    addAdjustmentMutation.isPending ||
    reverseAdjustmentMutation.isPending ||
    completeReconciliationMutation.isPending;
  const submittingAdjustment = addAdjustmentMutation.isPending;
  const systemTransactions = useMemo(
    () =>
      (workspace.data?.transactions ?? []).map((line) => ({
        id: line.journalLineId,
        journalEntryId: line.journalEntryId,
        canReverseAdjustment: line.canReverseAdjustment,
        date: line.transactionDate,
        reference: line.entryNumber,
        description: line.description ?? '',
        debit: Number(line.debit),
        credit: Number(line.credit),
        isCleared: line.isCleared,
      })),
    [workspace.data],
  );

  useEffect(() => {
    if (!selectedAccountId && bankAccounts[0])
      setSelectedAccountId(bankAccounts[0].id);
  }, [bankAccounts, selectedAccountId]);

  const resume = (session: {
    id: string;
    statementEndingDate: string;
    statementEndingBalance: string;
  }) => {
    setStatementEndingDate(session.statementEndingDate.slice(0, 10));
    setTargetStatementBalance(Number(session.statementEndingBalance));
    setActiveSessionId(session.id);
  };

  const handleStartReconciliation = async () => {
    if (
      !selectedBankAccount ||
      !statementEndingDate ||
      targetStatementBalance === undefined ||
      startSessionMutation.isPending
    )
      return;
    try {
      const session = await startSessionMutation.mutateAsync({
        financeAccountId: selectedBankAccount.id,
        statementEndingDate,
        statementEndingBalance: targetStatementBalance,
      });
      resume(session);
    } catch (error) {
      toast.error(extractErrorMessage(error));
    }
  };

  const setClearance = async (journalLineIds: string[], clear: boolean) => {
    if (!workspace.data || busy || !journalLineIds.length) return;
    try {
      await toggleClearanceMutation.mutateAsync({
        journalLineIds,
        action: clear ? 'CLEAR' : 'UNCLEAR',
      });
    } catch (error) {
      toast.error(extractErrorMessage(error));
      void workspace.refetch();
    }
  };

  const handleToggleSystemCleared = (id: string) => {
    const row = systemTransactions.find((item) => item.id === id);
    if (row) void setClearance([id], !row.isCleared);
  };

  const metrics = workspace.data?.metrics;
  const clearedDeposits = Number(metrics?.clearedDeposits ?? 0);
  const clearedPayments = Number(metrics?.clearedPayments ?? 0);
  const clearedBalance = Number(metrics?.clearedBalance ?? 0);
  const statementBalance = new Decimal(metrics?.statementEndingBalance ?? targetStatementBalance ?? 0);
  const difference = new Decimal(metrics?.difference ?? 0);
  const unclearedDeposits = Number(metrics?.unrealizedDepositsTotal ?? 0);
  const unclearedPayments = Number(metrics?.unpresentedChequesTotal ?? 0);
  const adjustedStatementBalance = statementBalance
    .plus(metrics?.unrealizedDepositsTotal ?? 0)
    .minus(metrics?.unpresentedChequesTotal ?? 0);
  const displayDifference = difference.decimalPlaces() > 2
    ? `${difference.isNegative() ? '-' : '+'}LKR ${difference.abs().toFixed(4)}`
    : `${difference.isPositive() ? '+' : ''}${formatCurrency(difference.toNumber())}`;

  const isReconciled =
    workspace.data?.metrics.isBalanced === true &&
    workspace.data.session.status === 'IN_PROGRESS';

  const handleFinishReconciliation = async () => {
    if (!isReconciled || busy) return;
    try {
      await completeReconciliationMutation.mutateAsync();
      setActiveSessionId('');
      setStatementEndingDate('');
      setTargetStatementBalance(undefined);
    } catch (error) {
      toast.error(extractErrorMessage(error));
      void workspace.refetch();
    }
  };

  const offsetAccounts = accounts.filter((account) =>
    account.isActive && !account.protectedPostingWorkflow && account.id !== selectedAccountId &&
    (adjustmentDirection === 'PAYMENT'
      ? account.accountClass === 'EXPENSE' || account.accountClass === 'LIABILITY'
      : account.accountClass === 'INCOME' || account.accountClass === 'ASSET'),
  );
  const validOffset = offsetAccounts.some((account) => account.id === offsetAccountId);

  const handleSaveAdjustment = async () => {
    if (
      !workspace.data ||
      busy ||
      adjustmentAmount <= 0 ||
      adjustmentDescription.trim().length < 3 ||
      !validOffset
    )
      return;
    try {
      const adjustment = {
        transactionDate: statementEndingDate,
        type:
          adjustmentDirection === 'PAYMENT'
            ? ('PAYMENT' as const)
            : ('RECEIPT' as const),
        offsetAccountId,
        amount: adjustmentAmount,
        description: adjustmentDescription.trim(),
      };
      const signature = JSON.stringify([activeSessionId, adjustment]);
      if (adjustmentRequest.current?.signature !== signature) {
        adjustmentRequest.current = { signature, id: crypto.randomUUID() };
      }
      await addAdjustmentMutation.mutateAsync({
        ...adjustment,
        requestId: adjustmentRequest.current.id,
      });
      adjustmentRequest.current = null;
      setIsAdjustmentModalOpen(false);
      setAdjustmentAmount(0);
      setAdjustmentDescription('');
      void fetchAccounts();
    } catch (error) {
      toast.error(extractErrorMessage(error));
    }
  };

  const handleReverseAdjustment = async () => {
    const reason = reversalReason.trim();
    if (!adjustmentToReverse || reason.length < 5 || busy) return;
    try {
      await reverseAdjustmentMutation.mutateAsync({
        journalEntryId: adjustmentToReverse.journalEntryId,
        reversalReason: reason,
      });
      setAdjustmentToReverse(null);
      setReversalReason('');
      void fetchAccounts();
    } catch (error) {
      toast.error(extractErrorMessage(error));
    }
  };

  // Full-width manual verification filtered list (includes transaction type tabs: deposits vs payments)
  const filteredManualSystemList = useMemo(() => {
    return systemTransactions.filter((tx) => {
      if (systemFilter === 'CLEARED' && !tx.isCleared) return false;
      if (systemFilter === 'UNCLEARED' && tx.isCleared) return false;
      if (manualTypeFilter === 'DEPOSITS' && tx.debit <= 0) return false;
      if (manualTypeFilter === 'PAYMENTS' && tx.credit <= 0) return false;
      if (systemSearch.trim()) {
        const query = systemSearch.trim().toLowerCase();
        return (
          tx.reference.toLowerCase().includes(query) ||
          tx.description.toLowerCase().includes(query) ||
          (tx.debit || tx.credit).toString().includes(query)
        );
      }
      return true;
    });
  }, [systemTransactions, systemFilter, manualTypeFilter, systemSearch]);

  return (
    <div className="space-y-6">
      {/* Canonical Page Header */}
      <PageHeader
        title="Bank Reconciliation Workspace"
        breadcrumbs={[
          { label: 'Finance', href: '/finance' },
          { label: 'Bank Reconciliation' },
        ]}
        onBack={isWorkspaceActive ? () => setActiveSessionId('') : undefined}
        backUrl="/finance"
        backLabel={isWorkspaceActive ? 'setup' : 'Finance Overview'}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setIsHistoryModalOpen(true)}
              className="text-xs h-8 gap-1.5 font-medium border-border"
            >
              <History className="h-3.5 w-3.5 text-slate-500" />
              <span>Audit History</span>
            </Button>

          </div>
        }
      />

      {/* 3-Step Reconciliation Workflow Progress Guide */}
      <div className="bg-white rounded-lg border border-slate-200 p-3 shadow-2xs">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          {/* Step 1: Setup */}
          <div
            onClick={() => {
              if (isWorkspaceActive) setActiveSessionId('');
            }}
            className={`flex items-center gap-3 p-3 rounded-lg transition-all cursor-pointer ${
              !isWorkspaceActive
                ? 'bg-primary-light border-2 border-primary text-primary-text shadow-2xs'
                : 'bg-slate-50 border border-slate-200 text-slate-700 hover:bg-slate-100/70'
            }`}
          >
            <div
              className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-xs font-bold ${
                !isWorkspaceActive
                  ? 'bg-primary text-white shadow-xs'
                  : 'bg-emerald-600 text-white'
              }`}
            >
              {!isWorkspaceActive ? '1' : <CheckCircle2 className="h-4 w-4" />}
            </div>
            <div className="min-w-0">
              <div className="text-xs font-bold truncate">
                Step 1: Setup & Statement
              </div>
              <div className="text-[11px] text-slate-500 truncate mt-0.5">
                {selectedBankAccount
                  ? `${selectedBankAccount.code} • Statement Opening`
                  : 'Account & Opening Balances'}
              </div>
            </div>
          </div>

          {/* Step 2: Match & Clear */}
          <div
            onClick={() => {
              if (!isWorkspaceActive && openSession) resume(openSession);
            }}
            className={`flex items-center gap-3 p-3 rounded-lg transition-all cursor-pointer ${
              isWorkspaceActive && !isReconciled
                ? 'bg-primary-light border-2 border-primary text-primary-text shadow-2xs'
                : isWorkspaceActive && isReconciled
                  ? 'bg-slate-50 border border-slate-200 text-slate-700 hover:bg-slate-100/70'
                  : 'bg-slate-50/50 border border-slate-200/60 text-slate-400'
            }`}
          >
            <div
              className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-xs font-bold ${
                isWorkspaceActive && isReconciled
                  ? 'bg-emerald-600 text-white'
                  : isWorkspaceActive
                    ? 'bg-primary text-white shadow-xs'
                    : 'bg-slate-200 text-slate-500'
              }`}
            >
              {isWorkspaceActive && isReconciled ? (
                <CheckCircle2 className="h-4 w-4" />
              ) : (
                '2'
              )}
            </div>
            <div className="min-w-0">
              <div className="text-xs font-bold truncate">
                Step 2: Match & Clear
              </div>
              <div className="text-[11px] text-slate-500 truncate mt-0.5">
                {isWorkspaceActive
                  ? `${systemTransactions.filter((t) => t.isCleared).length} cleared • Variance Matching`
                  : 'Manually clear statement transactions'}
              </div>
            </div>
          </div>

          {/* Step 3: Finalize & Adjust */}
          <div
            className={`flex items-center gap-3 p-3 rounded-lg transition-all ${
              isWorkspaceActive && isReconciled
                ? 'bg-emerald-50 border-2 border-emerald-500 text-emerald-950 shadow-2xs'
                : 'bg-slate-50/50 border border-slate-200/60 text-slate-400'
            }`}
          >
            <div
              className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-xs font-bold ${
                isWorkspaceActive && isReconciled
                  ? 'bg-emerald-600 text-white shadow-xs animate-pulse'
                  : 'bg-slate-200 text-slate-500'
              }`}
            >
              3
            </div>
            <div className="min-w-0">
              <div className="text-xs font-bold truncate">
                Step 3: Finalize & Adjust
              </div>
              <div className="text-[11px] text-slate-500 truncate mt-0.5">
                {isWorkspaceActive && isReconciled
                  ? 'Balanced 0.00 · Ready to finalize'
                  : 'Bank Fees / Interest & Close'}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* 6.1 Reconciliation Setup Modal / Form */}
      {!isWorkspaceActive ? (
        <Card className="w-full p-6 sm:p-8 border-slate-200 shadow-sm bg-white space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 border-b border-slate-100 pb-4">
            <div className="flex items-center gap-3">
              <div className="p-2.5 rounded-lg bg-primary text-white shadow-xs">
                <Landmark className="h-6 w-6" />
              </div>
              <div>
                <h2 className="text-base font-bold text-slate-900">
                  Reconciliation Setup & Statement Opening
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Specify the bank account, cut-off ending date, and closing
                  balance from your physical or electronic statement.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <Badge
                variant="outline"
                className="bg-emerald-50 text-emerald-800 border-emerald-200 text-xs py-1 px-2.5 flex items-center gap-1.5"
              >
                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                <span>Manual Verification Ready</span>
              </Badge>
            </div>
          </div>

          <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
            {/* Statement details */}
            <div className="xl:col-span-7 space-y-5">
              {!loading && !accountsError && bankAccounts.length === 0 && (
                <FinanceEmptyState title="No bank accounts available" compact>
                  Configure a bank account in Chart of Accounts to start a reconciliation.
                </FinanceEmptyState>
              )}
              {/* Bank Account dropdown */}
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Bank Account <span className="text-rose-500">*</span>
                </label>
                <Select
                  value={selectedAccountId || 'choose-account'}
                  placeholder={
                    loading ? 'Loading accounts…' : 'Select a bank account'
                  }
                  onChange={(e) => {
                    setSelectedAccountId(e.target.value);
                    setStatementEndingDate('');
                    setTargetStatementBalance(undefined);
                  }}
                  className="h-10 text-xs"
                >
                  <option value="choose-account" disabled>
                    {loading ? 'Loading accounts…' : 'Select a bank account'}
                  </option>
                  {bankAccounts.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.code} - {b.name} (Live Ledger Balance:{' '}
                      {formatCurrency(b.currentBalance)})
                    </option>
                  ))}
                </Select>
                {accountsError && (
                  <p role="alert" className="mt-1 text-xs text-red-700">
                    {accountsError}
                  </p>
                )}
              </div>

              {/* Statement Ending Date & Target Balance */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Statement Ending Date{' '}
                    <span className="text-rose-500">*</span>
                  </label>
                  <Input
                    type="date"
                    aria-label="Statement ending date"
                    value={statementEndingDate}
                    onChange={(e) => setStatementEndingDate(e.target.value)}
                    className="h-10 text-xs"
                    required
                  />
                  <span className="text-[10.5px] text-slate-400 mt-1 block">
                    Cut-off date printed on your bank statement.
                  </span>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Target Statement Balance (From Physical / Electronic
                    Statement) <span className="text-rose-500">*</span>
                  </label>
                  <CurrencyInput
                    aria-label="Statement ending balance"
                    value={targetStatementBalance ?? ''}
                    allowNegative
                    onChange={(val) => setTargetStatementBalance(val)}
                    placeholder="0.00"
                  />
                  <span className="text-[10.5px] text-slate-400 mt-1 block">
                    Final closing balance from bank statement document.
                  </span>
                </div>
              </div>

              {/* Method Explainer Card */}
              <div className="p-4 rounded-xl border border-primary/20 bg-primary-light/30 space-y-2">
                <div className="flex items-center gap-2 text-primary font-semibold text-xs">
                  <Sparkles className="h-4 w-4 text-primary" />
                  <span>Manual statement verification</span>
                </div>
                <p className="text-[11.5px] text-slate-600 leading-relaxed">
                  You can reconcile directly against your physical paper
                  statement or online banking portal. Simply tick the system
                  ledger transactions that have cleared on your statement. The
                  system continuously calculates cleared deposits, payments, and
                  variance in real-time until difference equals exactly 0.00.
                </p>
              </div>
            </div>

            {/* Right Column (5 cols): Locked Prior Balance Card */}
            <div className="xl:col-span-5 space-y-4">
              <div className="p-4 sm:p-5 rounded-xl border border-slate-200 bg-slate-50/70 space-y-3.5 h-full flex flex-col justify-between">
                <div>
                  <div className="flex flex-wrap items-center justify-between mb-2">
                    <span className="text-xs font-semibold text-slate-700 flex items-center gap-1.5">
                      <Lock className="h-3.5 w-3.5 text-amber-600" />
                      Locked Prior Balance (Beginning Balance)
                    </span>
                    {isLockedFromPrior ? (
                      <Badge
                        variant="outline"
                        className="bg-amber-50 text-amber-800 border-amber-200 text-[10px] font-medium"
                      >
                        Locked to Prior Reconciled Period
                      </Badge>
                    ) : (
                      <Badge
                        variant="outline"
                        className="bg-slate-100 text-slate-700 border-slate-200 text-[10px]"
                      >
                        Opening Balance Baseline
                      </Badge>
                    )}
                  </div>
                  <div className="pt-1 pb-1">
                    <span className="font-mono text-2xl sm:text-3xl font-bold text-slate-900 block tracking-tight">
                      {formatCurrency(beginningBalance)}
                    </span>
                    {priorReconciledPeriod && (
                      <span className="text-[11px] text-slate-500 block mt-1.5">
                        As of period ended{' '}
                        {formatDate(priorReconciledPeriod.statementEndingDate)}{' '}
                        (Reconciled by {priorReconciledPeriod.reconciledBy})
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] text-slate-500 leading-relaxed mt-2.5 border-t border-slate-200/80 pt-2.5">
                    The previous completed statement supplies the opening
                    balance for the next period.
                  </p>
                </div>

                <div className="pt-3 flex items-center justify-between text-xs text-slate-500 border-t border-slate-200/60">
                  <span>Selected Bank Account:</span>
                  <span className="font-mono font-bold text-slate-800">
                    {selectedBankAccount?.code} ({selectedBankAccount?.name})
                  </span>
                </div>
              </div>
            </div>
          </div>

          <div className="pt-4 border-t border-slate-100 flex flex-col sm:flex-row items-center justify-between gap-3">
            {openSession && (
              <Button variant="outline" onClick={() => resume(openSession)}>
                Resume {formatDate(openSession.statementEndingDate)}
              </Button>
            )}
            <Button
              onClick={handleStartReconciliation}
              disabled={
                !selectedBankAccount ||
                !statementEndingDate ||
                targetStatementBalance === undefined ||
                startSessionMutation.isPending
              }
              className="bg-primary hover:bg-primary-hover text-white shadow-xs font-semibold gap-1.5 w-full sm:w-auto px-6 h-10 text-xs"
            >
              <span>
                {openSession &&
                openSession.statementEndingDate.slice(0, 10) ===
                  statementEndingDate
                  ? 'Update statement and resume'
                  : 'Start Reconciliation'}
              </span>
              <ArrowRight className="h-4 w-4" />
            </Button>
          </div>
        </Card>
      ) : (
        /* Manual reconciliation workspace */
        <div className="space-y-6">
          {workspace.isPending && (
            <p role="status">Loading cash book transactions…</p>
          )}
          {workspace.isError && (
            <p role="alert">{extractErrorMessage(workspace.error)}</p>
          )}
          {/* Header Status Bar */}
          <Card className="p-4 border-slate-200 bg-slate-50 shadow-xs">
            <div className="finance-metrics gap-3 text-xs">
              <div>
                <span className="text-slate-400 block text-[10.5px] font-semibold uppercase">
                  Statement closing balance
                </span>
                <span className="text-sm font-bold font-mono text-slate-900 tabular-nums">
                  {formatCurrency(statementBalance.toNumber())}
                </span>
                <span className="block text-slate-500">Cut-off {formatDate(statementEndingDate)}</span>
              </div>
              {/* Beginning Balance */}
              <div>
                <span className="text-slate-400 block text-[10.5px] font-semibold uppercase flex items-center gap-1">
                  <Lock className="h-3 w-3 text-amber-600" />
                  Beginning statement balance
                </span>
                <span className="text-sm font-bold font-mono text-slate-800 tabular-nums">
                  {formatCurrency(beginningBalance)}
                </span>
              </div>

              {/* Cleared Deposits */}
              <div>
                <span className="text-slate-400 block text-[10.5px] font-semibold uppercase">
                  Cleared Deposits (+)
                </span>
                <span className="text-sm font-bold font-mono text-primary tabular-nums">
                  +{formatCurrency(clearedDeposits)}
                </span>
              </div>

              {/* Cleared Payments */}
              <div>
                <span className="text-slate-400 block text-[10.5px] font-semibold uppercase">
                  Cleared Payments (-)
                </span>
                <span className="text-sm font-bold font-mono text-emerald-700 tabular-nums">
                  -{formatCurrency(clearedPayments)}
                </span>
              </div>

              {/* Cleared Balance */}
              <div>
                <span className="text-slate-400 block text-[10.5px] font-semibold uppercase">
                  Calculated cleared balance
                </span>
                <span className="text-sm font-bold font-mono text-slate-900 tabular-nums">
                  {metrics ? formatCurrency(clearedBalance) : '—'}
                </span>
                <span className="block text-slate-500">Beginning balance + checked deposits − checked payments</span>
              </div>

              {/* Highly Visible Difference */}
              <div className="border-l border-slate-200 pl-4">
                <span className="text-slate-400 block text-[10.5px] font-semibold uppercase">
                  Statement difference
                </span>
                <div className="flex items-center gap-1.5 mt-0.5">
                  {!metrics ? '—' : metrics.isBalanced ? (
                    <span className="inline-flex items-center gap-1 text-emerald-600 font-bold text-sm">
                      <CheckCircle2 className="h-4 w-4" /> 0.00 (Balanced)
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 text-rose-600 font-bold font-mono text-sm tabular-nums">
                      <AlertTriangle className="h-4 w-4" />{' '}
                      {displayDifference}
                    </span>
                  )}
                </div>
                {metrics && !metrics.isBalanced && (
                  <span className="block text-slate-500">
                    {difference.isNegative()
                      ? 'Cleared ERP balance is above the statement'
                      : 'Cleared ERP balance is below the statement'}
                  </span>
                )}
              </div>
            </div>
          </Card>

          {/* De-cluttered Matching Control Toolbar */}
          <div className="flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-3 bg-white p-3 rounded-lg border border-slate-200 shadow-2xs">
            <h2 className="text-sm font-semibold">Manual verification</h2>
            {/* Right Cluster: Adjustments & Completion */}
            <div className="flex flex-wrap items-center gap-2">
              {/* Direct Debit vs Credit Adjustment Action Buttons */}
              <div className="flex flex-wrap items-center gap-1.5">
                {/* 1. Deposit / Money In (DEBIT Bank) */}
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    setAdjustmentDirection('DEPOSIT');
                    setAdjustmentType('DIRECT_DEPOSIT');
                    setAdjustmentAmount(0);
                    setAdjustmentDescription('');
                    setOffsetAccountId('');
                    setIsAdjustmentModalOpen(true);
                  }}
                  className="gap-1.5 text-xs text-emerald-800 bg-emerald-50 border-emerald-300 hover:bg-emerald-100 h-8 font-semibold shadow-2xs"
                >
                  <ArrowDownLeft className="h-3.5 w-3.5 text-emerald-600" />
                  <span>Record missing bank deposit</span>
                </Button>

                {/* 2. Payment / Outflow (CREDIT Bank) */}
                <div className="flex items-center gap-1">
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      setAdjustmentDirection('PAYMENT');
                      setAdjustmentType('FEE');
                      setAdjustmentAmount(0);
                    setAdjustmentDescription('');
                    setOffsetAccountId('');
                    setIsAdjustmentModalOpen(true);
                    }}
                    className="gap-1.5 text-xs text-amber-900 bg-amber-50 border-amber-300 hover:bg-amber-100 h-8 font-semibold shadow-2xs"
                  >
                    <ArrowUpRight className="h-3.5 w-3.5 text-amber-600" />
                    <span>Record missing bank payment</span>
                  </Button>
                </div>
              </div>

              {/* Completion Action Button: Strictly disabled unless Difference === 0.00 */}
              <div className="flex flex-wrap items-center gap-1.5">
                <ConfirmButton
                  size="sm"
                  confirmTitle="Finalize Bank Reconciliation?"
                  confirmMessage={`Are you sure you want to finalize reconciliation for ${selectedBankAccount?.name || 'this bank account'} as of ${statementEndingDate}? Ending balance ${formatCurrency(clearedBalance)} will be certified with zero variance.`}
                  confirmLabel="Confirm & Reconcile"
                  variant="default"
                  dialogVariant="success"
                  onConfirm={handleFinishReconciliation}
                  disabled={!isReconciled || busy}
                  className="gap-1.5 bg-primary hover:bg-primary-hover text-white text-xs font-semibold shadow-xs disabled:opacity-50 h-8 cursor-pointer"
                >
                  <ShieldCheck className="h-4 w-4" />
                  <span>Reconcile Account</span>
                </ConfirmButton>
              </div>
            </div>
          </div>

          {/* FULL-WIDTH MANUAL RECONCILIATION TABLE */}
          <Card className="border-slate-200 shadow-2xs overflow-hidden w-full bg-white space-y-0">
            {/* Guidance Callout: Explains Unrealized vs Unrecognized categories */}
            <div className="p-3.5 bg-sky-50/70 border-b border-sky-200 flex flex-col lg:flex-row lg:items-center justify-between gap-3 text-xs">
              <div className="flex items-start gap-3">
                <div className="p-2 rounded-lg bg-sky-100 text-sky-800 shrink-0">
                  <FileText className="h-4 w-4" />
                </div>
                <div className="text-xs space-y-1">
                  <div className="text-sky-800 text-[11.5px] leading-relaxed flex flex-col sm:flex-row sm:items-center gap-x-4 gap-y-1">
                    <span>
                      <strong>Outstanding in the ERP?</strong>{' '}
                      Leave unpresented cheques and deposits in transit unchecked so they carry forward.
                    </span>
                    <span>
                      <strong>Statement entry missing from the ERP?</strong>{' '}
                      Record the specific bank payment or deposit to post it and mark it on the statement.
                    </span>
                  </div>
                </div>
              </div>
            </div>

            {/* Table Subheader & Filters */}
            <div className="p-3.5 bg-white border-b border-slate-100 flex flex-col md:flex-row md:items-center justify-between gap-3">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-bold text-sm text-slate-900">
                    System Records (GL {selectedBankAccount?.code}) — Manual
                    Statement Verification
                  </span>
                  <Badge
                    variant="outline"
                    className="text-xs bg-slate-50 text-slate-700 font-semibold"
                  >
                    {systemTransactions.length} lines total
                  </Badge>
                </div>
                <p className="text-xs text-slate-500 mt-0.5">
                  Check each transaction that appears on the statement.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {/* Transaction Inflow/Outflow Type Tabs */}
                <div className="flex items-center bg-slate-50 p-0.5 rounded-lg border border-slate-200 text-xs">
                  <button
                    type="button"
                    onClick={() => setManualTypeFilter('ALL')}
                    className={`px-2.5 py-1 rounded font-medium transition-colors ${
                      manualTypeFilter === 'ALL'
                        ? 'bg-slate-900 text-white'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    All ({systemTransactions.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setManualTypeFilter('DEPOSITS')}
                    className={`px-2.5 py-1 rounded font-medium transition-colors ${
                      manualTypeFilter === 'DEPOSITS'
                        ? 'bg-primary text-white'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Deposits (Dr) (
                    {systemTransactions.filter((t) => t.debit > 0).length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setManualTypeFilter('PAYMENTS')}
                    className={`px-2.5 py-1 rounded font-medium transition-colors ${
                      manualTypeFilter === 'PAYMENTS'
                        ? 'bg-emerald-700 text-white'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Payments (Cr) (
                    {systemTransactions.filter((t) => t.credit > 0).length})
                  </button>
                </div>

                {/* Status Pills */}
                <div className="flex items-center bg-slate-50 p-0.5 rounded-lg border border-slate-200 text-xs">
                  <button
                    type="button"
                    onClick={() => setSystemFilter('ALL')}
                    className={`px-2.5 py-1 rounded font-medium ${
                      systemFilter === 'ALL'
                        ? 'bg-primary text-white'
                        : 'text-slate-600'
                    }`}
                  >
                    All
                  </button>
                  <button
                    type="button"
                    onClick={() => setSystemFilter('UNCLEARED')}
                    className={`px-2.5 py-1 rounded font-medium ${
                      systemFilter === 'UNCLEARED'
                        ? 'bg-amber-600 text-white'
                        : 'text-slate-600'
                    }`}
                  >
                    Open (
                    {systemTransactions.filter((t) => !t.isCleared).length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setSystemFilter('CLEARED')}
                    className={`px-2.5 py-1 rounded font-medium ${
                      systemFilter === 'CLEARED'
                        ? 'bg-emerald-600 text-white'
                        : 'text-slate-600'
                    }`}
                  >
                    Cleared (
                    {systemTransactions.filter((t) => t.isCleared).length})
                  </button>
                </div>

                {/* Batch Tools */}
                <div className="flex items-center gap-1.5 pl-2 border-l border-slate-200">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() =>
                      void setClearance(
                        filteredManualSystemList
                          .filter((row) => !row.isCleared)
                          .map((row) => row.id),
                        true,
                      )
                    }
                    disabled={
                      busy ||
                      !filteredManualSystemList.some((row) => !row.isCleared)
                    }
                    className="text-xs h-7 px-2.5 text-emerald-700 border-emerald-300 hover:bg-emerald-50"
                  >
                    <CheckSquare className="h-3.5 w-3.5 mr-1" />
                    <span>Clear All Visible</span>
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() =>
                      void setClearance(
                        filteredManualSystemList
                          .filter((row) => row.isCleared)
                          .map((row) => row.id),
                        false,
                      )
                    }
                    disabled={
                      busy ||
                      !filteredManualSystemList.some((row) => row.isCleared)
                    }
                    className="text-xs h-7 px-2 text-slate-500 hover:text-slate-800"
                  >
                    <Square className="h-3.5 w-3.5 mr-1" />
                    <span>Unmark All Visible</span>
                  </Button>
                </div>
              </div>
            </div>

            {/* Search Bar */}
            <div className="p-2 border-b border-slate-100 bg-white">
              <div className="relative">
                <Search className="h-4 w-4 absolute left-3 top-2.5 text-slate-400" />
                <Input
                  placeholder="Search reference (DEP/CHQ), memo description, or amount..."
                  value={systemSearch}
                  onChange={(e) => setSystemSearch(e.target.value)}
                  className="h-9 pl-9 text-xs border-slate-200 w-full"
                />
              </div>
            </div>

            {/* Full Width Transactions Table */}
            <div className="overflow-x-auto w-full">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold uppercase tracking-wider text-slate-600">
                  <tr>
                    <th className="px-4 py-3 w-16 text-center">Verify</th>
                    <th className="px-4 py-3 whitespace-nowrap">Date</th>
                    <th className="px-4 py-3 whitespace-nowrap">
                      Reference / Cheque
                    </th>
                    <th className="px-4 py-3">Description / Payee</th>
                    <th className="px-4 py-3 text-center">Type</th>
                    <th className="px-4 py-3 text-right">
                      Inflow / Deposit (Dr)
                    </th>
                    <th className="px-4 py-3 text-right">
                      Outflow / Payment (Cr)
                    </th>
                    <th className="px-4 py-3 text-center">
                      Reconciliation Status
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredManualSystemList.map((tx) => {
                    return (
                      <tr
                        key={tx.id}
                        onClick={() => handleToggleSystemCleared(tx.id)}
                        className={`transition-colors cursor-pointer ${
                          tx.isCleared
                            ? 'bg-emerald-50/50 hover:bg-emerald-50/80'
                            : 'hover:bg-slate-50/80'
                        }`}
                      >
                        <td
                          className="px-4 py-3 text-center"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <input
                            type="checkbox"
                            checked={tx.isCleared}
                            onChange={() => handleToggleSystemCleared(tx.id)}
                            disabled={busy}
                            aria-label={`Clear ${tx.reference}`}
                            className="h-4 w-4 rounded border-slate-300 text-primary focus:ring-primary cursor-pointer"
                          />
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap text-slate-600 font-mono text-xs">
                          {formatDate(tx.date)}
                        </td>
                        <td className="px-4 py-3 font-mono font-bold text-slate-900 whitespace-nowrap">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span>{tx.reference}</span>
                          </div>
                        </td>
                        <td className="px-4 py-3 text-slate-800 font-medium">
                          {tx.description}
                        </td>
                        <td className="px-4 py-3 text-center whitespace-nowrap">
                          {tx.debit > 0 ? (
                            <Badge
                              variant="outline"
                              className="bg-primary-light text-primary-text border-primary-border text-[10px] gap-1 font-semibold"
                            >
                              <ArrowDownLeft className="h-3 w-3 text-primary" />
                              <span>Deposit</span>
                            </Badge>
                          ) : (
                            <Badge
                              variant="outline"
                              className="bg-slate-100 text-slate-700 border-slate-200 text-[10px] gap-1 font-semibold"
                            >
                              <ArrowUpRight className="h-3 w-3 text-slate-500" />
                              <span>Payment</span>
                            </Badge>
                          )}
                        </td>
                        <td className="px-4 py-3 text-right font-mono font-bold text-primary text-sm whitespace-nowrap">
                          {tx.debit > 0 ? formatCurrency(tx.debit) : '—'}
                        </td>
                        <td className="px-4 py-3 text-right font-mono font-bold text-emerald-700 text-sm whitespace-nowrap">
                          {tx.credit > 0 ? formatCurrency(tx.credit) : '—'}
                        </td>
                        <td className="px-4 py-3 text-center whitespace-nowrap">
                          <div className="flex items-center justify-center gap-1.5">
                            {tx.isCleared ? (
                              <Badge
                                variant="outline"
                                className="bg-emerald-50 text-emerald-800 border-emerald-300 text-[11px] font-semibold gap-1 px-2.5 py-0.5"
                              >
                                <Check className="h-3 w-3 text-emerald-600" />
                                <span>CLEARED (On Statement)</span>
                              </Badge>
                            ) : (
                              <Badge
                                variant="outline"
                                className="bg-amber-50 text-amber-800 border-amber-300 text-[11px] font-semibold px-2.5 py-0.5"
                              >
                                <span>Outstanding</span>
                              </Badge>
                            )}
                          </div>
                          {tx.canReverseAdjustment && (
                            <Button
                              variant="ghost"
                              size="sm"
                              disabled={busy}
                              onClick={(event) => {
                                event.stopPropagation();
                                setReversalReason('');
                                setAdjustmentToReverse({
                                  journalEntryId: tx.journalEntryId,
                                  reference: tx.reference,
                                });
                              }}
                            >
                              Reverse adjustment
                            </Button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                  {filteredManualSystemList.length === 0 && (
                    <tr>
                      <td
                        colSpan={8}
                        className="px-4 py-10 text-center text-xs text-slate-400"
                      ><FinanceEmptyState title="No transactions found matching your criteria" compact /></td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>

            {/* Comprehensive Bank Reconciliation Statement Breakdown Footer */}
            <div className="finance-metrics gap-4 p-4 bg-slate-50 border-t border-slate-200 text-xs">
              <div>
                <span className="text-slate-400 block text-[10px] font-semibold uppercase">
                  Statement closing balance
                </span>
                <span className="text-sm font-bold font-mono text-slate-900">
                  {formatCurrency(statementBalance.toNumber())}
                </span>
                <span className="text-[10px] text-slate-500 block mt-0.5">
                  From bank document
                </span>
              </div>
              <div>
                <span className="text-slate-400 block text-[10px] font-semibold uppercase">
                  + Deposits in transit ({metrics?.unrealizedDepositsCount ?? 0})
                </span>
                <span className="text-sm font-bold font-mono text-primary">
                  +{formatCurrency(unclearedDeposits)}
                </span>
                <span className="text-[10px] text-slate-500 block mt-0.5">
                  Not yet credited by bank
                </span>
              </div>
              <div>
                <span className="text-slate-400 block text-[10px] font-semibold uppercase">
                  − Outstanding payments ({metrics?.unpresentedChequesCount ?? 0})
                </span>
                <span className="text-sm font-bold font-mono text-emerald-700">
                  -{formatCurrency(unclearedPayments)}
                </span>
                <span className="text-[10px] text-slate-500 block mt-0.5">
                  Unpresented by suppliers
                </span>
              </div>
              <div className="border-l border-slate-200 pl-4">
                <span className="text-slate-400 block text-[10px] font-semibold uppercase">
                  Statement balance adjusted for outstanding items
                </span>
                <span className="text-sm font-bold font-mono text-slate-900">
                  {metrics ? formatCurrency(adjustedStatementBalance.toNumber()) : '—'}
                </span>
              </div>
              <div>
                <span className="text-slate-400 block text-[10px] font-semibold uppercase">
                  ERP cash-book balance at cut-off
                </span>
                <span className="text-sm font-bold font-mono text-slate-900">
                  {metrics ? formatCurrency(Number(metrics.glBookBalance)) : '—'}
                </span>
                <span className="text-[10px] text-slate-500 block mt-0.5">
                  All posted ledger entries through the statement date
                </span>
              </div>
            </div>
          </Card>
        </div>
      )}

      {/* 6.3 Inline Adjustment Tool Modal: Record Missing Bank Statement Entries */}
      <Dialog
        open={isAdjustmentModalOpen}
        onOpenChange={(open) => !open && setIsAdjustmentModalOpen(false)}
      >
        <DialogHeader>
          <DialogTitle>Add Bank Reconciliation Adjustment</DialogTitle>
          <DialogDescription>
            Record transactions that appear on your physical/online bank
            statement but have not yet been booked in the ERP. This immediately
            posts to the General Ledger and marks as Cleared.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 py-2 text-xs">
          {/* Locked Offset Bank Account */}
          <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg">
            <span className="text-[11px] font-semibold text-slate-500 uppercase block">
              Reconciling Bank Account (Locked)
            </span>
            <span className="font-mono font-bold text-slate-900">
              {selectedBankAccount?.code} - {selectedBankAccount?.name}
            </span>
          </div>

          {/* 1. Transaction Direction Selector: Debit vs Credit */}
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              Transaction Direction <span className="text-rose-500">*</span>
            </label>
            <div className="grid grid-cols-2 gap-3">
              {/* Debit / Inflow Option */}
              <button
                type="button"
                onClick={() => {
                  setAdjustmentDirection('DEPOSIT');
                  if (
                    adjustmentType === 'FEE' ||
                    adjustmentType === 'DIRECT_PAYMENT'
                  ) {
                    setAdjustmentType('DIRECT_DEPOSIT');
                    setOffsetAccountId('');
                  }
                }}
                className={`p-3 rounded-xl border text-left transition-all ${
                  adjustmentDirection === 'DEPOSIT'
                    ? 'bg-emerald-50 border-emerald-400 ring-2 ring-emerald-500/20 shadow-xs'
                    : 'bg-white border-slate-200 hover:bg-slate-50 opacity-70 hover:opacity-100'
                }`}
              >
                <div className="flex flex-wrap items-center gap-2">
                  <div
                    className={`p-1.5 rounded-lg ${
                      adjustmentDirection === 'DEPOSIT'
                        ? 'bg-emerald-600 text-white'
                        : 'bg-slate-100 text-slate-600'
                    }`}
                  >
                    <ArrowDownLeft className="h-4 w-4" />
                  </div>
                  <div>
                    <span className="font-bold text-xs text-slate-900 block">
                      Money In / Deposit (DEBIT)
                    </span>
                    <span className="text-[10px] text-emerald-700 font-semibold block">
                      + Dr Bank 1010 (Inflow)
                    </span>
                  </div>
                </div>
                <p className="text-[10px] text-slate-500 mt-1.5 leading-normal">
                  Adds to Inflow (Dr). E.g. Customer direct wire, bank interest
                  income.
                </p>
              </button>

              {/* Credit / Outflow Option */}
              <button
                type="button"
                onClick={() => {
                  setAdjustmentDirection('PAYMENT');
                  if (
                    adjustmentType === 'DIRECT_DEPOSIT' ||
                    adjustmentType === 'INTEREST'
                  ) {
                    setAdjustmentType('FEE');
                    setOffsetAccountId('');
                  }
                }}
                className={`p-3 rounded-xl border text-left transition-all ${
                  adjustmentDirection === 'PAYMENT'
                    ? 'bg-amber-50 border-amber-400 ring-2 ring-amber-500/20 shadow-xs'
                    : 'bg-white border-slate-200 hover:bg-slate-50 opacity-70 hover:opacity-100'
                }`}
              >
                <div className="flex flex-wrap items-center gap-2">
                  <div
                    className={`p-1.5 rounded-lg ${
                      adjustmentDirection === 'PAYMENT'
                        ? 'bg-amber-600 text-white'
                        : 'bg-slate-100 text-slate-600'
                    }`}
                  >
                    <ArrowUpRight className="h-4 w-4" />
                  </div>
                  <div>
                    <span className="font-bold text-xs text-slate-900 block">
                      Money Out / Payment (CREDIT)
                    </span>
                    <span className="text-[10px] text-amber-700 font-semibold block">
                      - Cr Bank 1010 (Outflow)
                    </span>
                  </div>
                </div>
                <p className="text-[10px] text-slate-500 mt-1.5 leading-normal">
                  Adds to Outflow (Cr). E.g. Bank charges, standing orders,
                  direct debit.
                </p>
              </button>
            </div>
          </div>

          {/* Adjustment / Statement Transaction Type */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Statement Entry Type <span className="text-rose-500">*</span>
              </label>
              <Select
                value={adjustmentType}
                onChange={(e) => {
                  const val = e.target.value as any;
                  setAdjustmentType(val);
                  setOffsetAccountId('');
                  if (val === 'FEE' || val === 'DIRECT_PAYMENT') {
                    setAdjustmentDirection('PAYMENT');
                  } else {
                    setAdjustmentDirection('DEPOSIT');
                  }
                }}
                className="h-9 text-xs"
              >
                <option value="FEE">
                  Bank Fee / Charge (Money Out - Expense)
                </option>
                <option value="DIRECT_PAYMENT">
                  Direct Debit / Standing Order / Tax (Money Out)
                </option>
                <option value="DIRECT_DEPOSIT">
                  Direct Customer Wire / Deposit (Money In)
                </option>
                <option value="INTEREST">
                  Interest Earned (Money In - Revenue)
                </option>
              </Select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Amount (LKR) <span className="text-rose-500">*</span>
              </label>
              <CurrencyInput
                value={adjustmentAmount}
                onChange={(val) => setAdjustmentAmount(val)}
                placeholder="0.00"
              />
            </div>
          </div>

          {/* Offsetting GL Account Selector */}
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              {adjustmentType === 'FEE' || adjustmentType === 'DIRECT_PAYMENT'
                ? 'Offsetting Expense / Payable Account'
                : 'Offsetting Income / Customer Account'}
            </label>
            <Select
              value={offsetAccountId || 'choose-offset-account'}
              placeholder="Select an offset account"
              onChange={(e) => setOffsetAccountId(e.target.value)}
              className="h-9 text-xs"
            >
              <option value="choose-offset-account" disabled>Select an offset account</option>
              {offsetAccounts.map((account) => (
                <option key={account.id} value={account.id}>
                  {account.code} - {account.name} ({account.accountClass})
                </option>
              ))}
            </Select>
          </div>

          {/* Description */}
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Description / Bank Narration Memo
            </label>
            <Input
              value={adjustmentDescription}
              onChange={(e) => setAdjustmentDescription(e.target.value)}
              placeholder="e.g. Monthly corporate account maintenance fee"
              className="h-9 text-xs"
            />
          </div>
        </div>

        <DialogFooter className="flex flex-wrap items-center justify-between sm:justify-between w-full">
          <Button
            variant="outline"
            size="sm"
            onClick={() => setIsAdjustmentModalOpen(false)}
          >
            Cancel
          </Button>
          <div className="flex flex-wrap items-center gap-2">
            {validOffset && <DoubleEntryHoverBadge
              lines={
                adjustmentType === 'FEE' || adjustmentType === 'DIRECT_PAYMENT'
                  ? [
                      {
                        accountCode:
                          accounts.find((a) => a.id === offsetAccountId)
                            ?.code || '6030',
                        accountName:
                          accounts.find((a) => a.id === offsetAccountId)
                            ?.name || 'Offsetting Expense Account',
                        type: 'DEBIT',
                        amount: adjustmentAmount || 0,
                      },
                      {
                        accountCode: selectedBankAccount?.code || '1010',
                        accountName:
                          selectedBankAccount?.name || 'Bank Account',
                        type: 'CREDIT',
                        amount: adjustmentAmount || 0,
                      },
                    ]
                  : [
                      {
                        accountCode: selectedBankAccount?.code || '1010',
                        accountName:
                          selectedBankAccount?.name || 'Bank Account',
                        type: 'DEBIT',
                        amount: adjustmentAmount || 0,
                      },
                      {
                        accountCode:
                          accounts.find((a) => a.id === offsetAccountId)
                            ?.code || '4010',
                        accountName:
                          accounts.find((a) => a.id === offsetAccountId)
                            ?.name || 'Offsetting Income Account',
                        type: 'CREDIT',
                        amount: adjustmentAmount || 0,
                      },
                    ]
              }
              title="Adjustment Double-Entry GL Impact"
            />}
            <Button
              size="sm"
              onClick={handleSaveAdjustment}
              disabled={
                adjustmentAmount <= 0 ||
                adjustmentDescription.trim().length < 3 ||
                !validOffset ||
                busy ||
                !workspace.data
              }
              className="bg-primary hover:bg-primary-hover text-white font-semibold"
            >
              {submittingAdjustment
                ? 'Posting...'
                : 'Post and mark on statement'}
            </Button>
          </div>
        </DialogFooter>
      </Dialog>

      <Dialog
        open={Boolean(adjustmentToReverse)}
        onOpenChange={(open) => {
          if (!open && !reverseAdjustmentMutation.isPending) setAdjustmentToReverse(null);
        }}
      >
        <DialogHeader>
          <DialogTitle>Reverse bank adjustment {adjustmentToReverse?.reference}?</DialogTitle>
          <DialogDescription>
            This posts a linked reversal on the original journal date and removes the adjustment from statement matching.
          </DialogDescription>
        </DialogHeader>
        <label className="grid gap-2 text-sm font-medium">
          Reason for reversal
          <Input
            value={reversalReason}
            onChange={(event) => setReversalReason(event.target.value)}
            maxLength={255}
            disabled={busy}
          />
        </label>
        <DialogFooter>
          <Button variant="outline" disabled={busy} onClick={() => setAdjustmentToReverse(null)}>
            Cancel
          </Button>
          <Button variant="destructive" disabled={busy || reversalReason.trim().length < 5} onClick={handleReverseAdjustment}>
            {reverseAdjustmentMutation.isPending ? 'Reversing…' : 'Confirm reversal'}
          </Button>
        </DialogFooter>
      </Dialog>

      {/* Prior Reconciliations Audit History Modal */}
      <Dialog
        open={isHistoryModalOpen}
        onOpenChange={(open) => !open && setIsHistoryModalOpen(false)}
      >
        <DialogHeader>
          <DialogTitle>Reconciliation Audit History</DialogTitle>
          <DialogDescription>
            Historical record of reconciled periods for{' '}
            {selectedBankAccount?.name} ({selectedBankAccount?.code}).
          </DialogDescription>
        </DialogHeader>

        <div className="py-2 space-y-3 text-xs max-h-[450px] overflow-y-auto">
          {reconciliationHistory.length === 0 && !history.isError && !history.isFetching ? (
            <FinanceEmptyState title="No completed reconciliations" compact>Reconciled periods for this bank account will appear here.</FinanceEmptyState>
          ) : reconciliationHistory.length === 0 ? (
            <p
              className="text-slate-500 py-6 text-center"
              role={history.isError ? 'alert' : 'status'}
            >
              {history.isError
                ? extractErrorMessage(history.error)
                : 'Loading history…'}
            </p>
          ) : (
            <div className="overflow-x-auto rounded-md border border-slate-200 w-full">
              <table className="w-full min-w-[600px] text-left text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 text-[10.5px] uppercase font-bold text-slate-600">
                  <tr>
                    <th className="px-3 py-2">Period Cut-off</th>
                    <th className="px-3 py-2 text-right">Ending Bal</th>
                    <th className="px-3 py-2 text-center">Cleared</th>
                    <th className="px-3 py-2">Reconciled By</th>
                    <th className="px-3 py-2 text-center">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {reconciliationHistory.map((h) => (
                    <tr key={h.id} className="hover:bg-slate-50">
                      <td className="px-3 py-2 font-mono font-semibold text-slate-800">
                        {formatDate(h.statementEndingDate)}
                      </td>
                      <td className="px-3 py-2 text-right font-mono font-bold tabular-nums text-slate-900">
                        {formatCurrency(Number(h.statementEndingBalance))}
                      </td>
                      <td className="px-3 py-2 text-center font-mono text-slate-600">
                        {h.clearedCount}
                      </td>
                      <td
                        className="px-3 py-2 text-slate-600 truncate max-w-[150px]"
                        title={h.reconciledBy ?? undefined}
                      >
                        {h.reconciledBy}
                      </td>
                      <td className="px-3 py-2 text-center">
                        <Badge
                          variant="outline"
                          className={h.status === 'RECONCILED' ? 'bg-emerald-50 text-emerald-700 border-emerald-200 text-[10px]' : 'bg-amber-50 text-amber-800 border-amber-200 text-[10px]'}
                        >
                          {h.status.replace(/_/g, ' ')}
                        </Badge>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <DialogFooter>
          <Button
            variant="outline"
            size="sm"
            onClick={() => setIsHistoryModalOpen(false)}
          >
            Close
          </Button>
        </DialogFooter>
      </Dialog>
    </div>
  );
}
