import { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useNavigationContext } from '../../hooks/useSmartBack';
import { useAuth } from '../../hooks/useAuth';
import {
  useOrderQuery,
  useSubmitOrder,
  useConfirmCustomerPrice,
  useVerifyOrder,
  useApproveOrder,
  useRejectOrder,
  useEscalateOrder,
  useCancelOrder,
  useCloseOrder,
} from '../../api/orders/orders.hooks';
import { toast } from 'sonner';
import { extractErrorMessage } from '../../api/client';
import { invoicesApi } from '../../api/invoices/invoices.api';
import type { InvoiceApi } from '../../api/invoices/invoices.types';
import { customerService } from '../../services/CustomerService';
import { SalesOrder, OrderStatus } from '../../types/order';
import { Customer } from '../../types/customer';
import { normalizeCustomerLoyaltyLevel } from '../../rules/discountRules';
import { OrderStatusBadge } from './OrderStatusBadge';
import { ApprovalTimeline } from '../../components/approval/ApprovalTimeline';
import { ReplacementReservationPanel } from '../inventory/delivery-notes/ReplacementReservationPanel';
import { OrderActivityTimeline } from './OrderActivityTimeline';
import { PrintableSalesOrder } from './PrintableSalesOrder';
import { Card, CardHeader, CardTitle, CardContent } from '../../components/ui/card';
import { Button } from '../../components/ui/button';
import { ConfirmButton } from '../../components/ui/confirm-button';
import { Badge } from '../../components/ui/badge';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '../../components/ui/dialog';
import { formatCurrency, formatDate, formatDateTime } from '../../utils/formatters';
import { cn } from '../../utils/cn';
import {
  canApproveOrder,
  canEscalateOrder,
  getAllowedEscalationTargets,
  canCancelOrder,
} from '../../rules/orderRules';
import {
  ShoppingCart,
  ArrowLeft,
  Printer,
  Edit,
  Send,
  CheckCircle,
  XCircle,
  ArrowUpRight,
  Ban,
  Clock,
  AlertTriangle,
  Building2,
  Calendar,
  CreditCard,
  Truck,
  PackageCheck,
  FileText,
  Boxes,
  ShieldAlert,
  Lock,
} from 'lucide-react';

