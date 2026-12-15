import { buildEntryNavigationState } from '../../../utils/navigationContext';
import type { ReactNode } from 'react';
import { useIsFetching, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, Navigate, useLocation, useSearchParams } from 'react-router-dom';
import {
  ArrowUpRight, BookOpen, CheckCircle2, ClipboardCheck, Receipt,
  HandCoins, Landmark, PackageCheck, TrendingUp, type LucideIcon,
} from 'lucide-react';
import { journalsApi } from '../../../api/finance/journals/journals.api';
import { journalKeys } from '../../../api/finance/journals/journals.hooks';
import { reportsKeys, useBalanceSheetReport, useProfitLossReport } from '../../../api/finance/reports/reports.hooks';
import { useGrns } from '../../../api/grns/grns.hooks';
import { useFinanceHandovers } from '../../../api/invoice-payments';
import type { DashboardRange } from '../../../api/dashboards/dashboards.types';
import { ExecutiveHeader } from '../../dashboard/components/executive/ExecutiveHeader';
import { ExecutiveKpiCard } from '../../dashboard/components/executive/ExecutiveKpiCard';
import { ExecutiveChartCard } from '../../dashboard/components/executive/ExecutiveChartCard';
import { formatCompactLkr, useExecutiveChartPalette } from '../../dashboard/components/executive/dashboardChartPalette';
import { FinanceOperatingTrend, financeReportPeriods } from '../components/FinanceOperatingTrend';
import { FinanceDistribution, type FinanceDistributionRow } from '../components/FinanceDistribution';
import { financeChartColors } from '../components/financeChartColors';
import { useAuth } from '../../../hooks/useAuth';
import { formatCurrency, formatDate } from '../../../utils/formatters';

const handoverPath = '/finance/income?tab=handovers';
const journalPath = '/finance/journal/new';
const previewSize = 4;
const kpiCardClass = 'p-3 sm:p-5 [&_.font-mono]:text-lg sm:[&_.font-mono]:text-2xl';

const linkClass = 'rounded-sm text-sm font-semibold text-primary underline-offset-4 hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary';

type PendingRow = {
  id: string;
  title: string;
  detail?: string | null;
  value?: string;
  href: string;
};

function PanelState({ loading, error, retry, children }: {
  loading: boolean;
  error: boolean;
  retry: () => void;
  children: ReactNode;
}) {
  if (loading) {
    return <p role="status" className="animate-pulse px-5 py-6 text-sm text-slate-500 motion-reduce:animate-none">Loading…</p>;
  }
  if (error) {
    return (
      <div role="alert" className="flex flex-wrap items-center gap-3 px-5 py-6 text-sm">
        <span className="text-rose-700">Could not load this data.</span>
        <button type="button" className={linkClass} onClick={retry}>Retry</button>
      </div>
    );
  }
  return <>{children}</>;
}

function AmountChart({ rows }: { rows: FinanceDistributionRow[] }) {
  const min = Math.min(0, ...rows.map(({ value }) => value));
  const max = Math.max(0, ...rows.map(({ value }) => value));
  const range = max - min || 1;
  const zero = (-min / range) * 100;

  return (
    <dl className="space-y-3.5 px-5 py-4">
      {rows.map(({ label, value, color }) => (
        <div key={label} className="relative grid grid-cols-[minmax(0,1fr)_auto] items-start gap-x-3 pb-4 text-sm">
          <dt className="font-medium text-slate-700">{label}</dt>
          <dd className="break-all text-right font-semibold tabular-nums text-slate-900">
            {formatCurrency(value)}
            <span aria-hidden="true" className="absolute inset-x-0 bottom-0 h-2.5 rounded-sm bg-slate-100">
              <span className="absolute inset-y-0 rounded-sm" style={{
                backgroundColor: color,
                left: `${((Math.min(0, value) - min) / range) * 100}%`,
                width: `${(Math.abs(value) / range) * 100}%`,
              }} />
              {min < 0 && max > 0 && (
                <span className="absolute inset-y-[-2px] border-l border-slate-500" style={{ left: `${zero}%` }} />
              )}
            </span>
          </dd>
        </div>
      ))}
    </dl>
  );
}

