import { useEffect, useState } from 'react';
import { Quotation, ConvertedOrderPayload } from '../../types/quotation';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '../../components/ui/dialog';
import { Button } from '../../components/ui/button';
import { Input } from '../../components/ui/input';
import { formatCurrency } from '../../utils/formatters';
import { ShoppingCart, CheckCircle, ArrowRight, ShieldCheck } from 'lucide-react';
import { productsApi } from '../../api/products/products.api';

type BatchChoice = { id: string; batchNumber: string; availableQuantity: number; sellingPrice: number; status: string };

interface QuotationConvertModalProps {
  isOpen: boolean;
  onClose: () => void;
  quotation: Quotation;
  onConfirmConvert: (details: {
    deliveryAddress?: string;
    deliveryDate?: string;
    customerPoNumber?: string;
    expectedVersion?: number;
    batchSelections?: Array<{ quotationItemId: string; stockBatchId: string }>;
  }) => Promise<ConvertedOrderPayload>;
  onSuccess?: (result: ConvertedOrderPayload) => void;
}

export function QuotationConvertModal({
  isOpen,
  onClose,
  quotation,
  onConfirmConvert,
  onSuccess,
}: QuotationConvertModalProps) {
  const [deliveryAddress, setDeliveryAddress] = useState(quotation.customerAddressSnapshot || '');
  const [deliveryDate, setDeliveryDate] = useState(
    new Date(Date.now() + 3 * 86400000).toISOString().split('T')[0]
  );
  const [customerPoNumber, setCustomerPoNumber] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [convertedOrder, setConvertedOrder] = useState<ConvertedOrderPayload | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [batchesByProduct, setBatchesByProduct] = useState<Record<string, BatchChoice[]>>({});
  const [isLoadingBatches, setIsLoadingBatches] = useState(false);
  const [batchSelections, setBatchSelections] = useState<Record<string, string>>(() => Object.fromEntries(
    quotation.items.map((item) => [item.id, item.stockBatchId ?? '']),
  ));
  const hasInsufficientSelectedBatch = quotation.items.some((item) => {
    const selectedId = batchSelections[item.id] || item.stockBatchId;
    const selected = (batchesByProduct[item.productId] ?? []).find((batch) => batch.id === selectedId);
    return !selected || selected.availableQuantity < item.quantity;
  });

  useEffect(() => {
    if (!isOpen) return;
    let active = true;
    setIsLoadingBatches(true);
    void Promise.all([...new Set(quotation.items.map((item) => item.productId))].map(async (productId) => {
      try {
        const response = await productsApi.getOrderableBatches(productId);
        return [productId, (response.batches ?? [])
          .filter((batch) => batch.status === 'ACTIVE' && batch.availableQuantity > 0)
          .map((batch) => ({ id: batch.id, batchNumber: batch.batchNumber, availableQuantity: batch.availableQuantity, sellingPrice: batch.sellingPrice, status: batch.status }))] as const;
      } catch {
        return [productId, []] as const;
      }
    })).then((entries) => {
      if (active) {
        setBatchesByProduct(Object.fromEntries(entries));
        setIsLoadingBatches(false);
      }
    });
    return () => { active = false; };
  }, [isOpen, quotation]);

  const handleConvert = async () => {
    try {
      setIsSubmitting(true);
      setError(null);
      const res = await onConfirmConvert({
        deliveryAddress,
        deliveryDate,
        customerPoNumber: customerPoNumber.trim() || undefined,
        expectedVersion: quotation.version,
        batchSelections: quotation.items.map((item) => ({
          quotationItemId: item.id,
          stockBatchId: batchSelections[item.id] || item.stockBatchId || '',
        })).filter((selection) => Boolean(selection.stockBatchId)),
      });
      setConvertedOrder(res);
      if (onSuccess) {
        onSuccess(res);
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to convert quotation to order.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleClose = () => {
    setConvertedOrder(null);
    setError(null);
    onClose();
  };

  return (
    <Dialog open={isOpen} onOpenChange={handleClose}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-slate-900">
            <ShoppingCart className="h-5 w-5 text-primary" />
            Convert Quotation to Sales Order
          </DialogTitle>
          <DialogDescription>
            Generate an official enterprise Sales Order directly from Quotation{' '}
            <strong className="font-mono text-slate-800">{quotation.quotationNumber}</strong>.
          </DialogDescription>
        </DialogHeader>

        {convertedOrder ? (
          <div className="space-y-4 py-3">
            <div className="rounded-lg bg-emerald-50 border border-emerald-200 p-4 text-center">
              <CheckCircle className="h-10 w-10 text-emerald-600 mx-auto mb-2" />
              <h3 className="font-bold text-emerald-900 text-base">Order Converted Successfully!</h3>
              <p className="text-xs text-emerald-700 mt-1">
                Sales Order <span className="font-mono font-bold">{convertedOrder.orderNumber}</span> has been created
                as a draft using the selected batch prices.
              </p>
            </div>

            {convertedOrder.requiresPriceConfirmation && (
              <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
                Revised batch prices are on the draft. Communicate the changes to the customer and record their confirmation on the order before submission for approval.
              </div>
            )}

            <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs space-y-2">
              <div className="flex justify-between">
                <span className="text-slate-500">Quotation Ref:</span>
                <span className="font-mono font-semibold text-slate-800">{convertedOrder.quotationNumber}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Customer:</span>
                <span className="font-semibold text-slate-800">{convertedOrder.customerNameSnapshot}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Items:</span>
                <span className="font-semibold text-slate-800">{convertedOrder.items.length} Lines</span>
              </div>
              <div className="flex justify-between border-t border-slate-200 pt-2 font-bold">
                <span className="text-slate-700">Total Order Value:</span>
                <span className="text-primary-text">{formatCurrency(convertedOrder.totalAmount)}</span>
              </div>
            </div>

            <DialogFooter>
              <Button onClick={handleClose} className="w-full">
                Done
              </Button>
            </DialogFooter>
          </div>
        ) : (
          <div className="space-y-4 py-2">
            {error && (
              <div className="rounded-md bg-rose-50 border border-rose-200 p-3 text-xs text-rose-700 font-medium">
                {error}
              </div>
            )}

            <div className="rounded-lg border border-primary-border/40 bg-primary-light/70 p-3 text-xs text-indigo-900 space-y-1">
              <div className="flex items-center gap-1.5 font-bold">
                <ShieldCheck className="h-4 w-4 text-primary" />
                Snapshot Integrity Guaranteed
              </div>
              <p className="text-[11px] text-primary-text leading-relaxed">
                Unit prices, discounts, and item specifications from quotation{' '}
                <span className="font-mono font-semibold">{quotation.quotationNumber}</span> are locked and
                copied as immutable snapshots. Future price changes to the Product Master will not alter this order.
              </p>
            </div>

            <div className="grid grid-cols-2 gap-3 text-xs bg-slate-50 p-3 rounded-lg border border-slate-200">
              <div>
                <span className="text-slate-500">Customer:</span>
                <p className="font-semibold text-slate-800 truncate">{quotation.customerNameSnapshot}</p>
              </div>
              <div>
                <span className="text-slate-500">Total Quoted Value:</span>
                <p className="font-semibold text-primary-text">{formatCurrency(quotation.totalAmount)}</p>
              </div>
            </div>

            {isLoadingBatches && <div className="rounded-md bg-slate-50 px-3 py-2 text-[11px] text-slate-500">Checking current batch availability and pricing…</div>}
            <div className="max-h-52 overflow-y-auto rounded-lg border border-slate-200 divide-y divide-slate-100">
              {quotation.items.map((item) => {
                const choices = batchesByProduct[item.productId] ?? [];
                const selectedId = batchSelections[item.id] || item.stockBatchId || '';
                const selected = choices.find((batch) => batch.id === selectedId);
                const changed = Boolean(item.stockBatchId && selectedId !== item.stockBatchId);
                return (
                  <div key={item.id} className="p-3 grid grid-cols-[1fr_auto] gap-2 items-center text-xs">
                    <div className="min-w-0">
                      <div className="font-semibold text-slate-800 truncate">{item.productNameSnapshot}</div>
                      <div className="text-slate-500">{item.skuSnapshot} · Quoted {formatCurrency(item.unitPriceSnapshot)} / unit</div>
                    </div>
                    <div className="text-right">
                      <select
                        value={selectedId}
                        onChange={(event) => setBatchSelections((current) => ({ ...current, [item.id]: event.target.value }))}
                        className="max-w-48 rounded-md border border-slate-300 bg-white p-1.5 text-[11px]"
                        aria-label={`Batch for ${item.productNameSnapshot}`}
                      >
                        {!selectedId && <option value="" disabled>Select batch</option>}
                        {item.stockBatchId && !choices.some((batch) => batch.id === item.stockBatchId) && (
                          <option value={item.stockBatchId}>{item.batchNumberSnapshot || 'Original batch'} (unavailable)</option>
                        )}
                        {choices.map((batch) => <option key={batch.id} value={batch.id}>{batch.batchNumber} · {batch.availableQuantity} available · {formatCurrency(batch.sellingPrice)}</option>)}
                      </select>
                      <div className={changed ? 'mt-1 font-semibold text-amber-700' : 'mt-1 text-slate-500'}>
                        {selected ? `Draft price ${formatCurrency(selected.sellingPrice)}` : 'Original batch price is retained'}
                      </div>
                      {selected && selected.availableQuantity < item.quantity && (
                        <div className="mt-1 max-w-48 text-[10px] font-medium text-rose-700">
                          Only {selected.availableQuantity} available; {item.quantity} required. Choose another batch.
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
            <p className="text-[11px] text-slate-500">A batch change updates the draft order price. Tell the customer and record their confirmation on the draft before submitting it for approval.</p>

            <div className="space-y-3 text-xs">
              <div>
                <label className="block font-medium text-slate-700 mb-1">
                  Delivery Address <span className="text-rose-500">*</span>
                </label>
                <Input
                  value={deliveryAddress}
                  onChange={(e) => setDeliveryAddress(e.target.value)}
                  placeholder="Enter fulfillment delivery address"
                  className="text-xs"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium text-slate-700 mb-1">
                    Requested Delivery Date <span className="text-rose-500">*</span>
                  </label>
                  <Input
                    type="date"
                    value={deliveryDate}
                    onChange={(e) => setDeliveryDate(e.target.value)}
                    className="text-xs"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">
                    Customer PO # (Optional)
                  </label>
                  <Input
                    value={customerPoNumber}
                    onChange={(e) => setCustomerPoNumber(e.target.value)}
                    placeholder="e.g. PO-89472"
                    className="text-xs font-mono"
                  />
                </div>
              </div>
            </div>

            <DialogFooter className="pt-2">
              <Button variant="outline" size="sm" onClick={handleClose} disabled={isSubmitting}>
                Cancel
              </Button>
              <Button
                size="sm"
                onClick={handleConvert}
                disabled={isSubmitting || isLoadingBatches || !deliveryAddress || hasInsufficientSelectedBatch}
                className="bg-primary hover:bg-primary-hover text-primary-foreground gap-1.5"
              >
                {isSubmitting ? 'Converting...' : 'Confirm Conversion'}
                <ArrowRight className="h-3.5 w-3.5" />
              </Button>
            </DialogFooter>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
