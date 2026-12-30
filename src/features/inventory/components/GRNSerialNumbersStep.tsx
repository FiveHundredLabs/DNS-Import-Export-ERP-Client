import { useEffect, useMemo, useRef, useState } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../../../components/ui/card';
import { Button } from '../../../components/ui/button';
import { Input } from '../../../components/ui/input';
import { Textarea } from '../../../components/ui/textarea';
import { Badge } from '../../../components/ui/badge';
import { cn } from '../../../utils/cn';
import { toSafeCalculationQuantity, type QuantityInputValue } from '../../../utils/quantityValidation';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  FileText,
  Hash,
  ScanLine,
  Search,
  Sparkles,
  X,
} from 'lucide-react';

export interface SerialIntakeLineItem {
  _tempId: string;
  productId: string;
  productNameSnapshot?: string;
  skuSnapshot?: string;
  receivedQuantity: QuantityInputValue;
  damagedQuantity: number;
  serialNumbers?: string[];
}

export interface SerialDuplicateStats {
  counts: Map<string, number>;
  intraDuplicates: Set<string>;
  dbDuplicates: Set<string>;
  hasAnyDuplicate: boolean;
  totalDuplicates: number;
}

interface GRNSerialNumbersStepProps {
  visible: boolean;
  totalItemCount: number;
  serializedItems: SerialIntakeLineItem[];
  totalSerialsRequired: number;
  totalSerialsEntered: number;
  isSerialStepComplete: boolean;
  serialDuplicateStats: SerialDuplicateStats;
  submitting: boolean;
  scanInputs: Record<string, string>;
  bulkPasteOpen: Record<string, boolean>;
  bulkPasteText: Record<string, string>;
  onScanInputChange: (tempId: string, value: string) => void;
  onScanNextSerial: (tempId: string) => void;
  onToggleBulkPaste: (tempId: string, nextOpen?: boolean) => void;
  onBulkPasteTextChange: (tempId: string, value: string) => void;
  onApplyBulkSerials: (tempId: string) => void;
  onAutoGenerateSerials: (tempId: string) => void;
  onClearSerials: (tempId: string) => void;
  onUpdateItemSerial: (tempId: string, index: number, value: string) => void;
  onProceedFromStep3: () => void;
}

type ProductQueueFilter = 'ALL' | 'INCOMPLETE' | 'DUPLICATES';
type UnitListFilter = 'ALL' | 'RECORDED' | 'REMAINING' | 'DUPLICATES';

const UNITS_PER_PAGE = 20;

interface ProductSerialSummary {
  item: SerialIntakeLineItem;
  goodQty: number;
  recorded: number;
  remaining: number;
  duplicateCount: number;
  isComplete: boolean;
  firstEmptyIndex: number;
}

