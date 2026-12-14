import React, { useState, useMemo } from 'react';
import { Link } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { useDebounce } from '../../hooks/useDebounce';
import {
  inventoryQueryKeys,
  useDamagedStock,
  useDamagedUnits,
  useRecoverDamagedStock,
  useReturnDamagedToSupplier,
  useScrapOffDamagedStock,
  useScrapOffUnits,
  usePendingSupplierReturns,
} from '../../api/inventory/inventory.hooks';
import type { DamagedPhysicalUnitItem } from '../../api/inventory/inventory.types';
import { extractErrorMessage } from '../../api/client';
import { StockBalance } from '../../types/inventory';
import { formatCurrency, formatDate } from '../../utils/formatters';
import { Card, CardHeader, CardTitle, CardContent } from '../../components/ui/card';
import { Button } from '../../components/ui/button';
import { Input } from '../../components/ui/input';
import { Badge } from '../../components/ui/badge';
import { PageHeader } from '../../components/common/PageHeader';
import { PaginationControls } from '../../components/common/PaginationControls';
import {
  Dialog,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '../../components/ui/dialog';
import {
  AlertTriangle,
  RotateCcw,
  Trash2,
  Undo2,
  Search,
  Building2,
  Package,
  Wrench,
  CheckCircle2,
  ArrowRight,
  ShieldAlert,
  Boxes,
  Layers,
  Barcode,
  ChevronDown,
  ChevronUp,
  X,
} from 'lucide-react';
import { toast } from 'sonner';
import { cn } from '../../utils/cn';

function needsFinanceValuation(unit: DamagedPhysicalUnitItem) {
  return unit.status !== 'WARRANTY_CLAIMED' && unit.quarantineCost == null;
}

function DamagedBarcodeSelectorPanel({
  productId,
  productName,
  selectedBarcodes,
  onToggleBarcode,
  onSelectMany,
  onClearProduct,
  initialSearch,
}: {
  productId: string;
  productName: string;
  selectedBarcodes: string[];
  onToggleBarcode: (unit: DamagedPhysicalUnitItem) => void;
  onSelectMany: (units: DamagedPhysicalUnitItem[]) => void;
  onClearProduct: () => void;
  initialSearch?: string;
}) {
  const [unitSearch, setUnitSearch] = useState(initialSearch || '');
  const debouncedUnitSearch = useDebounce(unitSearch, 250);
  const [unitPage, setUnitPage] = useState(1);

  const unitsQuery = useDamagedUnits(
    productId,
    {
      page: unitPage,
      pageSize: 24,
      search: debouncedUnitSearch || undefined,
    },
    true,
  );

  const units: DamagedPhysicalUnitItem[] = unitsQuery.data?.data ?? [];
  const selectableUnits = units.filter((unit) => !needsFinanceValuation(unit));
  const meta = unitsQuery.data?.meta;
  const selectedSet = useMemo(() => new Set(selectedBarcodes), [selectedBarcodes]);

  return (
    <div className="p-3.5 bg-slate-50/90 border-t border-slate-200 space-y-3">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div className="flex items-center gap-2 flex-wrap">
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-800">
            <Barcode className="h-3.5 w-3.5 text-rose-600" />
            Damaged Unit Barcodes — {productName}
          </span>
          <Badge variant="outline" className="text-[10px] bg-white font-mono">
            {meta?.total ?? units.length} damaged unit(s)
          </Badge>
          {selectedBarcodes.length > 0 && (
            <Badge className="bg-indigo-600 text-white text-[10px] font-mono">
              {selectedBarcodes.length} selected
            </Badge>
          )}
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <div className="relative w-56">
            <Search className="absolute left-2.5 top-2 h-3.5 w-3.5 text-slate-400" />
            <Input
              value={unitSearch}
              onChange={(e) => {
                setUnitSearch(e.target.value);
                setUnitPage(1);
              }}
              placeholder="Filter barcode or serial..."
              className="h-7 pl-8 text-[11px] bg-white font-mono"
            />
          </div>
          {selectableUnits.length > 0 && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => onSelectMany(selectableUnits)}
              className="h-7 px-2 text-[11px] bg-white"
            >
              Select Eligible Units ({selectableUnits.length})
            </Button>
          )}
          {selectedBarcodes.length > 0 && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={onClearProduct}
              className="h-7 px-2 text-[11px] text-slate-600"
            >
              Clear
            </Button>
          )}
        </div>
      </div>

      {unitsQuery.isLoading ? (
        <div className="py-4 text-center text-xs text-slate-500">Loading damaged unit barcodes...</div>
      ) : units.length === 0 ? (
        <div className="py-4 text-center text-xs text-slate-500 bg-white rounded-lg border border-dashed border-slate-200">
          No damaged unit barcodes match your filter.
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-2">
          {units.map((u) => {
            const checked = selectedSet.has(u.barcode);
            const blocked = needsFinanceValuation(u);
            return (
              <label
                key={u.id}
                className={cn(
                  'flex items-center gap-2 p-2 rounded-lg border text-xs cursor-pointer transition-colors select-none',
                  checked
                    ? 'bg-indigo-50/80 border-indigo-400 ring-1 ring-indigo-300'
                    : 'bg-white border-slate-200 hover:border-slate-300',
                  blocked && !checked && 'cursor-not-allowed',
                )}
              >
                <input
                  type="checkbox"
                  checked={checked}
                  disabled={blocked && !checked}
                  onChange={() => onToggleBarcode(u)}
                  className="h-3.5 w-3.5 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                />
                <div className="min-w-0 flex-1">
                  <div className="font-mono font-bold text-[11px] text-slate-900 truncate">
                    {u.barcode}
                  </div>
                  {u.status === 'WARRANTY_CLAIMED' ? (
                    <span className="text-[10px] text-amber-700">Expensed via 5030</span>
                  ) : (
                    blocked && (
                      <span className="text-xs text-amber-700">On hold — Finance needs to confirm this barcode’s damaged-stock value.</span>
                    )
                  )}
                  {u.returnSupplier && (
                    <div className="text-[11px] text-slate-600">{u.returnSupplier.name}</div>
                  )}
                  {u.serialNumber && (
                    <div className="font-mono text-[10px] text-slate-500 truncate">
                      SN: {u.serialNumber}
                    </div>
                  )}
                </div>
                <Badge
                  variant="outline"
                  className={
                    u.status === 'WARRANTY_CLAIMED'
                      ? 'text-[9px] px-1 py-0 bg-amber-50 text-amber-700 border-amber-200 shrink-0'
                      : 'text-[9px] px-1 py-0 bg-rose-50 text-rose-700 border-rose-200 shrink-0'
                  }
                >
                  {u.status === 'WARRANTY_CLAIMED' ? 'WARRANTY' : 'DAMAGED'}
                </Badge>
              </label>
            );
          })}
        </div>
      )}

      {meta && meta.totalPages > 1 && (
        <div className="pt-1">
          <PaginationControls
            currentPage={meta.page}
            totalItems={meta.total}
            pageSize={meta.pageSize}
            onPageChange={setUnitPage}
            pageSizeOptions={[24]}
            label="barcodes"
          />
        </div>
      )}
    </div>
  );
}

