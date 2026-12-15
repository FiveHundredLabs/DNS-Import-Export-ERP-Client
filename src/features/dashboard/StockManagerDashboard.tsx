import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../../hooks/useAuth';
import { Card, CardContent, CardHeader, CardTitle } from '../../components/ui/card';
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
import {
  formatFullLkrAmount,
  ModernKpiCard,
} from './components/executive/ModernKpiCard';

export function StockManagerDashboard() {
  const { currentUser } = useAuth();
  const navigate = useNavigate();

  const { data: dashboard, isPending, isError, error, refetch } = useInventoryDashboard();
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
                Inventory Control &amp; Approvals
              </h1>
              <Badge variant="outline" className="bg-white text-slate-600 font-mono text-[11px]">
                Main Warehouse
              </Badge>
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              Authenticated as <span className="font-semibold text-slate-700">{currentUser?.name}</span> · 7-stage stock governance, GRN verification, delivery rejections &amp; damaged stock recovery
            </p>
          </div>
        </div>

        <Button
          size="sm"
          onClick={() => navigate('/approvals/my-approvals')}
          className="h-9 rounded-xl bg-primary hover:bg-primary-hover text-primary-foreground text-xs font-semibold gap-1.5 self-start sm:self-auto"
        >
          <CheckSquare className="h-4 w-4" />
          <span>My Approvals ({(kpis.grnsPendingVerificationCount ?? 0) + (kpis.dnRejectionsOrCancellationsCount ?? 0)})</span>
        </Button>
      </div>

      {/* 4 Modern KPI Cards (Fixed Authorized Routes — /approvals/my-approvals & /inventory/damaged-stock) */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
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
      <Card className="border-slate-200 shadow-xs">
        <CardHeader className="py-3 px-4 border-b border-slate-100 flex flex-row items-center justify-between">
          <CardTitle className="text-xs font-bold uppercase tracking-wider text-slate-700">
            7-Stage Stock Summary (Main Warehouse)
          </CardTitle>
          <div className="text-right">
            <span className="font-mono text-xs font-bold text-slate-700 tabular-nums">Good in-house stock value: {valuationSummary?.goodInHouseStockValue != null ? formatCurrency(Number(valuationSummary.goodInHouseStockValue)) : '—'}</span>
            {Boolean(valuationSummary?.incompleteBatchCount) && <p className="text-[10px] text-amber-700">Excludes {valuationSummary?.incompleteBatchCount} unpriced batch(es)</p>}
          </div>
        </CardHeader>
        <CardContent className="p-4">
          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2.5">
            {[
              { label: 'Available', val: stages.available, color: 'text-emerald-700 bg-emerald-50 border-emerald-200' },
              { label: 'Reserved', val: stages.reserved, color: 'text-primary bg-primary-light border-primary-border' },
              { label: 'Dispatch', val: stages.dispatch, color: 'text-amber-800 bg-amber-50 border-amber-200' },
              { label: 'Delivered', val: stages.delivered, color: 'text-teal-700 bg-teal-50 border-teal-200' },
              { label: 'Sold', val: stages.sold, color: 'text-slate-700 bg-slate-100 border-slate-200' },
              { label: 'Damaged', val: stages.damaged, color: 'text-rose-700 bg-rose-50 border-rose-200' },
              { label: 'Scrap Off', val: stages.scrapOff, color: 'text-slate-600 bg-slate-50 border-slate-200' },
            ].map((st) => (
              <div key={st.label} className={`rounded-xl border px-3 py-2.5 text-center ${st.color}`}>
                <div className="text-[10.5px] font-semibold uppercase tracking-wide opacity-80">{st.label}</div>
                <div className="mt-1 font-mono text-base font-extrabold tabular-nums">
                  {st.val.toLocaleString()}
                </div>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>

      {/* Operational Workspaces (4 Authorized Modules) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        {[
          { to: '/inventory', title: 'Inventory Hub', desc: 'Stock balance & batches', icon: Boxes, cls: 'bg-primary-light text-primary' },
          { to: '/inventory/grn', title: 'Goods Received Notes', desc: 'Verify PO intake & barcodes', icon: Receipt, cls: 'bg-emerald-50 text-emerald-600' },
          { to: '/inventory/delivery-notes', title: 'Delivery Notes', desc: 'Dispatch & rejection review', icon: Truck, cls: 'bg-amber-50 text-amber-600' },
          { to: '/inventory/damaged-stock', title: 'Damaged Stock & RMA', desc: 'Recover, scrap off or RMA', icon: ShieldAlert, cls: 'bg-rose-50 text-rose-600' },
        ].map((item) => {
          const Icon = item.icon;
          return (
            <Link
              key={item.to}
              to={item.to}
              className="flex items-center justify-between p-3.5 rounded-xl border border-slate-200 bg-white hover:border-primary hover:shadow-xs transition-all group"
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className={`p-2.5 rounded-lg shrink-0 ${item.cls}`}>
                  <Icon className="h-5 w-5" />
                </div>
                <div className="min-w-0">
                  <h3 className="font-semibold text-xs text-slate-900 truncate">{item.title}</h3>
                  <p className="text-[11px] text-slate-500 truncate">{item.desc}</p>
                </div>
              </div>
              <ArrowRight className="h-4 w-4 text-slate-400 group-hover:text-primary shrink-0" />
            </Link>
          );
        })}
      </div>

      {/* Actionable Manager Queues */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* GRNs Awaiting Verification */}
        <Card className="lg:col-span-6 border-slate-200 shadow-xs overflow-hidden">
          <CardHeader className="p-4 border-b border-slate-100 flex flex-row items-center justify-between">
            <CardTitle className="text-sm font-bold text-slate-900">
              GRNs Awaiting Verification
            </CardTitle>
            <Button variant="ghost" size="sm" onClick={() => navigate('/approvals/my-approvals')} className="text-xs text-primary">
              Verify Queue →
            </Button>
          </CardHeader>
          <CardContent className="p-0 divide-y divide-slate-100">
            {pendingGrnVerifications.map((grn) => (
              <div
                key={grn.id}
                onClick={() => navigate('/approvals/my-approvals')}
                className="px-4 py-3 flex items-center justify-between gap-3 hover:bg-slate-50/70 cursor-pointer text-xs"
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
          </CardContent>
        </Card>

        {/* DN Rejections/Cancellations + Damaged Stock Watch */}
        <div className="lg:col-span-6 space-y-5">
          <Card className="border-slate-200 shadow-xs overflow-hidden">
            <CardHeader className="p-4 border-b border-slate-100 flex flex-row items-center justify-between">
              <CardTitle className="text-sm font-bold text-slate-900">
                Delivery Rejections &amp; Cancellations
              </CardTitle>
              <Badge variant="outline" className="bg-rose-50 text-rose-700 border-rose-200 font-mono text-[10px]">
                {pendingDeliveryDecisions.length} Pending
              </Badge>
            </CardHeader>
            <CardContent className="p-0 divide-y divide-slate-100">
              {pendingDeliveryDecisions.map((dn) => (
                <div
                  key={dn.id}
                  onClick={() => navigate('/approvals/my-approvals')}
                  className="px-4 py-3 flex items-center justify-between gap-3 hover:bg-slate-50/70 cursor-pointer text-xs"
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
            </CardContent>
          </Card>

          <Card className="border-slate-200 shadow-xs overflow-hidden">
            <CardHeader className="p-4 border-b border-slate-100 flex flex-row items-center justify-between">
              <CardTitle className="text-sm font-bold text-slate-900">
                Damaged Stock Watch (Valuation)
              </CardTitle>
              <Button variant="ghost" size="sm" onClick={() => navigate('/inventory/damaged-stock')} className="text-xs text-rose-700">
                Manage →
              </Button>
            </CardHeader>
            <CardContent className="p-0 divide-y divide-slate-100">
              {damagedStockWatch.map((item) => (
                <div
                  key={item.productId}
                  onClick={() => navigate('/inventory/damaged-stock')}
                  className="px-4 py-2.5 flex items-center justify-between gap-3 hover:bg-slate-50/70 cursor-pointer text-xs"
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
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
