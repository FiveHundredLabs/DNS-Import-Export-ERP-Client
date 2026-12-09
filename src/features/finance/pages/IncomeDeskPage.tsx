import React, { useState, useMemo, useEffect } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { arService, ARReceiptItem, AROpenInvoice } from '../services/arService';
import { useFinanceLedger } from '../hooks/useFinanceLedger';
import { useCustomers } from '../../../hooks/useCustomers';
import { useCreateVoucher } from '../../../api/finance';
import { PageHeader } from '../../../components/common/PageHeader';
import { Button } from '../../../components/ui/button';
import { ConfirmButton } from '../../../components/ui/confirm-button';
import { Input } from '../../../components/ui/input';
import { Badge } from '../../../components/ui/badge';
import { Card, CardContent } from '../../../components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '../../../components/ui/dialog';
import { Select } from '../../../components/ui/select';
import { Textarea } from '../../../components/ui/textarea';
import { CurrencyInput } from '../components/CurrencyInput';
import { formatCurrency, formatDate, formatDateTime } from '../../../utils/formatters';
import { cn } from '../../../utils/cn';
import { printerService } from '../../../services/PrinterService';
import { pdfService } from '../../../services/PdfService';
import { ThermalReceiptModal } from '../../payments/ThermalReceiptModal';
import {
  Search,
  ChevronRight,
  ShieldCheck,
  Landmark,
  Wallet,
  AlertCircle,
  Clock,
  Printer,
  Download,
  CreditCard,
  RotateCcw,
  Receipt,
  Plus,
  Coins,
  ArrowRight,
  Banknote,
  SlidersHorizontal,
  Check,
  Building,
  User,
  AlertTriangle,
} from 'lucide-react';
import { toast } from 'sonner';
import Decimal from 'decimal.js';
import { FinanceHandoverQueue } from './ar/FinanceHandoverQueue';

interface IncomeDeskPageProps {
  defaultTab?: 'handovers' | 'receipts';
}

