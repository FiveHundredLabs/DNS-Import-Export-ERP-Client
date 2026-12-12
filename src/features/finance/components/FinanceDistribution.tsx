import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from 'recharts';
import { ExecutiveTooltip } from '../../dashboard/components/executive/ExecutiveTooltip';
import { formatCompactLkr } from '../../dashboard/components/executive/dashboardChartPalette';
import { formatCurrency } from '../../../utils/formatters';

export type FinanceDistributionRow = { label: string; value: number; color: string };

export function FinanceDistribution({ rows, totalLabel }: {
  rows: FinanceDistributionRow[];
  totalLabel: string;
}) {
  const total = rows.reduce((sum, { value }) => sum + value, 0);
  const hasShares = total > 0 && rows.every(({ value }) => value >= 0);
  const slices = hasShares ? rows.filter(({ value }) => value > 0) : [];

  return (
    <>
      {hasShares && (
        <div className="relative h-[158px] w-full">
          <ResponsiveContainer width="100%" height="100%" minWidth={0}>
            <PieChart>
              <Pie data={slices} dataKey="value" nameKey="label" innerRadius={46} outerRadius={69}
                cornerRadius={slices.length > 1 ? 4 : 0} paddingAngle={slices.length > 1 ? 3 : 0}
                stroke="none" isAnimationActive={false}>
                {slices.map(({ label, color }) => <Cell key={label} fill={color} />)}
              </Pie>
              <Tooltip content={({ active, payload }) => (
                <ExecutiveTooltip active={active} payload={payload?.map(({ name, value, payload: slice }) => ({
                  name: String(name), value: Number(value), color: slice?.color,
                }))} />
              )} />
            </PieChart>
          </ResponsiveContainer>
          <div className="pointer-events-none absolute inset-0 z-10 flex flex-col items-center justify-center text-center">
            <span className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">{totalLabel}</span>
            <span title={formatCurrency(total)} className="font-mono text-sm font-bold text-slate-900 tabular-nums">{formatCompactLkr(total)}</span>
          </div>
        </div>
      )}
      <dl className="space-y-1.5">
        {rows.map(({ label, color, value }) => (
          <div key={label} className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1 rounded-lg bg-slate-50 px-2.5 py-1.5 text-xs">
            <dt className="flex items-center gap-1.5 font-medium text-slate-700">
              <span aria-hidden className="size-2 shrink-0 rounded-full" style={{ backgroundColor: color }} />{label}
            </dt>
            <dd className="flex flex-wrap items-baseline gap-x-2 tabular-nums">
              <span className="font-mono font-semibold text-slate-900">{formatCurrency(value)}</span>
              {hasShares && <span className="text-slate-500">{(100 * value / total).toFixed(1)}%</span>}
            </dd>
          </div>
        ))}
      </dl>
      {!hasShares && rows.some(({ value }) => value < 0) && (
        <p className="mt-2 text-xs text-slate-600">Share percentages are unavailable for negative amounts.</p>
      )}
    </>
  );
}
