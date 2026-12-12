import { useState } from 'react';
import { Scale, AlertTriangle } from 'lucide-react';
import { Input } from '../../../components/ui/input';
import { useStockValuation } from '../../../api/inventory/inventory.hooks';
import type { StockValuationRow } from '../../../api/inventory/inventory.types';
import { ReportPageShell, KpiCard, SortableTable, lkr, type TableCol } from '../shared/ReportSharedUI';

const columns: TableCol<StockValuationRow>[] = [
  { key: 'sku', label: 'SKU' },
  { key: 'name', label: 'Product', sortable: true },
  { key: 'category', label: 'Category' },
  { key: 'goodInHouseQuantity', label: 'Good in-house units', align: 'right', sortable: true },
  { key: 'stockValue', label: 'Good in-house value (LKR)', align: 'right', sortable: true, render: row => <span className="font-semibold">{lkr(Number(row.stockValue))}</span> },
  { key: 'incompleteBatchCount', label: 'Unpriced batches', align: 'right', sortable: true },
];

export function StockValuationReportPage() {
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const query = useStockValuation({ page, pageSize: 25, search: search.trim() || undefined });
  const result = query.data;
  const summaryData = result?.summary;
  const meta = result?.meta;
  return <ReportPageShell backPath="/reports/inventory" backLabel="Back to Inventory Reports" title="Operational Stock Valuation" subtitle="Batch landed cost multiplied by good physical stock held in-house, including free and reserved units." badge="Permission protected" badgeColor="bg-violet-50 text-violet-700 border-violet-200">
    <div className="grid grid-cols-2 gap-4 lg:grid-cols-3">
      <KpiCard label="Good in-house stock value" value={summaryData?.goodInHouseStockValue != null ? lkr(Number(summaryData.goodInHouseStockValue)) : '—'} sub="All matching batches" color="default" />
      <KpiCard label="Good in-house units" value={(summaryData?.goodInHouseQuantity ?? 0).toLocaleString()} sub="Available + batch-reserved" color="blue" />
      <KpiCard label="Products valued" value={(summaryData?.valuedProductCount ?? 0).toLocaleString()} sub="Current filtered scope" color="green" />
    </div>
    <div className="flex flex-col gap-3 rounded-lg border border-slate-200 bg-slate-50 p-3 sm:flex-row sm:items-center sm:justify-between">
      <p className="max-w-3xl text-xs leading-relaxed text-slate-600"><span className="font-semibold text-slate-800">Method:</span> Sum by active or held batch using recorded landed unit cost × available plus batch-reserved quantity. Excludes dispatch, delivered, sold, damaged, scrap-off and unpriced intake. This operational estimate does not change Finance carrying value, COGS or journal postings.</p>
      <Input aria-label="Search products in stock valuation" className="h-9 w-full bg-white sm:max-w-xs" placeholder="Search SKU or product" value={search} onChange={event => { setSearch(event.target.value); setPage(1); }} />
    </div>
    {Boolean(summaryData?.incompleteBatchCount) && <div role="alert" className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900"><AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" /><span>{summaryData?.incompleteBatchCount?.toLocaleString()} in-house batch(es) do not have a confirmed priced/posted GRN and are excluded from this valuation.</span></div>}
    <div className="flex flex-wrap items-center justify-between gap-2"><div className="flex items-center gap-2"><Scale className="h-4 w-4 text-primary" /><span className="text-sm font-semibold">Product-wise value · {meta?.total ?? 0} products</span></div><span className="text-xs text-slate-500">As of {summaryData?.asOf ? new Date(summaryData.asOf).toLocaleString() : '—'}</span></div>
    {query.isError ? <div role="alert" className="rounded-lg border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800">Valuation is unavailable. Check your access or refresh and try again.</div> : query.isPending ? <p role="status">Loading protected stock valuation…</p> : <SortableTable columns={columns} data={(Array.isArray(result?.data) ? result.data : []) as unknown as Record<string, unknown>[]} />}
    <div className="flex justify-end gap-2"><button className="rounded border px-3 py-2 disabled:opacity-50" disabled={page <= 1 || query.isFetching} onClick={() => setPage(value => value - 1)}>Previous</button><button className="rounded border px-3 py-2 disabled:opacity-50" disabled={query.isFetching || page >= (meta?.totalPages ?? 1)} onClick={() => setPage(value => value + 1)}>Next</button></div>
  </ReportPageShell>;
}
