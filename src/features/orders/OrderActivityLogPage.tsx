import { useState, useEffect } from 'react';
import { useParams, useNavigate, useSearchParams } from 'react-router-dom';
import { useNavigationContext } from '../../hooks/useSmartBack';
import { useAuth } from '../../hooks/useAuth';
import { useOrders } from '../../hooks/useOrders';
import { ordersApi } from '../../api/orders/orders.api';
import { SalesOrder } from '../../types/order';
import { OrderActivityTimeline } from './OrderActivityTimeline';
import { Card } from '../../components/ui/card';
import { Badge } from '../../components/ui/badge';
import { Activity, ArrowLeft, Filter } from 'lucide-react';
import { cn } from '../../utils/cn';

export function OrderActivityLogPage() {
  const { id } = useParams<{ id?: string }>();
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();
  const { goBackToParent } = useNavigationContext('/orders');
  const goBack = () => goBackToParent();
  const { currentUser, role } = useAuth();

  const { orders, loading: loadingOrders, error: orderError } = useOrders({
    page: 1,
    pageSize: 50,
    status: 'ALL',
    sortByDate: 'desc',
    salesRepId: role === 'SALES_REP' ? currentUser.id : undefined,
  });

  const queryOrderId = id || searchParams.get('orderId');
  const [selectedOrderId, setSelectedOrderId] = useState<string | null>(queryOrderId || null);
  const [selectedOrder, setSelectedOrder] = useState<SalesOrder | null>(null);
  const [loadingSelectedOrder, setLoadingSelectedOrder] = useState(false);
  const [selectedOrderError, setSelectedOrderError] = useState<string | null>(null);

  // Sync selected order from URL param or default to first authorized order
  useEffect(() => {
    let isMounted = true;

    async function syncSelectedOrder() {
      const targetId = queryOrderId || selectedOrderId || orders[0]?.id || null;
      if (!targetId) {
        if (isMounted) {
          setSelectedOrderId(null);
          setSelectedOrder(null);
          setSelectedOrderError(null);
        }
        return;
      }

      const listMatch = orders.find((o) => o.id === targetId);
      if (listMatch) {
        if (isMounted) {
          setSelectedOrderId(listMatch.id);
          setSelectedOrder(listMatch);
          setSelectedOrderError(null);
        }
        return;
      }

      // If an explicit order ID was requested via URL and isn't in the first 50 list items, fetch it directly
      if (queryOrderId) {
        setLoadingSelectedOrder(true);
        setSelectedOrderError(null);
        try {
          const fresh = await ordersApi.getById(queryOrderId);
          if (isMounted) {
            setSelectedOrderId(fresh.id);
            setSelectedOrder(fresh);
          }
        } catch (err: unknown) {
          if (isMounted) {
            const message =
              err instanceof Error ? err.message : 'Unable to load activity log for this order.';
            setSelectedOrder(null);
            setSelectedOrderError(message);
          }
        } finally {
          if (isMounted) setLoadingSelectedOrder(false);
        }
      } else if (orders.length > 0 && isMounted) {
        setSelectedOrderId(orders[0].id);
        setSelectedOrder(orders[0]);
        setSelectedOrderError(null);
      }
    }

    void syncSelectedOrder();
    return () => {
      isMounted = false;
    };
  }, [orders, queryOrderId]);

  // Select an order to inspect its read-only activity timeline
  const handleSelectOrder = async (orderId: string) => {
    setSelectedOrderId(orderId);
    setSelectedOrderError(null);
    if (id) {
      navigate(`/orders/${orderId}/activity-log`, { replace: true });
    } else {
      setSearchParams({ orderId });
    }
    try {
      const fresh = await ordersApi.getById(orderId);
      if (fresh) setSelectedOrder(fresh);
    } catch {
      const found = orders.find((o) => o.id === orderId);
      if (found) setSelectedOrder(found);
    }
  };

  return (
    <div className="space-y-4 w-full pb-24 md:pb-10">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
        <div>
          <button
            type="button"
            onClick={goBack}
            className="hidden sm:flex items-center gap-1.5 text-xs text-slate-500 hover:text-slate-800 transition-colors mb-1 font-medium cursor-pointer"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back
          </button>
          <div className="flex items-center gap-2.5">
            <div className="h-9 w-9 rounded-xl bg-teal-50 text-teal-600 border border-teal-200/60 flex items-center justify-center shrink-0 shadow-2xs">
              <Activity className="h-5 w-5" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900">
                  Order Activity Log
                </h1>
                <Badge variant="outline" className="text-[10.5px] bg-slate-50 text-slate-600 border-slate-200">
                  Read-Only
                </Badge>
              </div>
              <p className="text-xs text-slate-500 mt-0.5">
                Chronological lifecycle timeline and activity history for authorized Sales Orders.
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Order Selector Strip */}
      <div className="bg-white rounded-xl border border-slate-200/90 p-3 shadow-xs">
        <div className="flex items-center justify-between mb-2 gap-2">
          <span className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
            <Filter className="h-3.5 w-3.5 text-primary" />
            Select Sales Order to Inspect Timeline
          </span>
          <span className="text-[11px] text-slate-400 font-medium">
            {orders.length} {orders.length === 1 ? 'order' : 'orders'}
          </span>
        </div>

        <div className="flex items-center gap-2 overflow-x-auto pb-1.5 scrollbar-none">
          {orders.map((o) => {
            const isSelected = selectedOrderId === o.id;
            return (
              <button
                key={o.id}
                type="button"
                onClick={() => handleSelectOrder(o.id)}
                className={cn(
                  'px-3 py-2 rounded-xl text-left transition-all shrink-0 border active:scale-95 cursor-pointer',
                  isSelected
                    ? 'bg-primary text-white border-primary shadow-xs ring-2 ring-primary/20'
                    : 'bg-slate-50 hover:bg-slate-100 text-slate-700 border-slate-200/90',
                )}
              >
                <div className="flex items-center gap-1.5">
                  <span className={cn('font-mono font-bold text-xs', isSelected ? 'text-white' : 'text-slate-900')}>
                    {o.orderNumber}
                  </span>
                  <span
                    className={cn(
                      'text-[9.5px] font-semibold px-1.5 py-0.2 rounded-full',
                      isSelected ? 'bg-white/20 text-white' : 'bg-slate-200 text-slate-700',
                    )}
                  >
                    {o.status}
                  </span>
                </div>
                <div className={cn('text-[10.5px] truncate max-w-[160px] mt-0.5', isSelected ? 'text-white/80' : 'text-slate-500')}>
                  {o.customerNameSnapshot}
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Strictly Read-Only Order Activity Timeline */}
      {loadingOrders || loadingSelectedOrder ? (
        <div className="p-12 text-center text-xs text-slate-500 bg-white rounded-xl border border-slate-200">
          Loading order activity log...
        </div>
      ) : selectedOrderError || orderError ? (
        <div className="p-8 text-center text-xs text-rose-500 bg-rose-50 rounded-xl border border-rose-200">
          {selectedOrderError || orderError}
        </div>
      ) : !selectedOrder ? (
        <Card className="p-12 text-center space-y-3">
          <Activity className="h-10 w-10 text-slate-300 mx-auto" />
          <h3 className="font-semibold text-slate-700 text-sm">No Order Selected</h3>
          <p className="text-xs text-slate-500 max-w-sm mx-auto">
            Select one of your authorized sales orders above to view its read-only activity history and lifecycle timeline.
          </p>
        </Card>
      ) : (
        <OrderActivityTimeline order={selectedOrder} />
      )}
    </div>
  );
}
