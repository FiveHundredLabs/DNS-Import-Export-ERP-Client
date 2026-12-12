import { Calendar } from 'lucide-react';
import { DocumentExportActions } from '../../../../components/common/DocumentExportActions';
import type { LoadExportDocument } from '../../../../services/documentExport';
import { Input } from '../../../../components/ui/input';

export interface DateFilterState {
  preset: 'TODAY' | 'THIS_MONTH' | 'THIS_QUARTER' | 'THIS_YEAR' | 'CUSTOM';
  startDate: string;
  endDate: string;
}

interface ReportDateFilterBarProps {
  filter: DateFilterState;
  onChange: (filter: DateFilterState) => void;
  exportDocument?: LoadExportDocument;
  exportDisabled?: boolean;
}

export function ReportDateFilterBar({
  filter,
  onChange,
  exportDocument,
  exportDisabled,
}: ReportDateFilterBarProps) {
  const handlePreset = (preset: DateFilterState['preset']) => {
    const today = new Date();
    const yyyy = today.getFullYear();
    const mm = String(today.getMonth() + 1).padStart(2, '0');
    const dd = String(today.getDate()).padStart(2, '0');
    const todayStr = `${yyyy}-${mm}-${dd}`;

    if (preset === 'TODAY') {
      onChange({ preset, startDate: todayStr, endDate: todayStr });
    } else if (preset === 'THIS_MONTH') {
      const firstDay = `${yyyy}-${mm}-01`;
      onChange({ preset, startDate: firstDay, endDate: todayStr });
    } else if (preset === 'THIS_QUARTER') {
      const qStartMonth = Math.floor(today.getMonth() / 3) * 3 + 1;
      const firstDayQ = `${yyyy}-${String(qStartMonth).padStart(2, '0')}-01`;
      onChange({ preset, startDate: firstDayQ, endDate: todayStr });
    } else if (preset === 'THIS_YEAR') {
      onChange({ preset, startDate: `${yyyy}-01-01`, endDate: todayStr });
    } else {
      onChange({ ...filter, preset: 'CUSTOM' });
    }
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
            type="date" aria-label="Start date"
            value={filter.startDate}
            onChange={(e) =>
              onChange({ ...filter, preset: 'CUSTOM', startDate: e.target.value })
            }
            className="h-9 w-[8.25rem] text-xs"
          />
          <span className="text-slate-400 font-medium">to</span>
          <Input
            type="date" aria-label="End date"
            value={filter.endDate}
            onChange={(e) =>
              onChange({ ...filter, preset: 'CUSTOM', endDate: e.target.value })
            }
            className="h-9 w-[8.25rem] text-xs"
          />
        </div>

        {exportDocument && <DocumentExportActions load={exportDocument} disabled={exportDisabled} />}
      </div>
    </div>
  );
}
