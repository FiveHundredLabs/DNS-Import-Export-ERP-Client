import { useEffect, useState } from 'react';
import { Badge } from '../../components/ui/badge';
import { Button } from '../../components/ui/button';
import { Input } from '../../components/ui/input';
import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerHeader,
  DrawerTitle,
} from '../../components/ui/drawer';
import { PaginationControls } from '../../components/common/PaginationControls';
import {
  useAvailableInventoryUnits,
  useProductInventoryDetails,
} from '../../api/inventory/inventory.hooks';
import type { StockBalanceApiItem } from '../../api/inventory/inventory.types';
import { formatCurrency, formatDate } from '../../utils/formatters';
import { cn } from '../../utils/cn';
import { Barcode, Hash, Package, Search } from 'lucide-react';

interface InventoryProductDetailsDrawerProps {
  product: StockBalanceApiItem | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

const unitPageSize = 25;

export function InventoryProductDetailsDrawer({
  product,
  open,
  onOpenChange,
}: InventoryProductDetailsDrawerProps) {
  const productId = product?.productId;
  const detailsQuery = useProductInventoryDetails(productId, open);
  const details = detailsQuery.data;
  const [unitView, setUnitView] = useState<'BARCODES' | 'SERIALS'>('BARCODES');
  const [unitPage, setUnitPage] = useState(1);
  const [unitSearch, setUnitSearch] = useState('');
  const [debouncedUnitSearch, setDebouncedUnitSearch] = useState('');

  useEffect(() => {
    const timer = window.setTimeout(() => setDebouncedUnitSearch(unitSearch.trim()), 250);
    return () => window.clearTimeout(timer);
  }, [unitSearch]);

  useEffect(() => {
    setUnitPage(1);
  }, [debouncedUnitSearch, unitView, productId]);

  useEffect(() => {
    if (!open) {
      setUnitView('BARCODES');
      setUnitPage(1);
      setUnitSearch('');
      setDebouncedUnitSearch('');
    }
  }, [open]);

  const unitsQuery = useAvailableInventoryUnits(
    productId,
    {
      page: unitPage,
      pageSize: unitPageSize,
      search: debouncedUnitSearch || undefined,
      serialsOnly: unitView === 'SERIALS',
    },
    open && Boolean(details?.product),
  );
  const units = unitsQuery.data?.data ?? [];
  const unitMeta = unitsQuery.data?.meta;
  const isSerialized = details?.product.hasSerialNumber ?? false;

  return (
    <Drawer open={open} onOpenChange={onOpenChange} width="4xl">
      <DrawerHeader className="pr-16">
        <div className="flex items-start gap-3">
          <div className="mt-0.5 rounded-xl bg-primary/10 p-2.5 text-primary">
            <Package className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <DrawerTitle className="truncate">{product?.name ?? 'Product details'}</DrawerTitle>
            <DrawerDescription className="mt-1">
              SKU <span className="font-mono text-slate-700">{product?.sku ?? '—'}</span>
            </DrawerDescription>
            {details && (
              <Badge
                variant="outline"
                className={cn(
                  'mt-2',
                  isSerialized
                    ? 'border-indigo-200 bg-indigo-50 text-indigo-700'
                    : 'border-slate-200 bg-slate-50 text-slate-600',
                )}
              >
                {isSerialized ? 'Serialized product' : 'Non-serialized product'}
              </Badge>
            )}
          </div>
        </div>
      </DrawerHeader>

      <DrawerContent className="space-y-5 bg-slate-50/60">
        {detailsQuery.isPending && (
          <div className="space-y-3" aria-label="Loading product details">
            {[0, 1, 2].map((item) => (
              <div key={item} className="h-24 animate-pulse rounded-xl border bg-white" />
            ))}
          </div>
        )}

        {detailsQuery.isError && (
          <div className="rounded-xl border border-rose-200 bg-white p-6 text-center">
            <p className="font-semibold text-slate-900">Could not load product details</p>
            <p className="mt-1 text-sm text-slate-500">{detailsQuery.error.message}</p>
            <Button className="mt-4" variant="outline" onClick={() => void detailsQuery.refetch()}>
              Try again
            </Button>
          </div>
        )}

        {details && (
          <>
            <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
              <h3 className="mb-3 text-sm font-semibold text-slate-900">Stock quantities</h3>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 xl:grid-cols-7">
                {[
                  ['Available', product?.stages.available, 'text-emerald-700'],
                  ['Reserved', product?.stages.reserved, 'text-blue-700'],
                  ['Dispatch', product?.stages.dispatch, 'text-indigo-700'],
                  ['Delivered', product?.stages.delivered, 'text-cyan-700'],
                  ['Sold', product?.stages.sold, 'text-slate-700'],
                  ['Damaged', product?.stages.damaged, 'text-rose-700'],
                  ['Scrap off', product?.stages.scrapOff, 'text-slate-500'],
                ].map(([label, quantity, color]) => (
                  <div key={String(label)} className="rounded-lg bg-slate-50 px-3 py-2">
                    <p className="text-[11px] text-slate-500">{label}</p>
                    <p className={cn('mt-0.5 font-mono text-lg font-semibold tabular-nums', String(color))}>
                      {Number(quantity ?? 0).toLocaleString()}
                    </p>
                  </div>
                ))}
              </div>
            </section>

            <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-4 py-3">
                <div>
                  <h3 className="text-sm font-semibold text-slate-900">Available batches</h3>
                  <p className="mt-0.5 text-xs text-slate-500">Landed unit cost and current selling price by batch.</p>
                </div>
                <Badge variant="outline">{details.batches.length} batches</Badge>
              </div>
              {details.batches.length === 0 ? (
                <div className="p-8 text-center text-sm text-slate-500">No batches currently have available stock.</div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[760px] text-sm">
                    <thead className="bg-slate-50 text-left text-xs text-slate-500">
                      <tr>
                        <th className="px-4 py-3 font-medium">Batch</th>
                        <th className="px-4 py-3 font-medium">Status</th>
                        <th className="px-4 py-3 font-medium">Received</th>
                        <th className="px-4 py-3 text-right font-medium">Available</th>
                        <th className="px-4 py-3 text-right font-medium">Landed unit cost</th>
                        <th className="px-4 py-3 text-right font-medium">Selling price</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {details.batches.map((batch) => (
                        <tr key={batch.id}>
                          <td className="px-4 py-3">
                            <p className="font-mono font-medium text-slate-900">{batch.batchNumber}</p>
                            {batch.grnNumber && <p className="mt-0.5 text-xs text-slate-500">GRN {batch.grnNumber}</p>}
                          </td>
                          <td className="px-4 py-3">
                            <Badge
                              variant="outline"
                              className={batch.status === 'ACTIVE'
                                ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                                : 'border-amber-200 bg-amber-50 text-amber-700'}
                            >
                              {batch.status === 'ACTIVE' ? 'Active' : 'On hold'}
                            </Badge>
                          </td>
                          <td className="px-4 py-3 text-slate-600">{formatDate(batch.receivedDate)}</td>
                          <td className="px-4 py-3 text-right font-mono tabular-nums text-slate-800">
                            {batch.availableQuantity.toLocaleString()}
                          </td>
                          <td className="px-4 py-3 text-right font-mono tabular-nums text-slate-700">
                            {formatCurrency(batch.landedUnitCost)}
                          </td>
                          <td className="px-4 py-3 text-right font-mono font-semibold tabular-nums text-slate-900">
                            {formatCurrency(batch.sellingPrice)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>

            <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
              <h3 className="text-sm font-semibold text-slate-900">Pricing &amp; discounts</h3>
              <p className="mt-0.5 text-xs text-slate-500">Configured product discount levels.</p>
              <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-3">
                {[
                  ['Level 1', details.product.discountLevel1],
                  ['Level 2', details.product.discountLevel2],
                  ['Level 3', details.product.discountLevel3],
                ].map(([label, value]) => {
                  const percentage = Number(value ?? 0);
                  return (
                    <div key={String(label)} className="flex items-center justify-between rounded-lg border border-slate-100 bg-slate-50 px-3 py-3">
                      <span className="text-sm text-slate-600">{label}</span>
                      <span className="font-mono text-lg font-semibold tabular-nums text-slate-900">
                        {percentage.toLocaleString(undefined, { maximumFractionDigits: 2 })}%
                      </span>
                    </div>
                  );
                })}
              </div>
            </section>

            <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
              <div className="border-b border-slate-100 px-4 py-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h3 className="text-sm font-semibold text-slate-900">Available unit identifiers</h3>
                    <p className="mt-0.5 text-xs text-slate-500">Only physical units currently in available stock are listed.</p>
                  </div>
                  <div className="flex rounded-lg bg-slate-100 p-1" role="tablist" aria-label="Unit identifier type">
                    <button
                      type="button"
                      role="tab"
                      aria-selected={unitView === 'BARCODES'}
                      onClick={() => setUnitView('BARCODES')}
                      className={cn('inline-flex h-8 items-center gap-1.5 rounded-md px-3 text-xs font-medium transition-colors', unitView === 'BARCODES' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500 hover:text-slate-800')}
                    >
                      <Barcode className="h-3.5 w-3.5" /> Barcodes
                    </button>
                    {isSerialized && (
                      <button
                        type="button"
                        role="tab"
                        aria-selected={unitView === 'SERIALS'}
                        onClick={() => setUnitView('SERIALS')}
                        className={cn('inline-flex h-8 items-center gap-1.5 rounded-md px-3 text-xs font-medium transition-colors', unitView === 'SERIALS' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500 hover:text-slate-800')}
                      >
                        <Hash className="h-3.5 w-3.5" /> Serial numbers
                      </button>
                    )}
                  </div>
                </div>
                <div className="relative mt-3 max-w-sm">
                  <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                  <Input
                    value={unitSearch}
                    onChange={(event) => setUnitSearch(event.target.value)}
                    placeholder={unitView === 'SERIALS' ? 'Search serial numbers or barcodes' : 'Search barcodes'}
                    className="h-9 bg-white pl-9 text-sm"
                    aria-label="Search available unit identifiers"
                  />
                </div>
              </div>

              {unitsQuery.isPending && (
                <div className="space-y-2 p-4" aria-label="Loading unit identifiers">
                  {[0, 1, 2, 3].map((item) => <div key={item} className="h-10 animate-pulse rounded-md bg-slate-100" />)}
                </div>
              )}

              {unitsQuery.isError && (
                <div className="p-6 text-center">
                  <p className="text-sm font-medium text-slate-800">Could not load unit identifiers.</p>
                  <p className="mt-1 text-xs text-slate-500">{unitsQuery.error.message}</p>
                  <Button className="mt-3" size="sm" variant="outline" onClick={() => void unitsQuery.refetch()}>
                    Try again
                  </Button>
                </div>
              )}

              {!unitsQuery.isPending && !unitsQuery.isError && units.length === 0 && (
                <div className="p-8 text-center text-sm text-slate-500">
                  {unitView === 'SERIALS' ? 'No serial numbers are recorded for available units.' : 'No available units have been recorded.'}
                </div>
              )}

              {!unitsQuery.isPending && !unitsQuery.isError && units.length > 0 && (
                <>
                  <div className="overflow-x-auto">
                    <table className="w-full min-w-[420px] text-sm">
                      <thead className="bg-slate-50 text-left text-xs text-slate-500">
                        <tr>
                          {unitView === 'SERIALS' && <th className="px-4 py-2.5 font-medium">Serial number</th>}
                          <th className="px-4 py-2.5 font-medium">Barcode</th>
                          <th className="px-4 py-2.5 text-right font-medium">Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {units.map((unit) => (
                          <tr key={unit.id}>
                            {unitView === 'SERIALS' && <td className="px-4 py-2.5 font-mono text-slate-700">{unit.serialNumber}</td>}
                            <td className="px-4 py-2.5 font-mono font-medium text-slate-900">{unit.barcode}</td>
                            <td className="px-4 py-2.5 text-right">
                              <Badge className="border-emerald-200 bg-emerald-50 text-emerald-700">Available</Badge>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  {unitMeta && unitMeta.total > 0 && (
                    <div className="border-t border-slate-100 px-4 py-2">
                      <PaginationControls
                        currentPage={unitMeta.page}
                        totalItems={unitMeta.total}
                        pageSize={unitPageSize}
                        onPageChange={setUnitPage}
                        pageSizeOptions={[unitPageSize]}
                        label={unitView === 'SERIALS' ? 'serial numbers' : 'barcodes'}
                        compact
                      />
                    </div>
                  )}
                </>
              )}
            </section>
          </>
        )}
      </DrawerContent>
    </Drawer>
  );
}
