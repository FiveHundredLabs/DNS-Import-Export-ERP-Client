import { FinanceEmptyState } from '../../finance/components/FinanceEmptyState';
import React, { useEffect, useMemo, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { buildEntryNavigationState } from '../../../utils/navigationContext';
import { useUsers } from '../../../hooks/useUsers';
import { invoicePaymentsApi } from '../../../api/invoice-payments/invoice-payments.api';
import {
  AlertCircle,
  Banknote,
  Calendar,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  CreditCard,
  Eye,
  Landmark,
  RefreshCw,
  Search,
  UserCheck,
  Wallet,
  X,
  XCircle,
} from 'lucide-react';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { useAuth } from '@/hooks/useAuth';
import { useAreas } from '@/api/areas/areas.hooks';
import { useCollectionSummary } from '@/api/invoice-payments/invoice-payments.hooks';
import type {
  ApiPaymentMethod,
  CollectionSummaryQueryParams,
  CollectionTrackingRoleFilter,
  InvoicePaymentStatus,
} from '@/api/invoice-payments/invoice-payments.types';
import { formatCurrency, formatDate, formatDateTime } from '@/utils/formatters';
import { cn } from '@/utils/cn';

type ViewTab = 'RECEIPTS' | 'COLLECTORS' | 'DATE_WISE';

const ROLE_LABELS: Record<string, string> = {
  MANAGER: 'Manager',
  SALES_MANAGER: 'Sales Manager',
  AREA_MANAGER: 'Area Manager',
  SALES_REP: 'Sales Rep',
  DIRECTOR: 'Director',
};

const STATUS_OPTIONS: Array<{ value: '' | InvoicePaymentStatus; label: string }> = [
  { value: '', label: 'All Statuses' },
  { value: 'APPROVED', label: 'Approved' },
  { value: 'PENDING', label: 'Pending Approval' },
  { value: 'REJECTED', label: 'Rejected' },
  { value: 'REVERSED', label: 'Reversed' },
  { value: 'BOUNCED', label: 'Bounced' },
];

const PAYMENT_METHOD_OPTIONS: Array<{ value: '' | ApiPaymentMethod; label: string }> = [
  { value: '', label: 'All Methods' },
  { value: 'CASH', label: 'Cash' },
  { value: 'BANK_TRANSFER', label: 'Bank Transfer' },
  { value: 'CHEQUE', label: 'Cheque' },
];

function formatRoleLabel(code?: string | null): string {
  if (!code) return 'User';
  return ROLE_LABELS[code] ?? code.replace(/_/g, ' ');
}

function getStatusBadge(status: InvoicePaymentStatus) {
  switch (status) {
    case 'APPROVED':
      return (
        <Badge variant="success" className="gap-1">
          <CheckCircle2 className="h-3 w-3" />
          Approved
        </Badge>
      );
    case 'PENDING':
      return (
        <Badge variant="warning" className="gap-1">
          <Clock className="h-3 w-3" />
          Pending
        </Badge>
      );
    case 'REJECTED':
      return (
        <Badge variant="destructive" className="gap-1">
          <XCircle className="h-3 w-3" />
          Rejected
        </Badge>
      );
    case 'BOUNCED':
      return (
        <Badge variant="destructive" className="gap-1">
          <AlertCircle className="h-3 w-3" />
          Bounced
        </Badge>
      );
    case 'REVERSED':
      return (
        <Badge variant="outline" className="gap-1 text-slate-600">
          Reversed
        </Badge>
      );
    default:
      return <Badge variant="outline">{status}</Badge>;
  }
}

export function SalesCollectionReportPage({ receiptBasePath = '/payments' }: { receiptBasePath?: string }) {
  const location = useLocation();
  const financeReport = receiptBasePath === '/finance/collections';
  const restored = new URLSearchParams(financeReport ? location.search : '');
  const { currentUser, role } = useAuth();
  const roleCode = currentUser?.role ?? role ?? '';

  const isSalesRep = roleCode === 'SALES_REP';
  const isAreaManager = roleCode === 'AREA_MANAGER';
  const isSalesManager = roleCode === 'SALES_MANAGER';
  const isDirector = roleCode === 'DIRECTOR';
  const canFilterRole = !isSalesRep && !isAreaManager;
  const canFilterArea = !isSalesRep && !isAreaManager;

  const todayStr = useMemo(() => financeReport
    ? new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Colombo' }).format(new Date())
    : new Date().toISOString().split('T')[0], [financeReport]);
  const thirtyDaysAgoStr = useMemo(() => {
    const d = new Date(`${todayStr}T00:00:00Z`);
    d.setUTCDate(d.getUTCDate() - 30);
    return d.toISOString().split('T')[0];
  }, [todayStr]);

  // Filters
  const [startDate, setStartDate] = useState(restored.get('startDate') ?? thirtyDaysAgoStr);
  const [endDate, setEndDate] = useState(restored.get('endDate') ?? todayStr);
  const restoredRole = restored.get('role');
  const [selectedRole, setSelectedRole] = useState<'' | CollectionTrackingRoleFilter>(
    restoredRole === 'MANAGER' || restoredRole === 'SALES_MANAGER' ||
      restoredRole === 'AREA_MANAGER' || restoredRole === 'SALES_REP' ? restoredRole : '',
  );
  const [selectedAreaId, setSelectedAreaId] = useState(restored.get('area') ?? '');
  const [selectedCollectorId, setSelectedCollectorId] = useState(restored.get('collector') ?? '');
  const [selectedStatus, setSelectedStatus] = useState(STATUS_OPTIONS.find(({ value }) => value === restored.get('status'))?.value ?? '');
  const [selectedMethod, setSelectedMethod] = useState(PAYMENT_METHOD_OPTIONS.find(({ value }) => value === restored.get('method'))?.value ?? '');
  const [searchInput, setSearchInput] = useState(restored.get('search') ?? '');
  const [debouncedSearch, setDebouncedSearch] = useState(restored.get('search') ?? '');

  // Pagination & Tabs
  const restoredPage = Number(restored.get('page'));
  const restoredPageSize = Number(restored.get('pageSize'));
  const [page, setPage] = useState(Number.isSafeInteger(restoredPage) && restoredPage > 0 ? restoredPage : 1);
  const [pageSize, setPageSize] = useState([15, 25, 50].includes(restoredPageSize) ? restoredPageSize : 25);
  const [activeTab, setActiveTab] = useState<ViewTab>('RECEIPTS');

  // Debounce search input to prevent unnecessary API calls while typing
  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedSearch(searchInput.trim());
    }, 350);
    return () => window.clearTimeout(timer);
  }, [searchInput]);

  // Only fetch areas for roles that have an area filter
  const { data: areasRes } = useAreas(undefined, { enabled: canFilterArea });
  const areas = areasRes?.data ?? [];

  // Build server-side query params
  const queryParams = useMemo<CollectionSummaryQueryParams>(() => {
    const params: CollectionSummaryQueryParams = {
      page,
      pageSize,
    };
    if (startDate) params.startDate = startDate;
    if (endDate) params.endDate = endDate;
    if (!isSalesRep && selectedCollectorId) params.collectedBy = selectedCollectorId;
    if (canFilterRole && selectedRole) params.collectorRole = selectedRole;
    if (canFilterArea && selectedAreaId) params.areaId = selectedAreaId;
    if (selectedStatus) params.status = selectedStatus;
    if (selectedMethod) params.paymentMethod = selectedMethod;
    if (debouncedSearch) params.search = debouncedSearch;
    return params;
  }, [
    page,
    pageSize,
    startDate,
    endDate,
    isSalesRep,
    selectedCollectorId,
    canFilterRole,
    selectedRole,
    canFilterArea,
    selectedAreaId,
    selectedStatus,
    selectedMethod,
    debouncedSearch,
  ]);

  const {
    data,
    isLoading,
    isFetching,
    isPlaceholderData,
    isError,
    error,
    refetch,
  } = useCollectionSummary(queryParams);

  // Scoped collectors from backend (filtered client-side only by currently chosen role/area dropdown)
  const collectorOptions = useMemo(() => {
    const list = data?.scopedCollectors ?? [];
    return list.filter((u) => {
      if (selectedRole && u.roleCode !== selectedRole) return false;
      if (selectedAreaId && u.areaId !== selectedAreaId) return false;
      return true;
    });
  }, [data?.scopedCollectors, selectedRole, selectedAreaId]);

  const roleFilterOptions = useMemo(() => {
    if (data?.allowedFilterRoles && data.allowedFilterRoles.length > 0) {
      return data.allowedFilterRoles;
    }
    if (isSalesManager) return ['AREA_MANAGER', 'SALES_REP'];
    if (canFilterRole) return ['MANAGER', 'SALES_MANAGER', 'AREA_MANAGER', 'SALES_REP'];
    return [];
  }, [data?.allowedFilterRoles, isSalesManager, canFilterRole]);

  const hasActiveFilters = Boolean(
    selectedRole ||
      selectedAreaId ||
      selectedCollectorId ||
      selectedStatus ||
      selectedMethod ||
      debouncedSearch || (financeReport && (startDate !== thirtyDaysAgoStr || endDate !== todayStr)),
  );

  const handleClearFilters = () => {
    if (financeReport) {
      setStartDate(thirtyDaysAgoStr);
      setEndDate(todayStr);
    }
    setSelectedRole('');
    setSelectedAreaId('');
    setSelectedCollectorId('');
    setSelectedStatus('');
    setSelectedMethod('');
    setSearchInput('');
    setDebouncedSearch('');
    setPage(1);
  };

  const handleDrillDownCollector = (collectorId: string) => {
    setSelectedCollectorId(collectorId);
    setPage(1);
    setActiveTab('RECEIPTS');
  };

  const receiptReturn = new URLSearchParams({
    startDate, endDate, role: selectedRole, area: selectedAreaId, collector: selectedCollectorId,
    status: selectedStatus, method: selectedMethod, search: searchInput.trim(),
    page: String(page), pageSize: String(pageSize),
  });
  const receiptNavigation = buildEntryNavigationState(
    financeReport ? { pathname: location.pathname, search: `?${receiptReturn}` } : location,
    'Sales Collection Tracking',
  );

  const kpi = data?.kpi;
  const receipts = data?.detailedPayments.data ?? [];
  const meta = data?.detailedPayments.meta ?? { page: 1, pageSize, total: 0, totalPages: 0 };
  const startItem = meta.total === 0 ? 0 : (meta.page - 1) * meta.pageSize + 1;
  const endItem = Math.min(meta.page * meta.pageSize, meta.total);

  const headerSubtitle = isSalesRep
    ? 'View all your recorded collections and check their Finance approval status.'
    : isAreaManager
      ? 'Track collections made by Sales Representatives in your assigned area.'
      : isSalesManager
        ? 'Track collections made by all Area Managers and Sales Representatives across the system.'
        : isDirector
          ? 'System-wide read-only tracking of all customer payment collections across all roles.'
          : financeReport
            ? 'Search receipts and check their status. The default date range covers the last 30 days.'
            : 'System-wide collection tracking across all users, roles, and dates.';

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-lg sm:text-xl font-bold text-slate-900 flex items-center gap-2">
            <Banknote className="h-5 w-5 text-primary" />
            {isSalesRep ? 'My Collection Tracking' : 'Collection Tracking'}
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">{headerSubtitle}</p>
        </div>
        <div className="flex items-center gap-2">
          {hasActiveFilters && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={handleClearFilters}
              className="h-9 text-xs gap-1 text-slate-600"
            >
              <X className="h-3.5 w-3.5" />
              Clear Filters
            </Button>
          )}
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => void refetch()}
            disabled={isFetching}
            className="h-9 text-xs gap-1.5"
          >
            <RefreshCw className={cn('h-3.5 w-3.5', isFetching && 'animate-spin')} />
            Refresh
          </Button>
        </div>
      </div>

      {/* KPI Summary Cards */}
      {isSalesRep ? (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <Card className="p-3.5 border-slate-200">
            <div className="text-xs text-slate-500 flex items-center justify-between">
              <span>Total Collected</span>
              <Wallet className="h-4 w-4 text-slate-400" />
            </div>
            <div className="text-lg font-bold text-slate-900 mt-1 tabular-nums">
              {formatCurrency(kpi?.totalCollected ?? 0)}
            </div>
            <div className="text-[11px] text-slate-500">
              {kpi?.totalReceipts ?? 0} receipt{(kpi?.totalReceipts ?? 0) === 1 ? '' : 's'}
            </div>
          </Card>

          <Card className="p-3.5 border-emerald-200 bg-emerald-50/40">
            <div className="text-xs text-emerald-800 flex items-center justify-between">
              <span>Approved</span>
              <CheckCircle2 className="h-4 w-4 text-emerald-600" />
            </div>
            <div className="text-lg font-bold text-emerald-900 mt-1 tabular-nums">
              {formatCurrency(kpi?.totalApproved ?? 0)}
            </div>
            <div className="text-[11px] text-emerald-700">
              {kpi?.approvedCount ?? 0} approved
            </div>
          </Card>

          <Card className="p-3.5 border-amber-200 bg-amber-50/40">
            <div className="text-xs text-amber-800 flex items-center justify-between">
              <span>Pending Approval</span>
              <Clock className="h-4 w-4 text-amber-600" />
            </div>
            <div className="text-lg font-bold text-amber-900 mt-1 tabular-nums">
              {kpi?.pendingCount ?? 0}
            </div>
            <div className="text-[11px] text-amber-700">Awaiting Finance review</div>
          </Card>

          <Card className="p-3.5 border-rose-200 bg-rose-50/40">
            <div className="text-xs text-rose-800 flex items-center justify-between">
              <span>Rejected</span>
              <XCircle className="h-4 w-4 text-rose-600" />
            </div>
            <div className="text-lg font-bold text-rose-900 mt-1 tabular-nums">
              {kpi?.rejectedCount ?? 0}
            </div>
            <div className="text-[11px] text-rose-700">Requires attention</div>
          </Card>
        </div>
      ) : (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <Card className="p-3.5 border-slate-200">
            <div className="text-xs text-slate-500 flex items-center justify-between">
              <span>Total Collected</span>
              <Wallet className="h-4 w-4 text-slate-400" />
            </div>
            <div className="text-lg font-bold text-slate-900 mt-1 tabular-nums">
              {formatCurrency(kpi?.totalCollected ?? 0)}
            </div>
            <div className="text-[11px] text-slate-500 flex flex-wrap gap-x-2">
              <span>Approved: {formatCurrency(kpi?.totalApproved ?? 0)}</span>
              <span>•</span>
              <span>{kpi?.pendingCount ?? 0} pending</span>
              {(kpi?.rejectedCount ?? 0) > 0 && (
                <>
                  <span>•</span>
                  <span className="text-rose-600 font-medium">{kpi?.rejectedCount} rejected</span>
                </>
              )}
            </div>
          </Card>

          <Card className="p-3.5 border-emerald-200 bg-emerald-50/40">
            <div className="text-xs text-emerald-800 flex items-center justify-between">
              <span>Cash Collected</span>
              <Banknote className="h-4 w-4 text-emerald-600" />
            </div>
            <div className="text-lg font-bold text-emerald-900 mt-1 tabular-nums">
              {formatCurrency(kpi?.cashTotal ?? 0)}
            </div>
          </Card>

          <Card className="p-3.5 border-amber-200 bg-amber-50/40">
            <div className="text-xs text-amber-800 flex items-center justify-between">
              <span>Cheque Collected</span>
              <CreditCard className="h-4 w-4 text-amber-600" />
            </div>
            <div className="text-lg font-bold text-amber-900 mt-1 tabular-nums">
              {formatCurrency(kpi?.chequeTotal ?? 0)}
            </div>
          </Card>

          <Card className="p-3.5 border-sky-200 bg-sky-50/40">
            <div className="text-xs text-sky-800 flex items-center justify-between">
              <span>Bank Transfers</span>
              <Landmark className="h-4 w-4 text-sky-600" />
            </div>
            <div className="text-lg font-bold text-sky-900 mt-1 tabular-nums">
              {formatCurrency(kpi?.bankTransferTotal ?? 0)}
            </div>
          </Card>
        </div>
      )}

      {/* Filter Bar */}
      <Card className="p-3 sm:p-4 border-slate-200 space-y-3">
        {/* Quick status pills for Sales Rep */}
        {isSalesRep && (
          <div className="flex flex-wrap gap-1.5">
            {(
              [
                { value: '', label: 'All' },
                { value: 'APPROVED', label: 'Approved' },
                { value: 'PENDING', label: 'Pending' },
                { value: 'REJECTED', label: 'Rejected' },
              ] as const
            ).map((pill) => (
              <button
                key={pill.label}
                type="button"
                onClick={() => {
                  setSelectedStatus(pill.value);
                  setPage(1);
                }}
                className={cn(
                  'px-3 py-1.5 rounded-full text-xs font-semibold transition-colors cursor-pointer',
                  selectedStatus === pill.value
                    ? 'bg-primary text-white shadow-xs'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200',
                )}
              >
                {pill.label}
              </button>
            ))}
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 text-xs">
          {/* Date Range */}
          <label className="min-w-0 space-y-1">
            <span className="text-slate-500 font-medium">From Date</span>
            <input
              type="date"
              value={startDate}
              onChange={(e) => {
                setStartDate(e.target.value);
                setPage(1);
              }}
              className="w-full min-w-0 h-9 px-2.5 rounded-lg border border-slate-300 bg-white text-sm"
            />
          </label>

          <label className="min-w-0 space-y-1">
            <span className="text-slate-500 font-medium">To Date</span>
            <input
              type="date"
              value={endDate}
              onChange={(e) => {
                setEndDate(e.target.value);
                setPage(1);
              }}
              className="w-full min-w-0 h-9 px-2.5 rounded-lg border border-slate-300 bg-white text-sm"
            />
          </label>

          {/* Role Filter (Sales Manager, Manager, Director) */}
          {canFilterRole && roleFilterOptions.length > 0 && (
            <label className="space-y-1">
              <span className="text-slate-500 font-medium">Role</span>
              <select
                value={selectedRole}
                onChange={(e) => {
                  setSelectedRole(e.target.value as '' | CollectionTrackingRoleFilter);
                  setSelectedCollectorId('');
                  setPage(1);
                }}
                className="w-full h-9 px-2.5 rounded-lg border border-slate-300 bg-white text-sm"
              >
                <option value="">All Roles</option>
                {roleFilterOptions.map((rc) => (
                  <option key={rc} value={rc}>
                    {formatRoleLabel(rc)}
                  </option>
                ))}
              </select>
            </label>
          )}

          {/* Collector / Sales Rep Selector (Area Manager, Sales Manager, Manager, Director) */}
          {!isSalesRep && (
            <label className="space-y-1">
              <span className="text-slate-500 font-medium">
                {isAreaManager ? 'Sales Representative' : 'Collector'}
              </span>
              <select
                value={selectedCollectorId}
                onChange={(e) => {
                  setSelectedCollectorId(e.target.value);
                  setPage(1);
                }}
                className="w-full h-9 px-2.5 rounded-lg border border-slate-300 bg-white text-sm"
              >
                <option value="">
                  {isAreaManager ? 'All Sales Reps in My Area' : 'All Collectors'}
                </option>
                {collectorOptions.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.fullName}
                    {!isAreaManager ? ` (${formatRoleLabel(u.roleCode)})` : ''}
                  </option>
                ))}
              </select>
            </label>
          )}

          {/* Area Filter (Sales Manager, Manager, Director) */}
          {canFilterArea && (
            <label className="space-y-1">
              <span className="text-slate-500 font-medium">Area</span>
              <select
                value={selectedAreaId}
                onChange={(e) => {
                  setSelectedAreaId(e.target.value);
                  setSelectedCollectorId('');
                  setPage(1);
                }}
                className="w-full h-9 px-2.5 rounded-lg border border-slate-300 bg-white text-sm"
              >
                <option value="">All Areas</option>
                {(areas ?? []).map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.areaName}
                  </option>
                ))}
              </select>
            </label>
          )}

          {/* Status Filter (for non-Sales Rep; Sales Rep has quick pills above) */}
          {!isSalesRep && (
            <label className="space-y-1">
              <span className="text-slate-500 font-medium">Status</span>
              <select
                value={selectedStatus}
                onChange={(e) => {
                  setSelectedStatus(e.target.value as '' | InvoicePaymentStatus);
                  setPage(1);
                }}
                className="w-full h-9 px-2.5 rounded-lg border border-slate-300 bg-white text-sm"
              >
                {STATUS_OPTIONS.map((opt) => (
                  <option key={opt.label} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </label>
          )}

          {/* Payment Method */}
          <label className="space-y-1">
            <span className="text-slate-500 font-medium">Payment Method</span>
            <select
              value={selectedMethod}
              onChange={(e) => {
                setSelectedMethod(e.target.value as '' | ApiPaymentMethod);
                setPage(1);
              }}
              className="w-full h-9 px-2.5 rounded-lg border border-slate-300 bg-white text-sm"
            >
              {PAYMENT_METHOD_OPTIONS.map((opt) => (
                <option key={opt.label} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </label>

          {/* Search */}
          <label className="space-y-1">
            <span className="text-slate-500 font-medium">Search</span>
            <div className="relative">
              <Search className="h-3.5 w-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchInput}
                onChange={(e) => { setSearchInput(e.target.value); setPage(1); }}
                placeholder="Receipt #, Invoice #, Customer..."
                className="w-full h-9 pl-8 pr-2.5 rounded-lg border border-slate-300 bg-white text-sm"
              />
            </div>
          </label>
        </div>
      </Card>

      {/* View Tabs (hidden for Sales Rep to keep UI simple & focused) */}
      {!isSalesRep && (
        <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-2">
          {(
            [
              { id: 'RECEIPTS', label: `Collection Records (${meta.total})` },
              {
                id: 'COLLECTORS',
                label: `${isAreaManager ? 'By Sales Rep' : 'By Collector'} (${data?.perCollectorSummary.length ?? 0})`,
              },
              { id: 'DATE_WISE', label: `Date-Wise (${data?.dateWiseSummary.length ?? 0})` },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={cn(
                'px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer',
                activeTab === tab.id
                  ? 'bg-primary text-white shadow-xs'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200',
              )}
            >
              {tab.label}
            </button>
          ))}
        </div>
      )}

      {/* Error State */}
      {isError && (
        <Card className="p-6 border-rose-200 bg-rose-50/50 text-center space-y-2">
          <div className="text-sm font-semibold text-rose-800">
            Failed to load collection tracking data
          </div>
          <p className="text-xs text-rose-600">
            {error instanceof Error ? error.message : 'Unexpected server error.'}
          </p>
          <Button type="button" size="sm" variant="outline" onClick={() => void refetch()}>
            Retry
          </Button>
        </Card>
      )}

      {/* Initial Loading State */}
      {isLoading && !data ? (
        <Card className="p-8 text-center text-sm text-slate-500">
          Loading collection records...
        </Card>
      ) : !isSalesRep && activeTab === 'COLLECTORS' ? (
        <Card className="overflow-hidden border-slate-200">
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 uppercase text-[11px]">
                <tr>
                  <th className="py-3 px-4">{isAreaManager ? 'Sales Rep' : 'Collector'}</th>
                  <th className="py-3 px-3 text-right">Receipts</th>
                  <th className="py-3 px-3 text-right">Cash</th>
                  <th className="py-3 px-3 text-right">Cheque</th>
                  <th className="py-3 px-3 text-right">Bank Transfer</th>
                  <th className="py-3 px-3 text-right">Approved</th>
                  <th className="py-3 px-3 text-right">Pending / Held</th>
                  <th className="py-3 px-4 text-right">Total Collected</th>
                  <th className="py-3 px-4 text-right" />
                </tr>
              </thead>
              <tbody
                className={cn(
                  'divide-y divide-slate-100 bg-white transition-opacity',
                  isPlaceholderData && 'opacity-60',
                )}
              >
                {(data?.perCollectorSummary ?? []).length === 0 ? (
                  <tr>
                    <td colSpan={9} className="py-8 text-center text-slate-400">
                      {receiptBasePath.startsWith('/finance/') ? (
                        <FinanceEmptyState title="No matching collector activity" compact>Try a different date range or clear the filters.</FinanceEmptyState>
                      ) : 'No collector activity found for the selected filters.'}
                    </td>
                  </tr>
                ) : (
                  data!.perCollectorSummary.map((row) => (
                    <tr key={row.collectorId} className="hover:bg-slate-50">
                      <td className="py-3 px-4">
                        <div className="font-bold text-slate-900 flex items-center gap-1.5">
                          <UserCheck className="h-3.5 w-3.5 text-primary" />
                          {row.collectorName}
                        </div>
                        <div className="text-[11px] text-slate-500">
                          {formatRoleLabel(row.collectorRole)}
                          {row.areaName ? ` • ${row.areaName}` : ''}
                        </div>
                      </td>
                      <td className="py-3 px-3 text-right tabular-nums">{row.receiptCount}</td>
                      <td className="py-3 px-3 text-right tabular-nums">
                        {formatCurrency(row.cashCollected)}
                      </td>
                      <td className="py-3 px-3 text-right tabular-nums">
                        {formatCurrency(row.chequeCollected)}
                      </td>
                      <td className="py-3 px-3 text-right tabular-nums">
                        {formatCurrency(row.bankTransferCollected)}
                      </td>
                      <td className="py-3 px-3 text-right tabular-nums text-emerald-700 font-medium">
                        {formatCurrency(row.totalApproved)}
                      </td>
                      <td className="py-3 px-3 text-right tabular-nums text-amber-700 font-semibold">
                        {formatCurrency(row.totalHeld)}
                      </td>
                      <td className="py-3 px-4 text-right font-bold tabular-nums text-slate-900">
                        {formatCurrency(row.totalCollected)}
                      </td>
                      <td className="py-3 px-4 text-right">
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          className="h-7 text-xs text-primary"
                          onClick={() => handleDrillDownCollector(row.collectorId)}
                        >
                          View History
                        </Button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </Card>
      ) : !isSalesRep && activeTab === 'DATE_WISE' ? (
        <Card className="overflow-hidden border-slate-200">
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 uppercase text-[11px]">
                <tr>
                  <th className="py-3 px-4">Date</th>
                  <th className="py-3 px-3">Collector</th>
                  <th className="py-3 px-3 text-right">Receipts</th>
                  <th className="py-3 px-3 text-right">Cash</th>
                  <th className="py-3 px-3 text-right">Cheque</th>
                  <th className="py-3 px-3 text-right">Bank Transfer</th>
                  <th className="py-3 px-4 text-right">Total</th>
                </tr>
              </thead>
              <tbody
                className={cn(
                  'divide-y divide-slate-100 bg-white transition-opacity',
                  isPlaceholderData && 'opacity-60',
                )}
              >
                {(data?.dateWiseSummary ?? []).length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-8 text-center text-slate-400">
                      {receiptBasePath.startsWith('/finance/') ? (
                        <FinanceEmptyState title="No collections in this date range" compact>Try a different date range or clear the filters.</FinanceEmptyState>
                      ) : 'No collections in this date range.'}
                    </td>
                  </tr>
                ) : (
                  data!.dateWiseSummary.map((row) => (
                    <tr key={`${row.date}_${row.collectorId}`} className="hover:bg-slate-50">
                      <td className="py-3 px-4 font-semibold">
                        <span className="inline-flex items-center gap-1.5">
                          <Calendar className="h-3.5 w-3.5 text-slate-400" />
                          {formatDate(row.date)}
                        </span>
                      </td>
                      <td className="py-3 px-3">
                        <div className="font-semibold text-slate-900">{row.collectorName}</div>
                        <div className="text-[11px] text-slate-500">
                          {formatRoleLabel(row.collectorRole)}
                          {row.areaName ? ` • ${row.areaName}` : ''}
                        </div>
                      </td>
                      <td className="py-3 px-3 text-right tabular-nums">{row.receiptCount}</td>
                      <td className="py-3 px-3 text-right tabular-nums">
                        {formatCurrency(row.cashAmount)}
                      </td>
                      <td className="py-3 px-3 text-right tabular-nums">
                        {formatCurrency(row.chequeAmount)}
                      </td>
                      <td className="py-3 px-3 text-right tabular-nums">
                        {formatCurrency(row.bankTransferAmount)}
                      </td>
                      <td className="py-3 px-4 text-right font-bold tabular-nums">
                        {formatCurrency(row.totalCollected)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </Card>
      ) : (
        /* Paginated Collection Records Ledger (Default for all roles) */
        <Card className="overflow-hidden border-slate-200">
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 uppercase text-[11px]">
                <tr>
                  <th className="py-3 px-4">Receipt #</th>
                  <th className="py-3 px-3">Collection Date</th>
                  <th className="py-3 px-3">Customer / Invoice</th>
                  {!isSalesRep && <th className="py-3 px-3">Collector</th>}
                  <th className="py-3 px-3">Method & Ref</th>
                  <th className="py-3 px-3">Status</th>
                  <th className="py-3 px-4 text-right">Amount</th>
                  <th className="py-3 px-4 text-right" />
                </tr>
              </thead>
              <tbody
                className={cn(
                  'divide-y divide-slate-100 bg-white transition-opacity',
                  isPlaceholderData && 'opacity-60',
                )}
              >
                {receipts.length === 0 ? (
                  <tr>
                    <td
                      colSpan={isSalesRep ? 7 : 8}
                      className="py-10 text-center text-slate-400"
                    >
                      {receiptBasePath.startsWith('/finance/') ? (
                        <FinanceEmptyState title="No matching collection records" compact>Try a different date range or clear the filters.</FinanceEmptyState>
                      ) : 'No collection records found matching your filters.'}
                    </td>
                  </tr>
                ) : (
                  receipts.map((p) => (
                    <tr key={p.id} className="hover:bg-slate-50">
                      <td className="py-3 px-4 font-mono font-bold text-slate-900">
                        {p.paymentNumber}
                      </td>
                      <td className="py-3 px-3 text-slate-600 whitespace-nowrap">
                        {formatDateTime(p.collectionDate)}
                      </td>
                      <td className="py-3 px-3">
                        <div className="font-semibold text-slate-900">
                          {p.invoice.customerName}
                        </div>
                        <div className="font-mono text-[11px] text-slate-500">
                          {p.invoice.invoiceNumber}
                        </div>
                      </td>
                      {!isSalesRep && (
                        <td className="py-3 px-3">
                          <div className="font-medium text-slate-900">{p.collector.fullName}</div>
                          <div className="text-[11px] text-slate-500">
                            {formatRoleLabel(p.collector.roleCode)}
                            {p.collector.areaName ? ` • ${p.collector.areaName}` : ''}
                          </div>
                        </td>
                      )}
                      <td className="py-3 px-3">
                        <div className="font-medium text-slate-800">
                          {p.paymentMethod.replace(/_/g, ' ')}
                        </div>
                        {p.paymentMethod === 'CHEQUE' && p.chequeNumber && (
                          <div className="text-[11px] text-slate-500 font-mono">
                            Chq #{p.chequeNumber}
                          </div>
                        )}
                        {p.paymentMethod === 'BANK_TRANSFER' && p.referenceNumber && (
                          <div className="text-[11px] text-slate-500 font-mono">
                            Ref: {p.referenceNumber}
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-3">
                        <div className="space-y-1">
                          {getStatusBadge(p.status)}
                          {p.status === 'REJECTED' && p.rejectionReason && (
                            <div
                              className="text-[11px] text-rose-600 max-w-[200px] truncate"
                              title={p.rejectionReason}
                            >
                              {p.rejectionReason}
                            </div>
                          )}
                        </div>
                      </td>
                      <td className="py-3 px-4 text-right font-bold tabular-nums text-slate-900 whitespace-nowrap">
                        {formatCurrency(p.amount)}
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <Link
                          to={`${receiptBasePath}/${p.id}`}
                          state={receiptNavigation}
                          className="inline-flex items-center gap-1 text-primary font-semibold hover:underline"
                        >
                          <Eye className="h-3.5 w-3.5" /> View
                        </Link>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          {/* Server-Side Pagination Footer */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 px-4 py-3 border-t border-slate-100 text-xs text-slate-600 bg-slate-50/40">
            <div className="flex items-center gap-3">
              <span>
                Showing <strong className="text-slate-900">{startItem}</strong>–
                <strong className="text-slate-900">{endItem}</strong> of{' '}
                <strong className="text-slate-900">{meta.total}</strong> records
              </span>
              <label className="inline-flex items-center gap-1.5">
                <span className="text-slate-500">Rows:</span>
                <select
                  value={pageSize}
                  onChange={(e) => {
                    setPageSize(Number(e.target.value));
                    setPage(1);
                  }}
                  className="h-7 px-2 rounded border border-slate-300 bg-white text-xs"
                >
                  <option value={15}>15</option>
                  <option value={25}>25</option>
                  <option value={50}>50</option>
                </select>
              </label>
            </div>

            <div className="flex items-center gap-2">
              <span className="text-slate-500">
                Page {meta.totalPages === 0 ? 0 : meta.page} of {meta.totalPages}
              </span>
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="h-8 px-2.5 text-xs"
                disabled={page <= 1 || isFetching}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
              >
                <ChevronLeft className="h-3.5 w-3.5" /> Prev
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="h-8 px-2.5 text-xs"
                disabled={page >= meta.totalPages || isFetching}
                onClick={() => setPage((p) => p + 1)}
              >
                Next <ChevronRight className="h-3.5 w-3.5" />
              </Button>
            </div>
          </div>
        </Card>
      )}
    </div>
  );
}
