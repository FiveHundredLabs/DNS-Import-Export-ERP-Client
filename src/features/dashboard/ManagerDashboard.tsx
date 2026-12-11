import { useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  CartesianGrid,
  XAxis,
  YAxis,
  Tooltip,
  PieChart,
  Pie,
  Cell,
} from 'recharts';
import {
  DollarSign,
  ShieldCheck,
  Wallet,
  Truck,
  LayoutDashboard,
  CreditCard,
  Store,
  Boxes,
  ShoppingCart,
  Clock,
  AlertTriangle,
  ArrowUpRight,
} from 'lucide-react';
import { useAuth } from '../../hooks/useAuth';
import { CustomerCreditTermsSettings } from './CustomerCreditTermsSettings';
import { PaymentListPage } from '../payments/PaymentListPage';
import { Badge } from '../../components/ui/badge';
import { Button } from '../../components/ui/button';
import { formatCurrency } from '../../utils/formatters';
import { cn } from '../../utils/cn';
import type { DashboardRange } from '../../api/dashboards/dashboards.types';
import { getMockManagerDashboard } from './mock/dashboardMockData';
import { ExecutiveHeader } from './components/executive/ExecutiveHeader';
import { ExecutiveKpiCard } from './components/executive/ExecutiveKpiCard';
import { ExecutiveChartCard } from './components/executive/ExecutiveChartCard';
import { ExecutiveTooltip } from './components/executive/ExecutiveTooltip';
import {
  formatCompactLkr,
  useExecutiveChartPalette,
} from './components/executive/dashboardChartPalette';

