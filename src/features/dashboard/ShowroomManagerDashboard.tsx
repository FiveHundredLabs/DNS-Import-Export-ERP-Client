import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../../hooks/useAuth';
import { Card, CardContent, CardHeader, CardTitle } from '../../components/ui/card';
import { Badge } from '../../components/ui/badge';
import { Button } from '../../components/ui/button';
import { formatCurrency } from '../../utils/formatters';
import { cn } from '../../utils/cn';
import {
  Monitor,
  DollarSign,
  Clock,
  Store,
  Key,
  ArrowRight,
  ShieldCheck,
  TrendingUp,
  FileText,
  ArrowUpRight,
  Banknote,
} from 'lucide-react';
import { useShowroomManagerDashboard } from '../../api/dashboards/dashboards.hooks';
import {
  DashboardErrorState,
  DashboardLoadingSkeleton,
} from './components/executive/DashboardStateViews';
import {
  formatFullLkrAmount,
  ModernKpiCard,
} from './components/executive/ModernKpiCard';

export function ShowroomManagerDashboard() {
  const { currentUser } = useAuth();
  const navigate = useNavigate();

  const { data: dashboard, isPending, isError, error, refetch } = useShowroomManagerDashboard();

  if (isPending && !dashboard) {
    return <DashboardLoadingSkeleton />;
  }

  if (isError || !dashboard) {
    return (
      <DashboardErrorState
        error={error}
        onRetry={() => void refetch()}
        title="Unable to load Showroom Manager Dashboard"
      />
    );
  }
  const {
    dailyTokenStatus,
    kpis,
    activeAndPendingSessions,
    pendingWarrantyReplacements,
    pendingCashMovements,
  } = dashboard;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3.5">
          <div className="h-11 w-11 rounded-xl bg-white border border-slate-200 p-1 shadow-2xs flex items-center justify-center overflow-hidden shrink-0 hidden sm:flex">
            <img src="/logo.png" alt="DNS Logo" className="h-full w-full object-contain" />
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h1 className="text-2xl font-bold tracking-tight text-slate-900">
                Showroom Operations Hub
              </h1>
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              Signed in as <span className="font-semibold text-slate-700">{currentUser?.name}</span> · POS terminals, daily authorization token &amp; showroom warranty issuance
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            onClick={() => navigate('/pos')}
            className={cn(
              'inline-flex items-center gap-2 px-3 py-2 rounded-xl border text-xs font-semibold transition-colors cursor-pointer',
              dailyTokenStatus.hasActiveToken
                ? 'bg-emerald-50 text-emerald-800 border-emerald-200 hover:bg-emerald-100/70'
                : 'bg-amber-50 text-amber-800 border-amber-200 hover:bg-amber-100/70',
            )}
          >
            <Key className="h-3.5 w-3.5" />
            <span>
              {dailyTokenStatus.hasActiveToken
                ? `Daily Token Active (${dailyTokenStatus.tokenHint})`
                : 'Issue Daily Auth Token'}
            </span>
          </button>

          <Button
            size="sm"
            onClick={() => navigate('/pos')}
            className="h-9 rounded-xl bg-primary hover:bg-primary-hover text-primary-foreground text-xs font-semibold gap-1.5"
          >
            <Store className="h-4 w-4" />
            <span>Open POS Hub</span>
          </Button>
        </div>
      </div>

      {/* 4 Modern Showroom KPI Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        <ModernKpiCard
          title="Today's Net Sales"
          subtitle={`${kpis.todayTransactionsCount} sales · Refunds LKR ${formatFullLkrAmount(kpis.todayRefundsTotal)}`}
          valuePrefix="LKR"
          value={formatFullLkrAmount(kpis.todayNetSales)}
          icon={Store}
          theme="indigo"
          sparklineVariant="area"
          sparklineData={activeAndPendingSessions.map((session) => session.netSales)}
          secondaryCaption={`${kpis.todayTransactionsCount} POS transactions`}
          infoTooltip={`Net showroom POS revenue today (${formatCurrency(kpis.todayNetSales)}) after deducting refunds (${formatCurrency(kpis.todayRefundsTotal)}).`}
          onClick={() => navigate('/reports/sales/pos-day-end')}
        />

        <ModernKpiCard
          title="Expected Drawer Cash"
          subtitle="Across open POS sessions"
          valuePrefix="LKR"
          value={formatFullLkrAmount(kpis.expectedDrawerCash)}
          icon={DollarSign}
          theme="amber"
          sparklineVariant="bars"
          sparklineData={activeAndPendingSessions.map((session) => session.drawerCash)}
          secondaryCaption={`${kpis.openSessionsCount} active shift${kpis.openSessionsCount === 1 ? '' : 's'}`}
          infoTooltip={`Expected physical cash balance (${formatCurrency(kpis.expectedDrawerCash)}) across all currently open showroom POS registers.`}
          onClick={() => navigate('/pos')}
        />

        <ModernKpiCard
          title="Pending POS Reviews"
          subtitle="Cash movements & shift closings"
          value={String(kpis.pendingApprovalsCount)}
          valueSuffix="actions"
          icon={Clock}
          theme="coral"
          sparklineVariant="softArea"
          sparklineData={pendingCashMovements.map((m) => m.amount)}
          trend={{
            text:
              kpis.pendingApprovalsCount > 0
                ? 'Awaiting Showroom Manager'
                : 'All reviews clear',
            direction: kpis.pendingApprovalsCount > 0 ? 'up' : 'neutral',
            tone: kpis.pendingApprovalsCount > 0 ? 'warning' : 'positive',
          }}
          secondaryCaption={`${pendingWarrantyReplacements.length} warranty issuances`}
          infoTooltip="Pending POS cash-in/cash-out requests, shift closing reviews, and showroom actions awaiting approval."
          onClick={() => navigate('/pos')}
        />

        <ModernKpiCard
          title="Active Terminals"
          subtitle="Live showroom shifts"
          value={`${kpis.openSessionsCount} / ${kpis.totalTerminalsCount}`}
          valueSuffix="open"
          icon={Monitor}
          theme="teal"
          sparklineVariant="dottedArea"
          sparklineData={[
            kpis.totalTerminalsCount,
            kpis.openSessionsCount,
            kpis.todayTransactionsCount,
            kpis.pendingApprovalsCount,
          ]}
          trend={{
            text: dailyTokenStatus.hasActiveToken ? 'Daily token active' : 'Token not issued',
            direction: 'neutral',
            tone: dailyTokenStatus.hasActiveToken ? 'positive' : 'warning',
          }}
          infoTooltip="Currently open POS terminals out of total configured showroom registers."
          onClick={() => navigate('/pos')}
        />
      </div>

      {/* POS Operational Workspaces */}
      <div className="space-y-3">
        <h2 className="text-xs font-bold text-slate-700 uppercase tracking-wider">
          Showroom Quick Workspaces
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <Link
            to="/pos"
            className="flex items-center justify-between p-3.5 rounded-xl border border-slate-200 bg-white hover:border-primary hover:shadow-xs transition-all group"
          >
            <div className="flex items-center gap-3">
              <div className="p-2.5 rounded-lg bg-primary-light text-primary group-hover:bg-primary group-hover:text-white transition-colors">
                <Store className="h-5 w-5" />
              </div>
              <div>
                <h3 className="font-semibold text-xs text-slate-900">Showroom POS Hub</h3>
                <p className="text-[11px] text-slate-500">Shifts, tokens &amp; reconciliation</p>
              </div>
            </div>
            <ArrowRight className="h-4 w-4 text-slate-400 group-hover:text-primary" />
          </Link>

          <Link
            to="/reports/sales/pos-day-end"
            className="flex items-center justify-between p-3.5 rounded-xl border border-slate-200 bg-white hover:border-primary hover:shadow-xs transition-all group"
          >
            <div className="flex items-center gap-3">
              <div className="p-2.5 rounded-lg bg-teal-50 text-teal-600 group-hover:bg-teal-600 group-hover:text-white transition-colors">
                <FileText className="h-5 w-5" />
              </div>
              <div>
                <h3 className="font-semibold text-xs text-slate-900">Day-End POS Report</h3>
                <p className="text-[11px] text-slate-500">Daily shift totals &amp; cash audit</p>
              </div>
            </div>
            <ArrowRight className="h-4 w-4 text-slate-400 group-hover:text-teal-600" />
          </Link>

          <Link
            to="/my-performance"
            className="flex items-center justify-between p-3.5 rounded-xl border border-slate-200 bg-white hover:border-primary hover:shadow-xs transition-all group"
          >
            <div className="flex items-center gap-3">
              <div className="p-2.5 rounded-lg bg-emerald-50 text-emerald-600 group-hover:bg-emerald-600 group-hover:text-white transition-colors">
                <TrendingUp className="h-5 w-5" />
              </div>
              <div>
                <h3 className="font-semibold text-xs text-slate-900">My Performance</h3>
                <p className="text-[11px] text-slate-500">Showroom sales &amp; commission status</p>
              </div>
            </div>
            <ArrowRight className="h-4 w-4 text-slate-400 group-hover:text-emerald-600" />
          </Link>
        </div>
      </div>

      {/* Operational Tables */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Active & Pending POS Sessions */}
        <Card className="lg:col-span-7 border-slate-200 shadow-xs overflow-hidden">
          <CardHeader className="p-4 border-b border-slate-100 flex flex-row items-center justify-between">
            <div>
              <CardTitle className="text-sm font-bold text-slate-900">
                Active &amp; Pending POS Sessions
              </CardTitle>
              <p className="text-xs text-slate-500 mt-0.5">Live register shifts and variance escalations</p>
            </div>
            <Button variant="ghost" size="sm" onClick={() => navigate('/pos')} className="text-xs text-primary gap-1">
              Manage <ArrowUpRight className="h-3.5 w-3.5" />
            </Button>
          </CardHeader>
          <CardContent className="p-0">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 text-[11px] font-semibold uppercase tracking-wider text-slate-500 border-b border-slate-200">
                  <tr>
                    <th className="px-4 py-3">Session / Terminal</th>
                    <th className="px-4 py-3">Cashier</th>
                    <th className="px-4 py-3 text-right">Net Sales</th>
                    <th className="px-4 py-3 text-right">Drawer Cash</th>
                    <th className="px-4 py-3 text-center">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {activeAndPendingSessions.map((s) => (
                    <tr
                      key={s.id}
                      onClick={() => navigate('/pos')}
                      className="hover:bg-slate-50/70 transition-colors cursor-pointer"
                    >
                      <td className="px-4 py-3">
                        <div className="font-mono font-bold text-slate-900">{s.sessionNumber}</div>
                        <div className="text-[11px] text-slate-500">{s.terminalName} · {s.openedAt}</div>
                      </td>
                      <td className="px-4 py-3 font-medium text-slate-700">{s.cashierName}</td>
                      <td className="px-4 py-3 text-right font-mono font-semibold text-slate-900 tabular-nums">
                        {formatCurrency(s.netSales)}
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-slate-700 tabular-nums">
                        {formatCurrency(s.drawerCash)}
                      </td>
                      <td className="px-4 py-3 text-center">
                        <Badge
                          variant="outline"
                          className={cn(
                            'text-[10px] font-semibold',
                            s.status === 'OPEN'
                              ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                              : 'bg-rose-50 text-rose-700 border-rose-200',
                          )}
                        >
                          {s.status.replace(/_/g, ' ')}
                        </Badge>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>

        {/* Right Column: Cash Movements + Warranty Replacements Ready */}
        <div className="lg:col-span-5 space-y-5">
          <Card className="border-slate-200 shadow-xs">
            <CardHeader className="p-4 border-b border-slate-100 flex flex-row items-center justify-between">
              <CardTitle className="text-sm font-bold text-slate-900 flex items-center gap-2">
                <Banknote className="h-4 w-4 text-amber-600" />
                Pending Cash Movements
              </CardTitle>
              <Badge variant="outline" className="bg-amber-50 text-amber-800 border-amber-200 font-mono text-[10px]">
                {pendingCashMovements.length}
              </Badge>
            </CardHeader>
            <CardContent className="p-4 space-y-2.5">
              {pendingCashMovements.map((m) => (
                <div
                  key={m.id}
                  onClick={() => navigate('/pos')}
                  className="p-3 rounded-xl border border-amber-200/80 bg-amber-50/40 hover:bg-amber-50/80 transition-colors cursor-pointer"
                >
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-mono font-bold text-slate-900">{m.movementNumber}</span>
                    <span className="font-mono font-bold text-amber-900 tabular-nums">
                      {m.type === 'CASH_OUT' ? '-' : '+'}
                      {formatCurrency(m.amount)}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-600 mt-1">{m.reason}</p>
                  <div className="text-[10.5px] text-slate-500 mt-1">Requested by {m.requestedByName}</div>
                </div>
              ))}
            </CardContent>
          </Card>

          <Card className="border-slate-200 shadow-xs">
            <CardHeader className="p-4 border-b border-slate-100 flex flex-row items-center justify-between">
              <CardTitle className="text-sm font-bold text-slate-900 flex items-center gap-2">
                <ShieldCheck className="h-4 w-4 text-emerald-600" />
                Warranty Replacements Ready
              </CardTitle>
              <Badge variant="outline" className="bg-emerald-50 text-emerald-700 border-emerald-200 font-mono text-[10px]">
                {pendingWarrantyReplacements.length}
              </Badge>
            </CardHeader>
            <CardContent className="p-4 space-y-2.5">
              {pendingWarrantyReplacements.map((wc) => (
                <div
                  key={wc.id}
                  className="p-3 rounded-xl border border-slate-200/80 bg-slate-50/60 space-y-1 text-xs"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-mono font-bold text-primary">{wc.claimNumber}</span>
                    <span className="text-[10.5px] text-slate-400">{wc.approvedAt}</span>
                  </div>
                  <div className="font-semibold text-slate-800">{wc.customerName}</div>
                  <div className="text-[11px] text-slate-500">{wc.replacementProductName}</div>
                </div>
              ))}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
