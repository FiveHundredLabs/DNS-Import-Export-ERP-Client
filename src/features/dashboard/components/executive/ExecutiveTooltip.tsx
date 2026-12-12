import { formatCurrency } from '../../../../utils/formatters';

export interface ExecutiveTooltipProps {
  active?: boolean;
  payload?: Array<{
    name?: string;
    value?: number;
    color?: string;
    dataKey?: string;
  }>;
  label?: string;
  valueFormatter?: (val: number, name?: string) => string;
  footerNote?: (payload: any[]) => string | null;
}

export function ExecutiveTooltip({
  active,
  payload,
  label,
  valueFormatter,
  footerNote,
}: ExecutiveTooltipProps) {
  if (!active || !payload || payload.length === 0) return null;

  const note = footerNote ? footerNote(payload) : null;

  return (
    <div className="min-w-[190px] rounded-xl border border-slate-200/90 bg-white/95 backdrop-blur-md p-3 shadow-lg text-xs">
      {label && (
        <div className="mb-2 border-b border-slate-100 pb-1.5 font-bold text-slate-900">
          {label}
        </div>
      )}
      <div className="space-y-1.5">
        {payload.map((entry, index) => {
          const val = Number(entry.value ?? 0);
          const formatted = valueFormatter
            ? valueFormatter(val, entry.name)
            : formatCurrency(val);
          return (
            <div key={`${entry.dataKey}-${index}`} className="flex items-center justify-between gap-4">
              <span className="flex items-center gap-1.5 text-slate-600 font-medium">
                <span
                  className="h-2.5 w-2.5 rounded-full shrink-0"
                  style={{ backgroundColor: entry.color || 'var(--primary)' }}
                />
                <span className="truncate">{entry.name}</span>
              </span>
              <span className="font-mono font-bold text-slate-900 tabular-nums">
                {formatted}
              </span>
            </div>
          );
        })}
      </div>
      {note && (
        <div className="mt-2 border-t border-slate-100 pt-1.5 text-[11px] font-medium text-slate-500">
          {note}
        </div>
      )}
    </div>
  );
}