export function ManagerDashboard() {
  const { currentUser } = useAuth();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const palette = useExecutiveChartPalette();

  const [range, setRange] = useState<DashboardRange>('30d');
  const [isRefreshing, setIsRefreshing] = useState(false);

  const tabParam = searchParams.get('tab');
  const activeTab =
    tabParam === 'settings'
      ? 'settings'
      : tabParam === 'cash-in-hand'
      ? 'cash-in-hand'
      : 'overview';

  const handleTabChange = (tab: 'overview' | 'settings' | 'cash-in-hand') => {
    if (tab === 'settings') {
      setSearchParams({ tab: 'settings', section: 'credit-terms' });
    } else if (tab === 'cash-in-hand') {
      setSearchParams({ tab: 'cash-in-hand' });
    } else {
      setSearchParams({});
    }
  };

  const dashboard = useMemo(() => getMockManagerDashboard(range), [range]);

  const handleRefresh = () => {
    setIsRefreshing(true);
    window.setTimeout(() => setIsRefreshing(false), 450);
  };

  const renderTopTabs = () => (
    <div className="flex items-center gap-1.5 bg-slate-100/90 p-1 rounded-xl w-fit max-w-full overflow-x-auto no-scrollbar border border-slate-200/70">
      <button
        type="button"
        onClick={() => handleTabChange('overview')}
        className={cn(
          'flex items-center gap-2 px-3.5 py-1.5 rounded-lg text-xs transition-all cursor-pointer whitespace-nowrap',
          activeTab === 'overview'
            ? 'font-bold bg-white text-slate-900 shadow-xs'
            : 'font-semibold text-slate-600 hover:text-slate-900',
        )}
      >
        <LayoutDashboard className={cn('h-3.5 w-3.5', activeTab === 'overview' ? 'text-primary' : 'text-slate-500')} />
        <span>Operations Overview</span>
      </button>

      <button
        type="button"
        onClick={() => handleTabChange('cash-in-hand')}
        className={cn(
          'flex items-center gap-2 px-3.5 py-1.5 rounded-lg text-xs transition-all cursor-pointer whitespace-nowrap',
          activeTab === 'cash-in-hand'
            ? 'font-bold bg-white text-primary shadow-xs'
            : 'font-semibold text-slate-600 hover:text-slate-900',
        )}
      >
        <Wallet className={cn('h-3.5 w-3.5', activeTab === 'cash-in-hand' ? 'text-primary' : 'text-slate-500')} />
        <span>Cash in Hand</span>
      </button>

      <button
        type="button"
        onClick={() => handleTabChange('settings')}
        className={cn(
          'flex items-center gap-2 px-3.5 py-1.5 rounded-lg text-xs transition-all cursor-pointer whitespace-nowrap',
          activeTab === 'settings'
            ? 'font-bold bg-white text-primary shadow-xs'
            : 'font-semibold text-slate-600 hover:text-slate-900',
        )}
      >
        <CreditCard className="h-3.5 w-3.5" />
        <span>Settings &gt; Credit Terms</span>
      </button>
    </div>
  );

  if (activeTab === 'cash-in-hand') {
    return (
      <div className="space-y-5">
        {renderTopTabs()}
        <PaymentListPage />
      </div>
    );
  }

  if (activeTab === 'settings') {
    return (
      <div className="space-y-5">
        {renderTopTabs()}
        <CustomerCreditTermsSettings />
      </div>
    );
  }

  const {
    kpis,
    salesVsCollectionsTrend,
    approvalsByDepartment,
    showroomPulse,
    warehousePulse,
    procurementPulse,
    priorityApprovalQueue,
    overdueHandovers,
  } = dashboard;

  const totalPendingDept = approvalsByDepartment.reduce((sum, item) => sum + item.count, 0);

  return (
    <div className="space-y-6">
      {renderTopTabs()}

      {/* Operational Command Header */}
      <ExecutiveHeader
        roleBadge="Manager · Operations Command"
        title={`Good day, ${currentUser?.name?.split(' ')[0] || 'Manager'}`}
        subtitle="Real-time commercial cashflow, multi-department approvals, showroom oversight, and field handover compliance."
        range={range}
        onRangeChange={setRange}
        onRefresh={handleRefresh}
        isRefreshing={isRefreshing}
        rightSlot={
          <Button
            size="sm"
            onClick={() => navigate('/approvals/my-approvals')}
            className="h-9 rounded-xl bg-primary hover:bg-primary-hover text-primary-foreground text-xs font-semibold gap-1.5 shadow-xs"
          >
            <ShieldCheck className="h-4 w-4" />
            <span>My Approvals ({kpis.pendingApprovals.count})</span>
          </Button>
        }
      />

      {/* Row 1: 4 Operational KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <ExecutiveKpiCard
          label="Net Sales (B2B + Showroom)"
          value={formatCompactLkr(kpis.netSales.value)}
          icon={DollarSign}
          accent="primary"
          delta={kpis.netSales.delta}
          sublabel={`B2B ${formatCompactLkr(kpis.netSales.b2bValue)} · POS ${formatCompactLkr(kpis.netSales.posValue)}`}
          onClick={() => navigate('/orders')}
        />

        <ExecutiveKpiCard
          label="Pending Approvals"
          value={`${kpis.pendingApprovals.count} Items`}
          icon={ShieldCheck}
          accent="amber"
          pillText={`${kpis.pendingApprovals.urgentCount} Urgent`}
          sublabel="Orders, POs, GRNs, Customer Credit & POS"
          onClick={() => navigate('/approvals/my-approvals')}
        />

        <ExecutiveKpiCard
          label="Field Cash in Hand"
          value={formatCompactLkr(kpis.cashInHand.value)}
          icon={Wallet}
          accent={kpis.cashInHand.overdue24hCount > 0 ? 'rose' : 'emerald'}
          pillText={
            kpis.cashInHand.overdue24hCount > 0
              ? `${kpis.cashInHand.overdue24hCount} Overdue >24h`
              : 'Compliant'
          }
          sublabel={`${kpis.cashInHand.unhandedCount} unhanded field cash receipts`}
          onClick={() => handleTabChange('cash-in-hand')}
        />

        <ExecutiveKpiCard
          label="Order Fulfillment Rate"
          value={`${kpis.fulfillmentRate.ratePct}%`}
          icon={Truck}
          accent="teal"
          delta={kpis.fulfillmentRate.delta}
          progressPct={kpis.fulfillmentRate.ratePct}
          progressCaption="Approved Orders Dispatched"
          sublabel={`${kpis.fulfillmentRate.awaitingDispatchCount} orders awaiting warehouse dispatch`}
          onClick={() => navigate('/inventory/delivery-notes')}
        />
      </div>

      {/* Row 2: Sales vs Collections Cashflow (8 cols) + Approvals by Department (4 cols) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <ExecutiveChartCard
          className="lg:col-span-8"
          title="Invoiced Sales vs. Approved Collections"
          subtitle="Monitor daily cash realization gap across field and showroom operations"
          headerRight={
            <div className="flex items-center gap-3 text-xs font-semibold text-slate-600">
              <span className="flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: palette.primary }} />
                Invoiced Sales
              </span>
              <span className="flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: palette.emerald }} />
                Approved Collections
              </span>
            </div>
          }
        >
          <div className="h-[275px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={salesVsCollectionsTrend} margin={{ top: 10, right: 12, left: 0, bottom: 0 }}>
                <defs>
                  <linearGradient id="mgrSalesGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor={palette.primary} stopOpacity={0.28} />
                    <stop offset="95%" stopColor={palette.primary} stopOpacity={0.02} />
                  </linearGradient>
                  <linearGradient id="mgrCollGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor={palette.emerald} stopOpacity={0.28} />
                    <stop offset="95%" stopColor={palette.emerald} stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <CartesianGrid vertical={false} stroke={palette.gridLine} strokeDasharray="4 4" />
                <XAxis dataKey="label" axisLine={false} tickLine={false} tick={{ fill: '#64748B', fontSize: 11 }} dy={6} />
                <YAxis
                  axisLine={false}
                  tickLine={false}
                  tick={{ fill: '#94A3B8', fontSize: 11 }}
                  tickFormatter={(v) => `${(v / 1_000_000).toFixed(1)}M`}
                  width={48}
                />
                <Tooltip content={<ExecutiveTooltip />} />
                <Area
                  type="monotone"
                  dataKey="sales"
                  name="Invoiced Sales"
                  stroke={palette.primary}
                  strokeWidth={2.5}
                  fill="url(#mgrSalesGrad)"
                />
                <Area
                  type="monotone"
                  dataKey="collections"
                  name="Approved Collections"
                  stroke={palette.emerald}
                  strokeWidth={2.5}
                  fill="url(#mgrCollGrad)"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </ExecutiveChartCard>

        {/* Approvals by Department Donut */}
        <ExecutiveChartCard
          className="lg:col-span-4"
          title="Pending Approvals by Dept"
          subtitle="Click a department to jump directly to its queue"
        >
          <div className="relative h-[175px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={approvalsByDepartment}
                  dataKey="count"
                  nameKey="department"
                  cx="50%"
                  cy="50%"
                  innerRadius={52}
                  outerRadius={74}
                  paddingAngle={3}
                >
                  {approvalsByDepartment.map((entry) => (
                    <Cell key={entry.department} fill={entry.color} stroke="none" />
                  ))}
                </Pie>
                <Tooltip
                  content={<ExecutiveTooltip valueFormatter={(val) => `${val} pending`} />}
                />
              </PieChart>
            </ResponsiveContainer>
            <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
              <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                Total
              </span>
              <span className="font-mono text-xl font-bold text-slate-900 tabular-nums">
                {totalPendingDept}
              </span>
            </div>
          </div>

          <div className="mt-3 space-y-1.5">
            {approvalsByDepartment.map((dept) => (
              <button
                key={dept.department}
                type="button"
                onClick={() => navigate(dept.route)}
                className="w-full flex items-center justify-between rounded-lg px-2.5 py-1.5 text-xs hover:bg-slate-50 transition-colors cursor-pointer"
              >
                <span className="flex items-center gap-2 font-medium text-slate-700">
                  <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: dept.color }} />
                  {dept.department}
                </span>
                <span className="font-mono font-bold text-slate-900 tabular-nums">{dept.count}</span>
              </button>
            ))}
          </div>
        </ExecutiveChartCard>
      </div>

      {/* Row 3: Cross-Department Pulse Trio */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
        {/* Showroom POS Pulse */}
        <div
          onClick={() => navigate('/pos')}
          className="rounded-2xl border border-slate-200/85 bg-white p-5 shadow-card hover:border-slate-300 transition-all cursor-pointer"
        >
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div className="h-9 w-9 rounded-xl bg-teal-50 text-teal-700 border border-teal-200/70 flex items-center justify-center">
                <Store className="h-4 w-4" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-slate-900">Showroom POS Live</h3>
                <p className="text-[11px] text-slate-500">
                  {showroomPulse.openSessions} / {showroomPulse.totalTerminals} terminals open
                </p>
              </div>
            </div>
            <ArrowUpRight className="h-4 w-4 text-slate-400" />
          </div>
          <div className="mt-4 font-mono text-xl font-bold text-slate-900 tabular-nums">
            {formatCurrency(showroomPulse.todayNetSales)}
          </div>
          <div className="mt-3 flex flex-wrap gap-1.5 text-[11px]">
            <Badge variant="outline" className="bg-amber-50 text-amber-800 border-amber-200">
              {showroomPulse.pendingCashMovements} Cash Move
            </Badge>
            <Badge variant="outline" className="bg-rose-50 text-rose-700 border-rose-200">
              {showroomPulse.pendingVariances} Variance
            </Badge>
          </div>
        </div>

        {/* Warehouse & Stock Pulse */}
        <div
          onClick={() => navigate('/inventory')}
          className="rounded-2xl border border-slate-200/85 bg-white p-5 shadow-card hover:border-slate-300 transition-all cursor-pointer"
        >
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div className="h-9 w-9 rounded-xl bg-primary-light text-primary border border-primary-border/60 flex items-center justify-center">
                <Boxes className="h-4 w-4" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-slate-900">Warehouse & Stock</h3>
                <p className="text-[11px] text-slate-500">Main Warehouse operational alerts</p>
              </div>
            </div>
            <ArrowUpRight className="h-4 w-4 text-slate-400" />
          </div>
          <div className="mt-4 grid grid-cols-2 gap-2 text-xs">
            <div className="rounded-lg bg-slate-50 p-2">
              <div className="text-[10.5px] text-slate-500">Low Stock SKUs</div>
              <div className="font-mono font-bold text-amber-700 text-sm">{warehousePulse.lowStockSkus}</div>
            </div>
            <div className="rounded-lg bg-slate-50 p-2">
              <div className="text-[10.5px] text-slate-500">Damaged Units</div>
              <div className="font-mono font-bold text-rose-700 text-sm">{warehousePulse.damagedUnits}</div>
            </div>
          </div>
          <div className="mt-2.5 text-[11px] text-slate-500 flex justify-between">
            <span>{warehousePulse.pendingGrns} GRNs pending</span>
            <span>{warehousePulse.inTransitDeliveries} DNs in transit</span>
          </div>
        </div>

        {/* Procurement Pipeline Pulse */}
        <div
          onClick={() => navigate('/purchasing/orders')}
          className="rounded-2xl border border-slate-200/85 bg-white p-5 shadow-card hover:border-slate-300 transition-all cursor-pointer"
        >
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div className="h-9 w-9 rounded-xl bg-amber-50 text-amber-700 border border-amber-200/70 flex items-center justify-center">
                <ShoppingCart className="h-4 w-4" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-slate-900">Procurement Pipeline</h3>
                <p className="text-[11px] text-slate-500">Open supplier commitments</p>
              </div>
            </div>
            <ArrowUpRight className="h-4 w-4 text-slate-400" />
          </div>
          <div className="mt-4 font-mono text-xl font-bold text-slate-900 tabular-nums">
            {formatCompactLkr(procurementPulse.openCommitmentValue)}
          </div>
          <div className="mt-3 flex flex-wrap gap-1.5 text-[11px]">
            <Badge variant="outline" className="bg-amber-50 text-amber-800 border-amber-200">
              {procurementPulse.pendingApprovalCount} Pending Approval
            </Badge>
            <Badge variant="outline" className="bg-emerald-50 text-emerald-700 border-emerald-200">
              {procurementPulse.approvedOpenCount} Approved
            </Badge>
          </div>
        </div>
      </div>

      {/* Row 4: Priority Approval Queue (7 cols) + Overdue Field Handovers Watchlist (5 cols) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <ExecutiveChartCard
          className="lg:col-span-7"
          contentClassName="p-0"
          title="Priority Approval & Exception Queue"
          subtitle="Cross-department decisions requiring Manager action"
          headerRight={
            <Button
              size="sm"
              variant="outline"
              onClick={() => navigate('/approvals/my-approvals')}
              className="h-8 text-xs font-semibold rounded-xl"
            >
              View All
            </Button>
          }
        >
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50/90 text-[11px] font-semibold uppercase tracking-wider text-slate-500 border-b border-slate-200/80">
                <tr>
                  <th className="px-5 py-3">Reference</th>
                  <th className="px-4 py-3">Details</th>
                  <th className="px-4 py-3 text-right">Value</th>
                  <th className="px-4 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {priorityApprovalQueue.map((item) => (
                  <tr key={item.id} className="hover:bg-slate-50/70 transition-colors">
                    <td className="px-5 py-3.5">
                      <div className="font-mono font-bold text-slate-900">{item.documentNumber}</div>
                      <div className="mt-0.5 flex items-center gap-1.5">
                        <Badge
                          variant="outline"
                          className={cn(
                            'text-[10px] py-0',
                            item.urgency === 'HIGH'
                              ? 'bg-rose-50 text-rose-700 border-rose-200'
                              : 'bg-slate-50 text-slate-600 border-slate-200',
                          )}
                        >
                          {item.module.replace('_', ' ')}
                        </Badge>
                        <span className="text-[10px] text-slate-400 inline-flex items-center gap-0.5">
                          <Clock className="h-2.5 w-2.5" /> {item.waitingSince}
                        </span>
                      </div>
                    </td>
                    <td className="px-4 py-3.5">
                      <div className="font-semibold text-slate-800">{item.counterparty}</div>
                      <div className="text-[11px] text-slate-500">{item.statusLabel}</div>
                    </td>
                    <td className="px-4 py-3.5 text-right font-mono font-bold text-slate-900 tabular-nums whitespace-nowrap">
                      {item.amount != null ? formatCurrency(item.amount) : '—'}
                    </td>
                    <td className="px-4 py-3.5 text-right">
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => navigate(item.route)}
                        className="h-7 px-2.5 text-xs font-semibold text-primary hover:bg-primary-light rounded-lg"
                      >
                        Review →
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </ExecutiveChartCard>

        {/* Field Cash Handovers Watchlist */}
        <ExecutiveChartCard
          className="lg:col-span-5"
          contentClassName="p-0"
          title="Field Cash Handover Watchlist"
          subtitle="24-hour cash handover compliance across field reps"
          headerRight={
            <button
              type="button"
              onClick={() => handleTabChange('cash-in-hand')}
              className="text-xs font-semibold text-primary hover:underline cursor-pointer"
            >
              Open Desk →
            </button>
          }
        >
          <div className="divide-y divide-slate-100">
            {overdueHandovers.map((rep) => (
              <div
                key={rep.repId}
                className="px-5 py-3.5 flex items-center justify-between gap-3 hover:bg-slate-50/70 transition-colors"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-bold text-slate-900 truncate">{rep.repName}</span>
                    {rep.isOverdue24h && (
                      <span className="inline-flex items-center gap-0.5 rounded-full bg-rose-50 px-2 py-0.5 text-[10px] font-bold text-rose-700 border border-rose-200">
                        <AlertTriangle className="h-2.5 w-2.5" /> {rep.hoursHeld}h
                      </span>
                    )}
                  </div>
                  <div className="mt-0.5 text-[11px] text-slate-500">
                    {rep.areaName} · {rep.receiptsCount} cash receipts unhanded
                  </div>
                </div>
                <div className="text-right shrink-0">
                  <div className="font-mono text-xs font-bold text-slate-900 tabular-nums">
                    {formatCurrency(rep.amount)}
                  </div>
                  <div className="text-[10.5px] text-slate-400">
                    {rep.isOverdue24h ? 'Overdue >24h' : `${rep.hoursHeld}h held`}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </ExecutiveChartCard>
      </div>
    </div>
  );
}
