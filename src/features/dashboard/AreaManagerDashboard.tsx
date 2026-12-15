import { Link, useLocation, useNavigate } from 'react-router-dom';
import { buildEntryNavigationState } from '../../utils/navigationContext';
import { useAuth } from '../../hooks/useAuth';
import { Card, CardHeader, CardTitle, CardContent } from '../../components/ui/card';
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
  MapPin,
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

  const { data: dashboard, isPending, isError, error, refetch } = useAreaManagerDashboard();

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
    <div className="w-full space-y-4 pb-24 md:pb-4">
      {/* 1. Territory Header Banner */}
      <div className="rounded-2xl bg-white text-slate-900 p-4 sm:p-6 shadow-xs border border-slate-200">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-3.5">
            <div className="h-12 w-12 rounded-xl bg-white border border-slate-200 p-1 shadow-2xs flex items-center justify-center overflow-hidden shrink-0 hidden sm:flex">
              <img src="/logo.png" alt="DNS Logo" className="h-full w-full object-contain" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold tracking-wide uppercase bg-primary-light text-primary-text border border-primary-border">
                  <MapPin className="h-3 w-3 text-primary" />
                  {areaProfile.areaName}
                </span>
                <span className="text-[11px] text-slate-500 font-medium">Area Manager Hub</span>
              </div>
              <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900 mt-1">
                {greeting}, {currentUser?.name?.split(' ')[0] || 'Manager'}
              </h1>
              <p className="text-xs text-slate-500 mt-0.5">
                {areaProfile.activeRepsCount} Field Officers Deployed • {areaProfile.activeDealersCount} Active Territory Dealers
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 pt-1 sm:pt-0">
            <Link to="/orders/new" className="flex-1 sm:flex-initial">
              <Button
                size="sm"
                className="w-full gap-1.5 text-xs bg-primary hover:bg-primary-hover text-primary-foreground font-semibold shadow-xs h-9 px-3.5 rounded-xl"
              >
                <PlusCircle className="h-4 w-4" /> New Order
              </Button>
            </Link>
            <Link to="/payments/collect" className="flex-1 sm:flex-initial">
              <Button
                size="sm"
                variant="outline"
                className="w-full gap-1.5 text-xs border-slate-200 text-slate-700 hover:bg-slate-50 h-9 px-3.5 rounded-xl"
              >
                <CreditCard className="h-4 w-4 text-emerald-600" /> Collect
              </Button>
            </Link>
          </div>
        </div>
      </div>

      {/* 2. Today's Area Sales Hero Performance Card */}
      <div className="rounded-2xl sm:rounded-3xl border border-emerald-200/90 bg-gradient-to-br from-emerald-500/[0.08] via-emerald-50/40 to-white p-4 sm:p-5 shadow-xs relative overflow-hidden min-w-0">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div className="h-9 w-9 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0">
              <DollarSign className="h-4 w-4" />
            </div>
            <div>
              <span className="text-xs font-bold uppercase tracking-wider text-emerald-950">
                Today&apos;s Area Sales
              </span>
              <div className="text-[10px] text-slate-500 font-medium sm:hidden">{areaProfile.areaName}</div>
            </div>
          </div>
          {todayPercent !== null ? (
            <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-800 bg-emerald-100/90 px-2.5 py-0.5 rounded-full border border-emerald-200/80 shrink-0 tabular-nums">
              <TrendingUp className="h-3 w-3" />
              {todayPercent}% achieved
            </span>
          ) : (
            <span className="text-[11px] font-medium text-slate-500 bg-white px-2.5 py-0.5 rounded-full border border-slate-200">
              No Daily Target
            </span>
          )}
        </div>

        <div className="mt-3 min-w-0">
          <AmountDisplay amount={salesPerformance.todaySales} className="text-slate-900 font-extrabold" />
        </div>

        {todayPercent !== null && salesPerformance.todayTarget !== null && (
          <div className="mt-2.5 space-y-1">
            <div className="h-1.5 w-full bg-emerald-100/90 rounded-full overflow-hidden">
              <div
                className="h-full bg-gradient-to-r from-emerald-500 to-teal-500 rounded-full transition-all duration-500"
                style={{ width: `${Math.min(todayPercent, 100)}%` }}
              />
            </div>
            <div className="flex items-center justify-between text-xs text-slate-500 pt-0.5">
              <span className="text-[11px] text-slate-500">
                Daily Target: {formatCurrency(salesPerformance.todayTarget)}
              </span>
              <span className="font-semibold text-emerald-700 text-[10.5px] tabular-nums">
                {todayPercent}% Pace
              </span>
            </div>
          </div>
        )}

        <div className="mt-3 pt-2.5 border-t border-emerald-100/80 flex items-center justify-between text-xs gap-2 flex-wrap">
          <span className="text-slate-500 flex items-center gap-1.5 shrink-0">
            <TrendingUp className="h-3.5 w-3.5 text-emerald-600" /> Month-to-Date:
          </span>
          <div className="font-semibold text-slate-800 tabular-nums min-w-0 font-mono">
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

      {/* 3. Modern Territory KPI Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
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

      {/* 4. Horizontal Quick Operations Bar — Strictly Authorized AREA_MANAGER Routes Only */}
      <div className="space-y-1.5">
        <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 px-1">
          Quick Operations
        </span>
        <div className="flex items-center gap-2 overflow-x-auto pb-1 no-scrollbar">
          <Link
            to="/customers"
            className="flex items-center gap-2 px-3.5 py-2.5 rounded-xl border border-slate-200/90 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap shadow-xs shrink-0"
          >
            <Users className="h-4 w-4 text-primary" />
            <span>Customer Directory</span>
          </Link>

          <Link
            to="/orders"
            className="flex items-center gap-2 px-3.5 py-2.5 rounded-xl border border-slate-200/90 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap shadow-xs shrink-0"
          >
            <ShoppingBag className="h-4 w-4 text-emerald-600" />
            <span>Sales Orders</span>
          </Link>

          <Link
            to="/approvals/orders"
            className="flex items-center gap-2 px-3.5 py-2.5 rounded-xl border border-slate-200/90 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap shadow-xs shrink-0"
          >
            <FileCheck2 className="h-4 w-4 text-amber-600" />
            <span>Order Approvals</span>
          </Link>

          <Link
            to="/reports/sales/collections"
            className="flex items-center gap-2 px-3.5 py-2.5 rounded-xl border border-slate-200/90 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap shadow-xs shrink-0"
          >
            <Banknote className="h-4 w-4 text-teal-600" />
            <span>Collection Tracking</span>
          </Link>

          <Link
            to="/my-performance"
            className="flex items-center gap-2 px-3.5 py-2.5 rounded-xl border border-slate-200/90 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap shadow-xs shrink-0"
          >
            <Award className="h-4 w-4 text-primary" />
            <span>My Performance</span>
          </Link>

          <Link
            to="/quotations"
            className="flex items-center gap-2 px-3.5 py-2.5 rounded-xl border border-slate-200/90 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap shadow-xs shrink-0"
          >
            <FileSpreadsheet className="h-4 w-4 text-purple-600" />
            <span>Quotations</span>
          </Link>
        </div>
      </div>

      {/* 5. Conditional Warranty Follow-Up Banner (Authorized via warranty:overview:read) */}
      {warrantyAlert && warrantyAlert.unregisteredUnitsCount > 0 && (
        <div
          onClick={() => navigate('/warranty')}
          className="rounded-2xl border border-amber-300 bg-amber-50/70 p-3.5 sm:p-4 cursor-pointer hover:bg-amber-50 transition-colors"
        >
          <div className="flex items-start gap-3">
            <div className="p-2 rounded-xl bg-amber-100 text-amber-800 shrink-0">
              <ShieldAlert className="h-5 w-5" />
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
              <p className="mt-1 text-xs text-amber-800 leading-relaxed">
                Top pending account: <span className="font-semibold">{warrantyAlert.topDealerName}</span> ({warrantyAlert.topDealerPendingCount} sold units awaiting warranty registration).
              </p>
            </div>
          </div>
        </div>
      )}

      {/* 6. Field Team Performance Leaderboard */}
      <Card className="rounded-2xl border-slate-200/90 overflow-hidden shadow-xs">
        <CardHeader className="py-3 px-4 border-b border-slate-100 flex flex-row items-center justify-between">
          <CardTitle className="text-sm font-bold text-slate-900">
            Field Team Performance ({areaProfile.areaName})
          </CardTitle>
          <Link to="/my-performance" className="text-xs font-semibold text-primary hover:underline">
            Team Performance →
          </Link>
        </CardHeader>
        <CardContent className="p-0 divide-y divide-slate-100">
          {teamLeaderboard.map((rep, idx) => (
            <div key={rep.repId} className="p-3.5 sm:p-4 hover:bg-slate-50/70 transition-colors">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-slate-100 font-bold text-xs text-slate-700">
                    #{idx + 1}
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-slate-900 flex items-center gap-2 flex-wrap">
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

              <div className="w-full bg-slate-100 h-1.5 rounded-full overflow-hidden mt-2.5">
                <div
                  className={rep.achievementPct >= 100 ? 'bg-emerald-500 h-full rounded-full' : 'bg-primary h-full rounded-full'}
                  style={{ width: `${Math.min(rep.achievementPct, 100)}%` }}
                />
              </div>
            </div>
          ))}
        </CardContent>
      </Card>

      {/* 7. Recent Area Sales Orders */}
      <Card className="rounded-2xl border-slate-200/90 overflow-hidden shadow-xs">
        <CardHeader className="py-3 px-4 border-b border-slate-100 flex flex-row items-center justify-between">
          <CardTitle className="text-sm font-bold text-slate-900">
            Recent Area Sales Orders
          </CardTitle>
          <Link to="/orders" className="text-xs font-semibold text-primary hover:underline">
            All Orders →
          </Link>
        </CardHeader>
        <CardContent className="p-0 divide-y divide-slate-100">
          {recentAreaOrders.map((order) => (
            <div
              key={order.id}
              onClick={() => navigate('/orders', { state: buildEntryNavigationState(location, 'Dashboard') })}
              className="p-3.5 hover:bg-slate-50/70 transition-colors cursor-pointer flex items-center justify-between gap-3"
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
                <div className="text-xs font-semibold text-slate-800 truncate mt-1">
                  {order.customerName}
                </div>
                <div className="text-[11px] text-slate-400 mt-0.5">
                  By {order.createdByName} · {order.itemsCount} Items
                </div>
              </div>

              <div className="text-right shrink-0">
                <div className="text-xs font-bold text-slate-900 font-mono tabular-nums">
                  {formatCurrency(order.amount)}
                </div>
                <ChevronRight className="h-4 w-4 text-slate-300 ml-auto mt-1" />
              </div>
            </div>
          ))}
        </CardContent>
      </Card>
    </div>
  );
}
