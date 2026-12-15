import { Link, useNavigate } from 'react-router-dom';
import { Badge } from '../../components/ui/badge';
import { Button } from '../../components/ui/button';
import { formatCurrency } from '../../utils/formatters';
import {
  Package,
  FileCheck2,
  AlertCircle,
  DollarSign,
  Boxes,
  Receipt,
  Truck,
  ShieldAlert,
  ArrowRight,
  CheckSquare,
} from 'lucide-react';
import { useInventoryDashboard } from '../../api/dashboards/dashboards.hooks';
import { useStockValuation } from '../../api/inventory/inventory.hooks';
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

export function StockManagerDashboard() {
  const navigate = useNavigate();

  const { data: dashboard, isPending, isError, error, isFetching, refetch } = useInventoryDashboard();
  const valuationQuery = useStockValuation({ page: 1, pageSize: 1 });
  const valuationSummary = valuationQuery.data?.summary;

  if (isPending && !dashboard) {
    return <DashboardLoadingSkeleton />;
  }

  if (isError || !dashboard) {
    return (
      <DashboardErrorState
        error={error}
        onRetry={() => void refetch()}
        title="Unable to load Stock Manager Dashboard"
      />
    );
  }

  const {
    stages,
    kpis,
    pendingGrnVerifications = [],
    pendingDeliveryDecisions = [],
    damagedStockWatch = [],
  } = dashboard;

  return (
    <div className="space-y-4">
      {/* Compact Header */}
      <ExecutiveHeader
        roleBadge="Stock Manager · Main Warehouse"
        title="Inventory Control & Approvals"
        onRefresh={() => void refetch()}
        isRefreshing={isFetching}
        rightSlot={
          <Button
            size="sm"
            onClick={() => navigate('/approvals/my-approvals')}
            className="h-8 rounded-xl bg-primary hover:bg-primary-hover text-primary-foreground text-xs font-semibold gap-1.5"
          >
            <CheckSquare className="h-3.5 w-3.5" />
            <span>My Approvals ({(kpis.grnsPendingVerificationCount ?? 0) + (kpis.dnRejectionsOrCancellationsCount ?? 0)})</span>
          </Button>
        }
      />

      {/* 4 Modern KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3.5">
        <ModernKpiCard
          title="Available Stock"
          subtitle={`${kpis.activeSkusCount} active SKUs · ${kpis.reservedUnits.toLocaleString()} reserved`}
          value={kpis.availableUnits.toLocaleString()}
          valueSuffix="units"
          icon={Package}
          theme="indigo"
          sparklineVariant="area"
          sparklineData={[
            stages.available,
            stages.reserved,
            stages.dispatch,
            stages.delivered,
            stages.sold,
          ]}
          secondaryCaption="Main Warehouse good stock"
          infoTooltip="Total physical units currently available for sale or allocation in the Main Warehouse."
          onClick={() => navigate('/inventory')}
        />

        <ModernKpiCard
          title="GRNs for Verification"
          subtitle="Awaiting Stock Manager sign-off"
          value={String(kpis.grnsPendingVerificationCount ?? 0)}
          valueSuffix="pending"
          icon={FileCheck2}
          theme="amber"
          sparklineVariant="bars"
          sparklineData={pendingGrnVerifications.map((grn) => grn.totalUnits)}
          trend={{
            text:
              (kpis.grnsPendingVerificationCount ?? 0) > 0
                ? 'Review in My Approvals'
                : 'Queue clear',
            direction: (kpis.grnsPendingVerificationCount ?? 0) > 0 ? 'up' : 'neutral',
            tone: (kpis.grnsPendingVerificationCount ?? 0) > 0 ? 'warning' : 'positive',
          }}
          infoTooltip="Submitted Goods Received Notes waiting for Stock Manager verification."
          onClick={() => navigate('/approvals/my-approvals')}
        />

        <ModernKpiCard
          title="Delivery Rejections & Cancels"
          subtitle="Awaiting Stock Manager decision"
          value={String(kpis.dnRejectionsOrCancellationsCount ?? 0)}
          valueSuffix="requests"
          icon={AlertCircle}
          theme="coral"
          sparklineVariant="softArea"
          sparklineData={pendingDeliveryDecisions.map((dn) => dn.affectedUnits)}
          trend={{
            text:
              (kpis.dnRejectionsOrCancellationsCount ?? 0) > 0
                ? 'Requires stock review'
                : 'No open requests',
            direction: (kpis.dnRejectionsOrCancellationsCount ?? 0) > 0 ? 'up' : 'neutral',
            tone: (kpis.dnRejectionsOrCancellationsCount ?? 0) > 0 ? 'negative' : 'positive',
          }}
          infoTooltip="Customer delivery rejections and delivery note cancellations awaiting Stock Manager confirmation."
          onClick={() => navigate('/approvals/my-approvals')}
        />

        <ModernKpiCard
          title="Damaged Stock Valuation"
          subtitle={`${(kpis.damagedUnitsCount ?? 0).toLocaleString()} units in Quarantine`}
          valuePrefix="LKR"
          value={formatFullLkrAmount(kpis.damagedStockValuation ?? 0)}
          icon={DollarSign}
          theme="rose"
          sparklineVariant="dottedArea"
          sparklineData={damagedStockWatch.map((item) => item.estimatedValue)}
          secondaryCaption={`${damagedStockWatch.length} product line${damagedStockWatch.length === 1 ? '' : 's'} tracked`}
          infoTooltip={`Estimated value (${formatCurrency(kpis.damagedStockValuation ?? 0)}) of damaged units awaiting recovery, scrap-off, or supplier return.`}
          onClick={() => navigate('/inventory/damaged-stock')}
        />
      </div>

      {/* 7 Official Stock Summary Stages Strip (per AGENTS.md) */}
      <ExecutiveChartCard
        icon={Boxes}
        iconTone="teal"
        title="7-Stage Stock Summary"
        subtitle="Main Warehouse live balances"
        contentClassName="p-3.5"
        headerRight={
          <div className="text-right">
            <span className="font-mono text-xs font-bold text-slate-800 tabular-nums">
              Good stock value: {valuationSummary?.goodInHouseStockValue != null ? formatCurrency(Number(valuationSummary.goodInHouseStockValue)) : '—'}
            </span>
            {Boolean(valuationSummary?.incompleteBatchCount) && (
              <p className="text-[10px] text-amber-700">Excludes {valuationSummary?.incompleteBatchCount} unpriced batch(es)</p>
            )}
          </div>
        }
      >
        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2">
          {[
            { label: 'Available', val: stages.available, color: 'text-emerald-700 bg-emerald-50/80 border-emerald-200/80' },
            { label: 'Reserved', val: stages.reserved, color: 'text-primary bg-primary-light/80 border-primary-border/80' },
            { label: 'Dispatch', val: stages.dispatch, color: 'text-amber-800 bg-amber-50/80 border-amber-200/80' },
            { label: 'Delivered', val: stages.delivered, color: 'text-teal-700 bg-teal-50/80 border-teal-200/80' },
            { label: 'Sold', val: stages.sold, color: 'text-slate-700 bg-slate-100/80 border-slate-200/80' },
            { label: 'Damaged', val: stages.damaged, color: 'text-rose-700 bg-rose-50/80 border-rose-200/80' },
            { label: 'Scrap Off', val: stages.scrapOff, color: 'text-slate-600 bg-slate-50 border-slate-200/80' },
          ].map((st) => (
            <div key={st.label} className={`rounded-xl border px-2.5 py-2 text-center ${st.color}`}>
              <div className="text-[10px] font-semibold uppercase tracking-wide opacity-80">{st.label}</div>
              <div className="mt-0.5 font-mono text-sm font-extrabold tabular-nums">
                {st.val.toLocaleString()}
              </div>
            </div>
          ))}
        </div>
      </ExecutiveChartCard>

      {/* Operational Workspaces (4 Authorized Modules) */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {[
          { to: '/inventory', title: 'Inventory Hub', desc: 'Stock balance & batches', icon: Boxes, cls: 'bg-gradient-to-br from-[#7B8CFF] via-[#6366F1] to-[#4F46E5] text-white' },
          { to: '/inventory/grn', title: 'Goods Received Notes', desc: 'PO intake & barcodes', icon: Receipt, cls: 'bg-gradient-to-br from-[#34D399] via-[#10B981] to-[#059669] text-white' },
          { to: '/inventory/delivery-notes', title: 'Delivery Notes', desc: 'Dispatch & rejections', icon: Truck, cls: 'bg-gradient-to-br from-[#FBBF49] via-[#E59E28] to-[#C97A12] text-white' },
          { to: '/inventory/damaged-stock', title: 'Damaged Stock & RMA', desc: 'Recover, scrap or RMA', icon: ShieldAlert, cls: 'bg-gradient-to-br from-[#FF6AB0] via-[#F2468E] to-[#DC2B74] text-white' },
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

      {/* Actionable Manager Queues */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* GRNs Awaiting Verification */}
        <ExecutiveChartCard
          className="lg:col-span-6"
          contentClassName="p-0"
          icon={FileCheck2}
          iconTone="amber"
          title="GRNs Awaiting Verification"
          headerRight={
            <Button variant="ghost" size="sm" onClick={() => navigate('/approvals/my-approvals')} className="h-7 px-2 text-xs text-primary">
              Verify Queue →
            </Button>
          }
        >
          <div className="divide-y divide-slate-100">
            {pendingGrnVerifications.map((grn) => (
              <div
                key={grn.id}
                onClick={() => navigate('/approvals/my-approvals')}
                className="px-4 py-2.5 flex items-center justify-between gap-3 hover:bg-slate-50/70 cursor-pointer text-xs"
              >
                <div className="min-w-0">
                  <div className="font-mono font-bold text-slate-900">
                    {grn.grnNumber} <span className="text-slate-400 font-normal">({grn.poNumber})</span>
                  </div>
                  <div className="text-[11px] text-slate-500 truncate">
                    {grn.supplierName} · Received by {grn.receivedByName}
                  </div>
                </div>
                <div className="text-right shrink-0">
                  <div className="font-mono font-bold text-slate-900 tabular-nums">{grn.totalUnits} units</div>
                  <div className="text-[10.5px] text-slate-400">{grn.receivedDate}</div>
                </div>
              </div>
            ))}
          </div>
        </ExecutiveChartCard>

        {/* DN Rejections/Cancellations + Damaged Stock Watch */}
        <div className="lg:col-span-6 space-y-4">
          <ExecutiveChartCard
            contentClassName="p-0"
            icon={AlertCircle}
            iconTone="rose"
            title="Delivery Rejections & Cancellations"
            headerRight={
              <Badge variant="outline" className="bg-rose-50 text-rose-700 border-rose-200 font-mono text-[10px]">
                {pendingDeliveryDecisions.length} Pending
              </Badge>
            }
          >
            <div className="divide-y divide-slate-100">
              {pendingDeliveryDecisions.map((dn) => (
                <div
                  key={dn.id}
                  onClick={() => navigate('/approvals/my-approvals')}
                  className="px-4 py-2.5 flex items-center justify-between gap-3 hover:bg-slate-50/70 cursor-pointer text-xs"
                >
                  <div className="min-w-0">
                    <div className="font-mono font-bold text-slate-900">
                      {dn.dnNumber} <span className="text-slate-400 font-normal">· {dn.orderNumber}</span>
                    </div>
                    <div className="text-[11px] text-slate-500 truncate">
                      {dn.customerName} · {dn.affectedUnits} units ({dn.submittedAt})
                    </div>
                  </div>
                  <Badge variant="outline" className="bg-rose-50 text-rose-700 border-rose-200 text-[10px] shrink-0">
                    {dn.status.replace(/_/g, ' ')}
                  </Badge>
                </div>
              ))}
            </div>
          </ExecutiveChartCard>

          <ExecutiveChartCard
            contentClassName="p-0"
            icon={ShieldAlert}
            iconTone="rose"
            title="Damaged Stock Watch"
            headerRight={
              <Button variant="ghost" size="sm" onClick={() => navigate('/inventory/damaged-stock')} className="h-7 px-2 text-xs text-rose-700">
                Manage →
              </Button>
            }
          >
            <div className="divide-y divide-slate-100">
              {damagedStockWatch.map((item) => (
                <div
                  key={item.productId}
                  onClick={() => navigate('/inventory/damaged-stock')}
                  className="px-4 py-2 flex items-center justify-between gap-3 hover:bg-slate-50/70 cursor-pointer text-xs"
                >
                  <div className="min-w-0">
                    <div className="font-semibold text-slate-800 truncate">{item.name}</div>
                    <div className="font-mono text-[10.5px] text-slate-400">{item.sku}</div>
                  </div>
                  <div className="text-right font-mono tabular-nums shrink-0">
                    <div className="font-bold text-rose-700">{item.damagedQuantity} damaged</div>
                    <div className="text-[10.5px] text-slate-500">{formatCurrency(item.estimatedValue)}</div>
                  </div>
                </div>
              ))}
            </div>
          </ExecutiveChartCard>
        </div>
      </div>
    </div>
  );
}
