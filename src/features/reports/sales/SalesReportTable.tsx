import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ArrowLeft } from 'lucide-react';
import { apiGet } from '../../../api/client';
import { DocumentExportActions } from '../../../components/common/DocumentExportActions';
import { Button } from '../../../components/ui/button';
import { Input } from '../../../components/ui/input';
import { documentTable, type DocumentColumn, type ExportValue } from '../../../services/documentExport';
import { useAuth } from '../../../hooks/useAuth';

export interface SalesReportRow {
  id?: string;
  [key: string]: unknown;
}

export interface SalesReportColumn extends DocumentColumn<SalesReportRow> {
  sortKey?: string;
}

export interface SalesReportFilter {
  name: string;
  label: string;
  options: Array<{ value: string; label: string }>;
}

interface SalesReportResponse {
  rows: SalesReportRow[];
  total: number;
  pageSize: number;
  summary?: Record<string, number>;
  note?: string;
  configurationMissing?: boolean;
  message?: string;
  period?: { label?: string; startDate?: string; endDate?: string };
}

interface Props {
  title: string;
  subtitle: string;
  endpoint: string;
  columns: SalesReportColumn[];
  countLabel?: string;
  filters?: SalesReportFilter[];
  groupBy?: boolean;
  periodSelector?: boolean;
  dateFilters?: boolean;
  summaryLabels?: Record<string, { label: string; format?: 'amount' | 'integer' }>;
  unsorted?: boolean;
  backPath?: string;
}

const todayColombo = () => new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Colombo' }).format(new Date());

