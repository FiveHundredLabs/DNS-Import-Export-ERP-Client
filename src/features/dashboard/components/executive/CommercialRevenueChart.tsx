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
const chartMargin = { top: 8, right: 8, bottom: 0, left: 0 };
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
  const selectedRevenue = channel === 'total' ? revenue.value : channel === 'b2b' ? revenue.b2bValue : revenue.posValue;
  // Keep scales stable across channel switches. Each bar represents its own API value.
  const revenueMin = Math.min(0, ...points.flatMap((point) => [point.b2b, point.pos]));
  const revenueMax = Math.max(1, ...points.flatMap((point) => [point.b2b, point.pos]));

  return (
    <section aria-labelledby={headingId} className={cn('min-w-0 overflow-hidden rounded-[20px] border border-slate-200/75 bg-white shadow-[0_4px_20px_-8px_rgba(15,23,42,0.08)] flex flex-col justify-between', className)}>
      <div className="border-b border-slate-100/90 px-4 py-3">
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex min-w-0 items-center gap-2.5">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[10px] bg-gradient-to-br from-[#7B8CFF] via-[#6366F1] to-[#4F46E5] text-white shadow-[0_4px_10px_-3px_rgba(99,102,241,0.45)] ring-1 ring-inset ring-white/30">
              <BarChart3 className="h-4 w-4 stroke-[2]" />
            </span>
            <div className="min-w-0">
              <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5">
                <h2 id={headingId} className="text-[13.5px] font-bold tracking-tight text-slate-900">
                  Commercial Revenue
                </h2>
                <span className="font-mono text-sm font-bold tracking-tight text-slate-900 tabular-nums">
                  {formatCurrency(selectedRevenue)}
                </span>
              </div>
              <div className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] font-medium text-slate-500" aria-label="Revenue legend">
                {channel !== 'pos' && <span className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-indigo-500" />B2B Field</span>}
                {channel !== 'b2b' && <span className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-teal-600" />Showroom POS</span>}
              </div>
            </div>
          </div>
          <div role="group" aria-label="Revenue channel" className="inline-flex max-w-full flex-wrap gap-0.5 rounded-xl border border-slate-200/85 bg-slate-50 p-0.5">
            {channels.map((tab) => (
              <button key={tab.id} type="button" aria-pressed={channel === tab.id} onClick={() => setChannel(tab.id)}
                className={cn('rounded-lg px-2.5 py-1 text-[11px] font-semibold transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 focus-visible:ring-offset-1', channel === tab.id ? 'bg-white text-slate-900 shadow-xs ring-1 ring-slate-200/80' : 'text-slate-500 hover:text-slate-900')}>
                {tab.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {points.length > 0 ? (
        <div className="px-2 pb-1.5 pt-2.5 sm:px-3.5">
          <div className="h-[175px] min-w-0 sm:h-[195px]" role="img" aria-label="Revenue by date. Exact values and sales counts are available in View chart data.">
            <ResponsiveContainer width="100%" height="100%" minWidth={0}>
              <BarChart data={points} margin={chartMargin} barGap={2} accessibilityLayer>
                <defs>
                  <linearGradient id={b2bGradient} x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#818CF8" /><stop offset="100%" stopColor="#4F46E5" /></linearGradient>
                  <linearGradient id={posGradient} x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#2DD4BF" /><stop offset="100%" stopColor="#0D9488" /></linearGradient>
                </defs>
                <CartesianGrid vertical={false} stroke="#E8EDF5" strokeDasharray="3 5" />
                <XAxis dataKey="label" axisLine={false} tickLine={false} tick={axisTick} minTickGap={30} height={26} tickMargin={6} />
                <YAxis axisLine={false} tickLine={false} tick={axisTick} tickFormatter={(value) => compactFormat.format(value)} width={54} domain={[revenueMin, revenueMax]} tickCount={5} />
                <Tooltip cursor={{ fill: '#EEF2FF', radius: 6 }} content={<RevenueTooltip channel={channel} />} />
                {channel !== 'pos' && <Bar dataKey="b2b" name="B2B Field Sales" fill={`url(#${b2bGradient})`} radius={[4, 4, 0, 0]} maxBarSize={24} isAnimationActive={false} />}
                {channel !== 'b2b' && <Bar dataKey="pos" name="Showroom POS" fill={`url(#${posGradient})`} radius={[4, 4, 0, 0]} maxBarSize={24} isAnimationActive={false} />}
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      ) : <p role="status" className="px-5 py-12 text-center text-xs text-slate-500">No chart data is available for this period.</p>}

      <div className="border-t border-slate-100 bg-slate-50/45">
        <button type="button" aria-expanded={showData} aria-controls={tableId} onClick={() => setShowData(!showData)}
          className="flex w-full items-center justify-between gap-3 px-4 py-2 text-[11.5px] font-semibold text-slate-600 hover:bg-slate-50 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-indigo-500">
          {showData ? 'Hide chart data' : 'View chart data'}
          {showData ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
        </button>
        {showData && (
          <div id={tableId} className="max-h-60 overflow-auto border-t border-slate-100 bg-white">
            <table className="w-full text-left text-xs">
              <caption className="px-4 py-1.5 text-left text-[11px] text-slate-500">Revenue by date, shown to whole rupees.</caption>
              <thead className="bg-slate-50 text-slate-500"><tr><th scope="col" className="px-4 py-1.5">Date</th>{channel !== 'pos' && <th scope="col" className="px-3 py-1.5 text-right">B2B revenue</th>}{channel !== 'b2b' && <th scope="col" className="px-3 py-1.5 text-right">POS revenue</th>}<th scope="col" className="px-4 py-1.5 text-right">{activityLabel}</th></tr></thead>
              <tbody className="divide-y divide-slate-100">{points.map((point) => (
                <tr key={point.date}><th scope="row" className="px-4 py-1.5 font-medium text-slate-600">{point.label}</th>{channel !== 'pos' && <td className="px-3 py-1.5 text-right tabular-nums">{formatCurrency(point.b2b)}</td>}{channel !== 'b2b' && <td className="px-3 py-1.5 text-right tabular-nums">{formatCurrency(point.pos)}</td>}<td className="px-4 py-1.5 text-right tabular-nums">{point[activityKey] == null ? 'Unavailable' : numberFormat.format(point[activityKey]!)}</td></tr>
              ))}</tbody>
            </table>
          </div>
        )}
      </div>
    </section>
  );
}
