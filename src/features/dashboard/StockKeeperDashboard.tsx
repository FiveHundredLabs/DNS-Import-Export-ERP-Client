import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../../hooks/useAuth';
import { Card, CardContent, CardHeader, CardTitle } from '../../components/ui/card';
import { Badge } from '../../components/ui/badge';
import { Button } from '../../components/ui/button';
import {
  Package,
  Clock,
  ShoppingCart,
  Truck,
  Boxes,
  Receipt,
  ArrowRight,
  PlusCircle,
  AlertTriangle,
} from 'lucide-react';
import { useInventoryDashboard } from '../../api/dashboards/dashboards.hooks';
import {
  DashboardErrorState,
  DashboardLoadingSkeleton,
} from './components/executive/DashboardStateViews';
import { ModernKpiCard } from './components/executive/ModernKpiCard';

export function StockKeeperDashboard() {
  const { currentUser } = useAuth();
  const navigate = useNavigate();

  const { data: dashboard, isPending, isError, error, refetch } = useInventoryDashboard();

  if (isPending && !dashboard) {
    return <DashboardLoadingSkeleton />;
  }

  if (isError || !dashboard) {
    return (
      <DashboardErrorState
        error={error}
        onRetry={() => void refetch()}
        title="Unable to load Stock Keeper Dashboard"
      />
    );
  }

  const { kpis, eligibleOrdersToDispatch = [], keeperGrns = [], lowStockWatch } = dashboard;

  return (
    <div className="space-y-6">
      {/* Header — Strictly Operational Warehouse Floor View (No Valuation / No Damaged Recovery) */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3.5">
          <div className="h-11 w-11 rounded-xl bg-white border border-slate-200 p-1 shadow-2xs flex items-center justify-center overflow-hidden shrink-0 hidden sm:flex">
            <img src="/logo.png" alt="DNS Logo" className="h-full w-full object-contain" />
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h1 className="text-2xl font-bold tracking-tight text-slate-900">
                Warehouse Floor Operations
              </h1>
              <Badge variant="outline" className="bg-white text-slate-600 font-mono text-[11px]">
                Main Warehouse
              </Badge>
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              Authenticated as <span className="font-semibold text-slate-700">{currentUser?.name}</span> · GRN intake, barcode generation, order picking &amp; delivery notes
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <Button
            size="sm"
            variant="outline"
            onClick={() => navigate('/inventory/delivery-notes/new')}
            className="h-9 rounded-xl text-xs font-semibold gap-1.5"
          >
            <Truck className="h-4 w-4 text-amber-600" />
            <span>New Delivery Note</span>
          </Button>
          <Button
            size="sm"
            onClick={() => navigate('/inventory/grn/new')}
            className="h-9 rounded-xl bg-primary hover:bg-primary-hover text-primary-foreground text-xs font-semibold gap-1.5"
          >
            <PlusCircle className="h-4 w-4" />
            <span>New GRN</span>
          </Button>
        </div>
      </div>

      {/* 4 Modern Operational KPI Cards — Physical Unit & Document Counts Only */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        <ModernKpiCard
          title="Available Stock"
          subtitle={`${kpis.activeSkusCount} active SKUs · ${kpis.reservedUnits.toLocaleString()} reserved`}
          value={kpis.availableUnits.toLocaleString()}
          valueSuffix="units"
          icon={Package}
          theme="indigo"
          sparklineVariant="area"
          sparklineData={lowStockWatch.map((item) => item.availableQuantity)}
          secondaryCaption="Main Warehouse floor balance"
          infoTooltip="Physical good stock units currently available in the Main Warehouse for picking and dispatch."
          onClick={() => navigate('/inventory')}
        />

        <ModernKpiCard
          title="Draft & Rejected GRNs"
          subtitle="Awaiting submission or revision"
          value={String(kpis.draftOrRejectedGrnsCount ?? 0)}
          valueSuffix="GRNs"
          icon={Clock}
          theme="amber"
          sparklineVariant="bars"
          sparklineData={keeperGrns.map((grn) => grn.itemsCount)}
          trend={{
            text:
              (kpis.draftOrRejectedGrnsCount ?? 0) > 0
                ? 'Needs warehouse action'
                : 'All GRNs submitted',
            direction: (kpis.draftOrRejectedGrnsCount ?? 0) > 0 ? 'up' : 'neutral',
            tone: (kpis.draftOrRejectedGrnsCount ?? 0) > 0 ? 'warning' : 'positive',
          }}
          infoTooltip="Draft or rejected Goods Received Notes requiring Stock Keeper completion or correction."
          onClick={() => navigate('/inventory/grn')}
        />

        <ModernKpiCard
          title="Orders Ready to Dispatch"
          subtitle="Approved & eligible for picking"
          value={String(kpis.ordersReadyToDispatchCount ?? 0)}
          valueSuffix="orders"
          icon={ShoppingCart}
          theme="coral"
          sparklineVariant="softArea"
          sparklineData={eligibleOrdersToDispatch.map((order) => order.remainingUnits)}
          trend={{
            text:
              (kpis.ordersReadyToDispatchCount ?? 0) > 0
                ? 'Ready for barcode scanning'
                : 'No pending picks',
            direction: (kpis.ordersReadyToDispatchCount ?? 0) > 0 ? 'up' : 'neutral',
            tone: (kpis.ordersReadyToDispatchCount ?? 0) > 0 ? 'warning' : 'positive',
          }}
          infoTooltip="Approved Sales Orders with reserved quantities ready to scan and dispatch via Delivery Notes."
          onClick={() => navigate('/inventory/delivery-notes/new')}
        />

        <ModernKpiCard
          title="In-Transit Deliveries"
          subtitle="Dispatched · awaiting confirmation"
          value={String(kpis.inTransitDeliveryNotesCount ?? 0)}
          valueSuffix="notes"
          icon={Truck}
          theme="teal"
          sparklineVariant="dottedArea"
          sparklineData={[
            kpis.availableUnits > 0 ? 1 : 0,
            kpis.ordersReadyToDispatchCount ?? 0,
            kpis.inTransitDeliveryNotesCount ?? 0,
            kpis.draftOrRejectedGrnsCount ?? 0,
          ]}
          secondaryCaption="Active delivery notes"
          infoTooltip="Dispatched Delivery Notes currently out with drivers awaiting customer delivery confirmation."
          onClick={() => navigate('/inventory/delivery-notes')}
        />
      </div>

      {/* Preserved 3 Operational Workspaces */}
      <div className="space-y-3">
        <h2 className="text-xs font-bold text-slate-700 uppercase tracking-wider">
          Operational Workspaces
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <Link
            to="/inventory"
            className="flex items-center justify-between p-3.5 rounded-xl border border-slate-200 bg-white hover:border-primary hover:shadow-xs transition-all group"
          >
            <div className="flex items-center gap-3">
              <div className="p-2.5 rounded-lg bg-primary-light text-primary group-hover:bg-primary group-hover:text-white transition-colors">
                <Boxes className="h-5 w-5" />
              </div>
              <div>
                <h3 className="font-semibold text-xs text-slate-900">Inventory Hub</h3>
                <p className="text-[11px] text-slate-500">Stock balance &amp; physical units</p>
              </div>
            </div>
            <ArrowRight className="h-4 w-4 text-slate-400 group-hover:text-primary" />
          </Link>

          <Link
            to="/inventory/grn"
            className="flex items-center justify-between p-3.5 rounded-xl border border-slate-200 bg-white hover:border-primary hover:shadow-xs transition-all group"
          >
            <div className="flex items-center gap-3">
              <div className="p-2.5 rounded-lg bg-emerald-50 text-emerald-600 group-hover:bg-emerald-600 group-hover:text-white transition-colors">
                <Receipt className="h-5 w-5" />
              </div>
              <div>
                <h3 className="font-semibold text-xs text-slate-900">Goods Received Notes</h3>
                <p className="text-[11px] text-slate-500">PO intake &amp; barcode stickers</p>
              </div>
            </div>
            <ArrowRight className="h-4 w-4 text-slate-400 group-hover:text-emerald-600" />
          </Link>

          <Link
            to="/inventory/delivery-notes"
            className="flex items-center justify-between p-3.5 rounded-xl border border-slate-200 bg-white hover:border-primary hover:shadow-xs transition-all group"
          >
            <div className="flex items-center gap-3">
              <div className="p-2.5 rounded-lg bg-amber-50 text-amber-600 group-hover:bg-amber-600 group-hover:text-white transition-colors">
                <Truck className="h-5 w-5" />
              </div>
              <div>
                <h3 className="font-semibold text-xs text-slate-900">Delivery Notes</h3>
                <p className="text-[11px] text-slate-500">Barcode scan &amp; dispatch orders</p>
              </div>
            </div>
            <ArrowRight className="h-4 w-4 text-slate-400 group-hover:text-amber-600" />
          </Link>
        </div>
      </div>

      {/* Operational Queues */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Orders Ready to Pick / Dispatch */}
        <Card className="lg:col-span-6 border-slate-200 shadow-xs overflow-hidden">
          <CardHeader className="p-4 border-b border-slate-100 flex flex-row items-center justify-between">
            <CardTitle className="text-sm font-bold text-slate-900">
              Priority Orders Ready for Dispatch
            </CardTitle>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => navigate('/inventory/delivery-notes/new')}
              className="text-xs text-primary"
            >
              Create DN →
            </Button>
          </CardHeader>
          <CardContent className="p-0 divide-y divide-slate-100">
            {eligibleOrdersToDispatch.map((ord) => (
              <div
                key={ord.id}
                onClick={() => navigate('/inventory/delivery-notes/new')}
                className="px-4 py-3 flex items-center justify-between gap-3 hover:bg-slate-50/70 transition-colors cursor-pointer text-xs"
              >
                <div className="min-w-0">
                  <div className="font-mono font-bold text-primary">{ord.orderNumber}</div>
                  <div className="font-semibold text-slate-800 truncate">{ord.customerName}</div>
                </div>
                <div className="text-right shrink-0">
                  <div className="font-mono font-bold text-slate-900 tabular-nums">
                    {ord.remainingUnits} units
                  </div>
                  <div className="text-[10.5px] text-slate-500">
                    Due {ord.scheduledDeliveryDate || 'ASAP'}
                  </div>
                </div>
              </div>
            ))}
          </CardContent>
        </Card>

        {/* Recent GRNs & Low-Stock Watch */}
        <div className="lg:col-span-6 space-y-5">
          <Card className="border-slate-200 shadow-xs overflow-hidden">
            <CardHeader className="p-4 border-b border-slate-100 flex flex-row items-center justify-between">
              <CardTitle className="text-sm font-bold text-slate-900">Recent Intake GRNs</CardTitle>
              <Button variant="ghost" size="sm" onClick={() => navigate('/inventory/grn')} className="text-xs text-primary">
                All GRNs →
              </Button>
            </CardHeader>
            <CardContent className="p-0 divide-y divide-slate-100">
              {keeperGrns.map((grn) => (
                <div
                  key={grn.id}
                  onClick={() => navigate('/inventory/grn')}
                  className="px-4 py-3 flex items-center justify-between gap-3 hover:bg-slate-50/70 cursor-pointer text-xs"
                >
                  <div className="min-w-0">
                    <div className="font-mono font-bold text-slate-900">
                      {grn.grnNumber} <span className="text-slate-400 font-normal">({grn.poNumber})</span>
                    </div>
                    <div className="text-[11px] text-slate-500 truncate">
                      {grn.supplierName} · {grn.itemsCount} SKU lines
                    </div>
                  </div>
                  <Badge
                    variant="outline"
                    className={
                      grn.status === 'STOCK_MANAGER_REJECTED'
                        ? 'bg-rose-50 text-rose-700 border-rose-200 text-[10px]'
                        : grn.status === 'DRAFT'
                        ? 'bg-amber-50 text-amber-800 border-amber-200 text-[10px]'
                        : 'bg-slate-50 text-slate-700 border-slate-200 text-[10px]'
                    }
                  >
                    {grn.status.replace(/_/g, ' ')}
                  </Badge>
                </div>
              ))}
            </CardContent>
          </Card>

          <Card className="border-slate-200 shadow-xs overflow-hidden">
            <CardHeader className="p-4 border-b border-slate-100 flex flex-row items-center justify-between">
              <CardTitle className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
                <AlertTriangle className="h-4 w-4 text-amber-600" />
                Low Stock Watch (Units Only)
              </CardTitle>
              <Badge variant="outline" className="bg-amber-50 text-amber-800 border-amber-200 text-[10px]">
                ≤ 5 Available
              </Badge>
            </CardHeader>
            <CardContent className="p-0 divide-y divide-slate-100">
              {lowStockWatch.map((item) => (
                <div key={item.productId} className="px-4 py-2.5 flex items-center justify-between gap-3 text-xs">
                  <div className="min-w-0">
                    <div className="font-semibold text-slate-800 truncate">{item.name}</div>
                    <div className="font-mono text-[10.5px] text-slate-400">{item.sku}</div>
                  </div>
                  <div className="text-right font-mono tabular-nums shrink-0">
                    <span className="font-bold text-rose-600">{item.availableQuantity} avail</span>
                    <span className="text-[10.5px] text-slate-400 block">{item.reservedQuantity} reserved</span>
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