function defaultRange() {
  const end = todayColombo();
  const date = new Date(`${end}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() - 29);
  return { from: date.toISOString().slice(0, 10), to: end };
}

function formatDate(value: unknown) {
  if (!value) return '';
  const date = new Date(String(value));
  return Number.isNaN(date.getTime()) ? String(value) : new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Colombo' }).format(date);
}

function formatCell(value: unknown, format?: 'amount' | 'integer') {
  if (value == null || value === '') return '—';
  if (format === 'amount') return `LKR ${Number(value).toLocaleString('en-LK', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  if (format === 'integer') return Number(value).toLocaleString('en-LK', { maximumFractionDigits: 0 });
  return String(value).replace(/_/g, ' ');
}

export function SalesReportTable({
  title, subtitle, endpoint, columns, countLabel = 'rows', filters = [], groupBy = false,
  periodSelector = false, dateFilters = true, summaryLabels = {}, unsorted = false, backPath = '/reports/sales',
}: Props) {
  const { rawUser, canAccessRoute } = useAuth();
  const resolvedBack = useMemo(() => {
    if (!rawUser || canAccessRoute(backPath)) {
      return { path: backPath, label: 'Back to Reports' };
    }
    if (canAccessRoute('/finance/reports')) {
      return { path: '/finance/reports', label: 'Back to Financial Reports' };
    }
    if (canAccessRoute('/reports/finance')) {
      return { path: '/reports/finance', label: 'Back to Financial Reports' };
    }
    if (canAccessRoute('/payments/collection-tracking')) {
      return { path: '/payments/collection-tracking', label: 'Back to Collection Tracking' };
    }
    return { path: '/', label: 'Back to Dashboard' };
  }, [rawUser, canAccessRoute, backPath]);

  const initial = useMemo(defaultRange, []);
  const [filtersKey, setFiltersKey] = useState(() => {
    const params = new URLSearchParams();
    if (dateFilters) { params.set('from', initial.from); params.set('to', initial.to); }
    if (periodSelector) params.set('periodId', '');
    return params.toString();
  });
  const [page, setPage] = useState(1);
  const [sortBy, setSortBy] = useState('');
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('desc');
  const periodQuery = useQuery({
    queryKey: ['/reports/sales/commission-periods'],
    queryFn: ({ signal }) => apiGet<Array<{ id: string; label: string; startDate: string; endDate: string; status: string }>>('/reports/sales/commission-periods', { signal }),
    enabled: periodSelector,
    staleTime: 60_000,
  });
  const applied = new URLSearchParams(filtersKey);
  const periodId = applied.get('periodId') || '';
  const buildQuery = (includePage: boolean) => {
    const params = new URLSearchParams(filtersKey);
    if (includePage) params.set('page', String(page));
    if (sortBy) { params.set('sortBy', sortBy); params.set('sortOrder', sortOrder); }
    return params.toString();
  };
  const query = useQuery({
    queryKey: [endpoint, filtersKey, page, sortBy, sortOrder],
    queryFn: ({ signal }) => apiGet<SalesReportResponse>(`${endpoint}?${buildQuery(true)}`, { signal }),
    enabled: !periodSelector || Boolean(periodId),
    staleTime: 15_000,
  });
  const loadExport = async () => {
    const result = await apiGet<SalesReportResponse>(`${endpoint}/export?${buildQuery(false)}`);
    const appliedFilters = new URLSearchParams(filtersKey);
    const details: Array<[string, ExportValue]> = [
      ...(dateFilters ? [['Period (Asia/Colombo)', `${appliedFilters.get('from') || 'Beginning'} to ${appliedFilters.get('to') || 'No end date'}`] as [string, ExportValue]] : []),
      ...(periodSelector ? [['Commission period', result.period?.label ?? ''] as [string, ExportValue]] : []),
      ...filters.map(({ name, label, options }) => [label, options.find(option => option.value === appliedFilters.get(name))?.label ?? 'All'] as [string, ExportValue]),
      ['Matching records', result.total],
      ...Object.entries(result.summary ?? {}).map(([key, value]) => [summaryLabels[key]?.label ?? key, value] as [string, ExportValue]),
      ...(result.note ? [['Report note', result.note] as [string, ExportValue]] : []),
    ];
    return {
      title,
      filename: title,
      orientation: 'landscape' as const,
      theme: { primary: '#253783', soft: '#F1F4FC' },
      details,
      tables: [documentTable(title, result.rows, columns)],
    };
  };

  return <main className="mx-auto w-full max-w-screen-2xl space-y-4 p-4 md:p-6">
    <Link
      to={resolvedBack.path}
      className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-primary transition-colors"
    >
      <ArrowLeft className="h-4 w-4" />
      <span>{resolvedBack.label}</span>
    </Link>
    <header className="flex flex-wrap items-start justify-between gap-3">
      <div><h1 className="text-2xl font-bold text-slate-900">{title}</h1><p className="mt-1 max-w-4xl text-sm text-slate-600">{subtitle}</p></div>
      <DocumentExportActions load={loadExport} disabled={!query.data || Boolean(query.data.configurationMissing)} />
    </header>

    <form className="flex flex-wrap items-end gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm" onSubmit={event => {
      event.preventDefault();
      const params = new URLSearchParams();
      for (const [name, value] of new FormData(event.currentTarget)) if (String(value).trim()) params.set(name, String(value).trim());
      setFiltersKey(params.toString()); setPage(1);
    }}>
      {dateFilters && <>
        <label className="grid gap-1 text-xs font-medium text-slate-600">From<Input name="from" type="date" defaultValue={applied.get('from') ?? initial.from} /></label>
        <label className="grid gap-1 text-xs font-medium text-slate-600">To<Input name="to" type="date" defaultValue={applied.get('to') ?? initial.to} /></label>
      </>}
      <label className="grid min-w-48 gap-1 text-xs font-medium text-slate-600">Search<Input name="search" maxLength={100} defaultValue={applied.get('search') ?? ''} placeholder="Search this report" /></label>
      {periodSelector && (periodQuery.data?.length ?? 0) > 0 && <label className="grid min-w-56 gap-1 text-xs font-medium text-slate-600">Commission period
        <select name="periodId" defaultValue={periodId} className="h-10 rounded-md border border-slate-200 bg-white px-3 text-sm" required>
          <option value="">Select a period</option>{(periodQuery.data ?? []).map(period => <option key={period.id} value={period.id}>{period.label} · {period.status}</option>)}
        </select>
      </label>}
      {groupBy && <label className="grid gap-1 text-xs font-medium text-slate-600">Group by
        <select name="groupBy" defaultValue={applied.get('groupBy') ?? 'month'} className="h-10 rounded-md border border-slate-200 bg-white px-3 text-sm">
          <option value="day">Day</option><option value="month">Month</option><option value="quarter">Quarter</option><option value="year">Year</option>
        </select>
      </label>}
      {filters.map(filter => <label key={filter.name} className="grid gap-1 text-xs font-medium text-slate-600">{filter.label}
        <select name={filter.name} defaultValue={applied.get(filter.name) ?? ''} className="h-10 rounded-md border border-slate-200 bg-white px-3 text-sm">
          <option value="">All</option>{filter.options.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}
        </select>
      </label>)}
      <Button type="submit">Apply filters</Button>
    </form>

    {periodSelector && periodQuery.isError && <p className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700" role="alert">Could not load commission periods. {(periodQuery.error as Error).message}</p>}
    {periodSelector && periodQuery.data && periodQuery.data.length === 0 && <p className="rounded-lg border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900" role="status">No commission periods are configured yet. Configure a period before running this report.</p>}
    {periodSelector && Boolean(periodQuery.data?.length) && !periodId && !periodQuery.isError && <p className="rounded-lg border border-slate-200 bg-white p-4 text-sm text-slate-600">Select a commission period to load this report.</p>}
    {query.isError && <p className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700" role="alert">Could not load this report. {(query.error as Error).message} <button className="ml-2 underline" onClick={() => void query.refetch()}>Retry</button></p>}
    {query.isLoading && <p className="rounded-lg border bg-white p-6 text-sm text-slate-600">Loading report…</p>}
    {query.data?.note && <p className="rounded-lg border border-sky-200 bg-sky-50 p-3 text-sm text-sky-900" role="note">{query.data.note}</p>}
    {query.data?.configurationMissing && <p className="rounded-lg border border-amber-300 bg-amber-50 p-4 text-sm font-medium text-amber-900" role="status">{query.data.message}</p>}
    {query.data && !query.data.configurationMissing && <>
      {query.data.period?.label && <p className="text-sm text-slate-600">Period: <strong>{query.data.period.label}</strong></p>}
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4 xl:grid-cols-6">
        <div className="rounded-xl border bg-white p-3 shadow-sm"><div className="text-xs text-slate-500">Matching {countLabel}</div><div className="mt-1 text-xl font-semibold">{query.data.total.toLocaleString()}</div></div>
        {Object.entries(query.data.summary ?? {}).map(([key, value]) => {
          const definition = summaryLabels[key];
          if (!definition) return null;
          return <div key={key} className="rounded-xl border bg-white p-3 shadow-sm"><div className="text-xs text-slate-500">{definition.label}</div><div className="mt-1 text-lg font-semibold">{formatCell(value, definition.format)}</div></div>;
        })}
      </div>
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
        <div className="max-w-full overflow-x-auto"><table className="w-full min-w-[780px] text-left text-sm">
          <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-600"><tr>{columns.map(column => <th key={column.label} className="whitespace-nowrap px-3 py-3">
            {!unsorted && column.sortKey ? <button type="button" onClick={() => {
              if (sortBy === column.sortKey) setSortOrder(sortOrder === 'asc' ? 'desc' : 'asc');
              else { setSortBy(column.sortKey!); setSortOrder(/date$|^period$/i.test(column.sortKey!) ? 'desc' : 'asc'); }
              setPage(1);
            }} aria-sort={sortBy === column.sortKey ? sortOrder === 'asc' ? 'ascending' : 'descending' : 'none'}>{column.label}{sortBy === column.sortKey ? (sortOrder === 'asc' ? ' ↑' : ' ↓') : ''}</button> : column.label}
          </th>)}</tr></thead>
          <tbody>{query.data.rows.map((row, index) => <tr key={String(row.id ?? index)} className="border-t border-slate-100 hover:bg-slate-50/70">
            {columns.map(column => <td key={column.label} className="whitespace-nowrap px-3 py-3 text-slate-700">{column.label.toLowerCase().includes('date') ? formatDate(column.value(row)) : formatCell(column.value(row), column.format)}</td>)}
          </tr>)}</tbody>
        </table></div>
        {query.data.rows.length === 0 && <p className="p-8 text-center text-sm text-slate-500">No records match the selected filters.</p>}
        <footer className="flex flex-wrap items-center justify-between gap-2 border-t bg-slate-50 px-4 py-3 text-sm text-slate-600">
          <span>Showing {query.data.rows.length ? (page - 1) * query.data.pageSize + 1 : 0}–{Math.min(page * query.data.pageSize, query.data.total)} of {query.data.total}</span>
          <div className="flex gap-2"><Button variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage(value => value - 1)}>Previous</Button><Button variant="outline" size="sm" disabled={page * query.data.pageSize >= query.data.total} onClick={() => setPage(value => value + 1)}>Next</Button></div>
        </footer>
      </div>
    </>}
  </main>;
}

export const salesText = (label: string, key: string, sortKey = key): SalesReportColumn => ({
  label,
  sortKey,
  value: row => {
    const value = row[key];
    if (key === 'status' || key === 'paymentMethod' || key === 'eventType' || key === 'scenario') return value == null ? '' : String(value).replace(/_/g, ' ');
    return value == null ? '' : String(value);
  },
});

export const salesAmount = (label: string, key: string, sortKey = key): SalesReportColumn => ({
  label, value: row => row[key] == null ? '' : Number(row[key]), format: 'amount', sortKey,
});

export const salesInteger = (label: string, key: string, sortKey = key): SalesReportColumn => ({
  label, value: row => row[key] == null ? '' : Number(row[key]), format: 'integer', sortKey,
});

export const salesPercent = (label: string, key: string, sortKey = key): SalesReportColumn => ({
  label, value: row => row[key] == null ? '' : `${Number(row[key]).toFixed(2)}%`, sortKey,
});
