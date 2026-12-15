import { Link, useLocation, useNavigate } from 'react-router-dom';
import { buildEntryNavigationState } from '../../utils/navigationContext';
import { useAuth } from '../../hooks/useAuth';
import { Button } from '../../components/ui/button';
import { Badge } from '../../components/ui/badge';
import { formatCurrency, formatPercentage } from '../../utils/formatters';
import { AmountDisplay } from '../../components/common/AmountDisplay';
import {
  Users,
  DollarSign,
  AlertCircle,
  FileCheck2,
  PlusCircle,
  ShieldAlert,
  CreditCard,
  TrendingUp,
  ShoppingBag,
  ChevronRight,
  FileSpreadsheet,
  Banknote,
  Award,
} from 'lucide-react';
import { useAreaManagerDashboard } from '../../api/dashboards/dashboards.hooks';
import {
  DashboardErrorState,
  DashboardLoadingSkeleton,
} from './components/executive/DashboardStateViews';
import { ExecutiveHeader } from './components/executive/ExecutiveHeader';
import { ExecutiveChartCard } from './components/executive/ExecutiveChartCard';
import {
  formatFullLkrAmount,
  ModernKpiCard,
} from './components/executive/ModernKpiCard';

export function AreaManagerDashboard() {
  const { currentUser } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const hour = new Date().getHours();
  const greeting = hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening';

  const { data: dashboard, isPending, isError, error, isFetching, refetch } = useAreaManagerDashboard();

  if (isPending && !dashboard) {
    return <DashboardLoadingSkeleton />;
  }

  if (isError || !dashboard) {
    return (
      <DashboardErrorState
        error={error}
        onRetry={() => void refetch()}
        title="Unable to load Area Manager Dashboard"
      />
    );
  }

  const { areaProfile, salesPerformance, kpis, warrantyAlert, teamLeaderboard, recentAreaOrders } =
    dashboard;

  const todayPercent =
    salesPerformance.todayTarget && salesPerformance.todayTarget > 0
      ? Math.round((salesPerformance.todaySales / salesPerformance.todayTarget) * 100)
      : null;

  const mtdPercent =
    salesPerformance.mtdTarget && salesPerformance.mtdTarget > 0
      ? (salesPerformance.mtdSales / salesPerformance.mtdTarget) * 100
      : null;

  return (
    <div className="w-full space-y-4 pb-20 md:pb-4">
      {/* 1. Compact Territory Header */}
      <ExecutiveHeader
        roleBadge={`${areaProfile.areaName} · Area Manager`}
        title={`${greeting}, ${currentUser?.name?.split(' ')[0] || 'Manager'}`}
        onRefresh={() => void refetch()}
        isRefreshing={isFetching}
        rightSlot={
          <div className="flex items-center gap-1.5 flex-wrap">
            <Link to="/orders/new">
              <Button
                size="sm"
                className="gap-1.5 text-xs bg-primary hover:bg-primary-hover text-primary-foreground font-semibold shadow-xs h-8 px-3 rounded-xl"
              >
                <PlusCircle className="h-3.5 w-3.5" /> New Order
              </Button>
            </Link>
            <Link to="/payments/collect">
              <Button
                size="sm"
                variant="outline"
                className="gap-1.5 text-xs border-slate-200 text-slate-700 hover:bg-slate-50 h-8 px-3 rounded-xl"
              >
                <CreditCard className="h-3.5 w-3.5 text-emerald-600" /> Collect
              </Button>
            </Link>
          </div>
        }
      />

      {/* 2. Compact Today's Area Sales Performance Strip */}
      <div className="rounded-[20px] border border-emerald-200/80 bg-gradient-to-r from-emerald-500/[0.06] via-white to-white p-3.5 sm:px-5 sm:py-3.5 shadow-[0_4px_20px_-8px_rgba(15,23,42,0.08)] min-w-0">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="h-9 w-9 rounded-[11px] bg-gradient-to-br from-[#34D399] via-[#10B981] to-[#059669] text-white shadow-[0_4px_10px_-3px_rgba(16,185,129,0.4)] ring-1 ring-inset ring-white/30 flex items-center justify-center shrink-0">
              <DollarSign className="h-4 w-4" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-900">
                  Today&apos;s Area Sales
                </span>
                {todayPercent !== null ? (
                  <span className="inline-flex items-center gap-1 text-[10.5px] font-bold text-emerald-800 bg-emerald-100/90 px-2 py-0.5 rounded-full border border-emerald-200/80 tabular-nums">
                    <TrendingUp className="h-3 w-3" />
                    {todayPercent}% achieved
                  </span>
                ) : (
                  <span className="text-[10.5px] font-medium text-slate-500 bg-slate-50 px-2 py-0.5 rounded-full border border-slate-200">
                    No Daily Target
                  </span>
                )}
              </div>
              <div className="mt-0.5">
                <AmountDisplay amount={salesPerformance.todaySales} className="text-slate-900 font-extrabold text-xl sm:text-2xl" />
              </div>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center gap-3 lg:gap-6 border-t lg:border-t-0 pt-2.5 lg:pt-0 border-emerald-100/80">
            {todayPercent !== null && salesPerformance.todayTarget !== null && (
              <div className="min-w-[180px] space-y-1">
                <div className="flex items-center justify-between text-[11px] text-slate-500">
                  <span>Daily Target: {formatCurrency(salesPerformance.todayTarget)}</span>
                  <span className="font-semibold text-emerald-700 tabular-nums">{todayPercent}%</span>
                </div>
                <div className="h-1.5 w-full bg-emerald-100/90 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-gradient-to-r from-emerald-500 to-teal-500 rounded-full transition-all duration-500"
                    style={{ width: `${Math.min(todayPercent, 100)}%` }}
                  />
                </div>
              </div>
            )}

            <div className="text-xs">
              <div className="text-[10.5px] font-semibold uppercase tracking-wide text-slate-400">
                Month-to-Date ({areaProfile.activeRepsCount} Reps · {areaProfile.activeDealersCount} Dealers)
              </div>
              <div className="mt-0.5 font-semibold text-slate-800 tabular-nums font-mono">
                {formatCurrency(salesPerformance.mtdSales)}{' '}
                {salesPerformance.mtdTarget !== null && (
                  <>
                    <span className="text-slate-400 font-normal">
                      / {formatCurrency(salesPerformance.mtdTarget)}
                    </span>{' '}
                    {mtdPercent !== null && (
                      <span className="text-emerald-600 font-bold ml-1">
                        ({formatPercentage(mtdPercent)})
                      </span>
                    )}
                  </>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* 3. Modern Territory KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3.5">
        <ModernKpiCard
          title="Area Outstanding AR"
          subtitle={`Open dealer receivables in ${areaProfile.areaName}`}
          valuePrefix="LKR"
          value={formatFullLkrAmount(kpis.areaOutstandingAr)}
          icon={DollarSign}
          theme="coral"
          sparklineVariant="softArea"
          sparklineData={teamLeaderboard.map((rep) => rep.periodSales)}
          secondaryCaption={`${areaProfile.activeDealersCount} active dealers`}
          infoTooltip={`Total unpaid invoice balances across dealers assigned to ${areaProfile.areaName} (${formatCurrency(kpis.areaOutstandingAr)}).`}
          onClick={() => navigate('/customers')}
        />

        <ModernKpiCard
          title="Pending Order Approvals"
          subtitle="Awaiting Area Manager sign-off"
          value={String(kpis.pendingOrderApprovals)}
          valueSuffix="orders"
          icon={FileCheck2}
          theme="indigo"
          sparklineVariant="area"
          sparklineData={recentAreaOrders.map((order) => order.amount)}
          trend={{
            text:
              kpis.pendingOrderApprovals > 0
                ? 'Requires review'
                : 'No pending orders',
            direction: kpis.pendingOrderApprovals > 0 ? 'up' : 'neutral',
            tone: kpis.pendingOrderApprovals > 0 ? 'warning' : 'positive',
          }}
          infoTooltip="Sales Orders submitted by territory Sales Representatives awaiting Area Manager review."
          onClick={() => navigate('/approvals/orders')}
        />

        <ModernKpiCard
          title="Active Field Officers"
          subtitle={`Sales Reps deployed in ${areaProfile.areaName}`}
          value={String(kpis.activeFieldOfficers)}
          valueSuffix="reps"
          icon={Users}
          theme="amber"
          sparklineVariant="bars"
          sparklineData={teamLeaderboard.map((rep) => rep.achievementPct)}
          secondaryCaption={`${teamLeaderboard.length} tracked on leaderboard`}
          infoTooltip="Active Sales Representatives assigned to your managed territory."
          onClick={() => navigate('/my-performance')}
        />

        <ModernKpiCard
          title="Overdue Dealers"
          subtitle="Past credit terms in territory"
          value={String(kpis.overdueDealersCount)}
          valueSuffix="dealers"
          icon={AlertCircle}
          theme="rose"
          sparklineVariant="dottedArea"
          sparklineData={teamLeaderboard.map((rep) => rep.approvedCollections)}
          trend={{
            text:
              kpis.overdueDealersCount > 0
                ? 'Follow-up required'
                : 'All dealers within terms',
            direction: kpis.overdueDealersCount > 0 ? 'down' : 'neutral',
            tone: kpis.overdueDealersCount > 0 ? 'negative' : 'positive',
          }}
          infoTooltip="Dealers in your territory with invoices currently past their credit due date."
          onClick={() => navigate('/payments/collect?filter=OVERDUE')}
        />
      </div>

      {/* 4. Compact Quick Operations Strip */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1 no-scrollbar">
        {[
          { to: '/customers', label: 'Customer Directory', icon: Users, cls: 'text-primary' },
          { to: '/orders', label: 'Sales Orders', icon: ShoppingBag, cls: 'text-emerald-600' },
          { to: '/approvals/orders', label: 'Order Approvals', icon: FileCheck2, cls: 'text-amber-600' },
          { to: '/reports/sales/collections', label: 'Collection Tracking', icon: Banknote, cls: 'text-teal-600' },
          { to: '/my-performance', label: 'My Performance', icon: Award, cls: 'text-primary' },
          { to: '/quotations', label: 'Quotations', icon: FileSpreadsheet, cls: 'text-purple-600' },
        ].map((item) => {
          const Icon = item.icon;
          return (
            <Link
              key={item.to}
              to={item.to}
              className="flex items-center gap-2 px-3 py-2 rounded-[14px] border border-slate-200/75 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50 hover:border-slate-300/90 whitespace-nowrap shadow-[0_4px_12px_-8px_rgba(15,23,42,0.08)] shrink-0 transition-all"
            >
              <Icon className={`h-3.5 w-3.5 ${item.cls}`} />
              <span>{item.label}</span>
            </Link>
          );
        })}
      </div>

      {/* 5. Conditional Warranty Follow-Up Banner (Authorized via warranty:overview:read) */}
      {warrantyAlert && warrantyAlert.unregisteredUnitsCount > 0 && (
        <div
          onClick={() => navigate('/warranty')}
          className="rounded-[20px] border border-amber-300/80 bg-amber-50/70 px-4 py-3 cursor-pointer hover:bg-amber-50 transition-colors shadow-[0_4px_16px_-8px_rgba(15,23,42,0.06)]"
        >
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-xl bg-amber-100 text-amber-800 shrink-0">
              <ShieldAlert className="h-4 w-4" />
            </div>
            <div className="flex-1 min-w-0">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <h2 className="text-xs font-bold text-amber-900 uppercase tracking-wide">
                  Warranty Registration Follow-Up
                </h2>
                <Badge variant="warning" className="text-[10.5px]">
                  {warrantyAlert.unregisteredUnitsCount} Unregistered Units
                </Badge>
              </div>
              <p className="mt-0.5 text-xs text-amber-800">
                Top pending account: <span className="font-semibold">{warrantyAlert.topDealerName}</span> ({warrantyAlert.topDealerPendingCount} sold units awaiting warranty registration).
              </p>
            </div>
          </div>
        </div>
      )}

      {/* 6 & 7. Side-by-Side Field Team Leaderboard & Recent Area Orders on Medium/Large Screens */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <ExecutiveChartCard
          className="lg:col-span-6"
          contentClassName="p-0"
          icon={Users}
          iconTone="indigo"
          title={`Field Team Performance (${areaProfile.areaName})`}
          headerRight={
            <Link to="/my-performance" className="text-xs font-semibold text-primary hover:underline">
              Team Performance →
            </Link>
          }
        >
          <div className="divide-y divide-slate-100">
            {teamLeaderboard.map((rep, idx) => (
              <div key={rep.repId} className="px-4 py-2.5 hover:bg-slate-50/70 transition-colors">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-slate-100 font-bold text-[11px] text-slate-700">
                      #{idx + 1}
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-slate-900 flex items-center gap-1.5 flex-wrap">
                        <span className="truncate">{rep.repName}</span>
                        <span className="text-[10px] font-medium text-emerald-700 bg-emerald-50 px-1.5 py-0.5 rounded border border-emerald-200">
                          {rep.ordersCount} orders
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-500 mt-0.5 font-mono tabular-nums">
                        Collected: {formatCurrency(rep.approvedCollections)}
                      </div>
                    </div>
                  </div>

                  <div className="text-right shrink-0">
                    <div className="text-xs font-bold text-slate-900 font-mono tabular-nums">
                      {formatCurrency(rep.periodSales)}
                    </div>
                    <div
                      className={`text-[10.5px] font-semibold tabular-nums mt-0.5 ${
                        rep.achievementPct >= 100 ? 'text-emerald-600' : 'text-amber-600'
                      }`}
                    >
                      {rep.achievementPct.toFixed(1)}% of target
                    </div>
                  </div>
                </div>

                <div className="w-full bg-slate-100 h-1.5 rounded-full overflow-hidden mt-2">
                  <div
                    className={rep.achievementPct >= 100 ? 'bg-emerald-500 h-full rounded-full' : 'bg-primary h-full rounded-full'}
                    style={{ width: `${Math.min(rep.achievementPct, 100)}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </ExecutiveChartCard>

        <ExecutiveChartCard
          className="lg:col-span-6"
          contentClassName="p-0"
          icon={ShoppingBag}
          iconTone="emerald"
          title="Recent Area Sales Orders"
          headerRight={
            <Link to="/orders" className="text-xs font-semibold text-primary hover:underline">
              All Orders →
            </Link>
          }
        >
          <div className="divide-y divide-slate-100">
            {recentAreaOrders.map((order) => (
              <div
                key={order.id}
                onClick={() => navigate('/orders', { state: buildEntryNavigationState(location, 'Dashboard') })}
                className="px-4 py-2.5 hover:bg-slate-50/70 transition-colors cursor-pointer flex items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-mono text-xs font-bold text-primary">
                      {order.orderNumber}
                    </span>
                    <span className="text-[10px] text-slate-400 font-medium">
                      {order.createdAtLabel}
                    </span>
                    <Badge
                      variant={
                        order.status === 'APPROVED' || order.status === 'DISPATCHED'
                          ? 'success'
                          : 'warning'
                      }
                      className="text-[10px] py-0"
                    >
                      {order.status.replace(/_/g, ' ')}
                    </Badge>
                  </div>
                  <div className="text-xs font-semibold text-slate-800 truncate mt-0.5">
                    {order.customerName}
                  </div>
                  <div className="text-[11px] text-slate-400">
                    By {order.createdByName} · {order.itemsCount} Items
                  </div>
                </div>

                <div className="text-right shrink-0">
                  <div className="text-xs font-bold text-slate-900 font-mono tabular-nums">
                    {formatCurrency(order.amount)}
                  </div>
                  <ChevronRight className="h-3.5 w-3.5 text-slate-300 ml-auto mt-0.5" />
                </div>
              </div>
            ))}
          </div>
        </ExecutiveChartCard>
      </div>
    </div>
  );
}
