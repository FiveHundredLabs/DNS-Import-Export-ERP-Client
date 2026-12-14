import React, { useMemo, useState } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { buildEntryNavigationState } from '../../utils/navigationContext';
import { useAuth } from '../../hooks/useAuth';
import { useAreas } from '../../hooks/useAreas';
import { useUsers } from '../../hooks/useUsers';
import { useCustomerCollectionsOverview } from '../../api/customers/customers.hooks';
import type {
  CustomerCollectionStatusFilter,
  CustomerCollectionsOverviewItem,
} from '../../api/customers/customers.types';
import { Customer } from '../../types/customer';
import { formatCurrency } from '../../utils/formatters';
import { Card } from '../../components/ui/card';
import { Button } from '../../components/ui/button';
import { Badge } from '../../components/ui/badge';
import {
  AlertCircle,
  ArrowRight,
  Building,
  CheckCircle2,
  Clock,
  DollarSign,
  Eye,
  MapPin,
  MessageSquare,
  Phone,
  RefreshCw,
  Search,
  UserCheck,
  Users,
} from 'lucide-react';
import { cn } from '../../utils/cn';
import { extractErrorMessage } from '../../api/client';
import { whatsAppService } from '../../services/WhatsAppService';

interface CustomerPaymentsTabProps {
  onSelectCustomer?: (customer: Customer) => void;
  className?: string;
}

type CollectionStatusCode = Exclude<CustomerCollectionStatusFilter, 'ALL'>;

const COLLECTION_STATUS_ORDER: CollectionStatusCode[] = [
  'OVERDUE',
  'NEAR_DUE',
  'PENDING',
  'PARTIALLY_PAID',
  'FULLY_PAID',
];

const COLLECTION_STATUS_META: Record<
  CollectionStatusCode,
  {
    label: string;
    badgeClass: string;
    rowAccentClass: string;
    cardAccentClass: string;
  }
> = {
  OVERDUE: {
    label: 'Overdue',
    badgeClass: 'border-red-200 bg-red-100 text-red-800 hover:bg-red-100',
    rowAccentClass: 'border-l-4 border-l-red-500 bg-red-50/35 hover:bg-red-50/65',
    cardAccentClass: 'border-l-4 border-l-red-500 bg-red-50/25',
  },
  NEAR_DUE: {
    label: 'Near Due',
    badgeClass: 'border-orange-200 bg-orange-100 text-orange-800 hover:bg-orange-100',
    rowAccentClass: 'border-l-4 border-l-orange-500 bg-orange-50/35 hover:bg-orange-50/65',
    cardAccentClass: 'border-l-4 border-l-orange-500 bg-orange-50/25',
  },
  PENDING: {
    label: 'Pending',
    badgeClass: 'border-yellow-300 bg-yellow-100 text-yellow-900 hover:bg-yellow-100',
    rowAccentClass: 'border-l-4 border-l-yellow-500 bg-yellow-50/35 hover:bg-yellow-50/65',
    cardAccentClass: 'border-l-4 border-l-yellow-500 bg-yellow-50/25',
  },
  PARTIALLY_PAID: {
    label: 'Partially Paid',
    badgeClass: 'border-blue-200 bg-blue-100 text-blue-800 hover:bg-blue-100',
    rowAccentClass: 'border-l-4 border-l-blue-500 bg-blue-50/35 hover:bg-blue-50/65',
    cardAccentClass: 'border-l-4 border-l-blue-500 bg-blue-50/25',
  },
  FULLY_PAID: {
    label: 'Fully Paid',
    badgeClass: 'border-emerald-200 bg-emerald-100 text-emerald-800 hover:bg-emerald-100',
    rowAccentClass: 'border-l-4 border-l-emerald-500 bg-emerald-50/35 hover:bg-emerald-50/65',
    cardAccentClass: 'border-l-4 border-l-emerald-500 bg-emerald-50/25',
  },
};

function getPrimaryCollectionStatus(
  statuses?: string[],
): CollectionStatusCode | undefined {
  if (!statuses || statuses.length === 0) return undefined;
  return COLLECTION_STATUS_ORDER.find((code) => statuses.includes(code));
}

