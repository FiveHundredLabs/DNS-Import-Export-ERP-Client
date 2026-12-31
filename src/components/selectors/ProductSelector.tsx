import { useEffect, useRef, useState, type RefObject } from 'react';
import { Product } from '../../types/product';
import { useProducts as useApiProducts } from '../../api/products/products.hooks';
import { useDebounce } from '../../hooks/useDebounce';
import { formatCurrency } from '../../utils/formatters';
import { Check, ChevronDown, ChevronLeft, ChevronRight, Search, X } from 'lucide-react';
import { Input } from '../ui/input';
import { cn } from '../../utils/cn';

export interface ProductSelectorProps {
  onSelect: (product: Product) => void;
  selectedProductId?: string;
  selectedProductLabel?: string;
  mode?: 'combobox' | 'row';
  hidePrice?: boolean;
  hideStock?: boolean;
  placeholder?: string;
  className?: string;
  disabled?: boolean;
  inputRef?: RefObject<HTMLInputElement | null>;
}

export function ProductSelector({
  onSelect,
  selectedProductId,
  selectedProductLabel,
  mode = 'combobox',
  hidePrice = false,
  hideStock = false,
  placeholder = 'Search product by name, SKU, or barcode...',
  className,
  disabled = false,
  inputRef,
}: ProductSelectorProps) {
  const [searchTerm, setSearchTerm] = useState('');
  const debouncedSearch = useDebounce(searchTerm.trim(), 300);
  const [page, setPage] = useState(1);
  const [isOpen, setIsOpen] = useState(false);
  const [highlightedIndex, setHighlightedIndex] = useState(0);
  const containerRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setPage(1);
    setHighlightedIndex(0);
  }, [debouncedSearch]);

  const { data, isLoading, isFetching } = useApiProducts({
    search: debouncedSearch || undefined,
    page,
    pageSize: 20,
    status: 'ACTIVE',
    sortBy: 'name',
    sortOrder: 'asc',
  });

  const products = (data?.data ?? []) as unknown as Product[];
  const total = data?.meta?.total ?? products.length;
  const totalPages = Math.max(1, data?.meta?.totalPages ?? Math.ceil(total / 20));

  useEffect(() => {
    if (!isOpen) return;
    setHighlightedIndex((prev) => {
      if (products.length === 0) return -1;
      if (prev < 0 || prev >= products.length) return 0;
      return prev;
    });
  }, [isOpen, products.length, page, debouncedSearch]);

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const handleSelect = (product: Product) => {
    onSelect(product);
    setSearchTerm('');
    setIsOpen(false);
    setHighlightedIndex(-1);
  };

  useEffect(() => {
    if (!isOpen || highlightedIndex < 0 || !listRef.current) return;
    const item = listRef.current.children[highlightedIndex] as HTMLElement | undefined;
    item?.scrollIntoView({ block: 'nearest' });
  }, [highlightedIndex, isOpen]);

  const showSelectedSummary = mode === 'row' && Boolean(selectedProductId) && !isOpen;

  return (
    <div ref={containerRef} className={cn('relative w-full', className)}>
      {showSelectedSummary ? (
        <button
          type="button"
          disabled={disabled}
          onClick={() => setIsOpen(true)}
          className="w-full h-9 px-3 rounded-md border border-slate-300 bg-white hover:border-primary/60 text-left text-xs flex items-center justify-between gap-2 transition-colors cursor-pointer disabled:opacity-60"
        >
          <span className="truncate font-medium text-slate-900">
            {selectedProductLabel || 'Selected product'}
          </span>
          <ChevronDown className="h-3.5 w-3.5 text-slate-400 shrink-0" />
        </button>
      ) : (
        <div className="relative flex items-center">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400 pointer-events-none" />
          <Input
            ref={inputRef as RefObject<HTMLInputElement> | undefined}
            disabled={disabled}
            placeholder={placeholder}
            value={searchTerm}
            role="combobox"
            aria-expanded={isOpen}
            aria-autocomplete="list"
            onFocus={() => {
              setIsOpen(true);
              setHighlightedIndex(products.length > 0 ? 0 : -1);
            }}
            onChange={(e) => {
              setSearchTerm(e.target.value);
              setIsOpen(true);
              setHighlightedIndex(0);
            }}
            onKeyDown={(e) => {
              if (e.nativeEvent.isComposing || e.ctrlKey || e.metaKey || e.altKey) return;
              if (e.key === 'Escape') {
                e.preventDefault();
                setIsOpen(false);
                setHighlightedIndex(-1);
                return;
              }
              if (e.key === 'ArrowDown') {
                e.preventDefault();
                if (!isOpen) {
                  setIsOpen(true);
                  setHighlightedIndex(products.length > 0 ? 0 : -1);
                } else if (products.length > 0) {
                  setHighlightedIndex((prev) => (prev < 0 ? 0 : (prev + 1) % products.length));
                }
                return;
              }
              if (e.key === 'ArrowUp') {
                e.preventDefault();
                if (!isOpen) {
                  setIsOpen(true);
                  setHighlightedIndex(products.length > 0 ? products.length - 1 : -1);
                } else if (products.length > 0) {
                  setHighlightedIndex((prev) => (prev <= 0 ? products.length - 1 : prev - 1));
                }
                return;
              }
              if (e.key === 'Enter' && isOpen && products.length > 0) {
                const target = products[highlightedIndex >= 0 ? highlightedIndex : 0];
                if (target) {
                  e.preventDefault();
                  handleSelect(target);
                }
              }
            }}
            className="pl-9 pr-14 h-9 text-xs font-medium bg-white border-slate-300 focus:border-primary focus:ring-1 focus:ring-primary"
          />
          <div className="absolute right-2.5 top-1/2 -translate-y-1/2 flex items-center gap-1">
            {searchTerm && (
              <button
                type="button"
                onClick={() => {
                  setSearchTerm('');
                  setPage(1);
                }}
                className="p-0.5 text-slate-400 hover:text-slate-600 rounded cursor-pointer"
                title="Clear search"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
            <ChevronDown
              className={cn(
                'h-3.5 w-3.5 text-slate-400 transition-transform duration-150',
                isOpen && 'rotate-180',
              )}
            />
          </div>
        </div>
      )}

      {isOpen && !disabled && (
        <div className="absolute top-full left-0 right-0 z-50 mt-1 rounded-xl border border-slate-200 bg-white shadow-xl overflow-hidden sm:min-w-[300px]">
          <div ref={listRef} role="listbox" className="max-h-64 overflow-y-auto divide-y divide-slate-100">
            {isLoading ? (
              <div className="p-4 text-center text-xs text-slate-400">
                Searching Product Master...
              </div>
            ) : products.length === 0 ? (
              <div className="p-4 text-center text-xs text-slate-400">
                {debouncedSearch
                  ? `No active products match "${debouncedSearch}".`
                  : 'No active products found.'}
              </div>
            ) : (
              products.map((p, idx) => {
                const isSelected = p.id === selectedProductId;
                const isHighlighted = idx === highlightedIndex;
                const available = Math.max(0, (p.stockOnHand ?? 0) - (p.damagedStock ?? 0));
                return (
                  <button
                    key={p.id}
                    type="button"
                    role="option"
                    aria-selected={isSelected || isHighlighted}
                    onMouseEnter={() => setHighlightedIndex(idx)}
                    onClick={() => handleSelect(p)}
                    className={cn(
                      'w-full text-left flex items-center justify-between gap-2 p-2.5 text-xs cursor-pointer transition-colors',
                      isSelected && isHighlighted
                        ? 'bg-slate-200/80 border-l-2 border-primary'
                        : isSelected
                          ? 'bg-primary/10 border-l-2 border-primary hover:bg-slate-100'
                          : isHighlighted
                            ? 'bg-slate-100 ring-1 ring-inset ring-slate-200/70'
                            : 'bg-white hover:bg-slate-100',
                    )}
                  >
                    <div className="min-w-0 flex-1">
                      <div className="font-semibold text-slate-900 truncate flex items-center gap-1.5">
                        <span className="truncate">{p.name}</span>
                        {isSelected && <Check className="h-3.5 w-3.5 text-primary shrink-0" />}
                      </div>
                      <div className="font-mono text-[11px] text-slate-500 truncate">
                        SKU: {p.sku}
                        {p.barcode ? ` | Barcode: ${p.barcode}` : ''}
                        {!hideStock ? ` | Avail: ${available} ${p.uomCode || ''}` : ''}
                      </div>
                    </div>
                    {!hidePrice && (
                      <div className="text-right shrink-0">
                        <div className="font-bold text-slate-900 tabular-nums">
                          {formatCurrency(p.pricing?.currentSellingPrice ?? 0)}
                        </div>
                        <div className="text-[10px] text-slate-400">
                          Max Disc: {p.pricing?.maxDiscountPercentage ?? 0}%
                        </div>
                      </div>
                    )}
                  </button>
                );
              })
            )}
          </div>

          <div className="flex items-center justify-between px-3 py-1.5 bg-slate-50 border-t border-slate-200 text-[11px] text-slate-500">
            <span>
              {isFetching ? 'Updating...' : `${total} product(s)`} • Page {page} / {totalPages}
            </span>
            {totalPages > 1 && (
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  disabled={page <= 1}
                  onClick={(e) => {
                    e.stopPropagation();
                    setPage((p) => Math.max(1, p - 1));
                  }}
                  className="p-1 rounded border border-slate-200 bg-white hover:bg-slate-100 disabled:opacity-40 cursor-pointer"
                  title="Previous page"
                >
                  <ChevronLeft className="h-3 w-3" />
                </button>
                <button
                  type="button"
                  disabled={page >= totalPages}
                  onClick={(e) => {
                    e.stopPropagation();
                    setPage((p) => Math.min(totalPages, p + 1));
                  }}
                  className="p-1 rounded border border-slate-200 bg-white hover:bg-slate-100 disabled:opacity-40 cursor-pointer"
                  title="Next page"
                >
                  <ChevronRight className="h-3 w-3" />
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