function LedgerOverview() {
  const [params, setParams] = useSearchParams();
  const requestedRange = params.get('range');
  const range: DashboardRange = requestedRange === '7d' || requestedRange === '90d' || requestedRange === '12m' ? requestedRange : '30d';
  function setRange(value: DashboardRange) {
    setParams((existing) => {
      const updated = new URLSearchParams(existing);
      if (value === '30d') updated.delete('range');
      else updated.set('range', value);
      return updated;
    }, { replace: true, preventScrollReset: true });
  }
  const periods = financeReportPeriods(range);
  const profit = useProfitLossReport({
    startDate: periods[0].startDate,
    endDate: periods[periods.length - 1].endDate,
  });
  const balance = useBalanceSheetReport();
  const client = useQueryClient();
  const isRefreshing = useIsFetching({ queryKey: reportsKeys.all }) > 0;
  const palette = useExecutiveChartPalette();
  const pnl = profit.data;
  const sheet = balance.data;
  const cash = sheet?.assets.accounts.find((account) => account.accountCode === '1010');
  const receivables = sheet?.assets.accounts.find((account) => account.accountCode === '1020');
  const grni = sheet?.liabilities.accounts.find((account) => account.accountCode === '2110');
  const netProfit = pnl && Number(pnl.netProfit);
  const grossMargin = pnl && Number(pnl.revenue.total) > 0
    ? (Number(pnl.grossProfit) / Number(pnl.revenue.total)) * 100
    : undefined;
  const balanceDate = sheet ? `As of ${formatDate(sheet.asAtDate)}` : undefined;
  const costRows = pnl ? [
    { label: 'Cost of goods sold', value: Number(pnl.costOfGoodsSold.total), color: financeChartColors.costs },
    { label: 'Operating expenses', value: Number(pnl.operatingExpenses.total), color: financeChartColors.operatingExpenses },
  ] : [];
  const balanceValue = (amount?: string) => sheet ? formatCompactLkr(Number(amount ?? 0)) : '—';

  return (
    <>
      <ExecutiveHeader title="Finance Overview" roleBadge="Finance · Financial Operations"
        subtitle="Operating performance, ledger balances and pending finance work."
        range={range} onRangeChange={setRange}
        isRefreshing={isRefreshing}
        onRefresh={() => void client.refetchQueries({ type: 'active', queryKey: reportsKeys.all })} />

      <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4" aria-label="Key financial balances">
        <ExecutiveKpiCard className={kpiCardClass} label="Cash & bank" value={balanceValue(cash?.netAmount)}
          icon={Landmark} accent="primary" sublabel="Ledger account 1010" />
        <ExecutiveKpiCard className={kpiCardClass} label="Trade receivables" value={balanceValue(receivables?.netAmount)}
          icon={HandCoins} accent="teal" sublabel="Ledger account 1020" />
        <ExecutiveKpiCard className={kpiCardClass} label="Goods received, not invoiced" value={balanceValue(grni?.netAmount)}
          icon={PackageCheck} accent="amber" sublabel="GRNI · Account 2110" />
        <ExecutiveKpiCard className={kpiCardClass} label="Net profit / loss" value={netProfit === undefined ? '—' : formatCompactLkr(netProfit)}
          icon={TrendingUp} accent={netProfit !== undefined && netProfit < 0 ? 'rose' : 'emerald'}
          pillText={grossMargin !== undefined ? `Gross margin ${grossMargin.toFixed(1)}%` : undefined}
          sublabel={profit.isError ? 'Period total unavailable' : `${range.toUpperCase()} · Selected period`} />
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <FinanceOperatingTrend periods={periods} report={pnl} className="lg:col-span-8" />
        <div className="grid min-w-0 content-start gap-4 lg:col-span-4">
          <section aria-label="Cost breakdown" className="min-w-0">
            <ExecutiveChartCard title="Cost breakdown" subtitle="Cost of goods sold and operating expenses"
              contentClassName="px-4 py-2.5">
              <PanelState loading={profit.isPending} error={profit.isError} retry={profit.refetch}>
                {costRows.some(({ value }) => value !== 0) ? (
                  <FinanceDistribution rows={costRows} totalLabel="Total costs" />
                ) : (
                  <div className="flex items-center gap-3 rounded-xl bg-slate-50 px-3.5 py-3">
                    <Receipt className="size-4 shrink-0 text-slate-500" aria-hidden />
                    <p className="text-sm font-medium text-slate-700">No costs in this period</p>
                  </div>
                )}
              </PanelState>
            </ExecutiveChartCard>
          </section>
          <section aria-label="Financial position" className="min-w-0">
            <ExecutiveChartCard className="h-full" title="Financial position" subtitle={balanceDate}
              contentClassName="px-0 py-1"
              footer={sheet && (
                <span className={`flex flex-wrap items-center gap-2 font-semibold ${sheet.summary.isBalanced ? 'text-emerald-700' : 'text-rose-700'}`}>
                  {sheet.summary.isBalanced ? (
                    <><CheckCircle2 className="size-4" aria-hidden /> Balance sheet reconciles</>
                  ) : (
                    <>Balance sheet difference · {formatCurrency(Number(sheet.summary.difference))}</>
                  )}
                </span>
              )}>
              <PanelState loading={balance.isPending} error={balance.isError} retry={balance.refetch}>
                {sheet && (
                  <>
                    <AmountChart rows={[
                      { label: 'Assets', value: Number(sheet.summary.totalAssets), color: palette.primary },
                      { label: 'Liabilities', value: Number(sheet.summary.totalLiabilities), color: palette.amber },
                      { label: 'Equity', value: Number(sheet.summary.totalEquity), color: palette.teal },
                    ]} />
                    <div className="mx-5 mt-3 border-t border-dashed border-slate-200 pt-4">
                      <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">Liabilities + equity</p>
                      <p className="mt-1 break-words font-mono text-xl font-bold tracking-tight text-slate-900 tabular-nums">
                        {formatCurrency(Number(sheet.summary.totalLiabilitiesAndEquity))}
                      </p>
                    </div>
                  </>
                )}
              </PanelState>
            </ExecutiveChartCard>
          </section>
        </div>
      </div>
    </>
  );
}

