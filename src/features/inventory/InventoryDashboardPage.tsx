import { useState, useMemo, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useGRN } from '../../hooks/useGRN';
import { useAuth } from '../../hooks/useAuth';
import { useStockBalances } from '../../api/inventory/inventory.hooks';
import type { StockBalanceApiItem } from '../../api/inventory/inventory.types';
import { Card, CardContent, CardHeader, CardTitle } from '../../components/ui/card';
import { Badge } from '../../components/ui/badge';
import { Button } from '../../components/ui/button';
import { Input } from '../../components/ui/input';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '../../components/ui/table';
import { Skeleton } from '../../components/ui/skeleton';
import { StatCard } from '../../components/common/StatCard';
import { PageHeader } from '../../components/common/PageHeader';
import { PaginationControls } from '../../components/common/PaginationControls';
import { useProducts } from '../../hooks/useProducts';
import { formatCurrency, formatDate } from '../../utils/formatters';
import { unitBarcodeService } from '../../services/UnitBarcodeService';
import { serialNumberService } from '../../services/SerialNumberService';
import { UnitBarcodeModal } from '../../components/inventory/UnitBarcodeModal';
import { SerialNumberRecord, UnitBarcodeRecord } from '../../types/inventory';
import { InventoryStatusBadge } from './InventoryStatusBadge';
import { cn } from '../../utils/cn';
import { InventoryProductDetailsDrawer } from './InventoryProductDetailsDrawer';
import {
  Package,
  Boxes,
  Barcode,
  Hash,
  AlertTriangle,
  Clock,
  CheckCircle2,
  Search,
  PlusCircle,
  Layers,
  ArrowRight,
  DollarSign,
  Warehouse,
  Truck,
} from 'lucide-react';

interface FlatGRNStockItem {
  keyId: string;
  grnId: string;
  grnNumber: string;
  supplierName: string;
  warehouseId: string;
  grnStatus: string;
  grnDate: string;
  productId: string;
  productName: string;
  sku: string;
  categoryName: string;
  expectedQuantity: number;
  receivedQuantity: number;
  damagedQuantity: number;
  goodQuantity: number;
  availableQuantity: number;
  reservedQuantity: number;
  dispatchedQuantity: number;
  deliveredQuantity: number;
  primaryStatus: 'AVAILABLE' | 'RESERVED' | 'DISPATCHED' | 'DELIVERED' | 'REJECTED' | 'PENDING_PRICING';
  unitCost: number;
  lineValue: number;
  serialNumbers: string[];
  unitRecords: UnitBarcodeRecord[];
  barcodesCount: number;
  barcodesConfirmed: boolean;
}

