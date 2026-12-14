import { Button } from '../../components/ui/button';
import { Input } from '../../components/ui/input';
import { Badge } from '../../components/ui/badge';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '../../components/ui/select';
import { Printer, RotateCcw, MapPin, UserCheck } from 'lucide-react';
import { ReportFilter } from '../../types/reports';
import { User } from '../../types/auth';
import { useAreas } from '../../hooks/useAreas';
import { useUsers } from '../../hooks/useUsers';

interface ReportsFilterToolbarProps {
  user: User | null;
  filter: ReportFilter;
  onFilterChange: (updates: Partial<ReportFilter>) => void;
  onReset: () => void;
  onPrint: () => void;
  activeTabTitle: string;
}

export function ReportsFilterToolbar({
  user,
  filter,
  onFilterChange,
  onReset,
  onPrint,
  activeTabTitle,
}: ReportsFilterToolbarProps) {
  const { areas } = useAreas();
  const { users } = useUsers();
  const isAreaLocked = user?.role === 'AREA_MANAGER' || user?.role === 'SALES_REP';
  const isRepLocked = user?.role === 'SALES_REP';

  const reps = users.filter((u) => u.role === 'SALES_REP');

  const getScopeLabel = () => {
    if (user?.role === 'SALES_REP') {
      return `Portfolio: ${user.name} (Sales Rep)`;
    }
    if (user?.role === 'AREA_MANAGER') {
      return `Territory: ${user.areaName || 'Kelaniya'} (Locked)`;
    }
    if (filter.areaId) {
      const area = areas.find((a) => a.id === filter.areaId);
      return `Territory: ${area?.name || filter.areaId}`;
    }
    return 'Organization-Wide Consolidated Scope';
  };

  return (
    <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Badge
            variant="outline"
            className="flex items-center gap-1.5 px-3 py-1 font-semibold text-xs border-primary-border bg-primary-light/50 text-primary-text"
          >
            {user?.role === 'SALES_REP' ? (
              <UserCheck className="w-3.5 h-3.5 text-primary" />
            ) : (
              <MapPin className="w-3.5 h-3.5 text-primary" />
            )}
            <span>{getScopeLabel()}</span>
          </Badge>
          <span className="text-xs text-slate-400">|</span>
          <span className="text-xs font-medium text-slate-500">Active View: {activeTabTitle}</span>
        </div>

        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={onPrint}
            className="flex items-center gap-1.5 text-slate-700 hover:text-slate-900"
          >
            <Printer className="w-4 h-4" />
            <span>Print</span>
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 lg:grid-cols-5 gap-3 pt-2 border-t border-slate-100">
        <div>
          <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-500 mb-1">
            Start Date
          </label>
          <Input
            type="date"
            value={filter.startDate || ''}
            onChange={(e) => onFilterChange({ startDate: e.target.value || undefined })}
            className="h-9 text-xs"
          />
        </div>

        <div>
          <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-500 mb-1">
            End Date
          </label>
          <Input
            type="date"
            value={filter.endDate || ''}
            onChange={(e) => onFilterChange({ endDate: e.target.value || undefined })}
            className="h-9 text-xs"
          />
        </div>

        <div>
          <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-500 mb-1">
            Territory / Area
          </label>
          <Select
            value={filter.areaId || '__all__'}
            disabled={isAreaLocked}
            onValueChange={(val) => onFilterChange({ areaId: val === '__all__' ? undefined : val })}
          >
            <SelectTrigger
              aria-label="Filter by Territory"
              data-testid="area-filter-select"
              disabled={isAreaLocked}
              className="w-full h-9 rounded-md border border-slate-200 bg-white px-3 py-1 text-xs text-slate-900 disabled:bg-slate-100 disabled:cursor-not-allowed"
            >
              <SelectValue placeholder="All Territories" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="__all__">All Territories</SelectItem>
              {areas.map((a) => (
                <SelectItem key={a.id} value={a.id}>
                  {a.name} ({a.code || a.id.slice(0, 4)})
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div>
          <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-500 mb-1">
            Sales Representative
          </label>
          <Select
            value={filter.salesRepId || '__all__'}
            disabled={isRepLocked}
            onValueChange={(val) => onFilterChange({ salesRepId: val === '__all__' ? undefined : val })}
          >
            <SelectTrigger
              aria-label="Filter by Sales Representative"
              data-testid="sales-rep-filter-select"
              disabled={isRepLocked}
              className="w-full h-9 rounded-md border border-slate-200 bg-white px-3 py-1 text-xs text-slate-900 disabled:bg-slate-100 disabled:cursor-not-allowed"
            >
              <SelectValue placeholder="All Sales Reps" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="__all__">All Sales Reps</SelectItem>
              {reps.map((r) => (
                <SelectItem key={r.id} value={r.id}>
                  {r.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="flex items-end">
          <Button
            variant="ghost"
            size="sm"
            onClick={onReset}
            className="w-full h-9 text-xs text-slate-600 hover:text-slate-900 hover:bg-slate-100 flex items-center justify-center gap-1.5"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Reset Filters</span>
          </Button>
        </div>
      </div>
    </div>
  );
}

interface ReportsDateFilterToolbarProps {
  filter: ReportFilter;
  onFilterChange: (updates: Partial<ReportFilter>) => void;
  onReset: () => void;
  onPrint: () => void;
}

export function ReportsDateFilterToolbar({ filter, onFilterChange, onReset, onPrint }: ReportsDateFilterToolbarProps) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm font-medium text-slate-700">Sales summary · Asia/Colombo reporting periods</p>
        <Button variant="outline" size="sm" onClick={onPrint} className="flex items-center gap-1.5">
          <Printer className="h-4 w-4" /> Print
        </Button>
      </div>
      <div className="grid grid-cols-1 gap-3 border-t border-slate-100 pt-3 sm:grid-cols-2 lg:grid-cols-3">
        <label className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
          Start Date
          <Input type="date" value={filter.startDate || ''} onChange={(event) => onFilterChange({ startDate: event.target.value || undefined })} className="mt-1 h-9 text-xs" />
        </label>
        <label className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
          End Date
          <Input type="date" value={filter.endDate || ''} onChange={(event) => onFilterChange({ endDate: event.target.value || undefined })} className="mt-1 h-9 text-xs" />
        </label>
        <div className="flex items-end">
          <Button variant="ghost" size="sm" onClick={onReset} className="h-9 w-full gap-1.5 text-xs text-slate-600">
            <RotateCcw className="h-3.5 w-3.5" /> Reset Dates
          </Button>
        </div>
      </div>
      <p className="mt-3 text-xs text-slate-500">Use the detailed Sales Summary report for paginated periods and PDF/Excel exports.</p>
    </div>
  );
}
