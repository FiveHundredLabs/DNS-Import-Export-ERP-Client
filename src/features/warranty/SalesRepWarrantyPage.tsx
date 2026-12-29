import React, { useMemo, useState } from 'react';
import { useAuth } from '../../hooks/useAuth';
import { useDebounce } from '../../hooks/useDebounce';
import { useWarrantyOverview } from '../../api/warranty/warranty.hooks';
import { useCustomers } from '../../api/customers/customers.hooks';
import type { WarrantyOverviewGroup } from '../../api/warranty/warranty.types';
import { PageHeader } from '../../components/common/PageHeader';
import { Card } from '../../components/ui/card';
import { Badge } from '../../components/ui/badge';
import { Button } from '../../components/ui/button';
import { formatDate } from '../../utils/formatters';
import { cn } from '../../utils/cn';
import {
  AlertCircle,
  Barcode,
  Building2,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Clock,
  FileText,
  MapPin,
  RefreshCw,
  Search,
  ShieldCheck,
  UserCheck,
} from 'lucide-react';

interface SalesRepWarrantyPageProps {
  embedded?: boolean;
  onRegisterBarcode?: (barcode: string) => void;
}

export function SalesRepWarrantyPage({
  embedded = false,
  onRegisterBarcode,
}: SalesRepWarrantyPageProps) {
  const { role, currentUser } = useAuth();
  const isSalesRep = role === 'SALES_REP';
  const isAreaManager = role === 'AREA_MANAGER';
  const canLaunchRegister =
    !isSalesRep && !isAreaManager && Boolean(onRegisterBarcode);

  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebounce(search.trim(), 300);
  const [selectedCustomerId, setSelectedCustomerId] = useState<string>('ALL');
  const [onlyPending, setOnlyPending] = useState<boolean>(true);
  const [expandedKeys, setExpandedKeys] = useState<Record<string, boolean>>({});

  const { data: customersRes } = useCustomers({
    page: 1,
    pageSize: 100,
    salesRepId: isSalesRep ? currentUser?.id : undefined,
    areaId: isAreaManager ? currentUser?.areaId : undefined,
  });

  const { data, isLoading, isFetching, isError, refetch } = useWarrantyOverview({
    page,
    limit: 20,
    customerId: selectedCustomerId !== 'ALL' ? selectedCustomerId : undefined,
    search: debouncedSearch || undefined,
    onlyPending,
  });

  const groups = data?.data ?? [];
  const meta = data?.meta ?? { total: 0, page: 1, limit: 20, totalPages: 1 };
  const summary = data?.summary ?? {
    totalGroups: 0,
    totalUnitsSold: 0,
    totalRegistered: 0,
    totalPending: 0,
  };

  const customerOptions = useMemo(() => customersRes?.data ?? [], [customersRes]);

  const toggleExpanded = (group: WarrantyOverviewGroup) => {
    const key = `${group.customerId}:${group.productId}`;
    setExpandedKeys((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  return (
    <div className={cn('space-y-4', !embedded && 'p-3 sm:p-6 max-w-6xl mx-auto')}>
      {!embedded && (
        <PageHeader
          title="Warranty Registration Overview"
          subtitle={
            isSalesRep
              ? 'Read-only view of sold warranty-enabled units awaiting warranty note registration for your assigned customers.'
              : isAreaManager
                ? 'Read-only view of sold warranty-enabled units awaiting warranty note registration in your assigned area.'
                : 'Customer-wise and product-wise warranty registration progress across sold units.'
          }
          badge={
            <Badge variant="outline" className="text-xs gap-1">
              <ShieldCheck className="h-3.5 w-3.5 text-primary" />
              {isSalesRep
                ? 'Sales Rep (Read-Only)'
                : isAreaManager
                  ? 'Area Manager (Read-Only)'
                  : 'All Customers'}
            </Badge>
          }
        />
      )}

      {/* Role Territory Banner */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50/80 px-3.5 py-2.5 text-xs">
        <div className="flex items-center gap-2 text-slate-700">
          <ShieldCheck className="h-4 w-4 text-primary shrink-0" />
          <span>
            {isSalesRep && (
              <>
                <strong>Read-Only Territory View:</strong> Showing warranty-enabled products sold to
                customers assigned to you.
              </>
            )}
            {isAreaManager && (
              <>
                <strong>Read-Only Area View:</strong> Showing warranty-enabled products sold to
                customers in your assigned area.
              </>
            )}
            {!isSalesRep && !isAreaManager && (
              <>
                <strong>Manager Overview:</strong> Track pending warranty registrations across all
                customers and launch barcode registration directly.
              </>
            )}
          </span>
        </div>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => refetch()}
          disabled={isFetching}
          className="h-8 text-xs gap-1.5"
        >
          <RefreshCw className={cn('h-3.5 w-3.5', isFetching && 'animate-spin')} />
          Refresh
        </Button>
      </div>

      {/* Summary KPI Strip */}
      <div className="grid grid-cols-3 gap-2.5 sm:gap-3">
        <Card className="p-3 border-slate-200">
          <div className="text-[11px] text-slate-500">Warranty Units Sold</div>
          <div className="text-lg sm:text-xl font-bold text-slate-900 mt-0.5 tabular-nums">
            {summary.totalUnitsSold}
          </div>
        </Card>
        <Card className="p-3 border-emerald-200 bg-emerald-50/40">
          <div className="text-[11px] text-emerald-700 font-medium">Notes Registered</div>
          <div className="text-lg sm:text-xl font-bold text-emerald-800 mt-0.5 tabular-nums">
            {summary.totalRegistered}
          </div>
        </Card>
        <Card className="p-3 border-amber-200 bg-amber-50/40">
          <div className="text-[11px] text-amber-800 font-medium">Pending Registration</div>
          <div className="text-lg sm:text-xl font-bold text-amber-900 mt-0.5 tabular-nums">
            {summary.totalPending}
          </div>
        </Card>
      </div>

      {/* Filters */}
      <Card className="p-3 border-slate-200">
        <div className="flex flex-col sm:flex-row gap-2.5">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Search customer, product, SKU, invoice #, or barcode..."
              className="w-full pl-9 pr-3 h-10 sm:h-9 text-sm rounded-lg border border-slate-300 bg-white focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary"
            />
          </div>

          <select
            value={selectedCustomerId}
            onChange={(e) => {
              setSelectedCustomerId(e.target.value);
              setPage(1);
            }}
            className="h-10 sm:h-9 px-3 text-sm rounded-lg border border-slate-300 bg-white sm:max-w-[240px]"
          >
            <option value="ALL">All Permitted Customers</option>
            {customerOptions.map((c) => (
              <option key={c.id} value={c.id}>
                {c.displayName || c.companyName}
              </option>
            ))}
          </select>

          <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 px-3 py-2 rounded-lg border border-slate-200 bg-slate-50 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={onlyPending}
              onChange={(e) => {
                setOnlyPending(e.target.checked);
                setPage(1);
              }}
              className="rounded border-slate-300"
            />
            Pending only
          </label>
        </div>
      </Card>

      {/* Content */}
      {isLoading ? (
        <Card className="p-8 text-center text-sm text-slate-500">
          Loading warranty registration overview...
        </Card>
      ) : isError ? (
        <Card className="p-8 text-center space-y-2 border-red-200 bg-red-50/40">
          <AlertCircle className="h-8 w-8 text-red-500 mx-auto" />
          <div className="text-sm font-semibold text-red-800">
            Could not load warranty overview
          </div>
          <Button type="button" variant="outline" size="sm" onClick={() => refetch()}>
            Retry
          </Button>
        </Card>
      ) : groups.length === 0 ? (
        <Card className="p-8 text-center space-y-2">
          <CheckCircle2 className="h-8 w-8 text-emerald-500 mx-auto" />
          <div className="text-sm font-semibold text-slate-800">
            {onlyPending
              ? 'No pending warranty registrations found'
              : 'No sold warranty-enabled units found'}
          </div>
          <p className="text-xs text-slate-500">
            {onlyPending
              ? 'All eligible sold units currently have registered warranty notes, or try unchecking "Pending only".'
              : 'Sold units of warranty-enabled products will appear here once invoiced.'}
          </p>
        </Card>
      ) : (
        <div className="space-y-3">
          {groups.map((g) => {
            const key = `${g.customerId}:${g.productId}`;
            const isExpanded = Boolean(expandedKeys[key]);
            const pct =
              g.unitsSoldCount > 0
                ? Math.round((g.registeredCount / g.unitsSoldCount) * 100)
                : 0;
            const pendingUnits = g.units.filter((u) => !u.isRegistered);
            const registeredUnits = g.units.filter((u) => u.isRegistered);
            const distinctWarrantyPeriods = Array.from(
              new Set(
                g.units
                  .map((u) => u.warrantyPeriodMonths)
                  .filter((months) => typeof months === 'number' && months > 0),
              ),
            ).sort((a, b) => a - b);
            const warrantyBadgeLabel =
              distinctWarrantyPeriods.length > 1
                ? `${distinctWarrantyPeriods.map((m) => `${m}M`).join(' / ')} Warranty`
                : `${distinctWarrantyPeriods[0] ?? g.product.warrantyPeriodMonths}M Warranty`;

            return (
              <Card key={key} className="p-4 border-slate-200 space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2.5">
                  <div className="min-w-0 space-y-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <Building2 className="h-4 w-4 text-primary shrink-0" />
                      <span className="font-bold text-sm text-slate-900">
                        {g.customer.displayName || g.customer.companyName}
                      </span>
                      {g.customer.customerCode && (
                        <Badge variant="outline" className="font-mono text-[10px]">
                          {g.customer.customerCode}
                        </Badge>
                      )}
                      {g.customer.areaName && (
                        <span className="inline-flex items-center gap-0.5 text-[11px] text-slate-500">
                          <MapPin className="h-3 w-3" /> {g.customer.areaName}
                        </span>
                      )}
                    </div>

                    <div className="text-xs text-slate-700 flex flex-wrap items-center gap-x-2 gap-y-1">
                      <span className="font-semibold text-slate-900">{g.product.name}</span>
                      <span className="font-mono text-[11px] bg-slate-100 px-1.5 py-0.5 rounded text-slate-600">
                        {g.product.sku}
                      </span>
                      <Badge variant="info" className="text-[10px]">
                        {warrantyBadgeLabel}
                      </Badge>
                      {g.customer.salesRepName && (
                        <span className="inline-flex items-center gap-1 text-[11px] text-slate-500">
                          <UserCheck className="h-3 w-3" /> {g.customer.salesRepName}
                        </span>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-slate-500 pt-0.5">
                      <FileText className="h-3.5 w-3.5 shrink-0" />
                      <span>Invoices:</span>
                      {g.invoices.map((inv) => (
                        <span
                          key={inv.invoiceId}
                          className="font-mono bg-slate-100 text-slate-700 px-1.5 py-0.5 rounded"
                        >
                          {inv.invoiceNumber}
                        </span>
                      ))}
                    </div>
                  </div>

                  <div className="flex sm:flex-col items-center sm:items-end justify-between gap-1 shrink-0">
                    <Badge
                      variant={g.pendingCount > 0 ? 'warning' : 'success'}
                      className="text-xs font-bold"
                    >
                      {g.pendingCount > 0
                        ? `${g.pendingCount} Pending`
                        : 'All Registered'}
                    </Badge>
                    <span className="text-[11px] text-slate-500 tabular-nums">
                      {g.registeredCount} / {g.unitsSoldCount} registered ({pct}%)
                    </span>
                  </div>
                </div>

                {/* Clear progress summary text */}
                <div className="space-y-1.5">
                  <div className="text-xs font-medium text-slate-700">{g.summaryText}</div>
                  <div className="h-2 w-full rounded-full bg-slate-100 overflow-hidden">
                    <div
                      className={cn(
                        'h-full rounded-full transition-all',
                        g.pendingCount === 0 ? 'bg-emerald-500' : 'bg-amber-500',
                      )}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>

                {/* Expandable Barcodes */}
                <div className="pt-1 border-t border-slate-100 flex items-center justify-between">
                  <button
                    type="button"
                    onClick={() => toggleExpanded(g)}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-primary hover:underline cursor-pointer"
                  >
                    <Barcode className="h-3.5 w-3.5" />
                    {isExpanded
                      ? 'Hide Unit Barcodes'
                      : `View ${g.units.length} Unit Barcode(s)`}
                    {isExpanded ? (
                      <ChevronUp className="h-3.5 w-3.5" />
                    ) : (
                      <ChevronDown className="h-3.5 w-3.5" />
                    )}
                  </button>
                </div>

                {isExpanded && (
                  <div className="space-y-3 pt-1">
                    {pendingUnits.length > 0 && (
                      <div className="space-y-1.5">
                        <div className="text-[11px] font-semibold uppercase tracking-wide text-amber-800 flex items-center gap-1">
                          <Clock className="h-3.5 w-3.5" />
                          Awaiting Warranty Registration ({pendingUnits.length})
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                          {pendingUnits.map((u) => (
                            <div
                              key={u.unitId}
                              className="flex items-center justify-between gap-2 rounded-lg border border-amber-200 bg-amber-50/50 px-2.5 py-2 text-xs"
                            >
                              <div className="min-w-0">
                                <div className="font-mono font-bold text-slate-900 truncate">
                                  {u.barcode}
                                </div>
                                <div className="text-[10.5px] text-slate-500">
                                  {u.invoiceNumber} • {formatDate(u.invoiceDate)} • {u.warrantyPeriodMonths}M
                                </div>
                              </div>
                              {canLaunchRegister ? (
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="outline"
                                  onClick={() => onRegisterBarcode?.(u.barcode)}
                                  className="h-7 px-2 text-[11px] border-amber-300 bg-white hover:bg-amber-100 shrink-0"
                                >
                                  Register
                                </Button>
                              ) : (
                                <Badge variant="warning" className="text-[10px] shrink-0">
                                  Pending
                                </Badge>
                              )}
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {registeredUnits.length > 0 && (
                      <div className="space-y-1.5">
                        <div className="text-[11px] font-semibold uppercase tracking-wide text-emerald-800 flex items-center gap-1">
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          Warranty Note Registered ({registeredUnits.length})
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                          {registeredUnits.map((u) => (
                            <div
                              key={u.unitId}
                              className="rounded-lg border border-emerald-200 bg-emerald-50/40 px-2.5 py-2 text-xs space-y-0.5"
                            >
                              <div className="flex items-center justify-between gap-2">
                                <span className="font-mono font-bold text-slate-900 truncate">
                                  {u.barcode}
                                </span>
                                <Badge variant="success" className="text-[10px] font-mono">
                                  {u.warrantyNoteNumber}
                                </Badge>
                              </div>
                              <div className="text-[10.5px] text-slate-600 truncate">
                                End Customer: {u.endCustomerName || '-'}
                              </div>
                              {u.warrantyExpiryDate && (
                                <div className="text-[10.5px] text-emerald-700">
                                  {u.warrantyPeriodMonths}M • Expires: {formatDate(u.warrantyExpiryDate)}
                                </div>
                              )}
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </Card>
            );
          })}
        </div>
      )}

      {/* Pagination */}
      {meta.totalPages > 1 && (
        <div className="flex items-center justify-between text-xs text-slate-600 pt-1">
          <span>
            Page {meta.page} of {meta.totalPages} ({meta.total} groups)
          </span>
          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={meta.page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
            >
              <ChevronLeft className="h-4 w-4" /> Prev
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={meta.page >= meta.totalPages}
              onClick={() => setPage((p) => p + 1)}
            >
              Next <ChevronRight className="h-4 w-4" />
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
