import { useState, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { useOrdersQuery, useVerifyOrder } from '../../api/orders/orders.hooks';
import { useAuth } from '../../hooks/useAuth';
import { OrderStatusBadge } from './../orders/OrderStatusBadge';
import { ApprovalTimeline } from '../../components/approval/ApprovalTimeline';
import { Card, CardHeader, CardTitle, CardContent } from '../../components/ui/card';
import { Button } from '../../components/ui/button';
import { Input } from '../../components/ui/input';
import { Badge } from '../../components/ui/badge';
import { TableLoadingSkeleton } from '../../components/common/LoadingSkeleton';
import { EmptyState } from '../../components/common/EmptyState';
import { ErrorState } from '../../components/common/ErrorState';
import {
  CheckCircle,
  Clock,
  RefreshCw,
  ExternalLink,
  Search,
  Send,
  MapPin,
} from 'lucide-react';
import { PageHeader } from '../../components';
import { formatCurrency, formatDateTime } from '../../utils/formatters';
import { cn } from '../../utils/cn';

export function AreaManagerOrderApprovalsPage() {
  const navigate = useNavigate();
  const { currentUser } = useAuth();
  const { data, isLoading: loading, error: queryError, refetch } = useOrdersQuery({ limit: 100 });
  const verifyOrderMutation = useVerifyOrder();

  const [searchQuery, setSearchQuery] = useState('');
  const [statusTab, setStatusTab] = useState<'PENDING' | 'AUDITED'>('PENDING');
  const [forwardingId, setForwardingId] = useState<string | null>(null);

  const orders = data?.data ?? [];
  const error = queryError instanceof Error ? queryError.message : queryError ? 'Failed to load territory orders.' : null;

  const pendingOrders = useMemo(() => {
    return orders.filter(
      (o) =>
        o.status === 'PENDING_APPROVAL' &&
        (o.approvalStage === 'AREA_MANAGER_REVIEW' || o.currentApprovalOwnerRole === 'AREA_MANAGER'),
    );
  }, [orders]);

  const auditedOrders = useMemo(() => {
    return orders.filter((o) =>
      o.approvalHistory.some((h) => h.actorRole === 'AREA_MANAGER' || h.actorId === currentUser.id),
    );
  }, [orders, currentUser.id]);

  const tabOrders = statusTab === 'PENDING' ? pendingOrders : auditedOrders;

  const filteredOrders = useMemo(() => {
    if (!searchQuery.trim()) return tabOrders;
    const q = searchQuery.toLowerCase();
    return tabOrders.filter(
      (o) =>
        o.orderNumber.toLowerCase().includes(q) ||
        o.customerNameSnapshot.toLowerCase().includes(q) ||
        o.salesRepNameSnapshot.toLowerCase().includes(q) ||
        (o.customerCodeSnapshot || '').toLowerCase().includes(q),
    );
  }, [tabOrders, searchQuery]);

  const handleQuickForward = async (orderId: string, orderNumber: string) => {
    try {
      setForwardingId(orderId);
      await verifyOrderMutation.mutateAsync({
        id: orderId,
        payload: { remark: 'Reviewed by Area Manager and forwarded to Sales Manager.' },
      });
      toast.success(`Order ${orderNumber} verified and forwarded to Sales Manager.`);
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Failed to forward order.');
    } finally {
      setForwardingId(null);
    }
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="Territory Order Approvals"
        subtitle="Sales orders submitted by field sales representatives in your assigned territory awaiting Area Manager review."
        badge={
          <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-blue-500/10 text-blue-800 border border-blue-300 text-xs font-semibold select-none">
            <MapPin className="h-3.5 w-3.5 text-blue-700" />
            <span>Territory Desk: {currentUser.areaName || 'Assigned Territory'}</span>
          </div>
        }
        actions={
          <Button
            variant="outline"
            size="sm"
            onClick={() => refetch()}
            className="gap-1.5 bg-white hover:bg-slate-50 text-slate-700 shadow-2xs"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            <span>Refresh</span>
          </Button>
        }
      />

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
        <button
          type="button"
          onClick={() => setStatusTab('PENDING')}
          className={cn(
            'p-4 rounded-xl border text-left transition-all cursor-pointer relative overflow-hidden',
            statusTab === 'PENDING'
              ? 'bg-amber-50/80 border-amber-400 ring-2 ring-amber-400/20 shadow-xs'
              : 'bg-white border-slate-200 hover:border-slate-300',
          )}
        >
          <div className="flex items-center justify-between text-amber-700">
            <div className="flex items-center gap-2">
              <Clock className="h-4 w-4" />
              <span className="text-xs font-bold uppercase tracking-wider">Awaiting Area Manager Review</span>
            </div>
            {pendingOrders.length > 0 && (
              <Badge className="bg-amber-600 text-white font-mono text-2xs">
                {pendingOrders.length} Active
              </Badge>
            )}
          </div>
          <div className="text-2xl font-black text-slate-900 mt-2 font-mono">{pendingOrders.length}</div>
          <p className="text-[11px] text-slate-500 mt-0.5">
            Orders from your assigned sales representatives ready for verification &amp; forwarding
          </p>
        </button>

        <button
          type="button"
          onClick={() => setStatusTab('AUDITED')}
          className={cn(
            'p-4 rounded-xl border text-left transition-all cursor-pointer relative overflow-hidden',
            statusTab === 'AUDITED'
              ? 'bg-blue-50/80 border-blue-400 ring-2 ring-blue-400/20 shadow-xs'
              : 'bg-white border-slate-200 hover:border-slate-300',
          )}
        >
          <div className="flex items-center justify-between text-blue-700">
            <div className="flex items-center gap-2">
              <Send className="h-4 w-4" />
              <span className="text-xs font-bold uppercase tracking-wider">Reviewed / Forwarded</span>
            </div>
          </div>
          <div className="text-2xl font-black text-slate-900 mt-2 font-mono">{auditedOrders.length}</div>
          <p className="text-[11px] text-slate-500 mt-0.5">
            Orders reviewed and forwarded up the commercial approval hierarchy
          </p>
        </button>
      </div>

      {/* Filter and Search */}
      <Card className="border-slate-200 shadow-2xs">
        <CardContent className="p-3.5 flex items-center justify-between gap-3">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400" />
            <Input
              placeholder="Search by order #, customer, or sales rep..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="pl-9 h-8 text-xs bg-slate-50/50"
            />
          </div>
        </CardContent>
      </Card>

      {/* Orders List */}
      {loading ? (
        <TableLoadingSkeleton />
      ) : error ? (
        <ErrorState message={error} onRetry={refetch} />
      ) : filteredOrders.length === 0 ? (
        <EmptyState
          icon={CheckCircle}
          title={statusTab === 'PENDING' ? 'No orders awaiting review' : 'No forwarded orders in history'}
          description={
            statusTab === 'PENDING'
              ? 'All sales orders in your territory have been processed.'
              : 'You have not yet forwarded or audited any orders.'
          }
        />
      ) : (
        <div className="space-y-3.5">
          {filteredOrders.map((order) => (
            <Card key={order.id} className="overflow-hidden border-slate-200 hover:border-slate-300 shadow-2xs transition-all">
              <CardHeader className="bg-slate-50/60 p-4 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                <div className="space-y-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-mono font-bold text-xs text-primary">{order.orderNumber}</span>
                    <OrderStatusBadge status={order.status} isSpecialApproval={order.isSpecialApproval} />
                    <Badge variant="outline" className="text-2xs bg-blue-50 text-blue-800 border-blue-300">
                      Territory Order
                    </Badge>
                  </div>
                  <CardTitle className="text-sm sm:text-base font-bold text-slate-900">
                    {order.customerNameSnapshot} • {formatCurrency(order.totalAmount)}
                  </CardTitle>
                </div>

                <div className="flex items-center gap-2.5 flex-wrap">
                  <div className="text-right text-xs text-slate-500 hidden sm:block">
                    <div className="flex items-center justify-end gap-1 font-mono text-[11px]">
                      <Clock className="h-3 w-3" /> {formatDateTime(order.createdAt)}
                    </div>
                  </div>
                  {statusTab === 'PENDING' && (
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={forwardingId === order.id}
                      onClick={() => handleQuickForward(order.id, order.orderNumber)}
                      className="text-xs gap-1.5 border-emerald-300 text-emerald-800 hover:bg-emerald-50 font-semibold cursor-pointer"
                    >
                      <CheckCircle className="h-3.5 w-3.5" />
                      <span>{forwardingId === order.id ? 'Verifying...' : 'Verify Order'}</span>
                    </Button>
                  )}
                  <Button
                    size="sm"
                    onClick={() =>
                      navigate(`/orders/${order.id}`, {
                        state: { returnTo: '/approvals', from: '/approvals', returnLabel: 'My Approvals' },
                      })
                    }
                    className="text-xs gap-1.5 bg-primary hover:bg-primary-hover text-white font-semibold shadow-xs cursor-pointer"
                  >
                    <span>Inspect Record</span>
                    <ExternalLink className="h-3.5 w-3.5" />
                  </Button>
                </div>
              </CardHeader>

              <CardContent className="p-4 space-y-3.5">
                <div className="p-3 bg-slate-50/70 rounded-xl border border-slate-200/70 text-xs">
                  <span className="font-bold text-slate-900">Initiating Sales Representative:</span>{' '}
                  {order.salesRepNameSnapshot} • <span className="font-semibold">Credit Days:</span> {order.requestedCreditDays} days
                  {order.specialApprovalReasons.length > 0 && (
                    <div className="mt-2 rounded-lg bg-amber-50 border border-amber-200 p-2.5 text-amber-900">
                      <div className="font-bold text-[11px] uppercase tracking-wide text-amber-950 mb-1">
                        Special Approval Reasons:
                      </div>
                      <ul className="list-disc pl-4 space-y-0.5 text-xs font-medium">
                        {order.specialApprovalReasons.map((reason, idx) => (
                          <li key={idx}>{reason}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>

                {order.approvalHistory.length > 0 && (
                  <div>
                    <h4 className="text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-2">
                      Approval Audit Trail &amp; Forwarding Path
                    </h4>
                    <ApprovalTimeline
                      history={order.approvalHistory.map((h) => ({
                        id: h.id,
                        stepNumber: h.stepNumber ?? 1,
                        actorId: h.actorId,
                        actorName: h.actorName,
                        actorRole: h.actorRole,
                        action: h.action,
                        comment: h.comment,
                        timestamp: h.timestamp,
                      }))}
                    />
                  </div>
                )}
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
export default AreaManagerOrderApprovalsPage;
