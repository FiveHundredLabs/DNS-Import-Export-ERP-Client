import { Fragment, useEffect, useMemo, useState } from 'react';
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
import { useAuth } from '../../hooks/useAuth';
import {
  useInHouseInventoryUnits,
  useProductInventoryDetails,
  useStockMovements,
} from '../../api/inventory/inventory.hooks';
import type { StockBalanceApiItem } from '../../api/inventory/inventory.types';
import { formatCurrency, formatDate, formatDateTime } from '../../utils/formatters';
import { cn } from '../../utils/cn';
import { Barcode, Hash, Layers, Package, Search } from 'lucide-react';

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
  const [batchPage, setBatchPage] = useState(1);
  const detailsQuery = useProductInventoryDetails(productId, batchPage, open);
  const details = detailsQuery.data;
  const { role, user } = useAuth();
  const [view, setView] = useState<'DETAILS' | 'ACTIVITY'>('DETAILS');
  const [activityPage, setActivityPage] = useState(1);
  const [unitView, setUnitView] = useState<'BARCODES' | 'SERIALS'>('BARCODES');
  const [unitCondition, setUnitCondition] = useState<'GOOD' | 'DAMAGED'>('GOOD');
  const canViewDamaged = ['STOCK_MANAGER', 'MANAGER', 'DIRECTOR'].includes(role ?? user?.role ?? '');
  const [unitPage, setUnitPage] = useState(1);
  const [unitSearch, setUnitSearch] = useState('');
  const [debouncedUnitSearch, setDebouncedUnitSearch] = useState('');
  const [selectedBatchId, setSelectedBatchId] = useState('');
  const [groupByBatch, setGroupByBatch] = useState(false);

  useEffect(() => {
    const timer = window.setTimeout(() => setDebouncedUnitSearch(unitSearch.trim()), 250);
    return () => window.clearTimeout(timer);
  }, [unitSearch]);

  useEffect(() => {
    setUnitPage(1);
  }, [debouncedUnitSearch, unitView, unitCondition, selectedBatchId, groupByBatch, productId]);

  useEffect(() => {
    setActivityPage(1);
    setBatchPage(1);
    setSelectedBatchId('');
  }, [productId]);

  useEffect(() => {
    if (!open) {
      setView('DETAILS');
      setActivityPage(1);
      setBatchPage(1);
      setUnitView('BARCODES');
      setUnitCondition('GOOD');
      setUnitPage(1);
      setUnitSearch('');
      setDebouncedUnitSearch('');
      setSelectedBatchId('');
      setGroupByBatch(false);
    }
  }, [open]);

  const unitsQuery = useInHouseInventoryUnits(
    productId,
    {
      page: unitPage,
      pageSize: unitPageSize,
      search: debouncedUnitSearch || undefined,
      serialsOnly: unitView === 'SERIALS',
      condition: unitCondition,
      batchId: selectedBatchId || undefined,
      sortBy: groupByBatch ? 'batch' : 'barcode',
    },
    open && Boolean(details?.product),
  );
  const units = unitsQuery.data?.data ?? [];
  const groupedUnits = useMemo(() => {
    if (!groupByBatch) return null;
    const map = new Map<string, { label: string; grnNumber: string | null; items: typeof units }>();
    for (const unit of units) {
      const label = unit.batchNumber ?? 'Batch not recorded';
      const key = `${label}::${unit.grnNumber ?? ''}`;
      const existing = map.get(key);
      if (existing) {
        existing.items.push(unit);
      } else {
        map.set(key, { label, grnNumber: unit.grnNumber ?? null, items: [unit] });
      }
    }
    return [...map.values()];
  }, [groupByBatch, units]);
  const unitMeta = unitsQuery.data?.meta;
  const isSerialized = details?.product.hasSerialNumber ?? false;
  const activityQuery = useStockMovements(
    { page: activityPage, pageSize: 20, productId },
    { enabled: open && view === 'ACTIVITY' && Boolean(productId) },
  );
  const activities = activityQuery.data?.data ?? [];
  const activityMeta = activityQuery.data?.meta;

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
        <div className="flex gap-2 border-b border-slate-200" role="tablist" aria-label="Product inventory views">
          <button
            type="button"
            role="tab"
            aria-selected={view === 'DETAILS'}
            onClick={() => setView('DETAILS')}
            className={cn('border-b-2 px-3 py-2 text-sm font-semibold', view === 'DETAILS' ? 'border-primary text-primary' : 'border-transparent text-slate-500')}
          >
            Stock details
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={view === 'ACTIVITY'}
            onClick={() => setView('ACTIVITY')}
            className={cn('border-b-2 px-3 py-2 text-sm font-semibold', view === 'ACTIVITY' ? 'border-primary text-primary' : 'border-transparent text-slate-500')}
          >
            Activity history
          </button>
        </div>

        {view === 'ACTIVITY' ? (
          <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
            <div className="border-b border-slate-100 px-4 py-3">
              <h3 className="text-sm font-semibold text-slate-900">Product activity</h3>
              <p className="mt-0.5 text-xs text-slate-500">Recorded stock movements and resulting stage balances where captured.</p>
            </div>
            {activityQuery.isPending ? (
              <div className="space-y-2 p-4" aria-label="Loading product activity">
                {[0, 1, 2].map((item) => <div key={item} className="h-12 animate-pulse rounded-md bg-slate-100" />)}
              </div>
            ) : activityQuery.isError ? (
              <div className="p-6 text-center">
                <p className="text-sm font-medium text-slate-800">Could not load product activity.</p>
                <p className="mt-1 text-xs text-slate-500">{activityQuery.error.message}</p>
                <Button className="mt-3" size="sm" variant="outline" onClick={() => void activityQuery.refetch()}>Try again</Button>
              </div>
            ) : activities.length === 0 ? (
              <div className="p-8 text-center text-sm text-slate-500">No stock activity has been recorded for this product.</div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[1120px] text-sm">
                  <thead className="bg-slate-50 text-left text-xs text-slate-500">
                    <tr>
                      <th className="px-3 py-3 font-medium">Date &amp; time</th>
                      <th className="px-3 py-3 font-medium">Activity</th>
                      <th className="px-3 py-3 text-right font-medium">Quantity</th>
                      <th className="px-3 py-3 font-medium">Balance after</th>
                      <th className="px-3 py-3 font-medium">Reference / reason</th>
                      <th className="px-3 py-3 font-medium">Performed by</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {activities.map((activity) => {
                      const hasSnapshot = [activity.availableAfter, activity.reservedAfter, activity.dispatchAfter, activity.deliveredAfter, activity.soldAfter, activity.damagedAfter, activity.scrapOffAfter].every((value) => value !== null && value !== undefined);
                      const quantity = activity.quantityDelta ?? activity.quantity;
                      const hasSignedDelta = activity.quantityDelta !== null && activity.quantityDelta !== undefined;
                      return (
                        <tr key={activity.id} className="align-top">
                          <td className="whitespace-nowrap px-3 py-3 text-xs text-slate-600">{formatDateTime(activity.createdAt)}</td>
                          <td className="px-3 py-3">
                            <Badge variant="outline" className="font-mono text-[10px]">{activity.movementType.replace(/_/g, ' ')}</Badge>
                          </td>
                          <td className={cn('px-3 py-3 text-right font-mono font-semibold', hasSignedDelta ? (quantity < 0 ? 'text-rose-700' : 'text-emerald-700') : 'text-slate-700')}>
                            {hasSignedDelta && quantity > 0 ? '+' : ''}{quantity}
                          </td>
                          <td className="px-3 py-3 text-xs text-slate-700">
                            {hasSnapshot ? (
                              <div className="grid grid-cols-2 gap-x-3 gap-y-1">
                                <span>Available {activity.availableAfter}</span>
                                <span>Reserved {activity.reservedAfter}</span>
                                <span>Dispatch {activity.dispatchAfter}</span>
                                <span>Delivered {activity.deliveredAfter}</span>
                                <span>Sold {activity.soldAfter}</span>
                                <span>Damaged {activity.damagedAfter}</span>
                                <span>Scrap off {activity.scrapOffAfter}</span>
                              </div>
                            ) : <span className="text-slate-400">Not recorded</span>}
                          </td>
                          <td className="max-w-[360px] px-3 py-3 text-xs text-slate-600">
                            <p className="font-medium text-slate-700">{activity.referenceDocumentType}{activity.referenceDocumentId ? ` · ${activity.referenceDocumentId}` : ''}</p>
                            <p className="mt-1">{activity.reason || '—'}</p>
                          </td>
                          <td className="whitespace-nowrap px-3 py-3 text-xs text-slate-600">
                            {activity.actor?.fullName || activity.performedByName || activity.actor?.email || 'System'}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
            {activityMeta && activityMeta.total > 0 && (
              <div className="border-t border-slate-100 px-4 py-2">
                <PaginationControls
                  currentPage={activityMeta.page}
                  totalItems={activityMeta.total}
                  pageSize={activityMeta.pageSize}
                  onPageChange={setActivityPage}
                  pageSizeOptions={[20]}
                  label="activities"
                  compact
                />
              </div>
            )}
          </section>
        ) : (
          <>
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
                  ['Available', details.product.stages.available, 'text-emerald-700'],
                  ['Reserved', details.product.stages.reserved, 'text-blue-700'],
                  ['Dispatch', details.product.stages.dispatch, 'text-indigo-700'],
                  ['Delivered', details.product.stages.delivered, 'text-cyan-700'],
                  ['Sold', details.product.stages.sold, 'text-slate-700'],
                  ['Damaged', details.product.stages.damaged, 'text-rose-700'],
                  ['Scrap off', details.product.stages.scrapOff, 'text-slate-500'],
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
                  <h3 className="text-sm font-semibold text-slate-900">Stock batches</h3>
                  <p className="mt-0.5 text-xs text-slate-500">Includes active and held batches, including batches with no free stock.</p>
                </div>
                <Badge variant="outline">{details.batchMeta.total.toLocaleString()} batches</Badge>
              </div>
              {details.product.unassignedReservedQuantity > 0 && <div role="status" className="border-b border-amber-200 bg-amber-50 px-4 py-2.5 text-xs text-amber-900">{details.product.unassignedReservedQuantity} reserved unit(s) belong to legacy orders without a recorded batch assignment.</div>}
              {details.batches.length === 0 ? (
                <div className="p-8 text-center text-sm text-slate-500">No active or held batches are recorded for this product.</div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[760px] text-sm">
                    <thead className="bg-slate-50 text-left text-xs text-slate-500">
                      <tr>
                        <th className="px-4 py-3 font-medium">Batch</th>
                        <th className="px-4 py-3 font-medium">Status</th>
                        <th className="px-4 py-3 font-medium">Received</th>
                        <th className="px-4 py-3 text-right font-medium">Available</th>
                        <th className="px-4 py-3 text-right font-medium">Reserved</th>
                        <th className="px-4 py-3 text-right font-medium">Landed unit cost</th>
                        <th className="px-4 py-3 text-right font-medium">Minimum floor price</th>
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
                                : batch.status === 'HOLD' ? 'border-amber-200 bg-amber-50 text-amber-700' : 'border-slate-200 bg-slate-100 text-slate-600'}
                            >
                              {batch.status === 'ACTIVE' ? 'Active' : batch.status === 'HOLD' ? 'On hold' : 'Depleted'}
                            </Badge>
                          </td>
                          <td className="px-4 py-3 text-slate-600">{formatDate(batch.receivedDate)}</td>
                          <td className="px-4 py-3 text-right font-mono tabular-nums text-slate-800">
                            {batch.availableQuantity.toLocaleString()}
                          </td>
                          <td className="px-4 py-3 text-right font-mono tabular-nums text-blue-700">
                            {batch.reservedQuantity.toLocaleString()}
                          </td>
                          <td className="px-4 py-3 text-right font-mono tabular-nums text-slate-700">
                            {formatCurrency(batch.landedUnitCost)}
                          </td>
                          <td className="px-4 py-3 text-right font-mono tabular-nums">
                            <span className="font-semibold text-slate-900">
                              {formatCurrency(
                                batch.minimumFloorPrice ??
                                  batch.landedUnitCost * (1 + Number(batch.minFloorPricePercentage ?? 0) / 100),
                              )}
                            </span>
                            <p className="mt-0.5 text-[11px] text-slate-500">
                              {Number(batch.minFloorPricePercentage ?? 0).toLocaleString(undefined, {
                                maximumFractionDigits: 2,
                              })}
                              % floor
                            </p>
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
              {details.batchMeta.total > details.batchMeta.pageSize && <div className="border-t border-slate-100 px-4 py-2"><PaginationControls currentPage={details.batchMeta.page} totalItems={details.batchMeta.total} pageSize={details.batchMeta.pageSize} onPageChange={setBatchPage} pageSizeOptions={[20]} label="batches" compact /></div>}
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
                    <h3 className="text-sm font-semibold text-slate-900">In-House Unit Identifiers</h3>
                    <p className="mt-0.5 text-xs text-slate-500">Persisted barcodes and serial numbers with their current lifecycle status.</p>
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
                <div className="mt-3 flex flex-wrap gap-2" aria-label="Unit condition filter">
                  <Button size="sm" variant={unitCondition === 'GOOD' ? 'default' : 'outline'} onClick={() => setUnitCondition('GOOD')}>In-house stock</Button>
                  {canViewDamaged && <Button size="sm" variant={unitCondition === 'DAMAGED' ? 'default' : 'outline'} onClick={() => setUnitCondition('DAMAGED')}>Damaged</Button>}
                </div>
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  <div className="relative min-w-[200px] flex-1 max-w-sm">
                    <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                    <Input
                      value={unitSearch}
                      onChange={(event) => setUnitSearch(event.target.value)}
                      placeholder={unitView === 'SERIALS' ? 'Search serial numbers or barcodes' : 'Search barcodes'}
                      className="h-9 bg-white pl-9 text-sm"
                      aria-label="Search available unit identifiers"
                    />
                  </div>
                  <select
                    value={selectedBatchId}
                    onChange={(event) => setSelectedBatchId(event.target.value)}
                    aria-label="Filter units by batch"
                    className="h-9 rounded-md border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
                  >
                    <option value="">All batches</option>
                    {details.batches.map((batch) => (
                      <option key={batch.id} value={batch.id}>
                        {batch.batchNumber} ({batch.availableQuantity} avail)
                      </option>
                    ))}
                  </select>
                  <Button
                    type="button"
                    size="sm"
                    variant={groupByBatch ? 'default' : 'outline'}
                    onClick={() => setGroupByBatch((prev) => !prev)}
                    className="h-9 gap-1.5 text-xs"
                  >
                    <Layers className="h-3.5 w-3.5" />
                    {groupByBatch ? 'Grouped by Batch' : 'Group / Sort by Batch'}
                  </Button>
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
                  {unitView === 'SERIALS' ? 'No serial numbers are recorded for this condition.' : `No ${unitCondition === 'DAMAGED' ? 'damaged' : 'in-house'} units have been recorded.`}
                </div>
              )}

              {!unitsQuery.isPending && !unitsQuery.isError && units.length > 0 && (
                <>
                  <div className="overflow-x-auto">
                    <table className="w-full min-w-[650px] text-sm">
                      <thead className="bg-slate-50 text-left text-xs text-slate-500">
                        <tr>
                          {unitView === 'SERIALS' && <th className="px-4 py-2.5 font-medium">Serial number</th>}
                          <th className="px-4 py-2.5 font-medium">Barcode</th>
                          <th className="px-4 py-2.5 font-medium">Batch / GRN</th>
                          <th className="px-4 py-2.5 text-right font-medium">Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {groupedUnits ? (
                          groupedUnits.map((group) => (
                            <Fragment key={`${group.label}-${group.grnNumber ?? 'none'}`}>
                              <tr className="bg-slate-50/90">
                                <td
                                  colSpan={unitView === 'SERIALS' ? 4 : 3}
                                  className="px-4 py-2 text-xs font-semibold text-slate-700"
                                >
                                  <span className="font-mono text-slate-900">{group.label}</span>
                                  {group.grnNumber && (
                                    <span className="ml-2 font-normal text-slate-500">
                                      · GRN {group.grnNumber}
                                    </span>
                                  )}
                                  <Badge variant="outline" className="ml-2 bg-white font-mono text-[10px]">
                                    {group.items.length} unit{group.items.length === 1 ? '' : 's'}
                                  </Badge>
                                </td>
                              </tr>
                              {group.items.map((unit) => (
                                <tr key={unit.id}>
                                  {unitView === 'SERIALS' && <td className="px-4 py-2.5 font-mono text-slate-700">{unit.serialNumber}</td>}
                                  <td className="px-4 py-2.5 font-mono font-medium text-slate-900">{unit.barcode}</td>
                                  <td className="px-4 py-2.5 text-xs text-slate-600">{unit.batchNumber ?? 'Batch not recorded'}{unit.grnNumber ? ` · GRN ${unit.grnNumber}` : ''}</td>
                                  <td className="px-4 py-2.5 text-right">
                                    <Badge className={unit.status === 'DAMAGED' ? 'border-rose-200 bg-rose-50 text-rose-700' : unit.status === 'AVAILABLE' ? 'border-emerald-200 bg-emerald-50 text-emerald-700' : 'border-blue-200 bg-blue-50 text-blue-700'}>{unit.status === 'DISPATCH' ? 'Dispatch' : unit.status.charAt(0) + unit.status.slice(1).toLowerCase()}</Badge>
                                  </td>
                                </tr>
                              ))}
                            </Fragment>
                          ))
                        ) : (
                          units.map((unit) => (
                            <tr key={unit.id}>
                              {unitView === 'SERIALS' && <td className="px-4 py-2.5 font-mono text-slate-700">{unit.serialNumber}</td>}
                              <td className="px-4 py-2.5 font-mono font-medium text-slate-900">{unit.barcode}</td>
                              <td className="px-4 py-2.5 text-xs text-slate-600">{unit.batchNumber ?? 'Batch not recorded'}{unit.grnNumber ? ` · GRN ${unit.grnNumber}` : ''}</td>
                              <td className="px-4 py-2.5 text-right">
                                <Badge className={unit.status === 'DAMAGED' ? 'border-rose-200 bg-rose-50 text-rose-700' : unit.status === 'AVAILABLE' ? 'border-emerald-200 bg-emerald-50 text-emerald-700' : 'border-blue-200 bg-blue-50 text-blue-700'}>{unit.status === 'DISPATCH' ? 'Dispatch' : unit.status.charAt(0) + unit.status.slice(1).toLowerCase()}</Badge>
                              </td>
                            </tr>
                          ))
                        )}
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
          </>
        )}
      </DrawerContent>
    </Drawer>
  );
}
