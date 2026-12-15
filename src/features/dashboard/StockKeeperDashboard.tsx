import { Link, useNavigate } from 'react-router-dom';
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
import { ExecutiveHeader } from './components/executive/ExecutiveHeader';
import { ExecutiveChartCard } from './components/executive/ExecutiveChartCard';
import { ModernKpiCard } from './components/executive/ModernKpiCard';

export function StockKeeperDashboard() {
  const navigate = useNavigate();

  const { data: dashboard, isPending, isError, error, isFetching, refetch } = useInventoryDashboard();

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
    <div className="space-y-4">
      {/* Compact Warehouse Floor Header */}
      <ExecutiveHeader
        roleBadge="Stock Keeper · Main Warehouse"
        title="Warehouse Floor Operations"
        onRefresh={() => void refetch()}
        isRefreshing={isFetching}
        rightSlot={
          <div className="flex items-center gap-1.5 flex-wrap">
            <Button
              size="sm"
              variant="outline"
              onClick={() => navigate('/inventory/delivery-notes/new')}
              className="h-8 rounded-xl text-xs font-semibold gap-1.5"
            >
              <Truck className="h-3.5 w-3.5 text-amber-600" />
              <span>New Delivery Note</span>
            </Button>
            <Button
              size="sm"
              onClick={() => navigate('/inventory/grn/new')}
              className="h-8 rounded-xl bg-primary hover:bg-primary-hover text-primary-foreground text-xs font-semibold gap-1.5"
            >
              <PlusCircle className="h-3.5 w-3.5" />
              <span>New GRN</span>
            </Button>
          </div>
        }
      />

      {/* 4 Modern Operational KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3.5">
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

      {/* Compact Operational Workspaces */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        {[
          { to: '/inventory', title: 'Inventory Hub', desc: 'Stock balance & physical units', icon: Boxes, cls: 'bg-gradient-to-br from-[#7B8CFF] via-[#6366F1] to-[#4F46E5] text-white' },
          { to: '/inventory/grn', title: 'Goods Received Notes', desc: 'PO intake & barcode stickers', icon: Receipt, cls: 'bg-gradient-to-br from-[#34D399] via-[#10B981] to-[#059669] text-white' },
          { to: '/inventory/delivery-notes', title: 'Delivery Notes', desc: 'Barcode scan & dispatch orders', icon: Truck, cls: 'bg-gradient-to-br from-[#FBBF49] via-[#E59E28] to-[#C97A12] text-white' },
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

      {/* Operational Queues */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Orders Ready to Pick / Dispatch */}
        <ExecutiveChartCard
          className="lg:col-span-6"
          contentClassName="p-0"
          icon={ShoppingCart}
          iconTone="indigo"
          title="Priority Orders Ready for Dispatch"
          headerRight={
            <Button
              variant="ghost"
              size="sm"
              onClick={() => navigate('/inventory/delivery-notes/new')}
              className="h-7 px-2 text-xs text-primary"
            >
              Create DN →
            </Button>
          }
        >
          <div className="divide-y divide-slate-100">
            {eligibleOrdersToDispatch.map((ord) => (
              <div
                key={ord.id}
                onClick={() => navigate('/inventory/delivery-notes/new')}
                className="px-4 py-2.5 flex items-center justify-between gap-3 hover:bg-slate-50/70 transition-colors cursor-pointer text-xs"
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
          </div>
        </ExecutiveChartCard>

        {/* Recent GRNs & Low-Stock Watch */}
        <div className="lg:col-span-6 space-y-4">
          <ExecutiveChartCard
            contentClassName="p-0"
            icon={Receipt}
            iconTone="emerald"
            title="Recent Intake GRNs"
            headerRight={
              <Button variant="ghost" size="sm" onClick={() => navigate('/inventory/grn')} className="h-7 px-2 text-xs text-primary">
                All GRNs →
              </Button>
            }
          >
            <div className="divide-y divide-slate-100">
              {keeperGrns.map((grn) => (
                <div
                  key={grn.id}
                  onClick={() => navigate('/inventory/grn')}
                  className="px-4 py-2.5 flex items-center justify-between gap-3 hover:bg-slate-50/70 cursor-pointer text-xs"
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
            </div>
          </ExecutiveChartCard>

          <ExecutiveChartCard
            contentClassName="p-0"
            icon={AlertTriangle}
            iconTone="amber"
            title="Low Stock Watch (Units Only)"
            headerRight={
              <Badge variant="outline" className="bg-amber-50 text-amber-800 border-amber-200 text-[10px]">
                ≤ 5 Available
              </Badge>
            }
          >
            <div className="divide-y divide-slate-100">
              {lowStockWatch.map((item) => (
                <div key={item.productId} className="px-4 py-2 flex items-center justify-between gap-3 text-xs">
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
            </div>
          </ExecutiveChartCard>
        </div>
      </div>
    </div>
  );
}
