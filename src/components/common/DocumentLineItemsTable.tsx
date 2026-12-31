import type { ReactNode, RefObject } from 'react';
import { Boxes, Package, Plus, Trash2 } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '../ui/card';
import { Input } from '../ui/input';
import { Button } from '../ui/button';
import { ProductSelector } from '../selectors/ProductSelector';
import { useMediaQuery } from '../../hooks/useMediaQuery';
import { formatCurrency } from '../../utils/formatters';
import { cn } from '../../utils/cn';
import {
  parseQuantityInput,
  type QuantityInputValue,
} from '../../utils/quantityValidation';
import type { Product } from '../../types/product';

export interface SalesLineBatchOption {
  id: string;
  batchNumber: string;
  availableQuantity: number;
  sellingPrice: number;
}

export interface SalesDocumentLineRow {
  id: string;
  productName: string;
  sku: string;
  uomCode: string;
  selectedBatchId?: string;
  selectedBatchNumber?: string;
  /** Available qty in the currently selected batch */
  selectedBatchAvailable: number;
  /** Combined available qty across all eligible batches for this product */
  totalEligibleAvailable: number;
  eligibleBatches: SalesLineBatchOption[];
  unitPrice: number;
  quantity: QuantityInputValue;
  quantityError?: string | null;
  discountPercentage: number;
  discountAmount: number;
  lineTotal: number;
  configuredDiscountLevels: number[];
  allowedDiscountLevels: number[];
  isExcessDiscount: boolean;
  discountTooltip?: string;
  isBelowFloor?: boolean;
  floorPrice?: number;
  /** Whether to strictly clamp quantity to selectedBatchAvailable */
  enforceBatchStockCap?: boolean;
}

export interface SalesDocumentLineItemsProps {
  mode: 'sales';
  title: string;
  emptyMessage?: string;
  searchPlaceholder?: string;
  searchInputRef?: RefObject<HTMLInputElement | null>;
  rows: SalesDocumentLineRow[];
  onAddProduct: (product: Product) => void;
  onSelectBatch: (index: number, batchId: string) => void;
  onQuantityChange: (index: number, nextQuantity: QuantityInputValue) => void;
  onDiscountChange: (index: number, nextDiscount: number) => void;
  onRemoveLine: (index: number) => void;
  footer?: ReactNode;
}

export interface PurchaseDocumentLineRow {
  id: string;
  productId: string;
  productCode: string;
  productName: string;
  notes: string;
  quantity: QuantityInputValue;
  quantityError?: string | null;
  unitPrice: string;
  discountType: 'PERCENTAGE' | 'FIXED_AMOUNT';
  discountValue: number;
  lineTotal: number;
  isMissingPrice: boolean;
}

export interface PurchaseDocumentLineItemsProps {
  mode: 'purchase';
  title: string;
  description?: string;
  rows: PurchaseDocumentLineRow[];
  onAddEmptyLine: () => void;
  onChooseProduct: (lineId: string, product: Product) => void;
  onUpdateLine: (
    lineId: string,
    patch: Partial<{
      notes: string;
      quantity: QuantityInputValue;
      unitPrice: string;
      discountType: 'PERCENTAGE' | 'FIXED_AMOUNT';
      discountValue: number;
    }>,
  ) => void;
  onRemoveLine: (lineId: string) => void;
  footer?: ReactNode;
}

export type DocumentLineItemsTableProps =
  | SalesDocumentLineItemsProps
  | PurchaseDocumentLineItemsProps;