export function InventoryDashboardPage() {
  const navigate = useNavigate();
  const { user, role } = useAuth();
  const { grns, loading: grnsLoading } = useGRN();
  const { products } = useProducts({ page: 1, pageSize: 100 });
  const [activeTab, setActiveTab] = useState<'LEDGER' | 'GRN_LIST' | 'QUARANTINE' | 'SERIALS'>('LEDGER');
  const stockBalancesQuery = useStockBalances({ page: 1, pageSize: 100 });
  const [inventoryPage, setInventoryPage] = useState(1);
  const [inventoryPageSize, setInventoryPageSize] = useState(10);
  const [inventorySearchInput, setInventorySearchInput] = useState('');
  const [inventorySearch, setInventorySearch] = useState('');
  const inventoryLedgerQuery = useStockBalances(
    { page: inventoryPage, pageSize: inventoryPageSize, search: inventorySearch || undefined },
    { enabled: activeTab === 'LEDGER' },
  );
  const stockBalances = stockBalancesQuery.data?.data ?? [];

  const [selectedProduct, setSelectedProduct] = useState<StockBalanceApiItem | null>(null);
  const [isProductDetailsOpen, setIsProductDetailsOpen] = useState(false);
  const [isBarcodeModalOpen, setIsBarcodeModalOpen] = useState(false);
  const [modalItems, setModalItems] = useState<any[]>([]);
  const [modalGrnNumber, setModalGrnNumber] = useState('GRN');
  const [modalSupplierName, setModalSupplierName] = useState('Supplier');
  const [modalProductId, setModalProductId] = useState<string | undefined>(undefined);

  // Serial numbers state
  const [serials, setSerials] = useState<SerialNumberRecord[]>([]);

  useEffect(() => {
    serialNumberService.getAll().then((data) => setSerials(data));
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setInventorySearch(inventorySearchInput.trim());
      setInventoryPage(1);
    }, 250);
    return () => window.clearTimeout(timer);
  }, [inventorySearchInput]);

  // Map real PostgreSQL StockBalance stages by productId
  const stockBalanceByProduct = useMemo(() => {
    const map: Record<
      string,
      {
        available: number;
        reserved: number;
        dispatched: number;
        delivered: number;
        damaged: number;
        costPrice: number;
      }
    > = {};
    for (const b of stockBalances) {
      map[b.productId] = {
        available: b.stages?.available ?? 0,
        reserved: b.stages?.reserved ?? 0,
        dispatched: b.stages?.dispatch ?? 0,
        delivered: b.stages?.delivered ?? 0,
        damaged: b.stages?.damaged ?? 0,
        costPrice: b.costPrice ?? 0,
      };
    }
    return map;
  }, [stockBalances]);

  // Inventory Hub only displays stock & GRNs after Finance has completed pricing (PRICED / postedToGL)
  const pricedGrns = useMemo(
    () => (grns || []).filter((grn) => grn.status === 'PRICED' || grn.costing?.postedToGL),
    [grns]
  );

  // Compute flattened stock items from priced GRNs,
  // plus any active StockBalance records not already covered by a GRN line
  const flatStockItems: FlatGRNStockItem[] = useMemo(() => {
    const list: FlatGRNStockItem[] = [];
    const coveredProductIds = new Set<string>();

    pricedGrns.forEach((grn) => {
      // Ensure unit records are fully prepared with barcodes
      const itemsWithBarcodes = unitBarcodeService.generateAllForGRN(
        grn.items || [],
        grn.grnNumber || grn.id
      );

      itemsWithBarcodes.forEach((item: any, idx: number) => {
        coveredProductIds.add(item.productId);
        const product = item.product || products.find((p) => p.id === item.productId);
        const damagedQty = item.damagedQuantity || 0;
        const goodQty = Math.max(0, (item.receivedQuantity || 0) - damagedQty);
        const sb = stockBalanceByProduct[item.productId] || {
          available: 0,
          reserved: 0,
          dispatched: 0,
          delivered: 0,
          damaged: 0,
          costPrice: 0,
        };

        // Available for Sale = authoritative StockBalance.availableQuantity once GRN is capitalized
        const isCapitalized = grn.status === 'PRICED' || Boolean(grn.costing?.postedToGL);
        const availableQty = isCapitalized ? sb.available : 0;

        // Determine primary status for status-wise representation
        let primaryStatus: 'AVAILABLE' | 'RESERVED' | 'DISPATCHED' | 'DELIVERED' | 'REJECTED' | 'PENDING_PRICING' = 'AVAILABLE';
        if (damagedQty > 0 && availableQty === 0) {
          primaryStatus = 'REJECTED';
        } else if (!isCapitalized) {
          primaryStatus = 'PENDING_PRICING';
        } else if (sb.reserved > 0 && availableQty === 0) {
          primaryStatus = 'RESERVED';
        } else if (availableQty > 0) {
          primaryStatus = 'AVAILABLE';
        } else if (sb.dispatched > 0) {
          primaryStatus = 'DISPATCHED';
        } else if (sb.delivered > 0) {
          primaryStatus = 'DELIVERED';
        }

        const unitCost = item.unitCostSnapshot ?? item.unitCost ?? sb.costPrice ?? product?.pricing?.costPrice ?? 0;
        const lineValue = availableQty * unitCost;
        const barcodesCount = item.unitRecords?.length || item.unitBarcodes?.length || goodQty;
        const pName = product?.name || item.productNameSnapshot || item.productId;
        const pSku = product?.sku || item.skuSnapshot || 'N/A';
        const pCategory = product?.categoryName || 'General Stock';

        list.push({
          keyId: `${grn.id}-${item.productId}-${idx}`,
          grnId: grn.id,
          grnNumber: grn.grnNumber || grn.id,
          supplierName: grn.supplierName || 'Supplier',
          warehouseId: grn.warehouseId || 'WH-MAIN',
          grnStatus: grn.status,
          grnDate: grn.receivedDate || grn.createdAt || grn.submittedAt || '',
          productId: item.productId,
          productName: pName,
          sku: pSku,
          categoryName: pCategory,
          expectedQuantity: item.expectedQuantity || item.receivedQuantity || 0,
          receivedQuantity: item.receivedQuantity || 0,
          damagedQuantity: damagedQty,
          goodQuantity: goodQty,
          availableQuantity: availableQty,
          reservedQuantity: sb.reserved,
          dispatchedQuantity: sb.dispatched,
          deliveredQuantity: sb.delivered,
          primaryStatus,
          unitCost,
          lineValue,
          serialNumbers: item.serialNumbers || [],
          unitRecords: item.unitRecords || [],
          barcodesCount,
          barcodesConfirmed: grn.barcodesConfirmed || item.barcodesConfirmed || false,
        });
      });
    });

    // Include StockBalance records whose products don't appear in the current GRN list
    for (const b of stockBalances) {
      if (coveredProductIds.has(b.productId)) continue;
      const avail = b.stages?.available ?? 0;
      const resv = b.stages?.reserved ?? 0;
      const disp = b.stages?.dispatch ?? 0;
      const deliv = b.stages?.delivered ?? 0;
      const dmg = b.stages?.damaged ?? 0;
      if (avail + resv + disp + deliv + dmg <= 0) continue;

      let primaryStatus: FlatGRNStockItem['primaryStatus'] = 'AVAILABLE';
      if (dmg > 0 && avail === 0) primaryStatus = 'REJECTED';
      else if (resv > 0 && avail === 0) primaryStatus = 'RESERVED';
      else if (avail > 0) primaryStatus = 'AVAILABLE';
      else if (disp > 0) primaryStatus = 'DISPATCHED';
      else if (deliv > 0) primaryStatus = 'DELIVERED';

      const unitCost = b.costPrice ?? 0;
      list.push({
        keyId: `sb-${b.id}`,
        grnId: '',
        grnNumber: 'STOCK-BAL',
        supplierName: b.brand || 'Opening / Direct Stock',
        warehouseId: 'WH-MAIN',
        grnStatus: 'PRICED',
        grnDate: b.updatedAt || '',
        productId: b.productId,
        productName: b.name || b.productId,
        sku: b.sku || 'N/A',
        categoryName: b.category || 'General Stock',
        expectedQuantity: avail + resv + disp + deliv + dmg,
        receivedQuantity: avail + resv + disp + deliv + dmg,
        damagedQuantity: dmg,
        goodQuantity: avail + resv + disp + deliv,
        availableQuantity: avail,
        reservedQuantity: resv,
        dispatchedQuantity: disp,
        deliveredQuantity: deliv,
        primaryStatus,
        unitCost,
        lineValue: avail * unitCost,
        serialNumbers: [],
        unitRecords: [],
        barcodesCount: 0,
        barcodesConfirmed: true,
      });
    }

    return list;
  }, [pricedGrns, products, stockBalanceByProduct, stockBalances]);

  // All priced GRNs for Storekeeper inventory hub
  const allGrns = pricedGrns;

  // All serials for Storekeeper inventory hub
  const allSerials = useMemo(() => {
    let source = serials;
    if (source.length === 0) {
      // Derive serial records directly from intake GRN items if service is unseeded
      const derived: SerialNumberRecord[] = [];
      flatStockItems.forEach((item) => {
        item.serialNumbers?.forEach((sn, idx) => {
          derived.push({
            id: `${item.keyId}-sn-${idx}`,
            serialNumber: sn,
            productId: item.productId,
            productName: item.productName,
            sku: item.sku,
            grnId: item.grnId,
            grnNumber: item.grnNumber,
            status: item.primaryStatus === 'REJECTED' ? 'DAMAGED' : 'IN_STOCK',
            receivedDate: item.grnDate,
            locationId: item.warehouseId,
            locationName: 'Main Warehouse',
            binLocation: 'Main Warehouse',
            barcode: item.unitRecords?.[idx]?.unitBarcode || sn,
          });
        });
      });
      source = derived;
    }

    return source;
  }, [serials, flatStockItems]);

  // Operational KPIs backed by real PostgreSQL StockBalance (authoritative source of truth)
  const kpis = useMemo(() => {
    let totalAvailableUnits = 0;
    let totalReservedUnits = 0;
    let totalDispatchedUnits = 0;
    let totalDeliveredUnits = 0;
    let totalDamagedUnits = 0;
    let totalStockValue = 0;

    if (stockBalances.length > 0) {
      for (const b of stockBalances) {
        const avail = b.stages?.available ?? 0;
        totalAvailableUnits += avail;
        totalReservedUnits += b.stages?.reserved ?? 0;
        totalDispatchedUnits += b.stages?.dispatch ?? 0;
        totalDeliveredUnits += b.stages?.delivered ?? 0;
        totalDamagedUnits += b.stages?.damaged ?? 0;
        totalStockValue += avail * (b.costPrice ?? 0);
      }
    } else {
      flatStockItems.forEach((item) => {
        totalAvailableUnits += item.availableQuantity;
        totalReservedUnits += item.reservedQuantity;
        totalDispatchedUnits += item.dispatchedQuantity;
        totalDeliveredUnits += item.deliveredQuantity;
        totalDamagedUnits += item.damagedQuantity;
        totalStockValue += item.lineValue;
      });
    }

    let totalBarcodes = 0;
    let confirmedBarcodes = 0;
    let serializedUnitsCount = 0;
    flatStockItems.forEach((item) => {
      totalBarcodes += item.barcodesCount;
      if (item.barcodesConfirmed) {
        confirmedBarcodes += item.barcodesCount;
      }
      if (item.serialNumbers && item.serialNumbers.length > 0) {
        serializedUnitsCount += item.serialNumbers.length;
      }
    });

    const pendingGRNs = (grns || []).filter(
      (g) => g.status === 'SUBMITTED' || g.status === 'DRAFT' || g.status === 'PENDING_STOCK_MANAGER_APPROVAL'
    ).length;
    const approvedGRNs = (grns || []).filter((g) => g.status === 'APPROVED' || g.status === 'PRICED').length;

    return {
      totalAcceptedUnits: totalAvailableUnits,
      totalAvailableUnits,
      totalReservedUnits,
      totalDispatchedUnits,
      totalDeliveredUnits,
      totalDamagedUnits,
      totalStockValue,
      totalBarcodes,
      confirmedBarcodes,
      serializedUnitsCount,
      pendingGRNs,
      approvedGRNs,
    };
  }, [stockBalances, flatStockItems, grns]);

  const damagedItemsList = useMemo(() => {
    return flatStockItems.filter((i) => i.damagedQuantity > 0);
  }, [flatStockItems]);

  if (grnsLoading) {
    return (
      <div className="p-6 space-y-6">
        <Skeleton className="h-10 w-96" />
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <Skeleton key={i} className="h-28 w-full rounded-xl" />
          ))}
        </div>
        <Skeleton className="h-96 w-full rounded-xl" />
      </div>
    );
  }

  const totalTrackedUnits =
    (kpis.totalAvailableUnits +
      kpis.totalReservedUnits +
      kpis.totalDispatchedUnits +
      kpis.totalDeliveredUnits +
      kpis.totalDamagedUnits) || 1;

  return (
    <div className="w-full space-y-6">
      {/* ── Standardized Page Header ── */}
      <PageHeader
        title="Inventory"
        subtitle="Stock quantities, receiving activity, and physical unit records."
        badge={
          <div className="flex items-center gap-1.5 flex-wrap">
            <Badge variant="outline" className="bg-white text-slate-600 font-mono text-[11px] gap-1">
              <Warehouse className="h-3 w-3" />
              Main warehouse
            </Badge>
          </div>
        }
        actions={
          <Button
            onClick={() => navigate('/inventory/grn/new')}
            className="bg-primary hover:bg-primary-hover text-primary-foreground text-xs font-semibold gap-1.5 shadow-xs h-9"
          >
            <PlusCircle className="h-4 w-4" />
            <span>New GRN</span>
          </Button>
        }
      />

{/* ── Top Operational KPI Metrics ── */}
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
        <StatCard
          title="Available Stock"
          value={kpis.totalAvailableUnits.toLocaleString()}
          icon={Package}
          variant="emerald"
          progress={{
            value: kpis.totalAvailableUnits,
            max: totalTrackedUnits,
            label: 'Available',
          }}
        />

        <StatCard
          title="Reserved Orders"
          value={kpis.totalReservedUnits.toLocaleString()}
          icon={Layers}
          variant="blue"
          progress={{
            value: kpis.totalReservedUnits,
            max: totalTrackedUnits,
            label: 'Allocated',
          }}
        />

        <StatCard
          title="Dispatched"
          value={kpis.totalDispatchedUnits.toLocaleString()}
          icon={Truck}
          variant="indigo"
          progress={{
            value: kpis.totalDispatchedUnits,
            max: totalTrackedUnits,
            label: 'Transit',
          }}
        />

        <StatCard
          title="Delivered"
          value={kpis.totalDeliveredUnits.toLocaleString()}
          icon={CheckCircle2}
          variant="teal"
          progress={{
            value: kpis.totalDeliveredUnits,
            max: totalTrackedUnits,
            label: 'Fulfilled',
          }}
        />

        <StatCard
          title="Damaged Stock"
          value={`${kpis.totalDamagedUnits.toLocaleString()} Units`}
          icon={AlertTriangle}
          variant="rose"
          progress={
            kpis.totalDamagedUnits > 0
              ? {
                  value: kpis.totalDamagedUnits,
                  max: totalTrackedUnits,
                  label: 'Quarantined',
                }
              : undefined
          }
        />

        <StatCard
          title="Valuation"
          value={formatCurrency(kpis.totalStockValue)}
          icon={DollarSign}
          variant="amber"
        />
      </div>

      {/* ── Navigation Tabs ── */}
      <div className="flex items-center justify-between border-b border-slate-200">
        <div className="flex items-center gap-2 overflow-x-auto w-full max-w-full no-scrollbar">
          <button
            type="button"
            onClick={() => setActiveTab('LEDGER')}
            className={cn(
              'pb-2.5 px-3 text-xs sm:text-sm font-bold border-b-2 transition-all flex items-center gap-1.5 whitespace-nowrap',
              activeTab === 'LEDGER'
                ? 'border-primary text-primary'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            )}
          >
            <Boxes className="h-4 w-4" />
            Product Stock ({stockBalancesQuery.data?.meta.total ?? 0})
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('GRN_LIST')}
            className={cn(
              'pb-2.5 px-3 text-xs sm:text-sm font-bold border-b-2 transition-all flex items-center gap-1.5 whitespace-nowrap',
              activeTab === 'GRN_LIST'
                ? 'border-primary text-primary'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            )}
          >
            <Warehouse className="h-4 w-4" />
            Inward GRN Shipments ({allGrns.length})
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('QUARANTINE')}
            className={cn(
              'pb-2.5 px-3 text-xs sm:text-sm font-bold border-b-2 transition-all flex items-center gap-1.5 whitespace-nowrap',
              activeTab === 'QUARANTINE'
                ? 'border-rose-600 text-rose-700'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            )}
          >
            <AlertTriangle className="h-4 w-4 text-rose-600" />
            Quarantine Bay ({kpis.totalDamagedUnits} Damaged Units)
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('SERIALS')}
            className={cn(
              'pb-2.5 px-3 text-xs sm:text-sm font-bold border-b-2 transition-all flex items-center gap-1.5 whitespace-nowrap',
              activeTab === 'SERIALS'
                ? 'border-primary text-primary'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            )}
          >
            <Hash className="h-4 w-4" />
            Serial Registry ({allSerials.length})
          </button>
        </div>
      </div>

      {/* ── TAB 1: Inward Stock Ledger Table ── */}
      {activeTab === 'LEDGER' && (
        <Card className="overflow-hidden border-slate-200 shadow-sm">
          <CardHeader className="flex flex-col gap-4 border-b border-slate-100 bg-white p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5">
            <div>
              <CardTitle className="flex items-center gap-2 text-base font-semibold text-slate-900">
                <Boxes className="h-4 w-4 text-primary" />
                Product stock
              </CardTitle>
              <p className="mt-1 text-xs text-slate-500">
                StockBalance quantities by stage. Select a product to view its batches, pricing, and unit identifiers.
              </p>
            </div>
            <div className="flex w-full items-center gap-3 sm:w-auto">
              <div className="relative w-full sm:w-72">
                <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                <Input
                  value={inventorySearchInput}
                  onChange={(event) => setInventorySearchInput(event.target.value)}
                  placeholder="Search product or SKU"
                  aria-label="Search inventory products"
                  className="h-9 bg-white pl-9 text-sm"
                />
              </div>
              <Badge variant="outline" className="shrink-0 bg-slate-50 font-mono text-xs text-slate-600">
                {inventoryLedgerQuery.data?.meta.total ?? 0} products
              </Badge>
            </div>
          </CardHeader>

          <CardContent className="p-0">
            {inventoryLedgerQuery.isPending && (
              <div className="space-y-2 p-4" aria-label="Loading inventory products">
                {[0, 1, 2, 3, 4].map((row) => <Skeleton key={row} className="h-12 w-full" />)}
              </div>
            )}

            {inventoryLedgerQuery.isError && (
              <div className="p-10 text-center">
                <p className="font-medium text-slate-900">Inventory could not be loaded.</p>
                <p className="mt-1 text-sm text-slate-500">{inventoryLedgerQuery.error.message}</p>
                <Button className="mt-4" variant="outline" onClick={() => void inventoryLedgerQuery.refetch()}>
                  Try again
                </Button>
              </div>
            )}

            {!inventoryLedgerQuery.isPending && !inventoryLedgerQuery.isError && inventoryLedgerQuery.data?.data.length === 0 && (
              <div className="p-12 text-center">
                <Package className="mx-auto mb-2 h-8 w-8 text-slate-300" />
                <p className="font-medium text-slate-800">No products found</p>
                <p className="mt-1 text-sm text-slate-500">
                  {inventorySearch ? 'Try a different product name or SKU.' : 'Products will appear here when they are added to the product master.'}
                </p>
              </div>
            )}

            {!inventoryLedgerQuery.isPending && inventoryLedgerQuery.data && inventoryLedgerQuery.data.data.length > 0 && (
              <>
                <Table className="min-w-[900px]">
                  <TableHeader>
                    <TableRow>
                      <TableHead className="min-w-[240px]">Product</TableHead>
                      <TableHead className="text-right text-emerald-700">Available</TableHead>
                      <TableHead className="text-right text-blue-700">Reserved</TableHead>
                      <TableHead className="text-right text-indigo-700">Dispatch</TableHead>
                      <TableHead className="text-right text-cyan-700">Delivered</TableHead>
                      <TableHead className="text-right">Sold</TableHead>
                      <TableHead className="text-right text-rose-700">Damaged</TableHead>
                      <TableHead className="text-right">Scrap off</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {inventoryLedgerQuery.data.data.map((item) => (
                      <TableRow key={item.productId} className="h-14">
                        <TableCell>
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedProduct(item);
                              setIsProductDetailsOpen(true);
                            }}
                            className="group flex w-full items-center justify-between gap-3 rounded-md text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                            aria-label={'View details for ' + item.name}
                          >
                            <span className="min-w-0">
                              <span className="block truncate font-semibold text-slate-900 group-hover:text-primary">{item.name}</span>
                              <span className="mt-0.5 block font-mono text-xs text-slate-500">{item.sku}</span>
                            </span>
                            <ArrowRight className="h-4 w-4 shrink-0 text-slate-300 transition-colors group-hover:text-primary" />
                          </button>
                        </TableCell>
                        {[
                          ['available', item.stages.available, 'text-emerald-700 font-semibold'],
                          ['reserved', item.stages.reserved, 'text-blue-700'],
                          ['dispatch', item.stages.dispatch, 'text-indigo-700'],
                          ['delivered', item.stages.delivered, 'text-cyan-700'],
                          ['sold', item.stages.sold, 'text-slate-700'],
                          ['damaged', item.stages.damaged, 'text-rose-700'],
                          ['scrapOff', item.stages.scrapOff, 'text-slate-500'],
                        ].map(([stage, quantity, style]) => (
                          <TableCell key={String(stage)} className={cn('text-right font-mono tabular-nums', String(style))}>
                            {Number(quantity).toLocaleString()}
                          </TableCell>
                        ))}
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
                <div className="border-t border-slate-100 px-4 py-3 sm:px-5">
                  <PaginationControls
                    currentPage={inventoryLedgerQuery.data.meta.page}
                    totalItems={inventoryLedgerQuery.data.meta.total}
                    pageSize={inventoryPageSize}
                    onPageChange={setInventoryPage}
                    onPageSizeChange={(size) => {
                      setInventoryPageSize(size);
                      setInventoryPage(1);
                    }}
                    pageSizeOptions={[10, 25, 50, 100]}
                    label="products"
                  />
                </div>
              </>
            )}
          </CardContent>
        </Card>
      )}
      {/* ── TAB 2: Inward GRN Shipments ── */}
      {activeTab === 'GRN_LIST' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {allGrns.map((grn) => {
              const itemsCount = grn.items?.length || 0;
              const totalUnits =
                grn.items?.reduce(
                  (acc: number, item: any) =>
                    acc + ((item.receivedQuantity || 0) - (item.damagedQuantity || 0)),
                  0
                ) || 0;
              const damagedCount =
                grn.items?.reduce(
                  (acc: number, item: any) => acc + (item.damagedQuantity || 0),
                  0
                ) || 0;
              const totalVal =
                grn.items?.reduce(
                  (acc: number, item: any) =>
                    acc + (item.unitCostSnapshot || item.unitCost || 0) * (item.receivedQuantity - (item.damagedQuantity || 0)),
                  0
                ) || grn.totalValue || 0;

              return (
                <Card key={grn.id} className="border-slate-200 shadow-2xs hover:shadow-sm transition-all bg-white flex flex-col justify-between">
                  <CardHeader className="p-4 pb-2 border-b border-slate-100 flex flex-row items-center justify-between">
                    <div>
                      <span className="font-mono font-bold text-sm text-slate-900 block">
                        {grn.grnNumber || grn.id}
                      </span>
                      <p className="text-xs text-slate-500 truncate max-w-[180px]">{grn.supplierName}</p>
                    </div>
                    <InventoryStatusBadge status={grn.status} />
                  </CardHeader>

                  <CardContent className="p-4 space-y-3 flex-1 text-xs">
                    <div className="grid grid-cols-2 gap-2 text-slate-600">
                      <div>
                        <span className="text-[10px] text-slate-400 uppercase font-semibold block">Accepted Units</span>
                        <span className="font-mono font-bold text-sm text-slate-900">{totalUnits} units</span>
                      </div>
                      <div>
                        <span className="text-[10px] text-slate-400 uppercase font-semibold block">Intake Value</span>
                        <span className="font-mono font-bold text-sm text-slate-900">{formatCurrency(totalVal)}</span>
                      </div>
                      <div>
                        <span className="text-[10px] text-slate-400 uppercase font-semibold block">Product Lines</span>
                        <span className="font-mono text-slate-700">{itemsCount} SKU lines</span>
                      </div>
                      <div>
                        <span className="text-[10px] text-slate-400 uppercase font-semibold block">Quarantine</span>
                        {damagedCount > 0 ? (
                          <span className="font-mono text-rose-600 font-bold">{damagedCount} damaged</span>
                        ) : (
                          <span className="font-mono text-emerald-600">0 damaged</span>
                        )}
                      </div>
                    </div>

                    <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-[11px]">
                      <span className="text-slate-400 font-mono">
                        Date: {formatDate(grn.receivedDate || grn.createdAt)}
                      </span>
                      {grn.barcodesConfirmed ? (
                        <span className="text-emerald-700 font-semibold flex items-center gap-1">
                          <CheckCircle2 className="h-3 w-3" /> Barcodes Affixed
                        </span>
                      ) : (
                        <span className="text-amber-700 font-semibold flex items-center gap-1">
                          <Clock className="h-3 w-3" /> Stickers Pending
                        </span>
                      )}
                    </div>
                  </CardContent>

                  <div className="p-3 border-t border-slate-100 bg-slate-50/60 flex items-center justify-between gap-2">
                    <Link to={`/inventory/grn/${grn.id}`} className="flex-1">
                      <Button variant="outline" size="sm" className="w-full text-xs h-7 font-semibold">
                        View Intake Details
                      </Button>
                    </Link>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => {
                        setModalItems(grn.items || []);
                        setModalGrnNumber(grn.grnNumber || grn.id);
                        setModalSupplierName(grn.supplierName || 'Supplier');
                        setModalProductId('ALL');
                        setIsBarcodeModalOpen(true);
                      }}
                      className="text-xs h-7 gap-1 font-mono text-primary"
                    >
                      <Barcode className="h-3 w-3" />
                      Barcodes
                    </Button>
                  </div>
                </Card>
              );
            })}
          </div>
        </div>
      )}

      {/* ── TAB 3: Quarantine Bay (Damaged Stock from GRN) ── */}
      {activeTab === 'QUARANTINE' && (
        <Card className="border-rose-200 shadow-sm overflow-hidden bg-white">
          <CardHeader className="p-4 sm:p-5 border-b border-rose-100 bg-rose-50/40 flex flex-row items-center justify-between">
            <div>
              <CardTitle className="text-base font-bold text-rose-950 flex items-center gap-2">
                <AlertTriangle className="h-4 w-4 text-rose-600" />
                Physical Quarantine Bay Q-01 — Damaged Goods Log
              </CardTitle>
              <p className="text-xs text-rose-700 mt-0.5">
                Damaged items flagged during GRN physical count. Segregated from main distribution stock awaiting supplier replacement or credit note.
              </p>
            </div>
            <Badge className="bg-rose-600 text-white font-mono text-xs">
              {kpis.totalDamagedUnits} Quarantined Units
            </Badge>
          </CardHeader>

          <CardContent className="p-0">
            {damagedItemsList.length === 0 ? (
              <div className="p-12 text-center text-slate-400 text-xs">
                <CheckCircle2 className="h-8 w-8 mx-auto mb-2 text-emerald-500" />
                No damaged stock recorded. All received shipments are in good, saleable condition.
              </div>
            ) : (
              <div className="overflow-x-auto [scrollbar-width:thin]">
                <Table className="text-xs min-w-[1000px]">
                  <TableHeader className="bg-slate-100/70 border-b border-slate-200">
                  <TableRow>
                    <TableHead>Product Name</TableHead>
                    <TableHead>SKU</TableHead>
                    <TableHead>Source GRN</TableHead>
                    <TableHead>Supplier</TableHead>
                    <TableHead className="text-right text-rose-600 font-bold">Damaged Qty</TableHead>
                    <TableHead className="text-right">Unit Landed Cost</TableHead>
                    <TableHead className="text-right text-rose-700 font-bold">Quarantined Value</TableHead>
                    {role !== 'STOCK_KEEPER' && role !== 'STOCK_MANAGER' && (
                      <TableHead className="text-center">Quarantine Location</TableHead>
                    )}
                    <TableHead className="text-right">Action</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody className="divide-y divide-slate-100">
                  {damagedItemsList.map((item) => (
                    <TableRow key={item.keyId} className="hover:bg-rose-50/30">
                      <TableCell className="font-bold text-slate-900">{item.productName}</TableCell>
                      <TableCell className="font-mono text-slate-600">{item.sku}</TableCell>
                      <TableCell className="font-mono font-bold text-primary">
                        <Link to={`/inventory/grn/${item.grnId}`} className="hover:underline">
                          {item.grnNumber}
                        </Link>
                      </TableCell>
                      <TableCell className="text-slate-700">{item.supplierName}</TableCell>
                      <TableCell className="text-right font-mono font-bold text-rose-600">
                        {item.damagedQuantity} units
                      </TableCell>
                      <TableCell className="text-right font-mono text-slate-600">
                        {formatCurrency(item.unitCost)}
                      </TableCell>
                      <TableCell className="text-right font-mono font-bold text-rose-700">
                        {formatCurrency(item.damagedQuantity * item.unitCost)}
                      </TableCell>
                      {role !== 'STOCK_KEEPER' && role !== 'STOCK_MANAGER' && (
                        <TableCell className="text-center">
                          <Badge variant="outline" className="border-rose-300 text-rose-800 bg-rose-50 font-mono text-[10.5px]">
                            Quarantine Bay Q-01
                          </Badge>
                        </TableCell>
                      )}
                      <TableCell className="text-right">
                        <Link to={`/inventory/grn/${item.grnId}`}>
                          <Button variant="outline" size="sm" className="h-7 text-xs border-rose-300 text-rose-800 hover:bg-rose-100">
                            View GRN
                          </Button>
                        </Link>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
            )}
          </CardContent>
        </Card>
      )}

      {/* ── TAB 4: Serial Numbers Registry ── */}
      {activeTab === 'SERIALS' && (
        <Card className="border-slate-200 shadow-sm overflow-hidden bg-white">
          <CardHeader className="p-4 sm:p-5 border-b border-slate-100 flex flex-row items-center justify-between bg-slate-50/50">
            <div>
              <CardTitle className="text-base font-bold text-slate-900 flex items-center gap-2">
                <Hash className="h-4 w-4 text-indigo-600" />
                Physical Unit Serial Numbers Registry
              </CardTitle>

            </div>
          </CardHeader>

          <CardContent className="p-0">
            <div className="overflow-x-auto [scrollbar-width:thin]">
              <Table className="text-xs min-w-[950px]">
                <TableHeader className="bg-slate-100/70 border-b border-slate-200">
                  <TableRow>
                    <TableHead className="min-w-[140px]">Serial Number</TableHead>
                    <TableHead className="min-w-[200px]">Product Name</TableHead>
                    <TableHead className="min-w-[120px]">SKU</TableHead>
                    <TableHead className="min-w-[130px]">Inward GRN</TableHead>
                    {role !== 'STOCK_KEEPER' && role !== 'STOCK_MANAGER' && (
                      <TableHead className="min-w-[120px]">Bin Location</TableHead>
                    )}
                    <TableHead className="text-center min-w-[120px]">{role === 'STOCK_KEEPER' || role === 'STOCK_MANAGER' ? 'Status' : 'Warehouse Status'}</TableHead>
                    <TableHead className="text-right min-w-[110px]">Received Date</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody className="divide-y divide-slate-100 font-mono">
                  {allSerials.map((sn) => (
                    <TableRow key={sn.id} className="hover:bg-slate-50">
                      <TableCell className="font-bold text-indigo-800">{sn.serialNumber}</TableCell>
                      <TableCell className="font-sans font-medium text-slate-900">{sn.productName}</TableCell>
                      <TableCell className="text-slate-500">{sn.sku}</TableCell>
                      <TableCell className="font-bold text-primary">
                        {sn.grnNumber ? (
                          <Link to={`/inventory/grn/${sn.grnId || sn.grnNumber}`} className="hover:underline">
                            {sn.grnNumber}
                          </Link>
                        ) : (
                          '—'
                        )}
                      </TableCell>
                      {role !== 'STOCK_KEEPER' && role !== 'STOCK_MANAGER' && (
                        <TableCell className="text-slate-600">{sn.binLocation || 'Warehouse Shelf'}</TableCell>
                      )}
                      <TableCell className="text-center">
                        <Badge
                          className={cn(
                            'text-[10px] font-sans',
                            sn.status === 'IN_STOCK' && 'bg-emerald-100 text-emerald-800 border-0',
                            sn.status === 'ALLOCATED' && 'bg-blue-100 text-blue-800 border-0',
                            sn.status === 'DISPATCHED' && 'bg-slate-100 text-slate-700 border-0',
                            sn.status === 'DAMAGED' && 'bg-rose-100 text-rose-800 border-0'
                          )}
                        >
                          {sn.status.replace('_', ' ')}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-right text-slate-500 font-sans">
                        {formatDate(sn.receivedDate)}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </CardContent>
        </Card>
      )}

      <InventoryProductDetailsDrawer
        product={selectedProduct}
        open={isProductDetailsOpen}
        onOpenChange={setIsProductDetailsOpen}
      />

      {/* ── Studio Modal for Barcode Stickers ── */}
      {isBarcodeModalOpen && (
        <UnitBarcodeModal
          isOpen={isBarcodeModalOpen}
          onClose={() => setIsBarcodeModalOpen(false)}
          items={modalItems}
          grnNumber={modalGrnNumber}
          supplierName={modalSupplierName}
          warehouseId="WH-MAIN"
          initialProductId={modalProductId}
          onConfirmLabeled={() => {
            setIsBarcodeModalOpen(false);
          }}
        />
      )}
    </div>
  );
}
