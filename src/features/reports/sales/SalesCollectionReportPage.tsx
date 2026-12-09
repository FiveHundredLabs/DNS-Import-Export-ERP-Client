import React, { useEffect, useMemo, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { buildEntryNavigationState } from '../../../utils/navigationContext';
import { useAuth } from '../../../hooks/useAuth';
import { useAreas } from '../../../hooks/useAreas';
import { useUsers } from '../../../hooks/useUsers';
import { invoicePaymentsApi } from '../../../api/invoice-payments/invoice-payments.api';
import { formatCurrency, formatDate, formatDateTime } from '../../../utils/formatters';
import { Card } from '../../../components/ui/card';
import { Button } from '../../../components/ui/button';
import { Badge } from '../../../components/ui/badge';
import { cn } from '../../../utils/cn';
import {
  Banknote,
  Calendar,
  ChevronLeft,
  ChevronRight,
  CreditCard,
  Eye,
  Landmark,
  RefreshCw,
  UserCheck,
  Wallet,
} from 'lucide-react';

interface CollectionSummaryApiResponse {
  kpi: {
    totalCollected: number;
    totalApproved: number;
    cashTotal: number;
    chequeTotal: number;
    bankTransferTotal: number;
    pendingCount: number;
    approvedCount: number;
    rejectedCount: number;
    totalReceipts: number;
  };
  perCollectorSummary: Array<{
    collectorId: string;
    collectorName: string;
    collectorRole: string;
    areaName: string | null;
    totalCollected: number;
    totalApproved: number;
    cashCollected: number;
    chequeCollected: number;
    bankTransferCollected: number;
    cashHeld: number;
    chequeHeld: number;
    totalHeld: number;
    receiptCount: number;
  }>;
  dateWiseSummary: Array<{
    date: string;
    collectorId: string;
    collectorName: string;
    collectorRole: string;
    areaName: string | null;
    totalCollected: number;
    cashAmount: number;
    chequeAmount: number;
    bankTransferAmount: number;
    receiptCount: number;
  }>;
  detailedPayments: {
    data: Array<{
      id: string;
      paymentNumber: string;
      collectionDate: string;
      amount: number;
      paymentMethod: string;
      status: string;
      referenceNumber?: string | null;
      collector: {
        id: string;
        fullName: string;
        roleCode: string;
        areaName: string | null;
      };
      invoice: {
        id: string;
        invoiceNumber: string;
        customerId: string;
        customerName: string;
        totalAmount: number;
        balanceAmount: number;
      };
    }>;
    meta: {
      page: number;
      pageSize: number;
      total: number;
      totalPages: number;
    };
  };
}

export function SalesCollectionReportPage({ receiptBasePath = '/payments' }: { receiptBasePath?: string }) {
  const location = useLocation();
  const { currentUser, role } = useAuth();
  const { areas } = useAreas();
  const { users } = useUsers();

  const isSalesRep = role === 'SALES_REP';
  const isAreaManager = role === 'AREA_MANAGER';

  const [startDate, setStartDate] = useState(() => {
    const d = new Date();
    d.setDate(1);
    return d.toISOString().slice(0, 10);
  });
  const [endDate, setEndDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [selectedAreaId, setSelectedAreaId] = useState('ALL');
  const [selectedCollectorId, setSelectedCollectorId] = useState('ALL');
  const [page, setPage] = useState(1);
  const [activeTab, setActiveTab] = useState<'DATE_WISE' | 'COLLECTORS' | 'RECEIPTS'>('DATE_WISE');

  const [data, setData] = useState<CollectionSummaryApiResponse | null>(null);
  const [loading, setLoading] = useState(true);

  const loadData = async () => {
    if (!currentUser) return;
    try {
      setLoading(true);
      const res = (await invoicePaymentsApi.getCollectionSummary({
        startDate: startDate || undefined,
        endDate: endDate || undefined,
        areaId: !isSalesRep && !isAreaManager && selectedAreaId !== 'ALL' ? selectedAreaId : undefined,
        collectedBy: !isSalesRep && selectedCollectorId !== 'ALL' ? selectedCollectorId : undefined,
        page,
        pageSize: 25,
      })) as CollectionSummaryApiResponse;
      setData(res);
    } catch (err) {
      console.error('Failed to load collection summary:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadData();
  }, [startDate, endDate, selectedAreaId, selectedCollectorId, page, currentUser?.id, role]);

  const availableCollectors = useMemo(() => {
    if (isSalesRep) return [];
    return (users || []).filter(
      (u) =>
        u.isActive &&
        ['SALES_REP', 'AREA_MANAGER', 'SALES_MANAGER', 'MANAGER'].includes(u.role) &&
        (!isAreaManager || u.areaId === currentUser?.areaId || u.id === currentUser?.id) &&
        (selectedAreaId === 'ALL' || u.areaId === selectedAreaId),
    );
  }, [users, isSalesRep, isAreaManager, currentUser, selectedAreaId]);

  const kpi = data?.kpi;

  return (
    <div className="p-3 sm:p-6 max-w-7xl mx-auto space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-lg sm:text-xl font-bold text-slate-900 flex items-center gap-2">
            <Banknote className="h-5 w-5 text-primary" />
            Sales Collection Tracking
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Live date-wise, collector-wise, and receipt-level collection tracking from PostgreSQL.
          </p>
        </div>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => void loadData()}
          disabled={loading}
          className="h-9 text-xs gap-1.5"
        >
          <RefreshCw className={cn('h-3.5 w-3.5', loading && 'animate-spin')} />
          Refresh
        </Button>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <Card className="p-3.5 border-slate-200">
          <div className="text-xs text-slate-500 flex items-center justify-between">
            <span>Total Collected</span>
            <Wallet className="h-4 w-4 text-slate-400" />
          </div>
          <div className="text-lg font-bold text-slate-900 mt-1 tabular-nums">
            {formatCurrency(kpi?.totalCollected ?? 0)}
          </div>
          <div className="text-[11px] text-slate-500">
            Approved: {formatCurrency(kpi?.totalApproved ?? 0)}
          </div>
        </Card>
        <Card className="p-3.5 border-emerald-200 bg-emerald-50/40">
          <div className="text-xs text-emerald-800 flex items-center justify-between">
            <span>Cash Collected</span>
            <Banknote className="h-4 w-4 text-emerald-600" />
          </div>
          <div className="text-lg font-bold text-emerald-900 mt-1 tabular-nums">
            {formatCurrency(kpi?.cashTotal ?? 0)}
          </div>
        </Card>
        <Card className="p-3.5 border-amber-200 bg-amber-50/40">
          <div className="text-xs text-amber-800 flex items-center justify-between">
            <span>Cheque Collected</span>
            <CreditCard className="h-4 w-4 text-amber-600" />
          </div>
          <div className="text-lg font-bold text-amber-900 mt-1 tabular-nums">
            {formatCurrency(kpi?.chequeTotal ?? 0)}
          </div>
        </Card>
        <Card className="p-3.5 border-sky-200 bg-sky-50/40">
          <div className="text-xs text-sky-800 flex items-center justify-between">
            <span>Bank Transfers</span>
            <Landmark className="h-4 w-4 text-sky-600" />
          </div>
          <div className="text-lg font-bold text-sky-900 mt-1 tabular-nums">
            {formatCurrency(kpi?.bankTransferTotal ?? 0)}
          </div>
        </Card>
      </div>

      {/* Filters */}
      <Card className="p-3 sm:p-4 border-slate-200">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 text-xs">
          <label className="space-y-1">
            <span className="text-slate-500 font-medium">From Date</span>
            <input
              type="date"
              value={startDate}
              onChange={(e) => {
                setStartDate(e.target.value);
                setPage(1);
              }}
              className="w-full h-9 px-2.5 rounded-lg border border-slate-300 bg-white text-sm"
            />
          </label>
          <label className="space-y-1">
            <span className="text-slate-500 font-medium">To Date</span>
            <input
              type="date"
              value={endDate}
              onChange={(e) => {
                setEndDate(e.target.value);
                setPage(1);
              }}
              className="w-full h-9 px-2.5 rounded-lg border border-slate-300 bg-white text-sm"
            />
          </label>
          {!isSalesRep && !isAreaManager && (
            <label className="space-y-1">
              <span className="text-slate-500 font-medium">Area</span>
              <select
                value={selectedAreaId}
                onChange={(e) => {
                  setSelectedAreaId(e.target.value);
                  setSelectedCollectorId('ALL');
                  setPage(1);
                }}
                className="w-full h-9 px-2.5 rounded-lg border border-slate-300 bg-white text-sm"
              >
                <option value="ALL">All Areas</option>
                {(areas || []).map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.areaName}
                  </option>
                ))}
              </select>
            </label>
          )}
          {!isSalesRep && (
            <label className="space-y-1">
              <span className="text-slate-500 font-medium">Collector</span>
              <select
                value={selectedCollectorId}
                onChange={(e) => {
                  setSelectedCollectorId(e.target.value);
                  setPage(1);
                }}
                className="w-full h-9 px-2.5 rounded-lg border border-slate-300 bg-white text-sm"
              >
                <option value="ALL">All Collectors</option>
                {availableCollectors.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.name}
                  </option>
                ))}
              </select>
            </label>
          )}
        </div>
      </Card>

      {/* View Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-2">
        {(
          [
            { id: 'DATE_WISE', label: `Date-Wise (${data?.dateWiseSummary.length ?? 0})` },
            { id: 'COLLECTORS', label: `By Collector (${data?.perCollectorSummary.length ?? 0})` },
            { id: 'RECEIPTS', label: `Receipts Ledger (${data?.detailedPayments.meta.total ?? 0})` },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActiveTab(tab.id)}
            className={cn(
              'px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer',
              activeTab === tab.id
                ? 'bg-primary text-white shadow-xs'
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200',
            )}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {loading ? (
        <Card className="p-8 text-center text-sm text-slate-500">Loading collection report...</Card>
      ) : activeTab === 'DATE_WISE' ? (
        <Card className="overflow-hidden border-slate-200">
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 uppercase text-[11px]">
                <tr>
                  <th className="py-3 px-4">Date</th>
                  <th className="py-3 px-3">Collector</th>
                  <th className="py-3 px-3 text-right">Cash</th>
                  <th className="py-3 px-3 text-right">Cheque</th>
                  <th className="py-3 px-3 text-right">Bank Transfer</th>
                  <th className="py-3 px-4 text-right">Total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 bg-white">
                {(data?.dateWiseSummary ?? []).length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-8 text-center text-slate-400">
                      No collections in this date range.
                    </td>
                  </tr>
                ) : (
                  data!.dateWiseSummary.map((row) => (
                    <tr key={`${row.date}_${row.collectorId}`} className="hover:bg-slate-50">
                      <td className="py-3 px-4 font-semibold">
                        <span className="inline-flex items-center gap-1.5">
                          <Calendar className="h-3.5 w-3.5 text-slate-400" />
                          {formatDate(row.date)}
                        </span>
                      </td>
                      <td className="py-3 px-3">
                        <div className="font-semibold text-slate-900">{row.collectorName}</div>
                        <div className="text-[11px] text-slate-500">
                          {row.collectorRole} {row.areaName ? `• ${row.areaName}` : ''}
                        </div>
                      </td>
                      <td className="py-3 px-3 text-right tabular-nums">
                        {formatCurrency(row.cashAmount)}
                      </td>
                      <td className="py-3 px-3 text-right tabular-nums">
                        {formatCurrency(row.chequeAmount)}
                      </td>
                      <td className="py-3 px-3 text-right tabular-nums">
                        {formatCurrency(row.bankTransferAmount)}
                      </td>
                      <td className="py-3 px-4 text-right font-bold tabular-nums">
                        {formatCurrency(row.totalCollected)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </Card>
      ) : activeTab === 'COLLECTORS' ? (
        <Card className="overflow-hidden border-slate-200">
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 uppercase text-[11px]">
                <tr>
                  <th className="py-3 px-4">Collector</th>
                  <th className="py-3 px-3 text-right">Receipts</th>
                  <th className="py-3 px-3 text-right">Cash</th>
                  <th className="py-3 px-3 text-right">Cheque</th>
                  <th className="py-3 px-3 text-right">Bank Transfer</th>
                  <th className="py-3 px-3 text-right">Pending Finance</th>
                  <th className="py-3 px-4 text-right">Total Collected</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 bg-white">
                {(data?.perCollectorSummary ?? []).length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-8 text-center text-slate-400">
                      No collector activity found.
                    </td>
                  </tr>
                ) : (
                  data!.perCollectorSummary.map((row) => (
                    <tr key={row.collectorId} className="hover:bg-slate-50">
                      <td className="py-3 px-4">
                        <div className="font-bold text-slate-900 flex items-center gap-1.5">
                          <UserCheck className="h-3.5 w-3.5 text-primary" />
                          {row.collectorName}
                        </div>
                        <div className="text-[11px] text-slate-500">
                          {row.collectorRole} {row.areaName ? `• ${row.areaName}` : ''}
                        </div>
                      </td>
                      <td className="py-3 px-3 text-right tabular-nums">{row.receiptCount}</td>
                      <td className="py-3 px-3 text-right tabular-nums">
                        {formatCurrency(row.cashCollected)}
                      </td>
                      <td className="py-3 px-3 text-right tabular-nums">
                        {formatCurrency(row.chequeCollected)}
                      </td>
                      <td className="py-3 px-3 text-right tabular-nums">
                        {formatCurrency(row.bankTransferCollected)}
                      </td>
                      <td className="py-3 px-3 text-right tabular-nums text-amber-700 font-semibold">
                        {formatCurrency(row.totalHeld)}
                      </td>
                      <td className="py-3 px-4 text-right font-bold tabular-nums text-slate-900">
                        {formatCurrency(row.totalCollected)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </Card>
      ) : (
        <Card className="overflow-hidden border-slate-200">
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 uppercase text-[11px]">
                <tr>
                  <th className="py-3 px-4">Receipt #</th>
                  <th className="py-3 px-3">Date</th>
                  <th className="py-3 px-3">Customer / Invoice</th>
                  <th className="py-3 px-3">Collector</th>
                  <th className="py-3 px-3">Method</th>
                  <th className="py-3 px-3">Status</th>
                  <th className="py-3 px-4 text-right">Amount</th>
                  <th className="py-3 px-4 text-right" />
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 bg-white">
                {(data?.detailedPayments.data ?? []).map((p) => (
                  <tr key={p.id} className="hover:bg-slate-50">
                    <td className="py-3 px-4 font-mono font-bold text-slate-900">
                      {p.paymentNumber}
                    </td>
                    <td className="py-3 px-3 text-slate-600">{formatDateTime(p.collectionDate)}</td>
                    <td className="py-3 px-3">
                      <div className="font-semibold text-slate-900">{p.invoice.customerName}</div>
                      <div className="font-mono text-[11px] text-slate-500">
                        {p.invoice.invoiceNumber}
                      </div>
                    </td>
                    <td className="py-3 px-3">
                      <div className="font-medium text-slate-900">{p.collector.fullName}</div>
                      <div className="text-[11px] text-slate-500">{p.collector.roleCode}</div>
                    </td>
                    <td className="py-3 px-3">{p.paymentMethod.replace('_', ' ')}</td>
                    <td className="py-3 px-3">
                      <Badge
                        variant={
                          p.status === 'APPROVED'
                            ? 'success'
                            : p.status === 'REJECTED' || p.status === 'BOUNCED'
                              ? 'destructive'
                              : 'warning'
                        }
                      >
                        {p.status}
                      </Badge>
                    </td>
                    <td className="py-3 px-4 text-right font-bold tabular-nums">
                      {formatCurrency(p.amount)}
                    </td>
                    <td className="py-3 px-4 text-right">
                      <Link
                        to={`${receiptBasePath}/${p.id}`}
                        state={buildEntryNavigationState(location, 'Sales Collection Tracking')}
                        className="inline-flex items-center gap-1 text-primary font-semibold hover:underline"
                      >
                        <Eye className="h-3.5 w-3.5" /> View
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {(data?.detailedPayments.meta.totalPages ?? 1) > 1 && (
            <div className="flex items-center justify-between px-4 py-3 border-t border-slate-100 text-xs text-slate-600">
              <span>
                Page {data!.detailedPayments.meta.page} of {data!.detailedPayments.meta.totalPages}
              </span>
              <div className="flex gap-2">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                >
                  <ChevronLeft className="h-3.5 w-3.5" /> Previous
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={page >= data!.detailedPayments.meta.totalPages}
                  onClick={() => setPage((p) => p + 1)}
                >
                  Next <ChevronRight className="h-3.5 w-3.5" />
                </Button>
              </div>
            </div>
          )}
        </Card>
      )}
    </div>
  );
}