type Queue = {
  title: string;
  icon: LucideIcon;
  rows: PendingRow[];
  loading: boolean;
  error: boolean;
  retry: () => void;
  total?: number;
  moreHref?: string;
  footer?: ReactNode;
};

function PendingQueue({ title, icon: Icon, rows, loading, error, retry, total, moreHref, footer }: Queue) {
  const location = useLocation();
  const overviewOrigin = buildEntryNavigationState(location, 'Finance Overview');
  return (
    <section className="min-w-0" aria-label={title}>
      <ExecutiveChartCard title={title} className="h-full [&_h2]:whitespace-normal" contentClassName="p-0"
        headerRight={<Icon className="size-4 text-amber-700" aria-hidden />}
        subtitle={!loading && !error && total !== undefined ? `${total} pending` : undefined}>
        <PanelState loading={loading} error={error} retry={retry}>
          {rows.length === 0 ? (
            <p className="px-5 py-3 text-sm text-slate-600">No records on this page.</p>
          ) : (
            <>
              <ul className="divide-y divide-slate-100">
                {rows.slice(0, previewSize).map((row) => (
                  <li key={row.id}>
                    <Link to={row.href} state={overviewOrigin} className="flex min-h-11 flex-wrap items-center justify-between gap-x-3 gap-y-1 px-5 py-2.5 hover:bg-slate-50 focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-teal-700">
                      <span className="min-w-0 flex-1 break-words">
                        <span className="block text-sm font-semibold text-slate-900">{row.title}</span>
                        {row.detail && <span className="block text-xs text-slate-600">{row.detail}</span>}
                      </span>
                      {row.value && <span className="text-sm font-medium tabular-nums text-slate-700">{row.value}</span>}
                      <ArrowUpRight className="size-3.5 shrink-0 text-slate-500" aria-hidden="true" />
                    </Link>
                  </li>
                ))}
              </ul>
            </>
          )}
          {(moreHref || footer) && (
            <div className="border-t border-slate-100 px-5 py-3">
              {moreHref && <Link to={moreHref} state={overviewOrigin} className={linkClass}>View full queue<span className="sr-only"> for {title}</span></Link>}
              {footer}
            </div>
          )}
        </PanelState>
      </ExecutiveChartCard>
    </section>
  );
}

