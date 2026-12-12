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
  subtitle: string;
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
    <div className="relative overflow-hidden rounded-2xl border border-slate-200/85 bg-white p-5 sm:p-6 shadow-card">
      {/* Subtle architectural top accent hairline */}
      <div
        className="pointer-events-none absolute inset-x-0 top-0 h-[3px]"
        style={{ background: 'linear-gradient(90deg, var(--primary) 0%, #0D9488 55%, #059669 100%)' }}
      />

      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div className="min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-primary-light px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-wider text-primary border border-primary-border">
              <span className="h-1.5 w-1.5 rounded-full bg-primary" />
              {roleBadge}
            </span>
            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[10.5px] font-semibold text-emerald-700 border border-emerald-200/80">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse" />
              Live Data
            </span>
          </div>
          <h1 className="mt-2 text-xl sm:text-2xl font-bold tracking-tight text-slate-900">
            {title}
          </h1>
          <p className="mt-0.5 text-xs sm:text-[13px] text-slate-500">
            {subtitle}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          {rightSlot}

          {range && onRangeChange && <div
            role="group"
            aria-label="Dashboard date range"
            className="inline-flex items-center gap-0.5 rounded-xl border border-slate-200/90 bg-slate-50 p-1"
          >
            <Calendar className="h-3.5 w-3.5 text-slate-400 ml-2 mr-1 hidden sm:block" />
            {RANGES.map((item) => {
              const active = range === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onRangeChange(item.id)}
                  aria-pressed={active}
                  className={cn(
                    'px-2.5 py-1 rounded-lg text-xs font-semibold transition-all cursor-pointer tabular-nums',
                    active
                      ? 'bg-white text-slate-900 shadow-xs ring-1 ring-slate-200/80'
                      : 'text-slate-500 hover:text-slate-800',
                  )}
                >
                  {item.label}
                </button>
              );
            })}
          </div>}

          {onRefresh && (
            <button
              type="button"
              onClick={onRefresh}
              title="Refresh dashboard metrics"
              className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200/90 bg-white text-slate-600 hover:bg-slate-50 hover:text-slate-900 transition-colors cursor-pointer"
            >
              <RefreshCw className={cn('h-4 w-4', isRefreshing && 'animate-spin text-primary')} />
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