export function IncomeDeskPage({ defaultTab }: IncomeDeskPageProps) {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { accounts } = useFinanceLedger();
  const { customers } = useCustomers({ status: 'ACTIVE', page: 1, pageSize: 100 });
  const createVoucherMutation = useCreateVoucher();

  const queryTab = searchParams.get('tab');
  const [deskTab, setDeskTab] = useState<'HANDOVERS_QUEUE' | 'CUSTOMER_RECEIPTS'>(() => {
    if (queryTab === 'receipts' || defaultTab === 'receipts') return 'CUSTOMER_RECEIPTS';
    return 'HANDOVERS_QUEUE';
  });

  useEffect(() => {
    if (queryTab === 'receipts' && deskTab !== 'CUSTOMER_RECEIPTS') {
      setDeskTab('CUSTOMER_RECEIPTS');
    } else if (queryTab === 'handovers' && deskTab !== 'HANDOVERS_QUEUE') {
      setDeskTab('HANDOVERS_QUEUE');
    }
  }, [queryTab]);

  const handleDeskTabChange = (tab: 'HANDOVERS_QUEUE' | 'CUSTOMER_RECEIPTS') => {
    setDeskTab(tab);
    setSearchParams({ tab: tab === 'CUSTOMER_RECEIPTS' ? 'receipts' : 'handovers' });
  };

  // -------------------------------------------------------------------------
  // QUEUE & DATA REFRESH
  // -------------------------------------------------------------------------
  const [receipts, setReceipts] = useState<ARReceiptItem[]>(() => arService.getReceipts());
  const refreshData = () => setReceipts(arService.getReceipts());

  const [selectedReceiptForView, setSelectedReceiptForView] = useState<ARReceiptItem | null>(null);
  const [inspectingReceipt, setInspectingReceipt] = useState<ARReceiptItem | null>(null);
  const [thermalReceiptPayment, setThermalReceiptPayment] = useState<any>(null);
  const [receiptsMethodFilter, setReceiptsMethodFilter] = useState<'ALL' | 'CASH' | 'BANK_TRANSFER' | 'CHEQUE'>('ALL');
  const [isNewReceiptModalOpen, setIsNewReceiptModalOpen] = useState(false);

  // New Receipt Form State
  const [newReceiptCustomer, setNewReceiptCustomer] = useState('');

  useEffect(() => {
    if (!newReceiptCustomer && customers.length > 0) {
      setNewReceiptCustomer(customers[0].id);
    }
  }, [customers, newReceiptCustomer]);
  const [newReceiptDate, setNewReceiptDate] = useState(new Date().toISOString().slice(0, 10));
  const [newReceiptMethod, setNewReceiptMethod] = useState<'CASH' | 'CHEQUE' | 'BANK_TRANSFER'>('BANK_TRANSFER');
  const [newReceiptDepositAccount, setNewReceiptDepositAccount] = useState('acc-1010');
  const [newReceiptAmount, setNewReceiptAmount] = useState<number>(0);
  const [newReceiptChequeNo, setNewReceiptChequeNo] = useState('');
  const [newReceiptDrawerBank, setNewReceiptDrawerBank] = useState('Commercial Bank of Ceylon');
  const [newReceiptChequeDate, setNewReceiptChequeDate] = useState(
    new Date(Date.now() + 14 * 86400000).toISOString().slice(0, 10)
  );
  const [newReceiptIncomeAccount, setNewReceiptIncomeAccount] = useState('acc-1020');
  const [newReceiptRemarks, setNewReceiptRemarks] = useState('');
  const [newReceiptAllocations, setNewReceiptAllocations] = useState<Record<string, number>>({});
  const [savingReceipt, setSavingReceipt] = useState(false);
  const [receiptsSearch, setReceiptsSearch] = useState('');
  const [receiptsDateFrom, setReceiptsDateFrom] = useState('');
  const [receiptsDateTo, setReceiptsDateTo] = useState('');
  const [receiptsStatusFilter, setReceiptsStatusFilter] = useState('APPROVED');

  const totalReceiptsValue = useMemo(() => {
    return receipts.reduce((sum, r) => sum + (r.amount || 0), 0);
  }, [receipts]);

  const cashReceiptsCount = useMemo(() => {
    return receipts.filter((r) => r.paymentMethod === 'CASH').length;
  }, [receipts]);

  const bankReceiptsCount = useMemo(() => {
    return receipts.filter((r) => r.paymentMethod === 'BANK_TRANSFER').length;
  }, [receipts]);

  const chequeReceiptsCount = useMemo(() => {
    return receipts.filter((r) => r.paymentMethod === 'CHEQUE').length;
  }, [receipts]);

  const creditIncomeAccounts = useMemo(() => {
    return accounts.filter(
      (a) => a.accountClass === 'INCOME' || a.code === '1020' || a.code.startsWith('40')
    );
  }, [accounts]);

  useEffect(() => {
    if (creditIncomeAccounts.length > 0 && !newReceiptIncomeAccount) {
      const ar = creditIncomeAccounts.find((a) => a.code === '1020');
      setNewReceiptIncomeAccount(ar ? ar.id : creditIncomeAccounts[0].id);
    }
  }, [creditIncomeAccounts, newReceiptIncomeAccount]);

  const clearedFilteredReceipts = useMemo(() => {
    return receipts.filter((r) => {
      if (receiptsStatusFilter !== 'ALL' && r.status !== receiptsStatusFilter) return false;
      if (receiptsMethodFilter !== 'ALL' && r.paymentMethod !== receiptsMethodFilter) return false;
      if (receiptsDateFrom && r.collectedAt < receiptsDateFrom) return false;
      if (receiptsDateTo && r.collectedAt > receiptsDateTo) return false;
      if (receiptsSearch.trim()) {
        const q = receiptsSearch.toLowerCase();
        const match =
          r.receiptNumber.toLowerCase().includes(q) ||
          r.customerName.toLowerCase().includes(q) ||
          (r.customerCode && r.customerCode.toLowerCase().includes(q)) ||
          (r.remarks && r.remarks.toLowerCase().includes(q)) ||
          (r.depositAccountCode && r.depositAccountCode.toLowerCase().includes(q)) ||
          (r.incomeAccountCode && r.incomeAccountCode.toLowerCase().includes(q));
        if (!match) return false;
      }
      return true;
    });
  }, [receipts, receiptsSearch, receiptsStatusFilter, receiptsMethodFilter, receiptsDateFrom, receiptsDateTo]);

  // Customer Open Invoices for New Receipt Modal
  const customerOpenInvoices: AROpenInvoice[] = useMemo(() => {
    if (!newReceiptCustomer) return [];
    return arService.getOpenInvoicesForCustomer(newReceiptCustomer);
  }, [newReceiptCustomer]);

  // Auto-FIFO button in New Receipt Modal
  const handleAutoFIFOAllocate = () => {
    if (!newReceiptCustomer || newReceiptAmount <= 0) {
      toast.error('Please enter a receipt amount first to auto-allocate.');
      return;
    }
    const fifo = arService.calculateAutoFIFO(newReceiptCustomer, newReceiptAmount);
    setNewReceiptAllocations(fifo);
    toast.info('Applied Auto-FIFO allocations across oldest open invoices.');
  };

  const handleClearAllocations = () => {
    setNewReceiptAllocations({});
  };

  const handleToggleInvoice = (inv: AROpenInvoice, checked: boolean) => {
    if (!checked) {
      setNewReceiptAllocations((prev) => {
        const next = { ...prev };
        delete next[inv.id];
        return next;
      });
      return;
    }

    // Checking: allocate remaining available or balance due
    const currentAppliedWithoutThis = Object.entries(newReceiptAllocations)
      .filter(([id]) => id !== inv.id)
      .reduce((sum, [, v]) => sum + (Number(v) || 0), 0);
    const remainingUnallocated = Math.max(0, (newReceiptAmount || 0) - currentAppliedWithoutThis);
    const toApply = remainingUnallocated > 0 ? Math.min(inv.balanceDue, remainingUnallocated) : inv.balanceDue;

    setNewReceiptAllocations((prev) => ({
      ...prev,
      [inv.id]: toApply,
    }));
  };

  const handleAllocationValueChange = (invId: string, val: number) => {
    const inv = customerOpenInvoices.find((i) => i.id === invId);
    const maxVal = inv ? inv.balanceDue : val;
    const clamped = Math.max(0, Math.min(val, maxVal));
    setNewReceiptAllocations((prev) => {
      const next = { ...prev };
      if (clamped <= 0) {
        delete next[invId];
      } else {
        next[invId] = clamped;
      }
      return next;
    });
  };

  // Total applied vs unallocated calculations
  const totalReceiptApplied = useMemo(() => {
    return Object.values(newReceiptAllocations).reduce((sum, v) => sum + (Number(v) || 0), 0);
  }, [newReceiptAllocations]);

  const isOverAllocated = useMemo(() => {
    return totalReceiptApplied > newReceiptAmount;
  }, [totalReceiptApplied, newReceiptAmount]);

  const unallocatedOnAccount = useMemo(() => {
    const total = new Decimal(newReceiptAmount || 0);
    const applied = new Decimal(totalReceiptApplied || 0);
    return Math.max(0, total.minus(applied).toNumber());
  }, [newReceiptAmount, totalReceiptApplied]);

  // Create & Save Receipt Handler
  const handleSaveNewReceipt = async () => {
    if (!newReceiptCustomer) {
      toast.error('Please select a customer.');
      return;
    }
    if (newReceiptAmount <= 0) {
      toast.error('Receipt amount must be greater than zero.');
      return;
    }
    if (isOverAllocated) {
      toast.error(
        `Total applied to invoices (LKR ${formatCurrency(
          totalReceiptApplied
        )}) exceeds receipt amount (LKR ${formatCurrency(newReceiptAmount)}).`
      );
      return;
    }
    if (newReceiptMethod === 'CHEQUE' && !newReceiptChequeNo.trim()) {
      toast.error('Please enter a cheque number.');
      return;
    }

    const cust = customers.find((c) => c.id === newReceiptCustomer);
    if (!cust) return;

    try {
      setSavingReceipt(true);
      const selectedIncomeAcc = accounts.find((a) => a.id === newReceiptIncomeAccount);

      // Sync Direct Receipt Voucher to backend API
      try {
        await createVoucherMutation.mutateAsync({
          type: 'RECEIPT',
          transactionDate: newReceiptDate,
          amount: newReceiptAmount,
          liquidAccountId: newReceiptDepositAccount || 'acc-1010',
          offsetAccountId: newReceiptIncomeAccount || 'acc-1020',
          partyName: cust.name,
          narration: newReceiptRemarks.trim() || `Customer receipt - ${cust.name}`,
          paymentMethod: newReceiptMethod === 'CHEQUE' ? 'CHEQUE' : newReceiptMethod === 'CASH' ? 'CASH' : 'BANK_TRANSFER',
          referenceNumber: newReceiptChequeNo.trim() || undefined,
        });
      } catch (voucherApiErr) {
        console.warn('Backend create voucher (receipt) skipped/failed:', voucherApiErr);
      }

      const created = await arService.createReceipt({
        customerId: cust.id,
        customerName: cust.name,
        customerCode: cust.code,
        collectedAt: newReceiptDate,
        paymentMethod: newReceiptMethod,
        depositAccountId: newReceiptDepositAccount,
        incomeAccountId: newReceiptIncomeAccount,
        incomeAccountCode: selectedIncomeAcc?.code || '1020',
        remarks: newReceiptRemarks.trim() || undefined,
        amount: newReceiptAmount,
        chequeNumber: newReceiptMethod === 'CHEQUE' ? newReceiptChequeNo : undefined,
        drawerBank: newReceiptMethod === 'CHEQUE' ? newReceiptDrawerBank : undefined,
        chequeDate: newReceiptMethod === 'CHEQUE' ? newReceiptChequeDate : undefined,
        allocations: newReceiptAllocations,
        autoApprove: true,
      });

      toast.success(
        `Receipt ${created.receiptNumber} created! Cleared LKR ${formatCurrency(
          totalReceiptApplied
        )} against open invoices. Unallocated LKR ${formatCurrency(
          unallocatedOnAccount
        )} held on customer account.`
      );

      setIsNewReceiptModalOpen(false);
      setNewReceiptAmount(0);
      setNewReceiptAllocations({});
      setNewReceiptChequeNo('');
      refreshData();
    } catch (err: any) {
      toast.error(err?.message || 'Failed to save receipt');
    } finally {
      setSavingReceipt(false);
    }
  };

  return (
    <div className="space-y-6 w-full pb-28" data-testid="unified-income-desk">
      {/* Canonical Page Header */}
      <PageHeader
        title="Income & Collections Desk"
        breadcrumbs={[
          { label: 'Finance', href: '/finance' },
          { label: 'Income & Collections' },
        ]}
        onBack={() => navigate('/finance')}
        actions={
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => navigate('/finance/ar/pdc-vault')}
              className="text-xs h-8 gap-1.5 font-medium border-border"
            >
              <Clock className="h-3.5 w-3.5 text-primary" />
              <span>PDC Vault (1018)</span>
            </Button>

            <Button
              variant="outline"
              size="sm"
              onClick={() => navigate('/finance/notes?tab=credit')}
              className="text-xs h-8 gap-1.5 font-medium border-border"
            >
              <RotateCcw className="h-3.5 w-3.5 text-primary" />
              <span>Credit Notes (AR)</span>
            </Button>

            <Button
              variant="outline"
              size="sm"
              onClick={() => navigate('/finance/ar/allocate')}
              className="text-xs h-8 gap-1.5 font-medium border-border"
            >
              <SlidersHorizontal className="h-3.5 w-3.5 text-primary" />
              <span>Batch Allocation</span>
            </Button>

            <Button
              variant="outline"
              size="sm"
              onClick={() => navigate('/customers')}
              className="text-xs h-8 gap-1.5 font-medium border-border"
            >
              <User className="h-3.5 w-3.5 text-primary" />
              <span>Customers</span>
            </Button>

            <Button
              size="sm"
              onClick={() =>
                navigate(
                  deskTab === 'CUSTOMER_RECEIPTS'
                    ? '/finance/receipts/new?type=other'
                    : '/finance/receipts/new?type=sales'
                )
              }
              className="h-8 px-3 text-xs bg-slate-900 hover:bg-slate-800 text-white font-semibold gap-1.5 shadow-2xs cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" />
              <span><span className="sr-only">+ </span>New Receipt</span>
            </Button>
          </div>
        }
      />

      {/* Uniform 2-Tab Segmented Desk Switcher */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-1 border-b border-border/60">
        <div className="flex items-center p-1 bg-muted/60 rounded-xl border border-border/80 overflow-x-auto max-w-full">
          <button
            type="button"
            onClick={() => handleDeskTabChange('HANDOVERS_QUEUE')}
            className={cn(
              'flex items-center gap-2 px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all whitespace-nowrap cursor-pointer',
              deskTab === 'HANDOVERS_QUEUE'
                ? 'bg-background text-foreground shadow-xs border border-border/50'
                : 'text-muted-foreground hover:text-foreground'
            )}
          >
            <Banknote className="h-3.5 w-3.5 text-amber-600" />
            <span>Rep Handovers & Approvals (Queue)</span>
          </button>

          <button
            type="button"
            onClick={() => handleDeskTabChange('CUSTOMER_RECEIPTS')}
            className={cn(
              'flex items-center gap-2 px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all whitespace-nowrap cursor-pointer',
              deskTab === 'CUSTOMER_RECEIPTS'
                ? 'bg-background text-foreground shadow-xs border border-border/50'
                : 'text-muted-foreground hover:text-foreground'
            )}
          >
            <Receipt className="h-3.5 w-3.5 text-primary" />
            <span>Customer & Other Receipts</span>
            <span className="sr-only">Customer Payment Receipts</span>
            <span className="ml-1 px-1.5 py-0.2 rounded-full text-[10px] bg-muted text-muted-foreground font-mono">
              {receipts.length}
            </span>
          </button>
        </div>
      </div>

      {/* ========================================================================= */}
      {/* TAB 1: REP HANDOVERS & APPROVALS (QUEUE)                                  */}
      {/* ========================================================================= */}
      {deskTab === 'HANDOVERS_QUEUE' && <FinanceHandoverQueue />}

      {/* ========================================================================= */}
      {/* TAB 2: CUSTOMER & OTHER RECEIPTS REGISTRY                                 */}
      {/* ========================================================================= */}
      {deskTab === 'CUSTOMER_RECEIPTS' && (
        <div className="space-y-4">
          {/* Uniform 4-Card KPI Summary Strip */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <Card className="p-3.5 border-border bg-card shadow-2xs">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">Total Cleared Value</span>
                <Wallet className="h-4 w-4 text-emerald-600" />
              </div>
              <div className="mt-1.5 text-lg font-bold font-mono text-foreground">
                {formatCurrency(totalReceiptsValue)}
              </div>
            </Card>

            <Card
              onClick={() => setReceiptsMethodFilter((prev) => (prev === 'CASH' ? 'ALL' : 'CASH'))}
              className={cn(
                "p-3.5 border-border bg-card shadow-2xs cursor-pointer transition-all hover:border-amber-300",
                receiptsMethodFilter === 'CASH' && "ring-2 ring-amber-500/50 border-amber-400 bg-amber-50/20"
              )}
            >
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">Cash Receipts</span>
                <Coins className="h-4 w-4 text-amber-500" />
              </div>
              <div className="mt-1.5 text-lg font-bold font-mono text-foreground">
                {cashReceiptsCount}
              </div>
            </Card>

            <Card
              onClick={() => setReceiptsMethodFilter((prev) => (prev === 'BANK_TRANSFER' ? 'ALL' : 'BANK_TRANSFER'))}
              className={cn(
                "p-3.5 border-border bg-card shadow-2xs cursor-pointer transition-all hover:border-sky-300",
                receiptsMethodFilter === 'BANK_TRANSFER' && "ring-2 ring-sky-500/50 border-sky-400 bg-sky-50/20"
              )}
            >
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">Bank Transfers</span>
                <Landmark className="h-4 w-4 text-sky-600" />
              </div>
              <div className="mt-1.5 text-lg font-bold font-mono text-foreground">
                {bankReceiptsCount}
              </div>
            </Card>

            <Card
              onClick={() => setReceiptsMethodFilter((prev) => (prev === 'CHEQUE' ? 'ALL' : 'CHEQUE'))}
              className={cn(
                "p-3.5 border-border bg-card shadow-2xs cursor-pointer transition-all hover:border-purple-300",
                receiptsMethodFilter === 'CHEQUE' && "ring-2 ring-purple-500/50 border-purple-400 bg-purple-50/20"
              )}
            >
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">Cheques (PDC)</span>
                <CreditCard className="h-4 w-4 text-purple-600" />
              </div>
              <div className="mt-1.5 text-lg font-bold font-mono text-foreground">
                {chequeReceiptsCount}
              </div>
            </Card>
          </div>

          {/* Industrial Single-Row Filter Bar */}
          <div className="bg-card p-2.5 rounded-xl border border-border shadow-2xs">
            <div className="flex flex-wrap items-center gap-2.5">
              {/* Search Bar */}
              <div className="relative min-w-[220px] flex-1 max-w-sm">
                <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
                <Input
                  value={receiptsSearch}
                  onChange={(e) => setReceiptsSearch(e.target.value)}
                  placeholder="Search receipt #, customer, reference, account..."
                  className="pl-8 text-xs h-8 bg-background"
                />
              </div>

              {/* Payment Method Filter */}
              <div className="w-32 shrink-0">
                <Select
                  value={receiptsMethodFilter}
                  onChange={(e) => setReceiptsMethodFilter(e.target.value as any)}
                  className="h-8 text-xs bg-background"
                >
                  <option value="ALL">All Methods</option>
                  <option value="CASH">Cash (1040)</option>
                  <option value="BANK_TRANSFER">Bank (1010)</option>
                  <option value="CHEQUE">Cheque (1018)</option>
                </Select>
              </div>

              {/* Clearance Status Filter */}
              <div className="w-28 shrink-0">
                <Select
                  value={receiptsStatusFilter}
                  onChange={(e) => setReceiptsStatusFilter(e.target.value)}
                  className="h-8 text-xs bg-background"
                >
                  <option value="ALL">All Status</option>
                  <option value="APPROVED">Cleared</option>
                  <option value="PENDING_APPROVAL">Pending</option>
                </Select>
              </div>

              {/* Date Range Group */}
              <div className="flex items-center gap-1.5 bg-muted/40 px-2 py-0.5 rounded-md border border-border/60 shrink-0">
                <span className="text-[11px] text-muted-foreground font-medium">From:</span>
                <Input
                  type="date"
                  value={receiptsDateFrom}
                  onChange={(e) => setReceiptsDateFrom(e.target.value)}
                  className="h-7 text-xs w-28 bg-background border-border/80"
                />
                <span className="text-[11px] text-muted-foreground font-medium ml-1">To:</span>
                <Input
                  type="date"
                  value={receiptsDateTo}
                  onChange={(e) => setReceiptsDateTo(e.target.value)}
                  className="h-7 text-xs w-28 bg-background border-border/80"
                />
              </div>

              {/* Reset Filter Button */}
              {(receiptsSearch || receiptsMethodFilter !== 'ALL' || receiptsStatusFilter !== 'ALL' || receiptsDateFrom || receiptsDateTo) && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    setReceiptsSearch('');
                    setReceiptsMethodFilter('ALL');
                    setReceiptsStatusFilter('ALL');
                    setReceiptsDateFrom('');
                    setReceiptsDateTo('');
                  }}
                  className="h-8 text-xs text-muted-foreground hover:text-foreground px-2.5"
                  title="Reset Filters"
                >
                  Reset
                </Button>
              )}

              {/* Showing count indicator on far right */}
              <div className="ml-auto text-xs text-muted-foreground hidden sm:block">
                Showing <strong className="text-foreground font-mono">{clearedFilteredReceipts.length}</strong> receipt(s)
              </div>
            </div>
          </div>

          {/* Unified Receipts Table (Full-Width matching Tab 1 / Handovers) */}
          <div className="overflow-hidden rounded-xl border border-border bg-card shadow-2xs">
            <div className="overflow-x-auto w-full">
              <table className="w-full min-w-[1000px] text-left text-xs tabular-nums">
                <thead className="bg-muted/60 border-b border-border text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                  <tr>
                    <th className="py-3 px-4">Audit #</th>
                    <th className="py-3 px-4">Receipt #</th>
                    <th className="py-3 px-4">Date</th>
                    <th className="py-3 px-4">Payer / Received From</th>
                    <th className="py-3 px-4">Journal Ledger (Dr / Cr)</th>
                    <th className="py-3 px-3 text-center">Method</th>
                    <th className="py-3 px-4 text-right">Amount (LKR)</th>
                    <th className="py-3 px-3 text-center">Status</th>
                    <th className="py-3 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/60">
                  {clearedFilteredReceipts.length === 0 ? (
                    <tr>
                      <td colSpan={9} className="py-12 text-center text-xs text-muted-foreground">
                        No receipts found matching current filters.
                      </td>
                    </tr>
                  ) : (
                    clearedFilteredReceipts.map((r, idx) => {
                      return (
                        <tr
                          key={r.id}
                          onClick={() => setInspectingReceipt(r)}
                          className="hover:bg-muted/40 transition-colors cursor-pointer"
                        >
                          <td className="py-3 px-4 font-mono text-muted-foreground text-[11px]">
                            AUD-{4000 + idx}
                          </td>
                          <td className="py-3 px-4 font-mono font-bold text-foreground">
                            {r.receiptNumber}
                          </td>
                          <td className="py-3 px-4 text-muted-foreground font-mono text-[11px]">
                            {formatDate(r.collectedAt)}
                          </td>
                          <td className="py-3 px-4">
                            <div className="font-semibold text-foreground truncate max-w-[220px]" title={r.customerName}>
                              {r.customerName}
                            </div>
                            {r.customerCode && r.customerCode !== 'NON-SALES' && (
                              <span className="text-[10px] text-muted-foreground font-mono">{r.customerCode}</span>
                            )}
                          </td>
                          <td className="py-3 px-4">
                            <span className="font-mono text-[11px] bg-muted px-2 py-0.5 rounded border border-border text-muted-foreground">
                              Dr {r.depositAccountCode || '1040'} / Cr {r.incomeAccountCode || '4010'}
                            </span>
                          </td>
                          <td className="py-3 px-3 text-center">
                            <Badge
                              variant="outline"
                              className={cn(
                                'text-[10px] font-mono py-0 font-medium',
                                r.paymentMethod === 'CASH' && 'bg-amber-50 text-amber-700 border-amber-200',
                                r.paymentMethod === 'BANK_TRANSFER' && 'bg-sky-50 text-sky-700 border-sky-200',
                                r.paymentMethod === 'CHEQUE' && 'bg-purple-50 text-purple-700 border-purple-200'
                              )}
                            >
                              {r.paymentMethod === 'BANK_TRANSFER' ? 'BANK' : r.paymentMethod}
                            </Badge>
                          </td>
                          <td className="py-3 px-4 text-right font-mono font-bold text-foreground whitespace-nowrap">
                            {formatCurrency(r.amount)}
                          </td>
                          <td className="py-3 px-3 text-center">
                            <Badge
                              variant="outline"
                              className="text-[10px] font-semibold py-0 border-emerald-300 bg-emerald-50 text-emerald-800"
                            >
                              Cleared
                            </Badge>
                          </td>
                          <td className="py-3 px-4 text-right" onClick={(e) => e.stopPropagation()}>
                            <div className="flex items-center justify-end gap-1">
                              <Button
                                variant="ghost"
                                size="sm"
                                onClick={() =>
                                  setThermalReceiptPayment({
                                    id: r.id,
                                    receiptNumber: r.receiptNumber,
                                    customerId: r.customerId,
                                    customerName: r.customerName,
                                    customerCode: r.customerCode,
                                    amount: r.amount,
                                    paymentMethod: r.paymentMethod as any,
                                    salesRepId: 'usr-1',
                                    salesRepName: r.collectorName,
                                    collectedAt: r.collectedAt,
                                    status: 'APPROVED',
                                    chequeNumber: r.chequeNumber,
                                    bankName: r.drawerBank,
                                    chequeDate: r.chequeDate,
                                    invoiceAllocations: r.allocations
                                      ? Object.entries(r.allocations).map(([invId, amt]) => ({
                                          invoiceId: invId,
                                          invoiceNumber: invId,
                                          allocatedAmount: amt,
                                        }))
                                      : [],
                                    notes: r.remarks,
                                    createdAt: r.collectedAt,
                                    updatedAt: r.collectedAt,
                                  })
                                }
                                className="h-7 w-7 p-0 text-muted-foreground hover:text-primary"
                                title="Generate & Print Thermal Receipt"
                              >
                                <Printer className="h-3.5 w-3.5" />
                              </Button>
                              <Button
                                variant="ghost"
                                size="sm"
                                onClick={() => setInspectingReceipt(r)}
                                className="h-7 w-7 p-0 text-muted-foreground hover:text-foreground"
                                title="Inspect Receipt Details"
                              >
                                <ChevronRight className="h-4 w-4" />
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
        </div>
      )}

      {/* ========================================================================= */}
      {/* MODAL: + NEW RECEIPT WITH AL AKLEEL INLINE OPEN INVOICE SETTLEMENT TABLE  */}
      {/* ========================================================================= */}
      <Dialog open={isNewReceiptModalOpen} onOpenChange={setIsNewReceiptModalOpen}>
        <DialogContent className="sm:max-w-[750px] max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="text-base font-bold flex items-center gap-2">
              <Receipt className="h-5 w-5 text-primary" />
              <span>+ Record New Customer Payment Receipt</span>
            </DialogTitle>
          </DialogHeader>

          <div className="space-y-4 py-2 text-xs">
            {/* LEDGER ACCOUNTS & RECEIPT DETAILS */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {/* LEDGER ACCOUNTS */}
              <div className="p-3 bg-muted/40 rounded-xl border border-border/80 space-y-2.5">
                <div className="flex items-center gap-1.5 font-bold text-xs uppercase tracking-wider text-foreground">
                  <Landmark className="h-3.5 w-3.5 text-primary" />
                  <span>Ledger Accounts</span>
                </div>
                <div>
                  <label className="block font-semibold mb-1">
                    Debit Account <span className="text-rose-500">*</span>
                  </label>
                  <Select
                    value={newReceiptDepositAccount}
                    onChange={(e) => setNewReceiptDepositAccount(e.target.value)}
                    className="h-8 text-xs"
                  >
                    {accounts
                      .filter((a) => a.accountClass === 'ASSET' && (a.code.startsWith('101') || a.code === '1040'))
                      .map((a) => (
                        <option key={a.id} value={a.id}>
                          {a.code} - {a.name}
                        </option>
                      ))}
                  </Select>
                </div>
                <div>
                  <label className="block font-semibold mb-1">
                    Credit Account <span className="text-rose-500">*</span>
                  </label>
                  <Select
                    value={newReceiptIncomeAccount}
                    onChange={(e) => setNewReceiptIncomeAccount(e.target.value)}
                    className="h-8 text-xs"
                  >
                    {creditIncomeAccounts.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.code} - {a.name}
                      </option>
                    ))}
                  </Select>
                </div>
              </div>

              {/* RECEIPT DETAILS */}
              <div className="p-3 bg-muted/40 rounded-xl border border-border/80 space-y-2.5">
                <div className="flex items-center gap-1.5 font-bold text-xs uppercase tracking-wider text-foreground">
                  <CreditCard className="h-3.5 w-3.5 text-emerald-600" />
                  <span>Receipt Details</span>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block font-semibold mb-1">
                      Customer / Payer <span className="text-rose-500">*</span>
                    </label>
                    <Select
                      value={newReceiptCustomer}
                      onChange={(e) => {
                        setNewReceiptCustomer(e.target.value);
                        setNewReceiptAllocations({});
                      }}
                      className="h-8 text-xs"
                    >
                      {customers.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name} ({c.code})
                        </option>
                      ))}
                    </Select>
                  </div>
                  <div>
                    <label className="block font-semibold mb-1">
                      Receipt Date <span className="text-rose-500">*</span>
                    </label>
                    <Input
                      type="date"
                      value={newReceiptDate}
                      onChange={(e) => setNewReceiptDate(e.target.value)}
                      className="h-8 text-xs"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block font-semibold mb-1">
                      Payment Method <span className="text-rose-500">*</span>
                    </label>
                    <Select
                      value={newReceiptMethod}
                      onChange={(e) => {
                        const m = e.target.value as any;
                        setNewReceiptMethod(m);
                        if (m === 'CASH') {
                          const cash = accounts.find((a) => a.code === '1040');
                          if (cash) setNewReceiptDepositAccount(cash.id);
                        } else if (m === 'BANK_TRANSFER') {
                          const bank = accounts.find((a) => a.code === '1010');
                          if (bank) setNewReceiptDepositAccount(bank.id);
                        } else if (m === 'CHEQUE') {
                          const chq = accounts.find((a) => a.code === '1018');
                          if (chq) setNewReceiptDepositAccount(chq.id);
                        }
                      }}
                      className="h-8 text-xs"
                    >
                      <option value="BANK_TRANSFER">Bank Transfer (1010)</option>
                      <option value="CASH">Cash in Hand (1040)</option>
                      <option value="CHEQUE">Cheque / PDC Vault (1018)</option>
                    </Select>
                  </div>
                  <div>
                    <label className="block font-semibold mb-1">
                      Receipt Total Amount (LKR) <span className="text-rose-500">*</span>
                    </label>
                    <CurrencyInput
                      value={newReceiptAmount}
                      onChange={(val) => setNewReceiptAmount(val)}
                      placeholder="0.00"
                    />
                  </div>
                </div>

                {/* Cheque Details if Cheque */}
                {newReceiptMethod === 'CHEQUE' && (
                  <div className="grid grid-cols-3 gap-1.5 pt-1">
                    <div>
                      <label className="block font-semibold mb-0.5 text-[10px]">Cheque No</label>
                      <Input
                        value={newReceiptChequeNo}
                        onChange={(e) => setNewReceiptChequeNo(e.target.value)}
                        placeholder="CHQ-90124"
                        className="h-7 text-xs font-mono"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold mb-0.5 text-[10px]">Bank</label>
                      <Input
                        value={newReceiptDrawerBank}
                        onChange={(e) => setNewReceiptDrawerBank(e.target.value)}
                        className="h-7 text-xs"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold mb-0.5 text-[10px]">Due Date</label>
                      <Input
                        type="date"
                        value={newReceiptChequeDate}
                        onChange={(e) => setNewReceiptChequeDate(e.target.value)}
                        className="h-7 text-xs"
                      />
                    </div>
                  </div>
                )}
              </div>
            </div>

            <div>
              <label className="block font-semibold mb-1 text-foreground">
                Remarks / Reference
              </label>
              <Input
                value={newReceiptRemarks}
                onChange={(e) => setNewReceiptRemarks(e.target.value)}
                placeholder="e.g. Settlement for commercial goods, service contract ref, or wire transfer slip..."
                className="h-8 text-xs"
              />
            </div>

            {/* Inline Open Invoices Settlement Table */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <h4 className="font-bold text-foreground">
                  Open Invoices for Selected Customer ({customerOpenInvoices.length})
                </h4>
                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={handleAutoFIFOAllocate}
                    className="h-7 text-xs px-2.5 text-primary border-primary/40 font-semibold"
                  >
                    Auto-FIFO Allocate
                  </Button>
                  <ConfirmButton
                    type="button"
                    variant="ghost"
                    size="sm"
                    confirmTitle="Clear Invoice Allocations?"
                    confirmMessage="Are you sure you want to clear all invoice allocations for this receipt?"
                    confirmLabel="Clear Allocations"
                    dialogVariant="warning"
                    onConfirm={handleClearAllocations}
                    className="h-7 text-xs px-2 text-muted-foreground cursor-pointer"
                  >
                    Clear
                  </ConfirmButton>
                </div>
              </div>

              <div className="overflow-hidden rounded-xl border border-border bg-card shadow-2xs">
                <div className="overflow-x-auto w-full max-h-[220px]">
                  <table className="w-full text-left text-xs tabular-nums">
                    <thead className="bg-muted/60 border-b border-border text-[11px] font-semibold uppercase tracking-wider text-muted-foreground sticky top-0 z-10">
                      <tr>
                        <th className="py-2 px-3 text-center w-12">Pay</th>
                        <th className="py-2 px-3">Invoice #</th>
                        <th className="py-2 px-3">Date / Due</th>
                        <th className="py-2 px-3 text-right">Invoice Total</th>
                        <th className="py-2 px-3 text-right">Balance Due</th>
                        <th className="py-2 px-3 text-right w-36">Amount to Apply</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border/60">
                      {customerOpenInvoices.length === 0 ? (
                        <tr>
                          <td colSpan={6} className="py-6 text-center text-xs text-muted-foreground">
                            No open unpaid invoices found for this customer. Total receipt will be held on account.
                          </td>
                        </tr>
                      ) : (
                        customerOpenInvoices.map((inv) => {
                          const applied = newReceiptAllocations[inv.id] || 0;
                          const isChecked = applied > 0;
                          return (
                            <tr key={inv.id} className="hover:bg-muted/30 transition-colors">
                              <td className="py-2 px-3 text-center">
                                <input
                                  type="checkbox"
                                  checked={isChecked}
                                  onChange={(e) => handleToggleInvoice(inv, e.target.checked)}
                                  className="rounded border-slate-300 text-primary focus:ring-primary h-4 w-4 cursor-pointer"
                                  aria-label={`Pay invoice ${inv.invoiceNumber}`}
                                />
                              </td>
                              <td className="py-2 px-3 font-mono font-bold text-primary">
                                {inv.invoiceNumber}
                              </td>
                              <td className="py-2 px-3 text-[11px] text-muted-foreground">
                                <div>{formatDate(inv.date)}</div>
                              </td>
                              <td className="py-2 px-3 text-right font-mono text-muted-foreground whitespace-nowrap">
                                {formatCurrency(inv.originalAmount)}
                              </td>
                              <td className="py-2 px-3 text-right font-mono font-bold text-rose-600 whitespace-nowrap">
                                {formatCurrency(inv.balanceDue)}
                              </td>
                              <td className="py-2 px-3 text-right">
                                <CurrencyInput
                                  value={applied || ''}
                                  onChange={(val) => handleAllocationValueChange(inv.id, val)}
                                  placeholder="0.00"
                                />
                              </td>
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Real-Time Live Settlement Balance Card */}
              <div className="rounded-xl border border-border bg-muted/40 p-3 space-y-2 text-xs">
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                  <div>
                    <span className="font-semibold text-foreground block">
                      Receipt Amount: <strong className="font-mono text-primary">{formatCurrency(newReceiptAmount)}</strong>
                    </span>
                    <span className="text-[11px] text-muted-foreground">
                      Total Applied to Invoices: <strong className="font-mono">{formatCurrency(totalReceiptApplied)}</strong>
                    </span>
                  </div>

                  <div className="text-right">
                    <span className="text-[11px] text-muted-foreground block font-medium">Unallocated on Account</span>
                    <span
                      className={cn(
                        'font-mono font-bold text-sm',
                        isOverAllocated ? 'text-rose-600' : unallocatedOnAccount > 0 ? 'text-amber-600' : 'text-emerald-600'
                      )}
                    >
                      {formatCurrency(unallocatedOnAccount)}
                    </span>
                    {unallocatedOnAccount > 0 && !isOverAllocated && (
                      <span className="text-[10px] text-amber-700 block">
                        Will remain as customer credit / advance
                      </span>
                    )}
                  </div>
                </div>

                {isOverAllocated && (
                  <div className="text-rose-600 font-semibold flex items-center gap-1.5 bg-rose-50 border border-rose-200 p-2 rounded-lg text-[11px]">
                    <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                    <span>
                      Allocations exceed receipt total by {formatCurrency(totalReceiptApplied - newReceiptAmount)}! Please reduce applied amounts before saving.
                    </span>
                  </div>
                )}
              </div>
            </div>
          </div>

          <DialogFooter className="gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setIsNewReceiptModalOpen(false)}
            >
              Cancel
            </Button>
            <ConfirmButton
              type="button"
              size="sm"
              confirmTitle="Post Payment Receipt?"
              confirmMessage={`Are you sure you want to post payment receipt for ${formatCurrency(newReceiptAmount)}? This will record the double-entry postings in the General Ledger.`}
              confirmLabel="Post Receipt"
              variant="default"
              dialogVariant="success"
              onConfirm={handleSaveNewReceipt}
              disabled={savingReceipt || newReceiptAmount <= 0}
              className="bg-primary hover:bg-primary-dark text-white font-semibold cursor-pointer"
            >
              {savingReceipt ? 'Posting...' : 'Save & Post Receipt'}
            </ConfirmButton>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ========================================================================= */}
      {/* MODAL: INSPECT RECEIPT DETAILS                                            */}
      {/* ========================================================================= */}
      <Dialog open={!!inspectingReceipt} onOpenChange={(open) => !open && setInspectingReceipt(null)}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle className="text-base font-bold flex items-center gap-2">
              <Receipt className="h-5 w-5 text-primary" />
              <span>Receipt Inspection: {inspectingReceipt?.receiptNumber}</span>
            </DialogTitle>
            <DialogDescription className="text-xs">
              Complete voucher breakdown, double-entry ledger routing, and print actions.
            </DialogDescription>
          </DialogHeader>

          {inspectingReceipt && (
            <div className="space-y-3 py-2 text-xs">
              <div className="grid grid-cols-2 gap-3 p-3 bg-muted/40 rounded-xl border border-border">
                <div>
                  <span className="text-muted-foreground block text-[10px] uppercase font-semibold">Receipt Number</span>
                  <span className="font-mono font-bold text-foreground text-sm">{inspectingReceipt.receiptNumber}</span>
                </div>
                <div>
                  <span className="text-muted-foreground block text-[10px] uppercase font-semibold">Receipt Date</span>
                  <span className="font-mono text-foreground">{formatDate(inspectingReceipt.collectedAt)}</span>
                </div>
                <div>
                  <span className="text-muted-foreground block text-[10px] uppercase font-semibold">Payer / Source</span>
                  <span className="font-semibold text-foreground">{inspectingReceipt.customerName}</span>
                </div>
                <div>
                  <span className="text-muted-foreground block text-[10px] uppercase font-semibold">Payment Method</span>
                  <Badge variant="outline" className="font-mono text-[10px] mt-0.5">
                    {inspectingReceipt.paymentMethod}
                  </Badge>
                </div>
              </div>

              {/* Amount & Double-Entry breakdown */}
              <div className="p-3 bg-primary/5 rounded-xl border border-primary/20 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-foreground">Total Receipt Amount</span>
                  <span className="text-base font-mono font-bold text-primary">
                    {formatCurrency(inspectingReceipt.amount)}
                  </span>
                </div>

                <div className="border-t border-primary/10 pt-2 grid grid-cols-2 gap-2 text-[11px]">
                  <div>
                    <span className="text-[10px] font-bold text-muted-foreground block uppercase">Debit Account (Asset)</span>
                    <span className="font-mono font-semibold text-foreground">
                      {inspectingReceipt.depositAccountCode || '1040'} - Cash / Bank
                    </span>
                  </div>
                  <div>
                    <span className="text-[10px] font-bold text-muted-foreground block uppercase">Credit Account (Income)</span>
                    <span className="font-mono font-semibold text-foreground">
                      {inspectingReceipt.incomeAccountCode || '4010'} - Revenue / Income
                    </span>
                  </div>
                </div>
              </div>

              {/* Cheque Info if any */}
              {inspectingReceipt.paymentMethod === 'CHEQUE' && (
                <div className="p-3 bg-amber-50/60 rounded-xl border border-amber-200/80 space-y-1 text-xs">
                  <span className="font-bold text-amber-900 block">Cheque Information</span>
                  <div className="grid grid-cols-3 gap-2 text-[11px] text-amber-950">
                    <div>
                      <span className="text-[10px] text-amber-700 block">Cheque No</span>
                      <span className="font-mono font-semibold">{inspectingReceipt.chequeNumber || 'N/A'}</span>
                    </div>
                    <div>
                      <span className="text-[10px] text-amber-700 block">Drawee Bank</span>
                      <span>{inspectingReceipt.drawerBank || inspectingReceipt.bankName || 'N/A'}</span>
                    </div>
                    <div>
                      <span className="text-[10px] text-amber-700 block">Due Date</span>
                      <span>{inspectingReceipt.chequeDate ? formatDate(inspectingReceipt.chequeDate) : 'N/A'}</span>
                    </div>
                  </div>
                </div>
              )}

              {/* Remarks if any */}
              {inspectingReceipt.remarks && (
                <div className="p-2.5 bg-muted/30 rounded-lg border border-border text-[11px]">
                  <span className="text-[10px] font-bold text-muted-foreground block uppercase mb-0.5">Remarks / Narration</span>
                  <span className="text-foreground">{inspectingReceipt.remarks}</span>
                </div>
              )}
            </div>
          )}

          <DialogFooter className="gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                if (inspectingReceipt) {
                  setThermalReceiptPayment({
                    id: inspectingReceipt.id,
                    receiptNumber: inspectingReceipt.receiptNumber,
                    customerId: inspectingReceipt.customerId,
                    customerName: inspectingReceipt.customerName,
                    customerCode: inspectingReceipt.customerCode,
                    amount: inspectingReceipt.amount,
                    paymentMethod: inspectingReceipt.paymentMethod as any,
                    salesRepId: 'usr-1',
                    salesRepName: inspectingReceipt.collectorName,
                    collectedAt: inspectingReceipt.collectedAt,
                    status: 'APPROVED',
                    chequeNumber: inspectingReceipt.chequeNumber,
                    bankName: inspectingReceipt.drawerBank,
                    chequeDate: inspectingReceipt.chequeDate,
                    notes: inspectingReceipt.remarks,
                    createdAt: inspectingReceipt.collectedAt,
                    updatedAt: inspectingReceipt.collectedAt,
                  });
                }
              }}
              className="gap-1.5 text-xs"
            >
              <Printer className="h-3.5 w-3.5" />
              <span>Print Thermal</span>
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => setInspectingReceipt(null)}
            >
              Close
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Cash / Cleared Receipt Thermal Voucher Modal */}
      {thermalReceiptPayment && (
        <ThermalReceiptModal
          isOpen={!!thermalReceiptPayment}
          onClose={() => setThermalReceiptPayment(null)}
          payment={thermalReceiptPayment}
        />
      )}
    </div>
  );
}