function ScrapOffBarcodePanel({ productId, productName }: { productId: string; productName: string }) {
  const [unitPage, setUnitPage] = useState(1);
  const unitsQuery = useScrapOffUnits(productId, { page: unitPage, pageSize: 24 }, true);
  const units = unitsQuery.data?.data ?? [];
  const meta = unitsQuery.data?.meta;

  return (
    <div className="p-3.5 bg-slate-50/90 border-t border-slate-200 space-y-3">
      <div className="flex items-center gap-2 flex-wrap">
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-800">
          <Barcode className="h-3.5 w-3.5 text-slate-600" />
          Scrap Off Unit Barcodes — {productName}
        </span>
        <Badge variant="outline" className="text-[10px] bg-white font-mono">
          {meta?.total ?? units.length} scrapped unit(s)
        </Badge>
      </div>
      {unitsQuery.isLoading ? (
        <div className="py-4 text-center text-xs text-slate-500">Loading scrap-off barcodes...</div>
      ) : units.length === 0 ? (
        <div className="py-4 text-center text-xs text-slate-500 bg-white rounded-lg border border-dashed border-slate-200">
          No scrap-off units found.
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-2">
          {units.map((unit) => (
            <div key={unit.id} className="p-2 rounded-lg border border-slate-200 bg-white">
              <div className="font-mono font-bold text-[11px] text-slate-900">{unit.barcode}</div>
              {unit.serialNumber && <div className="font-mono text-[10px] text-slate-500">SN: {unit.serialNumber}</div>}
              <Badge variant="outline" className="mt-1 text-[9px] px-1 py-0 bg-slate-50 text-slate-700 border-slate-200">SCRAP OFF</Badge>
            </div>
          ))}
        </div>
      )}
      {meta && meta.totalPages > 1 && (
        <PaginationControls
          currentPage={meta.page}
          totalItems={meta.total}
          pageSize={meta.pageSize}
          onPageChange={setUnitPage}
          pageSizeOptions={[24]}
          label="scrap-off barcodes"
        />
      )}
    </div>
  );
}

