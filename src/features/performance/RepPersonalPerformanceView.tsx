import React, { useState } from 'react';
import {
  useMyPerformance,
  useRepAuditLedger,
} from '../../api/commissions/commissions.hooks';
import { formatCurrency } from '../../utils/formatters';
import { Badge } from '../../components/ui/badge';
import { Button } from '../../components/ui/button';
import { Input } from '../../components/ui/input';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '../../components/ui/table';
import { DashboardSkeleton } from '../../components/common/LoadingSkeleton';
import { SchemeProgressTracker } from './SchemeProgressTracker';
import {
  AlertCircle,
  Banknote,
  ChevronLeft,
  ChevronRight,
  Coins,
  Info,
  Receipt,
  Search,
  ShieldCheck,
  Target,
} from 'lucide-react';

interface RepPersonalPerformanceViewProps {
  repId?: string;
  periodId: string;
  isDrawer?: boolean;
}

export function RepPersonalPerformanceView({
  repId,
  periodId,
  isDrawer = false,
}: RepPersonalPerformanceViewProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [page, setPage] = useState(1);

  const queryParams = {
    periodId: periodId || undefined,
    page,
    limit: 25,
    search: searchQuery.trim() || undefined,
  };

  const myQuery = useMyPerformance(queryParams, !isDrawer && Boolean(periodId));
  const auditQuery = useRepAuditLedger(
    isDrawer ? (repId ?? null) : null,
    queryParams,
    isDrawer && Boolean(repId) && Boolean(periodId),
  );

  const { data, isLoading, isError, error } = isDrawer ? auditQuery : myQuery;

  if (isLoading) {
    return <DashboardSkeleton />;
  }

  if (isError || !data) {
    return (
      <div className="p-6 bg-white border border-rose-200 rounded-xl text-center space-y-2">
        <AlertCircle className="h-6 w-6 text-rose-500 mx-auto" />
        <p className="text-sm font-semibold text-slate-900">Performance Data Unavailable</p>
        <p className="text-xs text-rose-600">
          {error instanceof Error ? error.message : 'Unable to load performance records.'}
        </p>
      </div>
    );
  }

  if (!data.eligible) {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-10 text-center space-y-3 shadow-xs">
        <div className="h-12 w-12 rounded-2xl bg-slate-100 text-slate-500 mx-auto flex items-center justify-center">
          <Info className="h-6 w-6" />
        </div>
        <h3 className="text-base font-bold text-slate-900">Not Currently Eligible for Commissions</h3>
        <p className="text-xs text-slate-600 max-w-md mx-auto leading-relaxed">
          {data.message ||
            'You are not currently eligible for commissions. No commission scheme has been assigned to your role.'}
        </p>
      </div>
    );
  }

  const ledger = data.ledger;
  const ledgerRows = ledger?.data ?? [];

  return (
    <div className={`space-y-6 ${isDrawer ? 'pb-4' : ''}`}>
      {!isDrawer && (
        <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-0.5">
            <div className="flex items-center gap-2">
              <Receipt className="h-4 w-4 text-slate-500" />
              <h2 className="text-base font-semibold text-slate-900">
                Personal Performance &amp; Commission Statement
              </h2>
            </div>
            <p className="text-xs text-slate-500">
              Employee: <strong className="text-slate-800">{data.user.fullName}</strong> | Period:{' '}
              <span className="font-medium text-slate-700">
                {data.period.label} ({data.period.startDate} → {data.period.endDate})
              </span>
              {data.effectiveStartDate && ` • Effective from ${data.effectiveStartDate}`}
            </p>
          </div>

          <div className="flex items-center gap-2">
            <Badge
              variant="outline"
              className="text-xs font-normal border-slate-200 text-slate-600 bg-slate-50"
            >
              <ShieldCheck className="h-3.5 w-3.5 mr-1 text-emerald-600 inline" />
              {data.scopeType} • {data.period.status}
            </Badge>
          </div>
        </div>
      )}

      {/* 3 Scenario-Aware KPI Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="p-4 rounded-xl bg-white border border-slate-200 shadow-xs space-y-2">
          <span className="text-xs font-medium text-slate-500 flex items-center justify-between">
            1. Qualifying Sales (No VAT)
            <Receipt className="h-4 w-4 text-slate-400" />
          </span>
          <div className="text-2xl font-bold text-slate-900">
            {formatCurrency(data.qualifyingSales ?? 0)}
          </div>
          <p className="text-xs text-slate-500">
            {data.user.roleCode === 'SHOWROOM_MANAGER'
              ? 'Total Showroom POS Sales'
              : 'Attributed via originating Sales Order'}
          </p>
        </div>

        <div className="p-4 rounded-xl bg-white border border-slate-200 shadow-xs space-y-2">
          <span className="text-xs font-medium text-slate-500 flex items-center justify-between">
            {data.activeScenario === 'COLLECTION_BASED'
              ? '2. Cleared Collections'
              : '2. Period Target'}
            {data.activeScenario === 'COLLECTION_BASED' ? (
              <Banknote className="h-4 w-4 text-slate-400" />
            ) : (
              <Target className="h-4 w-4 text-slate-400" />
            )}
          </span>
          <div className="text-2xl font-bold text-slate-900">
            {data.activeScenario === 'COLLECTION_BASED'
              ? formatCurrency(data.qualifyingCollections ?? 0)
              : formatCurrency(data.targetAmount ?? 0)}
          </div>
          <p className="text-xs text-slate-500">
            {data.activeScenario === 'COLLECTION_BASED'
              ? 'Approved Cash/Bank & Bank-Cleared Cheques'
              : `Achievement: ${data.achievementPercentage ?? 0}% (${data.targetSource ?? 'SCHEME'})`}
          </p>
        </div>

        <div className="p-4 rounded-xl bg-white border border-slate-200 shadow-xs space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500 flex items-center gap-1.5">
              3. Earned Commission
            </span>
            <Coins className="h-4 w-4 text-emerald-600" />
          </div>
          <div className="text-2xl font-bold text-emerald-600">
            {formatCurrency(data.commissionEarned ?? 0)}
          </div>
          <p className="text-xs text-slate-500 truncate">{data.applicableRateOrTier}</p>
        </div>
      </div>

      {/* Dynamic Scheme Progress Tracker */}
      {data.scheme && (
        <SchemeProgressTracker
          actualSales={data.qualifyingSales ?? 0}
          clearedCollections={data.qualifyingCollections ?? 0}
          targetAmount={data.targetAmount ?? 0}
          scheme={data.scheme}
          applicableRateOrTier={data.applicableRateOrTier ?? ''}
          explanation={data.explanation ?? ''}
        />
      )}

      {/* Server-Paginated Qualifying Ledger */}
      <div className="bg-white border border-slate-200 rounded-xl shadow-xs overflow-hidden">
        <div className="p-5 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">
              {ledger?.ledgerType === 'COLLECTIONS'
                ? 'Qualifying Cleared Collections Ledger'
                : ledger?.ledgerType === 'POS_SALES'
                  ? 'Showroom POS Sales Ledger'
                  : 'Qualifying Sales Invoices Ledger'}
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Verified records contributing to your commission in {data.period.label}.
            </p>
          </div>

          <div className="relative min-w-56">
            <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-slate-400" />
            <Input
              placeholder="Search receipt, invoice, customer..."
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setPage(1);
              }}
              className="pl-8.5 h-9 text-xs border-slate-200"
            />
          </div>
        </div>

        <div className="overflow-x-auto">
          <Table>
            <TableHeader className="bg-slate-50/75">
              <TableRow className="border-b border-slate-200">
                <TableHead className="text-xs font-semibold text-slate-600">Reference #</TableHead>
                <TableHead className="text-xs font-semibold text-slate-600">Date</TableHead>
                <TableHead className="text-xs font-semibold text-slate-600">Customer</TableHead>
                <TableHead className="text-xs font-semibold text-slate-600">
                  {ledger?.ledgerType === 'COLLECTIONS'
                    ? 'Method & Cheque'
                    : ledger?.ledgerType === 'POS_SALES'
                      ? 'Cashier'
                      : 'Order / Owner'}
                </TableHead>
                <TableHead className="text-xs font-semibold text-slate-600 text-right">
                  Amount
                </TableHead>
                <TableHead className="text-xs font-semibold text-slate-600 text-center">
                  Status
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {ledgerRows.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={6} className="text-center py-10 text-xs text-slate-500">
                    No qualifying records found for this period.
                  </TableCell>
                </TableRow>
              ) : (
                ledgerRows.map((row) => (
                  <TableRow key={row.id} className="hover:bg-slate-50/60 border-b border-slate-100">
                    <TableCell className="font-mono font-semibold text-xs text-slate-900">
                      {row.referenceNumber}
                      {row.invoiceNumber && (
                        <div className="text-[11px] font-normal text-slate-500">
                          Inv: {row.invoiceNumber}
                        </div>
                      )}
                    </TableCell>
                    <TableCell className="text-xs text-slate-600">
                      {row.qualifiedDate || row.issueDate || row.soldDate || row.collectedDate}
                    </TableCell>
                    <TableCell className="text-xs font-medium text-slate-800">
                      {row.customerName}
                    </TableCell>
                    <TableCell className="text-xs text-slate-600">
                      {ledger?.ledgerType === 'COLLECTIONS'
                        ? `${row.paymentMethod?.replace(/_/g, ' ')}${row.chequeNumber ? ` (#${row.chequeNumber})` : ''}`
                        : ledger?.ledgerType === 'POS_SALES'
                          ? row.cashierName || '—'
                          : `${row.orderNumber || ''} ${row.orderOwnerName ? `(${row.orderOwnerName})` : ''}`}
                    </TableCell>
                    <TableCell className="text-xs font-bold text-slate-900 text-right font-mono">
                      {formatCurrency(row.amount)}
                    </TableCell>
                    <TableCell className="text-center">
                      <Badge
                        variant="outline"
                        className="text-[10px] bg-emerald-50 text-emerald-700 border-emerald-200"
                      >
                        {row.status}
                      </Badge>
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </div>

        {ledger && ledger.meta.totalPages > 1 && (
          <div className="flex items-center justify-between px-4 py-3 border-t border-slate-100 text-xs text-slate-600 bg-slate-50/40">
            <span>
              Page {ledger.meta.page} of {ledger.meta.totalPages} ({ledger.meta.total} records)
            </span>
            <div className="flex items-center gap-2">
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="h-7 px-2 text-xs"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
              >
                <ChevronLeft className="h-3.5 w-3.5" /> Prev
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="h-7 px-2 text-xs"
                disabled={page >= ledger.meta.totalPages}
                onClick={() => setPage((p) => p + 1)}
              >
                Next <ChevronRight className="h-3.5 w-3.5" />
              </Button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