export function OrderDetailPage() {
  const navigate = useNavigate();
  const { goBack, getChildState } = useNavigationContext('/orders');
  const { id } = useParams<{ id: string }>();
  const { currentUser } = useAuth();
  const isSalesRep = currentUser.role === 'SALES_REP';

  const {
    data: order = null,
    isLoading,
    isFetching,
    isFetchedAfterMount,
    error: queryError,
    refetch: refetchOrder,
  } = useOrderQuery(id);
  const loading = isLoading || (isFetching && !isFetchedAfterMount);
  const error = queryError instanceof Error ? queryError.message : queryError ? 'Failed to load order.' : null;
  const isForbidden = Boolean(
    queryError &&
      typeof queryError === 'object' &&
      'response' in queryError &&
      (queryError as { response?: { status?: number } }).response?.status === 403,
  );

  const submitOrderMutation = useSubmitOrder();
  const confirmCustomerPriceMutation = useConfirmCustomerPrice(id ?? '');
  const verifyOrderMutation = useVerifyOrder();
  const approveOrderMutation = useApproveOrder();
  const rejectOrderMutation = useRejectOrder();
  const escalateOrderMutation = useEscalateOrder();
  const cancelOrderMutation = useCancelOrder();
  const closeOrderMutation = useCloseOrder();

  const [orderInvoices, setOrderInvoices] = useState<InvoiceApi[]>([]);
  const [customer, setCustomer] = useState<Customer | null>(null);

  // Print Preview Dialog state
  const [isPrintModalOpen, setIsPrintModalOpen] = useState(false);

  // Close Order Dialog state (BR-05)
  const [isCloseOrderOpen, setIsCloseOrderOpen] = useState(false);
  const [closureType, setClosureType] = useState<'FULL' | 'PARTIAL'>('FULL');
  const [closureReasonCode, setClosureReasonCode] = useState<
    'CUSTOMER_CANCELLED' | 'OUT_OF_STOCK' | 'DISCONTINUED' | 'CREDIT_LIMIT_REDUCTION' | 'FORCE_MAJEURE' | 'FULFILLED_EARLY' | 'OTHER'
  >('CUSTOMER_CANCELLED');
  const [closureReasonNotes, setClosureReasonNotes] = useState('');
  const [isSubmittingClosure, setIsSubmittingClosure] = useState(false);

  // Dialog state
  const [actionType, setActionType] = useState<
    'APPROVE' | 'REJECT' | 'ESCALATE_SALES_MANAGER' | 'ESCALATE_MANAGER' | 'ESCALATE_DIRECTOR' | 'CANCEL' | null
  >(null);
  const [actionComment, setActionComment] = useState('');
  const [actionError, setActionError] = useState<string | null>(null);
  const [isActionSubmitting, setIsActionSubmitting] = useState(false);

  useEffect(() => {
    if (!order) {
      setCustomer(null);
      setOrderInvoices([]);
      return;
    }
    let cancelled = false;
    setCustomer(null);
    setOrderInvoices([]);

    async function loadRelatedData(data: SalesOrder) {
      try {
        const cust = await customerService.getCustomer(data.customerId);
        if (!cancelled && cust) setCustomer(cust);
      } catch {
        // ignore
      }
      try {
        const res = await invoicesApi.list({ orderId: data.id, limit: 100 });
        if (!cancelled) {
          setOrderInvoices(res.data);
        }
      } catch {
        // ignore
      }
    }

    loadRelatedData(order);
    return () => {
      cancelled = true;
    };
  }, [order]);

  const handleOpenProFormaPreview = () => {
    if (!order) return;
    navigate(`/orders/${encodeURIComponent(order.id)}/proforma-invoice`, {
      state: getChildState(),
    });
  };

  const handlePrint = () => {
    setIsPrintModalOpen(true);
  };

  const handleConfirmClose = async () => {
    if (!order) return;
    if (!closureReasonNotes.trim() || closureReasonNotes.trim().length < 5) {
      toast.error('A documented reason note of at least 5 characters is required for order closure.');
      return;
    }
    try {
      setIsSubmittingClosure(true);
      await closeOrderMutation.mutateAsync({
        id: order.id,
        payload: { remark: `${closureType} (${closureReasonCode}): ${closureReasonNotes.trim()}` },
      });
      toast.success(`Sales Order ${order.orderNumber} closed.`);
      setIsCloseOrderOpen(false);
      setClosureReasonNotes('');
      await refetchOrder();
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Failed to close Sales Order.'), {
        id: 'order-action-error',
      });
    } finally {
      setIsSubmittingClosure(false);
    }
  };

  const handleSubmitForApproval = async () => {
    if (!order) return;
    try {
      await submitOrderMutation.mutateAsync({ id: order.id, payload: {} });
      toast.success(`Sales Order ${order.orderNumber} submitted for approval.`);
      await refetchOrder();
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Failed to submit Sales Order for approval.'), {
        id: 'order-action-error',
      });
    }
  };

  const handleConfirmCustomerPrice = async () => {
    if (!order) return;
    try {
      await confirmCustomerPriceMutation.mutateAsync({ commercialRevision: order.commercialRevision ?? 1 });
      toast.success('Customer price confirmation recorded. The draft can now be submitted for approval.');
      await refetchOrder();
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Could not record customer price confirmation.'));
    }
  };

  const handleActionConfirm = async () => {
    if (!order || !actionType) return;
    try {
      setActionError(null);
      setIsActionSubmitting(true);
      if (actionType === 'APPROVE') {
        await approveOrderMutation.mutateAsync({
          id: order.id,
          payload: { remark: actionComment || 'Approved as requested.' },
        });
        toast.success(`Sales Order ${order.orderNumber} approved.`);
      } else if (actionType === 'REJECT') {
        await rejectOrderMutation.mutateAsync({
          id: order.id,
          payload: { remark: actionComment || 'Rejected.' },
        });
        toast.success(`Sales Order ${order.orderNumber} rejected.`);
      } else if (actionType === 'ESCALATE_SALES_MANAGER') {
        await verifyOrderMutation.mutateAsync({
          id: order.id,
          payload: { remark: actionComment || 'Reviewed by Area Manager and forwarded to Sales Manager.' },
        });
        toast.success(`Sales Order ${order.orderNumber} forwarded to Sales Manager.`);
      } else if (actionType === 'ESCALATE_MANAGER') {
        await escalateOrderMutation.mutateAsync({
          id: order.id,
          targetRole: 'MANAGER',
          payload: { remark: actionComment || 'Escalated to Manager.' },
        });
        toast.success(`Sales Order ${order.orderNumber} escalated to Manager.`);
      } else if (actionType === 'ESCALATE_DIRECTOR') {
        await escalateOrderMutation.mutateAsync({
          id: order.id,
          targetRole: 'DIRECTOR',
          payload: { remark: actionComment || 'Escalated to Director.' },
        });
        toast.success(`Sales Order ${order.orderNumber} escalated to Director.`);
      } else if (actionType === 'CANCEL') {
        await cancelOrderMutation.mutateAsync({
          id: order.id,
          payload: { remark: actionComment || 'Cancelled by user.' },
        });
        toast.success(`Sales Order ${order.orderNumber} cancelled.`);
      }
      setActionType(null);
      setActionComment('');
      setActionError(null);
      await refetchOrder();
    } catch (err) {
      const backendMessage = extractErrorMessage(
        err,
        'Unable to complete Sales Order action. Please try again.',
      );
      const isInsufficientStock =
        backendMessage.toLowerCase().includes('insufficient stock') ||
        backendMessage.toLowerCase().includes('available stock is insufficient');

      if (actionType === 'APPROVE' && isInsufficientStock) {
        const guidance =
          'Click "Edit Order First", adjust the order quantity based on available stock, and then try approving again.';
        const fullMessage = `${backendMessage}\n\n${guidance}`;
        setActionError(fullMessage);
        toast.error(
          <div className="space-y-1.5 text-xs">
            <div className="font-bold">Order Cannot Be Approved — Insufficient Stock</div>
            <div className="whitespace-pre-line">{backendMessage}</div>
            <div className="font-semibold pt-0.5">{guidance}</div>
          </div>,
          { id: 'order-action-error', duration: 12000 },
        );
      } else {
        setActionError(backendMessage);
        toast.error(backendMessage, { id: 'order-action-error', duration: 8000 });
      }
    } finally {
      setIsActionSubmitting(false);
    }
  };

  const handleFulfillmentAdvance = async (_nextStatus: OrderStatus) => {
    if (!order) return;
    if (isSalesRep) {
      toast.error('Permission Denied: Sales Representatives cannot advance warehouse fulfillment or dispatch orders.');
      return;
    }
    toast.info('Warehouse picking and dispatch are processed via Delivery Notes and Invoicing.');
  };

  if (loading) {
    return <div className="p-12 text-center text-xs text-slate-500">Loading order document...</div>;
  }

  if (error || !order) {
    return (
      <div className="p-12 text-center space-y-3">
        <AlertTriangle className="h-10 w-10 text-rose-500 mx-auto" />
        <h3 className="font-bold text-slate-800 text-sm">
          {isForbidden ? 'Access Denied' : 'Order Not Found'}
        </h3>
        <p className="text-xs text-slate-500">
          {isForbidden
            ? error || 'You do not have permission to view this Sales Order.'
            : error || 'The requested order could not be loaded.'}
        </p>
        <Button onClick={goBack} variant="outline" size="sm" className="mt-2">
          Back to Orders List
        </Button>
      </div>
    );
  }

  const isPendingOrSpecial =
    order.status === 'PENDING_APPROVAL' || order.status === 'SPECIAL_APPROVAL';

  const isAwaitingAreaManagerVerification =
    isPendingOrSpecial &&
    (order.approvalStage === 'AREA_MANAGER_REVIEW' ||
      order.currentApprovalOwnerRole === 'AREA_MANAGER');

  const userCanApprove =
    isPendingOrSpecial &&
    !isAwaitingAreaManagerVerification &&
    canApproveOrder(
      currentUser.role,
      order.currentApprovalOwnerRole || order.currentApproverRole || order.targetApproverRole,
      order.isSpecialApproval,
      ((order as { createdBy?: string }).createdBy || order.salesRepId) === currentUser.id
    );

  const canModifyOrCancelOrder = ['SALES_MANAGER', 'MANAGER', 'DIRECTOR'].includes(
    currentUser.role,
  );
  const userCanEscalate =
    isPendingOrSpecial &&
    order.approvalStage === 'SALES_MANAGER_APPROVAL' &&
    canEscalateOrder(currentUser.role);
  const allowedEscalations = userCanEscalate ? getAllowedEscalationTargets(currentUser.role) : [];
  const userCanCancel =
    canModifyOrCancelOrder &&
    canCancelOrder(order.status);

  return (
    <div className="space-y-6 w-full pb-12">
      {/* Top Navigation & Toolbar */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 print:hidden">
        <button
          onClick={goBack}
          className="hidden sm:flex items-center gap-1.5 text-xs text-slate-500 hover:text-slate-800"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to Sales Orders
        </button>

        <div className="flex flex-wrap items-center gap-2">
          {/* Print Button */}
          <Button
            variant="outline"
            size="sm"
            onClick={handlePrint}
            className="text-xs gap-1.5"
          >
            <Printer className="h-3.5 w-3.5 text-slate-500" />
            Print / PDF
          </Button>

          <Button
            variant="outline"
            size="sm"
            onClick={() => navigate(`/orders/${order.id}/activity-log`, { state: getChildState() })}
            className="text-xs gap-1.5 border-teal-300 text-teal-800 hover:bg-teal-50"
          >
            <Clock className="h-3.5 w-3.5 text-teal-600" />
            Full Activity Log
          </Button>

          {/* Edit (if DRAFT or pending approval, restricted to Sales Manager / Manager / Director) */}
          {canModifyOrCancelOrder && (order.status === 'DRAFT' || isPendingOrSpecial) && (
            <Button
              variant="outline"
              size="sm"
              onClick={() => navigate(`/orders/${order.id}/edit`, { state: getChildState() })}
              className="text-xs gap-1.5"
            >
              <Edit className="h-3.5 w-3.5" />
              {order.status === 'DRAFT' ? 'Edit Draft' : 'Edit Order'}
            </Button>
          )}

          {/* Submit for Approval (if DRAFT) */}
          {order.status === 'DRAFT' && (
            <>
            {order.requiresPriceConfirmation && (
              <ConfirmButton
                size="sm"
                dialogVariant="warning"
                confirmTitle="Record Customer Price Confirmation"
                confirmMessage={`Confirm that the customer has accepted the revised batch price shown on Sales Order ${order.orderNumber}.`}
                confirmText="Record Confirmation"
                onConfirm={handleConfirmCustomerPrice}
                disabled={confirmCustomerPriceMutation.isPending}
                className="bg-amber-600 hover:bg-amber-700 text-white text-xs gap-1.5"
              >
                <CheckCircle className="h-3.5 w-3.5" />
                Record Customer Confirmation
              </ConfirmButton>
            )}
            <ConfirmButton
              size="sm"
              disabled={Boolean(order.requiresPriceConfirmation)}
              title={order.requiresPriceConfirmation ? 'Record the customer’s confirmation of the revised batch price first.' : undefined}
              dialogVariant="warning"
              confirmTitle="Submit Sales Order"
              confirmMessage={`Submit Sales Order ${order.orderNumber} for manager approval?`}
              confirmText="Submit for Approval"
              onConfirm={handleSubmitForApproval}
              className="bg-primary hover:bg-primary-hover text-primary-foreground text-xs gap-1.5 shadow-xs"
            >
              <Send className="h-3.5 w-3.5" />
              Submit for Approval
            </ConfirmButton>
            </>
          )}

          {/* Area Manager Verification (Stage 1 — Verify only, never Approve) */}
          {isAwaitingAreaManagerVerification && currentUser.role === 'AREA_MANAGER' && (
            <Button
              size="sm"
              onClick={() => setActionType('ESCALATE_SALES_MANAGER')}
              className="bg-emerald-600 hover:bg-emerald-700 text-white text-xs gap-1.5 shadow-xs"
            >
              <CheckCircle className="h-3.5 w-3.5" />
              Verify Order
            </Button>
          )}

          {/* Sales Manager Approve disabled until Area Manager verification completes */}
          {isAwaitingAreaManagerVerification && currentUser.role === 'SALES_MANAGER' && (
            <Button
              size="sm"
              disabled
              title="Approve Order is disabled until Area Manager verification is completed."
              className="bg-slate-200 text-slate-500 text-xs gap-1.5 cursor-not-allowed"
            >
              <CheckCircle className="h-3.5 w-3.5" />
              Approve Order (Awaiting Verification)
            </Button>
          )}

          {/* Approve / Reject Actions */}
          {userCanApprove && (
            <Button
              size="sm"
              onClick={() => setActionType('APPROVE')}
              className="bg-emerald-600 hover:bg-emerald-700 text-white text-xs gap-1.5 shadow-xs"
            >
              <CheckCircle className="h-3.5 w-3.5" />
              Approve Order
            </Button>
          )}

          {isPendingOrSpecial &&
            (['SALES_MANAGER', 'MANAGER', 'DIRECTOR'].includes(currentUser.role) ||
              (isAwaitingAreaManagerVerification && currentUser.role === 'AREA_MANAGER')) && (
            <Button
              variant="outline"
              size="sm"
              onClick={() => setActionType('REJECT')}
              className="text-rose-700 border-rose-300 hover:bg-rose-50 text-xs gap-1.5"
            >
              <XCircle className="h-3.5 w-3.5 text-rose-600" />
              Reject
            </Button>
          )}

          {/* Escalation Options */}

          {allowedEscalations.includes('MANAGER') && (
            <Button
              variant="outline"
              size="sm"
              onClick={() => setActionType('ESCALATE_MANAGER')}
              className="text-sky-700 border-sky-300 hover:bg-primary-light text-xs gap-1.5"
            >
              <ArrowUpRight className="h-3.5 w-3.5 text-primary" />
              Escalate to Manager
            </Button>
          )}

          {allowedEscalations.includes('DIRECTOR') && (
            <Button
              variant="outline"
              size="sm"
              onClick={() => setActionType('ESCALATE_DIRECTOR')}
              className="text-purple-700 border-purple-300 hover:bg-purple-50 text-xs gap-1.5"
            >
              <ArrowUpRight className="h-3.5 w-3.5 text-purple-600" />
              Escalate to Director
            </Button>
          )}

          {/* Cancellation Option */}
          {userCanCancel && (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setActionType('CANCEL')}
              className="text-slate-500 hover:text-rose-600 text-xs gap-1"
            >
              <Ban className="h-3.5 w-3.5" />
              Cancel Order
            </Button>
          )}

          {/* Operational Pipeline Advance Buttons (Restricted: Sales Reps cannot pick, issue, invoice, or dispatch orders) */}
          {!isSalesRep && (
            <>
              {order.status === 'APPROVED' && (
                <Button
                  size="sm"
                  onClick={handleOpenProFormaPreview}
                  className="bg-purple-600 hover:bg-purple-700 text-white text-xs gap-1.5 shadow-sm font-semibold"
                >
                  <FileText className="h-3.5 w-3.5" />
                  Pro Forma Preview
                </Button>
              )}

              {order.status === 'PICKING' && (
                <>
                  <ConfirmButton
                    size="sm"
                    confirmTitle="Issue Goods from Warehouse"
                    confirmMessage={`Issue inventory for Order ${order.orderNumber}? Available warehouse stock will be decremented.`}
                    confirmText="Issue Goods"
                    onConfirm={() => handleFulfillmentAdvance('ISSUED')}
                    className="bg-primary hover:bg-primary-hover text-primary-foreground text-xs gap-1.5"
                  >
                    <PackageCheck className="h-3.5 w-3.5" />
                    Issue Goods
                  </ConfirmButton>
                  <Button
                    size="sm"
                    onClick={handleOpenProFormaPreview}
                    className="bg-purple-600 hover:bg-purple-700 text-white text-xs gap-1.5 shadow-sm font-semibold"
                  >
                    <FileText className="h-3.5 w-3.5" />
                    Pro Forma Preview
                  </Button>
                </>
              )}

              {order.status === 'PARTIALLY_ISSUED' && (
                <>
                  <ConfirmButton
                    size="sm"
                    confirmTitle="Complete Goods Issue"
                    confirmMessage={`Complete goods issue for remaining lines on Order ${order.orderNumber}?`}
                    confirmText="Complete Issue"
                    onConfirm={() => handleFulfillmentAdvance('ISSUED')}
                    className="bg-primary hover:bg-primary-hover text-primary-foreground text-xs gap-1.5"
                  >
                    <PackageCheck className="h-3.5 w-3.5" />
                    Complete Issue
                  </ConfirmButton>
                  <Button
                    size="sm"
                    onClick={handleOpenProFormaPreview}
                    className="bg-purple-600 hover:bg-purple-700 text-white text-xs gap-1.5 shadow-sm font-semibold"
                  >
                    <FileText className="h-3.5 w-3.5" />
                    Pro Forma Preview
                  </Button>
                </>
              )}

              {order.status === 'ISSUED' && (
                <Button
                  size="sm"
                  onClick={handleOpenProFormaPreview}
                  className="bg-purple-600 hover:bg-purple-700 text-white text-xs gap-1.5 shadow-sm font-semibold"
                >
                  <FileText className="h-3.5 w-3.5" />
                  Pro Forma Preview
                </Button>
              )}

              {order.status === 'PARTIALLY_INVOICED' && (
                <>
                  <Button
                    size="sm"
                    onClick={handleOpenProFormaPreview}
                    className="bg-purple-600 hover:bg-purple-700 text-white text-xs gap-1.5 shadow-sm"
                  >
                    <FileText className="h-3.5 w-3.5" />
                    Pro Forma Preview
                  </Button>
                  <ConfirmButton
                    size="sm"
                    confirmTitle="Dispatch Partial Delivery"
                    confirmMessage={`Dispatch partial delivery for Order ${order.orderNumber}?`}
                    confirmText="Dispatch Delivery"
                    onConfirm={() => handleFulfillmentAdvance('DISPATCHED')}
                    className="bg-teal-600 hover:bg-teal-700 text-white text-xs gap-1.5"
                  >
                    <Truck className="h-3.5 w-3.5" />
                    Dispatch Partial Delivery
                  </ConfirmButton>
                </>
              )}

              {order.status === 'INVOICED' && (
                <ConfirmButton
                  size="sm"
                  confirmTitle="Dispatch Order"
                  confirmMessage={`Dispatch Order ${order.orderNumber} for customer delivery?`}
                  confirmText="Dispatch Order"
                  onConfirm={() => handleFulfillmentAdvance('DISPATCHED')}
                  className="bg-teal-600 hover:bg-teal-700 text-white text-xs gap-1.5"
                >
                  <Truck className="h-3.5 w-3.5" />
                  Dispatch Order
                </ConfirmButton>
              )}

              {order.status === 'DISPATCHED' && (
                <ConfirmButton
                  size="sm"
                  confirmVariant="success"
                  confirmTitle="Mark Order Delivered"
                  confirmMessage={`Confirm customer delivery receipt for Order ${order.orderNumber}?`}
                  confirmText="Mark Delivered"
                  onConfirm={() => handleFulfillmentAdvance('DELIVERED')}
                  className="bg-emerald-700 hover:bg-emerald-800 text-white text-xs gap-1.5"
                >
                  <CheckCircle className="h-3.5 w-3.5" />
                  Mark Delivered
                </ConfirmButton>
              )}
            </>
          )}

          {/* Explicit Order Closure (BR-05) */}
          {['SALES_MANAGER', 'MANAGER', 'DIRECTOR'].includes(currentUser.role) &&
            ['APPROVED', 'DISPATCHED', 'PARTIALLY_DELIVERED', 'DELIVERED', 'COMPLETED'].includes(order.status) && (
              <Button
                size="sm"
                variant="outline"
                onClick={() => setIsCloseOrderOpen(true)}
                className="text-xs text-rose-700 hover:bg-rose-50 border-rose-200 gap-1.5 font-semibold"
              >
                <Lock className="h-3.5 w-3.5 text-rose-600" />
                Close Order
              </Button>
            )}

          {/* View invoices linked to the sales order */}
          {orderInvoices.length > 0 && (
            <Button
              size="sm"
              variant="outline"
              onClick={() => {
                if (orderInvoices.length === 1) {
                  navigate(`/invoices/${orderInvoices[0].id}`, { state: getChildState() });
                } else {
                  navigate(`/invoices?search=${encodeURIComponent(order.orderNumber)}`);
                }
              }}
              className="border-primary-border text-primary-text hover:bg-primary-light text-xs gap-1.5 font-semibold"
            >
              <FileText className="h-3.5 w-3.5" />
              {orderInvoices.length === 1 ? 'View Invoice' : `View Invoices (${orderInvoices.length})`}
            </Button>
          )}
        </div>
      </div>

      {/* Contextual Status Alerts */}
      {(order.isSpecialApproval || order.status === 'SPECIAL_APPROVAL') && (
        <div className="rounded-lg bg-amber-50 border-2 border-amber-400 p-4 shadow-sm flex items-start gap-3">
          <ShieldAlert className="h-6 w-6 text-amber-600 shrink-0 mt-0.5" />
          <div className="space-y-1.5 flex-1">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <h4 className="font-bold text-sm text-amber-950 tracking-wide">
                Special Approval Required
              </h4>
              <Badge variant="outline" className="bg-amber-100 text-amber-900 border-amber-300 text-xs font-semibold">
                Stage: {(order.currentApprovalOwnerRole || order.currentApproverRole || order.targetApproverRole || 'PENDING').replace(/_/g, ' ')}
              </Badge>
            </div>
            <p className="text-xs text-amber-900">
              This order triggered one or more Special Approval conditions and requires authorization:
            </p>
            {order.specialApprovalReasons.length > 0 ? (
              <ul className="list-disc pl-5 text-xs text-amber-950 space-y-1 pt-0.5 font-medium">
                {order.specialApprovalReasons.map((r, i) => (
                  <li key={i}>{r}</li>
                ))}
              </ul>
            ) : (
              <p className="text-xs text-amber-800 italic">
                Commercial or credit limit terms exceeded.
              </p>
            )}
          </div>
        </div>
      )}

      {order.status === 'PENDING_APPROVAL' && !order.isSpecialApproval && (
        <div className="rounded-lg bg-amber-50 border border-amber-200 p-4 text-xs text-amber-900 flex items-start gap-3">
          <Clock className="h-5 w-5 text-amber-600 shrink-0 mt-0.5" />
          <div className="space-y-1">
            <h4 className="font-semibold text-amber-900">
              {order.currentApprovalOwnerRole === 'AREA_MANAGER'
                ? 'Pending Area Manager Verification'
                : 'Pending Sales Manager Approval'}
            </h4>
            <p className="text-amber-800">
              {order.currentApprovalOwnerRole === 'AREA_MANAGER'
                ? 'Order is awaiting mandatory Area Manager verification before forwarding to the Sales Manager.'
                : 'Standard commercial terms order pending authorization by the Sales Manager.'}
            </p>
          </div>
        </div>
      )}

      {order.status === 'REJECTED' && (
        <div className="rounded-lg bg-rose-50 border border-rose-200 p-4 text-xs text-rose-900 flex items-start gap-3">
          <XCircle className="h-5 w-5 text-rose-600 shrink-0 mt-0.5" />
          <div>
            <h4 className="font-semibold">Sales Order Rejected</h4>
            <p className="mt-0.5">
              Rejected by {order.rejectedByName} on {formatDate(order.rejectedAt || '')}. Reason: "{order.rejectionReason}"
            </p>
          </div>
        </div>
      )}

      {order.status === 'CANCELLED' && (
        <div className="rounded-lg bg-slate-100 border border-slate-300 p-4 text-xs text-slate-700 flex items-start gap-3">
          <Ban className="h-5 w-5 text-slate-500 shrink-0 mt-0.5" />
          <div>
            <h4 className="font-semibold">Sales Order Cancelled</h4>
            <p className="mt-0.5">
              Cancelled on {formatDate(order.cancelledAt || '')}. Reason: "{order.cancellationReason}"
            </p>
          </div>
        </div>
      )}

      {order.status === 'CLOSED' && (
        <div className="rounded-lg bg-slate-100 border border-slate-300 p-4 text-xs text-slate-800 flex items-start gap-3 shadow-2xs">
          <Lock className="h-5 w-5 text-slate-600 shrink-0 mt-0.5" />
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <h4 className="font-bold text-slate-900">
                Sales Order Closed ({order.closureType || 'FULL'} CLOSURE)
              </h4>
              <Badge variant="outline" className="text-[10px] bg-white font-mono">
                {order.closureReasonCode || 'CLOSED'}
              </Badge>
            </div>
            <p className="text-slate-600">
              Closed by <strong>{order.closedByName || 'Management'}</strong> on {formatDate(order.closedAt || '')}.
            </p>
            {order.closureReason && (
              <p className="text-slate-700 italic mt-1 bg-white p-2 rounded border border-slate-200">
                "{order.closureReason}"
              </p>
            )}
            <p className="text-slate-500 text-[11px] mt-1">
              This order is closed. Further invoicing and fulfillment are locked. Existing invoices and delivery notes are permanently archived.
            </p>
          </div>
        </div>
      )}

      {/* Enterprise Order Document Card */}
      {((order.replacementPendingCount ?? 0) > 0 ||
        (order.replacementSummary?.required ?? 0) > 0) && (() => {
        const issues = order.replacementStockIssues ?? [];
        const outOfStock = issues.filter((item) => item.availableReplacementQuantity <= 0);
        const partialStock = issues.filter(
          (item) => item.availableReplacementQuantity > 0 && item.availableReplacementQuantity < item.awaitingQuantity,
        );
        const hasNoStock = outOfStock.length > 0;
        const requiredCount =
          order.replacementSummary?.required ?? (order.replacementPendingCount ?? 0);
        const reservedCount =
          (order.replacementSummary?.reserved ?? 0) +
          (order.replacementSummary?.dispatched ?? 0);
        const awaitingCount =
          order.replacementSummary?.awaitingReservation ??
          (order.replacementPendingCount ?? 0);
        const canManageReplacements = ['SALES_MANAGER', 'MANAGER', 'DIRECTOR'].includes(
          currentUser.role,
        );
        return (
          <div className="space-y-4">
            {awaitingCount > 0 && (
              <div
                role="alert"
                className={
                  hasNoStock
                    ? 'flex items-start gap-3 rounded-xl border border-rose-300 bg-rose-50 p-4 text-rose-950'
                    : 'flex items-start gap-3 rounded-xl border border-amber-300 bg-amber-50 p-4 text-amber-950'
                }
              >
                <AlertTriangle
                  className={
                    hasNoStock
                      ? 'mt-0.5 h-5 w-5 shrink-0 text-rose-600'
                      : 'mt-0.5 h-5 w-5 shrink-0 text-amber-700'
                  }
                />
                <div className="space-y-1.5">
                  <p className="font-semibold">
                    {hasNoStock
                      ? `Replacement cannot be reserved — No available replacement units in any batch (${awaitingCount} pending)`
                      : `Replacement status — Required: ${requiredCount} · Reserved: ${reservedCount} · Pending: ${awaitingCount}`}
                  </p>
                  <p className={hasNoStock ? 'text-sm text-rose-800' : 'text-sm text-amber-800'}>
                    {hasNoStock
                      ? 'Returned units cannot be reserved because there are currently no available replacement units in any eligible stock batch.'
                      : partialStock.length > 0
                        ? 'Returned units are awaiting replacement reservation, and available stock is lower than the pending quantity.'
                        : 'Approved delivery returns are awaiting batch-wise replacement reservation.'}
                  </p>
                  {issues.length > 0 && (
                    <ul className="mt-1 space-y-1 text-xs">
                      {issues.map((item) => (
                        <li
                          key={item.productId}
                          className={
                            item.availableReplacementQuantity <= 0
                              ? 'font-medium text-rose-900'
                              : 'text-amber-900'
                          }
                        >
                          {item.productName} {item.sku ? `(${item.sku})` : ''} — {item.awaitingQuantity} awaiting replacement,{' '}
                          {item.availableReplacementQuantity <= 0
                            ? '0 available in any batch'
                            : `${item.availableReplacementQuantity} available across ${item.eligibleBatchCount} batch${item.eligibleBatchCount === 1 ? '' : 'es'}`}
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>
            )}

            {((order.pendingReplacementUnits?.length ?? 0) > 0 ||
              (order.reservedReplacementBatches?.length ?? 0) > 0) && (
              <ReplacementReservationPanel
                scopeKey={`order:${order.id}`}
                units={order.pendingReplacementUnits ?? []}
                reservedBatches={order.reservedReplacementBatches ?? []}
                summary={{
                  required: requiredCount,
                  reserved: reservedCount,
                  awaiting: awaitingCount,
                }}
                canReserve={canManageReplacements}
                canDefer={canManageReplacements}
                canClose={canManageReplacements}
                showDeliveryNoteBadge
                onActionSuccess={() => {
                  void refetchOrder();
                }}
              />
            )}
          </div>
        );
      })()}
      <Card className="border border-slate-200 shadow-sm overflow-hidden bg-white">
        {/* Document Header */}
        <div className="p-4 sm:p-6 border-b border-slate-200 bg-slate-50/50 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 sm:gap-3 flex-wrap">
              <span className="text-lg sm:text-xl font-semibold font-mono text-slate-900 tabular-nums whitespace-nowrap shrink-0">{order.orderNumber}</span>
              <div className="shrink-0">
                <OrderStatusBadge status={order.status} isSpecialApproval={order.isSpecialApproval} />
              </div>
            </div>
            <div className="text-xs text-slate-500 mt-1 flex flex-wrap items-center gap-2 sm:gap-4">
              <span>Date: {formatDate(order.createdAt)}</span>
              <span>Rep: {order.salesRepNameSnapshot}</span>
              {order.customerPoNumber && <span>PO Ref: {order.customerPoNumber}</span>}
              {order.quotationNumber && (
                <span className="text-primary font-medium">
                  Converted from: {order.quotationNumber}
                </span>
              )}
            </div>
          </div>

          <div className="text-left md:text-right pt-2 md:pt-0 border-t md:border-t-0 border-slate-200/80">
            <span className="text-xs font-medium text-slate-500 block">Total Order Value</span>
            <span className="text-xl sm:text-2xl font-semibold font-mono text-primary tabular-nums">
              {formatCurrency(order.totalAmount)}
            </span>
          </div>
        </div>

        {/* Customer & Credit Snapshot at Time of Order */}
        <div className="p-6 grid grid-cols-1 md:grid-cols-3 gap-6 border-b border-slate-200">
          <div>
            <h4 className="text-xs font-semibold text-slate-500 mb-2">
              Customer Snapshot
            </h4>
            <div className="space-y-1 text-xs">
              <div className="font-semibold text-slate-900 flex items-center justify-between">
                <span>{order.customerNameSnapshot}</span>
                <Badge
                  variant={
                    (customer ? normalizeCustomerLoyaltyLevel(customer) : 'NEW') === 'PLATINUM'
                      ? 'purple'
                      : (customer ? normalizeCustomerLoyaltyLevel(customer) : 'NEW') === 'PREMIUM'
                      ? 'info'
                      : 'secondary'
                  }
                  className="text-[10px] font-bold"
                >
                  Loyalty: {customer ? normalizeCustomerLoyaltyLevel(customer) : 'NEW'}
                </Badge>
              </div>
              <div className="text-slate-500 font-mono">Code: {order.customerCodeSnapshot}</div>
              <div className="text-slate-600">{order.customerPhoneSnapshot}</div>
              <div className="text-[11px] text-slate-500 mt-1">
                Standard Permitted Discount:{' '}
                <strong className="text-slate-800">
                  {order.loyaltyDiscountLimitSnapshot !== undefined
                    ? `${order.loyaltyDiscountLimitSnapshot}%`
                    : 'Product-configured'}
                </strong>
              </div>
              {order.customerAddressSnapshot && (
                <div className="text-slate-500 text-xs mt-1">{order.customerAddressSnapshot}</div>
              )}
            </div>
          </div>

          <div>
            <h4 className="text-xs font-semibold text-slate-500 mb-2">
              Credit Terms at Order
            </h4>
            <div className="space-y-1 text-xs text-slate-600">
              <div className="flex justify-between">
                <span>Credit Limit:</span>
                <span className="font-mono font-semibold tabular-nums">{formatCurrency(order.customerCreditLimitSnapshot)}</span>
              </div>
              <div className="flex justify-between">
                <span>Prior Outstanding:</span>
                <span className="font-mono tabular-nums">{formatCurrency(order.customerOutstandingSnapshot)}</span>
              </div>
              <div className="flex justify-between">
                <span>Requested Terms:</span>
                <span className="font-semibold text-slate-800">{order.requestedCreditDays} Days Credit</span>
              </div>
              <div className="flex justify-between">
                <span>Standard Limit:</span>
                <span>{order.customerCreditDaysSnapshot} Days</span>
              </div>
            </div>
          </div>

          <div>
            <h4 className="text-xs font-semibold text-slate-500 mb-2">
              Delivery Information
            </h4>
            <div className="space-y-1 text-xs text-slate-600">
              <div>
                <span className="font-medium text-slate-700">Destination:</span>
                <p className="mt-0.5 text-slate-800">{order.deliveryAddress}</p>
              </div>
              {order.requestedDeliveryDate && (
                <div className="pt-1">
                  <span className="font-medium text-slate-700">Requested Date:</span>{' '}
                  {formatDate(order.requestedDeliveryDate)}
                </div>
              )}
              {order.paymentTerms && (
                <div>
                  <span className="font-medium text-slate-700">Terms:</span> {order.paymentTerms}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Itemized Lines */}
        <div className="p-3.5 sm:p-6">
          <div className="flex items-center justify-between mb-3">
            <h4 className="text-sm font-semibold text-slate-800">
              Itemized Order Lines
            </h4>
            <span className="text-xs text-slate-400 font-medium">
              {order.items.length} {order.items.length === 1 ? 'Line Item' : 'Line Items'}
            </span>
          </div>

          {order.requiresPriceConfirmation && (
            <div className="mb-3 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
              Revised batch pricing is awaiting customer confirmation. Communicate the batch-specific prices and record confirmation before submitting this draft.
            </div>
          )}

          {/* 1. Mobile Item Cards (Visible on mobile, hidden on md+) */}
          <div className="block md:hidden space-y-3">
            {order.items.map((it) => (
              <div
                key={it.id}
                className="rounded-xl border border-slate-200/90 bg-white p-3 shadow-2xs space-y-2.5"
              >
                {/* Header: Name + Line Total */}
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <div className="font-semibold text-xs text-slate-900 leading-snug">
                      {it.productNameSnapshot}
                    </div>
                    {it.batchNumberSnapshot && (
                      <div className="mt-1 text-[10px] font-medium text-indigo-700">Batch {it.batchNumberSnapshot}</div>
                    )}
                    <div className="text-[11px] text-slate-400 font-mono mt-0.5">
                      {it.skuSnapshot} {it.uomSnapshot && `• ${it.uomSnapshot}`}
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <div className="text-xs font-bold text-slate-900 font-mono tabular-nums">
                      {formatCurrency(it.lineTotal)}
                    </div>
                    <div className="text-[10px] text-slate-400">
                      Line Total
                    </div>
                  </div>
                </div>

                {it.requiresSpecialApproval && (
                  <div className="text-[10.5px] text-amber-800 bg-amber-50 border border-amber-200 px-2 py-0.5 rounded font-medium">
                    {it.specialApprovalReason || 'Excess discount'}
                  </div>
                )}

                {/* Grid breakdown */}
                <div className="grid grid-cols-2 gap-2 text-xs pt-2 border-t border-slate-100 bg-slate-50/70 p-2 rounded-lg">
                  <div>
                    <span className="text-[10px] text-slate-400 block uppercase font-medium">Unit Price</span>
                    <span className="font-mono font-semibold text-slate-700 tabular-nums">
                      {formatCurrency(it.unitPriceSnapshot)}
                    </span>
                  </div>
                  <div>
                    <span className="text-[10px] text-slate-400 block uppercase font-medium">Quantity</span>
                    <span className="font-mono font-bold text-slate-900 tabular-nums">
                      {it.orderedQuantity} {it.uomSnapshot || 'Units'}
                    </span>
                  </div>
                  <div>
                    <span className="text-[10px] text-slate-400 block uppercase font-medium">Fulfillment</span>
                    <span className="text-[11px] text-slate-700 tabular-nums">
                      Appr: {it.approvedQuantity} | Iss: {it.issuedQuantity}
                    </span>
                  </div>
                  <div>
                    <span className="text-[10px] text-slate-400 block uppercase font-medium">Discount</span>
                    <span className="text-[11px] font-mono text-slate-700">
                      {it.discountPercentage}% (-{formatCurrency(it.discountAmount)})
                    </span>
                  </div>
                </div>
              </div>
            ))}
          </div>

          {/* 2. Desktop Itemized Table (Hidden on mobile, block on md+) */}
          <div className="hidden md:block rounded-lg border border-slate-200 overflow-x-auto">
            <table className="w-full text-[13px] tabular-nums">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 text-[12.5px]">
                <tr>
                  <th className="py-2.5 px-4 text-left font-semibold">Product Snapshot</th>
                  <th className="py-2.5 px-3 text-right font-semibold">Unit Price</th>
                  <th className="py-2.5 px-3 text-center font-semibold">Ordered</th>
                  <th className="py-2.5 px-3 text-center font-semibold text-purple-700 bg-purple-50/50">Invoiced / Rem</th>
                  <th className="py-2.5 px-3 text-center font-semibold">Issued</th>
                  <th className="py-2.5 px-3 text-center font-semibold">Requested vs Permitted Disc</th>
                  <th className="py-2.5 px-3 text-right font-semibold">Margin Impact</th>
                  <th className="py-2.5 px-4 text-right font-semibold">Line Total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {order.items.map((it) => {
                  const permittedDisc = order.loyaltyDiscountLimitSnapshot ?? 5;
                  const isExcess = it.discountPercentage > permittedDisc;
                  const netUnit = it.unitPriceSnapshot * (1 - it.discountPercentage / 100);
                  const estCost = it.unitPriceSnapshot * 0.70;
                  const marginAmt = netUnit - estCost;
                  const marginPct = netUnit > 0 ? (marginAmt / netUnit) * 100 : 0;

                  return (
                    <tr key={it.id} className="hover:bg-slate-50/60">
                      <td className="py-3 px-4">
                        <div className="font-semibold text-slate-900">{it.productNameSnapshot}</div>
                        {it.batchNumberSnapshot && (
                          <div className="mt-1 text-[10px] font-medium text-indigo-700">Batch {it.batchNumberSnapshot}</div>
                        )}
                        <div className="text-xs text-slate-400 font-mono">
                          {it.skuSnapshot} {it.uomSnapshot && `• ${it.uomSnapshot}`}
                        </div>
                        {it.requiresSpecialApproval && (
                          <span className="inline-block mt-1 text-xs text-amber-800 bg-amber-100 px-1.5 py-0.5 rounded font-medium">
                            {it.specialApprovalReason || 'Excess discount'}
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-3 text-right font-mono text-slate-700 tabular-nums">
                        {formatCurrency(it.unitPriceSnapshot)}
                      </td>
                      <td className="py-3 px-3 text-center font-semibold text-slate-900 tabular-nums">
                        {it.orderedQuantity}
                      </td>
                      <td className="py-3 px-3 text-center tabular-nums bg-purple-50/30">
                        <span className="font-semibold text-purple-900">
                          {it.invoicedQuantity ?? it.issuedQuantity}
                        </span>
                        <span className="text-slate-400 mx-1">/</span>
                        <span className="text-slate-600 font-mono">
                          {it.remainingQuantity ?? Math.max(0, it.orderedQuantity - it.issuedQuantity)}
                        </span>
                      </td>
                      <td className="py-3 px-3 text-center text-slate-700 tabular-nums">
                        {it.issuedQuantity}
                      </td>
                      <td className="py-3 px-3 text-center font-medium tabular-nums">
                        <div className="font-semibold text-slate-900">{it.discountPercentage}%</div>
                        <span className="text-[10px] text-slate-400 block font-normal">
                          Permitted: {permittedDisc}%
                        </span>
                        {isExcess && (
                          <span className="inline-block text-[9.5px] font-bold text-amber-800 bg-amber-50 border border-amber-300 rounded px-1 py-0.5 mt-0.5 whitespace-nowrap">
                            +{it.discountPercentage - permittedDisc}% Excess
                          </span>
                        )}
                        {it.discountApprovalStatus === 'PENDING_APPROVAL' && (
                          <span className="inline-block text-[10px] font-semibold text-amber-700 bg-amber-50 border border-amber-200 rounded px-1.5 py-0.5 mt-0.5 whitespace-nowrap">
                            Pending Management Approval
                          </span>
                        )}
                        {it.discountApprovalStatus === 'APPROVED' && (
                          <span className="inline-block text-[10px] font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 rounded px-1.5 py-0.5 mt-0.5 whitespace-nowrap">
                            Discount Approved
                          </span>
                        )}
                        {it.discountApprovalStatus === 'REJECTED' && (
                          <span className="inline-block text-[10px] font-semibold text-rose-700 bg-rose-50 border border-rose-200 rounded px-1.5 py-0.5 mt-0.5 whitespace-nowrap">
                            Discount Rejected
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-3 text-right tabular-nums">
                        <span className={`font-semibold text-xs ${marginPct >= 20 ? 'text-emerald-700' : 'text-amber-700'}`}>
                          {marginPct.toFixed(1)}%
                        </span>
                        <span className="block text-[10px] text-slate-400 font-mono">
                          {formatCurrency(marginAmt * (it.orderedQuantity || 1))}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right font-mono font-semibold text-slate-900 tabular-nums">
                        {formatCurrency(it.lineTotal)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>


          {/* Financial Totals */}
          <div className="mt-4 flex flex-col items-end text-xs space-y-1.5 w-full">
            <div className="w-full sm:w-72 space-y-1.5 ml-auto bg-slate-50/80 p-3.5 rounded-xl border border-slate-200/80">
              <div className="flex justify-between text-slate-600">
                <span>Subtotal:</span>
                <span className="font-mono font-medium tabular-nums">{formatCurrency(order.subtotal)}</span>
              </div>
              <div className="flex justify-between text-emerald-600">
                <span>Applied Discount:</span>
                <span className="font-mono font-medium tabular-nums">- {formatCurrency(order.discountAmount)}</span>
              </div>
              <div className="flex justify-between border-t border-slate-300 pt-2 font-bold text-sm text-slate-900">
                <span>Grand Total:</span>
                <span className="font-mono font-bold text-primary tabular-nums">{formatCurrency(order.totalAmount)}</span>
              </div>
            </div>
          </div>
        </div>

        {/* Approval Box & Order Activity Timeline */}
        <div className="border-t border-slate-200 bg-slate-50/50 p-4 sm:p-6 print:hidden">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h4 className="relative text-sm font-bold text-slate-800 flex items-center gap-1.5">
                <Clock className="h-4 w-4 text-primary" />
                Order Activity Log &amp; Lifecycle Timeline
                <span className="sr-only">Approval Timeline & State History</span>
              </h4>
              <p className="text-xs text-slate-500 mt-0.5">
                Chronological record of approvals, modifications, reservations, dispatch, and billing.
              </p>
            </div>
            {order.targetApproverRole && isPendingOrSpecial && (
              <span className="text-xs text-amber-800 bg-amber-50 border border-amber-200 px-2 py-1 rounded-md font-semibold">
                Pending Approval: <strong className="text-slate-900">{order.currentApproverRole || order.targetApproverRole}</strong>
              </span>
            )}
          </div>

          <OrderActivityTimeline
            order={order}
            compactHeader={true}
            onOrderUpdated={() => {
              refetchOrder();
            }}
          />
        </div>
      </Card>

      {/* Action Dialog Modal */}
      {actionType && (
        <Dialog
          open={!!actionType}
          onOpenChange={() => {
            setActionType(null);
            setActionError(null);
          }}
        >
          <DialogContent className="sm:max-w-md">
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2 text-slate-900">
                {actionType === 'APPROVE' && <CheckCircle className="h-5 w-5 text-emerald-600" />}
                {actionType === 'REJECT' && <XCircle className="h-5 w-5 text-rose-600" />}
                {(actionType === 'ESCALATE_SALES_MANAGER' || actionType === 'ESCALATE_MANAGER' || actionType === 'ESCALATE_DIRECTOR') && (
                  <ArrowUpRight className="h-5 w-5 text-primary" />
                )}
                {actionType === 'CANCEL' && <Ban className="h-5 w-5 text-slate-600" />}
                {actionType === 'APPROVE' && 'Approve Sales Order'}
                {actionType === 'REJECT' && 'Reject Sales Order'}
                {actionType === 'ESCALATE_SALES_MANAGER' && 'Verify Sales Order'}
                {actionType === 'ESCALATE_MANAGER' && 'Escalate Order to Manager'}
                {actionType === 'ESCALATE_DIRECTOR' && 'Escalate Order to Director'}
                {actionType === 'CANCEL' && 'Cancel Sales Order'}
              </DialogTitle>
              <DialogDescription>
                {actionType === 'APPROVE' && `Confirm commercial approval for ${order.orderNumber}.`}
                {actionType === 'REJECT' && `Enter rejection reason for order ${order.orderNumber}.`}
                {actionType === 'ESCALATE_SALES_MANAGER' && `Verify ${order.orderNumber} and forward to Sales Manager for approval.`}
                {actionType === 'ESCALATE_MANAGER' && `Escalate ${order.orderNumber} to Manager for commercial review.`}
                {actionType === 'ESCALATE_DIRECTOR' && `Escalate ${order.orderNumber} to Director for executive decision.`}
                {actionType === 'CANCEL' && `Confirm cancellation of order ${order.orderNumber}.`}
              </DialogDescription>
            </DialogHeader>

            <div className="py-2 space-y-3">
              {actionError && (
                <div className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs text-rose-800 space-y-1">
                  <div className="font-bold flex items-center gap-1.5 text-rose-900">
                    <AlertTriangle className="h-4 w-4 shrink-0 text-rose-600" />
                    <span>Approval Failed</span>
                  </div>
                  <div className="whitespace-pre-line leading-relaxed">{actionError}</div>
                </div>
              )}
              <div>
                <label className="block text-[13px] font-medium text-slate-700 mb-1.5">
                {actionType === 'APPROVE' ? 'Approval Notes (Optional)' : 'Explanatory Reason (Required)'}
              </label>
              <textarea
                value={actionComment}
                onChange={(e) => setActionComment(e.target.value)}
                placeholder={
                  actionType === 'APPROVE'
                    ? 'e.g. Terms reviewed and accepted.'
                    : actionType === 'REJECT'
                    ? 'e.g. Credit limit breach cannot be accommodated.'
                    : actionType === 'CANCEL'
                    ? 'e.g. Customer cancelled purchase order.'
                    : actionType === 'ESCALATE_SALES_MANAGER'
                    ? 'e.g. Area performance reviewed; recommending Sales Manager approval.'
                    : 'e.g. Exceeds standard discount parameters; requesting senior management override.'
                }
                rows={3}
                className="w-full rounded-md border border-slate-200 p-2 text-sm focus:ring-1 focus:ring-primary"
              />
              </div>
            </div>

            <DialogFooter className="flex items-center justify-between gap-2 flex-wrap sm:flex-nowrap">
              {actionType === 'APPROVE' && canModifyOrCancelOrder && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    setActionType(null);
                    navigate(`/orders/${order.id}/edit?action=approve`, { state: getChildState() });
                  }}
                  className="text-xs gap-1.5 text-primary border-primary/30 hover:bg-primary/5 mr-auto"
                >
                  <Edit className="h-3.5 w-3.5" />
                  Edit Order First
                </Button>
              )}
              <div className="flex items-center gap-2 ml-auto">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    setActionType(null);
                    setActionError(null);
                  }}
                  disabled={isActionSubmitting}
                >
                  Cancel
                </Button>
                <Button
                  size="sm"
                  onClick={handleActionConfirm}
                  disabled={
                    isActionSubmitting ||
                    ((actionType === 'REJECT' || actionType === 'CANCEL' || actionType === 'ESCALATE_MANAGER' || actionType === 'ESCALATE_DIRECTOR') &&
                      actionComment.trim().length < 3)
                  }
                  className={
                    actionType === 'APPROVE'
                      ? 'bg-emerald-600 hover:bg-emerald-700 text-white'
                      : actionType === 'REJECT'
                      ? 'bg-rose-600 hover:bg-rose-700 text-white'
                      : actionType === 'CANCEL'
                      ? 'bg-slate-700 hover:bg-slate-800 text-white'
                      : 'bg-primary hover:bg-primary-hover text-primary-foreground'
                  }
                >
                  {isActionSubmitting ? 'Processing...' : 'Confirm Action'}
                </Button>
              </div>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}
      {/* Close Order Dialog Modal (BR-05) */}
      <Dialog open={isCloseOrderOpen} onOpenChange={setIsCloseOrderOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-rose-800">
              <Lock className="h-5 w-5 text-rose-600" />
              Close Sales Order ({order.orderNumber})
            </DialogTitle>
            <DialogDescription>
              Explicitly close this order. Closing prevents further billing and delivery while preserving all historical audit records.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-3.5 py-2">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Closure Type
              </label>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setClosureType('FULL')}
                  className={cn(
                    'p-2.5 rounded-lg border text-left text-xs transition-colors',
                    closureType === 'FULL'
                      ? 'border-primary bg-primary/5 text-primary-text font-semibold'
                      : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                  )}
                >
                  <div className="font-semibold">Full Closure</div>
                  <div className="text-[11px] text-slate-500 font-normal mt-0.5">
                    Cancel remaining items and finalize order completely.
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => setClosureType('PARTIAL')}
                  className={cn(
                    'p-2.5 rounded-lg border text-left text-xs transition-colors',
                    closureType === 'PARTIAL'
                      ? 'border-primary bg-primary/5 text-primary-text font-semibold'
                      : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                  )}
                >
                  <div className="font-semibold">Partial Closure</div>
                  <div className="text-[11px] text-slate-500 font-normal mt-0.5">
                    Keep fulfilled lines, close unfulfilled remaining lines.
                  </div>
                </button>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Closure Reason Code <span className="text-rose-500">*</span>
              </label>
              <select
                value={closureReasonCode}
                onChange={(e) => setClosureReasonCode(e.target.value as any)}
                className="w-full rounded-md border border-slate-200 bg-white p-2 text-xs font-medium text-slate-800 focus:ring-1 focus:ring-primary"
              >
                <option value="REMAINING_ITEMS_RETURNED">Remaining Items Returned & Will Not Be Delivered</option>
                <option value="CUSTOMER_CANCELLED">Customer Cancelled Request</option>
                <option value="OUT_OF_STOCK">Stock Depleted / Out of Stock</option>
                <option value="DISCONTINUED">Item Discontinued by Manufacturer</option>
                <option value="CREDIT_LIMIT_REDUCTION">Credit Limit Restricted / Risk</option>
                <option value="FULFILLED_EARLY">Fulfilled Early / Balance Waived</option>
                <option value="FORCE_MAJEURE">Force Majeure / Import Interruption</option>
                <option value="OTHER">Other Commercial Reason</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Documented Reason Notes <span className="text-rose-500">* (Min 5 chars)</span>
              </label>
              <textarea
                value={closureReasonNotes}
                onChange={(e) => setClosureReasonNotes(e.target.value)}
                placeholder="Enter audit-compliant explanation for closing this order..."
                rows={3}
                className="w-full rounded-md border border-slate-200 p-2 text-xs focus:ring-1 focus:ring-primary"
              />
              <span className="text-[11px] text-slate-400 block mt-0.5">
                {closureReasonNotes.length}/5 minimum characters required for audit trail.
              </span>
            </div>
          </div>

          <DialogFooter>
            <Button
              variant="outline"
              size="sm"
              onClick={() => setIsCloseOrderOpen(false)}
              disabled={isSubmittingClosure}
            >
              Cancel
            </Button>
            <Button
              size="sm"
              onClick={handleConfirmClose}
              disabled={isSubmittingClosure || closureReasonNotes.trim().length < 5}
              className="bg-rose-600 hover:bg-rose-700 text-white font-semibold gap-1.5"
            >
              <Lock className="h-3.5 w-3.5" />
              {isSubmittingClosure ? 'Closing Order...' : 'Confirm Order Closure'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Official Sales Order Print Preview Modal */}
      {order && (
        <PrintableSalesOrder
          order={order}
          open={isPrintModalOpen}
          onOpenChange={setIsPrintModalOpen}
        />
      )}
    </div>
  );
}
