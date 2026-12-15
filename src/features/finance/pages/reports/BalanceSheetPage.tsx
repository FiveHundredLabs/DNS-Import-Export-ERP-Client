import { FinanceEmptyState } from '../../components/FinanceEmptyState';
import { useCallback } from 'react';
import { useFinanceLedger } from '../../hooks/useFinanceLedger';
import { ReportHeaderNav, ReportLedgerLink } from './ReportHeaderNav';
import { comparisonAccounts, isDate, reportToday, useReportData, useReportParams } from './reportFilters';
import { CorporateReportHeader } from '../../components/CorporateReportHeader';
import { balanceSheetDocument } from '../../services/financeExportDocuments';
import { DocumentExportActions } from '../../../../components/common/DocumentExportActions';
import { formatCurrency, formatDate } from '../../../../utils/formatters';
import {
  Scale,
  CheckCircle2,
  AlertTriangle,
  Calendar,
  ShieldCheck,
  ChevronDown,
  ChevronRight,
  GitCompare,
} from 'lucide-react';
import { Card } from '../../../../components/ui/card';
import { Badge } from '../../../../components/ui/badge';
import { Input } from '../../../../components/ui/input';
import { TableLoadingSkeleton, CardGridSkeleton } from '../../../../components/common/LoadingSkeleton';

