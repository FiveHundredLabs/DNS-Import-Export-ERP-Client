import { useState } from 'react';
import { NavLink } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { listRegisterReceipts } from './financeRegisterReadModels';
import { POSTransaction } from '../../types/pos';
import { formatCurrency } from '../../utils/formatters';
import { ThermalReceiptModal } from './ThermalReceiptModal';
import {
  Receipt,
  Search,
  Printer,
  CheckCircle,
  AlertCircle,
  CreditCard,
  Building2,
  Banknote,
  Store,
} from 'lucide-react';
import { Button } from '../../components/ui/button';
import { Input } from '../../components/ui/input';
import { Badge } from '../../components/ui/badge';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '../../components/ui/select';

export function POSTransactionHistoryPage() {
  const { data: transactions = [], isLoading: loading, isError } = useQuery({
    queryKey: ['finance-register', 'receipts'],
    queryFn: listRegisterReceipts,
  });
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | POSTransaction['status']>('ALL');
  const [methodFilter, setMethodFilter] = useState<string>('ALL');

  // Selected transaction for thermal receipt preview
  const [viewingTx, setViewingTx] = useState<POSTransaction | null>(null);

  const filteredTransactions = transactions.filter((tx) => {
    if (statusFilter !== 'ALL' && tx.status !== statusFilter) return false;
    if (methodFilter !== 'ALL' && tx.paymentMethod !== methodFilter) return false;
    if (search.trim()) {
      const q = search.toLowerCase();
      const matchReceipt = tx.receiptNumber.toLowerCase().includes(q);
      const matchCustomer = tx.customerName?.toLowerCase().includes(q);
      const matchCashier = tx.cashierName.toLowerCase().includes(q);
      const matchItem = tx.items.some(
        (i) =>
          i.productNameSnapshot.toLowerCase().includes(q) ||
          i.skuSnapshot.toLowerCase().includes(q)
      );
      if (!matchReceipt && !matchCustomer && !matchCashier && !matchItem) return false;
    }
    return true;
  });

  const getMethodBadge = (method: string) => {
    switch (method) {
      case 'CASH':
        return (
          <span className="inline-flex items-center gap-1 rounded-md bg-emerald-50 px-2 py-0.5 text-xs font-semibold text-emerald-700 border border-emerald-200">
            <Banknote className="h-3 w-3" /> Cash
          </span>
        );
      case 'CARD':
        return (
          <span className="inline-flex items-center gap-1 rounded-md bg-primary-light px-2 py-0.5 text-xs font-semibold text-sky-700 border border-sky-200">
            <CreditCard className="h-3 w-3" /> Card
          </span>
        );
      case 'CHEQUE':
        return (
          <span className="inline-flex items-center gap-1 rounded-md bg-amber-50 px-2 py-0.5 text-xs font-semibold text-amber-700 border border-amber-200">
            <Building2 className="h-3 w-3" /> Cheque
          </span>
        );
      default:
        return <Badge variant="outline">{method}</Badge>;
    }
  };

  return (
    <div className="w-full space-y-5">
      {/* Header & Sub-navigation */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 border-b border-slate-200 pb-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight flex items-center gap-2.5">
            <Receipt className="h-7 w-7 text-primary" />
            POS Showroom Transactions
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Read-only history for the latest 100 finance register receipts.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <div className="flex items-center gap-1.5 rounded-lg bg-slate-100 p-1 text-xs font-semibold">
            <NavLink
              to="/pos"
              className={({ isActive }) =>
                `rounded-md px-3 py-1.5 transition-colors ${
                  isActive ? 'bg-white text-primary-text shadow-xs' : 'text-slate-600 hover:text-slate-900'
                }`
              }
            >
              POS Terminal
            </NavLink>
            <NavLink
              to="/pos/transactions"
              className={({ isActive }) =>
                `rounded-md px-3 py-1.5 transition-colors ${
                  isActive ? 'bg-white text-primary-text shadow-xs' : 'text-slate-600 hover:text-slate-900'
                }`
              }
            >
              Past Sales
            </NavLink>
            <NavLink
              to="/pos/sessions"
              className={({ isActive }) =>
                `rounded-md px-3 py-1.5 transition-colors ${
                  isActive ? 'bg-white text-primary-text shadow-xs' : 'text-slate-600 hover:text-slate-900'
                }`
              }
            >
              Shift Management
            </NavLink>
          </div>
        </div>
      </div>

      {/* Filter & Search Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-white p-4 rounded-2xl border border-slate-200 shadow-xs">
        <div className="flex flex-1 items-center gap-3 min-w-[280px]">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <Input
              placeholder="Search receipt #, customer, cashier, SKU..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="pl-9 h-9 text-xs"
            />
          </div>
        </div>

        <div className="flex items-center gap-2">
          {/* Status Filter */}
          <Select
            value={statusFilter}
            onValueChange={(val) => setStatusFilter(val as typeof statusFilter)}
          >
            <SelectTrigger className="rounded-md border border-slate-300 bg-white px-3 h-9 text-xs font-semibold text-slate-700 min-w-32">
              <SelectValue placeholder="Status" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="ALL">All Statuses</SelectItem>
              <SelectItem value="COMPLETED">Completed</SelectItem>
              <SelectItem value="REFUNDED">Refunded</SelectItem>
              <SelectItem value="VOIDED">Voided</SelectItem>
            </SelectContent>
          </Select>

          {/* Payment Method Filter */}
          <Select
            value={methodFilter}
            onValueChange={(val) => setMethodFilter(val)}
          >
            <SelectTrigger className="rounded-md border border-slate-300 bg-white px-3 h-9 text-xs font-semibold text-slate-700 min-w-36">
              <SelectValue placeholder="Payment Method" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="ALL">All Payment Methods</SelectItem>
              <SelectItem value="CASH">Cash Only</SelectItem>
              <SelectItem value="CARD">Card Only</SelectItem>
              <SelectItem value="CHEQUE">Cheque Only</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>

      {/* Transactions Table */}
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 bg-slate-50 font-semibold uppercase tracking-wider text-slate-500 text-xs">
              <tr>
                <th className="py-3 px-4">Receipt Number</th>
                <th className="py-3 px-4">Date & Time</th>
                <th className="py-3 px-4">Customer</th>
                <th className="py-3 px-4">Items</th>
                <th className="py-3 px-4">Payment Method</th>
                <th className="py-3 px-4 text-right">Amount</th>
                <th className="py-3 px-4">Cashier</th>
                <th className="py-3 px-4 text-center">Status</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 font-medium text-slate-700">
              {isError ? (
                <tr><td colSpan={9} className="py-8 text-center" role="alert">Could not load POS transactions.</td></tr>
              ) : loading ? (
                <tr>
                  <td colSpan={9} className="py-8 text-center text-slate-400">
                    Loading transactions...
                  </td>
                </tr>
              ) : filteredTransactions.length === 0 ? (
                <tr>
                  <td colSpan={9} className="py-10 text-center text-slate-400">
                    <Receipt className="h-8 w-8 text-slate-300 mx-auto mb-2" />
                    No POS transactions found matching criteria.
                  </td>
                </tr>
              ) : (
                filteredTransactions.map((tx) => (
                  <tr key={tx.id} className="hover:bg-slate-50/80 transition-colors">
                    <td className="py-3.5 px-4 font-mono font-semibold tabular-nums text-primary-text">
                      {tx.receiptNumber}
                    </td>
                    <td className="py-3.5 px-4 text-slate-500 text-[11px]">
                      {new Date(tx.createdAt).toLocaleDateString()} {new Date(tx.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                    </td>
                    <td className="py-3.5 px-4">
                      <div className="font-semibold text-slate-900">{tx.customerName || 'Walk-in Customer'}</div>
                      {tx.customerCode && <div className="text-xs text-slate-400">Code: {tx.customerCode}</div>}
                    </td>
                    <td className="py-3.5 px-4 text-[11px] text-slate-600">
                      {tx.items.length} line {tx.items.length === 1 ? 'item' : 'items'}
                    </td>
                    <td className="py-3.5 px-4">{getMethodBadge(tx.paymentMethod)}</td>
                    <td className="py-3.5 px-4 text-right font-semibold tabular-nums text-slate-900">
                      {formatCurrency(tx.totalAmount)}
                    </td>
                    <td className="py-3.5 px-4 text-[11px] text-slate-600">
                      {tx.cashierName}
                    </td>
                    <td className="py-3.5 px-4 text-center">
                      {tx.status === 'COMPLETED' ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-medium text-emerald-800">
                          <CheckCircle className="h-3 w-3" /> Completed
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 rounded-full bg-rose-100 px-2.5 py-0.5 text-xs font-medium text-rose-800">
                          <AlertCircle className="h-3 w-3" /> {tx.status === 'VOIDED' ? 'Voided' : 'Refunded'}
                        </span>
                      )}
                    </td>
                    <td className="py-3.5 px-4 text-right">
                      <div className="flex items-center justify-end gap-1.5">
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => setViewingTx(tx)}
                          className="h-7 text-xs flex items-center gap-1 text-slate-700"
                        >
                          <Printer className="h-3 w-3 text-primary" />
                          Receipt
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Thermal Receipt Preview Modal */}
      <ThermalReceiptModal
        transaction={viewingTx}
        isOpen={!!viewingTx}
        onClose={() => setViewingTx(null)}
      />

    </div>
  );
}
