import React from 'react';
import { cn } from '../../../../utils/cn';

export interface ExecutiveChartCardProps {
  title: string;
  subtitle?: string;
  headerRight?: React.ReactNode;
  footer?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
  contentClassName?: string;
}

export function ExecutiveChartCard({
  title,
  subtitle,
  headerRight,
  footer,
  children,
  className,
  contentClassName,
}: ExecutiveChartCardProps) {
  return (
    <div
      className={cn(
        'rounded-2xl border border-slate-200/85 bg-white shadow-card flex flex-col justify-between overflow-hidden',
        className,
      )}
    >
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 border-b border-slate-100 px-5 py-4">
        <div className="min-w-0">
          <h2 className="text-[15px] font-bold tracking-tight text-slate-900 truncate">
            {title}
          </h2>
          {subtitle && (
            <p className="mt-0.5 text-xs text-slate-500 truncate">{subtitle}</p>
          )}
        </div>
        {headerRight && <div className="shrink-0">{headerRight}</div>}
      </div>

      <div className={cn('p-5 flex-1', contentClassName)}>{children}</div>

      {footer && (
        <div className="border-t border-slate-100 bg-slate-50/50 px-5 py-3 text-xs text-slate-500">
          {footer}
        </div>
      )}
    </div>
  );
}
