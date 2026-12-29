import { useEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { Building2, Loader2, Package, Search, Users, X } from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '../../hooks/useAuth';
import { useDebounce } from '../../hooks/useDebounce';
import { canAccessRoute } from '../../rules/permissions';
import type { UserRole } from '../../types/auth';
import { useGlobalSearch } from '../../api/search/search.hooks';
import type {
  CustomerSearchHit,
  GlobalSearchEntityType,
  ProductSearchHit,
  SupplierSearchHit,
} from '../../api/search/search.types';
import { cn } from '../../utils/cn';

const ROLE_PLACEHOLDER_SCOPES: Record<string, GlobalSearchEntityType[]> = {
  DIRECTOR: ['CUSTOMER', 'SUPPLIER', 'PRODUCT'],
  MANAGER: ['CUSTOMER', 'SUPPLIER', 'PRODUCT'],
  SALES_MANAGER: ['CUSTOMER', 'PRODUCT'],
  AREA_MANAGER: ['CUSTOMER', 'PRODUCT'],
  SALES_REP: ['CUSTOMER'],
  FINANCE_MANAGER: ['CUSTOMER', 'SUPPLIER'],
  FINANCE_OFFICER: ['CUSTOMER', 'SUPPLIER'],
  PURCHASING_MANAGER: ['SUPPLIER', 'PRODUCT'],
  PURCHASING_OFFICER: ['SUPPLIER', 'PRODUCT'],
  STOCK_MANAGER: ['PRODUCT'],
  STOCK_KEEPER: ['PRODUCT'],
  SHOWROOM_MANAGER: ['PRODUCT'],
  SHOWROOM_CASHIER: ['PRODUCT'],
};

interface FlattenedHit {
  key: string;
  entityType: GlobalSearchEntityType;
  id: string;
  title: string;
  code: string | null;
  secondary: string;
  status: string;
  destination: string;
}

export function getSearchPlaceholderForRole(role: UserRole | null | undefined): string {
  const scopes = role ? ROLE_PLACEHOLDER_SCOPES[role] ?? [] : [];
  const labels = scopes.map((s) =>
    s === 'CUSTOMER' ? 'customers' : s === 'SUPPLIER' ? 'suppliers' : 'products',
  );
  if (labels.length === 0) return 'Search...';
  return `Search ${labels.join(', ')}...`;
}

export function resolveSupplierRouteForRole(
  role: UserRole | null | undefined,
  supplierId: string,
): string {
  const basePath =
    role === 'FINANCE_MANAGER' || role === 'FINANCE_OFFICER'
      ? '/finance/suppliers'
      : '/purchasing/suppliers';
  return `${basePath}?supplierId=${encodeURIComponent(supplierId)}`;
}

export function GlobalSearchBar() {
  const { role } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const [query, setQuery] = useState('');
  const [isOpen, setIsOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);

  const debouncedQuery = useDebounce(query, 300);
  const trimmedQuery = debouncedQuery.trim();
  const placeholder = useMemo(() => getSearchPlaceholderForRole(role), [role]);

  const { data, isFetching, isError } = useGlobalSearch(trimmedQuery, {
    enabled: isOpen && trimmedQuery.length >= 2,
    limit: 5,
  });

  // Close dropdown automatically when route changes
  useEffect(() => {
    setIsOpen(false);
    setActiveIndex(-1);
  }, [location.pathname, location.search]);

  // Close on outside click
  useEffect(() => {
    function handlePointerDown(e: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    }
    if (isOpen) {
      document.addEventListener('mousedown', handlePointerDown);
    }
    return () => document.removeEventListener('mousedown', handlePointerDown);
  }, [isOpen]);

  // Global Ctrl+K / Cmd+K shortcut
  useEffect(() => {
    function handleGlobalKeyDown(e: KeyboardEvent) {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        inputRef.current?.focus();
        setIsOpen(true);
      }
    }
    document.addEventListener('keydown', handleGlobalKeyDown);
    return () => document.removeEventListener('keydown', handleGlobalKeyDown);
  }, []);

  const flattenedHits = useMemo<FlattenedHit[]>(() => {
    if (!data) return [];
    const hits: FlattenedHit[] = [];

    const customers: CustomerSearchHit[] = data.results.customers ?? [];
    for (const c of customers) {
      hits.push({
        key: `CUSTOMER:${c.id}`,
        entityType: 'CUSTOMER',
        id: c.id,
        title: c.name,
        code: c.code,
        secondary: c.secondary,
        status: c.status,
        destination: `/customers/${c.id}`,
      });
    }

    const suppliers: SupplierSearchHit[] = data.results.suppliers ?? [];
    for (const s of suppliers) {
      hits.push({
        key: `SUPPLIER:${s.id}`,
        entityType: 'SUPPLIER',
        id: s.id,
        title: s.name,
        code: s.code,
        secondary: s.secondary,
        status: s.status,
        destination: resolveSupplierRouteForRole(role, s.id),
      });
    }

    const products: ProductSearchHit[] = data.results.products ?? [];
    for (const p of products) {
      hits.push({
        key: `PRODUCT:${p.id}`,
        entityType: 'PRODUCT',
        id: p.id,
        title: p.name,
        code: p.sku,
        secondary: `${p.availableStock} ${p.uom} available${p.barcode ? ` · ${p.barcode}` : ''}`,
        status: p.status,
        destination: `/products/${p.id}`,
      });
    }

    return hits;
  }, [data, role]);

  useEffect(() => {
    setActiveIndex(flattenedHits.length > 0 ? 0 : -1);
  }, [flattenedHits]);

  const handleSelectHit = (hit: FlattenedHit) => {
    const pathnameOnly = hit.destination.split('?')[0];
    if (role && !canAccessRoute(role, pathnameOnly)) {
      toast.error('You do not have permission to view this record.');
      return;
    }
    setIsOpen(false);
    setQuery('');
    navigate(hit.destination);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Escape') {
      setIsOpen(false);
      inputRef.current?.blur();
      return;
    }
    if (!isOpen || flattenedHits.length === 0) return;

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIndex((prev) => (prev + 1) % flattenedHits.length);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIndex((prev) => (prev <= 0 ? flattenedHits.length - 1 : prev - 1));
    } else if (e.key === 'Enter' && activeIndex >= 0 && activeIndex < flattenedHits.length) {
      e.preventDefault();
      handleSelectHit(flattenedHits[activeIndex]);
    }
  };

  const groupedSections = useMemo(() => {
    const sections: Array<{
      type: GlobalSearchEntityType;
      label: string;
      icon: typeof Users;
      items: FlattenedHit[];
      hasMore: boolean;
    }> = [];

    const customerItems = flattenedHits.filter((h) => h.entityType === 'CUSTOMER');
    if (customerItems.length > 0) {
      sections.push({
        type: 'CUSTOMER',
        label: 'Customers',
        icon: Users,
        items: customerItems,
        hasMore: Boolean(data?.hasMore.customers),
      });
    }

    const supplierItems = flattenedHits.filter((h) => h.entityType === 'SUPPLIER');
    if (supplierItems.length > 0) {
      sections.push({
        type: 'SUPPLIER',
        label: 'Suppliers',
        icon: Building2,
        items: supplierItems,
        hasMore: Boolean(data?.hasMore.suppliers),
      });
    }

    const productItems = flattenedHits.filter((h) => h.entityType === 'PRODUCT');
    if (productItems.length > 0) {
      sections.push({
        type: 'PRODUCT',
        label: 'Products',
        icon: Package,
        items: productItems,
        hasMore: Boolean(data?.hasMore.products),
      });
    }

    return sections;
  }, [flattenedHits, data]);

  const showDropdown = isOpen && query.trim().length > 0;

  return (
    <div ref={containerRef} className="relative w-full">
      <Search className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-primary-foreground/70" />
      <input
        ref={inputRef}
        type="text"
        value={query}
        onFocus={() => setIsOpen(true)}
        onChange={(e) => {
          setQuery(e.target.value);
          setIsOpen(true);
        }}
        onKeyDown={handleKeyDown}
        placeholder={placeholder}
        aria-label={placeholder}
        aria-expanded={showDropdown}
        role="combobox"
        aria-autocomplete="list"
        className="w-full pl-9 pr-14 py-2 bg-primary-foreground/15 hover:bg-primary-foreground/20 focus:bg-white border border-primary-foreground/25 focus:border-white rounded-md text-sm font-normal text-primary-foreground focus:text-slate-900 placeholder:text-primary-foreground/70 focus:placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-primary-foreground/40 transition-all shadow-xs"
      />
      <div className="absolute right-2.5 top-1/2 -translate-y-1/2 flex items-center gap-1">
        {isFetching && trimmedQuery.length >= 2 ? (
          <Loader2 className="h-3.5 w-3.5 animate-spin text-slate-400" />
        ) : query.length > 0 ? (
          <button
            type="button"
            onClick={() => {
              setQuery('');
              inputRef.current?.focus();
            }}
            className="rounded p-0.5 text-slate-400 hover:text-slate-600 cursor-pointer"
            aria-label="Clear search"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        ) : (
          <kbd className="hidden lg:inline-flex items-center rounded-[3px] border border-primary-foreground/20 bg-primary-foreground/[0.08] px-1 py-[1px] text-[9px] font-mono font-normal leading-none text-primary-foreground/60">
            Ctrl K
          </kbd>
        )}
      </div>

      {showDropdown && (
        <div
          role="listbox"
          className="absolute left-0 right-0 mt-2 max-h-96 overflow-y-auto rounded-xl border border-slate-200/90 bg-white p-2 shadow-2xl shadow-slate-900/20 z-50 text-slate-900"
        >
          {query.trim().length < 2 ? (
            <div className="px-3 py-4 text-center text-xs text-slate-500">
              Type at least 2 characters to search…
            </div>
          ) : isError ? (
            <div className="px-3 py-4 text-center text-xs text-rose-600">
              Unable to complete search right now. Please try again.
            </div>
          ) : isFetching && flattenedHits.length === 0 ? (
            <div className="px-3 py-4 text-center text-xs text-slate-500">
              Searching…
            </div>
          ) : groupedSections.length === 0 ? (
            <div className="px-3 py-4 text-center text-xs text-slate-500">
              No matching records found for &ldquo;{trimmedQuery}&rdquo;.
            </div>
          ) : (
            <div className="space-y-2">
              {groupedSections.map((section) => {
                const Icon = section.icon;
                return (
                  <div key={section.type}>
                    <div className="flex items-center justify-between px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                      <span className="flex items-center gap-1.5">
                        <Icon className="h-3 w-3" />
                        {section.label}
                      </span>
                      {section.hasMore && (
                        <span className="font-normal normal-case text-slate-400">
                          Top {section.items.length} shown
                        </span>
                      )}
                    </div>
                    <div className="space-y-0.5">
                      {section.items.map((hit) => {
                        const flatIndex = flattenedHits.findIndex((f) => f.key === hit.key);
                        const isSelected = flatIndex === activeIndex;
                        return (
                          <button
                            key={hit.key}
                            type="button"
                            role="option"
                            aria-selected={isSelected}
                            onMouseEnter={() => setActiveIndex(flatIndex)}
                            onClick={() => handleSelectHit(hit)}
                            className={cn(
                              'w-full flex items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left transition-colors cursor-pointer',
                              isSelected ? 'bg-primary/10 text-slate-900' : 'hover:bg-slate-50',
                            )}
                          >
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center gap-1.5">
                                <span className="text-xs font-semibold text-slate-900 truncate">
                                  {hit.title}
                                </span>
                                {hit.code && (
                                  <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-mono text-slate-600 shrink-0">
                                    {hit.code}
                                  </span>
                                )}
                              </div>
                              {hit.secondary && (
                                <p className="text-[11px] text-slate-500 truncate mt-0.5">
                                  {hit.secondary}
                                </p>
                              )}
                            </div>
                            <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-medium text-slate-600 shrink-0">
                              {hit.status}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
