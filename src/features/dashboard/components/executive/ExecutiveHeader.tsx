import React from 'react';
import { Calendar, RefreshCw } from 'lucide-react';
import type { DashboardRange } from '../../../../api/dashboards/dashboards.types';
import { cn } from '../../../../utils/cn';

const RANGES: { id: DashboardRange; label: string }[] = [
  { id: '7d', label: '7D' },
  { id: '30d', label: '30D' },
  { id: '90d', label: '90D' },
  { id: '12m', label: '12M' },
];

export interface ExecutiveHeaderProps {
  title: string;
  subtitle?: string;
  roleBadge: string;
  range?: DashboardRange;
  onRangeChange?: (range: DashboardRange) => void;
  rightSlot?: React.ReactNode;
  onRefresh?: () => void;
  isRefreshing?: boolean;
}

export function ExecutiveHeader({
  title,
  subtitle,
  roleBadge,
  range,
  onRangeChange,
  rightSlot,
  onRefresh,
  isRefreshing = false,
}: ExecutiveHeaderProps) {
  return (
    <div className="relative overflow-hidden rounded-[20px] border border-slate-200/75 bg-white px-4 py-3 sm:px-5 shadow-[0_4px_20px_-8px_rgba(15,23,42,0.08)]">
      {/* Subtle architectural top accent hairline */}
      <div
        className="pointer-events-none absolute inset-x-0 top-0 h-[2.5px]"
        style={{ background: 'linear-gradient(90deg, var(--primary) 0%, #0D9488 55%, #059669 100%)' }}
      />

      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-2.5">
        <div className="min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <h1 className="text-lg sm:text-[19px] font-bold tracking-tight text-slate-900 leading-tight">
              {title}
            </h1>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-primary-light px-2.5 py-0.5 text-[10.5px] font-semibold uppercase tracking-wider text-primary border border-primary-border">
              <span className="h-1.5 w-1.5 rounded-full bg-primary" />
              {roleBadge}
            </span>
            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-700 border border-emerald-200/80">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse" />
              Live Data
            </span>
          </div>
          {subtitle && (
            <p className="mt-0.5 text-xs text-slate-500 leading-snug">
              {subtitle}
            </p>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {rightSlot}

          {range && onRangeChange && (
            <div
              role="group"
              aria-label="Dashboard date range"
              className="inline-flex items-center gap-0.5 rounded-xl border border-slate-200/85 bg-slate-50 p-0.5"
            >
              <Calendar className="h-3.5 w-3.5 text-slate-400 ml-1.5 mr-1 hidden sm:block" />
              {RANGES.map((item) => {
                const active = range === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onRangeChange(item.id)}
                    aria-pressed={active}
                    className={cn(
                      'px-2 py-1 rounded-lg text-[11.5px] font-semibold transition-all cursor-pointer tabular-nums',
                      active
                        ? 'bg-white text-slate-900 shadow-xs ring-1 ring-slate-200/80'
                        : 'text-slate-500 hover:text-slate-800',
                    )}
                  >
                    {item.label}
                  </button>
                );
              })}
            </div>
          )}

          {onRefresh && (
            <button
              type="button"
              onClick={onRefresh}
              title="Refresh dashboard metrics"
              className="inline-flex h-8 w-8 items-center justify-center rounded-xl border border-slate-200/85 bg-white text-slate-600 hover:bg-slate-50 hover:text-slate-900 transition-colors cursor-pointer"
            >
              <RefreshCw className={cn('h-3.5 w-3.5', isRefreshing && 'animate-spin text-primary')} />
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
