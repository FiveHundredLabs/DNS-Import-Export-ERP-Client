import { useState } from 'react';
import { AlertTriangle } from 'lucide-react';
import { useStockBalances } from '../../../api/inventory/inventory.hooks';
import { useStockBalanceSummary } from '../../../api/inventory/inventory.hooks';
import type { StockBalanceApiItem } from '../../../api/inventory/inventory.types';
import { ReportPageShell, KpiCard, SortableTable, StatusPill, type TableCol } from '../shared/ReportSharedUI';
type Row = { sku: string; name: string; category: string; currentQty: number; reorderLevel: number; status: string };
const columns: TableCol<Row>[] = [
  { key: 'sku', label: 'SKU' }, { key: 'name', label: 'Product', sortable: true },
  { key: 'category', label: 'Category' }, { key: 'currentQty', label: 'Available', align: 'right', sortable: true },
  { key: 'reorderLevel', label: 'Reorder level', align: 'right' },
  { key: 'status', label: 'Status', align: 'center', render: row => <StatusPill label={row.status} variant={row.status === 'Critical' ? 'red' : 'amber'} /> },
];
export function LowStockReportPage() {
  const [page, setPage] = useState(1);
  const query = useStockBalances({ page, pageSize: 25, lowStockOnly: true });
  const summary = useStockBalanceSummary();
  const rows = (query.data?.data ?? []).map((row: StockBalanceApiItem) => ({
    sku: row.sku, name: row.name, category: row.category ?? 'Uncategorized', currentQty: row.stages.available,
    reorderLevel: row.reorderLevel, status: row.stages.available === 0 ? 'Critical' : 'Low',
  }));
  const critical = summary.data?.outOfStockCount ?? 0;
  const totalLow = critical + (summary.data?.lowStockCount ?? 0);
  const meta = query.data?.meta;
  return <ReportPageShell backPath="/reports/inventory" backLabel="Back to Inventory Reports" title="Low Stock & Reorder Report" subtitle="Products at or below their configured reorder level." badge="Live Stock" badgeColor="bg-amber-50 text-amber-700 border-amber-200">
    <div className="grid grid-cols-2 gap-4 lg:grid-cols-3"><KpiCard label="Low or critical" value={totalLow.toLocaleString()} sub="All products in scope" color="amber" /><KpiCard label="Out of stock" value={critical.toLocaleString()} sub="Available quantity is zero" color="red" /><KpiCard label="Products monitored" value={(summary.data?.productCount ?? 0).toLocaleString()} sub="All active products" color="default" /></div>
    {critical > 0 && <div role="alert" className="flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"><AlertTriangle className="h-4 w-4" />{critical.toLocaleString()} product(s) have no available units.</div>}
    {query.isError ? <div role="alert">Stock availability could not be loaded.</div> : query.isPending ? <p role="status">Loading stock levels?</p> : <SortableTable columns={columns} data={rows as unknown as Record<string, unknown>[]} />}
    <div className="flex items-center justify-between gap-3"><span className="text-sm text-slate-500">Page {meta?.page ?? 1} of {meta?.totalPages ?? 1} · {meta?.total ?? 0} matching products</span><div className="flex gap-2"><button className="rounded border px-3 py-2 disabled:opacity-50" disabled={page <= 1 || query.isFetching} onClick={() => setPage(value => value - 1)}>Previous</button><button className="rounded border px-3 py-2 disabled:opacity-50" disabled={query.isFetching || page >= (meta?.totalPages ?? 1)} onClick={() => setPage(value => value + 1)}>Next</button></div></div>
  </ReportPageShell>;
}
