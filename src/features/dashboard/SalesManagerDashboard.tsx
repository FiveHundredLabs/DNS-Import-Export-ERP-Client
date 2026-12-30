import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { CLICKABLE_ROW_CLASS, getClickableRowProps } from '../../utils/clickableRow';
import {
  ResponsiveContainer,
  ComposedChart,
  Bar,
  Line,
  CartesianGrid,
  XAxis,
  YAxis,
  Tooltip,
  PieChart,
  Pie,
  Cell,
  AreaChart,
  Area,
} from 'recharts';
import {
  Target,
  CheckCircle2,
  AlertCircle,
  Users,
  ChevronDown,
  ChevronRight,
  Briefcase,
  Award,
  PlusCircle,
  TrendingUp,
  Clock,
  ShieldAlert,
} from 'lucide-react';
import { Button } from '../../components/ui/button';
import { Badge } from '../../components/ui/badge';
import { formatCurrency } from '../../utils/formatters';
import { cn } from '../../utils/cn';
import type { DashboardRange } from '../../api/dashboards/dashboards.types';
import { useSalesManagerDashboardLive } from '../../api/dashboards/dashboards.hooks';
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

type DecisionTab = 'orders' | 'quotations' | 'customers' | 'posVariances';

export function SalesManagerDashboard() {
  const navigate = useNavigate();
  const palette = useExecutiveChartPalette();

  const [range, setRange] = useState<DashboardRange>('30d');
  const [expandedAreas, setExpandedAreas] = useState<Set<string>>(new Set());
  const [decisionTab, setDecisionTab] = useState<DecisionTab>('orders');

  const {
    data: dashboard,
    isPending,
    isError,
    error,
    isFetching,
    refetch,
  } = useSalesManagerDashboardLive(range);

  const toggleArea = (areaId: string) => {
    setExpandedAreas((prev) => {
      const next = new Set(prev);
      if (next.has(areaId)) next.delete(areaId);
      else next.add(areaId);
      return next;
    });
  };

  const handleRefresh = () => {
    void refetch();
  };

  if (isPending && !dashboard) {
    return <DashboardLoadingSkeleton />;
  }

  if (isError || !dashboard) {
    return (
      <DashboardErrorState
        error={error}
        onRetry={() => void refetch()}
        title="Unable to load Sales Manager Dashboard"
      />
    );
  }

  const {
    kpis,
    monthlyTargetTrend,
    territoryAttainment,
    topUnpaidInvoices,
    agingBuckets,
    collectionsRecoveryTrend,
    pendingDecisions,
  } = dashboard;

  const totalAging = agingBuckets.reduce((sum, b) => sum + b.amount, 0);
  const activeDecisionRows = pendingDecisions[decisionTab];
  const territoriesOnTarget = territoryAttainment.filter((t) => t.achievementPct >= 100).length;
  const salesTrendSparkline = monthlyTargetTrend.map((m) => m.b2bSales + m.posSales);
  const collectionsSparkline = collectionsRecoveryTrend.map((c) => c.collected);
  const agingSparkline = agingBuckets.map((b) => b.amount);
  const territorySparkline = territoryAttainment.map((t) => t.achievementPct);

  return (
    <div className="space-y-4">
      {/* Compact Executive Commercial Header */}
      <ExecutiveHeader
        roleBadge={`Sales Manager · ${dashboard.periodLabel}`}
        title="Commercial Sales Command"
        range={range}
        onRangeChange={setRange}
        onRefresh={handleRefresh}
        isRefreshing={isFetching}
        rightSlot={
          <div className="flex items-center gap-1.5">
            <Button
              size="sm"
              variant="outline"
              onClick={() => navigate('/my-performance')}
              className="h-8 rounded-xl text-xs font-semibold gap-1.5"
            >
              <TrendingUp className="h-3.5 w-3.5 text-primary" />
              <span className="hidden sm:inline">My Performance</span>
            </Button>
            <Button
              size="sm"
              variant="outline"
              onClick={() => navigate('/commissions')}
              className="h-8 rounded-xl text-xs font-semibold gap-1.5"
            >
              <Award className="h-3.5 w-3.5 text-emerald-600" />
              <span className="hidden sm:inline">Commissions</span>
            </Button>
            <Button
              size="sm"
              onClick={() => navigate('/orders/new')}
              className="h-8 rounded-xl bg-primary hover:bg-primary-hover text-primary-foreground text-xs font-semibold gap-1.5 shadow-xs"
            >
              <PlusCircle className="h-3.5 w-3.5" />
              <span>New Order</span>
            </Button>
          </div>
        }
      />

      {/* Row 1: 4 Modern Commercial KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3.5">
        <ModernKpiCard
          title="Company Net Sales"
          subtitle={`${dashboard.periodLabel} · ${kpis.companyNetSales.attainmentPct.toFixed(1)}% of target`}
          valuePrefix="LKR"
          value={formatFullLkrAmount(kpis.companyNetSales.value)}
          icon={Target}
          theme="indigo"
          sparklineVariant="area"
          sparklineData={salesTrendSparkline}
          delta={kpis.companyNetSales.delta}
          secondaryCaption={`Target LKR ${formatFullLkrAmount(kpis.companyNetSales.target)}`}
          infoTooltip={`Company-wide B2B invoiced sales plus net Showroom POS revenue (${formatCurrency(kpis.companyNetSales.value)}) against the configured sales target (${formatCurrency(kpis.companyNetSales.target)}).`}
          onClick={() => navigate('/reports/sales')}
        />

        <ModernKpiCard
          title="Collection Efficiency"
          subtitle="Approved cash & cleared cheques"
          value={kpis.approvedCollections.efficiencyPct.toFixed(1)}
          valueSuffix="%"
          icon={CheckCircle2}
          theme="amber"
          sparklineVariant="bars"
          sparklineData={collectionsSparkline}
          delta={kpis.approvedCollections.delta}
          secondaryCaption={`LKR ${formatFullLkrAmount(kpis.approvedCollections.value)} collected`}
          infoTooltip={`Approved customer receipts and bank-cleared cheques (${formatCurrency(kpis.approvedCollections.value)}) realized as a percentage of invoiced sales.`}
          onClick={() => navigate('/reports/sales/collections')}
        />

        <ModernKpiCard
          title="Overdue & Open AR"
          subtitle="Unpaid B2B credit exposure"
          valuePrefix="LKR"
          value={formatFullLkrAmount(kpis.unpaidReceivables.value)}
          icon={AlertCircle}
          theme="coral"
          sparklineVariant="softArea"
          sparklineData={agingSparkline}
          trend={{
            text:
              kpis.unpaidReceivables.overdueInvoices > 0
                ? `${kpis.unpaidReceivables.overdueInvoices} overdue`
                : 'No overdue invoices',
            direction: kpis.unpaidReceivables.overdueInvoices > 0 ? 'down' : 'neutral',
            tone: kpis.unpaidReceivables.overdueInvoices > 0 ? 'negative' : 'positive',
          }}
          secondaryCaption={`LKR ${formatFullLkrAmount(kpis.unpaidReceivables.overdueAmount)} past due`}
          infoTooltip={`Total open B2B receivables (${formatCurrency(kpis.unpaidReceivables.value)}), including ${formatCurrency(kpis.unpaidReceivables.overdueAmount)} past credit terms across ${kpis.unpaidReceivables.overdueInvoices} invoice(s).`}
          onClick={() => navigate('/invoices')}
        />

        <ModernKpiCard
          title="Territory & Team Health"
          subtitle={`${kpis.salesForceHealth.activeAreaManagers} Area Managers · ${territoriesOnTarget}/${territoryAttainment.length} on target`}
          value={String(kpis.salesForceHealth.activeSalesReps)}
          valueSuffix="reps"
          icon={Users}
          theme="rose"
          sparklineVariant="dottedArea"
          sparklineData={territorySparkline}
          trend={{
            text:
              kpis.salesForceHealth.pendingApprovals > 0
                ? `${kpis.salesForceHealth.pendingApprovals} pending decisions`
                : 'Queue clear',
            direction: kpis.salesForceHealth.pendingApprovals > 0 ? 'up' : 'neutral',
            tone: kpis.salesForceHealth.pendingApprovals > 0 ? 'warning' : 'positive',
          }}
          infoTooltip={`Active field team (${kpis.salesForceHealth.activeAreaManagers} Area Managers, ${kpis.salesForceHealth.activeSalesReps} Sales Reps) and commercial approvals awaiting Sales Manager review.`}
          onClick={() => navigate('/approvals/my-approvals')}
        />
      </div>

      {/* Row 2: Monthly Target Attainment Chart (8 cols) + Territory Targets (4 cols) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <ExecutiveChartCard
          className="lg:col-span-8"
          icon={Target}
          iconTone="indigo"
          title="Monthly Sales vs. Target"
          subtitle="6-month B2B + Showroom POS against targets"
          headerRight={
            <div className="flex flex-wrap items-center gap-3 text-[11px] font-semibold text-slate-600">
              <span className="flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full" style={{ backgroundColor: palette.primary }} />
                B2B Sales
              </span>
              <span className="flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full" style={{ backgroundColor: palette.teal }} />
                POS Sales
              </span>
              <span className="flex items-center gap-1.5">
                <span className="h-0.5 w-3.5 border-t-2 border-dashed border-amber-500" />
                Target
              </span>
            </div>
          }
        >
          <div className="h-[210px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={monthlyTargetTrend} margin={{ top: 10, right: 12, left: 0, bottom: 0 }}>
                <defs>
                  <linearGradient id="smB2bGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor={palette.primaryGradStart} stopOpacity={0.95} />
                    <stop offset="100%" stopColor={palette.primaryGradEnd} stopOpacity={0.82} />
                  </linearGradient>
                  <linearGradient id="smPosGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor={palette.tealGradStart} stopOpacity={0.95} />
                    <stop offset="100%" stopColor={palette.tealGradEnd} stopOpacity={0.82} />
                  </linearGradient>
                </defs>
                <CartesianGrid vertical={false} stroke={palette.gridLine} strokeDasharray="4 4" />
                <XAxis dataKey="month" axisLine={false} tickLine={false} tick={{ fill: '#64748B', fontSize: 11 }} dy={6} />
                <YAxis
                  axisLine={false}
                  tickLine={false}
                  tick={{ fill: '#94A3B8', fontSize: 11 }}
                  tickFormatter={(v) => `${(v / 1_000_000).toFixed(0)}M`}
                  width={44}
                />
                <Tooltip content={<ExecutiveTooltip />} />
                <Bar dataKey="b2bSales" name="B2B Sales" stackId="sales" fill="url(#smB2bGrad)" maxBarSize={32} />
                <Bar dataKey="posSales" name="POS Sales" stackId="sales" fill="url(#smPosGrad)" radius={[6, 6, 0, 0]} maxBarSize={32} />
                <Line
                  type="monotone"
                  dataKey="target"
                  name="Target"
                  stroke={palette.amber}
                  strokeWidth={2.5}
                  strokeDasharray="5 5"
                  dot={{ r: 3.5, fill: palette.amber }}
                  activeDot={{ r: 6, fill: palette.amber, stroke: '#fff', strokeWidth: 2 }}
                />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        </ExecutiveChartCard>

        {/* Territory Target Attainment */}
        <ExecutiveChartCard
          className="lg:col-span-4"
          icon={Briefcase}
          iconTone="teal"
          title="Territory Target Attainment"
          subtitle="Area roll-up by order ownership"
          footer={
            <div className="flex items-center justify-between">
              <span>{territoryAttainment.length} Managed Territories</span>
              <span className="font-semibold text-emerald-700">
                {territoryAttainment.filter((t) => t.achievementPct >= 100).length} Above Target
              </span>
            </div>
          }
        >
          <div className="space-y-2.5">
            {territoryAttainment.map((area) => {
              const barColor =
                area.achievementPct >= 100
                  ? 'bg-emerald-500'
                  : area.achievementPct >= 85
                  ? 'bg-amber-500'
                  : 'bg-rose-500';
              const badgeStyle =
                area.achievementPct >= 100
                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                  : area.achievementPct >= 85
                  ? 'bg-amber-50 text-amber-800 border-amber-200'
                  : 'bg-rose-50 text-rose-700 border-rose-200';
              return (
                <div key={area.areaId} className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs gap-2">
                    <div className="min-w-0">
                      <span className="font-bold text-slate-800 truncate">{area.areaName}</span>
                      <span className="ml-1.5 text-[11px] text-slate-400">({area.managerName})</span>
                    </div>
                    <span className={cn('rounded-full border px-2 py-0.5 font-mono text-[10.5px] font-bold tabular-nums shrink-0', badgeStyle)}>
                      {area.achievementPct.toFixed(1)}%
                    </span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
                    <div
                      className={cn('h-full rounded-full transition-all duration-500', barColor)}
                      style={{ width: `${Math.min(area.achievementPct, 100)}%` }}
                    />
                  </div>
                  <div className="flex justify-between text-[11px] text-slate-500 font-mono tabular-nums">
                    <span>Achieved: {formatCompactLkr(area.invoicedSales)}</span>
                    <span>Target: {formatCompactLkr(area.target)}</span>
                  </div>
                </div>
              );
            })}
          </div>
        </ExecutiveChartCard>
      </div>

      {/* Row 3: Receivables & Cash Recovery Trio */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {/* Top 5 Unpaid Invoices */}
        <ExecutiveChartCard
          icon={AlertCircle}
          iconTone="rose"
          title="Top Overdue & Unpaid Invoices"
          subtitle="Highest open balances"
          contentClassName="p-0"
          headerRight={
            <button
              type="button"
              onClick={() => navigate('/invoices')}
              className="text-xs font-semibold text-primary hover:underline cursor-pointer"
            >
              All →
            </button>
          }
        >
          <div className="divide-y divide-slate-100">
            {topUnpaidInvoices.map((inv) => (
              <div
                key={inv.id}
                onClick={() => navigate('/invoices')}
                className="px-4 py-2 flex items-center justify-between gap-2.5 hover:bg-slate-50/70 transition-colors cursor-pointer text-xs"
              >
                <div className="min-w-0">
                  <div className="font-semibold text-slate-800 truncate">{inv.customerName}</div>
                  <div className="text-[11px] text-slate-400 font-mono">
                    {inv.invoiceNumber} · {inv.areaName}
                  </div>
                </div>
                <div className="text-right shrink-0">
                  <div className="font-mono font-bold text-slate-900 tabular-nums">
                    {formatCompactLkr(inv.balanceAmount)}
                  </div>
                  <span
                    className={cn(
                      'text-[10.5px] font-bold',
                      inv.daysOverdue > 30
                        ? 'text-rose-600'
                        : inv.daysOverdue > 14
                        ? 'text-amber-600'
                        : 'text-slate-500',
                    )}
                  >
                    {inv.daysOverdue}d overdue
                  </span>
                </div>
              </div>
            ))}
          </div>
        </ExecutiveChartCard>

        {/* Receivables Aging Buckets Donut */}
        <ExecutiveChartCard
          icon={Clock}
          iconTone="amber"
          title="Receivables Aging Buckets"
          subtitle="Open balances by due date"
          footer={
            <div className="flex items-center justify-between">
              <span>Live Invoice Aging</span>
              <span className="font-mono font-bold text-slate-800 tabular-nums">
                {formatCompactLkr(totalAging)}
              </span>
            </div>
          }
        >
          <div className="relative h-[145px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={agingBuckets}
                  dataKey="amount"
                  nameKey="bucket"
                  cx="50%"
                  cy="50%"
                  innerRadius={44}
                  outerRadius={63}
                  paddingAngle={3}
                >
                  {agingBuckets.map((entry) => (
                    <Cell key={entry.bucket} fill={entry.color} stroke="none" />
                  ))}
                </Pie>
                <Tooltip content={<ExecutiveTooltip />} />
              </PieChart>
            </ResponsiveContainer>
            <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
              <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                Open AR
              </span>
              <span className="font-mono text-xs font-bold text-slate-900 tabular-nums">
                {formatCompactLkr(totalAging)}
              </span>
            </div>
          </div>

          <div className="mt-2 flex flex-wrap items-center justify-center gap-x-2.5 gap-y-1 text-[10.5px]">
            {agingBuckets.map((b) => (
              <span key={b.bucket} className="flex items-center gap-1 font-medium text-slate-600">
                <span className="h-2 w-2 rounded-full" style={{ backgroundColor: b.color }} />
                {b.bucket} ({b.invoiceCount})
              </span>
            ))}
          </div>
        </ExecutiveChartCard>

        {/* Collections Recovery Trend */}
        <ExecutiveChartCard
          icon={CheckCircle2}
          iconTone="emerald"
          title="Collections Recovery Trend"
          subtitle="6-month approved cash & cleared cheques"
          footer={
            <div className="flex items-center justify-between">
              <span>Latest Month</span>
              <span className="font-mono font-bold text-emerald-700 tabular-nums">
                {formatCompactLkr(collectionsRecoveryTrend[collectionsRecoveryTrend.length - 1]?.collected || 0)}
              </span>
            </div>
          }
        >
          <div className="h-[165px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={collectionsRecoveryTrend} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
                <defs>
                  <linearGradient id="smRecoveryGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor={palette.emerald} stopOpacity={0.3} />
                    <stop offset="95%" stopColor={palette.emerald} stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <CartesianGrid vertical={false} stroke={palette.gridLine} strokeDasharray="4 4" />
                <XAxis dataKey="month" axisLine={false} tickLine={false} tick={{ fill: '#64748B', fontSize: 11 }} />
                <YAxis
                  axisLine={false}
                  tickLine={false}
                  tick={{ fill: '#94A3B8', fontSize: 10 }}
                  tickFormatter={(v) => `${(v / 1_000_000).toFixed(0)}M`}
                />
                <Tooltip content={<ExecutiveTooltip />} />
                <Area
                  type="monotone"
                  dataKey="collected"
                  name="Collected"
                  stroke={palette.emerald}
                  strokeWidth={2.5}
                  fill="url(#smRecoveryGrad)"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </ExecutiveChartCard>
      </div>

      {/* Row 4A: Expandable Hierarchical Team Performance Breakdown */}
      <ExecutiveChartCard
        contentClassName="p-0"
        icon={Users}
        iconTone="indigo"
        title="Team Performance Breakdown"
        subtitle="Click an Area Manager row to expand Sales Reps"
      >
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs whitespace-nowrap min-w-[700px]">
            <thead className="bg-slate-50 text-slate-500 font-semibold text-[10.5px] uppercase tracking-wider border-b border-slate-200/80">
              <tr>
                <th className="px-4 py-2">Territory / Manager / Sales Rep</th>
                <th className="px-3 py-2 text-right">Target</th>
                <th className="px-3 py-2 text-right">Invoiced Sales</th>
                <th className="px-3 py-2 text-right">Approved Collections</th>
                <th className="px-4 py-2 text-right">Achievement %</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {territoryAttainment.map((area) => {
                const isExpanded = expandedAreas.has(area.areaId);
                return (
                  <React.Fragment key={area.areaId}>
                    <tr
                      onClick={() => toggleArea(area.areaId)}
                      className="hover:bg-slate-50/80 cursor-pointer transition-colors"
                    >
                      <td className="px-4 py-2.5 font-bold text-slate-900">
                        <div className="flex items-center gap-2">
                          {isExpanded ? (
                            <ChevronDown className="h-3.5 w-3.5 text-slate-400" />
                          ) : (
                            <ChevronRight className="h-3.5 w-3.5 text-slate-400" />
                          )}
                          <Briefcase className="h-3.5 w-3.5 text-primary" />
                          <span>{area.managerName}</span>
                          <Badge variant="outline" className="text-[10px] bg-slate-50 text-slate-600 border-slate-200">
                            {area.areaName}
                          </Badge>
                        </div>
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono text-slate-600 tabular-nums">
                        {formatCurrency(area.target)}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono font-bold text-slate-900 tabular-nums">
                        {formatCurrency(area.invoicedSales)}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono font-semibold text-emerald-700 tabular-nums">
                        {formatCurrency(area.approvedCollections)}
                      </td>
                      <td className="px-4 py-2.5 text-right">
                        <span
                          className={cn(
                            'inline-flex items-center rounded-full px-2 py-0.5 font-mono text-[10.5px] font-bold border tabular-nums',
                            area.achievementPct >= 100
                              ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                              : 'bg-amber-50 text-amber-800 border-amber-200',
                          )}
                        >
                          {area.achievementPct.toFixed(1)}%
                        </span>
                      </td>
                    </tr>

                    {isExpanded &&
                      area.reps.map((rep) => (
                        <tr key={rep.repId} className="bg-slate-50/50 hover:bg-slate-100/50">
                          <td className="px-4 py-2 pl-12 font-medium text-slate-700">
                            <div className="flex items-center gap-2">
                              <Users className="h-3.5 w-3.5 text-slate-400" />
                              <span>{rep.repName}</span>
                            </div>
                          </td>
                          <td className="px-3 py-2 text-right font-mono text-slate-500 tabular-nums">
                            {formatCurrency(rep.target)}
                          </td>
                          <td className="px-3 py-2 text-right font-mono font-semibold text-slate-800 tabular-nums">
                            {formatCurrency(rep.invoicedSales)}
                          </td>
                          <td className="px-3 py-2 text-right font-mono text-emerald-700 tabular-nums">
                            {formatCurrency(rep.approvedCollections)}
                          </td>
                          <td className="px-4 py-2 text-right">
                            <span
                              className={cn(
                                'inline-flex items-center rounded-full px-2 py-0.5 font-mono text-[10.5px] font-semibold border tabular-nums',
                                rep.achievementPct >= 100
                                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                  : 'bg-white text-slate-600 border-slate-200',
                              )}
                            >
                              {rep.achievementPct.toFixed(1)}%
                            </span>
                          </td>
                        </tr>
                      ))}
                  </React.Fragment>
                );
              })}
            </tbody>
          </table>
        </div>
      </ExecutiveChartCard>

      {/* Row 4B: Pending Commercial Decisions & POS Variance Escalations */}
      <ExecutiveChartCard
        contentClassName="p-0"
        icon={ShieldAlert}
        iconTone="rose"
        title="Pending Commercial Decisions"
        subtitle="Orders, quotations, customers & POS variances"
        headerRight={
          <div className="inline-flex items-center gap-0.5 rounded-xl border border-slate-200/80 bg-slate-50 p-0.5 text-[11.5px] font-semibold flex-wrap">
            {(
              [
                { id: 'orders', label: 'Orders', count: pendingDecisions.orders.length },
                { id: 'quotations', label: 'Quotations', count: pendingDecisions.quotations.length },
                { id: 'customers', label: 'Customers', count: pendingDecisions.customers.length },
                { id: 'posVariances', label: 'POS Variances', count: pendingDecisions.posVariances.length },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setDecisionTab(tab.id)}
                className={cn(
                  'px-2 py-1 rounded-lg transition-all flex items-center gap-1.5 cursor-pointer',
                  decisionTab === tab.id
                    ? 'bg-white text-slate-900 shadow-xs ring-1 ring-slate-200/70'
                    : 'text-slate-500 hover:text-slate-800',
                )}
              >
                <span>{tab.label}</span>
                <span
                  className={cn(
                    'rounded-full px-1.5 py-0.2 text-[10px] font-mono font-bold',
                    tab.id === 'posVariances' && tab.count > 0
                      ? 'bg-rose-100 text-rose-700'
                      : 'bg-slate-200/70 text-slate-700',
                  )}
                >
                  {tab.count}
                </span>
              </button>
            ))}
          </div>
        }
      >
        <div className="overflow-x-auto">
          {activeDecisionRows.length === 0 ? (
            <div className="p-6 text-center text-xs text-slate-400">
              No pending items in this queue.
            </div>
          ) : (
            <table className="w-full text-left text-xs whitespace-nowrap min-w-[660px]">
              <thead className="bg-slate-50 text-slate-500 font-semibold text-[10.5px] uppercase tracking-wider border-b border-slate-200/80">
                <tr>
                  <th className="px-4 py-2">Reference</th>
                  <th className="px-3 py-2">Customer / Session</th>
                  <th className="px-3 py-2">Status & Reason</th>
                  <th className="px-3 py-2 text-right">Amount / Variance</th>
                  <th className="px-4 py-2 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {activeDecisionRows.map((item) => (
                  <tr
                    key={item.id}
                    className={CLICKABLE_ROW_CLASS}
                    {...getClickableRowProps(() => navigate(item.route))}
                  >
                    <td className="px-4 py-2.5">
                      <div className="font-mono font-bold text-slate-900">{item.documentNumber}</div>
                      <div className="text-[10.5px] text-slate-400 inline-flex items-center gap-0.5 mt-0.5">
                        <Clock className="h-2.5 w-2.5" /> {item.waitingSince}
                      </div>
                    </td>
                    <td className="px-3 py-2.5 font-semibold text-slate-800">{item.counterparty}</td>
                    <td className="px-3 py-2.5">
                      <Badge
                        variant="outline"
                        className={cn(
                          'text-[10.5px]',
                          item.module === 'POS_VARIANCE'
                            ? 'bg-rose-50 text-rose-700 border-rose-200'
                            : 'bg-amber-50 text-amber-800 border-amber-200',
                        )}
                      >
                        {item.module === 'POS_VARIANCE' && <ShieldAlert className="h-3 w-3 mr-1" />}
                        {item.statusLabel}
                      </Badge>
                    </td>
                    <td
                      className={cn(
                        'px-3 py-2.5 text-right font-mono font-bold tabular-nums',
                        item.amount != null && item.amount < 0 ? 'text-rose-600' : 'text-slate-900',
                      )}
                    >
                      {item.amount != null ? formatCurrency(item.amount) : '—'}
                    </td>
                    <td
                      className="px-4 py-2.5 text-right"
                      data-row-click-ignore="true"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => navigate(item.route)}
                        className="h-7 px-2.5 text-xs font-semibold rounded-lg"
                      >
                        Review →
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </ExecutiveChartCard>
    </div>
  );
}
