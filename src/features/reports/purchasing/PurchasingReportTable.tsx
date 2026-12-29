import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ArrowLeft } from 'lucide-react';
import { apiGet } from '../../../api/client';
import { DocumentExportActions } from '../../../components/common/DocumentExportActions';
import { Button } from '../../../components/ui/button';
import { Input } from '../../../components/ui/input';
import { documentTable, type DocumentColumn } from '../../../services/documentExport';

interface Props<Row> {
  title: string; subtitle: string; endpoint: string; columns: (DocumentColumn<Row> & { sortKey?: string })[];
  rowKey: (row: Row) => string; searchLabel: string; dateLabel: string; countLabel: string;
  statuses?: Record<string, string>; statusLabel?: string;
}

export function PurchasingReportTable<Row>({ title, subtitle, endpoint, columns, rowKey, searchLabel, dateLabel, countLabel, statuses, statusLabel = "Receipt status" }: Props<Row>) {
  type Result = { rows: Row[]; total: number; pageSize: number; summary?: Record<string,string> };
  const [filters, setFilters] = useState('');
  const [page, setPage] = useState(1);
  const [sortBy, setSortBy] = useState('');
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('desc');
  const buildQuery = (includePage: boolean) => {
    const params = new URLSearchParams(filters);
    if (includePage) params.set('page', String(page));
    if (sortBy) {
      params.set('sortBy', sortBy);
      params.set('sortOrder', sortOrder);
    }
    return params.toString();
  };
  const query = useQuery({ queryKey: [endpoint, filters, page, sortBy, sortOrder], staleTime: 15000,
    queryFn: ({ signal }) => apiGet<Result>(endpoint + '?' + buildQuery(true), { signal }) });
  const load = async () => {
    const exportPath = endpoint + '/export?' + buildQuery(false);
    const result = await apiGet<Result>(exportPath);
    const params = new URLSearchParams(filters);
    return { title, filename: title, orientation: 'landscape' as const,
      theme: { primary: '#253783', soft: '#F1F4FC' },
      details: [[dateLabel, (params.get('from') || 'Beginning') + ' to ' + (params.get('to') || 'No end date')],
        [searchLabel, params.get('search') || 'All'], ...(statuses ? [[statusLabel, statuses[params.get('status') || ''] || 'All']] : []),
        [countLabel, result.total], ...Object.entries(result.summary ?? {})] as [string, string | number][],
      tables: [documentTable(title, result.rows, columns)] };
  };
  return <main className="space-y-4">
    <Link
      to="/reports/purchasing"
      className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-primary transition-colors"
    >
      <ArrowLeft className="h-4 w-4" />
      <span>Back to Purchasing Reports</span>
    </Link>
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div><h1 className="text-2xl font-bold">{title}</h1>
        <p className="text-sm text-slate-600">{subtitle}</p></div>
      <DocumentExportActions load={load} disabled={!query.data} />
    </div>
    <form className="flex flex-wrap items-end gap-3 rounded-lg border bg-white p-4 text-sm" onSubmit={e => {
      e.preventDefault();
      const params = new URLSearchParams();
      for (const [key, value] of new FormData(e.currentTarget)) if (String(value).trim()) params.set(key, String(value).trim());
      setPage(1); setFilters(params.toString());
    }}>
      <label>{searchLabel}<Input name="search" maxLength={100} /></label>
      <label>{dateLabel} from<Input type="date" name="from" /></label>
      <label>Through<Input type="date" name="to" /></label>
      {statuses && <label>{statusLabel}<select className="block rounded border p-2" name="status">
        <option value="">All</option>
        {Object.entries(statuses).map(([id, name]) => <option key={id} value={id}>{name}</option>)}</select></label>}
      <Button type="submit">Apply filters</Button>
    </form>
    {query.isError ? <p role="alert">{query.error.message} <button onClick={() => void query.refetch()}>Retry</button></p> :
      !query.data ? <p>Loading report…</p> : <>
        <p>{query.data.total} {countLabel}</p>
        {query.data.summary && <dl className="flex flex-wrap gap-4">{Object.entries(query.data.summary).map(([label,value]) =>
          <div className="rounded border bg-white p-3" key={label}><dt className="text-xs text-slate-600">{label}</dt><dd>{value}</dd></div>)}</dl>}
        <div className="overflow-x-auto rounded-lg border bg-white"><table className="w-full text-left text-sm">
          <thead className="bg-slate-50"><tr>{columns.map(c => <th className="p-2" key={c.label} aria-sort={c.sortKey === sortBy ? (sortOrder === 'asc' ? 'ascending' : 'descending') : undefined}>
            {c.sortKey ? <button type="button" className="inline-flex items-center gap-1 font-semibold hover:text-primary" onClick={() => {
              if (sortBy === c.sortKey) setSortOrder(sortOrder === 'asc' ? 'desc' : 'asc');
              else { setSortBy(c.sortKey!); setSortOrder(/date$|^period$/i.test(c.sortKey!) ? 'desc' : 'asc'); }
              setPage(1);
            }}>{c.label}{sortBy === c.sortKey ? (sortOrder === 'asc' ? ' ↑' : ' ↓') : ''}</button> : c.label}
          </th>)}</tr></thead>
          <tbody>{query.data.rows.map(r => <tr className="border-t" key={rowKey(r)}>{columns.map(c =>
            <td className="p-2" key={c.label}>{c.format === 'amount' ? Number(c.value(r)).toLocaleString('en-LK', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : c.value(r)}</td>)}</tr>)}</tbody></table></div>
        {!query.data.rows.length && <p>No rows match these filters.</p>}
        <div className="flex items-center gap-3"><Button variant="outline" disabled={page === 1} onClick={() => setPage(page - 1)}>Previous</Button>
          Page {page}<Button variant="outline" disabled={page * query.data.pageSize >= query.data.total} onClick={() => setPage(page + 1)}>Next</Button></div>
      </>}
  </main>;
}
