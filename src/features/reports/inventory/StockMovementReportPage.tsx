import { useState } from 'react';
import { TrendingUp } from 'lucide-react';
import { useStockMovements } from '../../../api/inventory/inventory.hooks';
import type { StockMovementApiItem } from '../../../api/inventory/inventory.types';
import { ReportPageShell, ReportFilterBar, getDefaultDateRange, KpiCard, SortableTable, StatusPill, type DateRange, type TableCol } from '../shared/ReportSharedUI';

const movementTypes = ['GRN_INWARD', 'ORDER_RESERVED', 'ORDER_RELEASED', 'DISPATCH', 'DELIVERED', 'INVOICED_SOLD', 'NORMAL_RETURN_RESERVED', 'DAMAGED_REMOVED', 'REPLACEMENT_RESERVED', 'STOCK_RECOVERY', 'SCRAP_OFF', 'ADJUSTMENT'];
const variant = (type: string) => type === 'GRN_INWARD' || type === 'STOCK_RECOVERY' ? 'green' : type === 'DAMAGED_REMOVED' || type === 'SCRAP_OFF' ? 'red' : type === 'ORDER_RESERVED' || type === 'REPLACEMENT_RESERVED' ? 'amber' : 'blue';
type Row = { date: string; movementType: string; sku: string; name: string; batch: string; quantity: number; reference: string; handledBy: string };
const columns: TableCol<Row>[] = [
  { key: 'date', label: 'Date', sortable: true, render: row => new Date(row.date).toLocaleString() },
  { key: 'movementType', label: 'Movement', render: row => <StatusPill label={row.movementType.replaceAll('_', ' ')} variant={variant(row.movementType)} /> },
  { key: 'sku', label: 'SKU' },
  { key: 'name', label: 'Product', sortable: true },
  { key: 'batch', label: 'Batch' },
  { key: 'quantity', label: 'Quantity', align: 'right', sortable: true, render: row => <span className="font-mono tabular-nums">{row.quantity > 0 ? `+${row.quantity}` : row.quantity}</span> },
  { key: 'reference', label: 'Reference' },
  { key: 'handledBy', label: 'Handled by' },
];

export function StockMovementReportPage() {
  const [dateRange, setDateRange] = useState<DateRange>(getDefaultDateRange());
  const [type, setType] = useState('ALL');
  const [page, setPage] = useState(1);
  const query = useStockMovements({
    page,
    pageSize: 25,
    movementType: type === 'ALL' ? undefined : type,
    fromDate: dateRange.startDate ? new Date(`${dateRange.startDate}T00:00:00`).toISOString() : undefined,
    toDate: dateRange.endDate ? new Date(`${dateRange.endDate}T23:59:59.999`).toISOString() : undefined,
  });
  const data = query.data?.data ?? [];
  const rows: Row[] = data.map((movement: StockMovementApiItem) => ({
    date: movement.createdAt,
    movementType: movement.movementType,
    sku: movement.product?.sku ?? '—',
    name: movement.product?.name ?? 'Product unavailable',
    batch: movement.batchId ?? 'Batch not recorded',
    quantity: movement.quantityDelta ?? movement.quantity,
    reference: movement.referenceDocumentId ? `${movement.referenceDocumentType} · ${movement.referenceDocumentId}` : movement.referenceDocumentType,
    handledBy: movement.performedByName ?? movement.actor?.fullName ?? '—',
  }));
  const unitsIn = data.filter(row => ['GRN_INWARD', 'STOCK_RECOVERY'].includes(row.movementType)).reduce((sum, row) => sum + Math.abs(row.quantityDelta ?? row.quantity), 0);
  const unitsOut = data.filter(row => ['DISPATCH', 'INVOICED_SOLD', 'SCRAP_OFF', 'DAMAGED_REMOVED'].includes(row.movementType)).reduce((sum, row) => sum + Math.abs(row.quantityDelta ?? row.quantity), 0);
  const meta = query.data?.meta;
  return <ReportPageShell backPath="/reports/inventory" backLabel="Back to Inventory Reports" title="Stock Movement Report" subtitle="Live movement audit from the stock ledger. Historical location transfers are not part of this single-warehouse system." badge="Movement Audit" badgeColor="bg-emerald-50 text-emerald-700 border-emerald-200" toolbar={<ReportFilterBar dateRange={dateRange} onChange={value => { setDateRange(value); setPage(1); }} extraFilters={<select aria-label="Movement type" value={type} onChange={event => { setType(event.target.value); setPage(1); }} className="h-8 rounded-md border border-slate-200 bg-white px-2 text-xs text-slate-700"><option value="ALL">All movement types</option>{movementTypes.map(item => <option key={item} value={item}>{item.replaceAll('_', ' ')}</option>)}</select>} />}>
    <div className="grid grid-cols-2 gap-4 lg:grid-cols-3"><KpiCard label="Ledger entries" value={(meta?.total ?? 0).toLocaleString()} sub="All matching records" color="default" /><KpiCard label="Units received / recovered" value={unitsIn.toLocaleString()} sub="Current page" color="green" /><KpiCard label="Units dispatched / removed" value={unitsOut.toLocaleString()} sub="Current page" color="blue" /></div>
    <div className="flex items-center gap-2"><TrendingUp className="h-4 w-4 text-primary" /><span className="text-sm font-semibold text-slate-700">Movement history · page {meta?.page ?? 1} of {meta?.totalPages ?? 1}</span></div>
    {query.isError ? <div role="alert" className="rounded border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800">Movement history could not be loaded. Refresh and try again.</div> : query.isPending ? <p role="status">Loading movement history…</p> : rows.length === 0 ? <p className="rounded border p-8 text-center text-sm text-slate-500">No stock movements match these filters.</p> : <SortableTable columns={columns} data={rows as unknown as Record<string, unknown>[]} />}
    <div className="flex justify-end gap-2"><button className="rounded border px-3 py-2 disabled:opacity-50" disabled={page <= 1 || query.isFetching} onClick={() => setPage(value => value - 1)}>Previous</button><button className="rounded border px-3 py-2 disabled:opacity-50" disabled={query.isFetching || page >= (meta?.totalPages ?? 1)} onClick={() => setPage(value => value + 1)}>Next</button></div>
  </ReportPageShell>;
}
