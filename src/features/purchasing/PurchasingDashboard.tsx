import { useNavigate, Navigate } from 'react-router-dom';
import { useAuth } from '../../hooks/useAuth';
import { PurchaseOrderStatusBadge } from './components/PurchaseOrderStatusBadge';
import { formatCurrency, formatDate } from '../../utils/formatters';
import { Card, CardContent, CardHeader, CardTitle } from '../../components/ui/card';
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

export function PurchasingDashboard() {
  const navigate = useNavigate();
  const { currentUser, role } = useAuth();

  if (currentUser?.role === 'MANAGER') {
    return <Navigate to="/purchasing/orders" replace />;
  }

  const purchasingRole: 'PURCHASING_OFFICER' | 'PURCHASING_MANAGER' =
    role === 'PURCHASING_MANAGER' ? 'PURCHASING_MANAGER' : 'PURCHASING_OFFICER';
  const isPurchasingManager = purchasingRole === 'PURCHASING_MANAGER';

  const { data: dashboard, isPending, isError, error, refetch } = usePurchasingDashboard();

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
    <div className="space-y-6">
      {/* Top Header & Quick Actions — Strictly Authorized Purchasing Actions Only */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5 flex-wrap">
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">
              Purchasing &amp; Procurement Dashboard
            </h1>
            <Badge variant="outline" className="bg-primary-light text-primary border-primary-border text-xs font-mono">
              {isPurchasingManager ? 'PURCHASING MANAGER' : 'PURCHASING OFFICER'}
            </Badge>
          </div>
          <p className="text-sm text-slate-500 mt-1">
            {isPurchasingManager
              ? 'Supplier management, Purchase Order verification queue, and procurement oversight.'
              : 'Purchase Order preparation, submission tracking, supplier catalog, and GRN visibility.'}
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {isPurchasingManager && (
            <Button
              variant="outline"
              onClick={() => navigate('/approvals/my-approvals')}
              className="gap-1.5 text-xs bg-white hover:bg-slate-50 text-slate-700 shadow-2xs"
            >
              <ShieldCheck className="h-4 w-4 text-amber-600" />
              <span>Verification Queue ({kpis.pendingActionCount})</span>
            </Button>
          )}
          <Button
            onClick={() => navigate('/purchasing/orders/new')}
            className="gap-1.5 bg-primary hover:bg-primary-hover text-primary-foreground font-semibold shadow-xs"
          >
            <FilePlus className="h-4 w-4" />
            <span>Create Purchase Order</span>
          </Button>
        </div>
      </div>

      {/* KPI Cards Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card className="border-slate-200 shadow-2xs">
          <CardContent className="p-5">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                  Total Procurement Value
                </p>
                <p className="text-2xl font-bold text-slate-900 mt-1 font-mono tabular-nums">
                  {formatCurrency(kpis.totalProcurementValue)}
                </p>
              </div>
              <div className="h-10 w-10 rounded-xl bg-slate-100 text-slate-800 flex items-center justify-center shrink-0">
                <TrendingUp className="h-5 w-5" />
              </div>
            </div>
            <p className="text-[11px] text-slate-500 mt-3">
              Across <span className="font-semibold text-slate-700">{kpis.totalPoCount}</span> active purchase orders
            </p>
          </CardContent>
        </Card>

        <Card
          className="border-slate-200 shadow-2xs hover:border-amber-300 transition-all cursor-pointer"
          onClick={() =>
            navigate(
              isPurchasingManager
                ? '/approvals/my-approvals'
                : '/purchasing/orders',
            )
          }
        >
          <CardContent className="p-5">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-amber-700">
                  {kpis.pendingActionLabel}
                </p>
                <p className="text-2xl font-bold text-amber-900 mt-1 font-mono tabular-nums">
                  {kpis.pendingActionCount}
                </p>
              </div>
              <div className="h-10 w-10 rounded-xl bg-amber-50 text-amber-700 flex items-center justify-center shrink-0">
                <Clock className="h-5 w-5" />
              </div>
            </div>
            <p className="text-[11px] text-slate-500 mt-3">
              {kpis.pendingActionSubtext}
            </p>
          </CardContent>
        </Card>

        <Card
          className="border-slate-200 shadow-2xs hover:border-emerald-300 transition-all cursor-pointer"
          onClick={() => navigate('/purchasing/orders')}
        >
          <CardContent className="p-5">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-emerald-700">
                  Approved &amp; Ready for GRN
                </p>
                <p className="text-2xl font-bold text-emerald-900 mt-1 font-mono tabular-nums">
                  {kpis.approvedReadyForGrnCount}
                </p>
              </div>
              <div className="h-10 w-10 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center shrink-0">
                <CheckCircle2 className="h-5 w-5" />
              </div>
            </div>
            <p className="text-[11px] text-slate-500 mt-3">
              <span className="font-semibold text-slate-700">{kpis.partiallyReceivedCount}</span> partially received
            </p>
          </CardContent>
        </Card>

        <Card
          className="border-slate-200 shadow-2xs hover:border-primary/40 transition-all cursor-pointer"
          onClick={() => navigate('/purchasing/suppliers')}
        >
          <CardContent className="p-5">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-primary">
                  Active Suppliers
                </p>
                <p className="text-2xl font-bold text-slate-900 mt-1 font-mono tabular-nums">
                  {kpis.activeSuppliersCount}
                </p>
              </div>
              <div className="h-10 w-10 rounded-xl bg-primary-light text-primary flex items-center justify-center shrink-0">
                <Store className="h-5 w-5" />
              </div>
            </div>
            <p className="text-[11px] text-slate-500 mt-3">
              <span className="font-semibold text-slate-700">{kpis.totalGrnsCount}</span> Goods Received Notes on file
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Quick Navigation Cards — Strictly Authorized Routes */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <button
          type="button"
          onClick={() => navigate('/purchasing/orders')}
          className="flex flex-col items-center justify-center p-4 bg-white hover:bg-slate-50 border border-slate-200 rounded-xl shadow-2xs text-center transition-all group cursor-pointer"
        >
          <div className="h-9 w-9 rounded-lg bg-slate-100 text-slate-700 flex items-center justify-center group-hover:scale-105 transition-transform">
            <ShoppingCart className="h-4 w-4" />
          </div>
          <span className="text-xs font-semibold text-slate-900 mt-2">Purchase Orders</span>
          <span className="text-[10px] text-slate-500">{kpis.totalPoCount} Records</span>
        </button>

        <button
          type="button"
          onClick={() => navigate('/purchasing/suppliers')}
          className="flex flex-col items-center justify-center p-4 bg-white hover:bg-slate-50 border border-slate-200 rounded-xl shadow-2xs text-center transition-all group cursor-pointer"
        >
          <div className="h-9 w-9 rounded-lg bg-primary-light text-primary flex items-center justify-center group-hover:scale-105 transition-transform">
            <Store className="h-4 w-4" />
          </div>
          <span className="text-xs font-semibold text-slate-900 mt-2">
            {isPurchasingManager ? 'Manage Suppliers' : 'Supplier Directory'}
          </span>
          <span className="text-[10px] text-slate-500">{kpis.activeSuppliersCount} Active</span>
        </button>

        <button
          type="button"
          onClick={() => navigate('/purchasing/grn')}
          className="flex flex-col items-center justify-center p-4 bg-white hover:bg-slate-50 border border-slate-200 rounded-xl shadow-2xs text-center transition-all group cursor-pointer"
        >
          <div className="h-9 w-9 rounded-lg bg-teal-50 text-teal-700 flex items-center justify-center group-hover:scale-105 transition-transform">
            <Boxes className="h-4 w-4" />
          </div>
          <span className="text-xs font-semibold text-slate-900 mt-2">GRNs (Read-Only)</span>
          <span className="text-[10px] text-slate-500">{kpis.totalGrnsCount} Received</span>
        </button>

        <button
          type="button"
          onClick={() =>
            navigate(isPurchasingManager ? '/reports/purchasing' : '/purchasing/reports')
          }
          className="flex flex-col items-center justify-center p-4 bg-white hover:bg-slate-50 border border-slate-200 rounded-xl shadow-2xs text-center transition-all group cursor-pointer"
        >
          <div className="h-9 w-9 rounded-lg bg-emerald-50 text-emerald-700 flex items-center justify-center group-hover:scale-105 transition-transform">
            <BarChart3 className="h-4 w-4" />
          </div>
          <span className="text-xs font-semibold text-slate-900 mt-2">Purchasing Reports</span>
          <span className="text-[10px] text-slate-500">Analytics &amp; Exports</span>
        </button>
      </div>

      {/* Two Column Layout: Recent POs (8 cols) + Role-Tailored Queue & Key Suppliers (4 cols) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-8">
          <Card className="border-slate-200 shadow-2xs">
            <CardHeader className="p-4 sm:p-5 flex flex-row items-center justify-between border-b border-slate-100">
              <div>
                <CardTitle className="text-base font-semibold text-slate-900">
                  Recent Purchase Orders
                </CardTitle>
                <p className="text-xs text-slate-500 mt-0.5">
                  Latest procurement transactions and order status transitions
                </p>
              </div>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => navigate('/purchasing/orders')}
                className="gap-1 text-xs text-slate-600 hover:text-slate-900"
              >
                <span>View All</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </Button>
            </CardHeader>
            <CardContent className="p-0">
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left text-slate-600">
                  <thead className="bg-slate-50/80 text-[11px] uppercase tracking-wider text-slate-500 border-b border-slate-200">
                    <tr>
                      <th className="py-3 px-4">PO Number</th>
                      <th className="py-3 px-4">Supplier</th>
                      <th className="py-3 px-4">Order Date</th>
                      <th className="py-3 px-4 text-right">Grand Total</th>
                      <th className="py-3 px-4 text-center">Status</th>
                      <th className="py-3 px-4 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {recentPurchaseOrders.map((po) => (
                      <tr
                        key={po.id}
                        className="hover:bg-slate-50/70 transition-colors cursor-pointer"
                        onClick={() => navigate('/purchasing/orders')}
                      >
                        <td className="py-3 px-4 font-mono font-bold text-slate-900">
                          {po.poNumber}
                        </td>
                        <td className="py-3 px-4 font-medium text-slate-900 max-w-[180px] truncate">
                          {po.supplierName}
                        </td>
                        <td className="py-3 px-4 text-slate-500">
                          {formatDate(po.orderDate)}
                        </td>
                        <td className="py-3 px-4 text-right font-mono font-semibold text-slate-900 tabular-nums">
                          {formatCurrency(po.grandTotal, po.currency)}
                        </td>
                        <td className="py-3 px-4 text-center">
                          <PurchaseOrderStatusBadge status={po.status as PurchaseOrderStatus} />
                        </td>
                        <td className="py-3 px-4 text-right">
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={(e) => {
                              e.stopPropagation();
                              navigate('/purchasing/orders');
                            }}
                            className="h-7 text-xs px-2 text-slate-600 hover:text-slate-900"
                          >
                            Details
                          </Button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Right Column: Role-Specific Queue + Key Suppliers */}
        <div className="lg:col-span-4 space-y-6">
          <Card className="border-slate-200 shadow-2xs">
            <CardHeader className="p-4 border-b border-slate-100 flex flex-row items-center justify-between">
              <div className="flex items-center gap-2">
                <Clock className="h-4 w-4 text-amber-600" />
                <CardTitle className="text-sm font-semibold text-slate-900">
                  {isPurchasingManager ? 'POs Pending Verification' : 'My Drafts & Revisions'}
                </CardTitle>
              </div>
              <Badge variant="outline" className="bg-amber-50 text-amber-800 border-amber-300 font-mono text-[10px]">
                {actionQueue.length}
              </Badge>
            </CardHeader>
            <CardContent className="p-4 space-y-3">
              {actionQueue.length === 0 ? (
                <div className="text-center py-6 text-slate-400 text-xs">
                  <CheckCircle2 className="h-8 w-8 mx-auto text-emerald-500/70 mb-2" />
                  No pending purchase orders in your queue.
                </div>
              ) : (
                actionQueue.map((po) => (
                  <div
                    key={po.id}
                    onClick={() =>
                      navigate(isPurchasingManager ? '/approvals/my-approvals' : '/purchasing/orders')
                    }
                    className="p-3 bg-amber-50/40 hover:bg-amber-50/80 rounded-lg border border-amber-200/70 transition-colors cursor-pointer space-y-1"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-mono font-bold text-xs text-slate-900">{po.poNumber}</span>
                      <span className="font-mono text-xs font-semibold text-slate-900 tabular-nums">
                        {formatCurrency(po.grandTotal)}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-600 truncate">{po.supplierName}</p>
                    <div className="flex items-center justify-between text-[10px] text-amber-800 pt-1">
                      <span>By: {po.createdByName}</span>
                      <span className="font-semibold">{po.queueBadge}</span>
                    </div>
                  </div>
                ))
              )}
            </CardContent>
          </Card>

          <Card className="border-slate-200 shadow-2xs">
            <CardHeader className="p-4 border-b border-slate-100 flex flex-row items-center justify-between">
              <div className="flex items-center gap-2">
                <Store className="h-4 w-4 text-primary" />
                <CardTitle className="text-sm font-semibold text-slate-900">
                  Key Suppliers
                </CardTitle>
              </div>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => navigate('/purchasing/suppliers')}
                className="h-6 text-[11px] text-primary px-1.5"
              >
                Directory
              </Button>
            </CardHeader>
            <CardContent className="p-3 space-y-2">
              {keySuppliers.map((sup) => (
                <div
                  key={sup.id}
                  onClick={() => navigate('/purchasing/suppliers')}
                  className="p-2.5 rounded-lg hover:bg-slate-50 transition-colors cursor-pointer flex items-center justify-between"
                >
                  <div className="space-y-0.5 min-w-0">
                    <p className="text-xs font-semibold text-slate-900 leading-tight truncate">
                      {sup.name}
                    </p>
                    <p className="text-[10px] text-slate-500 font-mono">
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
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
