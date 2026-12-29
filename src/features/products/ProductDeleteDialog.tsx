import { useEffect, useState } from 'react';
import {
  Dialog,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '../../components/ui/dialog';
import { Button } from '../../components/ui/button';
import { Product } from '../../types/product';
import { useDeleteProduct } from '../../api/products/products.hooks';
import { extractErrorMessage } from '../../api/client';
import { AlertCircle, AlertTriangle, Loader2, Trash2 } from 'lucide-react';

interface ProductDeleteDialogProps {
  product: Product | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onDeleted?: (product: Product) => void;
}

export function ProductDeleteDialog({
  product,
  open,
  onOpenChange,
  onDeleted,
}: ProductDeleteDialogProps) {
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const deleteMutation = useDeleteProduct();

  useEffect(() => {
    if (open) {
      setDeleteError(null);
    }
  }, [open, product?.id]);

  if (!product) return null;

  const hasActiveStock = (product.stockOnHand ?? 0) > 0 || (product.damagedStock ?? 0) > 0;

  const handleConfirmDelete = async () => {
    setDeleteError(null);
    try {
      await deleteMutation.mutateAsync(product.id);
      onOpenChange(false);
      onDeleted?.(product);
    } catch (err: unknown) {
      setDeleteError(extractErrorMessage(err, 'Failed to soft-delete product.'));
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange} size="md">
      <DialogHeader>
        <div className="flex items-center gap-2.5">
          <div className="p-2 rounded-xl bg-rose-50 text-rose-600">
            <Trash2 className="h-5 w-5" />
          </div>
          <div>
            <DialogTitle className="text-base font-bold text-slate-900">
              Soft Delete Product
            </DialogTitle>
            <DialogDescription className="text-xs text-slate-500 font-mono mt-0.5">
              SKU: {product.sku}
            </DialogDescription>
          </div>
        </div>
      </DialogHeader>

      <div className="space-y-3 text-xs text-slate-600">
        <p>
          Are you sure you want to delete{' '}
          <strong className="text-slate-900">&quot;{product.name}&quot;</strong>?
        </p>

        <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/80 text-[11px] text-slate-600 leading-relaxed">
          This performs a <strong>soft delete</strong>: the product is removed from the active
          catalog while preserving audit logs and database integrity. Products with active stock or
          existing commercial records (invoices, GRNs, orders, quotations, purchase orders, or POS
          records) cannot be deleted — set their status to <strong>INACTIVE</strong> instead.
        </div>

        {hasActiveStock && (
          <div className="flex items-start gap-2.5 p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-[11px]">
            <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5 text-amber-600" />
            <span>
              This product currently shows{' '}
              <strong>
                {product.stockOnHand} {product.uomCode}
              </strong>{' '}
              on hand
              {product.damagedStock > 0
                ? ` and ${product.damagedStock} ${product.uomCode} damaged`
                : ''}
              . Deletion will be blocked while stock remains; set status to{' '}
              <strong>INACTIVE</strong> instead.
            </span>
          </div>
        )}

        {deleteError && (
          <div className="flex items-start gap-2.5 p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs">
            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-rose-600" />
            <span>{deleteError}</span>
          </div>
        )}
      </div>

      <DialogFooter className="pt-4 mt-4 border-t border-slate-100">
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => onOpenChange(false)}
          disabled={deleteMutation.isPending}
        >
          Cancel
        </Button>
        <Button
          type="button"
          variant="destructive"
          size="sm"
          onClick={handleConfirmDelete}
          disabled={deleteMutation.isPending}
          className="gap-1.5"
        >
          {deleteMutation.isPending ? (
            <>
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
              Deleting...
            </>
          ) : (
            <>
              <Trash2 className="h-3.5 w-3.5" />
              Confirm Delete
            </>
          )}
        </Button>
      </DialogFooter>
    </Dialog>
  );
}
