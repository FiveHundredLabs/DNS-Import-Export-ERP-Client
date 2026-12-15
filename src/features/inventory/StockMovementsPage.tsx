import { useState } from 'react';
import { Badge } from '../../components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '../../components/ui/card';
import { Input } from '../../components/ui/input';
import { PageHeader } from '../../components/common/PageHeader';
import { PaginationControls } from '../../components/common/PaginationControls';
import { TableLoadingSkeleton } from '../../components/common/LoadingSkeleton';
import { useStockMovements } from '../../api/inventory/inventory.hooks';
import type { ListStockMovementsParams } from '../../api/inventory/inventory.types';
import { formatDate } from '../../utils/formatters';

const MOVEMENT_TYPES = [
  'GRN_INWARD',
  'ORDER_RESERVED',
  'ORDER_RELEASED',
  'DISPATCH',
  'DELIVERED',
  'INVOICED_SOLD',
  'NORMAL_RETURN_RESERVED',
  'DAMAGED_REMOVED',
  'REPLACEMENT_RESERVED',
  'STOCK_RECOVERY',
  'SCRAP_OFF',
  'ADJUSTMENT',
] as const;

function movementBadgeClass(type: string) {
  if (type === 'GRN_INWARD' || type === 'STOCK_RECOVERY') {
    return 'bg-emerald-50 text-emerald-700 border-emerald-200';
  }
  if (type === 'DAMAGED_REMOVED' || type === 'SCRAP_OFF') {
    return 'bg-rose-50 text-rose-700 border-rose-200';
  }
  if (type === 'ADJUSTMENT') return 'bg-amber-50 text-amber-800 border-amber-200';
  return 'bg-slate-100 text-slate-700 border-slate-200';
}

function dateFilterValue(value: string, endOfDay = false) {
  if (!value) return undefined;
  const date = new Date(`${value}T00:00:00`);
  if (endOfDay) date.setHours(23, 59, 59, 999);
  return date.toISOString();
}

export function StockMovementsPage() {
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);
  const [typeFilter, setTypeFilter] = useState('ALL');
  const [productId, setProductId] = useState('');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');

  const params: ListStockMovementsParams = {
    page,
    pageSize,
    movementType: typeFilter === 'ALL' ? undefined : typeFilter,
    productId: productId.trim() || undefined,
    fromDate: dateFilterValue(dateFrom),
    toDate: dateFilterValue(dateTo, true),
  };
  const movementsQuery = useStockMovements(params);
  const movements = movementsQuery.data?.data ?? [];
  const meta = movementsQuery.data?.meta;

  const resetPage = () => setPage(1);

  return (
    <div className="w-full space-y-6">
      <PageHeader
        title="Stock Movements"
        breadcrumbs={[
          { label: 'Inventory', href: '/inventory' },
          { label: 'Stock Movements' },
        ]}
      />

      <Card>
        <CardHeader>
          <CardTitle>Movement History</CardTitle>
          <div className="grid grid-cols-1 gap-3 pt-3 sm:grid-cols-2 lg:grid-cols-4">
            <label className="flex min-w-0 flex-col gap-1 text-sm font-medium">
              Movement Type
              <select
                value={typeFilter}
                onChange={(event) => {
                  setTypeFilter(event.target.value);
                  resetPage();
                }}
                className="h-10 w-full min-w-0 rounded-md border border-input bg-background px-3 text-sm"
              >
                <option value="ALL">All Types</option>
                {MOVEMENT_TYPES.map((type) => (
                  <option key={type} value={type}>
                    {type.replace(/_/g, ' ')}
                  </option>
                ))}
              </select>
            </label>
            <label className="flex min-w-0 flex-col gap-1 text-sm font-medium">
              Product ID
              <Input
                value={productId}
                onChange={(event) => {
                  setProductId(event.target.value);
                  resetPage();
                }}
                placeholder="Filter by product UUID"
                className="h-10 w-full min-w-0"
              />
            </label>
            <label className="flex min-w-0 flex-col gap-1 text-sm font-medium">
              From Date
              <Input
                type="date"
                value={dateFrom}
                onChange={(event) => {
                  setDateFrom(event.target.value);
                  resetPage();
                }}
                className="h-10 w-full min-w-0"
              />
            </label>
            <label className="flex min-w-0 flex-col gap-1 text-sm font-medium">
              To Date
              <Input
                type="date"
                value={dateTo}
                onChange={(event) => {
                  setDateTo(event.target.value);
                  resetPage();
                }}
                className="h-10 w-full min-w-0"
              />
            </label>
          </div>
        </CardHeader>

        <CardContent>
          {movementsQuery.isLoading ? (
            <TableLoadingSkeleton rows={5} />
          ) : movementsQuery.isError ? (
            <div className="py-8 text-center text-sm text-rose-700">
              {movementsQuery.error.message || 'Failed to load stock movements.'}
            </div>
          ) : movements.length === 0 ? (
            <div className="py-10 text-center text-sm text-muted-foreground">
              No stock movements found for these filters.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[900px] text-sm">
                <thead className="border-b bg-slate-50 text-left text-xs font-semibold text-slate-600">
                  <tr>
                    <th className="px-3 py-2.5">Date</th>
                    <th className="px-3 py-2.5">Type</th>
                    <th className="px-3 py-2.5">Product</th>
                    <th className="px-3 py-2.5 text-right">Quantity</th>
                    <th className="px-3 py-2.5">Reference</th>
                    <th className="px-3 py-2.5">Reason</th>
                    <th className="px-3 py-2.5">Performed By</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {movements.map((movement) => (
                    <tr key={movement.id} className="align-top hover:bg-slate-50/70">
                      <td className="whitespace-nowrap px-3 py-3 text-xs text-slate-600">
                        {formatDate(movement.createdAt)}
                      </td>
                      <td className="px-3 py-3">
                        <Badge
                          variant="outline"
                          className={`${movementBadgeClass(movement.movementType)} text-[10px] font-mono`}
                        >
                          {movement.movementType.replace(/_/g, ' ')}
                        </Badge>
                      </td>
                      <td className="px-3 py-3">
                        <div className="font-medium text-slate-900">
                          {movement.product?.name || movement.productId}
                        </div>
                        {movement.product?.sku && (
                          <div className="font-mono text-xs text-slate-500">{movement.product.sku}</div>
                        )}
                      </td>
                      <td className="px-3 py-3 text-right font-mono font-semibold">{movement.quantity}</td>
                      <td className="px-3 py-3 text-xs text-slate-700">
                        <div>{movement.referenceDocumentType}</div>
                        <div className="font-mono text-slate-500">{movement.referenceDocumentId || '—'}</div>
                      </td>
                      <td className="max-w-[320px] px-3 py-3 text-xs text-slate-600">
                        {movement.reason || '—'}
                      </td>
                      <td className="whitespace-nowrap px-3 py-3 text-xs text-slate-600">
                        {movement.performedByName || movement.actor?.fullName || 'System'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {meta && meta.total > 0 && (
            <div className="border-t border-slate-100 pt-3">
              <PaginationControls
                currentPage={meta.page}
                totalItems={meta.total}
                pageSize={meta.pageSize}
                onPageChange={setPage}
                onPageSizeChange={(nextSize) => {
                  setPageSize(nextSize);
                  resetPage();
                }}
                pageSizeOptions={[10, 20, 50, 100]}
                label="stock movements"
              />
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
