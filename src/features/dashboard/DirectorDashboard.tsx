import { useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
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
  DollarSign,
  CheckCircle2,
  AlertCircle,
  ShieldCheck,
  LayoutDashboard,
  Wallet,
  CreditCard,
  Palette,
  MapPin,
  Boxes,
  ArrowUpRight,
  FileText,
  TrendingUp,
  ChevronDown,
  Clock,
  ShoppingBag,
} from 'lucide-react';
import { useAuth } from '../../hooks/useAuth';
import { AppearanceSettings } from './AppearanceSettings';
import { CustomerCreditTermsSettings } from './CustomerCreditTermsSettings';
import { PaymentListPage } from '../payments/PaymentListPage';
import { Badge } from '../../components/ui/badge';
import { Button } from '../../components/ui/button';
import { formatCurrency } from '../../utils/formatters';
import { cn } from '../../utils/cn';
import type { DashboardRange } from '../../api/dashboards/dashboards.types';
import { getMockDirectorDashboard } from './mock/dashboardMockData';
import {
  ExecutiveHeader,
} from './components/executive/ExecutiveHeader';
import { ExecutiveKpiCard } from './components/executive/ExecutiveKpiCard';
import { ExecutiveChartCard } from './components/executive/ExecutiveChartCard';
import { ExecutiveTooltip } from './components/executive/ExecutiveTooltip';
import {
  formatCompactLkr,
  useExecutiveChartPalette,
} from './components/executive/dashboardChartPalette';

type RevenueSeriesTab = 'total' | 'b2b' | 'pos';

