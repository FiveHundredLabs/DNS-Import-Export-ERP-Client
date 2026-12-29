import { FinanceLink } from '../../finance/components/FinanceLink';
import { FinanceEmptyState } from '../../finance/components/FinanceEmptyState';
import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Banknote,
  Calendar,
  CreditCard,
  FileText,
  Landmark,
  MapPin,
  Search,
  Users,
  Wallet,
} from 'lucide-react';
import {
  useTeamWallet,
  useTeamWalletCollections,
} from '../../../api/invoice-payments/invoice-payments.hooks';
import type { TeamWalletMember } from '../../../api/invoice-payments/invoice-payments.types';
import { Badge } from '../../../components/ui/badge';
import { Button } from '../../../components/ui/button';
import { Card } from '../../../components/ui/card';
import { UserAvatar } from '../../../components/common/UserAvatar';
import { cn } from '../../../utils/cn';
import { formatCurrency, formatDate, formatDateTime } from '../../../utils/formatters';

interface TeamCashInHandTabProps {
  isDirector: boolean;
  financeView?: boolean;
}

const ROLE_LABELS: Record<string, string> = {
  MANAGER: 'Managers',
  SALES_MANAGER: 'Sales Managers',
  AREA_MANAGER: 'Area Managers',
  SALES_REP: 'Sales Reps',
};

const ROLE_BADGE_COLORS: Record<string, string> = {
  MANAGER: 'bg-purple-100 text-purple-800',
  SALES_MANAGER: 'bg-indigo-100 text-indigo-800',
  AREA_MANAGER: 'bg-blue-100 text-blue-800',
  SALES_REP: 'bg-slate-100 text-slate-700',
};

function formatMethodRef(item: {
  paymentMethod: string;
  referenceNumber?: string | null;
  transferDate?: string | null;
  chequeNumber?: string | null;
  chequeDate?: string | null;
}) {
  if (item.paymentMethod === 'BANK_TRANSFER') {
    const dt = item.transferDate ? formatDate(item.transferDate) : '';
    return `Ref: ${item.referenceNumber || '-'}${dt ? ` (${dt})` : ''}`;
  }
  if (item.paymentMethod === 'CHEQUE') {
    const dt = item.chequeDate ? formatDate(item.chequeDate) : '';
    return `Chq: ${item.chequeNumber || '-'}${dt ? ` (${dt})` : ''}`;
  }
  return 'Cash';
}