export function DocumentLineItemsTable(props: DocumentLineItemsTableProps) {
  // Render stacked mobile/tablet cards below `lg` (1024px) where the 780px+ table overflows,
  // while keeping a single DOM tree (no duplicate inputs/labels/ARIA alerts).
  const isCompactLayout = useMediaQuery('(max-width: 1023px)');

  if (props.mode === 'purchase') {
    const {
      title,
      description,
      rows,
      onAddEmptyLine,
      onChooseProduct,
      onUpdateLine,
      onRemoveLine,
      footer,
    } = props;

    return (
      <Card className="shadow-2xs overflow-visible border-slate-200/90">
        <CardHeader className="py-3 px-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="min-w-0">
            <CardTitle className="flex items-center gap-2 text-sm font-semibold text-slate-900">
              <Package className="h-4 w-4 text-primary shrink-0" />
              <span>
                {title} ({rows.length})
              </span>
            </CardTitle>
            {description && <p className="mt-0.5 text-xs text-slate-500">{description}</p>}
          </div>
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={onAddEmptyLine}
            shortcut={['Alt', 'A']}
            shortcutLabel="Add Product"
            className="h-8 gap-1.5 text-xs font-semibold shrink-0 self-start sm:self-auto"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Add Product</span>
          </Button>
        </CardHeader>

        <CardContent className="p-0">
          {isCompactLayout ? (
            <div className="p-3 space-y-3 bg-slate-50/40" data-testid="line-items-mobile-cards">
              {rows.map((line, idx) => (
                <div
                  key={line.id}
                  className="rounded-xl border border-slate-200/90 bg-white p-3.5 shadow-2xs space-y-3"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700">
                      <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-slate-100 px-1.5 font-mono text-[10.5px] font-semibold text-slate-600">
                        {idx + 1}
                      </span>
                      <span>Item #{idx + 1}</span>
                    </span>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-sm"
                      aria-label="Remove product line"
                      disabled={rows.length === 1}
                      onClick={() => onRemoveLine(line.id)}
                      className="h-8 w-8 -mr-1"
                    >
                      <Trash2 className="h-4 w-4 text-rose-600" />
                    </Button>
                  </div>

                  <div className="space-y-2">
                    <ProductSelector
                      mode="row"
                      hidePrice
                      hideStock
                      selectedProductId={line.productId}
                      selectedProductLabel={
                        line.productId ? `${line.productCode} · ${line.productName}` : undefined
                      }
                      onSelect={(product) => onChooseProduct(line.id, product)}
                      placeholder="Search product by name, SKU, or barcode..."
                    />
                    <Input
                      maxLength={2000}
                      placeholder="Optional line notes"
                      value={line.notes}
                      onChange={(event) => onUpdateLine(line.id, { notes: event.target.value })}
                      className="h-9 text-xs"
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-2.5 items-start">
                    <div className="min-w-0">
                      <label className="block text-[11px] font-medium text-slate-500 mb-1">
                        Qty <span className="text-rose-500">*</span>
                      </label>
                      <Input
                        type="number"
                        inputMode="numeric"
                        min={1}
                        step={1}
                        placeholder="Qty"
                        value={line.quantity}
                        aria-label={`Quantity for ${line.productName || `line ${idx + 1}`}`}
                        aria-invalid={Boolean(line.quantityError)}
                        onChange={(event) =>
                          onUpdateLine(line.id, {
                            quantity: parseQuantityInput(event.target.value),
                          })
                        }
                        className={cn(
                          'h-10 text-right font-mono text-xs',
                          line.quantityError &&
                            'border-rose-500 bg-rose-50/70 text-rose-900 focus-visible:ring-rose-400',
                        )}
                      />
                      {line.quantityError && (
                        <p role="alert" className="mt-1 text-[10.5px] font-medium text-rose-600 leading-tight">
                          {line.quantityError}
                        </p>
                      )}
                    </div>

                    <div className="min-w-0">
                      <label className="block text-[11px] font-medium text-slate-500 mb-1">
                        Unit Price (LKR) <span className="text-rose-500">*</span>
                      </label>
                      <Input
                        type="number"
                        inputMode="decimal"
                        min="0.01"
                        step="0.0001"
                        placeholder="Enter price"
                        value={line.unitPrice}
                        onChange={(event) =>
                          onUpdateLine(line.id, { unitPrice: event.target.value })
                        }
                        className={cn(
                          'h-10 text-right font-mono text-xs',
                          line.isMissingPrice &&
                            'border-rose-400 focus-visible:ring-rose-400',
                        )}
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-[11px] font-medium text-slate-500 mb-1">
                      Discount
                    </label>
                    <div className="flex gap-1.5">
                      <select
                        value={line.discountType}
                        onChange={(event) =>
                          onUpdateLine(line.id, {
                            discountType: event.target.value as 'PERCENTAGE' | 'FIXED_AMOUNT',
                          })
                        }
                        className="h-9 w-20 shrink-0 rounded-md border border-slate-300 bg-white px-2 text-xs"
                      >
                        <option value="PERCENTAGE">%</option>
                        <option value="FIXED_AMOUNT">LKR</option>
                      </select>
                      <Input
                        type="number"
                        inputMode="decimal"
                        min={0}
                        step="0.0001"
                        max={line.discountType === 'PERCENTAGE' ? 100 : undefined}
                        value={line.discountValue}
                        onChange={(event) =>
                          onUpdateLine(line.id, {
                            discountValue: Math.max(0, Number.parseFloat(event.target.value) || 0),
                          })
                        }
                        aria-label="Line discount"
                        className="h-9 flex-1 min-w-0 text-right font-mono text-xs"
                      />
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-2 border-t border-slate-100 pt-2.5">
                    <span className="text-xs font-medium text-slate-600">Line Total (LKR)</span>
                    <span className="font-mono text-sm font-bold text-slate-900 tabular-nums">
                      {formatCurrency(line.lineTotal, 'LKR')}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="overflow-x-auto md:overflow-visible">
              <table className="w-full min-w-[780px] text-xs tabular-nums">
                <thead className="bg-slate-50/90 border-b border-slate-200 text-slate-500 text-[11px] uppercase tracking-wide">
                  <tr>
                    <th className="py-2.5 px-3 text-center w-10">#</th>
                    <th className="py-2.5 px-3 text-left font-semibold">Product &amp; Notes</th>
                    <th className="py-2.5 px-3 text-right font-semibold w-28">Qty *</th>
                    <th className="py-2.5 px-3 text-right font-semibold w-40">Unit Price (LKR) *</th>
                    <th className="py-2.5 px-3 text-left font-semibold w-40">Discount</th>
                    <th className="py-2.5 px-4 text-right font-semibold w-36">Line Total (LKR)</th>
                    <th className="py-2.5 px-2 w-10" />
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {rows.map((line, idx) => (
                    <tr key={line.id} className="hover:bg-slate-50/60 transition-colors">
                      <td className="py-3 px-3 text-center font-mono text-slate-400 align-top pt-4">
                        {idx + 1}
                      </td>
                      <td className="py-3 px-3 space-y-1.5 align-top">
                        <ProductSelector
                          mode="row"
                          hidePrice
                          hideStock
                          selectedProductId={line.productId}
                          selectedProductLabel={
                            line.productId ? `${line.productCode} · ${line.productName}` : undefined
                          }
                          onSelect={(product) => onChooseProduct(line.id, product)}
                          placeholder="Search product by name, SKU, or barcode..."
                        />
                        <Input
                          maxLength={2000}
                          placeholder="Optional line notes"
                          value={line.notes}
                          onChange={(event) => onUpdateLine(line.id, { notes: event.target.value })}
                          className="h-8 text-xs"
                        />
                      </td>
                      <td className="py-3 px-3 align-top">
                        <Input
                          type="number"
                          min={1}
                          step={1}
                          placeholder="Qty"
                          value={line.quantity}
                          aria-label={`Quantity for ${line.productName || `line ${idx + 1}`}`}
                          aria-invalid={Boolean(line.quantityError)}
                          onChange={(event) =>
                            onUpdateLine(line.id, {
                              quantity: parseQuantityInput(event.target.value),
                            })
                          }
                          className={cn(
                            'h-9 text-right font-mono text-xs',
                            line.quantityError &&
                              'border-rose-500 bg-rose-50/70 text-rose-900 focus-visible:ring-rose-400',
                          )}
                        />
                        {line.quantityError && (
                          <p role="alert" className="mt-1 text-[10.5px] font-medium text-rose-600 leading-tight text-right">
                            {line.quantityError}
                          </p>
                        )}
                      </td>
                      <td className="py-3 px-3 align-top">
                        <Input
                          type="number"
                          min="0.01"
                          step="0.0001"
                          placeholder="Enter price"
                          value={line.unitPrice}
                          onChange={(event) =>
                            onUpdateLine(line.id, { unitPrice: event.target.value })
                          }
                          className={cn(
                            'h-9 text-right font-mono text-xs',
                            line.isMissingPrice &&
                              'border-rose-400 focus-visible:ring-rose-400',
                          )}
                        />
                      </td>
                      <td className="py-3 px-3 align-top">
                        <div className="flex gap-1">
                          <select
                            value={line.discountType}
                            onChange={(event) =>
                              onUpdateLine(line.id, {
                                discountType: event.target.value as 'PERCENTAGE' | 'FIXED_AMOUNT',
                              })
                            }
                            className="h-9 rounded-md border border-slate-300 bg-white px-1.5 text-xs"
                          >
                            <option value="PERCENTAGE">%</option>
                            <option value="FIXED_AMOUNT">LKR</option>
                          </select>
                          <Input
                            type="number"
                            min={0}
                            step="0.0001"
                            max={line.discountType === 'PERCENTAGE' ? 100 : undefined}
                            value={line.discountValue}
                            onChange={(event) =>
                              onUpdateLine(line.id, {
                                discountValue: Math.max(0, Number.parseFloat(event.target.value) || 0),
                              })
                            }
                            aria-label="Line discount"
                            className="h-9 text-right font-mono text-xs"
                          />
                        </div>
                      </td>
                      <td className="py-3 px-4 text-right font-mono font-semibold text-slate-900 align-top pt-4">
                        {formatCurrency(line.lineTotal, 'LKR')}
                      </td>
                      <td className="py-3 px-2 text-center align-top pt-3.5">
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon-sm"
                          aria-label="Remove product line"
                          disabled={rows.length === 1}
                          onClick={() => onRemoveLine(line.id)}
                        >
                          <Trash2 className="h-4 w-4 text-rose-600" />
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {footer}
        </CardContent>
      </Card>
    );
  }

  // Sales Order & Quotation Mode (Clean, minimal, NO VAT column, clear batch vs total stock)
  const {
    title,
    emptyMessage = 'No products added yet. Search by name, SKU, or barcode above to add items.',
    searchPlaceholder = 'Search & add product by name, SKU, or barcode... (Alt+A)',
    searchInputRef,
    rows,
    onAddProduct,
    onSelectBatch,
    onQuantityChange,
    onDiscountChange,
    onRemoveLine,
    footer,
  } = props;

  return (
    <Card className="shadow-2xs overflow-visible border-slate-200/90">
      <CardHeader className="py-3 px-3.5 sm:px-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-2 min-w-0">
          <Package className="h-4 w-4 text-primary shrink-0" />
          <CardTitle className="text-sm sm:text-base font-semibold text-slate-900">
            {title} ({rows.length})
          </CardTitle>
        </div>
        <div className="w-full sm:w-96 flex items-center gap-2">
          <ProductSelector
            inputRef={searchInputRef}
            onSelect={onAddProduct}
            placeholder={searchPlaceholder}
          />
        </div>
      </CardHeader>

      <CardContent className="p-0">
        {rows.length === 0 ? (
          <div className="p-6 sm:p-8 text-center text-xs text-slate-400">
            <Package className="h-7 w-7 text-slate-300 mx-auto mb-2" />
            <p className="font-medium text-slate-600">{emptyMessage}</p>
            <p className="mt-1 hidden sm:block text-[11px] text-slate-400">
              Press <kbd className="rounded-[3px] border border-slate-200 bg-slate-50 px-1 py-[1px] font-mono text-[9px] font-normal text-slate-500">Alt + A</kbd> anytime to search and add a product.
            </p>
          </div>
        ) : isCompactLayout ? (
          <div className="p-3 space-y-3 bg-slate-50/40" data-testid="line-items-mobile-cards">
            {rows.map((row, idx) => {
              const batchCap = row.selectedBatchId ? row.selectedBatchAvailable : 0;
              const maxAllowedQty =
                row.enforceBatchStockCap !== false && batchCap > 0 ? batchCap : undefined;
              const numericQty = typeof row.quantity === 'number' ? row.quantity : 0;
              const isExceeding =
                row.enforceBatchStockCap !== false && batchCap > 0 && numericQty > batchCap;

              return (
                <div
                  key={row.id}
                  className={cn(
                    'rounded-xl border bg-white p-3.5 shadow-2xs space-y-3 transition-colors',
                    row.isBelowFloor
                      ? 'border-rose-300 bg-rose-50/35'
                      : row.isExcessDiscount
                        ? 'border-amber-300/90 bg-amber-50/25'
                        : 'border-slate-200/90',
                  )}
                >
                  {/* Card Header: Index, Product Name/SKU, Remove Action */}
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-start gap-2.5 min-w-0 flex-1">
                      <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-slate-100 px-1.5 font-mono text-[10.5px] font-semibold text-slate-600 shrink-0 mt-0.5">
                        {idx + 1}
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="font-semibold text-sm text-slate-900 leading-snug break-words">
                          {row.productName}
                        </div>
                        <div className="text-[11px] text-slate-500 font-mono mt-0.5 break-all">
                          {row.sku} · {row.uomCode}
                        </div>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => onRemoveLine(idx)}
                      className="shrink-0 -mr-1 -mt-1 p-2 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 cursor-pointer transition-colors"
                      title="Remove line"
                      aria-label={`Remove ${row.productName}`}
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>

                  {/* Batch Selection & Clear Stock Availability Comparison */}
                  <div className="rounded-lg bg-slate-50/90 border border-slate-200/80 p-2.5 space-y-2">
                    <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                      <Boxes className="h-3.5 w-3.5 text-primary shrink-0" />
                      <span>Batch &amp; Availability</span>
                    </div>

                    {row.eligibleBatches.length > 0 ? (
                      <select
                        value={row.selectedBatchId || ''}
                        onChange={(e) => onSelectBatch(idx, e.target.value)}
                        aria-label={`Select batch for ${row.productName}`}
                        className="h-10 w-full min-w-0 rounded-md border border-slate-200 bg-white px-2.5 text-xs font-mono text-slate-800 focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
                      >
                        {!row.selectedBatchId && (
                          <option value="" disabled>
                            Select batch…
                          </option>
                        )}
                        {row.eligibleBatches.map((b) => (
                          <option key={b.id} value={b.id}>
                            {b.batchNumber} ({b.availableQuantity} avail · {formatCurrency(b.sellingPrice)})
                          </option>
                        ))}
                      </select>
                    ) : (
                      <span className="text-xs text-rose-600 font-medium block">
                        No eligible batch available
                      </span>
                    )}

                    <div className="flex flex-wrap items-center gap-1.5">
                      {row.selectedBatchId && (
                        <div className="inline-flex flex-wrap items-center gap-x-1 gap-y-0.5 rounded-md bg-emerald-50 border border-emerald-200/80 px-2 py-1 text-[11px] text-emerald-800">
                          <span>Selected batch avail:</span>
                          <span className="font-mono font-bold tabular-nums">
                            {row.selectedBatchAvailable.toLocaleString()} {row.uomCode}
                          </span>
                        </div>
                      )}
                      <div className="inline-flex flex-wrap items-center gap-x-1 gap-y-0.5 rounded-md bg-white border border-slate-200/90 px-2 py-1 text-[11px] text-slate-600">
                        <span>All batches stock:</span>
                        <span className="font-mono font-semibold text-slate-800 tabular-nums">
                          {row.totalEligibleAvailable.toLocaleString()} {row.uomCode}
                        </span>
                        {row.eligibleBatches.length > 1 && (
                          <span className="text-slate-400">
                            ({row.eligibleBatches.length} batches)
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Unit Price & Quantity (Clean 2-column grid) */}
                  <div className="grid grid-cols-2 gap-2.5 items-start">
                    <div className="min-w-0">
                      <span className="block text-[11px] font-medium text-slate-500 mb-1">
                        Unit Price
                      </span>
                      <div className="min-h-10 flex items-center rounded-md border border-slate-200/80 bg-slate-50/70 px-2.5 py-1.5 font-mono text-xs font-semibold text-slate-900 tabular-nums">
                        {row.selectedBatchId ? (
                          <span className="truncate">{formatCurrency(row.unitPrice)}</span>
                        ) : (
                          <span className="text-slate-400 font-sans font-normal">Select batch</span>
                        )}
                      </div>
                      {row.isBelowFloor && row.floorPrice !== undefined && (
                        <span className="inline-block mt-1 text-[10px] font-bold text-rose-700 bg-rose-50 border border-rose-300 rounded px-1.5 py-0.5">
                          Below Floor ({formatCurrency(row.floorPrice)})
                        </span>
                      )}
                    </div>

                    <div className="min-w-0">
                      <label className="block text-[11px] font-medium text-slate-500 mb-1">
                        Qty <span className="text-rose-500">*</span>
                      </label>
                      <Input
                        type="number"
                        inputMode="numeric"
                        min={1}
                        step={1}
                        max={maxAllowedQty}
                        placeholder="Qty"
                        value={row.quantity}
                        aria-invalid={Boolean(row.quantityError || isExceeding)}
                        onChange={(e) => {
                          const parsed = parseQuantityInput(e.target.value);
                          if (
                            parsed !== '' &&
                            Number.isInteger(parsed) &&
                            parsed > 0 &&
                            maxAllowedQty !== undefined &&
                            parsed > maxAllowedQty
                          ) {
                            onQuantityChange(idx, maxAllowedQty);
                            return;
                          }
                          onQuantityChange(idx, parsed);
                        }}
                        aria-label={`Quantity for ${row.productName}`}
                        className={cn(
                          'w-full h-10 text-sm text-center tabular-nums font-mono bg-white',
                          (row.quantityError || isExceeding) &&
                            'border-rose-500 bg-rose-50 text-rose-800 font-bold focus-visible:ring-rose-500',
                        )}
                      />
                      {row.quantityError ? (
                        <p role="alert" className="mt-1 text-[10.5px] font-medium text-rose-600 leading-tight">
                          {row.quantityError}
                        </p>
                      ) : (
                        row.selectedBatchId && (
                          <span
                            className={cn(
                              'text-[10.5px] block mt-1 font-mono',
                              isExceeding ? 'text-rose-600 font-bold' : 'text-slate-400',
                            )}
                          >
                            {isExceeding ? `Max ${batchCap}` : `Batch max: ${batchCap}`}
                          </span>
                        )
                      )}
                    </div>
                  </div>

                  {/* Discount % & Quick Loyalty Tiers */}
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-medium text-slate-500">Discount (%)</span>
                      {row.isBelowFloor ? (
                        <span className="text-[10.5px] text-rose-700 font-bold bg-rose-50 border border-rose-200 rounded px-1.5 py-0.5">
                          Blocked — Below Floor
                        </span>
                      ) : row.isExcessDiscount ? (
                        <span className="text-[10.5px] text-amber-700 font-semibold bg-amber-50 border border-amber-200 rounded px-1.5 py-0.5">
                          Approval Req.
                        </span>
                      ) : null}
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <div className="relative w-24 shrink-0">
                        <Input
                          type="number"
                          inputMode="decimal"
                          min={0}
                          max={100}
                          step="0.5"
                          value={row.discountPercentage}
                          onChange={(e) => {
                            const parsed = Number.parseFloat(e.target.value);
                            const safe = Number.isFinite(parsed)
                              ? Math.max(0, Math.min(100, parsed))
                              : 0;
                            onDiscountChange(idx, safe);
                          }}
                          aria-label={`Discount percentage for ${row.productName}`}
                          className={cn(
                            'h-9 w-full pr-7 text-xs text-center tabular-nums font-mono bg-white',
                            row.isBelowFloor
                              ? 'border-rose-500 bg-rose-50 text-rose-800 font-bold focus-visible:ring-rose-500'
                              : row.isExcessDiscount &&
                                'border-amber-400 bg-amber-50 text-amber-900 font-semibold',
                          )}
                        />
                        <span className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-xs text-slate-400">
                          %
                        </span>
                      </div>

                      {row.configuredDiscountLevels.length > 0 && (
                        <div className="flex flex-wrap items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => onDiscountChange(idx, 0)}
                            className={cn(
                              'px-2.5 py-1.5 text-[11px] rounded-md font-medium cursor-pointer transition-colors',
                              row.discountPercentage === 0
                                ? 'bg-slate-700 text-white'
                                : 'bg-slate-100 text-slate-600 hover:bg-slate-200',
                            )}
                          >
                            0%
                          </button>
                          {row.allowedDiscountLevels.map((lvl) => (
                            <button
                              key={lvl}
                              type="button"
                              onClick={() => onDiscountChange(idx, lvl)}
                              className={cn(
                                'px-2.5 py-1.5 text-[11px] rounded-md font-medium cursor-pointer transition-colors',
                                row.discountPercentage === lvl
                                  ? 'bg-emerald-600 text-white'
                                  : 'bg-emerald-50 text-emerald-700 border border-emerald-200 hover:bg-emerald-100',
                              )}
                              title={row.discountTooltip}
                            >
                              {lvl}%
                            </button>
                          ))}
                          {row.configuredDiscountLevels
                            .filter((lvl) => !row.allowedDiscountLevels.includes(lvl))
                            .map((lvl) => (
                              <button
                                key={lvl}
                                type="button"
                                onClick={() => onDiscountChange(idx, lvl)}
                                className={cn(
                                  'px-2.5 py-1.5 text-[11px] rounded-md font-medium cursor-pointer transition-colors',
                                  row.discountPercentage === lvl
                                    ? 'bg-amber-600 text-white'
                                    : 'bg-amber-50 text-amber-700 border border-amber-200 hover:bg-amber-100',
                                )}
                                title="Requires Management Approval"
                              >
                                {lvl}%*
                              </button>
                            ))}
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Line Total Footer Strip */}
                  <div className="flex items-center justify-between gap-2 border-t border-slate-100 pt-2.5">
                    <div className="min-w-0">
                      <span className="text-xs font-medium text-slate-600 block">Line Total</span>
                      {row.discountAmount > 0 && (
                        <span className="text-[11px] font-mono text-emerald-600 block">
                          -{formatCurrency(row.discountAmount)}
                        </span>
                      )}
                    </div>
                    <span className="text-sm font-bold font-mono text-slate-900 tabular-nums shrink-0">
                      {formatCurrency(row.lineTotal)}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs tabular-nums min-w-[780px]">
              <thead className="bg-slate-50/90 border-b border-slate-200 text-slate-500 text-[11px] uppercase tracking-wide">
                <tr>
                  <th className="py-2.5 px-3 text-center w-9">#</th>
                  <th className="py-2.5 px-4 text-left font-semibold">Product</th>
                  <th className="py-2.5 px-3 text-left font-semibold min-w-[210px]">Batch &amp; Availability</th>
                  <th className="py-2.5 px-3 text-right font-semibold w-[120px]">Unit Price</th>
                  <th className="py-2.5 px-3 text-center font-semibold w-[116px]">Qty *</th>
                  <th className="py-2.5 px-3 text-center font-semibold min-w-[140px]">Discount</th>
                  <th className="py-2.5 px-4 text-right font-semibold w-[130px]">Line Total</th>
                  <th className="py-2.5 px-2 text-center w-[40px]" />
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {rows.map((row, idx) => {
                  const batchCap = row.selectedBatchId ? row.selectedBatchAvailable : 0;
                  const maxAllowedQty =
                    row.enforceBatchStockCap !== false && batchCap > 0 ? batchCap : undefined;
                  const numericQty = typeof row.quantity === 'number' ? row.quantity : 0;
                  const isExceeding =
                    row.enforceBatchStockCap !== false && batchCap > 0 && numericQty > batchCap;

                  return (
                    <tr
                      key={row.id}
                      className={cn(
                        'hover:bg-slate-50/60 transition-colors',
                        row.isBelowFloor ? 'bg-rose-50/40' : row.isExcessDiscount && 'bg-amber-50/25',
                      )}
                    >
                      <td className="py-3 px-3 text-center font-mono text-slate-400 align-top pt-3.5">
                        {idx + 1}
                      </td>

                      {/* Product details + Total available across all eligible batches directly below */}
                      <td className="py-3 px-4 align-top">
                        <div className="font-semibold text-slate-900 leading-snug">
                          {row.productName}
                        </div>
                        <div className="text-[11px] text-slate-500 font-mono mt-0.5">
                          {row.sku} · {row.uomCode}
                        </div>
                        <div className="mt-1.5 inline-flex items-center gap-1.5 rounded-md bg-slate-100/90 px-2 py-0.5 text-[10.5px] text-slate-600 border border-slate-200/80">
                          <span>All batches stock:</span>
                          <span className="font-mono font-semibold text-slate-800">
                            {row.totalEligibleAvailable.toLocaleString()} {row.uomCode}
                          </span>
                          {row.eligibleBatches.length > 1 && (
                            <span className="text-slate-400">
                              ({row.eligibleBatches.length} batches)
                            </span>
                          )}
                        </div>
                      </td>

                      {/* Batch selection + Selected batch available qty clearly distinguished */}
                      <td className="py-3 px-3 align-top">
                        {row.eligibleBatches.length > 0 ? (
                          <div className="space-y-1.5">
                            <div className="flex items-center gap-1.5">
                              <Boxes className="h-3.5 w-3.5 text-primary shrink-0" />
                              <select
                                value={row.selectedBatchId || ''}
                                onChange={(e) => onSelectBatch(idx, e.target.value)}
                                aria-label={`Select batch for ${row.productName}`}
                                className="h-8 w-full max-w-[225px] rounded-md border border-slate-200 bg-white px-2 text-[11px] font-mono text-slate-800 focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
                              >
                                {!row.selectedBatchId && (
                                  <option value="" disabled>
                                    Select batch…
                                  </option>
                                )}
                                {row.eligibleBatches.map((b) => (
                                  <option key={b.id} value={b.id}>
                                    {b.batchNumber} ({b.availableQuantity} avail · {formatCurrency(b.sellingPrice)})
                                  </option>
                                ))}
                              </select>
                            </div>
                            {row.selectedBatchId && (
                              <div className="inline-flex items-center gap-1 rounded-md bg-emerald-50 border border-emerald-200/80 px-2 py-0.5 text-[10.5px] text-emerald-800">
                                <span>Selected batch avail:</span>
                                <span className="font-mono font-bold">
                                  {row.selectedBatchAvailable.toLocaleString()} {row.uomCode}
                                </span>
                              </div>
                            )}
                          </div>
                        ) : (
                          <span className="text-[11px] text-rose-600 font-medium block">
                            No eligible batch available
                          </span>
                        )}
                      </td>

                      {/* Unit Price */}
                      <td className="py-3 px-3 text-right font-mono text-slate-800 align-top pt-3.5">
                        <div>
                          {row.selectedBatchId ? (
                            formatCurrency(row.unitPrice)
                          ) : (
                            <span className="text-slate-400 font-sans">Select batch</span>
                          )}
                        </div>
                        {row.isBelowFloor && row.floorPrice !== undefined && (
                          <span className="inline-block mt-1 text-[9.5px] font-bold text-rose-700 bg-rose-50 border border-rose-300 rounded px-1 py-0.5 whitespace-nowrap">
                            Below Floor ({formatCurrency(row.floorPrice)})
                          </span>
                        )}
                      </td>

                      {/* Quantity (Empty by default; strictly capped at selected batch available stock) */}
                      <td className="py-3 px-3 text-center align-top">
                        <Input
                          type="number"
                          min={1}
                          step={1}
                          max={maxAllowedQty}
                          placeholder="Qty"
                          value={row.quantity}
                          aria-invalid={Boolean(row.quantityError || isExceeding)}
                          onChange={(e) => {
                            const parsed = parseQuantityInput(e.target.value);
                            if (
                              parsed !== '' &&
                              Number.isInteger(parsed) &&
                              parsed > 0 &&
                              maxAllowedQty !== undefined &&
                              parsed > maxAllowedQty
                            ) {
                              onQuantityChange(idx, maxAllowedQty);
                              return;
                            }
                            onQuantityChange(idx, parsed);
                          }}
                          aria-label={`Quantity for ${row.productName}`}
                          className={cn(
                            'w-20 h-8 text-xs text-center mx-auto tabular-nums font-mono',
                            (row.quantityError || isExceeding) &&
                              'border-rose-500 bg-rose-50 text-rose-800 font-bold focus-visible:ring-rose-500',
                          )}
                        />
                        {row.quantityError ? (
                          <p role="alert" className="mt-1 text-[10.5px] font-medium text-rose-600 leading-tight">
                            {row.quantityError}
                          </p>
                        ) : (
                          row.selectedBatchId && (
                            <span
                              className={cn(
                                'text-[10px] block mt-1 font-mono whitespace-nowrap',
                                isExceeding ? 'text-rose-600 font-bold' : 'text-slate-400',
                              )}
                            >
                              {isExceeding
                                ? `Max ${batchCap}`
                                : `Batch max: ${batchCap}`}
                            </span>
                          )
                        )}
                      </td>

                      {/* Discount % + Quick Loyalty Levels */}
                      <td className="py-3 px-3 text-center align-top">
                        <div className="flex items-center justify-center gap-1">
                          <Input
                            type="number"
                            min={0}
                            max={100}
                            step="0.5"
                            value={row.discountPercentage}
                            onChange={(e) => {
                              const parsed = Number.parseFloat(e.target.value);
                              const safe = Number.isFinite(parsed)
                                ? Math.max(0, Math.min(100, parsed))
                                : 0;
                              onDiscountChange(idx, safe);
                            }}
                            aria-label={`Discount percentage for ${row.productName}`}
                            className={cn(
                              'w-16 h-8 text-xs text-center tabular-nums font-mono',
                              row.isBelowFloor
                                ? 'border-rose-500 bg-rose-50 text-rose-800 font-bold focus-visible:ring-rose-500'
                                : row.isExcessDiscount &&
                                  'border-amber-400 bg-amber-50 text-amber-900 font-semibold',
                            )}
                          />
                          <span className="text-slate-400">%</span>
                        </div>

                        {row.configuredDiscountLevels.length > 0 && (
                          <div className="flex flex-wrap justify-center gap-1 mt-1.5 max-w-[145px] mx-auto">
                            <button
                              type="button"
                              onClick={() => onDiscountChange(idx, 0)}
                              className={cn(
                                'px-1.5 py-0.5 text-[10px] rounded font-medium cursor-pointer transition-colors',
                                row.discountPercentage === 0
                                  ? 'bg-slate-700 text-white'
                                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200',
                              )}
                            >
                              0%
                            </button>
                            {row.allowedDiscountLevels.map((lvl) => (
                              <button
                                key={lvl}
                                type="button"
                                onClick={() => onDiscountChange(idx, lvl)}
                                className={cn(
                                  'px-1.5 py-0.5 text-[10px] rounded font-medium cursor-pointer transition-colors',
                                  row.discountPercentage === lvl
                                    ? 'bg-emerald-600 text-white'
                                    : 'bg-emerald-50 text-emerald-700 border border-emerald-200 hover:bg-emerald-100',
                                )}
                                title={row.discountTooltip}
                              >
                                {lvl}%
                              </button>
                            ))}
                            {row.configuredDiscountLevels
                              .filter((lvl) => !row.allowedDiscountLevels.includes(lvl))
                              .map((lvl) => (
                                <button
                                  key={lvl}
                                  type="button"
                                  onClick={() => onDiscountChange(idx, lvl)}
                                  className={cn(
                                    'px-1.5 py-0.5 text-[10px] rounded font-medium cursor-pointer transition-colors',
                                    row.discountPercentage === lvl
                                      ? 'bg-amber-600 text-white'
                                      : 'bg-amber-50 text-amber-700 border border-amber-200 hover:bg-amber-100',
                                  )}
                                  title="Requires Management Approval"
                                >
                                  {lvl}%*
                                </button>
                              ))}
                          </div>
                        )}

                        {row.isBelowFloor ? (
                          <span className="text-[10px] text-rose-700 font-bold block mt-1">
                            Blocked — Below Floor
                          </span>
                        ) : row.isExcessDiscount ? (
                          <span className="text-[10px] text-amber-700 font-semibold block mt-1">
                            Approval Req.
                          </span>
                        ) : null}
                      </td>

                      {/* Line Total (Net, no VAT) */}
                      <td className="py-3 px-4 text-right font-mono align-top pt-3.5">
                        <div className="font-semibold text-slate-900">
                          {formatCurrency(row.lineTotal)}
                        </div>
                        {row.discountAmount > 0 && (
                          <div className="text-[10.5px] text-emerald-600 mt-0.5">
                            -{formatCurrency(row.discountAmount)}
                          </div>
                        )}
                      </td>

                      {/* Remove Line */}
                      <td className="py-3 px-2 text-center align-top pt-3">
                        <button
                          type="button"
                          onClick={() => onRemoveLine(idx)}
                          className="text-slate-400 hover:text-rose-600 p-1 rounded cursor-pointer transition-colors"
                          title="Remove line"
                          aria-label={`Remove ${row.productName}`}
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        {footer}
      </CardContent>
    </Card>
  );
}
