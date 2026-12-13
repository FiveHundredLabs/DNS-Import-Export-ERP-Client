import { FinanceEmptyState } from '../../components/FinanceEmptyState';
import { useCallback } from 'react';
import { useFinanceLedger } from '../../hooks/useFinanceLedger';
import { ReportHeaderNav, ReportLedgerLink } from './ReportHeaderNav';
import { comparisonAccounts, useReportData, useReportParams, useReportPeriod, validRange } from './reportFilters';
import { ReportDateFilterBar } from './ReportDateFilterBar';
import { CorporateReportHeader } from '../../components/CorporateReportHeader';
import { profitLossDocument } from '../../services/financeExportDocuments';
import { formatCurrency, formatPercentage } from '../../../../utils/formatters';
import {
  TrendingUp,
  DollarSign,
  PieChart,
  ChevronDown,
  ChevronRight,
  GitCompare,
} from 'lucide-react';
import { Card } from '../../../../components/ui/card';
import { Badge } from '../../../../components/ui/badge';
import { Input } from '../../../../components/ui/input';
import { TableLoadingSkeleton, CardGridSkeleton } from '../../../../components/common/LoadingSkeleton';

function computePriorPeriod(startDate: string, endDate: string) {
  const start = new Date(startDate);
  const end = new Date(endDate);
  const diffDays = Math.max(1, Math.round((end.getTime() - start.getTime()) / (1000 * 60 * 60 * 24)) + 1);
  const priorEnd = new Date(start);
  priorEnd.setUTCDate(priorEnd.getUTCDate() - 1);
  const priorStart = new Date(priorEnd);
  priorStart.setUTCDate(priorStart.getUTCDate() - diffDays + 1);
  return {
    startDate: priorStart.toISOString().slice(0, 10),
    endDate: priorEnd.toISOString().slice(0, 10),
  };
}

function calculateVariance(current: number, prior: number) {
  const diff = Number((current - prior).toFixed(2));
  if (prior === 0) {
    if (current === 0) return { diff: 0, label: '0.0%' };
    return { diff, label: '—' };
  }
  const pct = Number(((diff / Math.abs(prior)) * 100).toFixed(1));
  const sign = pct > 0 ? '+' : '';
  return { diff, label: `${sign}${pct.toFixed(1)}%` };
}

