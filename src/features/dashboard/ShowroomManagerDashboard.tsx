import { Link, useNavigate } from 'react-router-dom';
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
import { ExecutiveHeader } from './components/executive/ExecutiveHeader';
import { ExecutiveChartCard } from './components/executive/ExecutiveChartCard';
import {
  formatFullLkrAmount,
  ModernKpiCard,
} from './components/executive/ModernKpiCard';

export function ShowroomManagerDashboard() {
  const navigate = useNavigate();

  const { data: dashboard, isPending, isError, error, isFetching, refetch } = useShowroomManagerDashboard();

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
    <div className="space-y-4">
      {/* Compact Header */}
      <ExecutiveHeader
        roleBadge="Showroom Manager · POS"
        title="Showroom Operations Hub"
        onRefresh={() => void refetch()}
        isRefreshing={isFetching}
        rightSlot={
          <div className="flex items-center gap-1.5 flex-wrap">
            <button
              type="button"
              onClick={() => navigate('/pos')}
              className={cn(
                'inline-flex h-8 items-center gap-1.5 px-3 rounded-xl border text-xs font-semibold transition-colors cursor-pointer',
                dailyTokenStatus.hasActiveToken
                  ? 'bg-emerald-50 text-emerald-800 border-emerald-200 hover:bg-emerald-100/70'
                  : 'bg-amber-50 text-amber-800 border-amber-200 hover:bg-amber-100/70',
              )}
            >
              <Key className="h-3.5 w-3.5" />
              <span>
                {dailyTokenStatus.hasActiveToken
                  ? `Token Active (${dailyTokenStatus.tokenHint})`
                  : 'Issue Daily Auth Token'}
              </span>
            </button>

            <Button
              size="sm"
              onClick={() => navigate('/pos')}
              className="h-8 rounded-xl bg-primary hover:bg-primary-hover text-primary-foreground text-xs font-semibold gap-1.5"
            >
              <Store className="h-3.5 w-3.5" />
              <span>Open POS Hub</span>
            </Button>
          </div>
        }
      />

      {/* 4 Modern Showroom KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3.5">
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

      {/* Compact Showroom Quick Workspaces */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        {[
          { to: '/pos', title: 'Showroom POS Hub', desc: 'Shifts, tokens & reconciliation', icon: Store, cls: 'bg-gradient-to-br from-[#7B8CFF] via-[#6366F1] to-[#4F46E5] text-white' },
          { to: '/reports/sales/pos-day-end', title: 'Day-End POS Report', desc: 'Daily shift totals & cash audit', icon: FileText, cls: 'bg-gradient-to-br from-[#2DD4BF] via-[#14B8A6] to-[#0F766E] text-white' },
          { to: '/my-performance', title: 'My Performance', desc: 'Showroom sales & commissions', icon: TrendingUp, cls: 'bg-gradient-to-br from-[#34D399] via-[#10B981] to-[#059669] text-white' },
        ].map((item) => {
          const Icon = item.icon;
          return (
            <Link
              key={item.to}
              to={item.to}
              className="flex items-center justify-between gap-2.5 px-3.5 py-2.5 rounded-[16px] border border-slate-200/75 bg-white shadow-[0_4px_16px_-8px_rgba(15,23,42,0.08)] hover:-translate-y-0.5 hover:border-slate-300/90 transition-all group"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <div className={`h-8 w-8 rounded-[10px] shrink-0 flex items-center justify-center shadow-xs ${item.cls}`}>
                  <Icon className="h-4 w-4" />
                </div>
                <div className="min-w-0">
                  <h3 className="font-semibold text-xs text-slate-900 truncate">{item.title}</h3>
                  <p className="text-[10.5px] text-slate-400 truncate">{item.desc}</p>
                </div>
              </div>
              <ArrowRight className="h-3.5 w-3.5 text-slate-300 group-hover:text-primary shrink-0" />
            </Link>
          );
        })}
      </div>

      {/* Operational Tables */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Active & Pending POS Sessions */}
        <ExecutiveChartCard
          className="lg:col-span-7"
          contentClassName="p-0"
          icon={Monitor}
          iconTone="indigo"
          title="Active & Pending POS Sessions"
          subtitle="Live shifts & variance escalations"
          headerRight={
            <Button variant="ghost" size="sm" onClick={() => navigate('/pos')} className="h-7 px-2 text-xs text-primary gap-1">
              Manage <ArrowUpRight className="h-3.5 w-3.5" />
            </Button>
          }
        >
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-[10.5px] font-semibold uppercase tracking-wider text-slate-500 border-b border-slate-200/80">
                <tr>
                  <th className="px-4 py-2">Session / Terminal</th>
                  <th className="px-3 py-2">Cashier</th>
                  <th className="px-3 py-2 text-right">Net Sales</th>
                  <th className="px-3 py-2 text-right">Drawer Cash</th>
                  <th className="px-4 py-2 text-center">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {activeAndPendingSessions.map((s) => (
                  <tr
                    key={s.id}
                    onClick={() => navigate('/pos')}
                    className="hover:bg-slate-50/70 transition-colors cursor-pointer"
                  >
                    <td className="px-4 py-2.5">
                      <div className="font-mono font-bold text-slate-900">{s.sessionNumber}</div>
                      <div className="text-[10.5px] text-slate-500">{s.terminalName} · {s.openedAt}</div>
                    </td>
                    <td className="px-3 py-2.5 font-medium text-slate-700">{s.cashierName}</td>
                    <td className="px-3 py-2.5 text-right font-mono font-semibold text-slate-900 tabular-nums whitespace-nowrap">
                      {formatCurrency(s.netSales)}
                    </td>
                    <td className="px-3 py-2.5 text-right font-mono text-slate-700 tabular-nums whitespace-nowrap">
                      {formatCurrency(s.drawerCash)}
                    </td>
                    <td className="px-4 py-2.5 text-center">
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
        </ExecutiveChartCard>

        {/* Right Column: Cash Movements + Warranty Replacements Ready */}
        <div className="lg:col-span-5 space-y-4">
          <ExecutiveChartCard
            icon={Banknote}
            iconTone="amber"
            title="Pending Cash Movements"
            headerRight={
              <Badge variant="outline" className="bg-amber-50 text-amber-800 border-amber-200 font-mono text-[10px]">
                {pendingCashMovements.length}
              </Badge>
            }
            contentClassName="p-3 space-y-2"
          >
            {pendingCashMovements.map((m) => (
              <div
                key={m.id}
                onClick={() => navigate('/pos')}
                className="px-3 py-2 rounded-xl border border-amber-200/80 bg-amber-50/40 hover:bg-amber-50/80 transition-colors cursor-pointer"
              >
                <div className="flex items-center justify-between text-xs">
                  <span className="font-mono font-bold text-slate-900">{m.movementNumber}</span>
                  <span className="font-mono font-bold text-amber-900 tabular-nums">
                    {m.type === 'CASH_OUT' ? '-' : '+'}
                    {formatCurrency(m.amount)}
                  </span>
                </div>
                <p className="text-[11px] text-slate-600 mt-0.5">{m.reason}</p>
                <div className="text-[10px] text-slate-500 mt-0.5">Requested by {m.requestedByName}</div>
              </div>
            ))}
          </ExecutiveChartCard>

          <ExecutiveChartCard
            icon={ShieldCheck}
            iconTone="emerald"
            title="Warranty Replacements Ready"
            headerRight={
              <Badge variant="outline" className="bg-emerald-50 text-emerald-700 border-emerald-200 font-mono text-[10px]">
                {pendingWarrantyReplacements.length}
              </Badge>
            }
            contentClassName="p-3 space-y-2"
          >
            {pendingWarrantyReplacements.map((wc) => (
              <div
                key={wc.id}
                className="px-3 py-2 rounded-xl border border-slate-200/80 bg-slate-50/60 space-y-0.5 text-xs"
              >
                <div className="flex items-center justify-between">
                  <span className="font-mono font-bold text-primary">{wc.claimNumber}</span>
                  <span className="text-[10px] text-slate-400">{wc.approvedAt}</span>
                </div>
                <div className="font-semibold text-slate-800">{wc.customerName}</div>
                <div className="text-[11px] text-slate-500">{wc.replacementProductName}</div>
              </div>
            ))}
          </ExecutiveChartCard>
        </div>
      </div>
    </div>
  );
}
