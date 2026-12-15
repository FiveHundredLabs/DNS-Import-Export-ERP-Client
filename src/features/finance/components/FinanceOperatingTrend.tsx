import { useId, useState, type ReactNode } from 'react';
import { useQueries } from '@tanstack/react-query';
import { ChartNoAxesCombined } from 'lucide-react';
import { Area, AreaChart, CartesianGrid, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import type { DashboardRange } from '../../../api/dashboards/dashboards.types';
import { reportsApi } from '../../../api/finance/reports/reports.api';
import { reportsKeys } from '../../../api/finance/reports/reports.hooks';
import type { ProfitLossReportResponse } from '../../../api/finance/reports/reports.types';
import { ExecutiveChartCard } from '../../dashboard/components/executive/ExecutiveChartCard';
import { ExecutiveTooltip } from '../../dashboard/components/executive/ExecutiveTooltip';
import { formatCompactLkr } from '../../dashboard/components/executive/dashboardChartPalette';
import { formatCurrency, formatDate } from '../../../utils/formatters';
import { cn } from '../../../utils/cn';
import { financeChartColors } from './financeChartColors';

type ReportPeriod = { startDate: string; endDate: string };

const periodLabel = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' });
const monthLabel = new Intl.DateTimeFormat('en-GB', { month: 'short', timeZone: 'UTC' });
const dateKey = (date: Date) => date.toISOString().slice(0, 10);

function addDays(day: Date, amount: number) {
  return new Date(Date.UTC(day.getUTCFullYear(), day.getUTCMonth(), day.getUTCDate() + amount));
}

export function financeReportPeriods(range: DashboardRange) {
  const todayKey = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Colombo' }).format(new Date());
  const today = new Date(`${todayKey}T00:00:00Z`);
  if (range === '12m') {
    const year = today.getUTCFullYear();
    const month = today.getUTCMonth();
    return Array.from({ length: 12 }, (_, index) => {
      const start = new Date(Date.UTC(year, month - 11 + index, 1));
      const end = index === 11 ? today : new Date(Date.UTC(year, month - 10 + index, 0));
      return { startDate: dateKey(start), endDate: dateKey(end), label: monthLabel.format(start) };
    });
  }

  const days = range === '7d' ? 7 : range === '30d' ? 30 : 90;
  const step = range === '7d' ? 1 : range === '30d' ? 5 : 10;
  const first = addDays(today, 1 - days);
  return Array.from({ length: days / step }, (_, index) => {
    const start = addDays(first, index * step);
    const end = addDays(start, step - 1);
    return { startDate: dateKey(start), endDate: dateKey(end), label: periodLabel.format(start) };
  });
}

const views = [
  { id: 'all', label: 'Overview' },
  { id: 'revenue', label: 'Revenue' },
  { id: 'costs', label: 'Costs' },
  { id: 'profit', label: 'Net profit' },
] as const;

function amounts(report: ProfitLossReportResponse) {
  return {
    revenue: Number(report.revenue.total),
    costs: Number(report.costOfGoodsSold.total) + Number(report.operatingExpenses.total),
    profit: Number(report.netProfit),
  };
}

const series = [
  { id: 'revenue', label: 'Revenue', color: financeChartColors.revenue },
  { id: 'costs', label: 'Total costs', color: financeChartColors.costs },
  { id: 'profit', label: 'Net profit / loss', color: financeChartColors.profit },
] as const;

type TrendSeries = (typeof series)[number];
type TrendPoint = ReturnType<typeof amounts> & { label: string; period: string };

function TrendPlot({ data, metrics, className, hideDates = false }: {
  data: TrendPoint[];
  metrics: TrendSeries[];
  className: string;
  hideDates?: boolean;
}) {
  const chartId = useId().replace(/:/g, '');
  const minProfit = Math.min(0, ...data.map(({ profit }) => profit));
  const maxProfit = Math.max(0, ...data.map(({ profit }) => profit));
  const crossesZero = minProfit < 0 && maxProfit > 0;
  const zeroOffset = maxProfit / (maxProfit - minProfit || 1);
  const profitColor = maxProfit === 0 && minProfit < 0 ? financeChartColors.loss : financeChartColors.profit;
  const dateLabels = new Map(data.map(({ period, label }) => [period, label]));

  return (
    <div className={cn('min-w-0', className)}>
      <ResponsiveContainer width="100%" height="100%" minWidth={0}>
        <AreaChart accessibilityLayer data={data} margin={{ top: 8, right: 14, left: 0, bottom: 2 }}>
          <defs>
            {metrics.map(({ id, color }) => (
              <linearGradient key={id} id={`${chartId}-${id}-fill`} x1="0" x2="0" y1="0" y2="1">
                {id === 'profit' && crossesZero ? (
                  <>
                    <stop offset={0} stopColor={financeChartColors.profit} stopOpacity={0.26} />
                    <stop offset={zeroOffset} stopColor={financeChartColors.profit} stopOpacity={0.03} />
                    <stop offset={zeroOffset} stopColor={financeChartColors.loss} stopOpacity={0.03} />
                    <stop offset={1} stopColor={financeChartColors.loss} stopOpacity={0.24} />
                  </>
                ) : (
                  <>
                    <stop offset={0} stopColor={id === 'profit' ? profitColor : color} stopOpacity={id === 'costs' ? 0.1 : 0.2} />
                    <stop offset={1} stopColor={id === 'profit' ? profitColor : color} stopOpacity={0.015} />
                  </>
                )}
              </linearGradient>
            ))}
            {crossesZero && metrics.some(({ id }) => id === 'profit') && (
              <linearGradient id={`${chartId}-profit-line`} x1="0" x2="0" y1="0" y2="1">
                <stop offset={zeroOffset} stopColor={financeChartColors.profit} />
                <stop offset={zeroOffset} stopColor={financeChartColors.loss} />
              </linearGradient>
            )}
          </defs>
          <CartesianGrid vertical={false} stroke={financeChartColors.grid} strokeDasharray="3 5" />
          <XAxis dataKey="period" tickFormatter={(period) => dateLabels.get(period) ?? period}
            padding={{ left: 10, right: 10 }} hide={hideDates} axisLine={false} tickLine={false}
            tick={{ fill: '#475569', fontSize: 11 }} minTickGap={16} tickMargin={8} />
          <YAxis width={72} axisLine={false} tickLine={false} tick={{ fill: '#475569', fontSize: 10 }}
            tickCount={hideDates ? 5 : 4}
            domain={[(min: number) => Math.min(0, min), (max: number) => Math.max(0, max)]}
            tickFormatter={formatCompactLkr} />
          <ReferenceLine y={0} stroke="#94A3B8" />
          <Tooltip cursor={{ stroke: '#94A3B8', strokeDasharray: '4 4' }}
            content={({ active, label, payload }) => (
              <ExecutiveTooltip active={active} label={String(label ?? '')} payload={payload?.map(({ name, value, dataKey }) => ({
                dataKey: String(dataKey),
                name: String(name),
                value: Number(value),
                color: dataKey === 'profit' && Number(value) < 0
                  ? financeChartColors.loss
                  : metrics.find(({ id }) => id === dataKey)?.color,
              }))} />
            )} />
          {metrics.map(({ id, label, color }) => (
            <Area key={id} type="monotone" dataKey={id} name={label} baseValue={0}
              fill={`url(#${chartId}-${id}-fill)`} fillOpacity={1}
              stroke={id === 'profit' ? (crossesZero ? `url(#${chartId}-profit-line)` : profitColor) : color}
              strokeWidth={2.5} isAnimationActive={false}
              dot={({ cx, cy, payload }) => (
                <circle key={payload.period} cx={cx} cy={cy} r={id === 'profit' ? 3 : 2.5}
                  fill={id === 'profit' && payload.profit < 0 ? financeChartColors.loss : color}
                  stroke="white" strokeWidth={1} />
              )}
              activeDot={{ r: 5, stroke: 'white', strokeWidth: 2 }} />
          ))}
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}

export function FinanceOperatingTrend({ periods, report, className }: {
  periods: (ReportPeriod & { label: string })[];
  report?: ProfitLossReportResponse;
  className?: string;
}) {
  const [view, setView] = useState<(typeof views)[number]['id']>('all');
  const results = useQueries({
    queries: periods.map(({ startDate, endDate }) => ({
      queryKey: reportsKeys.profitLoss({ startDate, endDate }),
      queryFn: ({ signal }: { signal: AbortSignal }) => reportsApi.getProfitLoss({ startDate, endDate }, signal),
      staleTime: 60_000,
    })),
  });
  const loading = results.some((result) => result.isPending);
  const failed = results.filter((result) => result.isError);
  const data = periods.flatMap((period, index) => {
    const result = results[index].data;
    return result ? [{
      label: period.label,
      period: period.startDate === period.endDate
        ? formatDate(period.startDate)
        : `${formatDate(period.startDate)} – ${formatDate(period.endDate)}`,
      ...amounts(result),
    }] : [];
  });
  const visible = series.filter(({ id }) => view === 'all' || view === id);
  const totals = report && amounts(report);
  let graph: ReactNode;

  if (failed.length) {
    graph = <p role="alert" className="px-1 py-6 text-xs text-rose-700">Could not load the operating trend. <button type="button" className="font-semibold underline" onClick={() => failed.forEach(({ refetch }) => void refetch())}>Retry trend</button></p>;
  } else if (loading) {
    graph = <div role="status" className="h-[225px] animate-pulse rounded-xl bg-slate-50 p-4 text-xs text-slate-600 motion-reduce:animate-none">Loading operating trend…</div>;
  } else if (data.every(({ revenue, costs, profit }) => revenue === 0 && costs === 0 && profit === 0)) {
    graph = (
      <div className="flex min-h-32 flex-1 flex-col items-center justify-center gap-1.5 rounded-xl border border-dashed border-slate-200 bg-slate-50/50 px-4 py-5 text-center">
        <span className="rounded-lg border border-slate-200 bg-white p-1.5 text-slate-500">
          <ChartNoAxesCombined className="size-4" aria-hidden />
        </span>
        <p className="text-xs font-semibold text-slate-700">No posted activity</p>
        <p className="text-[11px] text-slate-500">Revenue and costs will appear here when entries are posted in this period.</p>
      </div>
    );
  } else {
    graph = (
      <div className="flex min-w-0 flex-1 flex-col">
        {view === 'all' ? (
          <>
            <TrendPlot data={data} metrics={[series[0], series[1]]}
              className="h-[155px] sm:h-[172px] lg:min-h-[172px] lg:flex-1" hideDates />
            <div className="mt-2 rounded-xl bg-slate-50/70 py-1.5 ring-1 ring-inset ring-slate-200/80">
              <p className="px-3 text-[11px] font-semibold text-slate-700">Net profit / loss by period</p>
              <TrendPlot data={data} metrics={[series[2]]} className="h-[96px] sm:h-[104px]" />
            </div>
          </>
        ) : (
          <TrendPlot data={data} metrics={visible} className="h-[215px] sm:h-[245px] lg:min-h-[245px] lg:flex-1" />
        )}
        <div className="sr-only">
          <table>
            <caption>Operating performance by reporting period</caption>
            <thead><tr><th scope="col">Period</th>{visible.map(({ id, label }) => <th key={id} scope="col">{label}</th>)}</tr></thead>
            <tbody>{data.map((row) => <tr key={row.period}><th scope="row">{row.period}</th>{visible.map(({ id }) => <td key={id}>{formatCurrency(row[id])}</td>)}</tr>)}</tbody>
          </table>
        </div>
      </div>
    );
  }

  return (
    <section aria-label="Operating performance" className={cn('min-w-0', className)}>
      <ExecutiveChartCard className="h-full" icon={ChartNoAxesCombined} iconTone="indigo" title="Operating performance"
        subtitle={`${formatDate(periods[0].startDate)} – ${formatDate(periods[periods.length - 1].endDate)}`}
        headerRight={
          <div role="group" aria-label="Operating performance series" className="inline-flex flex-wrap items-center gap-0.5 rounded-xl border border-slate-200/80 bg-slate-50 p-0.5">
            {views.map(({ id, label }) => (
              <button key={id} type="button" aria-pressed={view === id} onClick={() => setView(id)}
                className="rounded-lg px-2 py-1 text-[11px] font-semibold text-slate-600 hover:text-slate-900 aria-pressed:bg-white aria-pressed:text-slate-900 aria-pressed:shadow-xs aria-pressed:ring-1 aria-pressed:ring-slate-200/70">
                {label}
              </button>
            ))}
          </div>
        }
        contentClassName="flex min-w-0 flex-col px-2.5 py-3 sm:px-3.5"
      >
        <dl className="mb-2.5 flex flex-wrap justify-between gap-x-4 gap-y-1.5 rounded-xl bg-slate-50 px-3 py-2 text-xs text-slate-600">
          {visible.map(({ id, label, color }) => {
            const metricColor = id === 'profit' && totals && totals.profit < 0 ? financeChartColors.loss : color;
            return (
              <div key={id} className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                <dt className="flex items-center gap-1.5"><span className="size-2.5 rounded-full" style={{ backgroundColor: metricColor }} aria-hidden />{label}</dt>
                <dd className="font-mono font-bold tabular-nums" style={{ color: metricColor }}>{totals ? formatCurrency(totals[id]) : '—'}</dd>
              </div>
            );
          })}
        </dl>
        {graph}
      </ExecutiveChartCard>
    </section>
  );
}
