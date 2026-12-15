import type { ReactNode } from 'react';
import { Calendar } from 'lucide-react';
import { DocumentExportActions } from '../../../../components/common/DocumentExportActions';
import type { LoadExportDocument } from '../../../../services/documentExport';
import { Input } from '../../../../components/ui/input';

import { reportPeriod, validRange, type DateFilterState } from './reportFilters';
export type { DateFilterState } from './reportFilters';

interface ReportDateFilterBarProps {
  filter: DateFilterState;
  onChange: (filter: DateFilterState) => void;
  exportDocument?: LoadExportDocument;
  exportDisabled?: boolean;
  children?: ReactNode;
}

export function ReportDateFilterBar({
  filter,
  onChange,
  exportDocument,
  exportDisabled,
  children,
}: ReportDateFilterBarProps) {
  const handlePreset = (preset: DateFilterState['preset']) => {
    onChange(preset === 'CUSTOM' ? { ...filter, preset } : reportPeriod(preset));
  };


  return (
    <div className="finance-report-toolbar rounded-lg border border-slate-200 bg-white p-3 shadow-sm print:hidden">
      {/* Presets */}
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-xs font-semibold text-slate-500 flex items-center gap-1.5">
          <Calendar className="h-3.5 w-3.5 text-primary" />
          Period:
        </span>
        <div className="flex max-w-full flex-wrap rounded-md border border-slate-200 bg-slate-50 p-0.5 text-xs">
          {(['THIS_MONTH', 'THIS_QUARTER', 'THIS_YEAR', 'TODAY', 'CUSTOM'] as const).map((p) => (
            <button
              key={p}
              type="button"
              onClick={() => handlePreset(p)}
              aria-pressed={filter.preset === p}
              className={`rounded px-2.5 py-1 font-medium transition-colors ${
                filter.preset === p
                  ? 'bg-white text-primary-text shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {p === 'THIS_MONTH'
                ? 'This Month'
                : p === 'THIS_QUARTER'
                ? 'This Quarter'
                : p === 'THIS_YEAR'
                ? 'This Year'
                : p === 'TODAY'
                ? 'Today'
                : 'Custom'}
            </button>
          ))}
        </div>
      </div>

      {/* Date Pickers & Actions */}
      <div className="finance-report-actions">
        <div className="finance-date-range text-xs">
          <Input
            type="date" aria-label="Start date" title="Start date"
            value={filter.startDate}
            onChange={(e) =>
              onChange({ ...filter, preset: 'CUSTOM', startDate: e.target.value })
            }
            className="h-9 w-full min-w-0 text-xs"
          />
          <span className="text-slate-400 font-medium">to</span>
          <Input
            type="date" aria-label="End date" title="End date"
            value={filter.endDate}
            onChange={(e) =>
              onChange({ ...filter, preset: 'CUSTOM', endDate: e.target.value })
            }
            className="h-9 w-full min-w-0 text-xs"
          />
        </div>

      </div>
      {children}
      {exportDocument && <DocumentExportActions load={exportDocument} disabled={exportDisabled || !validRange(filter)} />}
      {!validRange(filter) && <p role="alert" className="w-full text-xs text-destructive">Choose a start and end date. The end date must be on or after the start date.</p>}
    </div>
  );
}