export function DamagedStockPage() {
  const queryClient = useQueryClient();
  // Pagination & Search
  const [searchQuery, setSearchQuery] = useState('');
  const debouncedSearch = useDebounce(searchQuery, 300);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);
  const [supplierReturnPage, setSupplierReturnPage] = useState(1);

  const damagedQuery = useDamagedStock({
    page,
    pageSize,
    search: debouncedSearch || undefined,
  });
  const supplierReturnsQuery = usePendingSupplierReturns({ page: supplierReturnPage, pageSize: 20 });
  const recoverMutation = useRecoverDamagedStock();
  const scrapMutation = useScrapOffDamagedStock();
  const returnToSupplierMutation = useReturnDamagedToSupplier();

  const loading = damagedQuery.isLoading;

  // Barcode selection & expanded rows per product
  const [expandedProducts, setExpandedProducts] = useState<Record<string, boolean>>({});
  const [expandedScrapProducts, setExpandedScrapProducts] = useState<Record<string, boolean>>({});
  const [selectedUnitsByProduct, setSelectedUnitsByProduct] = useState<Record<string, DamagedPhysicalUnitItem[]>>({});
  const [actionUnits, setActionUnits] = useState<DamagedPhysicalUnitItem[]>([]);
  const actionBarcodes = actionUnits.map((unit) => unit.barcode);

  const toggleExpandedProduct = (productId: string) => {
    setExpandedProducts((prev) => ({ ...prev, [productId]: !prev[productId] }));
  };

  const toggleBarcodeForProduct = (productId: string, unit: DamagedPhysicalUnitItem) => {
    setSelectedUnitsByProduct((prev) => {
      const selected = prev[productId] || [];
      return {
        ...prev,
        [productId]: selected.some(({ barcode }) => barcode === unit.barcode)
          ? selected.filter(({ barcode }) => barcode !== unit.barcode)
          : [...selected, unit],
      };
    });
  };

  const selectManyBarcodesForProduct = (productId: string, units: DamagedPhysicalUnitItem[]) => {
    setSelectedUnitsByProduct((prev) => ({
      ...prev,
      [productId]: [...new Map([...(prev[productId] || []), ...units].map((unit) => [unit.barcode, unit])).values()],
    }));
  };

  const clearBarcodesForProduct = (productId: string) => {
    setSelectedUnitsByProduct((prev) => ({ ...prev, [productId]: [] }));
  };

  // Modal States
  const [returnModalOpen, setReturnModalOpen] = useState(false);
  const [scrapModalOpen, setScrapModalOpen] = useState(false);
  const [repairModalOpen, setRepairModalOpen] = useState(false);

  // Active item for modal action
  const [activeItem, setActiveItem] = useState<{
    balance: StockBalance;
    product: any;
    effectiveDamagedQty: number;
    unitCost: number;
    totalValuation: number;
    key: string;
  } | null>(null);

  // Modal Form Inputs
  const [actionReason, setActionReason] = useState<string>('');
  const [processing, setProcessing] = useState(false);
  const returnSupplier = actionUnits[0]?.returnSupplier;
  const returnHold = actionUnits.some((unit) => unit.status !== 'DAMAGED' || unit.quarantineCost == null)
    ? 'Supplier returns require damaged barcodes with a recorded Finance valuation. Remove any ineligible barcodes.'
    : actionUnits.some((unit) => !unit.returnSupplier)
      ? 'An active supplier could not be verified from the original goods receipt for every barcode. Remove the affected barcodes or check the receipt.'
      : actionUnits.some((unit) => unit.returnSupplier?.id !== returnSupplier?.id)
        ? 'These barcodes came from different suppliers. Record one return per supplier.'
        : null;

  const loadData = () => {
    setSelectedUnitsByProduct({});
    void queryClient.invalidateQueries({ queryKey: inventoryQueryKeys.damaged() });
    void supplierReturnsQuery.refetch();
  };

  // Map backend damaged stock items to view model
  const damagedItems = useMemo(() => {
    const rows = damagedQuery.data?.data ?? [];
    return rows
      .filter((r) => r.damagedQuantity > 0 || r.scrapOffQuantity > 0)
      .map((r) => {
        const unitCost = r.costPrice ?? 0;
        const effectiveDamagedQty = r.damagedQuantity;
        const totalValuation = effectiveDamagedQty * unitCost;
        const key = `${r.productId}-WH-MAIN`;
        return {
          balance: {
            id: key,
            productId: r.productId,
            locationId: 'MAIN WAREHOUSE',
            locationType: 'WAREHOUSE' as const,
            availableQuantity: 0,
            reservedQuantity: 0,
            damagedQuantity: r.damagedQuantity,
            lastUpdated: r.updatedAt ?? '',
          } as StockBalance,
          product: {
            id: r.productId,
            name: r.name,
            sku: r.sku,
            categoryName: r.category || 'General',
            pricing: { costPrice: unitCost, retailPrice: 0, wholesalePrice: 0 },
          },
          unitCost,
          totalValuation,
          effectiveDamagedQty,
          scrapOffQuantity: r.scrapOffQuantity,
          key,
        };
      });
  }, [damagedQuery.data]);

  const filteredDamagedItems = damagedItems;

  // Overall KPIs calculated from effective in-session damaged quantity
  const totalDamagedUnits = useMemo(() => {
    return damagedItems.reduce((sum, item) => sum + item.effectiveDamagedQty, 0);
  }, [damagedItems]);

  const totalDamagedValuation = useMemo(() => {
    return damagedItems.reduce((sum, item) => sum + item.totalValuation, 0);
  }, [damagedItems]);

  const pendingSupplierReturns = supplierReturnsQuery.data?.data ?? [];
  const pendingSupplierReturnCount = supplierReturnsQuery.data?.meta.total ?? 0;

  const ensureBarcodesSelected = (item: (typeof damagedItems)[0]) => {
    const selected = selectedUnitsByProduct[item.product.id] || [];
    if (selected.length === 0) {
      setExpandedProducts((prev) => ({ ...prev, [item.product.id]: true }));
      toast.info(`Select eligible barcodes for ${item.product.name}. Barcodes awaiting Finance valuation are on hold.`);
      return null;
    }
    return selected;
  };

  // Open Return to Supplier Modal
  const handleOpenReturnModal = (item: (typeof damagedItems)[0]) => {
    const selected = ensureBarcodesSelected(item);
    if (!selected) return;
    setActiveItem(item);
    setActionUnits(selected);
    setActionReason('');
    setReturnModalOpen(true);
  };

  // Open Scrap / Write-Off Modal
  const handleOpenScrapModal = (item: (typeof damagedItems)[0]) => {
    const selected = ensureBarcodesSelected(item);
    if (!selected) return;
    setActiveItem(item);
    setActionUnits(selected);
    setActionReason('');
    setScrapModalOpen(true);
  };

  // Open Repair & Restore Modal
  const handleOpenRepairModal = (item: (typeof damagedItems)[0]) => {
    const selected = ensureBarcodesSelected(item);
    if (!selected) return;
    setActiveItem(item);
    setActionUnits(selected);
    setActionReason('');
    setRepairModalOpen(true);
  };

  // 1. Submit Return to Supplier (Barcode-Level)
  const handleSubmitReturn = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeItem || !returnSupplier || returnHold || !actionReason.trim()) return;
    try {
      setProcessing(true);
      const supplierReturn = await returnToSupplierMutation.mutateAsync({
        productId: activeItem.product.id,
        supplierId: returnSupplier.id,
        unitBarcodes: actionBarcodes,
        reason: actionReason.trim(),
      });

      clearBarcodesForProduct(activeItem.product.id);
      toast.success(`Supplier debit note ${supplierReturn.debitNoteNumber} created for Finance review.`);
      setReturnModalOpen(false);
    } catch (err: unknown) {
      toast.error(extractErrorMessage(err) || 'Failed to return stock to supplier');
    } finally {
      setProcessing(false);
    }
  };

  // 2. Submit Scrap / Write-Off (Barcode-Level)
  const handleSubmitScrap = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeItem || actionBarcodes.length === 0) return;
    if (!actionReason.trim()) {
      toast.error('Scrap disposal justification note is mandatory');
      return;
    }

    try {
      setProcessing(true);
      await scrapMutation.mutateAsync({
        productId: activeItem.product.id,
        quantity: actionBarcodes.length,
        unitBarcodes: actionBarcodes,
        reason: actionReason.trim(),
      });

      clearBarcodesForProduct(activeItem.product.id);
      toast.success(
        `Written off ${actionBarcodes.length} damaged unit barcode(s) of ${activeItem.product.name} to scrap.`
      );
      setScrapModalOpen(false);
    } catch (err: unknown) {
      toast.error(extractErrorMessage(err) || 'Failed to write off damaged stock');
    } finally {
      setProcessing(false);
    }
  };

  // 3. Submit Repair & Restore to Available Stock (Barcode-Level)
  const handleSubmitRepair = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeItem || actionBarcodes.length === 0) return;

    try {
      setProcessing(true);
      await recoverMutation.mutateAsync({
        productId: activeItem.product.id,
        quantity: actionBarcodes.length,
        unitBarcodes: actionBarcodes,
        notes: actionReason.trim() || 'Repaired and restored to available stock',
      });

      clearBarcodesForProduct(activeItem.product.id);
      toast.success(
        `Repaired and restored ${actionBarcodes.length} unit barcode(s) of ${activeItem.product.name} to available stock.`
      );
      setRepairModalOpen(false);
    } catch (err: unknown) {
      toast.error(extractErrorMessage(err) || 'Failed to restore damaged stock');
    } finally {
      setProcessing(false);
    }
  };

  return (
    <div className="w-full space-y-6">
      {/* Header */}
      <PageHeader
        title="Damaged Product & RMA Management"
        breadcrumbs={[
          { label: 'Inventory', href: '/inventory' },
          { label: 'Damaged Stock' },
        ]}
        actions={
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              loadData();
              toast.info('Damaged stock registry refreshed.');
            }}
            className="h-9 text-xs gap-1.5 cursor-pointer"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Refresh Registry
          </Button>
        }
      />

      {/* Inventory Navigation Tabs */}
      <div className="flex items-center gap-1 border-b border-slate-200 pb-2 text-xs font-medium">
        <Link
          to="/inventory"
          className="px-3 py-1.5 rounded-lg text-slate-600 hover:text-slate-900 hover:bg-slate-100 transition-colors"
        >
          Overview
        </Link>
        <Link
          to="/inventory/stock"
          className="px-3 py-1.5 rounded-lg text-slate-600 hover:text-slate-900 hover:bg-slate-100 transition-colors"
        >
          Stock Balances
        </Link>
        <Link
          to="/inventory/grn"
          className="px-3 py-1.5 rounded-lg text-slate-600 hover:text-slate-900 hover:bg-slate-100 transition-colors"
        >
          Goods Receipt (GRN)
        </Link>
        <Link
          to="/inventory/damaged-stock"
          className="px-3 py-1.5 rounded-lg bg-rose-50 text-rose-700 font-semibold border border-rose-200 shadow-2xs"
        >
          Damaged Stock &amp; RMA
        </Link>
      </div>

      {/* Metric Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card className="border-rose-200/80 bg-rose-50/40">
          <CardContent className="p-4 flex items-center justify-between">
            <div>
            <p className="text-xs font-semibold text-rose-700 uppercase tracking-wider">
                Damaged Units on This Page
              </p>
              <p className="text-2xl font-bold font-mono text-rose-900 mt-1">
                {totalDamagedUnits}
              </p>
              <p className="text-[11px] text-rose-600 mt-0.5">Single warehouse stock balance</p>
            </div>
            <div className="h-10 w-10 rounded-full bg-rose-100 flex items-center justify-center text-rose-600">
              <AlertTriangle className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>

        <Card className="border-amber-200/80 bg-amber-50/40">
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <p className="text-xs font-semibold text-amber-700 uppercase tracking-wider">
                Estimated Damaged Stock Value on This Page
              </p>
              <p className="text-2xl font-bold font-mono text-amber-900 mt-1">
                {formatCurrency(totalDamagedValuation)}
              </p>
              <p className="text-[11px] text-amber-600 mt-0.5">At standard inventory cost</p>
            </div>
            <div className="h-10 w-10 rounded-full bg-amber-100 flex items-center justify-center text-amber-600">
              <Boxes className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>

        <Card className="border-indigo-200/80 bg-indigo-50/40">
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <p className="text-xs font-semibold text-indigo-700 uppercase tracking-wider">
                Pending Supplier Returns
              </p>
              <p className="text-2xl font-bold font-mono text-indigo-900 mt-1">
                {pendingSupplierReturnCount}
              </p>
              <p className="text-[11px] text-indigo-600 mt-0.5">Awaiting finance review</p>
            </div>
            <div className="h-10 w-10 rounded-full bg-indigo-100 flex items-center justify-center text-indigo-600">
              <Undo2 className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>

        <Card className="border-slate-200 bg-white">
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
                Product Lines on This Page
              </p>
              <p className="text-2xl font-bold font-mono text-slate-800 mt-1">
                {damagedItems.length}
              </p>
              <p className="text-[11px] text-slate-500 mt-0.5">Requiring operational resolution</p>
            </div>
            <div className="h-10 w-10 rounded-full bg-slate-100 flex items-center justify-center text-slate-600">
              <Package className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Main Section: Search & Damaged Products Table */}
      <Card className="border-slate-200">
        <CardHeader className="pb-3 border-b border-slate-100">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <CardTitle className="text-base font-semibold text-slate-900 flex items-center gap-2">
              <span>Damaged Inventory Registry</span>
              <Badge variant="outline" className="text-xs bg-rose-50 text-rose-700 border-rose-200">
                {filteredDamagedItems.length} lines
              </Badge>
            </CardTitle>

            <div className="flex items-center gap-2">
              <div className="relative w-72">
                <Search className="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-slate-400" />
                <Input
                  placeholder="Search product, SKU, or unit barcode..."
                  value={searchQuery}
                  onChange={(e) => {
                    setSearchQuery(e.target.value);
                    setPage(1);
                  }}
                  className="pl-8 h-8 text-xs"
                />
              </div>
            </div>
          </div>
        </CardHeader>

        <CardContent className="p-0">
          {/* Mobile Card View (< md) */}
          <div className="block md:hidden divide-y divide-slate-100">
            {filteredDamagedItems.length === 0 ? (
              <div className="py-10 text-center text-slate-400 p-4">
                <CheckCircle2 className="h-8 w-8 text-emerald-500 mx-auto mb-2" />
                <p className="text-xs font-medium text-slate-600">No damaged stock found in quarantine.</p>
                <p className="text-[11px] text-slate-400 mt-0.5">All units are operational and available for sale.</p>
              </div>
            ) : (
              filteredDamagedItems.map((item) => (
                <div
                  key={`${item.balance.productId}-${item.balance.locationId}`}
                  className="p-4 space-y-3 bg-white hover:bg-slate-50/50 transition-colors"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="font-semibold text-sm text-slate-900 truncate">{item.product.name}</div>
                      <div className="flex items-center gap-2 mt-0.5">
                        <span className="font-mono text-xs text-slate-500 font-semibold">{item.product.sku}</span>
                        <span className="text-xs text-slate-300">·</span>
                        <Badge variant="outline" className="font-mono text-[10px] bg-slate-50 px-1 py-0">
                          {item.balance.locationId}
                        </Badge>
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <span className="text-[10px] text-slate-400 block font-medium uppercase">Damaged</span>
                      <span className="font-mono font-bold text-rose-700 text-base">
                        {item.effectiveDamagedQty} units
                      </span>
                      {item.scrapOffQuantity > 0 && (
                        <span className="text-[10px] text-slate-500 block">{item.scrapOffQuantity} in Scrap Off</span>
                      )}
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2 bg-slate-50 p-2.5 rounded-lg text-xs">
                    <div>
                      <span className="text-[10px] text-slate-400 block uppercase font-medium">Standard Unit Cost</span>
                      <span className="font-mono font-semibold text-slate-700">{formatCurrency(item.unitCost)}</span>
                    </div>
                    <div>
                      <span className="text-[10px] text-slate-400 block uppercase font-medium">Estimated Value</span>
                      <span className="font-mono font-bold text-rose-700">{formatCurrency(item.totalValuation)}</span>
                    </div>
                  </div>

                  {item.scrapOffQuantity > 0 && (
                    <>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => setExpandedScrapProducts((prev) => ({ ...prev, [item.product.id]: !prev[item.product.id] }))}
                        className="h-8 text-xs gap-1.5 border-slate-300 text-slate-700 w-full justify-between"
                      >
                        <span className="inline-flex items-center gap-1.5">
                          <Barcode className="h-3.5 w-3.5 text-slate-600" />
                          View Scrap Off Barcodes ({item.scrapOffQuantity})
                        </span>
                        {expandedScrapProducts[item.product.id] ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
                      </Button>
                      {expandedScrapProducts[item.product.id] && (
                        <div className="rounded-lg border border-slate-200 overflow-hidden">
                          <ScrapOffBarcodePanel productId={item.product.id} productName={item.product.name} />
                        </div>
                      )}
                    </>
                  )}

                  <div className="flex flex-col gap-1.5 pt-1">
                    {item.effectiveDamagedQty === 0 ? (
                      <div className="p-2 rounded-lg bg-slate-50 border border-slate-200 text-center text-xs text-slate-600 font-medium">
                        <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 inline mr-1" />
                        Disposition Recorded
                      </div>
                    ) : (
                      <>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => toggleExpandedProduct(item.product.id)}
                          className="h-8 text-xs gap-1.5 border-slate-300 text-slate-700 w-full justify-between"
                        >
                          <span className="inline-flex items-center gap-1.5">
                            <Barcode className="h-3.5 w-3.5 text-rose-600" />
                            Select Barcodes ({(selectedUnitsByProduct[item.product.id] || []).length} selected)
                          </span>
                          {expandedProducts[item.product.id] ? (
                            <ChevronUp className="h-3.5 w-3.5" />
                          ) : (
                            <ChevronDown className="h-3.5 w-3.5" />
                          )}
                        </Button>
                        {expandedProducts[item.product.id] && (
                          <div className="rounded-lg border border-slate-200 overflow-hidden">
                            <DamagedBarcodeSelectorPanel
                              productId={item.product.id}
                              productName={item.product.name}
                              selectedBarcodes={(selectedUnitsByProduct[item.product.id] || []).map((unit) => unit.barcode)}
                              onToggleBarcode={(barcode) => toggleBarcodeForProduct(item.product.id, barcode)}
                              onSelectMany={(barcodes) => selectManyBarcodesForProduct(item.product.id, barcodes)}
                              onClearProduct={() => clearBarcodesForProduct(item.product.id)}
                            />
                          </div>
                        )}
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => handleOpenReturnModal(item)}
                          className="h-8 text-xs gap-1 text-indigo-700 border-indigo-200 hover:bg-indigo-50 font-medium w-full justify-center"
                        >
                          <Undo2 className="h-3.5 w-3.5" />
                          Return to Supplier
                        </Button>
                        <div className="grid grid-cols-2 gap-1.5">
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => handleOpenScrapModal(item)}
                            className="h-8 text-xs gap-1 text-rose-700 border-rose-200 hover:bg-rose-50 font-medium justify-center"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                            Scrap / Write-Off
                          </Button>
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => handleOpenRepairModal(item)}
                            className="h-8 text-xs gap-1 text-emerald-700 border-emerald-200 hover:bg-emerald-50 font-medium justify-center"
                          >
                            <Wrench className="h-3.5 w-3.5" />
                            Repair &amp; Restore
                          </Button>
                        </div>
                      </>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>

          {/* Desktop Table View (>= md) */}
          <div className="hidden md:block overflow-x-auto [scrollbar-width:thin]">
            <table className="w-full min-w-[780px] text-xs">
              <thead className="bg-slate-50 text-slate-600 font-semibold border-b border-slate-200">
                <tr>
                  <th className="py-2.5 px-3 text-left min-w-[180px]">Product / SKU</th>
                  <th className="py-2.5 px-3 text-left w-24">Location</th>
                  <th className="py-2.5 px-3 text-right w-24">Damaged Qty</th>
                  <th className="py-2.5 px-3 text-right w-28">Standard Unit Cost</th>
                  <th className="py-2.5 px-3 text-right w-28">Estimated Value</th>
                  <th className="py-2.5 px-3 text-left w-24">Last Audit</th>
                  <th className="py-2.5 px-3 text-center min-w-[280px]">Action Flows</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredDamagedItems.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-12 text-center text-slate-400">
                      <div className="flex flex-col items-center gap-2">
                        <CheckCircle2 className="h-8 w-8 text-emerald-500" />
                        <p className="text-xs font-medium text-slate-600">
                          No damaged stock found in quarantine.
                        </p>
                        <p className="text-[11px] text-slate-400">
                          All warehouse and showroom units are fully operational and available for sale.
                        </p>
                      </div>
                    </td>
                  </tr>
                ) : (
                  filteredDamagedItems.map((item) => {
                    const selectedForProduct = (selectedUnitsByProduct[item.product.id] || []).map((unit) => unit.barcode);
                    const isExpanded = Boolean(expandedProducts[item.product.id]);
                    return (
                      <React.Fragment key={`${item.balance.productId}-${item.balance.locationId}`}>
                        <tr className="hover:bg-slate-50/80 transition-colors">
                          <td className="py-3 px-3">
                            <div className="font-semibold text-slate-900 truncate max-w-[220px]">{item.product.name}</div>
                            <div className="font-mono text-slate-500 text-[11px]">{item.product.sku}</div>
                            <div className="mt-1.5 flex items-center gap-1.5 flex-wrap">
                              <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                onClick={() => toggleExpandedProduct(item.product.id)}
                                className="h-6 px-2 text-[10px] gap-1 border-slate-300 text-slate-700 bg-white"
                              >
                                <Barcode className="h-3 w-3 text-rose-600" />
                                {isExpanded ? 'Hide Barcodes' : `Select Barcodes (${item.effectiveDamagedQty})`}
                                {isExpanded ? <ChevronUp className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />}
                              </Button>
                              {selectedForProduct.length > 0 && (
                                <Badge className="bg-indigo-600 text-white text-[10px] font-mono px-1.5 py-0">
                                  {selectedForProduct.length} selected
                                </Badge>
                              )}
                            </div>
                          </td>
                      <td className="py-3 px-3">
                        <Badge variant="outline" className="font-mono text-[10px] bg-slate-50">
                          {item.balance.locationId}
                        </Badge>
                      </td>
                      <td className="py-3 px-3 text-right">
                        <div className="font-mono font-bold text-sm">
                          {item.effectiveDamagedQty > 0 ? (
                            <span className="text-rose-700">{item.effectiveDamagedQty} units</span>
                          ) : (
                            <span className="text-slate-400">0 units</span>
                          )}
                        </div>
                        {item.scrapOffQuantity > 0 && (
                          <div className="text-[10px] text-slate-600">Scrap Off: {item.scrapOffQuantity}</div>
                        )}
                      </td>
                      <td className="py-3 px-3 text-right font-mono text-slate-600">
                        {formatCurrency(item.unitCost)}
                      </td>
                      <td className="py-3 px-3 text-right font-mono font-bold text-slate-900">
                        {formatCurrency(item.totalValuation)}
                      </td>
                      <td className="py-3 px-3 text-slate-500 text-[11px]">
                        {item.balance.lastUpdated ? formatDate(item.balance.lastUpdated) : '—'}
                      </td>
                      <td className="py-3 px-3 text-center">
                          <div className="flex items-center justify-center gap-1.5 flex-wrap">
                            {item.effectiveDamagedQty === 0 && (
                              <span className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-600 bg-slate-100 px-2.5 py-1 rounded-lg border border-slate-200">
                                <CheckCircle2 className="h-3 w-3 text-emerald-600" />
                                No damaged units
                              </span>
                            )}
                            {item.scrapOffQuantity > 0 && (
                              <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                onClick={() => setExpandedScrapProducts((prev) => ({ ...prev, [item.product.id]: !prev[item.product.id] }))}
                                className="h-7 px-2 text-[11px] gap-1 text-slate-700 border-slate-300 hover:bg-slate-50 font-medium cursor-pointer"
                              >
                                <Barcode className="h-3 w-3" />
                                {expandedScrapProducts[item.product.id] ? 'Hide Scrap Barcodes' : `Scrap Off (${item.scrapOffQuantity})`}
                              </Button>
                            )}
                            {item.effectiveDamagedQty > 0 && <>
                            {/* Flow 1: Record Supplier Return for Finance Review */}
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => handleOpenReturnModal(item)}
                              className="h-7 px-2 text-[11px] gap-1 text-indigo-700 border-indigo-200 hover:bg-indigo-50 font-medium cursor-pointer"
                              title="Record returned barcodes and queue the estimate for finance review"
                            >
                              <Undo2 className="h-3 w-3" />
                              Return to Supplier
                            </Button>

                            {/* Flow 2: Scrap / Write-Off */}
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => handleOpenScrapModal(item)}
                              className="h-7 px-2 text-[11px] gap-1 text-rose-700 border-rose-200 hover:bg-rose-50 font-medium cursor-pointer"
                              title="Scrap and write off irreparable stock to loss"
                            >
                              <Trash2 className="h-3 w-3" />
                              Scrap / Write-Off
                            </Button>

                            {/* Flow 3: Repair & Restore */}
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => handleOpenRepairModal(item)}
                              className="h-7 px-2 text-[11px] gap-1 text-emerald-700 border-emerald-200 hover:bg-emerald-50 font-medium cursor-pointer"
                              title="Repair and return unit to good available inventory"
                            >
                              <Wrench className="h-3 w-3" />
                              Repair &amp; Restore
                            </Button>
                            </>}
                          </div>
                      </td>
                    </tr>
                    {isExpanded && (
                      <tr>
                        <td colSpan={7} className="p-0">
                          <DamagedBarcodeSelectorPanel
                            productId={item.product.id}
                            productName={item.product.name}
                            selectedBarcodes={selectedForProduct}
                            onToggleBarcode={(barcode) => toggleBarcodeForProduct(item.product.id, barcode)}
                            onSelectMany={(barcodes) => selectManyBarcodesForProduct(item.product.id, barcodes)}
                            onClearProduct={() => clearBarcodesForProduct(item.product.id)}
                          />
                        </td>
                      </tr>
                    )}
                    {expandedScrapProducts[item.product.id] && item.scrapOffQuantity > 0 && (
                      <tr>
                        <td colSpan={7} className="p-0">
                          <ScrapOffBarcodePanel productId={item.product.id} productName={item.product.name} />
                        </td>
                      </tr>
                    )}
                    </React.Fragment>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
          {damagedQuery.data?.meta && damagedQuery.data.meta.total > 0 && (
            <div className="p-3 border-t border-slate-100">
              <PaginationControls
                currentPage={damagedQuery.data.meta.page}
                totalItems={damagedQuery.data.meta.total}
                pageSize={damagedQuery.data.meta.pageSize}
                onPageChange={setPage}
                onPageSizeChange={(newSize) => {
                  setPageSize(newSize);
                  setPage(1);
                }}
                pageSizeOptions={[10, 20, 50, 100]}
                label="damaged products"
              />
            </div>
          )}
        </CardContent>
      </Card>

      <Card className="border-indigo-200/80">
        <CardHeader className="pb-3 border-b border-indigo-100">
          <div className="flex items-center justify-between gap-3">
            <CardTitle className="text-base font-semibold text-indigo-950 flex items-center gap-2">
              Supplier Returns Awaiting Finance Review
              <Badge variant="outline" className="text-xs bg-indigo-50 text-indigo-800 border-indigo-200">
                {pendingSupplierReturnCount}
              </Badge>
            </CardTitle>
          </div>
        </CardHeader>
        <CardContent className="p-0 divide-y divide-slate-100">
          {supplierReturnsQuery.isLoading ? (
            <div className="p-4 text-sm text-slate-500">Loading pending supplier returns...</div>
          ) : supplierReturnsQuery.isError ? (
            <div className="p-4 text-sm text-rose-700">Could not load supplier returns awaiting finance review.</div>
          ) : pendingSupplierReturns.length === 0 ? (
            <div className="p-4 text-sm text-slate-500">No supplier returns are awaiting finance review.</div>
          ) : (
            pendingSupplierReturns.map((record) => (
              <div key={record.id} className="p-4 space-y-2">
                <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-2">
                  <div>
                    <div className="font-mono text-xs font-bold text-indigo-900">{record.returnNumber}</div>
                    {record.debitNote && <div className="text-xs text-slate-600">Debit note {record.debitNote.noteNumber}</div>}
                    <div className="text-sm font-semibold text-slate-900">{record.product.name} <span className="font-mono text-xs text-slate-500">({record.product.sku})</span></div>
                    <div className="text-xs text-slate-600">Supplier: {record.supplier.name} · {record.quantity} returned unit(s)</div>
                  </div>
                  <div className="sm:text-right">
                    <div className="font-mono font-bold text-slate-900">{formatCurrency(Number(record.totalEstimatedValue))}</div>
                    <Badge variant="outline" className="mt-1 text-[10px] bg-amber-50 text-amber-800 border-amber-200">FINANCE REVIEW PENDING</Badge>
                  </div>
                </div>
                <div className="text-xs text-slate-600">{record.reason}</div>
                <div className="flex flex-wrap gap-1.5">
                  {record.units.map((unit) => (
                    <Badge key={unit.barcode} variant="outline" className="font-mono text-[10px] bg-white">{unit.barcode}</Badge>
                  ))}
                </div>
                <div className="text-[10px] text-slate-400">Recorded by {record.createdBy.fullName} · {formatDate(record.createdAt)}</div>
              </div>
            ))
          )}
          {supplierReturnsQuery.data?.meta && supplierReturnsQuery.data.meta.total > 20 && (
            <div className="p-3">
              <PaginationControls
                currentPage={supplierReturnsQuery.data.meta.page}
                totalItems={supplierReturnsQuery.data.meta.total}
                pageSize={supplierReturnsQuery.data.meta.pageSize}
                onPageChange={setSupplierReturnPage}
                pageSizeOptions={[20]}
                label="pending supplier returns"
              />
            </div>
          )}
        </CardContent>
      </Card>

      {/* 1. Modal: Record supplier return and hold finance posting for review */}
      <Dialog open={returnModalOpen} onOpenChange={setReturnModalOpen}>
        <DialogHeader>
          <DialogTitle className="text-sm font-semibold flex items-center gap-2 text-indigo-900">
            <Undo2 className="h-4 w-4 text-indigo-600" />
            Record Damaged Stock Return
          </DialogTitle>
          <DialogDescription className="text-xs text-slate-500">
            This records the physical return and its barcode cost estimate. Finance posting remains pending review.
          </DialogDescription>
        </DialogHeader>

        {activeItem && (
          <form onSubmit={handleSubmitReturn} className="space-y-3.5 text-xs">
            <div className="p-3 bg-slate-50 rounded-lg border border-slate-200 space-y-2">
              <div className="font-semibold text-slate-800">
                {activeItem.product.name} ({activeItem.product.sku})
              </div>
              <div className="text-slate-500 text-[11px]">
                Selected Barcodes ({actionBarcodes.length} unit{actionBarcodes.length === 1 ? '' : 's'}):
              </div>
              <div className="flex flex-wrap gap-1.5 max-h-24 overflow-y-auto">
                {actionUnits.map(({ barcode: bc, returnSupplier: receiptSupplier }) => (
                  <Badge
                    key={bc}
                    variant="outline"
                    className="font-mono text-[10px] bg-white border-indigo-200 text-indigo-800 gap-1"
                  >
                    {bc}
                    {returnHold && <span className="font-sans">{receiptSupplier?.name ?? 'Supplier unavailable'}</span>}
                    {actionBarcodes.length > 1 && (
                      <button
                        type="button"
                        aria-label={`Remove barcode ${bc}`}
                        onClick={() => setActionUnits((units) => units.filter((unit) => unit.barcode !== bc))}
                        className="hover:text-rose-600"
                      >
                        <X className="h-2.5 w-2.5" />
                      </button>
                    )}
                  </Badge>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <label htmlFor="damaged-return-supplier" className="font-semibold text-slate-700">
                  Supplier from Original Receipt
                </label>
                <Input
                  id="damaged-return-supplier"
                  value={returnHold ? '' : returnSupplier?.name ?? ''}
                  readOnly
                  className="h-8 text-xs bg-slate-100"
                />
              </div>

              <div className="space-y-1">
                <label className="font-semibold text-slate-700">
                  Selected Quantity
                </label>
                <Input
                  type="number"
                  value={actionBarcodes.length}
                  readOnly
                  className="h-8 text-xs font-mono bg-slate-100"
                />
              </div>
            </div>

            {returnHold && (
              <p role="status" className="rounded border border-amber-200 bg-amber-50 p-2 text-amber-900">{returnHold}</p>
            )}

            <div className="space-y-1">
              <label htmlFor="damaged-return-reason" className="font-semibold text-slate-700">
                RMA / Return Justification <span className="text-rose-500">*</span>
              </label>
              <Input
                id="damaged-return-reason"
                value={actionReason}
                onChange={(e) => setActionReason(e.target.value)}
                placeholder="e.g. Factory warranty return for manufacturing trip defect"
                className="h-8 text-xs"
                required
              />
            </div>

            <div className="p-2.5 rounded bg-indigo-50/60 border border-indigo-200 text-[11px] font-mono text-indigo-900 space-y-0.5">
              <div className="font-bold pb-1 text-indigo-950 uppercase">Finance Status: Pending Review</div>
              <div>The return estimate uses the recorded damaged-stock value of each barcode. Finance reviews the debit note after dispatch.</div>
            </div>

            <DialogFooter className="pt-2 border-t border-slate-100">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setReturnModalOpen(false)}
                disabled={processing}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                size="sm"
                disabled={processing || !returnSupplier || Boolean(returnHold) || !actionReason.trim()}
                className="bg-indigo-600 hover:bg-indigo-700 text-white"
              >
                {processing ? 'Recording...' : 'Record Return for Finance Review'}
              </Button>
            </DialogFooter>
          </form>
        )}
      </Dialog>

      {/* 2. Modal: Scrap / Write-Off */}
      <Dialog open={scrapModalOpen} onOpenChange={setScrapModalOpen}>
        <DialogHeader>
          <DialogTitle className="text-sm font-semibold flex items-center gap-2 text-rose-900">
            <Trash2 className="h-4 w-4 text-rose-600" />
            Write-Off Damaged Stock to Scrap
          </DialogTitle>
          <DialogDescription className="text-xs text-slate-500">
            Permanently clear unrepairable defective inventory and record disposal loss.
          </DialogDescription>
        </DialogHeader>

        {activeItem && (
          <form onSubmit={handleSubmitScrap} className="space-y-3.5 text-xs">
            <div className="p-3 bg-slate-50 rounded-lg border border-slate-200 space-y-2">
              <div className="font-semibold text-slate-800">
                {activeItem.product.name} ({activeItem.product.sku})
              </div>
              <div className="text-slate-500 text-[11px]">
                Selected Barcodes to Scrap ({actionBarcodes.length} unit{actionBarcodes.length === 1 ? '' : 's'}):
              </div>
              <div className="flex flex-wrap gap-1.5 max-h-24 overflow-y-auto">
                {actionBarcodes.map((bc) => (
                  <Badge
                    key={bc}
                    variant="outline"
                    className="font-mono text-[10px] bg-white border-rose-200 text-rose-800"
                  >
                    {bc}
                  </Badge>
                ))}
              </div>
            </div>

            <div className="space-y-1">
              <label className="font-semibold text-slate-700">
                Selected Quantity to Scrap
              </label>
              <Input
                type="number"
                value={actionBarcodes.length}
                readOnly
                className="h-8 text-xs font-mono bg-slate-100"
              />
            </div>

            <div className="space-y-1">
              <label className="font-semibold text-slate-700">
                Disposal Justification &amp; Failure Reason <span className="text-rose-500">*</span>
              </label>
              <textarea
                rows={2}
                value={actionReason}
                onChange={(e) => setActionReason(e.target.value)}
                placeholder="e.g. Unrecoverable water ingress and internal coil burnout; deemed unusable scrap."
                className="w-full rounded border border-slate-300 p-2 text-xs focus:outline-none focus:ring-1 focus:ring-rose-500"
                required
              />
            </div>

            <div className="p-2.5 rounded bg-rose-50/60 border border-rose-200 text-[11px] text-rose-900">
              ⚠️ <span className="font-semibold">{actionBarcodes.length} units</span> will be permanently removed from damaged stock quarantine. A <span className="font-mono">DAMAGE_WRITE_OFF</span> movement log will be immutably recorded.
            </div>

            <DialogFooter className="pt-2 border-t border-slate-100">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setScrapModalOpen(false)}
                disabled={processing}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                size="sm"
                disabled={processing}
                className="bg-rose-600 hover:bg-rose-700 text-white"
              >
                {processing ? 'Processing...' : 'Confirm Scrap Write-Off'}
              </Button>
            </DialogFooter>
          </form>
        )}
      </Dialog>

      {/* 3. Modal: Repair & Restore to Available Stock */}
      <Dialog open={repairModalOpen} onOpenChange={setRepairModalOpen}>
        <DialogHeader>
          <DialogTitle className="text-sm font-semibold flex items-center gap-2 text-emerald-900">
            <Wrench className="h-4 w-4 text-emerald-600" />
            Repair &amp; Restore Stock to Available Inventory
          </DialogTitle>
          <DialogDescription className="text-xs text-slate-500">
            Move certified repaired goods from damaged quarantine back to live saleable stock.
          </DialogDescription>
        </DialogHeader>

        {activeItem && (
          <form onSubmit={handleSubmitRepair} className="space-y-3.5 text-xs">
            <div className="p-3 bg-slate-50 rounded-lg border border-slate-200 space-y-2">
              <div className="font-semibold text-slate-800">
                {activeItem.product.name} ({activeItem.product.sku})
              </div>
              <div className="text-slate-500 text-[11px]">
                Selected Barcodes to Repair &amp; Restore ({actionBarcodes.length} unit{actionBarcodes.length === 1 ? '' : 's'}):
              </div>
              <div className="flex flex-wrap gap-1.5 max-h-24 overflow-y-auto">
                {actionBarcodes.map((bc) => (
                  <Badge
                    key={bc}
                    variant="outline"
                    className="font-mono text-[10px] bg-white border-emerald-200 text-emerald-800"
                  >
                    {bc}
                  </Badge>
                ))}
              </div>
            </div>

            <div className="space-y-1">
              <label className="font-semibold text-slate-700">
                Selected Quantity Repaired &amp; Restoring
              </label>
              <Input
                type="number"
                value={actionBarcodes.length}
                readOnly
                className="h-8 text-xs font-mono bg-slate-100"
              />
            </div>

            <div className="space-y-1">
              <label className="font-semibold text-slate-700">
                Technician / Restoration Notes <span className="text-rose-500">*</span>
              </label>
              <textarea
                rows={2}
                value={actionReason}
                onChange={(e) => setActionReason(e.target.value)}
                placeholder="e.g. Cleaned aux terminals, calibrated trip threshold to factory specs, bench tested successfully."
                className="w-full rounded border border-slate-300 p-2 text-xs focus:outline-none focus:ring-1 focus:ring-emerald-500"
                required
              />
            </div>

            <div className="p-2.5 rounded bg-emerald-50/60 border border-emerald-200 text-[11px] text-emerald-900">
              ✅ <span className="font-semibold">{actionBarcodes.length} units</span> will be decremented from damaged quarantine and added back to <span className="font-semibold">{activeItem.balance.locationId}</span> available saleable inventory.
            </div>

            <DialogFooter className="pt-2 border-t border-slate-100">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setRepairModalOpen(false)}
                disabled={processing}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                size="sm"
                disabled={processing}
                className="bg-emerald-600 hover:bg-emerald-700 text-white"
              >
                {processing ? 'Restoring...' : 'Restore to Available Stock'}
              </Button>
            </DialogFooter>
          </form>
        )}
      </Dialog>
    </div>
  );
}