function useGrnQueue(queue: 'COSTING' | 'COSTED', enabled = true): Queue {
  const costing = queue === 'COSTING';
  const grns = useGrns({
    page: 1, limit: previewSize, ...(costing ? { statuses: 'SUBMITTED,APPROVED' } : { status: 'COSTED' }),
  }, enabled);
  const total = grns.data?.meta.total;
  return {
    title: costing ? 'GRNs awaiting costing' : 'GRNs awaiting pricing and posting',
    icon: costing ? PackageCheck : ClipboardCheck,
    rows: (grns.data?.data ?? []).map((grn) => ({
      id: grn.id,
      title: grn.grnNumber,
      detail: [grn.supplierName, grn.receivedDate && formatDate(grn.receivedDate)].filter(Boolean).join(' · '),
      href: `/finance/ap/bills?grnId=${encodeURIComponent(grn.id)}&view=detail`,
    })),
    total,
    moreHref: (total ?? 0) > previewSize ? `/finance/ap/bills?queue=${queue}` : undefined,
    loading: grns.isPending,
    error: grns.isError,
    retry: grns.refetch,
  };
}

function useJournalQueue(enabled: boolean): Queue {
  const { pathname, search } = useLocation();
  const requestedPage = Number(new URLSearchParams(search).get('journalPage'));
  const page = Number.isSafeInteger(requestedPage) && requestedPage > 0 ? requestedPage : 1;
  const params = { page, limit: previewSize, status: 'DRAFT', sourceType: 'MANUAL' } as const;
  const journals = useQuery({
    queryKey: [...journalKeys.lists(), 'paginated', params],
    enabled,
    queryFn: ({ signal }) => journalsApi.listPage(params, signal),
  });
  const total = journals.data?.meta.total;
  const hasNext = page * previewSize < (total ?? 0);
  function pageLink(destination: number) {
    const query = new URLSearchParams(search);
    if (destination > 1) query.set('journalPage', String(destination));
    else query.delete('journalPage');
    return `${pathname}${query.size ? `?${query}` : ''}#finance-pending-heading`;
  }

  return {
    title: 'Manual journals awaiting posting',
    icon: BookOpen,
    rows: (journals.data?.data ?? []).map((journal) => ({
      id: journal.id,
      title: journal.entryNumber,
      detail: journal.description,
      href: `${journalPath}?id=${encodeURIComponent(journal.id)}`,
    })),
    total,
    footer: (total ?? 0) > 0 && (page > 1 || hasNext) ? (
      <nav aria-label="Pending manual journal pages" className="flex flex-wrap items-center gap-4">
        {page > 1 && <Link to={pageLink(page - 1)} className={linkClass}>Previous journals</Link>}
        <span className="text-xs tabular-nums text-slate-600">Page {page}</span>
        {hasNext && <Link to={pageLink(page + 1)} className={linkClass}>More journals</Link>}
      </nav>
    ) : undefined,
    loading: journals.isPending,
    error: journals.isError,
    retry: journals.refetch,
  };
}

function FinanceWorkQueues({ queues, paymentMix, firstPageOnly, canPost }: {
  queues: Queue[];
  paymentMix: FinanceDistributionRow[];
  firstPageOnly: boolean;
  canPost: boolean;
}) {
  const visible = queues.filter((queue) => queue.error || queue.rows.length > 0 || (queue.total ?? 0) > 0 || queue.moreHref || queue.footer);
  const checking = queues.some(({ loading }) => loading);
  const clear = visible.length === 0 && !checking;
  const hasPaymentMix = paymentMix.some(({ value }) => value !== 0);

  return (
    <section aria-labelledby="finance-pending-heading" className="space-y-3">
      <h2 id="finance-pending-heading" className="text-lg font-bold tracking-tight text-slate-900">
        {visible.length ? 'Needs attention' : 'Finance queues'}
      </h2>
      {clear ? (
        <div role="status" className="flex items-center gap-3.5 rounded-2xl border border-emerald-200/80 bg-gradient-to-r from-emerald-50 to-white px-4 py-4 sm:px-5">
          <span className="flex size-10 shrink-0 items-center justify-center rounded-xl border border-emerald-200 bg-white text-emerald-700">
            <CheckCircle2 className="size-5" aria-hidden />
          </span>
          <div>
            <p className="text-sm font-semibold text-emerald-950">All caught up</p>
            <p className="mt-0.5 text-sm text-slate-600">
              {canPost ? 'No payment handovers, goods receipts, or journals are waiting for finance action.' : 'No payment handovers or goods receipts are waiting for finance action.'}
            </p>
          </div>
        </div>
      ) : (
        <>
          {visible.length > 0 && (
            <div className={hasPaymentMix ? 'grid items-start gap-4 lg:grid-cols-12' : 'grid items-start gap-4'}>
              {hasPaymentMix && (
                <section aria-label="Pending handover amounts" className="min-w-0 lg:col-span-4">
                  <ExecutiveChartCard title="Pending handover amounts"
                    subtitle={firstPageOnly ? 'Latest pending handovers on the first page' : 'By payment method'}
                    contentClassName="px-5 py-3">
                    <FinanceDistribution rows={paymentMix} totalLabel="Pending" />
                  </ExecutiveChartCard>
                </section>
              )}
              <div className={`grid min-w-0 items-start gap-4 ${hasPaymentMix ? 'lg:col-span-8' : ''} ${visible.length > 1 ? 'sm:grid-cols-2' : ''}`}>
                {visible.map((queue) => <PendingQueue key={queue.title} {...queue} />)}
              </div>
            </div>
          )}
          {checking && (
            <p role="status" className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-600">
              <span aria-hidden className="size-2 shrink-0 animate-pulse rounded-full bg-slate-400 motion-reduce:animate-none" />
              Checking finance queues…
            </p>
          )}
        </>
      )}
    </section>
  );
}