export function DirectorDashboard() {
  const { currentUser } = useAuth();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const palette = useExecutiveChartPalette();

  const [range, setRange] = useState<DashboardRange>('30d');
  const [selectedAreaId, setSelectedAreaId] = useState<string>('ALL');
  const [activeRevenueTab, setActiveRevenueTab] = useState<RevenueSeriesTab>('total');
  const [isRefreshing, setIsRefreshing] = useState(false);

  const tabParam = searchParams.get('tab');
  const activeTab =
    tabParam === 'settings'
      ? 'settings'
      : tabParam === 'cash-in-hand'
      ? 'cash-in-hand'
      : 'overview';

  const sectionParam = searchParams.get('section');
  const activeSection = sectionParam === 'appearance' ? 'appearance' : 'credit-terms';

  const handleTabChange = (
    tab: 'overview' | 'settings' | 'cash-in-hand',
    section?: 'appearance' | 'credit-terms',
  ) => {
    if (tab === 'settings') {
      setSearchParams({ tab: 'settings', section: section || activeSection });
    } else if (tab === 'cash-in-hand') {
      setSearchParams({ tab: 'cash-in-hand' });
    } else {
      setSearchParams({});
    }
  };

  const dashboard = useMemo(
    () => getMockDirectorDashboard(range, selectedAreaId),
    [range, selectedAreaId],
  );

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
        <span>Executive Overview</span>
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
        onClick={() => handleTabChange('settings', 'credit-terms')}
        className={cn(
          'flex items-center gap-2 px-3.5 py-1.5 rounded-lg text-xs transition-all cursor-pointer whitespace-nowrap',
          activeTab === 'settings' && activeSection === 'credit-terms'
            ? 'font-bold bg-white text-primary shadow-xs'
            : 'font-semibold text-slate-600 hover:text-slate-900',
        )}
      >
        <CreditCard className="h-3.5 w-3.5" />
        <span>Settings &gt; Credit Terms</span>
      </button>

      <button
        type="button"
        onClick={() => handleTabChange('settings', 'appearance')}
        className={cn(
          'flex items-center gap-2 px-3.5 py-1.5 rounded-lg text-xs transition-all cursor-pointer whitespace-nowrap',
          activeTab === 'settings' && activeSection === 'appearance'
            ? 'font-bold bg-white text-primary shadow-xs'
            : 'font-semibold text-slate-600 hover:text-slate-900',
        )}
      >
        <Palette className="h-3.5 w-3.5" />
        <span>Settings &gt; Appearance</span>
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
        {activeSection === 'appearance' ? (
          <AppearanceSettings />
        ) : (
          <CustomerCreditTermsSettings />
        )}
      </div>
    );
  }

  const {
    kpis,
    revenueTrend,
    territoryBreakdown,
    paymentMix,
    inventoryHealth,
    orderToCashFunnel,
    executiveApprovalQueue,
    recentAuditTrail,
  } = dashboard;

  const totalInventoryActive =
    inventoryHealth.available +
    inventoryHealth.reserved +
    inventoryHealth.dispatch +
    inventoryHealth.delivered +
    inventoryHealth.damaged;

  const b2bPct =
    kpis.totalNetRevenue.value > 0
      ? ((kpis.totalNetRevenue.b2bValue / kpis.totalNetRevenue.value) * 100).toFixed(1)
      : '0.0';
  const posPct =
    kpis.totalNetRevenue.value > 0
      ? ((kpis.totalNetRevenue.posValue / kpis.totalNetRevenue.value) * 100).toFixed(1)
      : '0.0';

  return (
    <div className="space-y-6">
      {renderTopTabs()}

      {/* Executive Command Header */}
      <ExecutiveHeader
        roleBadge="Director · Strategic Command"
        title={`Welcome back, ${currentUser?.name?.split(' ')[0] || 'Director'}`}
        subtitle="Company-wide commercial revenue, territory performance, inventory allocation, and governance oversight."
        range={range}
        onRangeChange={setRange}
        onRefresh={handleRefresh}
        isRefreshing={isRefreshing}
        rightSlot={
          <div className="relative">
            <MapPin className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400" />
            <select
              aria-label="Filter by sales territory"
              value={selectedAreaId}
              onChange={(e) => setSelectedAreaId(e.target.value)}
              className="h-9 appearance-none rounded-xl border border-slate-200/90 bg-white pl-8 pr-8 text-xs font-semibold text-slate-700 hover:bg-slate-50 focus:outline-none focus:ring-2 focus:ring-primary/25 cursor-pointer"
            >
              <option value="ALL">All Territories</option>
              {dashboard.areas.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name}
                </option>
              ))}
            </select>
            <ChevronDown className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400" />
          </div>
        }
      />

      {/* Row 1: 4 Executive KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <ExecutiveKpiCard
          label="Total Net Revenue (B2B + POS)"
          value={formatCompactLkr(kpis.totalNetRevenue.value)}
          icon={DollarSign}
          accent="primary"
          delta={kpis.totalNetRevenue.delta}
          sublabel={`B2B ${formatCompactLkr(kpis.totalNetRevenue.b2bValue)} (${b2bPct}%) · POS ${formatCompactLkr(kpis.totalNetRevenue.posValue)} (${posPct}%)`}
          onClick={() => navigate('/reports/sales')}
        />

        <ExecutiveKpiCard
          label="Verified Collections"
          value={formatCompactLkr(kpis.verifiedCollections.value)}
          icon={CheckCircle2}
          accent="emerald"
          delta={kpis.verifiedCollections.delta}
          progressPct={kpis.verifiedCollections.collectionRatePct}
          progressCaption="Cash Realization vs Invoiced"
          sublabel="Bank-cleared cheques & approved cash/transfers"
          onClick={() => navigate('/reports/sales/collections')}
        />

        <ExecutiveKpiCard
          label="Open Accounts Receivable"
          value={formatCompactLkr(kpis.openReceivables.value)}
          icon={AlertCircle}
          accent="rose"
          pillText={`${kpis.openReceivables.overdueCount} Overdue`}
          sublabel={`Overdue exposure: ${formatCurrency(kpis.openReceivables.overdueAmount)}`}
          onClick={() => navigate('/invoices')}
        />

        <ExecutiveKpiCard
          label="Pending Executive Approvals"
          value={`${kpis.pendingExecutiveApprovals.count} Items`}
          icon={ShieldCheck}
          accent="amber"
          pillText="Action Required"
          sublabel={kpis.pendingExecutiveApprovals.breakdown}
          onClick={() => navigate('/approvals/my-approvals')}
        />
      </div>

      {/* Row 2: Commercial Revenue Trend (8 cols) + Territory Revenue Share (4 cols) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <ExecutiveChartCard
          className="lg:col-span-8"
          title="Commercial Revenue & Channel Velocity"
          subtitle="VAT-free net invoiced B2B sales combined with net Showroom POS sales"
          headerRight={
            <div className="inline-flex items-center rounded-xl border border-slate-200/80 bg-slate-50 p-1 gap-0.5">
              {(
                [
                  { id: 'total', label: 'Combined' },
                  { id: 'b2b', label: 'B2B Field' },
                  { id: 'pos', label: 'Showroom POS' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveRevenueTab(tab.id)}
                  className={cn(
                    'px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-all cursor-pointer',
                    activeRevenueTab === tab.id
                      ? 'bg-white text-slate-900 shadow-xs ring-1 ring-slate-200/70'
                      : 'text-slate-500 hover:text-slate-800',
                  )}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          }
          footer={
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-4 text-[11.5px] font-medium">
                <span className="flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: palette.primary }} />
                  B2B Field Sales
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: palette.teal }} />
                  Showroom POS
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="h-0.5 w-4 border-t-2 border-dashed border-amber-500" />
                  Order Volume
                </span>
              </div>
              <span className="font-mono font-semibold text-slate-700 tabular-nums">
                Total: {formatCurrency(kpis.totalNetRevenue.value)}
              </span>
            </div>
          }
        >
          <div className="h-[285px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={revenueTrend} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                <defs>
                  <linearGradient id="dirB2bGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor={palette.primaryGradStart} stopOpacity={0.95} />
                    <stop offset="100%" stopColor={palette.primaryGradEnd} stopOpacity={0.82} />
                  </linearGradient>
                  <linearGradient id="dirPosGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor={palette.tealGradStart} stopOpacity={0.95} />
                    <stop offset="100%" stopColor={palette.tealGradEnd} stopOpacity={0.82} />
                  </linearGradient>
                </defs>
                <CartesianGrid vertical={false} stroke={palette.gridLine} strokeDasharray="4 4" />
                <XAxis
                  dataKey="label"
                  axisLine={false}
                  tickLine={false}
                  tick={{ fill: '#64748B', fontSize: 11 }}
                  dy={6}
                />
                <YAxis
                  yAxisId="rev"
                  axisLine={false}
                  tickLine={false}
                  tick={{ fill: '#94A3B8', fontSize: 11 }}
                  tickFormatter={(v) => `${(v / 1_000_000).toFixed(1)}M`}
                  width={48}
                />
                <YAxis yAxisId="ord" orientation="right" hide />
                <Tooltip
                  content={
                    <ExecutiveTooltip
                      valueFormatter={(val, name) =>
                        name === 'Orders' ? `${val} orders` : formatCurrency(val)
                      }
                    />
                  }
                />
                {(activeRevenueTab === 'total' || activeRevenueTab === 'b2b') && (
                  <Bar
                    yAxisId="rev"
                    dataKey="b2b"
                    name="B2B Field Sales"
                    stackId={activeRevenueTab === 'total' ? 'rev' : undefined}
                    fill="url(#dirB2bGrad)"
                    radius={activeRevenueTab === 'b2b' ? [6, 6, 0, 0] : [0, 0, 0, 0]}
                    maxBarSize={28}
                  />
                )}
                {(activeRevenueTab === 'total' || activeRevenueTab === 'pos') && (
                  <Bar
                    yAxisId="rev"
                    dataKey="pos"
                    name="Showroom POS"
                    stackId={activeRevenueTab === 'total' ? 'rev' : undefined}
                    fill="url(#dirPosGrad)"
                    radius={[6, 6, 0, 0]}
                    maxBarSize={28}
                  />
                )}
                <Line
                  yAxisId="ord"
                  type="monotone"
                  dataKey="orders"
                  name="Orders"
                  stroke={palette.amber}
                  strokeWidth={2}
                  strokeDasharray="4 4"
                  dot={{ r: 2.5, fill: palette.amber }}
                  activeDot={{ r: 5, fill: palette.amber, stroke: '#fff', strokeWidth: 2 }}
                />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        </ExecutiveChartCard>

        {/* Territory Performance Breakdown */}
        <ExecutiveChartCard
          className="lg:col-span-4"
          title="Territory Revenue Share"
          subtitle="Attributed via originating Sales Order ownership"
          footer={
            <div className="flex items-center justify-between">
              <span>{territoryBreakdown.length} Active Territories</span>
              <button
                type="button"
                onClick={() => navigate('/areas')}
                className="font-semibold text-primary hover:underline inline-flex items-center gap-1 cursor-pointer"
              >
                Manage Areas <ArrowUpRight className="h-3.5 w-3.5" />
              </button>
            </div>
          }
        >
          <div className="space-y-4">
            {territoryBreakdown.map((area, idx) => {
              const barColors = ['bg-primary', 'bg-teal-600', 'bg-amber-500', 'bg-violet-600'];
              const attainment = area.target > 0 ? (area.revenue / area.target) * 100 : 0;
              const isSelected = selectedAreaId === area.areaId;
              return (
                <button
                  key={area.areaId}
                  type="button"
                  onClick={() =>
                    setSelectedAreaId((prev) => (prev === area.areaId ? 'ALL' : area.areaId))
                  }
                  className={cn(
                    'w-full text-left rounded-xl p-2.5 -mx-2.5 transition-colors cursor-pointer',
                    isSelected ? 'bg-primary-light/60 ring-1 ring-primary-border' : 'hover:bg-slate-50',
                  )}
                >
                  <div className="flex items-center justify-between text-xs">
                    <div className="min-w-0">
                      <span className="font-bold text-slate-800">{area.areaName}</span>
                      <span className="ml-1.5 text-[11px] text-slate-400">· {area.managerName}</span>
                    </div>
                    <span className="font-mono font-bold text-slate-900 tabular-nums shrink-0">
                      {area.sharePct}%
                    </span>
                  </div>
                  <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-slate-100">
                    <div
                      className={cn('h-full rounded-full transition-all duration-500', barColors[idx % barColors.length])}
                      style={{ width: `${area.sharePct}%` }}
                    />
                  </div>
                  <div className="mt-1.5 flex items-center justify-between text-[11px] text-slate-500">
                    <span className="font-mono font-semibold text-slate-700 tabular-nums">
                      {formatCompactLkr(area.revenue)}
                    </span>
                    <span className="tabular-nums">
                      {area.activeDealers} dealers ·{' '}
                      <span className={attainment >= 100 ? 'text-emerald-600 font-semibold' : 'text-amber-600 font-semibold'}>
                        {attainment.toFixed(0)}% target
                      </span>
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        </ExecutiveChartCard>
      </div>

      {/* Row 3: Strategic Insights Trio */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {/* Card A: Payment & Settlement Mix */}
        <ExecutiveChartCard
          title="Payment & Settlement Mix"
          subtitle="Verified collections by payment channel"
          footer={
            <div className="flex items-center justify-between">
              <span>Cheques counted upon bank clearance</span>
              <span className="font-semibold text-emerald-700">100% Verified</span>
            </div>
          }
        >
          <div className="relative h-[185px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={paymentMix.items}
                  dataKey="amount"
                  nameKey="method"
                  cx="50%"
                  cy="50%"
                  innerRadius={56}
                  outerRadius={78}
                  paddingAngle={3}
                >
                  {paymentMix.items.map((item) => (
                    <Cell key={item.method} fill={item.color} stroke="none" />
                  ))}
                </Pie>
                <Tooltip content={<ExecutiveTooltip />} />
              </PieChart>
            </ResponsiveContainer>
            <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
              <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                Collected
              </span>
              <span className="font-mono text-sm font-bold text-slate-900 tabular-nums">
                {formatCompactLkr(paymentMix.total)}
              </span>
            </div>
          </div>

          <div className="mt-3 grid grid-cols-2 gap-2">
            {paymentMix.items.map((item) => (
              <div
                key={item.method}
                className="flex items-center justify-between rounded-lg bg-slate-50/80 px-2.5 py-1.5 text-[11px]"
              >
                <span className="flex items-center gap-1.5 text-slate-600 truncate">
                  <span className="h-2 w-2 rounded-full shrink-0" style={{ backgroundColor: item.color }} />
                  <span className="truncate">{item.method}</span>
                </span>
                <span className="font-mono font-bold text-slate-800 tabular-nums">{item.sharePct}%</span>
              </div>
            ))}
          </div>
        </ExecutiveChartCard>

        {/* Card B: Inventory Health & Capital Allocation */}
        <ExecutiveChartCard
          title="Inventory Health & Capital"
          subtitle={`Main Warehouse · ${inventoryHealth.totalSkuCount} active SKUs`}
          headerRight={
            <button
              type="button"
              onClick={() => navigate('/inventory')}
              className="text-xs font-semibold text-primary hover:underline cursor-pointer"
            >
              Hub →
            </button>
          }
          footer={
            <div className="flex items-center justify-between">
              <span className="text-amber-700 font-semibold">
                {inventoryHealth.lowStockCount} Low-Stock SKUs
              </span>
              <span className="text-rose-700 font-semibold">
                {inventoryHealth.damaged} Damaged ({formatCompactLkr(inventoryHealth.damagedStockValue || 0)})
              </span>
            </div>
          }
        >
          <div className="space-y-4">
            <div className="flex items-baseline justify-between">
              <div>
                <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  Total Stock Valuation
                </div>
                <div className="mt-0.5 font-mono text-2xl font-bold text-slate-900 tabular-nums">
                  {formatCompactLkr(inventoryHealth.totalStockValue || 0)}
                </div>
              </div>
              <div className="h-9 w-9 rounded-xl bg-teal-50 text-teal-700 flex items-center justify-center border border-teal-200/70">
                <Boxes className="h-4 w-4" />
              </div>
            </div>

            {/* 7-Stage Proportional Bar */}
            <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100 flex">
              <div
                className="bg-emerald-500 h-full"
                style={{ width: `${(inventoryHealth.available / totalInventoryActive) * 100}%` }}
                title={`Available: ${inventoryHealth.available}`}
              />
              <div
                className="bg-primary h-full"
                style={{ width: `${(inventoryHealth.reserved / totalInventoryActive) * 100}%` }}
                title={`Reserved: ${inventoryHealth.reserved}`}
              />
              <div
                className="bg-amber-500 h-full"
                style={{ width: `${(inventoryHealth.dispatch / totalInventoryActive) * 100}%` }}
                title={`Dispatch: ${inventoryHealth.dispatch}`}
              />
              <div
                className="bg-teal-500 h-full"
                style={{ width: `${(inventoryHealth.delivered / totalInventoryActive) * 100}%` }}
                title={`Delivered: ${inventoryHealth.delivered}`}
              />
              <div
                className="bg-rose-500 h-full"
                style={{ width: `${(inventoryHealth.damaged / totalInventoryActive) * 100}%` }}
                title={`Damaged: ${inventoryHealth.damaged}`}
              />
            </div>

            {/* 7 Official Stages Compact Grid */}
            <div className="grid grid-cols-2 gap-2 text-xs">
              {[
                { label: 'Available', val: inventoryHealth.available, dot: 'bg-emerald-500' },
                { label: 'Reserved', val: inventoryHealth.reserved, dot: 'bg-primary' },
                { label: 'Dispatch', val: inventoryHealth.dispatch, dot: 'bg-amber-500' },
                { label: 'Delivered', val: inventoryHealth.delivered, dot: 'bg-teal-500' },
                { label: 'Sold (Lifetime)', val: inventoryHealth.sold, dot: 'bg-slate-400' },
                { label: 'Damaged / Scrap', val: `${inventoryHealth.damaged} / ${inventoryHealth.scrapOff}`, dot: 'bg-rose-500' },
              ].map((st) => (
                <div
                  key={st.label}
                  className="flex items-center justify-between rounded-lg border border-slate-100 bg-slate-50/70 px-2.5 py-1.5"
                >
                  <span className="flex items-center gap-1.5 text-[11px] text-slate-600">
                    <span className={cn('h-2 w-2 rounded-full', st.dot)} />
                    {st.label}
                  </span>
                  <span className="font-mono font-bold text-slate-900 tabular-nums">
                    {typeof st.val === 'number' ? st.val.toLocaleString() : st.val}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </ExecutiveChartCard>

        {/* Card C: Order-to-Cash Funnel & AOV */}
        <ExecutiveChartCard
          title="Order-to-Cash & AOV Trend"
          subtitle="Conversion efficiency & average order value"
          footer={
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-1 text-slate-600">
                <ShoppingBag className="h-3.5 w-3.5 text-slate-400" />
                Open POs ({orderToCashFunnel.openPoCount})
              </span>
              <span className="font-mono font-bold text-slate-800 tabular-nums">
                {formatCompactLkr(orderToCashFunnel.openPoCommitment)}
              </span>
            </div>
          }
        >
          <div className="space-y-4">
            <div className="flex items-baseline justify-between">
              <div>
                <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  Average Order Value
                </div>
                <div className="mt-0.5 flex items-baseline gap-2">
                  <span className="font-mono text-2xl font-bold text-slate-900 tabular-nums">
                    {formatCompactLkr(orderToCashFunnel.averageOrderValue)}
                  </span>
                  <span className="inline-flex items-center gap-0.5 rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-700 border border-emerald-200/80">
                    <TrendingUp className="h-3 w-3" />
                    {orderToCashFunnel.aovDelta.value}
                  </span>
                </div>
              </div>
              <Badge variant="outline" className="bg-primary-light text-primary border-primary-border font-mono text-[11px]">
                {orderToCashFunnel.conversionRatePct}% Conv.
              </Badge>
            </div>

            <div className="h-[115px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={orderToCashFunnel.aovTrend} margin={{ top: 4, right: 4, left: -24, bottom: 0 }}>
                  <defs>
                    <linearGradient id="dirAovGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor={palette.primary} stopOpacity={0.28} />
                      <stop offset="95%" stopColor={palette.primary} stopOpacity={0.02} />
                    </linearGradient>
                  </defs>
                  <XAxis dataKey="label" axisLine={false} tickLine={false} tick={{ fill: '#94A3B8', fontSize: 10 }} />
                  <YAxis axisLine={false} tickLine={false} tick={{ fill: '#94A3B8', fontSize: 10 }} tickFormatter={(v) => `${v}k`} />
                  <Tooltip
                    content={
                      <ExecutiveTooltip valueFormatter={(v) => `LKR ${v}k`} />
                    }
                  />
                  <Area
                    type="monotone"
                    dataKey="value"
                    name="AOV"
                    stroke={palette.primary}
                    strokeWidth={2.5}
                    fill="url(#dirAovGrad)"
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>

            <div className="grid grid-cols-4 gap-1.5 text-center">
              {[
                { label: 'Quotes', val: orderToCashFunnel.quotationsCount },
                { label: 'Orders', val: orderToCashFunnel.ordersCount },
                { label: 'Delivered', val: orderToCashFunnel.deliveredCount },
                { label: 'Invoiced', val: orderToCashFunnel.invoicedCount },
              ].map((step) => (
                <div key={step.label} className="rounded-lg bg-slate-50 border border-slate-100 py-1.5 px-1">
                  <div className="font-mono text-xs font-bold text-slate-900 tabular-nums">{step.val}</div>
                  <div className="text-[10px] text-slate-500">{step.label}</div>
                </div>
              ))}
            </div>
          </div>
        </ExecutiveChartCard>
      </div>

      {/* Row 4: Executive Approval Queue (7 cols) + Director Audit Trail (5 cols) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <ExecutiveChartCard
          className="lg:col-span-7"
          contentClassName="p-0"
          title="Executive Approval Queue"
          subtitle="High-authority decisions awaiting Director sign-off"
          headerRight={
            <Button
              size="sm"
              variant="outline"
              onClick={() => navigate('/approvals/my-approvals')}
              className="h-8 text-xs font-semibold rounded-xl"
            >
              Open Approval Desk
            </Button>
          }
        >
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50/90 text-[11px] font-semibold uppercase tracking-wider text-slate-500 border-b border-slate-200/80">
                <tr>
                  <th className="px-5 py-3">Document</th>
                  <th className="px-4 py-3">Counterparty & Context</th>
                  <th className="px-4 py-3 text-right">Amount</th>
                  <th className="px-4 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {executiveApprovalQueue.map((item) => (
                  <tr key={item.id} className="hover:bg-slate-50/70 transition-colors">
                    <td className="px-5 py-3.5">
                      <div className="font-mono font-bold text-slate-900">{item.documentNumber}</div>
                      <div className="mt-0.5 flex items-center gap-1.5">
                        <Badge variant="outline" className="text-[10px] py-0 bg-slate-50 text-slate-600 border-slate-200">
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

        {/* Director-Only Audit Log Trail */}
        <ExecutiveChartCard
          className="lg:col-span-5"
          contentClassName="p-0"
          title="Governance & Audit Trail"
          subtitle="Live system mutations (Director-only access)"
          headerRight={
            <button
              type="button"
              onClick={() => navigate('/approvals/audit-logs')}
              className="text-xs font-semibold text-primary hover:underline inline-flex items-center gap-1 cursor-pointer"
            >
              Full Log <ArrowUpRight className="h-3.5 w-3.5" />
            </button>
          }
        >
          <div className="divide-y divide-slate-100">
            {recentAuditTrail.map((log) => (
              <div key={log.id} className="px-5 py-3.5 flex items-start justify-between gap-3 hover:bg-slate-50/70 transition-colors">
                <div className="flex items-start gap-2.5 min-w-0">
                  <div
                    className={cn(
                      'mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border',
                      log.severity === 'CRITICAL'
                        ? 'bg-rose-50 text-rose-600 border-rose-200'
                        : log.severity === 'WARNING'
                        ? 'bg-amber-50 text-amber-600 border-amber-200'
                        : 'bg-slate-50 text-slate-600 border-slate-200',
                    )}
                  >
                    <FileText className="h-3.5 w-3.5" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-slate-800 truncate">
                      {log.action.replace(/_/g, ' ')}
                    </div>
                    <div className="text-[11px] text-slate-500 truncate">
                      {log.actorName} ({log.actorRole.replace('_', ' ')}) ·{' '}
                      <span className="font-mono text-slate-700">{log.entityRef}</span>
                    </div>
                  </div>
                </div>
                <span className="text-[10.5px] text-slate-400 whitespace-nowrap shrink-0">
                  {log.timestamp}
                </span>
              </div>
            ))}
          </div>
        </ExecutiveChartCard>
      </div>
    </div>
  );
}
