import { useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { CLICKABLE_ROW_CLASS, getClickableRowProps } from '../../utils/clickableRow';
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
  ArrowLeft,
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
import { useManagerDashboard } from '../../api/dashboards/dashboards.hooks';
import {
  DashboardErrorState,
  DashboardLoadingSkeleton,
} from './components/executive/DashboardStateViews';
import { ExecutiveHeader } from './components/executive/ExecutiveHeader';
import {
  formatFullLkrAmount,
  ModernKpiCard,
} from './components/executive/ModernKpiCard';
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

  const {
    data: dashboard,
    isPending,
    error,
    isFetching,
    refetch,
  } = useManagerDashboard(range);

  const tabParam = searchParams.get('tab');
  const activeTab =
    tabParam === 'settings'
      ? 'settings'
      : tabParam === 'cash-in-hand'
      ? 'cash-in-hand'
      : 'overview';

  const handleRefresh = () => {
    void refetch();
  };

  const renderBackToDashboard = () => (
    <Button
      type="button"
      variant="outline"
      size="sm"
      onClick={() => setSearchParams({})}
      className="h-8 rounded-xl text-xs font-semibold gap-1.5"
    >
      <ArrowLeft className="h-3.5 w-3.5" />
      <span>Back to Dashboard</span>
    </Button>
  );

  if (activeTab === 'cash-in-hand') {
    return (
      <div className="space-y-4">
        {renderBackToDashboard()}
        <PaymentListPage />
      </div>
    );
  }

  if (activeTab === 'settings') {
    return (
      <div className="space-y-4">
        {renderBackToDashboard()}
        <CustomerCreditTermsSettings />
      </div>
    );
  }

  if (!dashboard) {
    return isPending
      ? <DashboardLoadingSkeleton />
      : <DashboardErrorState error={error} onRetry={handleRefresh} />;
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

  const rangeLabelMap: Record<DashboardRange, string> = {
    '7d': 'Last 7 days',
    '30d': 'Last 30 days',
    '90d': 'Last 90 days',
    '12m': 'Last 12 months',
  };
  const rangeLabel = rangeLabelMap[range];
  const totalPendingDept = approvalsByDepartment.reduce((sum, item) => sum + item.count, 0);
  const activeApprovalDepts = approvalsByDepartment.filter((item) => item.count > 0).length;
  const salesSparkline = salesVsCollectionsTrend.map((point) => point.sales);
  const ordersSparkline = salesVsCollectionsTrend.map((point) => point.orders);
  const approvalsSparkline = approvalsByDepartment.map((dept) => dept.count);
  const cashSparkline =
    overdueHandovers.length >= 2
      ? overdueHandovers.map((rep) => rep.amount)
      : salesVsCollectionsTrend.map((point) => point.collections);

  return (
    <div className="space-y-4">
      {/* Compact Operational Command Header */}
      <ExecutiveHeader
        roleBadge="Manager · Operations"
        title={`Good day, ${currentUser?.name?.split(' ')[0] || 'Manager'}`}
        range={range}
        onRangeChange={setRange}
        onRefresh={handleRefresh}
        isRefreshing={isFetching}
        rightSlot={
          <Button
            size="sm"
            onClick={() => navigate('/approvals/my-approvals')}
            className="h-8 rounded-xl bg-primary hover:bg-primary-hover text-primary-foreground text-xs font-semibold gap-1.5 shadow-xs"
          >
            <ShieldCheck className="h-3.5 w-3.5" />
            <span>My Approvals ({kpis.pendingApprovals.count})</span>
          </Button>
        }
      />

      {/* Row 1: 4 Modern Operational KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3.5">
        <ModernKpiCard
          title="Operational Revenue"
          subtitle={`${rangeLabel} · B2B & Showroom`}
          valuePrefix="LKR"
          value={formatFullLkrAmount(kpis.netSales.value)}
          icon={DollarSign}
          theme="indigo"
          sparklineVariant="area"
          sparklineData={salesSparkline}
          delta={kpis.netSales.delta}
          secondaryCaption={`B2B LKR ${formatFullLkrAmount(kpis.netSales.b2bValue)} · POS LKR ${formatFullLkrAmount(kpis.netSales.posValue)}`}
          infoTooltip={`Combined invoiced B2B sales (${formatCurrency(kpis.netSales.b2bValue)}) and net Showroom POS revenue (${formatCurrency(kpis.netSales.posValue)}) for ${rangeLabel.toLowerCase()}.`}
          onClick={() => navigate('/orders')}
        />

        <ModernKpiCard
          title="Order Fulfillment Rate"
          subtitle="Approved orders dispatched"
          value={kpis.fulfillmentRate.ratePct.toFixed(1)}
          valueSuffix="%"
          icon={Truck}
          theme="amber"
          sparklineVariant="bars"
          sparklineData={ordersSparkline}
          delta={kpis.fulfillmentRate.delta}
          secondaryCaption={`${kpis.fulfillmentRate.awaitingDispatchCount} awaiting dispatch`}
          infoTooltip={`Percentage of approved Sales Orders dispatched from the Main Warehouse. ${warehousePulse.inTransitDeliveries} delivery note(s) currently in transit.`}
          onClick={() => navigate('/inventory/delivery-notes')}
        />

        <ModernKpiCard
          title="Pending Approvals"
          subtitle="Cross-department queue"
          value={String(kpis.pendingApprovals.count)}
          valueSuffix="items"
          icon={ShieldCheck}
          theme="coral"
          sparklineVariant="softArea"
          sparklineData={approvalsSparkline}
          trend={{
            text:
              kpis.pendingApprovals.urgentCount > 0
                ? `${kpis.pendingApprovals.urgentCount} urgent`
                : 'No urgent items',
            direction: kpis.pendingApprovals.urgentCount > 0 ? 'up' : 'neutral',
            tone: kpis.pendingApprovals.urgentCount > 0 ? 'negative' : 'positive',
          }}
          secondaryCaption={`${activeApprovalDepts} active dept${activeApprovalDepts === 1 ? '' : 's'}`}
          infoTooltip="Total Manager decisions awaiting action across Sales Orders, Purchase Orders, GRNs, Customer Credit, and POS variances."
          onClick={() => navigate('/approvals/my-approvals')}
        />

        <ModernKpiCard
          title="Field Cash in Hand"
          subtitle="Unhanded field collections"
          valuePrefix="LKR"
          value={formatFullLkrAmount(kpis.cashInHand.value)}
          icon={Wallet}
          theme="rose"
          sparklineVariant="dottedArea"
          sparklineData={cashSparkline}
          trend={{
            text:
              kpis.cashInHand.overdue24hCount > 0
                ? `${kpis.cashInHand.overdue24hCount} overdue >24h`
                : 'All compliant',
            direction: kpis.cashInHand.overdue24hCount > 0 ? 'up' : 'neutral',
            tone: kpis.cashInHand.overdue24hCount > 0 ? 'negative' : 'positive',
          }}
          secondaryCaption={`${kpis.cashInHand.unhandedCount} receipts`}
          infoTooltip={`Field cash collections (${formatCurrency(kpis.cashInHand.value)}) currently held by reps awaiting Finance handover confirmation.`}
          onClick={() => navigate('/payments')}
        />
      </div>

      {/* Row 2: Sales vs Collections Cashflow (8 cols) + Approvals by Department (4 cols) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <ExecutiveChartCard
          className="lg:col-span-8"
          icon={DollarSign}
          iconTone="indigo"
          title="Invoiced Sales vs. Approved Collections"
          subtitle="Daily cash realization across field & showroom"
          headerRight={
            <div className="flex items-center gap-3 text-[11px] font-semibold text-slate-600">
              <span className="flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full" style={{ backgroundColor: palette.primary }} />
                Invoiced Sales
              </span>
              <span className="flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full" style={{ backgroundColor: palette.emerald }} />
                Approved Collections
              </span>
            </div>
          }
        >
          <div className="h-[205px] w-full">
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
          icon={ShieldCheck}
          iconTone="amber"
          title="Pending Approvals by Dept"
          subtitle="Select a department to open its queue"
        >
          <div className="relative h-[140px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={approvalsByDepartment}
                  dataKey="count"
                  nameKey="department"
                  cx="50%"
                  cy="50%"
                  innerRadius={42}
                  outerRadius={60}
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
              <span className="font-mono text-lg font-bold text-slate-900 tabular-nums">
                {totalPendingDept}
              </span>
            </div>
          </div>

          <div className="mt-2 space-y-1">
            {approvalsByDepartment.map((dept) => (
              <button
                key={dept.department}
                type="button"
                onClick={() => navigate(dept.route)}
                className="w-full flex items-center justify-between rounded-lg px-2 py-1 text-xs hover:bg-slate-50 transition-colors cursor-pointer"
              >
                <span className="flex items-center gap-2 font-medium text-slate-700">
                  <span className="h-2 w-2 rounded-full" style={{ backgroundColor: dept.color }} />
                  {dept.department}
                </span>
                <span className="font-mono font-bold text-slate-900 tabular-nums">{dept.count}</span>
              </button>
            ))}
          </div>
        </ExecutiveChartCard>
      </div>

      {/* Row 3: Cross-Department Pulse Trio */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {/* Showroom POS Pulse */}
        <div
          onClick={() => navigate('/pos')}
          className="rounded-[20px] border border-slate-200/75 bg-white p-4 shadow-[0_4px_20px_-8px_rgba(15,23,42,0.08)] hover:-translate-y-0.5 hover:border-slate-300/90 transition-all cursor-pointer"
        >
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div className="h-9 w-9 rounded-[11px] bg-gradient-to-br from-[#2DD4BF] via-[#14B8A6] to-[#0F766E] text-white shadow-[0_4px_10px_-3px_rgba(20,184,166,0.42)] ring-1 ring-inset ring-white/30 flex items-center justify-center">
                <Store className="h-4 w-4" />
              </div>
              <div>
                <h3 className="text-[13px] font-bold text-slate-900">Showroom POS Live</h3>
                <p className="text-[11px] text-slate-400">
                  {showroomPulse.openSessions} / {showroomPulse.totalTerminals} terminals open
                </p>
              </div>
            </div>
            <ArrowUpRight className="h-4 w-4 text-slate-400" />
          </div>
          <div className="mt-3 font-mono text-lg font-bold text-slate-900 tabular-nums">
            {formatCurrency(showroomPulse.todayNetSales)}
          </div>
          <div className="mt-2 flex flex-wrap gap-1.5 text-[11px]">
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
          className="rounded-[20px] border border-slate-200/75 bg-white p-4 shadow-[0_4px_20px_-8px_rgba(15,23,42,0.08)] hover:-translate-y-0.5 hover:border-slate-300/90 transition-all cursor-pointer"
        >
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div className="h-9 w-9 rounded-[11px] bg-gradient-to-br from-[#7B8CFF] via-[#6366F1] to-[#4F46E5] text-white shadow-[0_4px_10px_-3px_rgba(99,102,241,0.45)] ring-1 ring-inset ring-white/30 flex items-center justify-center">
                <Boxes className="h-4 w-4" />
              </div>
              <div>
                <h3 className="text-[13px] font-bold text-slate-900">Warehouse & Stock</h3>
                <p className="text-[11px] text-slate-400">Main Warehouse alerts</p>
              </div>
            </div>
            <ArrowUpRight className="h-4 w-4 text-slate-400" />
          </div>
          <div className="mt-3 grid grid-cols-2 gap-2 text-xs">
            <div className="rounded-xl bg-slate-50 px-2.5 py-1.5">
              <div className="text-[10px] text-slate-500">Low Stock SKUs</div>
              <div className="font-mono font-bold text-amber-700 text-sm">{warehousePulse.lowStockSkus}</div>
            </div>
            <div className="rounded-xl bg-slate-50 px-2.5 py-1.5">
              <div className="text-[10px] text-slate-500">Damaged Units</div>
              <div className="font-mono font-bold text-rose-700 text-sm">{warehousePulse.damagedUnits}</div>
            </div>
          </div>
          <div className="mt-2 text-[11px] text-slate-500 flex justify-between">
            <span>{warehousePulse.pendingGrns} GRNs pending</span>
            <span>{warehousePulse.inTransitDeliveries} DNs in transit</span>
          </div>
        </div>

        {/* Procurement Pipeline Pulse */}
        <div
          onClick={() => navigate('/purchasing/orders')}
          className="rounded-[20px] border border-slate-200/75 bg-white p-4 shadow-[0_4px_20px_-8px_rgba(15,23,42,0.08)] hover:-translate-y-0.5 hover:border-slate-300/90 transition-all cursor-pointer"
        >
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div className="h-9 w-9 rounded-[11px] bg-gradient-to-br from-[#FBBF49] via-[#E59E28] to-[#C97A12] text-white shadow-[0_4px_10px_-3px_rgba(217,119,6,0.4)] ring-1 ring-inset ring-white/30 flex items-center justify-center">
                <ShoppingCart className="h-4 w-4" />
              </div>
              <div>
                <h3 className="text-[13px] font-bold text-slate-900">Procurement Pipeline</h3>
                <p className="text-[11px] text-slate-400">Open supplier commitments</p>
              </div>
            </div>
            <ArrowUpRight className="h-4 w-4 text-slate-400" />
          </div>
          <div className="mt-3 font-mono text-lg font-bold text-slate-900 tabular-nums">
            {formatCompactLkr(procurementPulse.openCommitmentValue)}
          </div>
          <div className="mt-2 flex flex-wrap gap-1.5 text-[11px]">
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
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <ExecutiveChartCard
          className="lg:col-span-7"
          contentClassName="p-0"
          icon={ShieldCheck}
          iconTone="rose"
          title="Priority Approval Queue"
          subtitle="Decisions requiring Manager action"
          headerRight={
            <Button
              size="sm"
              variant="outline"
              onClick={() => navigate('/approvals/my-approvals')}
              className="h-7 px-2.5 text-xs font-semibold rounded-xl"
            >
              View All
            </Button>
          }
        >
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50/90 text-[10.5px] font-semibold uppercase tracking-wider text-slate-500 border-b border-slate-200/80">
                <tr>
                  <th className="px-4 py-2">Reference</th>
                  <th className="px-3 py-2">Details</th>
                  <th className="px-3 py-2 text-right">Value</th>
                  <th className="px-4 py-2 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {priorityApprovalQueue.map((item) => (
                  <tr
                    key={item.id}
                    className={CLICKABLE_ROW_CLASS}
                    {...getClickableRowProps(() => navigate(item.route))}
                  >
                    <td className="px-4 py-2.5">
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
                    <td className="px-3 py-2.5">
                      <div className="font-semibold text-slate-800">{item.counterparty}</div>
                      <div className="text-[11px] text-slate-500">{item.statusLabel}</div>
                    </td>
                    <td className="px-3 py-2.5 text-right font-mono font-bold text-slate-900 tabular-nums whitespace-nowrap">
                      {item.amount != null ? formatCurrency(item.amount) : '—'}
                    </td>
                    <td
                      className="px-4 py-2.5 text-right"
                      data-row-click-ignore="true"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => navigate(item.route)}
                        className="h-7 px-2 text-xs font-semibold text-primary hover:bg-primary-light rounded-lg"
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
          icon={Wallet}
          iconTone="amber"
          title="Field Cash Handover Watchlist"
          subtitle="24-hour handover compliance"
          headerRight={
            <button
              type="button"
              onClick={() => navigate('/payments')}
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
                className="px-4 py-2.5 flex items-center justify-between gap-2.5 hover:bg-slate-50/70 transition-colors"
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