export function FinanceOverview() {
  const { role } = useAuth();
  const canPost = role === 'FINANCE_MANAGER';
  const hasLedgerAccess = canPost || role === 'DIRECTOR';
  const costing = useGrnQueue('COSTING');
  const posting = useGrnQueue('COSTED', canPost);
  const journals = useJournalQueue(canPost);
  const handovers = useFinanceHandovers(1, 'PENDING');
  const groups = (handovers.data?.groups ?? []).flatMap(({ handoverNumber, items }) => {
    const pending = items.filter(({ status, handoverStatus }) => status === 'PENDING' && handoverStatus === 'HANDOVER_REQUESTED');
    return pending.length ? [{ handoverNumber, pending }] : [];
  });
  const allocations = groups.flatMap(({ pending }) => pending);
  const handoverRows = groups.map(({ handoverNumber, pending }) => {
    const { collector, handoverRequestedAt } = pending[0];
    return {
      id: handoverNumber,
      title: handoverNumber,
      detail: [collector?.displayName || collector?.fullName, handoverRequestedAt && formatDate(handoverRequestedAt)].filter(Boolean).join(' · '),
      value: formatCurrency(pending.reduce((sum, item) => sum + Number(item.amount), 0)),
      href: `${handoverPath}&handover=${encodeURIComponent(handoverNumber)}&handoverPage=1`,
    };
  });

  const palette = useExecutiveChartPalette();
  const paymentMix = [
    { label: 'Cash', method: 'CASH', color: palette.primary },
    { label: 'Cheques', method: 'CHEQUE', color: palette.teal },
    { label: 'Bank transfers', method: 'BANK_TRANSFER', color: palette.amber },
  ].map(({ label, method, color }) => ({
    label, color,
    value: allocations.reduce((sum, item) => item.paymentMethod === method ? sum + Number(item.amount) : sum, 0),
  }));

  const handoverQueue: Queue = {
    title: 'Payment handovers awaiting review',
    icon: HandCoins,
    rows: handoverRows,
    total: handovers.data && !handovers.data.hasNextPage ? groups.length : undefined,
    moreHref: handovers.data?.hasNextPage || groups.length > previewSize ? handoverPath : undefined,
    loading: handovers.isPending,
    error: handovers.isError,
    retry: handovers.refetch,
  };
  const queues = [handoverQueue, costing, ...(canPost ? [posting, journals] : [])];

  return (
    <div className="space-y-6">
      {hasLedgerAccess ? <LedgerOverview /> : (
        <ExecutiveHeader title="Finance Overview" roleBadge="Finance · Daily Operations"
          subtitle="Payment handovers and goods receipts awaiting Finance review."
          onRefresh={() => void handovers.refetch()} isRefreshing={handovers.isFetching} />
      )}

      <FinanceWorkQueues queues={queues} canPost={canPost}
        paymentMix={handoverQueue.error ? [] : paymentMix} firstPageOnly={Boolean(handovers.data?.hasNextPage)} />

    </div>
  );
}

export function FinanceDashboardPage() {
  const { role } = useAuth();
  return role === 'FINANCE_OFFICER' ? <Navigate to="/finance/income" replace /> : <FinanceOverview />;
}