export function GRNSerialNumbersStep({
  visible,
  totalItemCount,
  serializedItems,
  totalSerialsRequired,
  totalSerialsEntered,
  isSerialStepComplete,
  serialDuplicateStats,
  submitting,
  scanInputs,
  bulkPasteOpen,
  bulkPasteText,
  onScanInputChange,
  onScanNextSerial,
  onToggleBulkPaste,
  onBulkPasteTextChange,
  onApplyBulkSerials,
  onAutoGenerateSerials,
  onClearSerials,
  onUpdateItemSerial,
  onProceedFromStep3,
}: GRNSerialNumbersStepProps) {
  const [selectedTempId, setSelectedTempId] = useState<string>('');
  const [queueFilter, setQueueFilter] = useState<ProductQueueFilter>('ALL');
  const [queueSearch, setQueueSearch] = useState('');
  const [unitFilter, setUnitFilter] = useState<UnitListFilter>('ALL');
  const [unitSearch, setUnitSearch] = useState('');
  const [unitPage, setUnitPage] = useState(1);

  const scanInputRef = useRef<HTMLInputElement | null>(null);

  const productSummaries = useMemo<ProductSerialSummary[]>(() => {
    return serializedItems.map((item) => {
      const goodQty = Math.max(0, toSafeCalculationQuantity(item.receivedQuantity) - item.damagedQuantity);
      const serials = item.serialNumbers || [];
      let recorded = 0;
      let duplicateCount = 0;
      let firstEmptyIndex = -1;

      for (let idx = 0; idx < goodQty; idx++) {
        const clean = (serials[idx] || '').trim();
        if (clean) {
          recorded += 1;
          const upper = clean.toUpperCase();
          const isIntraDup = (serialDuplicateStats.counts.get(upper) || 0) > 1;
          const isDbDup = serialDuplicateStats.dbDuplicates.has(upper);
          if (isIntraDup || isDbDup) {
            duplicateCount += 1;
          }
        } else if (firstEmptyIndex === -1) {
          firstEmptyIndex = idx;
        }
      }

      const remaining = Math.max(0, goodQty - recorded);
      return {
        item,
        goodQty,
        recorded,
        remaining,
        duplicateCount,
        isComplete: remaining === 0 && duplicateCount === 0,
        firstEmptyIndex,
      };
    });
  }, [serializedItems, serialDuplicateStats]);

  // Keep active selection valid if items change in Step 2
  const activeSummary = useMemo<ProductSerialSummary | null>(() => {
    if (productSummaries.length === 0) return null;
    return (
      productSummaries.find((s) => s.item._tempId === selectedTempId) ??
      productSummaries.find((s) => !s.isComplete) ??
      productSummaries[0]
    );
  }, [productSummaries, selectedTempId]);

  const activeTempId = activeSummary?.item._tempId ?? '';

  // Focus the Rapid Scan Input whenever Step 3 opens or active product switches
  useEffect(() => {
    if (!visible || !activeTempId) return;
    const frame = window.requestAnimationFrame(() => {
      scanInputRef.current?.focus();
    });
    return () => window.cancelAnimationFrame(frame);
  }, [visible, activeTempId]);

  const completedProductsCount = useMemo(
    () => productSummaries.filter((s) => s.isComplete).length,
    [productSummaries],
  );
  const incompleteProductsCount = productSummaries.length - completedProductsCount;
  const duplicateProductsCount = useMemo(
    () => productSummaries.filter((s) => s.duplicateCount > 0).length,
    [productSummaries],
  );

  // Reset queue filter if Duplicates filter becomes empty
  useEffect(() => {
    if (queueFilter === 'DUPLICATES' && duplicateProductsCount === 0) {
      setQueueFilter('ALL');
    }
  }, [queueFilter, duplicateProductsCount]);

  // Reset unit filter if Duplicates filter becomes empty for active product
  useEffect(() => {
    if (unitFilter === 'DUPLICATES' && (activeSummary?.duplicateCount ?? 0) === 0) {
      setUnitFilter('ALL');
    }
  }, [unitFilter, activeSummary?.duplicateCount]);

  const filteredQueueSummaries = useMemo(() => {
    const q = queueSearch.trim().toLowerCase();
    return productSummaries.filter((summary) => {
      if (queueFilter === 'INCOMPLETE' && summary.isComplete) return false;
      if (queueFilter === 'DUPLICATES' && summary.duplicateCount === 0) return false;
      if (!q) return true;
      const name = (summary.item.productNameSnapshot || '').toLowerCase();
      const sku = (summary.item.skuSnapshot || '').toLowerCase();
      return name.includes(q) || sku.includes(q);
    });
  }, [productSummaries, queueFilter, queueSearch]);

  const nextIncompleteSummary = useMemo(() => {
    if (!activeSummary) return null;
    const currentIdx = productSummaries.findIndex(
      (s) => s.item._tempId === activeSummary.item._tempId,
    );
    const afterCurrent = productSummaries.slice(currentIdx + 1).find((s) => !s.isComplete);
    if (afterCurrent) return afterCurrent;
    return (
      productSummaries.slice(0, Math.max(0, currentIdx)).find((s) => !s.isComplete) ?? null
    );
  }, [productSummaries, activeSummary]);

  const handleSelectProduct = (tempId: string) => {
    const target = productSummaries.find((s) => s.item._tempId === tempId);
    setSelectedTempId(tempId);
    setUnitSearch('');
    setUnitFilter('ALL');
    if (target && target.firstEmptyIndex >= 0) {
      setUnitPage(Math.floor(target.firstEmptyIndex / UNITS_PER_PAGE) + 1);
    } else {
      setUnitPage(1);
    }
  };

  // Compute filtered unit indices for the active product (renders at most 20 inputs at a time)
  const filteredUnitIndices = useMemo<number[]>(() => {
    if (!activeSummary) return [];
    const { item, goodQty } = activeSummary;
    const serials = item.serialNumbers || [];
    const query = unitSearch.trim().toLowerCase();
    const numericQuery = query.replace(/^#/, '');

    const result: number[] = [];
    for (let idx = 0; idx < goodQty; idx++) {
      const raw = serials[idx] || '';
      const clean = raw.trim();
      const hasVal = Boolean(clean);
      const upper = clean.toUpperCase();
      const isDup =
        hasVal &&
        ((serialDuplicateStats.counts.get(upper) || 0) > 1 ||
          serialDuplicateStats.dbDuplicates.has(upper));

      if (unitFilter === 'RECORDED' && !hasVal) continue;
      if (unitFilter === 'REMAINING' && hasVal) continue;
      if (unitFilter === 'DUPLICATES' && !isDup) continue;

      if (query) {
        const unitLabel = `${idx + 1}`;
        const matchesSerial = clean.toLowerCase().includes(query);
        const matchesUnit = unitLabel === numericQuery || `unit #${unitLabel}`.includes(query);
        if (!matchesSerial && !matchesUnit) continue;
      }

      result.push(idx);
    }
    return result;
  }, [activeSummary, unitFilter, unitSearch, serialDuplicateStats]);

  const totalUnitPages = Math.max(1, Math.ceil(filteredUnitIndices.length / UNITS_PER_PAGE));
  const safeUnitPage = Math.min(unitPage, totalUnitPages);
  const pageStart = (safeUnitPage - 1) * UNITS_PER_PAGE;
  const visibleUnitIndices = filteredUnitIndices.slice(pageStart, pageStart + UNITS_PER_PAGE);

  const handleTriggerScan = () => {
    if (!activeSummary) return;
    const targetIdx = activeSummary.firstEmptyIndex;
    onScanNextSerial(activeSummary.item._tempId);

    // Keep the visible unit page synced to the scanned unit when viewing All
    if (targetIdx >= 0 && unitFilter === 'ALL' && !unitSearch.trim()) {
      const nextPage = Math.floor(targetIdx / UNITS_PER_PAGE) + 1;
      if (nextPage !== safeUnitPage) {
        setUnitPage(nextPage);
      }
    }

    window.requestAnimationFrame(() => {
      scanInputRef.current?.focus();
    });
  };

  const overallProgressPct =
    totalSerialsRequired > 0
      ? Math.min(100, Math.round((totalSerialsEntered / totalSerialsRequired) * 100))
      : 100;

  return (
    <div className={cn('space-y-4', !visible && 'hidden')}>
      <Card className="shadow-2xs border-primary/20 overflow-hidden">
        <CardHeader className="pb-3 border-b border-slate-100 bg-slate-50/50">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <CardTitle className="text-base font-bold text-slate-900 flex items-center gap-2">
                  <Hash className="h-5 w-5 text-indigo-600" />
                  Step 3: Manufacturer Serial Numbers Intake
                </CardTitle>
                <Badge className="bg-indigo-50 text-indigo-700 border-indigo-200 text-[10px]">
                  Serialization Control
                </Badge>
              </div>
              <CardDescription className="text-xs text-slate-500 mt-0.5">
                Select a product to scan or paste manufacturer serial numbers. Unit stickers in Step 4 will embed these serial numbers.
              </CardDescription>
            </div>

            <div className="flex items-center gap-2 flex-wrap">
              {serialDuplicateStats.hasAnyDuplicate && (
                <Badge
                  variant="outline"
                  className="text-xs font-semibold bg-rose-50 text-rose-700 border-rose-300 gap-1"
                >
                  <AlertTriangle className="h-3.5 w-3.5" />
                  {serialDuplicateStats.totalDuplicates} Duplicate{serialDuplicateStats.totalDuplicates === 1 ? '' : 's'}
                </Badge>
              )}
              <Badge
                variant="outline"
                className={cn(
                  'text-xs font-mono px-2.5 py-1',
                  isSerialStepComplete
                    ? 'bg-emerald-50 text-emerald-700 border-emerald-300 font-semibold'
                    : 'bg-amber-50 text-amber-800 border-amber-300',
                )}
              >
                {totalSerialsRequired > 0
                  ? `${totalSerialsEntered} / ${totalSerialsRequired} Serial Numbers Recorded`
                  : 'No Serial Tracking Required'}
              </Badge>
            </div>
          </div>

          {totalSerialsRequired > 0 && (
            <div className="mt-3 h-1.5 w-full rounded-full bg-slate-200/80 overflow-hidden">
              <div
                className={cn(
                  'h-full rounded-full transition-all duration-300',
                  serialDuplicateStats.hasAnyDuplicate
                    ? 'bg-rose-500'
                    : isSerialStepComplete
                      ? 'bg-emerald-500'
                      : 'bg-indigo-600',
                )}
                style={{ width: `${overallProgressPct}%` }}
              />
            </div>
          )}
        </CardHeader>

        <CardContent className="p-4">
          {serializedItems.length === 0 ? (
            <div className="p-8 text-center border-2 border-dashed border-slate-200 rounded-2xl bg-slate-50/50 space-y-3">
              <div className="w-12 h-12 rounded-full bg-slate-100 text-slate-400 flex items-center justify-center mx-auto">
                <Hash className="h-6 w-6" />
              </div>
              <div className="max-w-md mx-auto space-y-1">
                <h4 className="text-sm font-semibold text-slate-800">
                  No Serialized Products in this Inbound
                </h4>
                <p className="text-xs text-slate-500">
                  None of the {totalItemCount} product line(s) in this GRN require individual manufacturer serial numbers. You can proceed directly to unit barcode stickers.
                </p>
              </div>
              <Button
                type="button"
                disabled={submitting}
                onClick={onProceedFromStep3}
                className="gap-2 text-xs font-semibold h-9 mt-2"
              >
                {submitting ? 'Generating Barcodes...' : 'Generate Barcodes & Proceed to Stickers'}
                <ArrowRight className="h-4 w-4" />
              </Button>
            </div>
          ) : activeSummary ? (
            <div className="grid grid-cols-1 lg:grid-cols-[288px_minmax(0,1fr)] gap-4 items-start">
              {/* ── LEFT: COMPACT PRODUCT QUEUE (Switch products without scrolling through units) ── */}
              <div className="rounded-xl border border-slate-200 bg-slate-50/60 overflow-hidden">
                <div className="px-3 py-2.5 border-b border-slate-200/80 bg-white flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-slate-800">
                    Products ({productSummaries.length})
                  </span>
                  <span className="text-[11px] font-mono text-slate-500">
                    {completedProductsCount}/{productSummaries.length} complete
                  </span>
                </div>

                {productSummaries.length > 1 && (
                  <div className="px-2.5 py-2 border-b border-slate-200/70 bg-slate-50/80 space-y-2">
                    <div className="flex items-center gap-1 flex-wrap">
                      <button
                        type="button"
                        onClick={() => setQueueFilter('ALL')}
                        className={cn(
                          'px-2 py-0.5 rounded-md text-[11px] font-medium transition-colors cursor-pointer',
                          queueFilter === 'ALL'
                            ? 'bg-slate-900 text-white'
                            : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-100',
                        )}
                      >
                        All ({productSummaries.length})
                      </button>
                      <button
                        type="button"
                        onClick={() => setQueueFilter('INCOMPLETE')}
                        className={cn(
                          'px-2 py-0.5 rounded-md text-[11px] font-medium transition-colors cursor-pointer',
                          queueFilter === 'INCOMPLETE'
                            ? 'bg-amber-600 text-white'
                            : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-100',
                        )}
                      >
                        Pending ({incompleteProductsCount})
                      </button>
                      {duplicateProductsCount > 0 && (
                        <button
                          type="button"
                          onClick={() => setQueueFilter('DUPLICATES')}
                          className={cn(
                            'px-2 py-0.5 rounded-md text-[11px] font-medium transition-colors cursor-pointer',
                            queueFilter === 'DUPLICATES'
                              ? 'bg-rose-600 text-white'
                              : 'bg-rose-50 text-rose-700 border border-rose-200 hover:bg-rose-100',
                          )}
                        >
                          Duplicates ({duplicateProductsCount})
                        </button>
                      )}
                    </div>

                    {productSummaries.length > 5 && (
                      <div className="relative">
                        <Search className="h-3.5 w-3.5 text-slate-400 absolute left-2.5 top-2" />
                        <Input
                          type="text"
                          value={queueSearch}
                          onChange={(e) => setQueueSearch(e.target.value)}
                          placeholder="Filter products..."
                          className="h-7 pl-8 pr-7 text-xs bg-white"
                        />
                        {queueSearch && (
                          <button
                            type="button"
                            onClick={() => setQueueSearch('')}
                            aria-label="Clear product search"
                            className="absolute right-2 top-1.5 text-slate-400 hover:text-slate-600 cursor-pointer"
                          >
                            <X className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                )}

                {/* Mobile/Tablet Horizontal Product Switcher */}
                <div
                  className="flex lg:hidden gap-2 overflow-x-auto p-2.5 bg-white [scrollbar-width:thin]"
                  role="tablist"
                  aria-label="Serialized products"
                >
                  {filteredQueueSummaries.map((summary) => {
                    const isSelected = summary.item._tempId === activeSummary.item._tempId;
                    return (
                      <button
                        key={summary.item._tempId}
                        type="button"
                        role="tab"
                        aria-selected={isSelected}
                        onClick={() => handleSelectProduct(summary.item._tempId)}
                        className={cn(
                          'shrink-0 min-w-[168px] max-w-[220px] text-left rounded-lg border px-2.5 py-2 transition-all cursor-pointer',
                          isSelected
                            ? 'border-indigo-500 bg-indigo-50/70 ring-1 ring-indigo-500/30'
                            : 'border-slate-200 bg-white hover:bg-slate-50',
                        )}
                      >
                        <div className="flex items-center justify-between gap-1.5">
                          <span className="text-xs font-semibold text-slate-900 truncate">
                            {summary.item.productNameSnapshot}
                          </span>
                          {summary.duplicateCount > 0 ? (
                            <AlertTriangle className="h-3.5 w-3.5 text-rose-600 shrink-0" />
                          ) : summary.isComplete ? (
                            <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
                          ) : null}
                        </div>
                        <div className="mt-1 flex items-center justify-between text-[10px] font-mono">
                          <span className="text-slate-600">
                            {summary.recorded}/{summary.goodQty}
                          </span>
                          <span
                            className={cn(
                              'font-semibold',
                              summary.duplicateCount > 0
                                ? 'text-rose-600'
                                : summary.remaining === 0
                                  ? 'text-emerald-700'
                                  : 'text-amber-700',
                            )}
                          >
                            {summary.duplicateCount > 0
                              ? `${summary.duplicateCount} dup`
                              : summary.remaining === 0
                                ? 'Done'
                                : `${summary.remaining} left`}
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>

                {/* Desktop Vertical Product Queue */}
                <div
                  className="hidden lg:block max-h-[470px] overflow-y-auto overscroll-contain divide-y divide-slate-100 bg-white"
                  role="tablist"
                  aria-label="Serialized products"
                  aria-orientation="vertical"
                >
                  {filteredQueueSummaries.length === 0 ? (
                    <div className="p-6 text-center text-xs text-slate-400">
                      No matching products.
                    </div>
                  ) : (
                    filteredQueueSummaries.map((summary) => {
                      const isSelected = summary.item._tempId === activeSummary.item._tempId;
                      const pct =
                        summary.goodQty > 0
                          ? Math.min(100, Math.round((summary.recorded / summary.goodQty) * 100))
                          : 0;

                      return (
                        <button
                          key={summary.item._tempId}
                          type="button"
                          role="tab"
                          aria-selected={isSelected}
                          onClick={() => handleSelectProduct(summary.item._tempId)}
                          className={cn(
                            'w-full text-left px-3 py-2.5 transition-colors border-l-[3px] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-indigo-500',
                            isSelected
                              ? 'border-l-indigo-600 bg-indigo-50/60'
                              : 'border-l-transparent hover:bg-slate-50',
                          )}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <div
                                className={cn(
                                  'text-xs font-semibold truncate',
                                  isSelected ? 'text-indigo-950' : 'text-slate-900',
                                )}
                                title={summary.item.productNameSnapshot}
                              >
                                {summary.item.productNameSnapshot}
                              </div>
                              <div className="text-[10px] font-mono text-slate-500 truncate mt-0.5">
                                {summary.item.skuSnapshot}
                              </div>
                            </div>

                            {summary.duplicateCount > 0 ? (
                              <span
                                className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-rose-100 text-rose-700 text-[10px] font-bold shrink-0"
                                title="Duplicate serial numbers found"
                              >
                                <AlertTriangle className="h-2.5 w-2.5" />
                                {summary.duplicateCount}
                              </span>
                            ) : summary.isComplete ? (
                              <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0 mt-0.5" />
                            ) : (
                              <span className="text-[10px] font-mono font-semibold text-amber-700 bg-amber-50 border border-amber-200 px-1.5 py-0.5 rounded shrink-0">
                                {summary.remaining} left
                              </span>
                            )}
                          </div>

                          <div className="mt-2 h-1 w-full rounded-full bg-slate-100 overflow-hidden">
                            <div
                              className={cn(
                                'h-full rounded-full transition-all duration-200',
                                summary.duplicateCount > 0
                                  ? 'bg-rose-500'
                                  : summary.isComplete
                                    ? 'bg-emerald-500'
                                    : 'bg-indigo-500',
                              )}
                              style={{ width: `${pct}%` }}
                            />
                          </div>

                          <div className="mt-1 flex items-center justify-between text-[10px] font-mono text-slate-500">
                            <span>
                              {summary.recorded} / {summary.goodQty} recorded
                            </span>
                            <span>{pct}%</span>
                          </div>
                        </button>
                      );
                    })
                  )}
                </div>
              </div>

              {/* ── RIGHT: ACTIVE PRODUCT SCANNER WORKSPACE ── */}
              {(() => {
                const { item, goodQty, recorded, remaining, duplicateCount, isComplete, firstEmptyIndex } =
                  activeSummary;
                const isBulkOpen = Boolean(bulkPasteOpen[item._tempId]);

                return (
                  <div
                    className={cn(
                      'rounded-xl border bg-white overflow-hidden transition-colors',
                      duplicateCount > 0
                        ? 'border-rose-300'
                        : isComplete
                          ? 'border-emerald-200'
                          : 'border-slate-200',
                    )}
                  >
                    {/* Active Product Header & Action Bar */}
                    <div className="p-3.5 sm:p-4 bg-slate-50/70 border-b border-slate-100 space-y-3">
                      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                        <div className="min-w-0 space-y-1">
                          <div className="flex items-center gap-2 flex-wrap">
                            <h3 className="font-bold text-sm text-slate-900 truncate">
                              {item.productNameSnapshot}
                            </h3>
                            <Badge variant="outline" className="text-[10px] font-mono bg-white text-slate-600">
                              SKU: {item.skuSnapshot}
                            </Badge>
                            {duplicateCount > 0 && (
                              <Badge className="bg-rose-100 text-rose-800 border-rose-200 text-[10px] font-semibold gap-1">
                                <AlertTriangle className="h-3 w-3" />
                                {duplicateCount} Duplicate{duplicateCount === 1 ? '' : 's'}
                              </Badge>
                            )}
                          </div>
                          <p className="text-[11px] text-slate-500">
                            {goodQty} good unit{goodQty === 1 ? '' : 's'} to intake ·{' '}
                            {item.damagedQuantity > 0
                              ? `${item.damagedQuantity} damaged (excluded)`
                              : '0 damaged'}
                          </p>
                        </div>

                        {/* Quick Action Toolbar */}
                        <div className="flex items-center gap-1.5 flex-wrap shrink-0">
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() => onToggleBulkPaste(item._tempId)}
                            className="text-xs h-8 gap-1.5 bg-white"
                          >
                            <FileText className="h-3.5 w-3.5 text-slate-500" />
                            {isBulkOpen ? 'Close Paste Box' : 'Bulk Paste'}
                          </Button>

                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() => onAutoGenerateSerials(item._tempId)}
                            className="text-xs h-8 gap-1.5 bg-white"
                          >
                            <Sparkles className="h-3.5 w-3.5 text-indigo-500" />
                            Auto-Fill
                          </Button>

                          {recorded > 0 && (
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              onClick={() => onClearSerials(item._tempId)}
                              className="text-xs h-8 text-rose-600 hover:text-rose-700 hover:bg-rose-50"
                            >
                              Clear
                            </Button>
                          )}
                        </div>
                      </div>

                      {/* Required / Recorded / Remaining Count Summary */}
                      <div className="grid grid-cols-3 gap-2">
                        <div className="rounded-lg border border-slate-200/80 bg-white px-3 py-2 flex items-baseline justify-between gap-2">
                          <span className="text-[11px] font-medium text-slate-500">Required</span>
                          <span className="text-sm font-mono font-bold tabular-nums text-slate-900">
                            {goodQty}
                          </span>
                        </div>
                        <div
                          className={cn(
                            'rounded-lg border px-3 py-2 flex items-baseline justify-between gap-2',
                            isComplete
                              ? 'border-emerald-200 bg-emerald-50/60'
                              : 'border-indigo-100 bg-indigo-50/40',
                          )}
                        >
                          <span
                            className={cn(
                              'text-[11px] font-medium',
                              isComplete ? 'text-emerald-700' : 'text-indigo-700',
                            )}
                          >
                            Recorded
                          </span>
                          <span
                            className={cn(
                              'text-sm font-mono font-bold tabular-nums',
                              isComplete ? 'text-emerald-800' : 'text-indigo-900',
                            )}
                          >
                            {recorded}
                          </span>
                        </div>
                        <div
                          className={cn(
                            'rounded-lg border px-3 py-2 flex items-baseline justify-between gap-2',
                            remaining === 0
                              ? 'border-emerald-200 bg-emerald-50/60'
                              : 'border-amber-200 bg-amber-50/60',
                          )}
                        >
                          <span
                            className={cn(
                              'text-[11px] font-medium',
                              remaining === 0 ? 'text-emerald-700' : 'text-amber-800',
                            )}
                          >
                            Remaining
                          </span>
                          <span
                            className={cn(
                              'text-sm font-mono font-bold tabular-nums',
                              remaining === 0 ? 'text-emerald-800' : 'text-amber-900',
                            )}
                          >
                            {remaining}
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="p-3.5 sm:p-4 space-y-3.5">
                      {/* Top-Pinned Rapid Scan Input */}
                      <div
                        className={cn(
                          'p-3 rounded-xl border space-y-2',
                          isComplete
                            ? 'bg-emerald-50/60 border-emerald-200'
                            : 'bg-indigo-50/60 border-indigo-200/80',
                        )}
                      >
                        <div className="flex items-center justify-between gap-2 flex-wrap">
                          <div className="flex items-center gap-2 text-xs font-semibold text-slate-900">
                            <ScanLine
                              className={cn(
                                'h-4 w-4',
                                isComplete ? 'text-emerald-600' : 'text-indigo-600',
                              )}
                            />
                            <span>Rapid Scan Input</span>
                          </div>
                          {firstEmptyIndex >= 0 ? (
                            <span className="text-[11px] font-mono font-semibold text-indigo-800 bg-white/90 border border-indigo-200 px-2 py-0.5 rounded-md">
                              Next slot: Unit #{firstEmptyIndex + 1} of {goodQty}
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700">
                              <CheckCircle2 className="h-3.5 w-3.5" />
                              All {goodQty} unit{goodQty === 1 ? '' : 's'} recorded
                            </span>
                          )}
                        </div>

                        <div className="flex items-center gap-2">
                          <Input
                            ref={scanInputRef}
                            type="text"
                            value={scanInputs[item._tempId] || ''}
                            onChange={(e) => onScanInputChange(item._tempId, e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') {
                                e.preventDefault();
                                handleTriggerScan();
                              }
                            }}
                            placeholder={`Scan next serial barcode for ${item.productNameSnapshot}...`}
                            className="h-9 text-xs font-mono bg-white flex-1"
                          />
                          <Button
                            type="button"
                            size="sm"
                            onClick={handleTriggerScan}
                            className="h-9 px-4 text-xs font-semibold bg-indigo-600 hover:bg-indigo-700 text-white shrink-0"
                          >
                            Add
                          </Button>
                        </div>

                        {isComplete && nextIncompleteSummary && (
                          <div className="pt-1 flex items-center justify-between gap-2 text-xs">
                            <span className="text-emerald-800 font-medium">
                              Ready for next product ({nextIncompleteSummary.remaining} unit
                              {nextIncompleteSummary.remaining === 1 ? '' : 's'} remaining)
                            </span>
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              onClick={() => handleSelectProduct(nextIncompleteSummary.item._tempId)}
                              className="h-7 text-xs gap-1 bg-white border-emerald-300 text-emerald-800 hover:bg-emerald-100"
                            >
                              Next: {nextIncompleteSummary.item.productNameSnapshot}
                              <ArrowRight className="h-3.5 w-3.5" />
                            </Button>
                          </div>
                        )}
                      </div>

                      {/* Collapsible Bulk Paste Drawer */}
                      {isBulkOpen && (
                        <div className="p-3.5 bg-slate-50 rounded-xl border border-slate-200 space-y-2">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-bold text-slate-800">
                              Bulk Paste Serial Numbers (one per line or comma-separated)
                            </span>
                            <span className="text-[11px] text-slate-500 font-mono shrink-0">
                              Expecting up to {goodQty} serials
                            </span>
                          </div>
                          <Textarea
                            rows={4}
                            value={bulkPasteText[item._tempId] || ''}
                            onChange={(e) => onBulkPasteTextChange(item._tempId, e.target.value)}
                            placeholder={'SN-10001\nSN-10002\nSN-10003...'}
                            className="font-mono text-xs bg-white"
                          />
                          <div className="flex items-center justify-end gap-2">
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              onClick={() => onToggleBulkPaste(item._tempId, false)}
                              className="h-7 text-xs"
                            >
                              Cancel
                            </Button>
                            <Button
                              type="button"
                              size="sm"
                              onClick={() => onApplyBulkSerials(item._tempId)}
                              className="h-7 text-xs bg-indigo-600 hover:bg-indigo-700 text-white font-semibold"
                            >
                              Apply to {goodQty} Units
                            </Button>
                          </div>
                        </div>
                      )}

                      {/* Compact Serial Numbers Section (Paginated + Searchable + Filterable) */}
                      <div className="space-y-2.5">
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                          {/* Unit Filter Pills */}
                          <div className="flex items-center gap-1 flex-wrap">
                            <button
                              type="button"
                              onClick={() => {
                                setUnitFilter('ALL');
                                setUnitPage(1);
                              }}
                              className={cn(
                                'px-2.5 py-1 rounded-md text-[11px] font-medium transition-colors cursor-pointer',
                                unitFilter === 'ALL'
                                  ? 'bg-slate-900 text-white'
                                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200/80',
                              )}
                            >
                              All ({goodQty})
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setUnitFilter('RECORDED');
                                setUnitPage(1);
                              }}
                              className={cn(
                                'px-2.5 py-1 rounded-md text-[11px] font-medium transition-colors cursor-pointer',
                                unitFilter === 'RECORDED'
                                  ? 'bg-emerald-700 text-white'
                                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200/80',
                              )}
                            >
                              Recorded ({recorded})
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setUnitFilter('REMAINING');
                                setUnitPage(1);
                              }}
                              className={cn(
                                'px-2.5 py-1 rounded-md text-[11px] font-medium transition-colors cursor-pointer',
                                unitFilter === 'REMAINING'
                                  ? 'bg-amber-600 text-white'
                                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200/80',
                              )}
                            >
                              Remaining ({remaining})
                            </button>
                            {duplicateCount > 0 && (
                              <button
                                type="button"
                                onClick={() => {
                                  setUnitFilter('DUPLICATES');
                                  setUnitPage(1);
                                }}
                                className={cn(
                                  'px-2.5 py-1 rounded-md text-[11px] font-semibold transition-colors cursor-pointer',
                                  unitFilter === 'DUPLICATES'
                                    ? 'bg-rose-600 text-white'
                                    : 'bg-rose-50 text-rose-700 border border-rose-200 hover:bg-rose-100',
                                )}
                              >
                                Duplicates ({duplicateCount})
                              </button>
                            )}
                          </div>

                          {/* Search within this product's units */}
                          {goodQty > 6 && (
                            <div className="relative w-full sm:w-52">
                              <Search className="h-3.5 w-3.5 text-slate-400 absolute left-2.5 top-2" />
                              <Input
                                type="text"
                                value={unitSearch}
                                onChange={(e) => {
                                  setUnitSearch(e.target.value);
                                  setUnitPage(1);
                                }}
                                placeholder="Search serial or unit #..."
                                className="h-7 pl-8 pr-7 text-xs bg-white"
                              />
                              {unitSearch && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setUnitSearch('');
                                    setUnitPage(1);
                                  }}
                                  aria-label="Clear serial search"
                                  className="absolute right-2 top-1.5 text-slate-400 hover:text-slate-600 cursor-pointer"
                                >
                                  <X className="h-3.5 w-3.5" />
                                </button>
                              )}
                            </div>
                          )}
                        </div>

                        {/* Bounded Compact Unit Assignment Grid (Max 20 DOM rows per page) */}
                        {visibleUnitIndices.length === 0 ? (
                          <div className="py-6 px-4 text-center rounded-xl border border-dashed border-slate-200 bg-slate-50/50 text-xs text-slate-500">
                            {unitSearch.trim()
                              ? `No unit serial numbers match "${unitSearch.trim()}".`
                              : unitFilter === 'RECORDED'
                                ? 'No serial numbers recorded yet for this product. Use Rapid Scan Input or Bulk Paste above.'
                                : unitFilter === 'REMAINING'
                                  ? 'All serial numbers are recorded for this product.'
                                  : 'No units to display.'}
                          </div>
                        ) : (
                          <div
                            data-testid="serial-units-grid"
                            className="max-h-[300px] overflow-y-auto overscroll-contain pr-1"
                          >
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                              {visibleUnitIndices.map((unitIdx) => {
                                const val = (item.serialNumbers || [])[unitIdx] || '';
                                const cleanVal = val.trim();
                                const hasVal = Boolean(cleanVal);
                                const upperVal = cleanVal.toUpperCase();
                                const isIntraDup =
                                  hasVal && (serialDuplicateStats.counts.get(upperVal) || 0) > 1;
                                const isDbDup =
                                  hasVal && serialDuplicateStats.dbDuplicates.has(upperVal);
                                const isDuplicate = isIntraDup || isDbDup;

                                return (
                                  <div
                                    key={unitIdx}
                                    className={cn(
                                      'px-2 py-1.5 rounded-lg border transition-colors',
                                      isDuplicate
                                        ? 'bg-rose-50/80 border-rose-300 ring-1 ring-rose-300/50'
                                        : hasVal
                                          ? 'bg-emerald-50/40 border-emerald-200/90'
                                          : 'bg-white border-slate-200 focus-within:border-indigo-400',
                                    )}
                                  >
                                    <div className="flex items-center gap-1.5">
                                      <span className="w-11 shrink-0 text-[11px] font-mono font-semibold text-slate-500">
                                        #{unitIdx + 1}
                                      </span>
                                      <Input
                                        type="text"
                                        value={val}
                                        onChange={(e) =>
                                          onUpdateItemSerial(item._tempId, unitIdx, e.target.value)
                                        }
                                        aria-label={`Unit #${unitIdx + 1} serial number`}
                                        placeholder={`SN #${unitIdx + 1}`}
                                        className={cn(
                                          'h-7 text-[11px] font-mono px-2 flex-1 min-w-0',
                                          isDuplicate
                                            ? 'bg-white border-rose-400 text-rose-900 font-bold focus:border-rose-500'
                                            : hasVal
                                              ? 'bg-white border-emerald-300 font-semibold text-emerald-950'
                                              : 'bg-slate-50/70 border-slate-200',
                                        )}
                                      />
                                      <div className="flex items-center gap-1 shrink-0">
                                        {isDuplicate ? (
                                          <AlertTriangle
                                            className="h-3.5 w-3.5 text-rose-600"
                                            aria-label="Duplicate serial"
                                          />
                                        ) : hasVal ? (
                                          <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                                        ) : (
                                          <span className="text-[10px] text-amber-600 font-medium px-1">
                                            Req
                                          </span>
                                        )}
                                        {hasVal && (
                                          <button
                                            type="button"
                                            onClick={() =>
                                              onUpdateItemSerial(item._tempId, unitIdx, '')
                                            }
                                            aria-label={`Clear Unit #${unitIdx + 1}`}
                                            title={`Clear Unit #${unitIdx + 1}`}
                                            className="p-0.5 rounded text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer"
                                          >
                                            <X className="h-3 w-3" />
                                          </button>
                                        )}
                                      </div>
                                    </div>
                                    {isDuplicate && (
                                      <p className="text-[10px] text-rose-600 font-semibold mt-1 pl-12 leading-tight">
                                        {isDbDup
                                          ? 'Already registered in warehouse stock.'
                                          : 'Duplicate serial — must be unique.'}
                                      </p>
                                    )}
                                  </div>
                                );
                              })}
                            </div>
                          </div>
                        )}

                        {/* Compact Pagination Footer (when > 20 units) */}
                        {filteredUnitIndices.length > UNITS_PER_PAGE && (
                          <div className="pt-2 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
                            <span className="font-mono text-[11px] text-slate-500">
                              Showing {pageStart + 1}–
                              {Math.min(pageStart + UNITS_PER_PAGE, filteredUnitIndices.length)} of{' '}
                              {filteredUnitIndices.length} units
                            </span>

                            <div className="flex items-center gap-1.5">
                              {firstEmptyIndex >= 0 &&
                                unitFilter === 'ALL' &&
                                !unitSearch.trim() &&
                                Math.floor(firstEmptyIndex / UNITS_PER_PAGE) + 1 !== safeUnitPage && (
                                  <Button
                                    type="button"
                                    variant="ghost"
                                    size="sm"
                                    onClick={() =>
                                      setUnitPage(
                                        Math.floor(firstEmptyIndex / UNITS_PER_PAGE) + 1,
                                      )
                                    }
                                    className="h-7 px-2 text-[11px] text-indigo-700 hover:text-indigo-900 hover:bg-indigo-50"
                                  >
                                    Next Empty (#{firstEmptyIndex + 1})
                                  </Button>
                                )}
                              <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                disabled={safeUnitPage <= 1}
                                onClick={() => setUnitPage((p) => Math.max(1, p - 1))}
                                className="h-7 px-2 text-xs gap-0.5"
                              >
                                <ChevronLeft className="h-3.5 w-3.5" />
                                Prev
                              </Button>
                              <span className="font-mono text-[11px] px-1.5 text-slate-700">
                                {safeUnitPage} / {totalUnitPages}
                              </span>
                              <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                disabled={safeUnitPage >= totalUnitPages}
                                onClick={() => setUnitPage((p) => Math.min(totalUnitPages, p + 1))}
                                className="h-7 px-2 text-xs gap-0.5"
                              >
                                Next
                                <ChevronRight className="h-3.5 w-3.5" />
                              </Button>
                            </div>
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })()}
            </div>
          ) : null}
        </CardContent>
      </Card>
    </div>
  );
}
