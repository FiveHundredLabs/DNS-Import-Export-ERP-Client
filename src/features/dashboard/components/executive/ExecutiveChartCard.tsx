import React from 'react';
import type { LucideIcon } from 'lucide-react';
import { cn } from '../../../../utils/cn';

export type ExecutiveCardIconTone = 'indigo' | 'teal' | 'amber' | 'rose' | 'emerald' | 'slate';

const ICON_TONE_CLASSES: Record<ExecutiveCardIconTone, string> = {
  indigo: 'bg-gradient-to-br from-[#7B8CFF] via-[#6366F1] to-[#4F46E5] text-white shadow-[0_4px_10px_-3px_rgba(99,102,241,0.45)] ring-1 ring-inset ring-white/30',
  teal: 'bg-gradient-to-br from-[#2DD4BF] via-[#14B8A6] to-[#0F766E] text-white shadow-[0_4px_10px_-3px_rgba(20,184,166,0.42)] ring-1 ring-inset ring-white/30',
  amber: 'bg-gradient-to-br from-[#FBBF49] via-[#E59E28] to-[#C97A12] text-white shadow-[0_4px_10px_-3px_rgba(217,119,6,0.4)] ring-1 ring-inset ring-white/30',
  rose: 'bg-gradient-to-br from-[#FF6AB0] via-[#F2468E] to-[#DC2B74] text-white shadow-[0_4px_10px_-3px_rgba(236,72,153,0.42)] ring-1 ring-inset ring-white/30',
  emerald: 'bg-gradient-to-br from-[#34D399] via-[#10B981] to-[#059669] text-white shadow-[0_4px_10px_-3px_rgba(16,185,129,0.4)] ring-1 ring-inset ring-white/30',
  slate: 'bg-slate-100 text-slate-700 border border-slate-200/80',
};

export interface ExecutiveChartCardProps {
  title: string;
  subtitle?: string;
  icon?: LucideIcon;
  iconTone?: ExecutiveCardIconTone;
  headerRight?: React.ReactNode;
  footer?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
  contentClassName?: string;
}

export function ExecutiveChartCard({
  title,
  subtitle,
  icon: Icon,
  iconTone = 'indigo',
  headerRight,
  footer,
  children,
  className,
  contentClassName,
}: ExecutiveChartCardProps) {
  return (
    <div
      className={cn(
        'rounded-[20px] border border-slate-200/75 bg-white shadow-[0_4px_20px_-8px_rgba(15,23,42,0.08)] flex flex-col justify-between overflow-hidden',
        className,
      )}
    >
      <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-slate-100/90 px-4 py-3">
        <div className="flex items-center gap-2.5 min-w-0">
          {Icon && (
            <span
              className={cn(
                'flex h-8 w-8 shrink-0 items-center justify-center rounded-[10px]',
                ICON_TONE_CLASSES[iconTone],
              )}
            >
              <Icon className="h-4 w-4 stroke-[2]" />
            </span>
          )}
          <div className="min-w-0">
            <h2 className="text-[13.5px] font-bold tracking-tight text-slate-900 leading-snug">
              {title}
            </h2>
            {subtitle && (
              <p className="mt-0.5 text-[11px] font-medium text-slate-400 leading-snug">
                {subtitle}
              </p>
            )}
          </div>
        </div>
        {headerRight && <div className="shrink-0">{headerRight}</div>}
      </div>

      <div className={cn('p-4 flex-1', contentClassName)}>{children}</div>

      {footer && (
        <div className="border-t border-slate-100 bg-slate-50/55 px-4 py-2.5 text-[11.5px] text-slate-500">
          {footer}
        </div>
      )}
    </div>
  );
}
