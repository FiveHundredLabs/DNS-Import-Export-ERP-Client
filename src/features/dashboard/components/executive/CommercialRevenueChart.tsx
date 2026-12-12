import { useId, useState } from 'react';
import {
  Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from 'recharts';
import { BarChart3, ChevronDown, ChevronUp } from 'lucide-react';
import type { DirectorDashboardResponse, RevenueTrendPoint } from '../../../../api/dashboards/dashboards.types';
import { formatCurrency } from '../../../../utils/formatters';
import { cn } from '../../../../utils/cn';

type Channel = 'total' | 'b2b' | 'pos';

interface CommercialRevenueChartProps {
  points: RevenueTrendPoint[];
  revenue: DirectorDashboardResponse['kpis']['totalNetRevenue'];
  className?: string;
}

const channels = [
  { id: 'total', label: 'Combined' },
  { id: 'b2b', label: 'B2B Field' },
  { id: 'pos', label: 'Showroom POS' },
] as const;

const axisTick = { fill: '#64748B', fontSize: 11 };
const chartMargin = { top: 14, right: 12, bottom: 0, left: 0 };
const numberFormat = new Intl.NumberFormat('en-LK');
const compactFormat = new Intl.NumberFormat('en-LK', {
  notation: 'compact', maximumFractionDigits: 1,
});

function RevenueTooltip({ active, payload, channel }: {
  active?: boolean;
  payload?: Array<{ payload: RevenueTrendPoint }>;
  channel: Channel;
}) {
  if (!active || !payload?.length) return null;
  const point = payload[0].payload;
  return (
    <div className="max-w-[min(300px,80vw)] rounded-2xl border border-slate-200 bg-white p-4 text-xs shadow-xl">
      <p className="mb-3 font-semibold text-slate-900">{point.label}</p>
      <dl className="space-y-2.5">
        {channel !== 'pos' && <div className="flex justify-between gap-5"><dt className="flex items-center gap-2 text-slate-600"><span className="h-2 w-2 rounded-full bg-indigo-500" />B2B revenue</dt><dd className="font-semibold tabular-nums text-slate-900">{formatCurrency(point.b2b)}</dd></div>}
        {channel !== 'b2b' && <div className="flex justify-between gap-5"><dt className="flex items-center gap-2 text-slate-600"><span className="h-2 w-2 rounded-full bg-teal-600" />POS revenue</dt><dd className="font-semibold tabular-nums text-slate-900">{formatCurrency(point.pos)}</dd></div>}
        {channel !== 'pos' && <div className="flex justify-between gap-5 border-t border-slate-100 pt-2"><dt className="text-slate-600">Issued invoices</dt><dd className="font-semibold tabular-nums">{point.b2bOrders == null ? 'Unavailable' : numberFormat.format(point.b2bOrders)}</dd></div>}
        {channel !== 'b2b' && <div className="flex justify-between gap-5"><dt className="text-slate-600">POS sales</dt><dd className="font-semibold tabular-nums">{point.posOrders == null ? 'Unavailable' : numberFormat.format(point.posOrders)}</dd></div>}
      </dl>
    </div>
  );
}

export function CommercialRevenueChart({ points, revenue, className }: CommercialRevenueChartProps) {
  const [channel, setChannel] = useState<Channel>('total');
  const [showData, setShowData] = useState(false);
  const chartId = useId().replace(/:/g, '');
  const headingId = `${chartId}-heading`;
  const tableId = `${chartId}-data`;
  const b2bGradient = `${chartId}-b2b`;
  const posGradient = `${chartId}-pos`;
  const activityKey = channel === 'total' ? 'orders' : channel === 'b2b' ? 'b2bOrders' : 'posOrders';
  const activityLabel = channel === 'total' ? 'Issued invoices + POS sales' : channel === 'b2b' ? 'Issued invoices' : 'POS sales';
  const hasActivity = points.length > 0 && points.every((point) => Number.isFinite(point[activityKey]));
  const activityTotal = hasActivity
    ? points.reduce((sum, point) => sum + point[activityKey]!, 0)
    : null;
  const selectedRevenue = channel === 'total' ? revenue.value : channel === 'b2b' ? revenue.b2bValue : revenue.posValue;
  // Keep scales stable across channel switches. Each bar represents its own API value.
  const revenueMin = Math.min(0, ...points.flatMap((point) => [point.b2b, point.pos]));
  const revenueMax = Math.max(1, ...points.flatMap((point) => [point.b2b, point.pos]));
  const activityMax = Math.max(1, ...points.map((point) => point.orders));

  return (
    <section aria-labelledby={headingId} className={cn('min-w-0 overflow-hidden rounded-3xl border border-indigo-100 bg-white shadow-sm', className)}>
      <div className="bg-gradient-to-br from-indigo-50/80 via-white to-teal-50/60 p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex min-w-0 items-start gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-indigo-600 text-white shadow-sm"><BarChart3 className="h-5 w-5" /></span>
            <div className="min-w-0">
              <h2 id={headingId} className="text-base font-bold tracking-tight text-slate-900 sm:text-lg">Commercial revenue</h2>
              <p className="mt-1 max-w-sm text-xs leading-relaxed text-slate-500">Net invoiced B2B revenue and net Showroom POS sales</p>
            </div>
          </div>
          <div role="group" aria-label="Revenue channel" className="inline-flex max-w-full flex-wrap gap-1 rounded-xl border border-slate-200/80 bg-white/80 p-1">
            {channels.map((tab) => (
              <button key={tab.id} type="button" aria-pressed={channel === tab.id} onClick={() => setChannel(tab.id)}
                className={cn('rounded-lg px-3 py-2 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 focus-visible:ring-offset-2', channel === tab.id ? 'bg-slate-900 text-white shadow-sm' : 'text-slate-500 hover:bg-slate-100 hover:text-slate-900')}>
                {tab.label}
              </button>
            ))}
          </div>
        </div>
        <div className="mt-6 flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-xs font-medium text-slate-500">{channels.find((tab) => tab.id === channel)?.label} · period revenue</p>
            <p className="mt-1 break-words text-2xl font-bold tracking-tight text-slate-900 tabular-nums sm:text-3xl">{formatCurrency(selectedRevenue)}</p>
          </div>
          <div className="flex flex-wrap gap-x-4 gap-y-2 text-xs font-medium text-slate-600" aria-label="Revenue legend">
            {channel !== 'pos' && <span className="flex items-center gap-2"><span className="h-2.5 w-2.5 rounded bg-indigo-500" />B2B Field Sales</span>}
            {channel !== 'b2b' && <span className="flex items-center gap-2"><span className="h-2.5 w-2.5 rounded bg-teal-600" />Showroom POS</span>}
          </div>
        </div>
      </div>

      {points.length > 0 ? (
        <div className="px-2 pb-2 pt-4 sm:px-4">
          <p className="mb-1 pl-3 text-[11px] font-semibold uppercase tracking-wider text-slate-500">Revenue · LKR</p>
          <div className="h-[250px] min-w-0 sm:h-[285px]" role="img" aria-label="Revenue by date. Exact values are available in View chart data.">
            <ResponsiveContainer width="100%" height="100%" minWidth={0}>
              <BarChart data={points} margin={chartMargin} barGap={2} accessibilityLayer>
                <defs>
                  <linearGradient id={b2bGradient} x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#818CF8" /><stop offset="100%" stopColor="#4F46E5" /></linearGradient>
                  <linearGradient id={posGradient} x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#2DD4BF" /><stop offset="100%" stopColor="#0D9488" /></linearGradient>
                </defs>
                <CartesianGrid vertical={false} stroke="#E8EDF5" strokeDasharray="3 5" />
                <XAxis dataKey="label" axisLine={false} tickLine={false} tick={axisTick} minTickGap={30} height={32} tickMargin={10} />
                <YAxis axisLine={false} tickLine={false} tick={axisTick} tickFormatter={(value) => compactFormat.format(value)} width={58} domain={[revenueMin, revenueMax]} tickCount={5} />
                <Tooltip cursor={{ fill: '#EEF2FF', radius: 6 }} content={<RevenueTooltip channel={channel} />} />
                {channel !== 'pos' && <Bar dataKey="b2b" name="B2B Field Sales" fill={`url(#${b2bGradient})`} radius={[4, 4, 0, 0]} maxBarSize={26} isAnimationActive={false} />}
                {channel !== 'b2b' && <Bar dataKey="pos" name="Showroom POS" fill={`url(#${posGradient})`} radius={[4, 4, 0, 0]} maxBarSize={26} isAnimationActive={false} />}
              </BarChart>
            </ResponsiveContainer>
          </div>

          <div className="mt-3 border-t border-slate-100 pt-4">
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2 px-3">
              <p className="flex items-center gap-2 text-xs font-semibold text-slate-600"><span className="h-2 w-2 rounded-sm bg-amber-500" />{activityLabel}</p>
              <span className="text-xs font-semibold tabular-nums text-amber-700">{activityTotal == null ? 'Count unavailable' : `${numberFormat.format(activityTotal)} total`}</span>
            </div>
            {hasActivity ? (
              <div className="h-[100px] min-w-0" role="img" aria-label={`${activityLabel} by date, on a separate count scale`}>
                <ResponsiveContainer width="100%" height="100%" minWidth={0}>
                  <BarChart data={points} margin={chartMargin} accessibilityLayer>
                    <CartesianGrid vertical={false} stroke="#F1F5F9" />
                    <XAxis dataKey="label" axisLine={false} tickLine={false} tick={axisTick} minTickGap={30} height={32} tickMargin={10} />
                    <YAxis domain={[0, activityMax]} allowDecimals={false} axisLine={false} tickLine={false} tick={axisTick} width={58} tickCount={3} />
                    <Tooltip cursor={{ fill: '#FFFBEB' }} content={<RevenueTooltip channel={channel} />} />
                    <Bar dataKey={activityKey} fill="#D97706" radius={[3, 3, 0, 0]} maxBarSize={18} isAnimationActive={false} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            ) : <p className="px-3 py-5 text-xs text-slate-500">Activity counts are unavailable for this selection.</p>}
          </div>
        </div>
      ) : <p role="status" className="px-6 py-20 text-center text-sm text-slate-500">No chart data is available for this period.</p>}

      <div className="border-t border-slate-100">
        <button type="button" aria-expanded={showData} aria-controls={tableId} onClick={() => setShowData(!showData)}
          className="flex w-full items-center justify-between gap-3 px-5 py-3 text-xs font-semibold text-slate-600 hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-indigo-500">
          {showData ? 'Hide chart data' : 'View chart data'}
          {showData ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
        </button>
        {showData && (
          <div id={tableId} className="max-h-72 overflow-auto border-t border-slate-100">
            <table className="w-full text-left text-xs">
              <caption className="px-5 py-2 text-left text-slate-500">Revenue by date, shown to whole rupees.</caption>
              <thead className="bg-slate-50 text-slate-500"><tr><th scope="col" className="px-5 py-2">Date</th>{channel !== 'pos' && <th scope="col" className="px-3 py-2 text-right">B2B revenue</th>}{channel !== 'b2b' && <th scope="col" className="px-3 py-2 text-right">POS revenue</th>}<th scope="col" className="px-5 py-2 text-right">{activityLabel}</th></tr></thead>
              <tbody className="divide-y divide-slate-100">{points.map((point) => (
                <tr key={point.date}><th scope="row" className="px-5 py-2 font-medium text-slate-600">{point.label}</th>{channel !== 'pos' && <td className="px-3 py-2 text-right tabular-nums">{formatCurrency(point.b2b)}</td>}{channel !== 'b2b' && <td className="px-3 py-2 text-right tabular-nums">{formatCurrency(point.pos)}</td>}<td className="px-5 py-2 text-right tabular-nums">{point[activityKey] == null ? 'Unavailable' : numberFormat.format(point[activityKey]!)}</td></tr>
              ))}</tbody>
            </table>
          </div>
        )}
      </div>
    </section>
  );
}