function renderCollectionStatusBadges(statuses?: string[]) {
  if (!statuses || statuses.length === 0) return null;
  return (
    <div className="flex flex-wrap gap-1">
      {COLLECTION_STATUS_ORDER.filter((code) => statuses.includes(code)).map((code) => (
        <Badge
          key={code}
          variant="outline"
          className={cn('text-[10px] px-1.5 py-0 font-semibold', COLLECTION_STATUS_META[code].badgeClass)}
        >
          {COLLECTION_STATUS_META[code].label}
        </Badge>
      ))}
    </div>
  );
}

export function CustomerPaymentsTab({ onSelectCustomer, className }: CustomerPaymentsTabProps) {
  const navigate = useNavigate();
  const { currentUser, role } = useAuth();
  const { areas } = useAreas();
  const { users } = useUsers();

  const isDirector = role === 'DIRECTOR';
  const isAreaManager = role === 'AREA_MANAGER';
  const isRep = role === 'SALES_REP';
  const isMobileFieldRole = isRep || isAreaManager;

  const location = useLocation();
  const financeView = role === 'FINANCE_MANAGER' || role === 'FINANCE_OFFICER';
  const restored = new URLSearchParams(financeView ? location.search : '');
  const restoredPage = Number(restored.get('page'));
  const restoredStatus = restored.get('status');
  const [page, setPage] = useState(Number.isSafeInteger(restoredPage) && restoredPage > 0 ? restoredPage : 1);
  const [searchQuery, setSearchQuery] = useState(restored.get('search') ?? '');
  const [selectedAreaId, setSelectedAreaId] = useState(restored.get('area') ?? 'ALL');
  const [selectedRepId, setSelectedRepId] = useState(restored.get('rep') ?? 'ALL');
  const [collectionStatus, setCollectionStatus] = useState<CustomerCollectionStatusFilter>(
    restoredStatus === 'OVERDUE' || restoredStatus === 'NEAR_DUE' || restoredStatus === 'PENDING' ||
      restoredStatus === 'PARTIALLY_PAID' || restoredStatus === 'FULLY_PAID' ? restoredStatus : 'ALL',
  );
  const [onlyWithOutstanding, setOnlyWithOutstanding] = useState(restored.get('outstanding') !== 'false');

  const queryParams = useMemo(
    () => ({
      page,
      limit: 20,
      search: searchQuery.trim() || undefined,
      areaId: !isAreaManager && !isRep && selectedAreaId !== 'ALL' ? selectedAreaId : undefined,
      salesRepId: !isRep && selectedRepId !== 'ALL' ? selectedRepId : undefined,
      collectionStatus,
      onlyWithOutstanding: collectionStatus === 'FULLY_PAID' ? false : onlyWithOutstanding,
    }),
    [
      page,
      searchQuery,
      selectedAreaId,
      selectedRepId,
      collectionStatus,
      onlyWithOutstanding,
      isAreaManager,
      isRep,
    ],
  );

  const { data, isLoading, isFetching, isError, error, refetch } =
    useCustomerCollectionsOverview(queryParams);

  const customers = data?.data ?? [];
  const kpi = data?.kpi ?? {
    totalInvoiced: 0,
    totalCollected: 0,
    pendingApprovalAmount: 0,
    approvedPaidAmount: 0,
    totalOutstanding: 0,
    uncollectedBalance: 0,
    overdue: 0,
    nearDue: 0,
    pendingDue: 0,
  };
  const statusCounts = data?.statusCounts ?? {
    all: 0,
    overdue: 0,
    nearDue: 0,
    pending: 0,
    partiallyPaid: 0,
    fullyPaid: 0,
  };
  const canCollect = !isDirector && !financeView && (data?.permissions?.canCollect ?? true);
  const meta = data?.meta ?? { total: 0, page: 1, limit: 20, totalPages: 1 };

  const salesReps = useMemo(
    () =>
      (users || []).filter(
        (u) =>
          u.isActive &&
          u.role === 'SALES_REP' &&
          (selectedAreaId === 'ALL' || u.areaId === selectedAreaId),
      ),
    [users, selectedAreaId],
  );

  const openCustomerDetail = (item: CustomerCollectionsOverviewItem) => {
    if (onSelectCustomer) {
      onSelectCustomer({
        id: item.id,
        customerCode: item.customerCode || '',
        companyName: item.companyName,
        displayName: item.displayName,
        contactPerson: item.contactPerson,
        whatsappNumber: item.whatsappNumber || '',
        primaryContactNumber: item.primaryContactNumber,
      } as unknown as Customer);
      return;
    }
    if (financeView) {
      const saved = new URLSearchParams({
        page: String(page), search: searchQuery, area: selectedAreaId, rep: selectedRepId,
        status: collectionStatus, outstanding: String(onlyWithOutstanding),
      });
      navigate(`/payments/collect/${item.id}`, {
        state: buildEntryNavigationState({ pathname: location.pathname, search: `?${saved}` }, 'Customer Collections'),
      });
    } else {
      navigate(`/payments/collect/${item.id}`);
    }
  };

  return (
    <div className={cn('space-y-4', className)}>
      {/* Role Scope Banner */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50/80 px-3.5 py-2.5 text-xs">
        <div className="flex items-center gap-2 text-slate-700">
          <Users className="h-4 w-4 text-primary shrink-0" />
          <span>
            {isDirector && (
              <>
                <strong>Director View (Read-Only):</strong> Viewing all customer balances and
                collector records. Payment collection is disabled for Director.
              </>
            )}
            {isAreaManager && (
              <>
                <strong>Area Manager Territory:</strong> Showing customers assigned to{' '}
                <span className="font-semibold">{currentUser?.areaName || 'your area'}</span>.
              </>
            )}
            {isRep && (
              <>
                <strong>Sales Rep Territory:</strong> Showing only customers assigned to you.
              </>
            )}
            {!isDirector && !isAreaManager && !isRep && (
              <>
                <strong>All Customers:</strong>{' '}
                {financeView ? 'Review customer balances and collection history. Record Finance payments in Income & Collections.' : 'Full access to view balances and collect payments.'}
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

      {/* KPI Summary Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <Card className="p-3.5 border-slate-200">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>Total Outstanding</span>
            <DollarSign className="h-4 w-4 text-slate-400" />
          </div>
          <div className="text-lg sm:text-xl font-bold text-slate-900 mt-1 tabular-nums">
            {formatCurrency(kpi.totalOutstanding)}
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5">
            Collectible: {formatCurrency(kpi.uncollectedBalance)}
          </div>
        </Card>

        <Card
          onClick={() => {
            setCollectionStatus('OVERDUE');
            setPage(1);
          }}
          className={cn(
            'p-3.5 border-red-200 bg-red-50/40 cursor-pointer transition-all hover:shadow-sm',
            collectionStatus === 'OVERDUE' && 'ring-2 ring-red-400',
          )}
        >
          <div className="flex items-center justify-between text-xs text-red-700 font-medium">
            <span>Overdue Balance</span>
            <AlertCircle className="h-4 w-4 text-red-600" />
          </div>
          <div className="text-lg sm:text-xl font-bold text-red-700 mt-1 tabular-nums">
            {formatCurrency(kpi.overdue)}
          </div>
          <div className="text-[11px] text-red-600/90 mt-0.5">Past credit due date</div>
        </Card>

        <Card
          onClick={() => {
            setCollectionStatus('NEAR_DUE');
            setPage(1);
          }}
          className={cn(
            'p-3.5 border-amber-200 bg-amber-50/40 cursor-pointer transition-all hover:shadow-sm',
            collectionStatus === 'NEAR_DUE' && 'ring-2 ring-amber-400',
          )}
        >
          <div className="flex items-center justify-between text-xs text-amber-800 font-medium">
            <span>Nearby Due (≤ 7 Days)</span>
            <Clock className="h-4 w-4 text-amber-600" />
          </div>
          <div className="text-lg sm:text-xl font-bold text-amber-800 mt-1 tabular-nums">
            {formatCurrency(kpi.nearDue)}
          </div>
          <div className="text-[11px] text-amber-700 mt-0.5">Follow up promptly</div>
        </Card>

        <Card className="p-3.5 border-sky-200 bg-sky-50/40">
          <div className="flex items-center justify-between text-xs text-sky-800 font-medium">
            <span>Pending Finance</span>
            <CheckCircle2 className="h-4 w-4 text-sky-600" />
          </div>
          <div className="text-lg sm:text-xl font-bold text-sky-800 mt-1 tabular-nums">
            {formatCurrency(kpi.pendingApprovalAmount)}
          </div>
          <div className="text-[11px] text-sky-700 mt-0.5">Collected, awaiting approval</div>
        </Card>
      </div>

      {/* Search & Filters Bar */}
      <Card className="p-3 sm:p-4 border-slate-200 space-y-3">
        <div className={cn("flex flex-col gap-2.5 sm:flex-row", financeView && "sm:flex-wrap")}>
          <div className={cn("relative flex-1", financeView && "min-w-0 sm:min-w-[14rem]")}>
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setPage(1);
              }}
              placeholder="Search customer name, code, or phone..."
              className="w-full pl-9 pr-3 h-10 sm:h-9 text-sm rounded-lg border border-slate-300 bg-white focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary"
            />
          </div>

          {!isRep && !isAreaManager && (
            <select
              value={selectedAreaId}
              onChange={(e) => {
                setSelectedAreaId(e.target.value);
                setSelectedRepId('ALL');
                setPage(1);
              }}
              className="h-10 sm:h-9 px-3 text-sm rounded-lg border border-slate-300 bg-white"
            >
              <option value="ALL">All Areas</option>
              {(areas || []).map((a) => (
                <option key={a.id} value={a.id}>
                  {a.areaName}
                </option>
              ))}
            </select>
          )}

          {!isRep && (
            <select
              value={selectedRepId}
              onChange={(e) => {
                setSelectedRepId(e.target.value);
                setPage(1);
              }}
              className="h-10 sm:h-9 px-3 text-sm rounded-lg border border-slate-300 bg-white"
            >
              <option value="ALL">All Sales Reps</option>
              {salesReps.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.name}
                </option>
              ))}
            </select>
          )}

          {collectionStatus === 'ALL' && (
            <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 px-2.5 py-2 rounded-lg border border-slate-200 bg-slate-50 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={onlyWithOutstanding}
                onChange={(e) => {
                  setOnlyWithOutstanding(e.target.checked);
                  setPage(1);
                }}
                className="rounded border-slate-300"
              />
              Outstanding only
            </label>
          )}
        </div>

        {/* Collection Status Filter Pills */}
        <div className="flex flex-wrap items-center gap-1.5 pt-1 border-t border-slate-100">
          {(
            [
              {
                key: 'ALL' as const,
                label: 'All',
                count: statusCounts.all,
                activeClass: 'bg-slate-800 text-white border-slate-800',
                inactiveClass: 'border-slate-300 bg-slate-50 text-slate-700 hover:bg-slate-100',
                countActiveClass: 'bg-white/20 text-white',
                countInactiveClass: 'bg-slate-200/80 text-slate-700',
              },
              {
                key: 'OVERDUE' as const,
                label: 'Overdue',
                count: statusCounts.overdue,
                activeClass: 'bg-red-600 text-white border-red-600',
                inactiveClass: 'border-red-200 bg-red-50/80 text-red-700 hover:bg-red-100/80',
                countActiveClass: 'bg-white/20 text-white',
                countInactiveClass: 'bg-red-100 text-red-800',
              },
              {
                key: 'NEAR_DUE' as const,
                label: 'Near Due (≤ 7d)',
                count: statusCounts.nearDue,
                activeClass: 'bg-orange-600 text-white border-orange-600',
                inactiveClass: 'border-orange-200 bg-orange-50/80 text-orange-700 hover:bg-orange-100/80',
                countActiveClass: 'bg-white/20 text-white',
                countInactiveClass: 'bg-orange-100 text-orange-800',
              },
              {
                key: 'PENDING' as const,
                label: 'Pending',
                count: statusCounts.pending,
                activeClass: 'bg-yellow-500 text-yellow-950 border-yellow-500',
                inactiveClass: 'border-yellow-300 bg-yellow-50/80 text-yellow-800 hover:bg-yellow-100/80',
                countActiveClass: 'bg-yellow-950/15 text-yellow-950',
                countInactiveClass: 'bg-yellow-200/70 text-yellow-900',
              },
              {
                key: 'PARTIALLY_PAID' as const,
                label: 'Partially Paid',
                count: statusCounts.partiallyPaid,
                activeClass: 'bg-blue-600 text-white border-blue-600',
                inactiveClass: 'border-blue-200 bg-blue-50/80 text-blue-700 hover:bg-blue-100/80',
                countActiveClass: 'bg-white/20 text-white',
                countInactiveClass: 'bg-blue-100 text-blue-800',
              },
              {
                key: 'FULLY_PAID' as const,
                label: 'Fully Paid',
                count: statusCounts.fullyPaid,
                activeClass: 'bg-emerald-600 text-white border-emerald-600',
                inactiveClass: 'border-emerald-200 bg-emerald-50/80 text-emerald-700 hover:bg-emerald-100/80',
                countActiveClass: 'bg-white/20 text-white',
                countInactiveClass: 'bg-emerald-100 text-emerald-800',
              },
            ] as const
          ).map((pill) => {
            const isActive = collectionStatus === pill.key;
            return (
              <button
                key={pill.key}
                type="button"
                onClick={() => {
                  setCollectionStatus(pill.key);
                  setPage(1);
                }}
                className={cn(
                  'inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium transition-colors',
                  isActive ? pill.activeClass : pill.inactiveClass,
                )}
              >
                <span>{pill.label}</span>
                <span
                  className={cn(
                    'rounded-full px-1.5 py-0.2 text-[10.5px] font-semibold tabular-nums',
                    isActive ? pill.countActiveClass : pill.countInactiveClass,
                  )}
                >
                  {pill.count}
                </span>
              </button>
            );
          })}
        </div>
        <p className="text-[11px] text-slate-500">
          Partially paid customers also appear under Overdue, Near Due, or Pending based on their
          remaining invoice due dates.
        </p>
      </Card>

      {/* Loading / Error / Empty */}
      {isLoading ? (
        <Card className="p-8 text-center text-sm text-slate-500">
          Loading customer collections...
        </Card>
      ) : isError ? (
        <Card className="p-8 text-center space-y-3 border-red-200 bg-red-50/40">
          <AlertCircle className="h-8 w-8 text-red-500 mx-auto" />
          <div className="text-sm font-semibold text-red-800">
            Failed to load customer collections
          </div>
          <p className="text-xs text-red-700 max-w-md mx-auto">
            {extractErrorMessage(error, 'Unable to load customer outstanding balances.')}
          </p>
          <Button type="button" variant="outline" size="sm" onClick={() => refetch()}>
            Retry
          </Button>
        </Card>
      ) : customers.length === 0 ? (
        <Card className="p-8 text-center space-y-2">
          <Building className="h-8 w-8 text-slate-300 mx-auto" />
          <div className="text-sm font-semibold text-slate-700">No matching customers found</div>
          <p className="text-xs text-slate-500">
            Try clearing your search or toggling &ldquo;Outstanding only&rdquo;.
          </p>
        </Card>
      ) : (
        <>
          {/* Mobile-First Cards (Always on mobile, and primary view for Sales Rep / Area Manager) */}
          <div
            className={cn(
              'grid gap-3',
              isMobileFieldRole
                ? 'grid-cols-1 md:grid-cols-2 xl:grid-cols-3'
                : financeView ? 'grid-cols-1 sm:grid-cols-2 xl:hidden' : 'grid-cols-1 md:hidden',
            )}
          >
            {customers.map((c) => {
              const whatsappPhone = c.whatsappNumber || c.primaryContactNumber;
              const primaryStatus = getPrimaryCollectionStatus(c.collectionStatuses);
              return (
                <Card
                  key={c.id}
                  onClick={() => openCustomerDetail(c)}
                  className={cn(
                    'p-4 border-slate-200 hover:border-primary/50 hover:shadow-md transition-all cursor-pointer flex flex-col justify-between gap-3',
                    primaryStatus && COLLECTION_STATUS_META[primaryStatus].cardAccentClass,
                  )}
                >
                  <div className="space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <h3 className="text-sm font-bold text-slate-900 truncate">
                          {c.displayName || c.companyName}
                        </h3>
                        <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-slate-500 mt-0.5">
                          {c.customerCode && (
                            <span className="font-mono bg-slate-100 px-1.5 py-0.5 rounded">
                              {c.customerCode}
                            </span>
                          )}
                          {c.area?.areaName && (
                            <span className="inline-flex items-center gap-0.5">
                              <MapPin className="h-3 w-3" /> {c.area.areaName}
                            </span>
                          )}
                        </div>
                      </div>
                      <Badge
                        variant={c.overdue > 0 ? 'destructive' : c.nearDue > 0 ? 'warning' : 'outline'}
                        className="shrink-0 text-[10px]"
                      >
                        {c.outstandingInvoiceCount} inv
                      </Badge>
                    </div>

                    {renderCollectionStatusBadges(c.collectionStatuses)}

                    <div className="grid grid-cols-2 gap-2 rounded-lg bg-slate-50 p-2.5 text-xs">
                      <div>
                        <div className="text-[10.5px] text-slate-500">Outstanding</div>
                        <div className="font-bold text-slate-900 tabular-nums">
                          {formatCurrency(c.totalOutstanding)}
                        </div>
                      </div>
                      <div>
                        <div className="text-[10.5px] text-slate-500">Collectible Now</div>
                        <div className="font-bold text-emerald-700 tabular-nums">
                          {formatCurrency(c.uncollectedBalance)}
                        </div>
                      </div>
                      {c.overdue > 0 && (
                        <div>
                          <div className="text-[10.5px] text-red-600">Overdue</div>
                          <div className="font-bold text-red-700 tabular-nums">
                            {formatCurrency(c.overdue)}
                          </div>
                        </div>
                      )}
                      {c.pendingApprovalAmount > 0 && (
                        <div>
                          <div className="text-[10.5px] text-sky-700">Pending Finance</div>
                          <div className="font-semibold text-sky-700 tabular-nums">
                            {formatCurrency(c.pendingApprovalAmount)}
                          </div>
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-2 pt-1 border-t border-slate-100">
                    <div className="flex items-center gap-2 text-[11px] text-slate-500 truncate">
                      <Phone className="h-3 w-3 shrink-0" />
                      <span className="truncate">{c.primaryContactNumber}</span>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      {whatsappPhone && (
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={(e) => {
                            e.stopPropagation();
                            whatsAppService.openChat(
                              whatsappPhone,
                              `Hello ${c.displayName || c.companyName}, your current outstanding balance with DNS Import & Export is LKR ${c.totalOutstanding.toLocaleString('en-LK', { minimumFractionDigits: 2 })}.`,
                            );
                          }}
                          className="h-9 px-2.5 text-emerald-700 border-emerald-200 hover:bg-emerald-50"
                          title="Message on WhatsApp"
                        >
                          <MessageSquare className="h-3.5 w-3.5" />
                        </Button>
                      )}
                      <Button
                        type="button"
                        size="sm"
                        className="h-9 px-3 text-xs font-semibold gap-1"
                        onClick={(e) => {
                          e.stopPropagation();
                          openCustomerDetail(c);
                        }}
                      >
                        {canCollect ? (
                          <>
                            Collect <ArrowRight className="h-3.5 w-3.5" />
                          </>
                        ) : (
                          <>
                            <Eye className="h-3.5 w-3.5" /> View
                          </>
                        )}
                      </Button>
                    </div>
                  </div>
                </Card>
              );
            })}
          </div>

          {/* Desktop Table (for Manager, Sales Manager, Director) */}
          {!isMobileFieldRole && (
            <Card className={cn("hidden overflow-hidden border-slate-200", financeView ? "xl:block" : "md:block")}>
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left">
                  <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 uppercase text-[11px]">
                    <tr>
                      <th className="py-3 px-4">Customer</th>
                      <th className="py-3 px-3">Status</th>
                      <th className="py-3 px-3">Area / Rep</th>
                      <th className="py-3 px-3 text-right">Total Invoiced</th>
                      <th className="py-3 px-3 text-right">Pending Finance</th>
                      <th className="py-3 px-3 text-right">Overdue</th>
                      <th className="py-3 px-3 text-right">Near Due</th>
                      <th className="py-3 px-3 text-right">Outstanding</th>
                      <th className="py-3 px-4 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 bg-white">
                    {customers.map((c) => {
                      const statuses = c.collectionStatuses ?? [];
                      const primaryStatus = getPrimaryCollectionStatus(statuses);
                      return (
                      <tr
                        key={c.id}
                        onClick={() => openCustomerDetail(c)}
                        className={cn(
                          'cursor-pointer transition-colors',
                          primaryStatus
                            ? COLLECTION_STATUS_META[primaryStatus].rowAccentClass
                            : 'hover:bg-slate-50/80',
                        )}
                      >
                        <td className="py-3 px-4">
                          <div className="font-bold text-slate-900">
                            {c.displayName || c.companyName}
                          </div>
                          <div className="text-[11px] text-slate-500">
                            {c.customerCode || 'No Code'} • {c.primaryContactNumber}
                          </div>
                        </td>
                        <td className="py-3 px-3">
                          {renderCollectionStatusBadges(statuses)}
                        </td>
                        <td className="py-3 px-3">
                          <div className="text-slate-700">{c.area?.areaName || '-'}</div>
                          <div className="text-[11px] text-slate-500 flex items-center gap-1">
                            <UserCheck className="h-3 w-3" />
                            {c.salesRep?.displayName || c.salesRep?.fullName || 'Unassigned'}
                          </div>
                        </td>
                        <td className="py-3 px-3 text-right tabular-nums text-slate-700">
                          {formatCurrency(c.totalInvoiced)}
                        </td>
                        <td className="py-3 px-3 text-right tabular-nums text-sky-700 font-medium">
                          {formatCurrency(c.pendingApprovalAmount)}
                        </td>
                        <td className="py-3 px-3 text-right tabular-nums font-semibold text-red-700">
                          {c.overdue > 0 ? formatCurrency(c.overdue) : '-'}
                        </td>
                        <td className="py-3 px-3 text-right tabular-nums font-medium text-orange-700">
                          {c.nearDue > 0 ? formatCurrency(c.nearDue) : '-'}
                        </td>
                        <td className="py-3 px-3 text-right tabular-nums font-bold text-slate-900">
                          <div>{formatCurrency(c.totalOutstanding)}</div>
                          {c.uncollectedBalance !== c.totalOutstanding && (
                            <div className="text-[10.5px] font-normal text-emerald-700">
                              Collectible: {formatCurrency(c.uncollectedBalance)}
                            </div>
                          )}
                        </td>
                        <td className="py-3 px-4 text-right" onClick={(e) => e.stopPropagation()}>
                          <Button
                            type="button"
                            size="sm"
                            variant={canCollect ? 'default' : 'outline'}
                            onClick={() => openCustomerDetail(c)}
                            className="h-8 text-xs gap-1"
                          >
                            {canCollect ? (
                              <>
                                Collect <ArrowRight className="h-3.5 w-3.5" />
                              </>
                            ) : (
                              <>
                                <Eye className="h-3.5 w-3.5" /> View Details
                              </>
                            )}
                          </Button>
                        </td>
                      </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </Card>
          )}

          {/* Pagination */}
          {meta.totalPages > 1 && (
            <div className="flex items-center justify-between text-xs text-slate-600 pt-1">
              <span>
                Page {meta.page} of {meta.totalPages} ({meta.total} customers)
              </span>
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={meta.page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                >
                  Previous
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={meta.page >= meta.totalPages}
                  onClick={() => setPage((p) => p + 1)}
                >
                  Next
                </Button>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