export function TeamCashInHandTab({ isDirector, financeView = false }: TeamCashInHandTabProps) {
  const { data: wallet, isLoading: walletLoading, isError: walletError, refetch: refetchWallet } = useTeamWallet(true);

  const [roleFilter, setRoleFilter] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCollectorId, setSelectedCollectorId] = useState<string>(
    isDirector || financeView ? 'ALL' : '',
  );
  const [todayOnly, setTodayOnly] = useState(false);
  const [page, setPage] = useState(1);

  const members = wallet?.members ?? [];
  const consolidated = wallet?.consolidated ?? {
    totalHeld: 0,
    cashHeld: 0,
    chequeHeld: 0,
    bankTransferHeld: 0,
    notHandedOverTotal: 0,
    handoverRequestedTotal: 0,
    todayTotal: 0,
    overdueTotal: 0,
    paymentCount: 0,
    todayCount: 0,
    overdueCount: 0,
    memberCount: 0,
    membersWithBalanceCount: 0,
  };
  const scopeRoles = wallet?.scopeRoles ?? [];

  const filteredMembers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return members.filter((m) => {
      if (roleFilter !== 'ALL' && m.roleCode !== roleFilter) return false;
      if (!q) return true;
      return (
        m.fullName.toLowerCase().includes(q) ||
        m.displayName.toLowerCase().includes(q) ||
        (m.areaName ?? '').toLowerCase().includes(q)
      );
    });
  }, [members, roleFilter, searchQuery]);

  const effectiveCollectorId = useMemo(() => {
    if (financeView) {
      if (filteredMembers.some((member) => member.userId === selectedCollectorId)) return selectedCollectorId;
      if (searchQuery.trim()) return filteredMembers[0]?.userId ?? '';
      return 'ALL';
    }
    if (selectedCollectorId === 'ALL') return 'ALL';
    if (selectedCollectorId && members.some((m) => m.userId === selectedCollectorId)) {
      return selectedCollectorId;
    }
    if (isDirector) return 'ALL';
    return filteredMembers[0]?.userId ?? '';
  }, [selectedCollectorId, members, filteredMembers, isDirector, financeView, searchQuery]);

  const selectedMember: TeamWalletMember | null = useMemo(
    () => members.find((m) => m.userId === effectiveCollectorId) ?? null,
    [members, effectiveCollectorId],
  );

  const collectionsQuery = useTeamWalletCollections(
    {
      collectorId: effectiveCollectorId || undefined,
      roleCode:
        effectiveCollectorId === 'ALL' && roleFilter !== 'ALL'
          ? (roleFilter as 'MANAGER' | 'SALES_MANAGER' | 'AREA_MANAGER' | 'SALES_REP')
          : undefined,
      todayOnly,
      page,
      limit: 25,
    },
    Boolean(effectiveCollectorId),
  );

  const records = collectionsQuery.data?.data ?? [];
  const meta = collectionsQuery.data?.meta ?? { total: 0, page: 1, limit: 25, totalPages: 1 };

  return (
    <div className="space-y-4">
      {/* Consolidated Team KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <Card className="p-3.5 border-slate-200">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>Team Total Held</span>
            <Wallet className="h-4 w-4 text-primary" />
          </div>
          <div className="text-lg sm:text-xl font-bold text-slate-900 mt-1 tabular-nums">
            {formatCurrency(consolidated.totalHeld)}
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5">
            {consolidated.membersWithBalanceCount} of {consolidated.memberCount} user(s) holding funds
          </div>
        </Card>

        <Card className="p-3.5 border-emerald-200 bg-emerald-50/40">
          <div className="flex items-center justify-between text-xs text-emerald-800 font-medium">
            <span>Cash Held</span>
            <Banknote className="h-4 w-4 text-emerald-600" />
          </div>
          <div className="text-lg sm:text-xl font-bold text-emerald-800 mt-1 tabular-nums">
            {formatCurrency(consolidated.cashHeld)}
          </div>
          <div className="text-[11px] text-emerald-700 mt-0.5">
            Cheque: {formatCurrency(consolidated.chequeHeld)}
          </div>
        </Card>

        <Card className="p-3.5 border-sky-200 bg-sky-50/40">
          <div className="flex items-center justify-between text-xs text-sky-800 font-medium">
            <span>Today&apos;s Collections</span>
            <Calendar className="h-4 w-4 text-sky-600" />
          </div>
          <div className="text-lg sm:text-xl font-bold text-sky-800 mt-1 tabular-nums">
            {formatCurrency(consolidated.todayTotal)}
          </div>
          <div className="text-[11px] text-sky-700 mt-0.5">
            {consolidated.todayCount} receipt(s) today
          </div>
        </Card>

        <Card
          className={cn(
            'p-3.5',
            consolidated.overdueTotal > 0
              ? 'border-red-300 bg-red-50/60'
              : 'border-slate-200 bg-white',
          )}
        >
          <div
            className={cn(
              'flex items-center justify-between text-xs font-medium',
              consolidated.overdueTotal > 0 ? 'text-red-700' : 'text-slate-500',
            )}
          >
            <span>Overdue Handover</span>
            <AlertTriangle
              className={cn(
                'h-4 w-4',
                consolidated.overdueTotal > 0 ? 'text-red-600' : 'text-slate-400',
              )}
            />
          </div>
          <div
            className={cn(
              'text-lg sm:text-xl font-bold mt-1 tabular-nums',
              consolidated.overdueTotal > 0 ? 'text-red-700' : 'text-slate-900',
            )}
          >
            {formatCurrency(consolidated.overdueTotal)}
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5">
            {consolidated.overdueCount} past-day receipt(s)
          </div>
        </Card>
      </div>

      {/* Role Filter & Search Bar */}
      <Card className="p-3 border-slate-200 space-y-2.5">
        <div className="flex flex-col sm:flex-row gap-2.5 items-stretch sm:items-center justify-between">
          <div className="relative flex-1 max-w-md">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => { setSearchQuery(e.target.value); if (financeView) setPage(1); }}
              placeholder="Search team member or area..."
              className="w-full pl-9 pr-3 h-9 text-sm rounded-lg border border-slate-300 bg-white focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary"
            />
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {scopeRoles.length > 1 && (
              <>
                <button
                  type="button"
                  onClick={() => { setRoleFilter('ALL'); if (financeView) setPage(1); }}
                  className={cn(
                    'px-2.5 py-1 rounded-full text-xs font-medium border transition-colors',
                    roleFilter === 'ALL'
                      ? 'bg-slate-900 text-white border-slate-900'
                      : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50',
                  )}
                >
                  All Roles ({members.length})
                </button>
                {scopeRoles.map((r) => {
                  const count = members.filter((m) => m.roleCode === r).length;
                  return (
                    <button
                      key={r}
                      type="button"
                      onClick={() => { setRoleFilter(r); if (financeView) setPage(1); }}
                      className={cn(
                        'px-2.5 py-1 rounded-full text-xs font-medium border transition-colors',
                        roleFilter === r
                          ? 'bg-primary text-white border-primary'
                          : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50',
                      )}
                    >
                      {ROLE_LABELS[r] || r} ({count})
                    </button>
                  );
                })}
              </>
            )}
          </div>
        </div>
      </Card>

      {/* Master-Detail Split Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        {/* Left Pane: Team Members */}
        <Card className="lg:col-span-5 border-slate-200 overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-200 bg-slate-50 flex items-center justify-between">
            <div className="flex items-center gap-2 text-xs font-bold text-slate-700 uppercase tracking-wider">
              <Users className="h-4 w-4 text-primary" />
              Team Members ({filteredMembers.length})
            </div>
            {(isDirector || financeView) && (
              <button
                type="button"
                onClick={() => {
                  setSelectedCollectorId('ALL');
                  if (financeView) setSearchQuery('');
                  setPage(1);
                }}
                className={cn(
                  'text-[11px] font-semibold px-2.5 py-1 rounded-md border transition-colors',
                  effectiveCollectorId === 'ALL'
                    ? 'bg-primary text-white border-primary'
                    : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100',
                )}
              >
                {financeView ? 'All collectors' : 'All Consolidated Invoices'}
              </button>
            )}
          </div>

          {walletLoading ? (
            <div className="p-6 text-center text-xs text-slate-500">Loading team balances...</div>
          ) : financeView && walletError ? (
            <p role="alert" className="p-4 text-sm text-destructive">Could not load collectors. <Button variant="outline" onClick={() => void refetchWallet()}>Retry</Button></p>
          ) : filteredMembers.length === 0 ? (
            <div className="p-6 text-center text-xs text-slate-500">
              {financeView && searchQuery ? 'No collectors match your search.' : 'No team members found in your access scope.'}
            </div>
          ) : (
            <div className="divide-y divide-slate-100 max-h-[560px] overflow-y-auto">
              {filteredMembers.map((m) => {
                const isSelected = effectiveCollectorId === m.userId;
                return (
                  <button
                    key={m.userId}
                    type="button"
                    onClick={() => {
                      setSelectedCollectorId(m.userId);
                      setPage(1);
                    }}
                    className={cn(
                      'w-full text-left px-4 py-3 transition-colors flex flex-col gap-1.5',
                      isSelected
                        ? 'bg-primary/5 border-l-4 border-l-primary'
                        : 'hover:bg-slate-50 border-l-4 border-l-transparent',
                    )}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <UserAvatar
                          src={m.profileImage}
                          name={m.displayName || m.fullName}
                          className="h-8 w-8 text-[11px] bg-slate-100 text-slate-700 border border-slate-200/80"
                        />
                        <div className="min-w-0">
                          <div className="font-semibold text-sm text-slate-900 truncate">
                            {m.displayName}
                          </div>
                          <div className="flex flex-wrap items-center gap-1.5 mt-0.5">
                            <span
                              className={cn(
                                'text-[10px] font-semibold px-1.5 py-0.5 rounded',
                                ROLE_BADGE_COLORS[m.roleCode] || 'bg-slate-100 text-slate-700',
                              )}
                            >
                              {m.roleName}
                            </span>
                            {m.areaName && (
                              <span className="inline-flex items-center gap-0.5 text-[11px] text-slate-500">
                                <MapPin className="h-3 w-3" /> {m.areaName}
                              </span>
                            )}
                          </div>
                        </div>
                      </div>
                      <div className="text-right shrink-0">
                        <div className="text-sm font-bold text-slate-900 tabular-nums">
                          {formatCurrency(m.totalHeld)}
                        </div>
                        <div className="text-[10.5px] text-slate-500">
                          {m.paymentCount} receipt(s)
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-600">
                      <span className="inline-flex items-center gap-1">
                        <Banknote className="h-3 w-3 text-emerald-600" />
                        {formatCurrency(m.cashHeld)}
                      </span>
                      {m.chequeHeld > 0 && (
                        <span className="inline-flex items-center gap-1">
                          <CreditCard className="h-3 w-3 text-amber-600" />
                          {formatCurrency(m.chequeHeld)}
                        </span>
                      )}
                      {m.bankTransferHeld > 0 && (
                        <span className="inline-flex items-center gap-1">
                          <Landmark className="h-3 w-3 text-sky-600" />
                          {formatCurrency(m.bankTransferHeld)}
                        </span>
                      )}
                      {m.todayTotal > 0 && (
                        <span className="text-sky-700 font-medium">
                          Today: {formatCurrency(m.todayTotal)}
                        </span>
                      )}
                      {m.overdueCount > 0 && (
                        <span className="text-red-700 font-semibold">
                          Overdue: {formatCurrency(m.overdueTotal)}
                        </span>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </Card>

        {/* Right Pane: Invoice-Wise Collection Details */}
        <Card className="lg:col-span-7 border-slate-200 overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
                <FileText className="h-4 w-4 text-primary" />
                {effectiveCollectorId === 'ALL'
                  ? 'Consolidated Team Invoices (Currently Held)'
                  : selectedMember
                    ? `${selectedMember.displayName} — Invoice-Wise Collections`
                    : 'Select a Team Member'}
              </div>
              {selectedMember && (
                <p className="text-[11px] text-slate-500 mt-0.5">
                  Total Held: <strong>{formatCurrency(selectedMember.totalHeld)}</strong> • Today:{' '}
                  <strong>{formatCurrency(selectedMember.todayTotal)}</strong>
                </p>
              )}
            </div>

            <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white cursor-pointer select-none">
              <input
                type="checkbox"
                checked={todayOnly}
                onChange={(e) => {
                  setTodayOnly(e.target.checked);
                  setPage(1);
                }}
                className="rounded border-slate-300"
              />
              Today&apos;s collections only
            </label>
          </div>

          {!effectiveCollectorId ? (
            <div className="p-8 text-center text-xs text-slate-500">
              Select a team member from the left to inspect their invoice-wise collections.
            </div>
          ) : collectionsQuery.isLoading ? (
            <div className="p-8 text-center text-xs text-slate-500">
              Loading invoice-wise collection records...
            </div>
          ) : financeView && collectionsQuery.isError ? (
            <p role="alert" className="p-4 text-sm text-destructive">Could not load held payments. <Button variant="outline" onClick={() => void collectionsQuery.refetch()}>Retry</Button></p>
          ) : financeView && records.length === 0 ? (
            <FinanceEmptyState title={todayOnly ? 'No held payments today' : 'No payments currently held'} compact>
              {todayOnly ? 'Clear Today’s collections only to check payments from earlier dates.' : 'Choose another collector or check the Finance handover queue for submitted payments.'}
            </FinanceEmptyState>
          ) : records.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-500">
              No held collections found{todayOnly ? ' for today' : ''}.
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {records.map((rec) => (
                <div
                  key={rec.id}
                  className={cn(
                    'p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2',
                    rec.isOverdueHandover && 'bg-red-50/40',
                  )}
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="font-mono text-xs font-bold text-slate-900">
                        {rec.invoiceNumber}
                      </span>
                      <span className="text-xs text-slate-600 truncate">
                        • {rec.customerName}
                      </span>
                      {rec.isToday && (
                        <Badge className="bg-sky-100 text-sky-800 hover:bg-sky-100 text-[10px] px-1.5 py-0">
                          Today
                        </Badge>
                      )}
                      {rec.isOverdueHandover && (
                        <Badge variant="destructive" className="text-[10px] px-1.5 py-0">
                          Overdue ({rec.daysPendingHandover}d)
                        </Badge>
                      )}
                      {rec.handoverStatus === 'HANDOVER_REQUESTED' ? (
                        <Badge variant="info" className="text-[10px] px-1.5 py-0">
                          Handover Requested
                        </Badge>
                      ) : (
                        <Badge variant="warning" className="text-[10px] px-1.5 py-0">
                          Not Handed Over
                        </Badge>
                      )}
                    </div>
                    <div className="text-[11px] text-slate-500 flex flex-wrap gap-x-3 gap-y-0.5">
                      <span className="font-mono">{rec.receiptNumber}</span>
                      <span>{formatMethodRef(rec)}</span>
                      <span>{formatDateTime(rec.collectionDate)}</span>
                      {effectiveCollectorId === 'ALL' && (
                        <span className="text-slate-700 font-medium">
                          Collector: {rec.collector.fullName} ({rec.collector.roleName})
                        </span>
                      )}
                    </div>
                  </div>
                  <div className="text-left sm:text-right shrink-0">
                    <div className="text-sm font-bold text-slate-900 tabular-nums">
                      {formatCurrency(rec.amount)}
                    </div>
                    {financeView && rec.handoverStatus === 'HANDOVER_REQUESTED' && rec.handoverNumber && (
                      <FinanceLink variant="ghost" fromLabel="Cash in Hand" to={`/finance/income?${new URLSearchParams({ tab: 'handovers', handover: rec.handoverNumber })}`}>
                        Review handover
                      </FinanceLink>
                    )}
                  </div>
                </div>
              ))}

              {meta.totalPages > 1 && (
                <div className="px-4 py-3 flex items-center justify-between text-xs text-slate-600 bg-slate-50/70">
                  <span>
                    Page {meta.page} of {meta.totalPages} ({meta.total} invoices)
                  </span>
                  <div className="flex gap-2">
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
            </div>
          )}
        </Card>
      </div>
    </div>
  );
}
