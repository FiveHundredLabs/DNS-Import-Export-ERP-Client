import { Product } from '../../types/product';
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from '../../components/ui/table';
import { Badge } from '../../components/ui/badge';
import { Button } from '../../components/ui/button';
import { Edit3, TrendingUp, AlertTriangle, Layers, Trash2 } from 'lucide-react';
import { useAuth } from '../../hooks/useAuth';

interface ProductTableProps {
  products: Product[];
  onView: (product: Product) => void;
  onEdit?: (product: Product) => void;
  onDelete?: (product: Product) => void;
  onProposePrice?: (product: Product) => void;
  onViewBatchPricing?: (product: Product) => void;
}

export function ProductTable({
  products,
  onView,
  onEdit,
  onDelete,
  onProposePrice,
  onViewBatchPricing,
}: ProductTableProps) {
  const { role, hasPermission } = useAuth();
  const canEdit = (role === 'DIRECTOR' || role === 'MANAGER') && hasPermission('products:edit');
  const canDelete = (role === 'DIRECTOR' || role === 'MANAGER') && hasPermission('products:delete');
  const canProposePrice = (role === 'DIRECTOR' || role === 'MANAGER') && (hasPermission('products:price_approval') || canEdit);
  const hasActions = Boolean(
    (canProposePrice && onProposePrice) ||
      (canEdit && onEdit) ||
      (canDelete && onDelete) ||
      onViewBatchPricing,
  );

  return (
    <div className="rounded-2xl border border-slate-200/80 bg-white shadow-sm overflow-hidden">
      {/* 1. Mobile Cards View (Hidden on md+) */}
      <div className="block md:hidden divide-y divide-slate-100">
        {products.map((p) => {
          const isDamaged = p.damagedStock > 0;
          return (
            <div
              key={p.id}
              onClick={() => onView(p)}
              className="p-3.5 space-y-2.5 active:bg-slate-50 transition-colors cursor-pointer"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0 flex-1">
                  <div className="font-bold text-sm text-slate-900 leading-snug line-clamp-2">
                    {p.name}
                  </div>
                  <div className="flex items-center gap-2 mt-1 text-[11px] text-slate-500 font-mono">
                    <span>{p.sku}</span>
                    <span>•</span>
                    <span className="font-sans text-slate-600">{p.categoryName}</span>
                  </div>
                </div>
                <Badge variant={p.status === 'ACTIVE' ? 'success' : 'secondary'} className="shrink-0 text-[10px]">
                  {p.status}
                </Badge>
              </div>

              <div className="flex items-center justify-between py-2 px-2.5 bg-slate-50 rounded-xl text-xs">
                <span className="text-[10px] text-slate-400 font-medium">Stock On Hand</span>
                <span className="font-bold font-mono text-slate-800">{p.stockOnHand} {p.uomCode}</span>
              </div>

              {isDamaged && (
                <div className="flex items-center gap-1.5 text-xs text-rose-700 bg-rose-50 px-2 py-1 rounded-lg border border-rose-200">
                  <AlertTriangle className="h-3.5 w-3.5 text-rose-600 shrink-0" />
                  <span>{p.damagedStock} units quarantined as damaged stock</span>
                </div>
              )}

              {((canEdit && onEdit) || (canDelete && onDelete)) && (
                <div className="flex items-center justify-end gap-1.5 pt-1 border-t border-slate-100">
                  {canEdit && onEdit && (
                    <Button
                      variant="outline"
                      size="sm"
                      className="h-7 px-2.5 text-[11px] gap-1"
                      onClick={(e) => {
                        e.stopPropagation();
                        onEdit(p);
                      }}
                    >
                      <Edit3 className="h-3 w-3" /> Edit
                    </Button>
                  )}
                  {canDelete && onDelete && (
                    <Button
                      variant="outline"
                      size="sm"
                      className="h-7 px-2.5 text-[11px] gap-1 text-rose-600 border-rose-200 hover:bg-rose-50 hover:text-rose-700"
                      onClick={(e) => {
                        e.stopPropagation();
                        onDelete(p);
                      }}
                    >
                      <Trash2 className="h-3 w-3" /> Delete
                    </Button>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* 2. Desktop Full Table View (Hidden on mobile) */}
      <div className="hidden md:block overflow-x-auto [scrollbar-width:thin]">
        <Table className="min-w-[850px] w-full">
          <TableHeader>
            <TableRow>
              <TableHead className="min-w-[240px]">Product / SKU</TableHead>
              <TableHead className="w-36">Category</TableHead>
              <TableHead className="text-center w-28">Stock On Hand</TableHead>
              <TableHead className="text-center w-24">Status</TableHead>
              {hasActions && <TableHead className="text-right w-28">Actions</TableHead>}
            </TableRow>
          </TableHeader>
          <TableBody>
            {products.map((p) => {
              const isDamaged = p.damagedStock > 0;
              return (
                <TableRow
                  key={p.id}
                  className="cursor-pointer hover:bg-slate-50/80 transition-colors focus:outline-hidden focus:bg-slate-50"
                  tabIndex={0}
                  onClick={() => onView(p)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      onView(p);
                    }
                  }}
                >
                  <TableCell>
                    <div className="font-semibold text-slate-900 flex items-center gap-1.5">
                      {p.name}
                    </div>
                    <div className="font-mono text-xs text-slate-500 mt-0.5">
                      {p.brandName && (
                        <span className="font-semibold text-indigo-700 mr-1.5 bg-indigo-50 px-1.5 py-0.2 rounded">
                          {p.brandName}
                        </span>
                      )}
                      SKU: {p.sku} | Barcode: {p.barcode}
                    </div>
                  </TableCell>
                  <TableCell>
                    <span className="text-[13px] text-slate-600 font-normal">{p.categoryName}</span>
                  </TableCell>
                  <TableCell className="text-center">
                    <span className="font-medium text-[13px] text-slate-900">
                      {p.stockOnHand} {p.uomCode}
                    </span>
                    {isDamaged && (
                      <div className="flex items-center justify-center gap-1 text-xs text-rose-600 font-medium mt-0.5">
                        <AlertTriangle className="h-3 w-3" /> {p.damagedStock} Damaged
                      </div>
                    )}
                  </TableCell>
                  <TableCell className="text-center">
                    <Badge variant={p.status === 'ACTIVE' ? 'success' : 'secondary'}>
                      {p.status}
                    </Badge>
                  </TableCell>
                  {hasActions && (
                    <TableCell className="text-right">
                      <div className="flex items-center justify-end gap-1">
                        {onViewBatchPricing && (
                          <Button
                            variant="ghost"
                            size="icon"
                            onClick={(e) => {
                              e.stopPropagation();
                              onViewBatchPricing(p);
                            }}
                            title="View Batch Pricing & Stock Breakdown"
                          >
                            <Layers className="h-4 w-4 text-indigo-600" />
                          </Button>
                        )}
                        {canProposePrice && onProposePrice && (
                          <Button
                            variant="ghost"
                            size="icon"
                            onClick={(e) => {
                              e.stopPropagation();
                              onProposePrice(p);
                            }}
                            title="Propose Selling Price Change"
                          >
                            <TrendingUp className="h-4 w-4 text-primary" />
                          </Button>
                        )}
                        {canEdit && onEdit && (
                          <Button
                            variant="ghost"
                            size="icon"
                            onClick={(e) => {
                              e.stopPropagation();
                              onEdit(p);
                            }}
                            title="Edit Master Data"
                          >
                            <Edit3 className="h-4 w-4 text-slate-600" />
                          </Button>
                        )}
                        {canDelete && onDelete && (
                          <Button
                            variant="ghost"
                            size="icon"
                            onClick={(e) => {
                              e.stopPropagation();
                              onDelete(p);
                            }}
                            title="Soft Delete Product"
                            className="hover:bg-rose-50"
                          >
                            <Trash2 className="h-4 w-4 text-rose-600" />
                          </Button>
                        )}
                      </div>
                    </TableCell>
                  )}
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}
