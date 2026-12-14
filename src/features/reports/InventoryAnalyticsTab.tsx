import { useQuery } from '@tanstack/react-query';
import { Activity, AlertTriangle, Boxes, Clock3, PackageCheck, TrendingDown, TrendingUp } from 'lucide-react';
import { Link } from 'react-router-dom';
import { apiGet } from '../../api/client';
import { Card, CardContent, CardHeader, CardTitle } from '../../components/ui/card';

interface InventorySummaryResponse {
  rows: unknown[];
  total: number;
  summary: {
    productCount: number;
    available: number;
    reserved: number;
    dispatch: number;
    delivered: number;
    sold: number;
    damaged: number;
    scrapOff: number;
    outOfStockCount: number;
    lowStockCount: number;
  };
  asOf: string | null;
}

const reportLinks = [
  { to: '/reports/inventory/stock-summary', label: 'Stock Summary', Icon: Boxes, detail: 'Seven-stage current stock' },
  { to: '/reports/inventory/low-stock', label: 'Low Stock & Reorder', Icon: AlertTriangle, detail: 'Configured reorder levels' },
  { to: '/reports/inventory/aging', label: 'Stock Aging', Icon: Clock3, detail: 'Batch receipt age and legacy stock' },
  { to: '/reports/inventory/fast-moving', label: 'Fast-Moving Stock', Icon: TrendingUp, detail: 'Highest recorded net sales' },
  { to: '/reports/inventory/slow-moving', label: 'Slow-Moving Stock', Icon: TrendingDown, detail: 'Lowest net sales among in-house stock' },
  { to: '/reports/inventory/activity', label: 'Stock Activity', Icon: Activity, detail: 'Ledger events by product and type' },
];

function metric(label: string, value: number | undefined, color: string) {
  return <div key={label} className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
    <div className="text-xs font-medium text-slate-500">{label}</div>
    <div className={`mt-1 text-2xl font-semibold tabular-nums ${color}`}>{(value ?? 0).toLocaleString()}</div>
  </div>;
}

export function InventoryAnalyticsTab() {
  const query = useQuery({
    queryKey: ['/reports/inventory/stock-summary', 'executive-overview'],
    queryFn: ({ signal }) => apiGet<InventorySummaryResponse>('/reports/inventory/stock-summary?page=1', { signal }),
    staleTime: 15_000,
  });
  const summary = query.data?.summary;

  return <section className="space-y-5" aria-label="Inventory analytics">
    <header className="flex flex-wrap items-end justify-between gap-2">
      <div>
        <h2 className="text-lg font-semibold text-slate-900">Inventory Overview</h2>
        <p className="text-sm text-slate-500">Current quantities from StockBalance for the single warehouse; quantities follow the seven defined stock stages.</p>
      </div>
      {query.data?.asOf && <p className="text-xs text-slate-500">As of {new Date(query.data.asOf).toLocaleString()}</p>}
    </header>

    {query.isPending && <div role="status" className="rounded-xl border bg-white p-6 text-sm text-slate-600">Loading current inventory summary…</div>}
    {query.isError && <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800">
      Inventory summary could not be loaded. {(query.error as Error).message}
      <button type="button" className="ml-2 font-semibold underline" onClick={() => void query.refetch()}>Retry</button>
    </div>}

    {summary && <div className="grid grid-cols-2 gap-3 md:grid-cols-4 xl:grid-cols-5">
      {metric('Products', summary.productCount, 'text-slate-900')}
      {metric('Available', summary.available, 'text-emerald-700')}
      {metric('Reserved', summary.reserved, 'text-indigo-700')}
      {metric('Dispatch', summary.dispatch, 'text-sky-700')}
      {metric('Delivered', summary.delivered, 'text-cyan-700')}
      {metric('Sold', summary.sold, 'text-slate-700')}
      {metric('Damaged', summary.damaged, 'text-rose-700')}
      {metric('Scrap off', summary.scrapOff, 'text-slate-500')}
      {metric('At/below reorder', summary.lowStockCount, 'text-amber-700')}
      {metric('Out of stock', summary.outOfStockCount, 'text-red-700')}
    </div>}

    <Card>
      <CardHeader><CardTitle className="flex items-center gap-2 text-base"><PackageCheck className="h-4 w-4 text-primary" />Inventory Reports</CardTitle></CardHeader>
      <CardContent className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {reportLinks.map(({ to, label, Icon, detail }) => <Link key={to} to={to} className="flex items-start gap-3 rounded-lg border border-slate-200 p-3 transition-colors hover:border-primary/50 hover:bg-slate-50">
          <Icon className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
          <span><span className="block text-sm font-semibold text-slate-800">{label}</span><span className="mt-0.5 block text-xs text-slate-500">{detail}</span></span>
        </Link>)}
      </CardContent>
    </Card>
  </section>;
}
