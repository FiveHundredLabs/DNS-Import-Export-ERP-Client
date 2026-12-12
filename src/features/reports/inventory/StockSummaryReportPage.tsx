import { Boxes, AlertCircle } from 'lucide-react';
import { ReportPageShell, KpiCard, SortableTable, StatusPill, type TableCol } from '../shared/ReportSharedUI';
import { useStockBalances, useStockBalanceSummary } from '../../../api/inventory/inventory.hooks';
import type { StockBalanceApiItem } from '../../../api/inventory/inventory.types';

type StockSummaryRow = {
  sku: string; name: string; category: string; available: number; reserved: number;
  dispatch: number; delivered: number; damaged: number; reorderLevel: number; status: string;
};
const statusVariant = (status: string) => status === 'Critical' ? 'red' : status === 'Low' ? 'amber' : 'green';
const columns: TableCol<StockSummaryRow>[] = [
  { key: 'sku', label: 'SKU', sortable: true },
  { key: 'name', label: 'Product', sortable: true },
  { key: 'category', label: 'Category' },
  { key: 'available', label: 'Available', align: 'right', sortable: true },
  { key: 'reserved', label: 'Reserved', align: 'right' },
  { key: 'dispatch', label: 'Dispatch', align: 'right' },
  { key: 'delivered', label: 'Delivered', align: 'right' },
  { key: 'damaged', label: 'Damaged', align: 'right' },
  { key: 'reorderLevel', label: 'Reorder level', align: 'right' },
  { key: 'status', label: 'Status', align: 'center', render: row => <StatusPill label={row.status} variant={statusVariant(row.status)} /> },
];
export function StockSummaryReportPage() {
  const [page, setPage] = useState(1);
  const query = useStockBalances({ page, pageSize: 25 });
  const summary = useStockBalanceSummary();
  const rows: StockSummaryRow[] = (query.data?.data ?? []).map((row: StockBalanceApiItem) => {
    const active = row.totalActiveStock;
    const status = active <= 0 ? 'Critical' : active <= row.reorderLevel ? 'Low' : 'In stock';
    return { sku: row.sku, name: row.name, category: row.category ?? 'Uncategorized', available: row.stages.available, reserved: row.stages.reserved, dispatch: row.stages.dispatch, delivered: row.stages.delivered, damaged: row.stages.damaged, reorderLevel: row.reorderLevel, status };
  });
  const meta = query.data?.meta;
  return <ReportPageShell backPath="/reports/inventory" backLabel="Back to Inventory Reports" title="Stock Summary Report" subtitle="Current stock by product across the single warehouse." badge="Live Stock" badgeColor="bg-blue-50 text-blue-700 border-blue-200">
    <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
      <KpiCard label="Products" value={(summary.data?.productCount ?? meta?.total ?? 0).toLocaleString()} sub="All matching products" color="default" />
      <KpiCard label="Available" value={(summary.data?.stages?.available ?? 0).toLocaleString()} sub="All matching stock" color="green" />
      <KpiCard label="Reserved" value={(summary.data?.stages?.reserved ?? 0).toLocaleString()} sub="All matching stock" color="blue" />
      <KpiCard label="Damaged" value={(summary.data?.stages?.damaged ?? 0).toLocaleString()} sub="All matching stock" color="red" />
    </div>
    <div className="flex flex-wrap items-center justify-between gap-2"><div className="flex items-center gap-2"><Boxes className="h-4 w-4 text-primary" /><span className="text-sm font-semibold">Stock by Product · page {meta?.page ?? 1} of {meta?.totalPages ?? 1}</span></div><span className="text-xs text-slate-500">As of {summary.data?.asOf ? new Date(summary.data.asOf).toLocaleString() : 'latest stock update'}</span></div>
    {query.isError ? <div role="alert" className="flex items-center gap-2 rounded border border-rose-200 bg-rose-50 p-4 text-rose-800"><AlertCircle className="h-4 w-4" />Stock summary could not be loaded. Refresh and try again.</div> : query.isPending ? <p role="status">Loading current stock?</p> : <SortableTable columns={columns} data={rows as unknown as Record<string, unknown>[]} />}
    <div className="flex justify-end gap-2"><button className="rounded border px-3 py-2 disabled:opacity-50" disabled={page <= 1} onClick={() => setPage(value => value - 1)}>Previous</button><button className="rounded border px-3 py-2 disabled:opacity-50" disabled={query.isFetching || page >= (meta?.totalPages ?? 1)} onClick={() => setPage(value => value + 1)}>Next</button></div>
  </ReportPageShell>;
}