function computePriorDate(asOfDate: string): string {
  const d = new Date(asOfDate);
  // Default to end of prior month
  d.setUTCDate(0);
  return d.toISOString().slice(0, 10);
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

export function BalanceSheetPage() {
  const { getBalanceSheet } = useFinanceLedger('none');
  const [params, update] = useReportParams();
  const asOfDate = params.get('asOf') ?? reportToday();
  const validCurrent = isDate(asOfDate);
  const comparePrior = params.get('compare') === '1';
  const priorAsOfDate = params.get('priorAsOf') ?? (validCurrent ? computePriorDate(asOfDate) : '');
  const validPrior = isDate(priorAsOfDate) && priorAsOfDate < asOfDate;
  const request = useCallback(() => getBalanceSheet(asOfDate), [getBalanceSheet, asOfDate]);
  const priorRequest = useCallback(() => getBalanceSheet(priorAsOfDate), [getBalanceSheet, priorAsOfDate]);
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

  const currentAssets = comparisonAccounts(report?.currentAssets, priorReport?.currentAssets);
  const nonCurrentAssets = comparisonAccounts(report?.nonCurrentAssets, priorReport?.nonCurrentAssets);
  const currentLiabilities = comparisonAccounts(report?.currentLiabilities, priorReport?.currentLiabilities);
  const longTermLiabilities = comparisonAccounts(report?.longTermLiabilities, priorReport?.longTermLiabilities);
  const equityItems = comparisonAccounts(report?.equityItems, priorReport?.equityItems);
  const priorItemMap = new Map<string, number>();
  if (priorReport) {
    [
      ...priorReport.currentAssets,
      ...priorReport.nonCurrentAssets,
      ...priorReport.currentLiabilities,
      ...priorReport.longTermLiabilities,
      ...priorReport.equityItems,
    ].forEach((i) => priorItemMap.set(i.accountId, i.amount));
  }

  const assetsVariance = calculateVariance(report?.totalAssets || 0, priorReport?.totalAssets || 0);
  const liabEqVariance = calculateVariance(
    report?.totalLiabilitiesAndEquity || 0,
    priorReport?.totalLiabilitiesAndEquity || 0
  );
  const curAssetsVariance = calculateVariance(
    report?.totalCurrentAssets || 0,
    priorReport?.totalCurrentAssets || 0
  );
  const nonCurAssetsVariance = calculateVariance(
    report?.totalNonCurrentAssets || 0,
    priorReport?.totalNonCurrentAssets || 0
  );
  const curLiabVariance = calculateVariance(
    report?.totalCurrentLiabilities || 0,
    priorReport?.totalCurrentLiabilities || 0
  );
  const equityVariance = calculateVariance(
    report?.totalEquity || 0,
    priorReport?.totalEquity || 0
  );

  return (
    <div className="space-y-6">
      {/* Back and Report Navigation Bar */}
      <div className="print:hidden">
        <ReportHeaderNav />
      </div>

      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-semibold tracking-tight text-slate-900">Balance Sheet Statement</h1>
            <Badge variant="outline" className="bg-primary-light text-primary-text border-primary-border text-xs">
              Statement of Financial Position
            </Badge>
          </div>
          <p className="text-sm text-slate-500 mt-0.5">
            Review assets, liabilities, and equity at the selected cutoff.
          </p>
        </div>
      </div>

      <CorporateReportHeader
        showInWebPreview={false}
        title="Statement of Financial Position (Balance Sheet)"
        subtitle="Review assets, liabilities, and equity at the selected cutoff."
        periodLabel={`As of: ${asOfDate}${comparePrior ? ` | Prior As of: ${priorAsOfDate}` : ''}`}
      />

      {/* Controls & Compare Toggle Bar */}
      <div className="finance-report-toolbar justify-between p-3 bg-white border border-slate-200 rounded-lg shadow-2xs print:hidden">
        <div className="finance-report-actions">
          <label className="flex flex-wrap items-center gap-2 text-xs">
            <Calendar className="h-4 w-4 text-slate-400" />
            <span className="text-slate-600 font-medium">As of Date:</span>
            <Input
              type="date" aria-label="As of date"
              value={asOfDate}
              onChange={(e) => update({ asOf: e.target.value, priorAsOf: null })}
              className="h-8 w-36 text-xs"
            />
          </label>

          <label className="flex flex-wrap items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={comparePrior}
              onChange={(e) => update({ compare: e.target.checked ? '1' : null })}
              className="h-4 w-4 rounded border-slate-300 text-primary focus:ring-primary cursor-pointer"
            />
            <GitCompare className="h-4 w-4 text-primary" />
            <span>Compare with Prior Period</span>
          </label>

          {comparePrior && (
            <label className="flex flex-wrap items-center gap-1.5 text-xs text-slate-600">
              <span className="text-[11px] font-medium text-slate-400">Prior Date:</span>
              <Input
                type="date" aria-label="Prior as of date"
                value={priorAsOfDate}
                onChange={(e) => update({ priorAsOf: e.target.value })}
                className="h-8 w-36 text-xs"
              />
            </label>
          )}
        </div>

        <DocumentExportActions
          disabled={loading || !report || (comparePrior && !priorReport)}
          load={() => balanceSheetDocument(report!, comparePrior ? priorReport ?? null : null)}
        />
      </div>

      {!validCurrent && <p role="alert" className="text-sm text-destructive">Choose a valid as-of date.</p>}
      {validCurrent && comparePrior && !validPrior && <p role="alert" className="text-sm text-destructive">Choose a valid prior period ending before the current as-of date.</p>}
      {current.error || prior.error ? (
        <FinanceEmptyState title="Could not load the balance sheet">
          <button type="button" className="font-medium text-primary hover:underline" onClick={() => { if (current.error) current.retry(); if (prior.error) prior.retry(); }}>Retry report</button>
        </FinanceEmptyState>
      ) : loading ? (
        <div className="space-y-6">
          <CardGridSkeleton count={4} />
          <TableLoadingSkeleton rows={10} cols={4} />
        </div>
      ) : report && (!comparePrior || priorReport) ? (
        <>
          {/* Real-Time Mathematical Integrity Status Bar */}
      <Card
        className={`p-4 border ${
          report?.isBalanced
            ? 'bg-emerald-50/70 border-emerald-200 text-emerald-950'
            : 'bg-rose-50/70 border-rose-200 text-rose-950'
        }`}
      >
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div
              className={`flex h-10 w-10 items-center justify-center rounded-lg ${
                report?.isBalanced ? 'bg-emerald-600 text-white' : 'bg-rose-600 text-white animate-pulse'
              }`}
            >
              {report?.isBalanced ? (
                <Scale className="h-5 w-5" />
              ) : (
                <AlertTriangle className="h-5 w-5" />
              )}
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-semibold text-sm">
                  {report?.isBalanced
                    ? 'Balance Sheet Reconciled (Assets = Liab + Equity)'
                    : 'Balance Sheet Discrepancy Detected'}
                </span>
                <Badge
                  variant="outline"
                  className={
                    report?.isBalanced
                      ? 'border-emerald-300 bg-white text-emerald-800 text-[10px]'
                      : 'border-rose-300 bg-white text-rose-800 text-[10px]'
                  }
                >
                  {report?.isBalanced ? 'Balanced' : 'Out of Balance'}
                </Badge>
              </div>
              <p className="text-xs text-slate-600 mt-0.5">
                {report?.isBalanced
                  ? `Assets of ${formatCurrency(report?.totalAssets || 0)} strictly match total liabilities and equity with zero variance.`
                  : `Discrepancy of ${formatCurrency(report?.discrepancy || 0)}. Total Assets (${formatCurrency(report?.totalAssets || 0)}) vs Total Liab+Equity (${formatCurrency(report?.totalLiabilitiesAndEquity || 0)}).`}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <div className="text-right">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 block">
                Total Assets
              </span>
              <span className="text-lg font-bold font-mono tabular-nums text-slate-900">
                {formatCurrency(report?.totalAssets || 0)}
              </span>
            </div>
            {comparePrior && (
              <Badge
                variant="outline"
                className={`text-[11px] font-semibold ${
                  assetsVariance.diff >= 0
                    ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                    : 'bg-rose-50 text-rose-700 border-rose-200'
                }`}
              >
                Δ {assetsVariance.label}
              </Badge>
            )}
          </div>
        </div>
      </Card>

      {/* Two Column Balance Sheet Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* LEFT COLUMN: ASSETS */}
        <div className="space-y-4">
          <Card className="overflow-hidden border-slate-200 bg-white shadow-2xs">
            <div className="border-b border-slate-200 bg-slate-50 px-5 py-3.5 flex justify-between items-center">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-bold text-sm text-slate-900 uppercase tracking-wider">
                  Assets (Economic Resources)
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-mono text-sm font-bold text-slate-900 tabular-nums">
                  {formatCurrency(report?.totalAssets || 0)}
                </span>
                {comparePrior && (
                  <Badge variant="outline" className="text-[10px] font-bold">
                    Δ {assetsVariance.label}
                  </Badge>
                )}
              </div>
            </div>

            <div className="p-5 space-y-4 text-xs">
              {/* Current Assets */}
              <div className="space-y-2">
                <button type="button" aria-expanded={!collapsedSections.has('currentAssets')}
                  onClick={() => toggleSection('currentAssets')}
                  className="w-full text-left flex justify-between items-center font-semibold text-slate-800 border-b border-slate-100 pb-1 cursor-pointer select-none hover:text-primary transition-colors"
                >
                  <span className="flex items-center gap-1.5">
                    {!collapsedSections.has('currentAssets') ? (
                      <ChevronDown className="h-3.5 w-3.5 text-slate-500" />
                    ) : (
                      <ChevronRight className="h-3.5 w-3.5 text-slate-500" />
                    )}
                    <span>Current Assets (Liquidity &amp; Working Capital)</span>
                  </span>
                  <span className="flex flex-wrap items-center gap-2">
                    <span className="tabular-nums font-semibold">{formatCurrency(report?.totalCurrentAssets || 0)}</span>
                    {comparePrior && (
                      <span className="text-[10px] text-slate-500">Δ {curAssetsVariance.label}</span>
                    )}
                  </span>
                </button>

                {!collapsedSections.has('currentAssets') && (
                  <div className="space-y-1.5 pl-5 animate-in fade-in-50">
                    {currentAssets.length === 0 ? (
                      <FinanceEmptyState title="No current assets recorded" compact />
                    ) : (
                      currentAssets.map((item) => {
                        const priorVal = priorItemMap.get(item.accountId) || 0;
                        const v = calculateVariance(item.amount, priorVal);
                        return (
                          <div key={item.accountId} className="flex justify-between items-center text-slate-600">
                            <ReportLedgerLink
                              accountId={item.accountId} startDate={asOfDate.slice(0, 4) + '-01-01'} endDate={asOfDate}
                              className="flex flex-wrap items-center gap-2 hover:text-primary hover:underline transition-colors"
                            >
                              <span className="tabular-nums text-primary font-medium">{item.code}</span>
                              <span className="font-medium text-slate-900">{item.accountName}</span>
                            </ReportLedgerLink>
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="tabular-nums text-slate-800 font-medium">
                                {formatCurrency(item.amount)}
                              </span>
                              {comparePrior && (
                                <span className={`text-[10px] tabular-nums ${v.diff >= 0 ? 'text-emerald-600' : 'text-rose-600'}`}>
                                  ({v.label})
                                </span>
                              )}
                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>
                )}
              </div>

              {/* Non-Current Assets */}
              <div className="space-y-2 pt-2 border-t border-slate-100">
                <button type="button" aria-expanded={!collapsedSections.has('nonCurrentAssets')}
                  onClick={() => toggleSection('nonCurrentAssets')}
                  className="w-full text-left flex justify-between items-center font-semibold text-slate-800 border-b border-slate-100 pb-1 cursor-pointer select-none hover:text-primary transition-colors"
                >
                  <span className="flex items-center gap-1.5">
                    {!collapsedSections.has('nonCurrentAssets') ? (
                      <ChevronDown className="h-3.5 w-3.5 text-slate-500" />
                    ) : (
                      <ChevronRight className="h-3.5 w-3.5 text-slate-500" />
                    )}
                    <span>Non-Current Assets (Fixed Capital &amp; Equipment)</span>
                  </span>
                  <span className="flex flex-wrap items-center gap-2">
                    <span className="tabular-nums font-semibold">{formatCurrency(report?.totalNonCurrentAssets || 0)}</span>
                    {comparePrior && (
                      <span className="text-[10px] text-slate-500">Δ {nonCurAssetsVariance.label}</span>
                    )}
                  </span>
                </button>

                {!collapsedSections.has('nonCurrentAssets') && (
                  <div className="space-y-1.5 pl-5 animate-in fade-in-50">
                    {nonCurrentAssets.length === 0 ? (
                      <FinanceEmptyState title="No non-current capital assets" compact />
                    ) : (
                      nonCurrentAssets.map((item) => {
                        const priorVal = priorItemMap.get(item.accountId) || 0;
                        const v = calculateVariance(item.amount, priorVal);
                        return (
                          <div key={item.accountId} className="flex justify-between items-center text-slate-600">
                            <ReportLedgerLink
                              accountId={item.accountId} startDate={asOfDate.slice(0, 4) + '-01-01'} endDate={asOfDate}
                              className="flex flex-wrap items-center gap-2 hover:text-primary hover:underline transition-colors"
                            >
                              <span className="tabular-nums text-primary font-medium">{item.code}</span>
                              <span className="font-medium text-slate-900">{item.accountName}</span>
                            </ReportLedgerLink>
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="tabular-nums text-slate-800 font-medium">
                                {formatCurrency(item.amount)}
                              </span>
                              {comparePrior && (
                                <span className={`text-[10px] tabular-nums ${v.diff >= 0 ? 'text-emerald-600' : 'text-rose-600'}`}>
                                  ({v.label})
                                </span>
                              )}
                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>
                )}
              </div>
            </div>

            {/* Total Assets Footnote */}
            <div className="border-t-2 border-slate-300 bg-slate-50 px-5 py-3 flex justify-between items-center text-sm font-semibold text-slate-900">
              <span className="uppercase tracking-wider">Total Assets</span>
              <span className="tabular-nums text-base font-semibold">
                {formatCurrency(report?.totalAssets || 0)}
              </span>
            </div>
          </Card>
        </div>

        {/* RIGHT COLUMN: LIABILITIES & EQUITY */}
        <div className="space-y-4">
          <Card className="overflow-hidden border-slate-200 bg-white shadow-2xs">
            <div className="border-b border-slate-200 bg-slate-50 px-5 py-3.5 flex justify-between items-center">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-bold text-sm text-slate-900 uppercase tracking-wider">
                  Liabilities &amp; Shareholder Equity
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-mono text-sm font-bold text-slate-900 tabular-nums">
                  {formatCurrency(report?.totalLiabilitiesAndEquity || 0)}
                </span>
                {comparePrior && (
                  <Badge variant="outline" className="text-[10px] font-bold">
                    Δ {liabEqVariance.label}
                  </Badge>
                )}
              </div>
            </div>

            <div className="p-5 space-y-4 text-xs">
              {/* Current Liabilities */}
              <div className="space-y-2">
                <button type="button" aria-expanded={!collapsedSections.has('currentLiabilities')}
                  onClick={() => toggleSection('currentLiabilities')}
                  className="w-full text-left flex justify-between items-center font-semibold text-slate-800 border-b border-slate-100 pb-1 cursor-pointer select-none hover:text-primary transition-colors"
                >
                  <span className="flex items-center gap-1.5">
                    {!collapsedSections.has('currentLiabilities') ? (
                      <ChevronDown className="h-3.5 w-3.5 text-slate-500" />
                    ) : (
                      <ChevronRight className="h-3.5 w-3.5 text-slate-500" />
                    )}
                    <span>Current Liabilities (Trade &amp; Statutory Payables)</span>
                  </span>
                  <span className="flex flex-wrap items-center gap-2">
                    <span className="tabular-nums font-semibold">{formatCurrency(report?.totalCurrentLiabilities || 0)}</span>
                    {comparePrior && (
                      <span className="text-[10px] text-slate-500">Δ {curLiabVariance.label}</span>
                    )}
                  </span>
                </button>

                {!collapsedSections.has('currentLiabilities') && (
                  <div className="space-y-1.5 pl-5 animate-in fade-in-50">
                    {currentLiabilities.length === 0 ? (
                      <FinanceEmptyState title="No short-term liabilities" compact />
                    ) : (
                      currentLiabilities.map((item) => {
                        const priorVal = priorItemMap.get(item.accountId) || 0;
                        const v = calculateVariance(item.amount, priorVal);
                        return (
                          <div key={item.accountId} className="flex justify-between items-center text-slate-600">
                            <ReportLedgerLink
                              accountId={item.accountId} startDate={asOfDate.slice(0, 4) + '-01-01'} endDate={asOfDate}
                              className="flex flex-wrap items-center gap-2 hover:text-primary hover:underline transition-colors"
                            >
                              <span className="tabular-nums text-primary font-medium">{item.code}</span>
                              <span className="font-medium text-slate-900">{item.accountName}</span>
                            </ReportLedgerLink>
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="tabular-nums text-slate-800 font-medium">
                                {formatCurrency(item.amount)}
                              </span>
                              {comparePrior && (
                                <span className={`text-[10px] tabular-nums ${v.diff <= 0 ? 'text-emerald-600' : 'text-rose-600'}`}>
                                  ({v.label})
                                </span>
                              )}
                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>
                )}
              </div>

              {/* Long-Term Liabilities */}
              <div className="space-y-2 pt-2 border-t border-slate-100">
                <button type="button" aria-expanded={!collapsedSections.has('longTermLiabilities')}
                  onClick={() => toggleSection('longTermLiabilities')}
                  className="w-full text-left flex justify-between items-center font-semibold text-slate-800 border-b border-slate-100 pb-1 cursor-pointer select-none hover:text-primary transition-colors"
                >
                  <span className="flex items-center gap-1.5">
                    {!collapsedSections.has('longTermLiabilities') ? (
                      <ChevronDown className="h-3.5 w-3.5 text-slate-500" />
                    ) : (
                      <ChevronRight className="h-3.5 w-3.5 text-slate-500" />
                    )}
                    <span>Long-Term Debt &amp; Liabilities</span>
                  </span>
                  <span className="tabular-nums font-semibold">{formatCurrency(report?.totalLongTermLiabilities || 0)}</span>
                </button>

                {!collapsedSections.has('longTermLiabilities') && (
                  <div className="space-y-1.5 pl-5 animate-in fade-in-50">
                    {longTermLiabilities.length === 0 ? (
                      <FinanceEmptyState title="No long-term debt liabilities" compact />
                    ) : (
                      longTermLiabilities.map((item) => {
                        const priorVal = priorItemMap.get(item.accountId) ?? 0;
                        return (
                        <div key={item.accountId} className="flex justify-between items-center text-slate-600">
                          <ReportLedgerLink
                            accountId={item.accountId} startDate={asOfDate.slice(0, 4) + '-01-01'} endDate={asOfDate}
                            className="flex flex-wrap items-center gap-2 hover:text-primary hover:underline transition-colors"
                          >
                            <span className="tabular-nums text-primary font-medium">{item.code}</span>
                            <span className="font-medium text-slate-900">{item.accountName}</span>
                          </ReportLedgerLink>
                          <div className="text-right tabular-nums">
                            <div>{formatCurrency(item.amount)}</div>
                            {comparePrior && <div className="text-xs text-muted-foreground">Prior {formatCurrency(priorVal)}</div>}
                          </div>
                        </div>
                        );
                      })
                    )}
                  </div>
                )}
              </div>

              {/* Owner's Equity & Reserves */}
              <div className="space-y-2 pt-2 border-t border-slate-100">
                <button type="button" aria-expanded={!collapsedSections.has('equity')}
                  onClick={() => toggleSection('equity')}
                  className="w-full text-left flex justify-between items-center font-semibold text-slate-800 border-b border-slate-100 pb-1 cursor-pointer select-none hover:text-primary transition-colors"
                >
                  <span className="flex items-center gap-1.5">
                    {!collapsedSections.has('equity') ? (
                      <ChevronDown className="h-3.5 w-3.5 text-slate-500" />
                    ) : (
                      <ChevronRight className="h-3.5 w-3.5 text-slate-500" />
                    )}
                    <span>Owner's Equity &amp; Reserves</span>
                  </span>
                  <span className="flex flex-wrap items-center gap-2">
                    <span className="tabular-nums font-semibold">{formatCurrency(report?.totalEquity || 0)}</span>
                    {comparePrior && (
                      <span className="text-[10px] text-slate-500">Δ {equityVariance.label}</span>
                    )}
                  </span>
                </button>

                {!collapsedSections.has('equity') && (
                  <div className="space-y-1.5 pl-5 animate-in fade-in-50">
                    {equityItems.map((item) => {
                      const priorVal = priorItemMap.get(item.accountId) || 0;
                      const v = calculateVariance(item.amount, priorVal);
                      return (
                        <div key={item.accountId} className="flex justify-between items-center text-slate-600">
                          <ReportLedgerLink
                            accountId={item.accountId} startDate={asOfDate.slice(0, 4) + '-01-01'} endDate={asOfDate}
                            className="flex flex-wrap items-center gap-2 hover:text-primary hover:underline transition-colors"
                          >
                            <span className="tabular-nums text-primary font-medium">{item.code}</span>
                            <span className="font-medium text-slate-900">{item.accountName}</span>
                          </ReportLedgerLink>
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="tabular-nums text-slate-800 font-medium">{formatCurrency(item.amount)}</span>
                            {comparePrior && (
                              <span className={`text-[10px] tabular-nums ${v.diff >= 0 ? 'text-emerald-600' : 'text-rose-600'}`}>
                                ({v.label})
                              </span>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>

            {/* Total Liabilities & Equity Footnote */}
            <div className="border-t-2 border-slate-300 bg-slate-50 px-5 py-3 flex justify-between items-center text-sm font-semibold text-slate-900">
              <span className="uppercase tracking-wider">Total Liabilities &amp; Equity</span>
              <span className="tabular-nums text-base font-semibold">
                {formatCurrency(report?.totalLiabilitiesAndEquity || 0)}
              </span>
            </div>
          </Card>
        </div>
      </div>
        </>
      ) : null}

      {/* Corporate Sign-Off Block */}
    </div>
  );
}