export function ProfitLossPage() {
  const { getProfitLoss } = useFinanceLedger('none');
  const [params, update] = useReportParams();
  const [dateFilter, setDateFilter] = useReportPeriod();
  const { startDate, endDate } = dateFilter;
  const comparePrior = params.get('compare') === '1';
  const validCurrent = validRange(dateFilter);
  const priorDefault = validCurrent ? computePriorPeriod(startDate, endDate) : { startDate: '', endDate: '' };
  const priorStart = params.get('priorStart') ?? priorDefault.startDate;
  const priorEnd = params.get('priorEnd') ?? priorDefault.endDate;
  const priorDateFilter = { startDate: priorStart, endDate: priorEnd };
  const validPrior = validRange(priorDateFilter) && priorEnd < startDate;
  const request = useCallback(() => getProfitLoss({ startDate, endDate }), [getProfitLoss, startDate, endDate]);
  const priorRequest = useCallback(() => getProfitLoss({ startDate: priorStart, endDate: priorEnd }), [getProfitLoss, priorStart, priorEnd]);
  const current = useReportData(validCurrent ? request : null);
  const prior = useReportData(validCurrent && comparePrior && validPrior ? priorRequest : null);
  const report = current.data;
  const priorReport = prior.data;
  const loading = current.loading || prior.loading;

  const collapsedSections = new Set((params.get('collapsed') ?? '').split(',').filter(Boolean));
  const toggleSection = (section: string) => {
    if (collapsedSections.has(section)) collapsedSections.delete(section);
    else collapsedSections.add(section);
    update({ collapsed: [...collapsedSections].join(',') || null });
  };

  const grossMarginPercent =
    report && report.totalRevenue > 0
      ? (report.grossProfit / report.totalRevenue) * 100
      : 0;

  const netMarginPercent =
    report && report.totalRevenue > 0
      ? (report.netOperatingProfit / report.totalRevenue) * 100
      : 0;


  // Helper maps for prior period item lookups
  const revenueItems = comparisonAccounts(report?.revenueItems, priorReport?.revenueItems);
  const cogsItems = comparisonAccounts(report?.cogsItems, priorReport?.cogsItems);
  const expenseItems = comparisonAccounts(report?.expenseItems, priorReport?.expenseItems);
  const priorRevenueMap = new Map((priorReport?.revenueItems || []).map((i) => [i.accountId, i.amount]));
  const priorCogsMap = new Map((priorReport?.cogsItems || []).map((i) => [i.accountId, i.amount]));
  const priorExpenseMap = new Map((priorReport?.expenseItems || []).map((i) => [i.accountId, i.amount]));

  const revVariance = calculateVariance(report?.totalRevenue || 0, priorReport?.totalRevenue || 0);
  const cogsVariance = calculateVariance(report?.totalCogs || 0, priorReport?.totalCogs || 0);
  const grossProfitVariance = calculateVariance(report?.grossProfit || 0, priorReport?.grossProfit || 0);
  const opexVariance = calculateVariance(report?.totalOperatingExpenses || 0, priorReport?.totalOperatingExpenses || 0);
  const netProfitVariance = calculateVariance(report?.netOperatingProfit || 0, priorReport?.netOperatingProfit || 0);

  return (
    <div className="space-y-6">
      {/* Back and Report Navigation Bar */}
      <div className="print:hidden">
        <ReportHeaderNav />
      </div>

      {/* Header */}
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-semibold tracking-tight text-slate-900">Profit & Loss (P&L) Statement</h1>
            <Badge variant="outline" className="bg-emerald-50 text-emerald-700 border-emerald-200 text-xs">
              Income Statement
            </Badge>
          </div>
          <p className="text-sm text-slate-500 mt-0.5">
            Review revenue, cost of goods sold, expenses, and net operating profit for the selected period.
          </p>
        </div>
      </div>

      <CorporateReportHeader
        showInWebPreview={false}
        title="Statement of Comprehensive Income (Profit & Loss)"
        subtitle="Review revenue, cost of goods sold, expenses, and net operating profit for the selected period."
        periodLabel={`Current Period: ${dateFilter.startDate} to ${dateFilter.endDate}${
          comparePrior ? ` | Prior Period: ${priorDateFilter.startDate} to ${priorDateFilter.endDate}` : ''
        }`}
      />

      <ReportDateFilterBar
        filter={dateFilter}
        onChange={setDateFilter}
        exportDisabled={loading || !report || (comparePrior && !priorReport)}
        exportDocument={() => profitLossDocument(report!, comparePrior ? priorReport ?? null : null)}
      >
        {/* Prior Period Comparison */}
        <div className="flex flex-wrap items-center gap-2">
          <label className="flex items-center gap-1.5 text-xs font-semibold text-slate-700 cursor-pointer select-none bg-slate-50 border border-slate-200 px-2.5 py-1.5 rounded-md">
            <input
              type="checkbox"
              checked={comparePrior}
              onChange={(e) => update({ compare: e.target.checked ? '1' : null })}
              className="h-3.5 w-3.5 rounded border-slate-300 text-primary focus:ring-primary cursor-pointer"
            />
            <GitCompare className="h-3.5 w-3.5 text-primary" />
            <span>Compare with Prior Period</span>
          </label>

          {comparePrior && (
            <div className="finance-date-range text-xs text-slate-600">
              <Input
                type="date" aria-label="Prior start date"
                value={priorDateFilter.startDate}
                onChange={(e) => update({ priorStart: e.target.value })}
                className="h-7 text-xs w-28"
              />
              <span className="text-slate-400">to</span>
              <Input
                type="date" aria-label="Prior end date"
                value={priorDateFilter.endDate}
                onChange={(e) => update({ priorEnd: e.target.value })}
                className="h-7 text-xs w-28"
              />
            </div>
          )}
        </div>

      </ReportDateFilterBar>

      {validCurrent && comparePrior && !validPrior && <p role="alert" className="text-sm text-destructive">Choose a valid prior period ending before the current period.</p>}
      {current.error || prior.error ? (
        <FinanceEmptyState title="Could not load the profit and loss report">
          <button type="button" className="font-medium text-primary hover:underline" onClick={() => { if (current.error) current.retry(); if (prior.error) prior.retry(); }}>Retry report</button>
        </FinanceEmptyState>
      ) : loading ? (
        <div className="space-y-6">
          <CardGridSkeleton count={3} />
          <TableLoadingSkeleton rows={10} cols={4} />
        </div>
      ) : report && (!comparePrior || priorReport) ? (
        <>
          {/* Summary KPI Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <Card className="p-4 border-slate-200">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500">Gross Revenue</span>
            <DollarSign className="h-4 w-4 text-primary" />
          </div>
          <div className="mt-2 flex items-baseline justify-between">
            <span className="text-2xl font-semibold text-slate-900 tabular-nums">
              {formatCurrency(report?.totalRevenue || 0)}
            </span>
            {comparePrior && (
              <Badge
                variant="outline"
                className={`text-[11px] font-semibold ${
                  revVariance.diff >= 0 ? 'bg-emerald-50 text-emerald-700 border-emerald-200' : 'bg-rose-50 text-rose-700 border-rose-200'
                }`}
              >
                Δ {revVariance.label}
              </Badge>
            )}
          </div>
        </Card>

        <Card className="p-4 border-slate-200">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500">Gross Profit</span>
            <TrendingUp className="h-4 w-4 text-primary" />
          </div>
          <div className="mt-2 flex items-baseline justify-between">
            <div>
              <span className="text-2xl font-semibold text-slate-900 tabular-nums">
                {formatCurrency(report?.grossProfit || 0)}
              </span>
              <span className="text-xs font-semibold text-primary ml-1.5">
                ({formatPercentage(grossMarginPercent)} Margin)
              </span>
            </div>
            {comparePrior && (
              <Badge
                variant="outline"
                className={`text-[11px] font-semibold ${
                  grossProfitVariance.diff >= 0 ? 'bg-emerald-50 text-emerald-700 border-emerald-200' : 'bg-rose-50 text-rose-700 border-rose-200'
                }`}
              >
                Δ {grossProfitVariance.label}
              </Badge>
            )}
          </div>
        </Card>

        <Card className="p-4 border-slate-200">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500">Net Operating Profit</span>
            <PieChart className="h-4 w-4 text-emerald-600" />
          </div>
          <div className="mt-2 flex items-baseline justify-between">
            <div>
              <span className="text-2xl font-semibold text-emerald-700 tabular-nums">
                {formatCurrency(report?.netOperatingProfit || 0)}
              </span>
              <span className="text-xs font-semibold text-emerald-600 ml-1.5">
                ({formatPercentage(netMarginPercent)} Margin)
              </span>
            </div>
            {comparePrior && (
              <Badge
                variant="outline"
                className={`text-[11px] font-semibold ${
                  netProfitVariance.diff >= 0 ? 'bg-emerald-50 text-emerald-700 border-emerald-200' : 'bg-rose-50 text-rose-700 border-rose-200'
                }`}
              >
                Δ {netProfitVariance.label}
              </Badge>
            )}
          </div>
        </Card>
      </div>

      {/* Structured Statement Table */}
      <Card className="overflow-hidden border-slate-200 bg-white shadow-xs">
        <div className="border-b border-slate-200 bg-slate-50 px-3 sm:px-6 py-4 flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-slate-800">
            Statement of Financial Performance ({dateFilter.startDate} to {dateFilter.endDate})
          </h2>
          {comparePrior && (
            <span className="text-xs font-medium text-primary bg-primary-light px-2 py-0.5 rounded border border-primary-border">
              Variance Active (Prior: {priorDateFilter.startDate} to {priorDateFilter.endDate})
            </span>
          )}
        </div>

        <div role="region" aria-label="Profit and loss statement" tabIndex={0} className="finance-report-scroll">
          <div className={comparePrior ? 'min-w-[38rem]' : 'finance-statement'}>
        {/* Comparative Table Header */}
        <div className="border-b border-slate-200 bg-slate-100/70 px-6 py-2.5 grid grid-cols-12 text-[11px] font-bold uppercase tracking-wider text-slate-600">
          <div className={comparePrior ? 'col-span-5' : 'col-span-8'}>Account / Category</div>
          <div className={`${comparePrior ? 'col-span-3' : 'col-span-4'} text-right`}>Current Period (LKR)</div>
          {comparePrior && (
            <>
              <div className="col-span-2 text-right">Prior Period (LKR)</div>
              <div className="col-span-2 text-right">Variance (Δ%)</div>
            </>
          )}
        </div>

        <div className="divide-y divide-slate-100 text-xs">
          {/* 1. Operating Revenue */}
          <div className="p-6 space-y-3">
            <button type="button" aria-expanded={!collapsedSections.has('revenue')}
              onClick={() => toggleSection('revenue')}
              className="w-full text-left grid grid-cols-12 items-center text-sm font-semibold text-slate-900 cursor-pointer select-none hover:text-primary transition-colors"
            >
              <span className={`${comparePrior ? 'col-span-5' : 'col-span-8'} flex items-center gap-2`}>
                {!collapsedSections.has('revenue') ? (
                  <ChevronDown className="h-4 w-4 text-slate-500" />
                ) : (
                  <ChevronRight className="h-4 w-4 text-slate-500" />
                )}
                <span className="text-indigo-900 font-semibold">1. Operating Revenue</span>
              </span>
              <span className={`${comparePrior ? 'col-span-3' : 'col-span-4'} text-right font-mono tabular-nums`}>
                {formatCurrency(report?.totalRevenue || 0)}
              </span>
              {comparePrior && (
                <>
                  <span className="col-span-2 text-right font-mono tabular-nums text-slate-600">
                    {formatCurrency(priorReport?.totalRevenue || 0)}
                  </span>
                  <span className="col-span-2 text-right font-mono font-bold tabular-nums">
                    <span className={revVariance.diff >= 0 ? 'text-emerald-600' : 'text-rose-600'}>
                      {revVariance.label}
                    </span>
                  </span>
                </>
              )}
            </button>

            {!collapsedSections.has('revenue') && (
              <div className="pl-6 space-y-1.5 text-slate-600 animate-in fade-in-50">
                {revenueItems.length === 0 ? (
                  <FinanceEmptyState title="No revenue recorded in selected date range" compact />
                ) : (
                  revenueItems.map((item) => {
                    const priorAmt = priorRevenueMap.get(item.accountId) || 0;
                    const variance = calculateVariance(item.amount, priorAmt);
                    return (
                      <div key={item.accountId} className="grid grid-cols-12 items-center py-1 border-b border-slate-50">
                        <div className={comparePrior ? 'col-span-5' : 'col-span-8'}>
                          <ReportLedgerLink
                            accountId={item.accountId} startDate={startDate} endDate={endDate}
                            className="flex items-center gap-2 hover:text-primary hover:underline transition-colors"
                          >
                            <span className="font-mono text-primary font-semibold">{item.code}</span>
                            <span className="font-medium text-slate-900">{item.accountName}</span>
                          </ReportLedgerLink>
                        </div>
                        <div className={`${comparePrior ? 'col-span-3' : 'col-span-4'} text-right font-mono font-medium text-slate-800 tabular-nums`}>
                          {formatCurrency(item.amount)}
                        </div>
                        {comparePrior && (
                          <>
                            <div className="col-span-2 text-right font-mono text-slate-500 tabular-nums">
                              {formatCurrency(priorAmt)}
                            </div>
                            <div className="col-span-2 text-right font-mono tabular-nums">
                              <span className={variance.diff >= 0 ? 'text-emerald-600' : 'text-rose-600'}>
                                {variance.label}
                              </span>
                            </div>
                          </>
                        )}
                      </div>
                    );
                  })
                )}
              </div>
            )}
          </div>

          {/* 2. Cost of Goods Sold */}
          <div className="p-6 space-y-3 bg-slate-50/40">
            <button type="button" aria-expanded={!collapsedSections.has('cogs')}
              onClick={() => toggleSection('cogs')}
              className="w-full text-left grid grid-cols-12 items-center text-sm font-semibold text-slate-900 cursor-pointer select-none hover:text-primary transition-colors"
            >
              <span className={`${comparePrior ? 'col-span-5' : 'col-span-8'} flex items-center gap-2`}>
                {!collapsedSections.has('cogs') ? (
                  <ChevronDown className="h-4 w-4 text-slate-500" />
                ) : (
                  <ChevronRight className="h-4 w-4 text-slate-500" />
                )}
                <span className="text-slate-800 font-semibold">2. Direct Cost of Goods Sold (COGS)</span>
              </span>
              <span className={`${comparePrior ? 'col-span-3' : 'col-span-4'} text-right font-mono text-slate-800 tabular-nums`}>
                ({formatCurrency(report?.totalCogs || 0)})
              </span>
              {comparePrior && (
                <>
                  <span className="col-span-2 text-right font-mono text-slate-600 tabular-nums">
                    ({formatCurrency(priorReport?.totalCogs || 0)})
                  </span>
                  <span className="col-span-2 text-right font-mono font-bold tabular-nums">
                    <span className={cogsVariance.diff <= 0 ? 'text-emerald-600' : 'text-rose-600'}>
                      {cogsVariance.label}
                    </span>
                  </span>
                </>
              )}
            </button>

            {!collapsedSections.has('cogs') && (
              <div className="pl-6 space-y-1.5 text-slate-600 animate-in fade-in-50">
                {cogsItems.length === 0 ? (
                  <FinanceEmptyState title="No COGS recognized in period" compact />
                ) : (
                  cogsItems.map((item) => {
                    const priorAmt = priorCogsMap.get(item.accountId) || 0;
                    const variance = calculateVariance(item.amount, priorAmt);
                    return (
                      <div key={item.accountId} className="grid grid-cols-12 items-center py-1 border-b border-slate-50">
                        <div className={comparePrior ? 'col-span-5' : 'col-span-8'}>
                          <ReportLedgerLink
                            accountId={item.accountId} startDate={startDate} endDate={endDate}
                            className="flex items-center gap-2 hover:text-primary hover:underline transition-colors"
                          >
                            <span className="font-mono text-primary font-semibold">{item.code}</span>
                            <span className="font-medium text-slate-900">{item.accountName}</span>
                          </ReportLedgerLink>
                        </div>
                        <div className={`${comparePrior ? 'col-span-3' : 'col-span-4'} text-right font-mono font-medium text-slate-800 tabular-nums`}>
                          {formatCurrency(item.amount)}
                        </div>
                        {comparePrior && (
                          <>
                            <div className="col-span-2 text-right font-mono text-slate-500 tabular-nums">
                              {formatCurrency(priorAmt)}
                            </div>
                            <div className="col-span-2 text-right font-mono tabular-nums">
                              <span className={variance.diff <= 0 ? 'text-emerald-600' : 'text-rose-600'}>
                                {variance.label}
                              </span>
                            </div>
                          </>
                        )}
                      </div>
                    );
                  })
                )}
              </div>
            )}
          </div>

          {/* Gross Profit Subtotal */}
          <div className="px-6 py-4 bg-primary-light/50 grid grid-cols-12 items-center text-sm font-semibold text-indigo-950 border-y border-primary-border/40">
            <div className={comparePrior ? 'col-span-5' : 'col-span-8'}>
              Gross Operating Profit (Revenue − COGS)
            </div>
            <div className={`${comparePrior ? 'col-span-3' : 'col-span-4'} text-right font-mono text-base tabular-nums font-semibold`}>
              {formatCurrency(report?.grossProfit || 0)}
            </div>
            {comparePrior && (
              <>
                <div className="col-span-2 text-right font-mono text-base text-slate-600 tabular-nums">
                  {formatCurrency(priorReport?.grossProfit || 0)}
                </div>
                <div className="col-span-2 text-right font-mono text-base font-bold tabular-nums">
                  <span className={grossProfitVariance.diff >= 0 ? 'text-emerald-600' : 'text-rose-600'}>
                    {grossProfitVariance.label}
                  </span>
                </div>
              </>
            )}
          </div>

          {/* 3. Operating Expenses */}
          <div className="p-6 space-y-3">
            <button type="button" aria-expanded={!collapsedSections.has('expenses')}
              onClick={() => toggleSection('expenses')}
              className="w-full text-left grid grid-cols-12 items-center text-sm font-semibold text-slate-900 cursor-pointer select-none hover:text-primary transition-colors"
            >
              <span className={`${comparePrior ? 'col-span-5' : 'col-span-8'} flex items-center gap-2`}>
                {!collapsedSections.has('expenses') ? (
                  <ChevronDown className="h-4 w-4 text-slate-500" />
                ) : (
                  <ChevronRight className="h-4 w-4 text-slate-500" />
                )}
                <span className="text-rose-900 font-semibold">3. Operating Expenses &amp; Overheads</span>
              </span>
              <span className={`${comparePrior ? 'col-span-3' : 'col-span-4'} text-right font-mono text-rose-700 tabular-nums`}>
                ({formatCurrency(report?.totalOperatingExpenses || 0)})
              </span>
              {comparePrior && (
                <>
                  <span className="col-span-2 text-right font-mono text-rose-600/80 tabular-nums">
                    ({formatCurrency(priorReport?.totalOperatingExpenses || 0)})
                  </span>
                  <span className="col-span-2 text-right font-mono font-bold tabular-nums">
                    <span className={opexVariance.diff <= 0 ? 'text-emerald-600' : 'text-rose-600'}>
                      {opexVariance.label}
                    </span>
                  </span>
                </>
              )}
            </button>

            {!collapsedSections.has('expenses') && (
              <div className="pl-6 space-y-1.5 text-slate-600 animate-in fade-in-50">
                {expenseItems.length === 0 ? (
                  <FinanceEmptyState title="No operating expenses in period" compact />
                ) : (
                  expenseItems.map((item) => {
                    const priorAmt = priorExpenseMap.get(item.accountId) || 0;
                    const variance = calculateVariance(item.amount, priorAmt);
                    return (
                      <div key={item.accountId} className="grid grid-cols-12 items-center py-1 border-b border-slate-50">
                        <div className={comparePrior ? 'col-span-5' : 'col-span-8'}>
                          <ReportLedgerLink
                            accountId={item.accountId} startDate={startDate} endDate={endDate}
                            className="flex items-center gap-2 hover:text-primary hover:underline transition-colors"
                          >
                            <span className="font-mono text-primary font-semibold">{item.code}</span>
                            <span className="font-medium text-slate-900">{item.accountName}</span>
                          </ReportLedgerLink>
                        </div>
                        <div className={`${comparePrior ? 'col-span-3' : 'col-span-4'} text-right font-mono font-medium text-slate-800 tabular-nums`}>
                          {formatCurrency(item.amount)}
                        </div>
                        {comparePrior && (
                          <>
                            <div className="col-span-2 text-right font-mono text-slate-500 tabular-nums">
                              {formatCurrency(priorAmt)}
                            </div>
                            <div className="col-span-2 text-right font-mono tabular-nums">
                              <span className={variance.diff <= 0 ? 'text-emerald-600' : 'text-rose-600'}>
                                {variance.label}
                              </span>
                            </div>
                          </>
                        )}
                      </div>
                    );
                  })
                )}
              </div>
            )}
          </div>

          {/* Net Operating Profit Final Total */}
          <div className="px-6 py-5 bg-emerald-50 grid grid-cols-12 items-center text-base font-semibold text-emerald-950 border-t-2 border-emerald-300">
            <div className={`${comparePrior ? 'col-span-5' : 'col-span-8'} flex items-center gap-2`}>
              <span>Net Operating Profit (Bottom Line)</span>
            </div>
            <div className={`${comparePrior ? 'col-span-3' : 'col-span-4'} text-right font-mono text-xl text-emerald-800 tabular-nums font-semibold`}>
              {formatCurrency(report?.netOperatingProfit || 0)}
            </div>
            {comparePrior && (
              <>
                <div className="col-span-2 text-right font-mono text-xl text-emerald-700/80 tabular-nums">
                  {formatCurrency(priorReport?.netOperatingProfit || 0)}
                </div>
                <div className="col-span-2 text-right font-mono text-xl font-bold tabular-nums">
                  <span className={netProfitVariance.diff >= 0 ? 'text-emerald-700' : 'text-rose-600'}>
                    {netProfitVariance.label}
                  </span>
                </div>
              </>
            )}
          </div>
        </div>
          </div>
        </div>
      </Card>
        </>
      ) : null}

      {/* Corporate Sign-Off Block */}
    </div>
  );
}
