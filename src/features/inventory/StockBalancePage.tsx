import { useState, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { Card, CardContent, CardHeader } from '../../components/ui/card';
import { Badge } from '../../components/ui/badge';
import { Button } from '../../components/ui/button';
import { Input } from '../../components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '../../components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '../../components/ui/table';
import { Skeleton } from '../../components/ui/skeleton';
import { StatCard } from '../../components/common/StatCard';
import { PageHeader } from '../../components/common/PageHeader';
import { PaginationControls } from '../../components/common/PaginationControls';
import { useStockBalances, useStockBalanceSummary } from '../../api/inventory/inventory.hooks';
import type { StockBalanceApiItem } from '../../api/inventory/inventory.types';
import { useCategories } from '../../api/categories/categories.hooks';
import { useDebounce } from '../../hooks/useDebounce';
import { InventoryStatusBadge } from './InventoryStatusBadge';
import { exportToCSV } from '../../utils/exportUtils';
import { toast } from 'sonner';
import { AlertTriangle, Boxes } from 'lucide-react';

interface StockRow {
  id: string;
  productId: string;
  productName: string;
  sku: string;
  category: string;
  categoryId?: string;
  damagedQuantity: number;
  reservedQuantity: number;
  dispatchedQuantity: number;
  deliveredQuantity: number;
  soldQuantity: number;
  scrapOffQuantity: number;
  availableForSale: number;
  physicalStock: number;
  costPrice: number;
  reorderLevel: number;
}

export function StockBalancePage() {
  const navigate = useNavigate();
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);
  const debouncedSearch = useDebounce(search, 300);
  const [categoryFilter, setCategoryFilter] = useState('All');
  const [lowStockOnly, setLowStockOnly] = useState(false);
  const categoryQuery = useCategories({ status: 'ACTIVE' });
  const params = { page, pageSize, search: debouncedSearch || undefined, categoryId: categoryFilter === 'All' ? undefined : categoryFilter, lowStockOnly };
  const balancesQuery = useStockBalances(params);
  const summaryQuery = useStockBalanceSummary({ search: debouncedSearch || undefined, categoryId: categoryFilter === 'All' ? undefined : categoryFilter });
  const stockBalances = balancesQuery.data?.data ?? [];
  const meta = balancesQuery.data?.meta;
  const loading = balancesQuery.isPending;

  const enrichedBalances: StockRow[] = useMemo(() => {
    return stockBalances.map((b: StockBalanceApiItem) => {
      const availRaw = b.stages.available;
      const reservedQty = b.stages.reserved;
      const dispatchedQty = b.stages.dispatch;
      const deliveredQty = b.stages.delivered;
      const soldQty = b.stages.sold ?? 0;
      const damagedQty = b.stages.damaged;
      const scrapOffQty = b.stages.scrapOff ?? 0;
      return {
        id: b.id,
        productId: b.productId,
        productName: b.name,
        sku: b.sku,
        category: b.category ?? 'Uncategorized',
        categoryId: b.categoryId,
        damagedQuantity: damagedQty,
        reservedQuantity: reservedQty,
        dispatchedQuantity: dispatchedQty,
        deliveredQuantity: deliveredQty,
        soldQuantity: soldQty,
        scrapOffQuantity: scrapOffQty,
        availableForSale: availRaw,
        physicalStock: availRaw + reservedQty,
        costPrice: b.costPrice,
        reorderLevel: b.reorderLevel,
      } as StockRow;
    });
  }, [stockBalances]);

  const categories = categoryQuery.data ?? [];

  const filteredBalances = enrichedBalances;

  // Summary KPIs
  const outCount = summaryQuery.data?.outOfStockCount ?? 0;
  const lowCount = summaryQuery.data?.lowStockCount ?? 0;
  const totalAvailable = summaryQuery.data?.stages.available ?? 0;
  const totalDmg = summaryQuery.data?.stages.damaged ?? 0;

  const getStatusInfo = (avail: number, reorderLevel: number) => {
    if (avail <= 0) return { label: 'Out of Stock', cls: 'bg-rose-50 text-rose-700 border-rose-200' };
    if (avail <= reorderLevel) return { label: 'Low Stock', cls: 'bg-amber-50 text-amber-700 border-amber-200' };
    return { label: 'In Stock', cls: 'bg-emerald-50 text-emerald-700 border-emerald-200' };
  };

  const handleExportCSV = () => {
    const headers = [
      'SKU',
      'Product Name',
      'Category',
      'Available',
      'Reserved',
      'Dispatched',
      'Delivered',
      'Sold',
      'Damaged',
      'Scrap Off',
    ];
    const rows = filteredBalances.map(b => [
      b.sku,
      b.productName,
      b.category,
      b.availableForSale,
      b.reservedQuantity,
      b.dispatchedQuantity,
      b.deliveredQuantity,
      b.soldQuantity,
      b.damagedQuantity,
      b.scrapOffQuantity,
    ]);
    exportToCSV('stock-balance-current-page-export', headers, rows);
    toast.success('Current page exported successfully');
  };

  return (
    <div className="w-full space-y-6">
      <PageHeader
        title="Stock Balance"
        breadcrumbs={[
          { label: 'Inventory', href: '/inventory' },
          { label: 'Stock Balance' },
        ]}
        actions={
          <div className="flex items-center gap-3">
            <div className="text-xs text-muted-foreground">
              Showing <span className="font-semibold text-foreground">{filteredBalances.length}</span> rows · {meta?.total ?? 0} products match the filters
            </div>
            <Button variant="outline" size="sm" onClick={handleExportCSV}>
              Export CSV
            </Button>
          </div>
        }
      />

      {/* Inventory Navigation Tabs */}
      <div className="flex items-center gap-1 border-b border-border pb-2 text-xs font-medium">
        <button
          type="button"
          onClick={() => navigate('/inventory')}
          className="px-3 py-1.5 rounded-lg text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
        >
          Overview
        </button>
        <button
          type="button"
          onClick={() => navigate('/inventory/stock')}
          className="px-3 py-1.5 rounded-lg bg-primary/10 text-primary font-semibold border border-primary/20 shadow-2xs"
        >
          Stock Balances
        </button>
        <button
          type="button"
          onClick={() => navigate('/inventory/grn')}
          className="px-3 py-1.5 rounded-lg text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
        >
          Goods Receipt (GRN)
        </button>
        <button
          type="button"
          onClick={() => navigate('/inventory/damaged-stock')}
          className="px-3 py-1.5 rounded-lg text-rose-700 hover:text-rose-800 hover:bg-rose-50 transition-colors font-medium flex items-center gap-1.5"
        >
          <span>Damaged Stock &amp; RMA</span>
          {totalDmg > 0 && (
            <Badge variant="outline" className="text-[10px] bg-rose-50 text-rose-700 border-rose-300 px-1 py-0 h-4">
              {totalDmg}
            </Badge>
          )}
        </button>
      </div>

      {/* ── Summary Strips (Global Cards) ── */}
      {!loading && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <StatCard title="Available Units" value={summaryQuery.data ? totalAvailable.toLocaleString() : '—'} icon={Boxes} variant="blue" badge="All matching stock" />
          <StatCard
            title="Out of Stock"
            value={summaryQuery.data ? outCount : '—'}
            icon={AlertTriangle}
            variant={outCount > 0 ? 'rose' : 'emerald'}
            badge={outCount > 0 ? 'Stockout Alert' : 'Healthy'}
          />
          <StatCard
            title="Low Stock Lines"
            value={summaryQuery.data ? lowCount : '—'}
            icon={AlertTriangle}
            variant={lowCount > 0 ? 'amber' : 'emerald'}
            badge={lowCount > 0 ? 'Low Buffer' : 'Balanced'}
          />
          <StatCard
            title="Damaged Units"
            value={summaryQuery.data ? totalDmg.toLocaleString() : '—'}
            icon={Boxes}
            variant={totalDmg > 0 ? 'rose' : 'emerald'}
            badge={totalDmg > 0 ? 'Quarantined' : 'Zero Defect'}
          />
        </div>
      )}
      {summaryQuery.isError && <div role="alert" className="rounded border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800">Stock totals could not be loaded. The product list remains available; totals are hidden until refresh succeeds.</div>}

      <Card>
        <CardHeader className="pb-4">
          <div className="flex flex-col sm:flex-row gap-3 items-start sm:items-center justify-between flex-wrap">
            <div className="flex gap-2 flex-wrap">
{/* Category Filter */}
              <Select
                value={categoryFilter}
                    onValueChange={(val) => { setCategoryFilter(val); setPage(1); }}
              >
                <SelectTrigger className="h-9 rounded-md border border-input bg-background px-3 text-sm min-w-36">
                  <SelectValue placeholder="Category" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="All">All categories</SelectItem>
                  {categories.map((c) => (
                    <SelectItem key={c.id} value={c.id}>
                      {c.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>

              {/* Low Stock Toggle */}
              <label className="flex items-center gap-2 cursor-pointer px-3 h-9 border rounded-md bg-background text-sm">
                <input
                  type="checkbox"
                  checked={lowStockOnly}
                  onChange={e => { setLowStockOnly(e.target.checked); setPage(1); }}
                  className="w-4 h-4 accent-primary"
                />
                Low Stock Only
              </label>
            </div>

            {/* Search */}
            <div className="w-full sm:w-72">
              <Input
                placeholder="Search SKU or product name..."
                value={search}
                onChange={e => { setSearch(e.target.value); setPage(1); }}
              />
            </div>
          </div>
        </CardHeader>

        <CardContent className="pt-0">
          {loading ? (
            <div className="space-y-2">
              {[1, 2, 3, 4, 5].map(i => <Skeleton key={i} className="h-12 w-full" />)}
            </div>
          ) : balancesQuery.isError ? (
            <div role="alert" className="rounded border border-rose-200 bg-rose-50 p-6 text-sm text-rose-800">Stock balances could not be loaded. Refresh and try again.</div>
          ) : filteredBalances.length === 0 ? (
            <div className="text-center py-14 text-muted-foreground">
              <p className="text-lg font-medium">No stock lines found</p>
              <p className="text-sm mt-1">Try adjusting the filters or search term.</p>
            </div>
          ) : (
            <>
              {/* Mobile Card View (< md) */}
              <div className="block md:hidden divide-y divide-border/60">
                {filteredBalances.map((b) => {
                  const { label } = getStatusInfo(b.availableForSale, b.reorderLevel);
                  return (
                    <div key={b.id} className="p-4 space-y-3 bg-card hover:bg-muted/10 transition-colors">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="font-semibold text-sm text-foreground truncate">{b.productName}</p>
                          <div className="flex items-center gap-2 mt-1">
                            <span className="font-mono text-xs text-muted-foreground">{b.sku}</span>
                            <span className="text-xs text-muted-foreground">·</span>
                            <span className="text-xs text-muted-foreground">{b.category}</span>
                          </div>
                        </div>
                        <InventoryStatusBadge status={label} />
                      </div>

                      <div className="grid grid-cols-3 gap-2 bg-muted/40 p-2.5 rounded-lg text-xs">
                        <div>
                          <span className="text-[10px] text-muted-foreground block font-medium uppercase">Available</span>
                          <span className="text-sm font-bold text-emerald-700 font-mono">{b.availableForSale}</span>
                        </div>
                        <div>
                          <span className="text-[10px] text-muted-foreground block font-medium uppercase">Reserved</span>
                          <span className="text-xs font-semibold text-blue-700 font-mono">{b.reservedQuantity}</span>
                        </div>
                        <div>
                          <span className="text-[10px] text-muted-foreground block font-medium uppercase">Dispatched</span>
                          <span className="text-xs font-semibold text-indigo-700 font-mono">{b.dispatchedQuantity}</span>
                        </div>
                        <div className="mt-1">
                          <span className="text-[10px] text-muted-foreground block font-medium uppercase">Delivered</span>
                          <span className="text-xs font-semibold text-teal-700 font-mono">{b.deliveredQuantity}</span>
                        </div>
                        <div className="mt-1">
                          <span className="text-[10px] text-muted-foreground block font-medium uppercase">Sold</span>
                          <span className="text-xs font-semibold text-slate-700 font-mono">{b.soldQuantity}</span>
                        </div>
                        <div className="mt-1">
                          <span className="text-[10px] text-muted-foreground block font-medium uppercase">Damaged</span>
                          <span className="text-xs font-semibold text-rose-600 font-mono">{b.damagedQuantity}</span>
                        </div>
                        <div className="mt-1">
                          <span className="text-[10px] text-muted-foreground block font-medium uppercase">Scrap Off</span>
                          <span className="text-xs font-semibold text-slate-600 font-mono">{b.scrapOffQuantity}</span>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Desktop Table View (>= md) */}
              <div className="hidden md:block overflow-x-auto [scrollbar-width:thin]">
                <Table className="min-w-[1140px] w-full text-xs">
                  <TableHeader>
                    <TableRow>
                      <TableHead className="w-24">SKU</TableHead>
                      <TableHead className="min-w-[180px]">Product Name</TableHead>
                      <TableHead className="w-28">Category</TableHead>
                      <TableHead className="w-20 text-right font-medium text-slate-700">In-house stock</TableHead>
                      <TableHead className="w-24 text-right font-bold text-emerald-700">Available</TableHead>
                      <TableHead className="w-24 text-right font-semibold text-blue-700">Reserved</TableHead>
                      <TableHead className="w-24 text-right font-semibold text-indigo-700">Dispatched</TableHead>
                      <TableHead className="w-24 text-right font-semibold text-teal-700">Delivered</TableHead>
                      <TableHead className="w-20 text-right font-semibold text-slate-700">Sold</TableHead>
                      <TableHead className="w-24 text-right font-semibold text-rose-600">Damaged</TableHead>
                      <TableHead className="w-24 text-right font-semibold text-slate-600">Scrap Off</TableHead>
                      <TableHead className="w-24 text-center">Status</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {filteredBalances.map(b => {
                      const { label } = getStatusInfo(b.availableForSale, b.reorderLevel);
                      return (
                        <TableRow key={b.id} className="hover:bg-muted/30">
                          <TableCell className="font-mono text-xs font-semibold">{b.sku}</TableCell>
                          <TableCell className="font-medium">
                            <p className="truncate max-w-[220px] font-semibold text-foreground">{b.productName}</p>
                          </TableCell>
                          <TableCell className="text-xs text-muted-foreground truncate max-w-[120px]">{b.category}</TableCell>
                          <TableCell className="text-right font-mono font-medium text-slate-700 text-xs">{b.physicalStock}</TableCell>
                          <TableCell className="text-right font-bold text-emerald-700 font-mono text-sm">{b.availableForSale}</TableCell>
                          <TableCell className="text-right font-mono">
                            {b.reservedQuantity > 0 ? (
                              <Badge variant="outline" className="bg-blue-50 text-blue-700 border-blue-200 text-[10.5px] py-0 px-1.5 font-mono">
                                {b.reservedQuantity}
                              </Badge>
                            ) : (
                              <span className="text-muted-foreground text-xs">0</span>
                            )}
                          </TableCell>
                          <TableCell className="text-right font-mono">
                            {b.dispatchedQuantity > 0 ? (
                              <Badge variant="outline" className="bg-indigo-50 text-indigo-700 border-indigo-200 text-[10.5px] py-0 px-1.5 font-mono">
                                {b.dispatchedQuantity}
                              </Badge>
                            ) : (
                              <span className="text-muted-foreground text-xs">0</span>
                            )}
                          </TableCell>
                          <TableCell className="text-right font-mono">
                            {b.deliveredQuantity > 0 ? (
                              <Badge variant="outline" className="bg-teal-50 text-teal-700 border-teal-200 text-[10.5px] py-0 px-1.5 font-mono">
                                {b.deliveredQuantity}
                              </Badge>
                            ) : (
                              <span className="text-muted-foreground text-xs">0</span>
                            )}
                          </TableCell>
                          <TableCell className="text-right font-mono">
                            {b.soldQuantity > 0 ? (
                              <Badge variant="outline" className="bg-slate-100 text-slate-700 border-slate-200 text-[10.5px] py-0 px-1.5 font-mono">
                                {b.soldQuantity}
                              </Badge>
                            ) : (
                              <span className="text-muted-foreground text-xs">0</span>
                            )}
                          </TableCell>
                          <TableCell className="text-right font-mono">
                            {b.damagedQuantity > 0 ? (
                              <Badge className="bg-rose-100 text-rose-800 border-rose-200 text-[10px] py-0 px-1 font-mono">
                                {b.damagedQuantity}
                              </Badge>
                            ) : (
                              <span className="text-muted-foreground text-xs">0</span>
                            )}
                          </TableCell>
                          <TableCell className="text-right font-mono">
                            {b.scrapOffQuantity > 0 ? (
                              <Badge variant="outline" className="bg-slate-100 text-slate-600 border-slate-300 text-[10.5px] py-0 px-1.5 font-mono">
                                {b.scrapOffQuantity}
                              </Badge>
                            ) : (
                              <span className="text-muted-foreground text-xs">0</span>
                            )}
                          </TableCell>
                          <TableCell className="text-center">
                            <InventoryStatusBadge status={label} />
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              </div>
              {meta && meta.total > 0 && (
                <div className="mt-4 pt-3 border-t border-slate-100">
                  <PaginationControls
                    currentPage={meta.page}
                    totalItems={meta.total}
                    pageSize={meta.pageSize}
                    onPageChange={setPage}
                    onPageSizeChange={(newSize) => {
                      setPageSize(newSize);
                      setPage(1);
                    }}
                    pageSizeOptions={[10, 20, 50, 100]}
                    label="products"
                  />
                </div>
              )}
            </>
          )}
        </CardContent>
      </Card>

    </div>
  );
}
