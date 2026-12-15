import { useNavigate, Navigate } from 'react-router-dom';
import { useAuth } from '../../hooks/useAuth';
import { PurchaseOrderStatusBadge } from './components/PurchaseOrderStatusBadge';
import { formatCurrency, formatDate } from '../../utils/formatters';
import { Button } from '../../components/ui/button';
import { Badge } from '../../components/ui/badge';
import {
  ShoppingCart,
  Clock,
  CheckCircle2,
  TrendingUp,
  FilePlus,
  Store,
  Boxes,
  BarChart3,
  ArrowRight,
  ShieldCheck,
} from 'lucide-react';
import type { PurchaseOrderStatus } from '../../types/purchasing';
import { usePurchasingDashboard } from '../../api/dashboards/dashboards.hooks';
import {
  DashboardErrorState,
  DashboardLoadingSkeleton,
} from '../dashboard/components/executive/DashboardStateViews';
import { ExecutiveHeader } from '../dashboard/components/executive/ExecutiveHeader';
import { ExecutiveChartCard } from '../dashboard/components/executive/ExecutiveChartCard';
import {
  formatFullLkrAmount,
  ModernKpiCard,
} from '../dashboard/components/executive/ModernKpiCard';

export function PurchasingDashboard() {
  const navigate = useNavigate();
  const { currentUser, role } = useAuth();

  if (currentUser?.role === 'MANAGER') {
    return <Navigate to="/purchasing/orders" replace />;
  }

  const purchasingRole: 'PURCHASING_OFFICER' | 'PURCHASING_MANAGER' =
    role === 'PURCHASING_MANAGER' ? 'PURCHASING_MANAGER' : 'PURCHASING_OFFICER';
  const isPurchasingManager = purchasingRole === 'PURCHASING_MANAGER';

  const { data: dashboard, isPending, isError, error, isFetching, refetch } = usePurchasingDashboard();

  if (isPending && !dashboard) {
    return <DashboardLoadingSkeleton />;
  }

  if (isError || !dashboard) {
    return (
      <DashboardErrorState
        error={error}
        onRetry={() => void refetch()}
        title="Unable to load Purchasing Dashboard"
      />
    );
  }

  const { kpis, recentPurchaseOrders, actionQueue, keySuppliers } = dashboard;

  return (
    <div className="space-y-4">
      {/* Compact Procurement Header */}
      <ExecutiveHeader
        roleBadge={isPurchasingManager ? 'Purchasing Manager' : 'Purchasing Officer'}
        title="Purchasing & Procurement"
        onRefresh={() => void refetch()}
        isRefreshing={isFetching}
        rightSlot={
          <div className="flex items-center gap-1.5 flex-wrap">
            {isPurchasingManager && (
              <Button
                size="sm"
                variant="outline"
                onClick={() => navigate('/approvals/my-approvals')}
                className="h-8 rounded-xl gap-1.5 text-xs bg-white hover:bg-slate-50 text-slate-700"
              >
                <ShieldCheck className="h-3.5 w-3.5 text-amber-600" />
                <span>Verification Queue ({kpis.pendingActionCount})</span>
              </Button>
            )}
            <Button
              size="sm"
              onClick={() => navigate('/purchasing/orders/new')}
              className="h-8 rounded-xl gap-1.5 bg-primary hover:bg-primary-hover text-primary-foreground text-xs font-semibold shadow-xs"
            >
              <FilePlus className="h-3.5 w-3.5" />
              <span>Create Purchase Order</span>
            </Button>
          </div>
        }
      />

      {/* Modern KPI Cards Grid (Role-Aware: Purchasing Manager vs Purchasing Officer) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3.5">
        <ModernKpiCard
          title="Total Procurement Value"
          subtitle={`Across ${kpis.totalPoCount} active purchase orders`}
          valuePrefix="LKR"
          value={formatFullLkrAmount(kpis.totalProcurementValue)}
          icon={TrendingUp}
          theme="indigo"
          sparklineVariant="area"
          sparklineData={recentPurchaseOrders.map((po) => po.grandTotal)}
          secondaryCaption={`${kpis.totalPoCount} active POs`}
          infoTooltip={`Total procurement commitment value (${formatCurrency(kpis.totalProcurementValue)}) across ${kpis.totalPoCount} active purchase orders.`}
          onClick={() => navigate('/purchasing/orders')}
        />

        <ModernKpiCard
          title={kpis.pendingActionLabel}
          subtitle={kpis.pendingActionSubtext}
          value={String(kpis.pendingActionCount)}
          valueSuffix="orders"
          icon={Clock}
          theme="coral"
          sparklineVariant="softArea"
          sparklineData={actionQueue.map((po) => po.grandTotal)}
          trend={{
            text:
              kpis.pendingActionCount > 0
                ? isPurchasingManager
                  ? 'Awaiting verification'
                  : 'Needs follow-up'
                : 'Queue clear',
            direction: kpis.pendingActionCount > 0 ? 'up' : 'neutral',
            tone: kpis.pendingActionCount > 0 ? 'warning' : 'positive',
          }}
          infoTooltip={
            isPurchasingManager
              ? 'Purchase Orders currently awaiting Purchasing Manager verification before executive approval.'
              : 'Draft or pending Purchase Orders requiring preparation or submission tracking.'
          }
          onClick={() =>
            navigate(
              isPurchasingManager
                ? '/approvals/my-approvals'
                : '/purchasing/orders',
            )
          }
        />

        <ModernKpiCard
          title="Approved & Ready for GRN"
          subtitle="Orders cleared for warehouse intake"
          value={String(kpis.approvedReadyForGrnCount)}
          valueSuffix="orders"
          icon={CheckCircle2}
          theme="amber"
          sparklineVariant="bars"
          sparklineData={[
            kpis.totalPoCount,
            kpis.approvedReadyForGrnCount,
            kpis.partiallyReceivedCount,
            kpis.totalGrnsCount,
          ]}
          secondaryCaption={`${kpis.partiallyReceivedCount} partially received`}
          infoTooltip="Approved and issued Purchase Orders ready for Goods Received Note intake at the Main Warehouse."
          onClick={() => navigate('/purchasing/orders')}
        />

        <ModernKpiCard
          title="Active Suppliers"
          subtitle={`${kpis.totalGrnsCount} Goods Received Notes on file`}
          value={String(kpis.activeSuppliersCount)}
          valueSuffix="suppliers"
          icon={Store}
          theme="rose"
          sparklineVariant="dottedArea"
          sparklineData={keySuppliers.map((supplier) => supplier.poCount)}
          secondaryCaption={`${keySuppliers.length} key suppliers`}
          infoTooltip="Approved active suppliers registered in Supplier Management along with total GRNs recorded."
          onClick={() => navigate('/purchasing/suppliers')}
        />
      </div>

      {/* Compact Quick Navigation Bar — Consistent KPI Card Style */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {[
          {
            label: 'Purchase Orders',
            meta: `${kpis.totalPoCount} Records`,
            icon: ShoppingCart,
            iconCls: 'bg-gradient-to-br from-[#7B8CFF] via-[#6366F1] to-[#4F46E5] text-white',
            onClick: () => navigate('/purchasing/orders'),
          },
          {
            label: isPurchasingManager ? 'Manage Suppliers' : 'Supplier Directory',
            meta: `${kpis.activeSuppliersCount} Active`,
            icon: Store,
            iconCls: 'bg-gradient-to-br from-[#FBBF49] via-[#E59E28] to-[#C97A12] text-white',
            onClick: () => navigate('/purchasing/suppliers'),
          },
          {
            label: 'GRNs (Read-Only)',
            meta: `${kpis.totalGrnsCount} Received`,
            icon: Boxes,
            iconCls: 'bg-gradient-to-br from-[#2DD4BF] via-[#14B8A6] to-[#0F766E] text-white',
            onClick: () => navigate('/purchasing/grn'),
          },
          {
            label: 'Purchasing Reports',
            meta: 'Analytics & Exports',
            icon: BarChart3,
            iconCls: 'bg-gradient-to-br from-[#34D399] via-[#10B981] to-[#059669] text-white',
            onClick: () => navigate(isPurchasingManager ? '/reports/purchasing' : '/purchasing/reports'),
          },
        ].map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.label}
              type="button"
              onClick={item.onClick}
              className="flex items-center justify-between gap-2.5 rounded-[16px] border border-slate-200/75 bg-white px-3.5 py-2.5 shadow-[0_4px_16px_-8px_rgba(15,23,42,0.08)] hover:-translate-y-0.5 hover:border-slate-300/90 transition-all text-left group cursor-pointer"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <div className={`h-8 w-8 shrink-0 rounded-[10px] flex items-center justify-center shadow-xs ${item.iconCls}`}>
                  <Icon className="h-4 w-4" />
                </div>
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-slate-900 truncate">{item.label}</div>
                  <div className="text-[10.5px] text-slate-400 truncate">{item.meta}</div>
                </div>
              </div>
              <ArrowRight className="h-3.5 w-3.5 text-slate-300 group-hover:text-primary shrink-0 transition-colors" />
            </button>
          );
        })}
      </div>

      {/* Two Column Layout: Recent POs (8 cols) + Role-Tailored Queue & Key Suppliers (4 cols) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <ExecutiveChartCard
          className="lg:col-span-8"
          contentClassName="p-0"
          icon={ShoppingCart}
          iconTone="indigo"
          title="Recent Purchase Orders"
          subtitle="Latest orders & approval status"
          headerRight={
            <Button
              variant="ghost"
              size="sm"
              onClick={() => navigate('/purchasing/orders')}
              className="h-7 gap-1 text-xs text-primary hover:bg-primary-light rounded-lg"
            >
              <span>View All</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </Button>
          }
        >
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left text-slate-600">
              <thead className="bg-slate-50/80 text-[10.5px] uppercase tracking-wider text-slate-500 border-b border-slate-200/80">
                <tr>
                  <th className="py-2 px-4">PO Number</th>
                  <th className="py-2 px-3">Supplier</th>
                  <th className="py-2 px-3">Order Date</th>
                  <th className="py-2 px-3 text-right">Grand Total</th>
                  <th className="py-2 px-3 text-center">Status</th>
                  <th className="py-2 px-4 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {recentPurchaseOrders.map((po) => (
                  <tr
                    key={po.id}
                    className="hover:bg-slate-50/70 transition-colors cursor-pointer"
                    onClick={() => navigate('/purchasing/orders')}
                  >
                    <td className="py-2.5 px-4 font-mono font-bold text-slate-900">
                      {po.poNumber}
                    </td>
                    <td className="py-2.5 px-3 font-medium text-slate-900 max-w-[180px] truncate">
                      {po.supplierName}
                    </td>
                    <td className="py-2.5 px-3 text-slate-500 whitespace-nowrap">
                      {formatDate(po.orderDate)}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono font-semibold text-slate-900 tabular-nums whitespace-nowrap">
                      {formatCurrency(po.grandTotal, po.currency)}
                    </td>
                    <td className="py-2.5 px-3 text-center">
                      <PurchaseOrderStatusBadge status={po.status as PurchaseOrderStatus} />
                    </td>
                    <td className="py-2.5 px-4 text-right">
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={(e) => {
                          e.stopPropagation();
                          navigate('/purchasing/orders');
                        }}
                        className="h-7 text-xs px-2 text-primary hover:bg-primary-light rounded-lg"
                      >
                        Details
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </ExecutiveChartCard>

        {/* Right Column: Role-Specific Queue + Key Suppliers */}
        <div className="lg:col-span-4 space-y-4">
          <ExecutiveChartCard
            icon={Clock}
            iconTone="amber"
            title={isPurchasingManager ? 'POs Pending Verification' : 'My Drafts & Revisions'}
            headerRight={
              <Badge variant="outline" className="bg-amber-50 text-amber-800 border-amber-300 font-mono text-[10px]">
                {actionQueue.length}
              </Badge>
            }
            contentClassName="p-3 space-y-2"
          >
            {actionQueue.length === 0 ? (
              <div className="text-center py-4 text-slate-400 text-xs">
                <CheckCircle2 className="h-6 w-6 mx-auto text-emerald-500/70 mb-1.5" />
                No pending purchase orders in your queue.
              </div>
            ) : (
              actionQueue.map((po) => (
                <div
                  key={po.id}
                  onClick={() =>
                    navigate(isPurchasingManager ? '/approvals/my-approvals' : '/purchasing/orders')
                  }
                  className="px-3 py-2 bg-amber-50/40 hover:bg-amber-50/80 rounded-xl border border-amber-200/70 transition-colors cursor-pointer space-y-0.5"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-mono font-bold text-xs text-slate-900">{po.poNumber}</span>
                    <span className="font-mono text-xs font-semibold text-slate-900 tabular-nums">
                      {formatCurrency(po.grandTotal)}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-600 truncate">{po.supplierName}</p>
                  <div className="flex items-center justify-between text-[10px] text-amber-800 pt-0.5">
                    <span>By: {po.createdByName}</span>
                    <span className="font-semibold">{po.queueBadge}</span>
                  </div>
                </div>
              ))
            )}
          </ExecutiveChartCard>

          <ExecutiveChartCard
            icon={Store}
            iconTone="teal"
            title="Key Suppliers"
            headerRight={
              <Button
                variant="ghost"
                size="sm"
                onClick={() => navigate('/purchasing/suppliers')}
                className="h-6 text-[11px] text-primary px-1.5"
              >
                Directory
              </Button>
            }
            contentClassName="p-2.5 space-y-1"
          >
            {keySuppliers.map((sup) => (
              <div
                key={sup.id}
                onClick={() => navigate('/purchasing/suppliers')}
                className="px-2.5 py-2 rounded-xl hover:bg-slate-50 transition-colors cursor-pointer flex items-center justify-between gap-2"
              >
                <div className="space-y-0.5 min-w-0">
                  <p className="text-xs font-semibold text-slate-900 leading-tight truncate">
                    {sup.name}
                  </p>
                  <p className="text-[10.5px] text-slate-500 font-mono">
                    {sup.supplierCode} · {sup.paymentTerms} · {sup.poCount} POs
                  </p>
                </div>
                <Badge
                  variant="outline"
                  className="bg-emerald-50 text-emerald-700 border-emerald-200 text-[10px] shrink-0"
                >
                  {sup.status}
                </Badge>
              </div>
            ))}
          </ExecutiveChartCard>
        </div>
      </div>
    </div>
  );
}
