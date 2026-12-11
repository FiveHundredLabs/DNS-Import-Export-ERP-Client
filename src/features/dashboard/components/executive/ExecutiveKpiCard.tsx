import React from 'react';
import { LucideIcon, TrendingUp, TrendingDown, ArrowUpRight } from 'lucide-react';
import { cn } from '../../../../utils/cn';
import type { KpiDelta } from '../../../../api/dashboards/dashboards.types';

export type ExecutiveKpiAccent = 'primary' | 'emerald' | 'teal' | 'amber' | 'rose' | 'violet';

const ACCENT_MAP: Record<
  ExecutiveKpiAccent,
  { bar: string; iconWrap: string; badge: string; progress: string }
> = {
  primary: {
    bar: 'bg-primary',
    iconWrap: 'bg-primary-light text-primary border-primary-border/60',
    badge: 'bg-primary-light text-primary border-primary-border',
    progress: 'bg-primary',
  },
  emerald: {
    bar: 'bg-emerald-600',
    iconWrap: 'bg-emerald-50 text-emerald-700 border-emerald-200/70',
    badge: 'bg-emerald-50 text-emerald-700 border-emerald-200/80',
    progress: 'bg-emerald-500',
  },
  teal: {
    bar: 'bg-teal-600',
    iconWrap: 'bg-teal-50 text-teal-700 border-teal-200/70',
    badge: 'bg-teal-50 text-teal-700 border-teal-200/80',
    progress: 'bg-teal-500',
  },
  amber: {
    bar: 'bg-amber-500',
    iconWrap: 'bg-amber-50 text-amber-700 border-amber-200/70',
    badge: 'bg-amber-50 text-amber-800 border-amber-200/80',
    progress: 'bg-amber-500',
  },
  rose: {
    bar: 'bg-rose-600',
    iconWrap: 'bg-rose-50 text-rose-700 border-rose-200/70',
    badge: 'bg-rose-50 text-rose-700 border-rose-200/80',
    progress: 'bg-rose-500',
  },
  violet: {
    bar: 'bg-violet-600',
    iconWrap: 'bg-violet-50 text-violet-700 border-violet-200/70',
    badge: 'bg-violet-50 text-violet-700 border-violet-200/80',
    progress: 'bg-violet-500',
  },
};

export interface ExecutiveKpiCardProps {
  label: string;
  value: string;
  sublabel?: string;
  icon: LucideIcon;
  accent?: ExecutiveKpiAccent;
  delta?: KpiDelta;
  pillText?: string;
  progressPct?: number;
  progressCaption?: string;
  onClick?: () => void;
  className?: string;
}

export function ExecutiveKpiCard({
  label,
  value,
  sublabel,
  icon: Icon,
  accent = 'primary',
  delta,
  pillText,
  progressPct,
  progressCaption,
  onClick,
  className,
}: ExecutiveKpiCardProps) {
  const style = ACCENT_MAP[accent];

  return (
    <div
      onClick={onClick}
      role={onClick ? 'button' : undefined}
      tabIndex={onClick ? 0 : undefined}
      onKeyDown={onClick ? (e) => e.key === 'Enter' && onClick() : undefined}
      className={cn(
        'group relative overflow-hidden rounded-2xl border border-slate-200/85 bg-white p-5 shadow-card transition-all duration-200 flex flex-col justify-between min-w-0',
        onClick && 'cursor-pointer hover:border-slate-300 hover:shadow-md active:scale-[0.995]',
        className,
      )}
    >
      {/* Top 3px semantic bar */}
      <div className={cn('absolute inset-x-0 top-0 h-[3px] opacity-85', style.bar)} />

      {/* Top row: Label + Icon */}
      <div className="flex items-start justify-between gap-3">
        <span className="text-[11px] font-semibold uppercase tracking-[0.06em] text-slate-500 leading-snug">
          {label}
        </span>
        <div
          className={cn(
            'flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border transition-transform duration-200 group-hover:scale-105',
            style.iconWrap,
          )}
        >
          <Icon className="h-4 w-4" />
        </div>
      </div>

      {/* Primary KPI Metric */}
      <div className="mt-3 flex items-baseline justify-between gap-2 flex-wrap">
        <div className="font-mono text-2xl font-bold tracking-tight text-slate-900 tabular-nums truncate">
          {value}
        </div>
        {delta ? (
          <span
            className={cn(
              'inline-flex items-center gap-0.5 rounded-full px-2 py-0.5 text-[11px] font-semibold border tabular-nums shrink-0',
              delta.isPositive
                ? 'bg-emerald-50 text-emerald-700 border-emerald-200/80'
                : 'bg-rose-50 text-rose-700 border-rose-200/80',
            )}
          >
            {delta.isPositive ? (
              <TrendingUp className="h-3 w-3" />
            ) : (
              <TrendingDown className="h-3 w-3" />
            )}
            {delta.value}
          </span>
        ) : pillText ? (
          <span
            className={cn(
              'inline-flex items-center rounded-full px-2 py-0.5 text-[10.5px] font-semibold border shrink-0',
              style.badge,
            )}
          >
            {pillText}
          </span>
        ) : null}
      </div>

      {/* Optional Progress Bar */}
      {typeof progressPct === 'number' && (
        <div className="mt-3 space-y-1.5">
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
            <div
              className={cn('h-full rounded-full transition-all duration-500', style.progress)}
              style={{ width: `${Math.min(Math.max(progressPct, 0), 100)}%` }}
            />
          </div>
          {progressCaption && (
            <div className="flex items-center justify-between text-[11px] text-slate-500">
              <span className="truncate">{progressCaption}</span>
              <span className="font-mono font-semibold text-slate-700 tabular-nums shrink-0">
                {progressPct.toFixed(1)}%
              </span>
            </div>
          )}
        </div>
      )}

      {/* Footer insight */}
      {sublabel && (
        <div className="mt-3 pt-2.5 border-t border-slate-100 flex items-center justify-between gap-2 text-[11.5px] text-slate-500">
          <span className="truncate">{sublabel}</span>
          {onClick && (
            <ArrowUpRight className="h-3.5 w-3.5 text-slate-400 group-hover:text-primary shrink-0 transition-colors" />
          )}
        </div>
      )}
    </div>
  );
}
