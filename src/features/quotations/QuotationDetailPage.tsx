import { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useNavigationContext } from '../../hooks/useSmartBack';
import { useAuth } from '../../hooks/useAuth';
import { useQuotations } from '../../hooks/useQuotations';
import { quotationsApi } from '../../api/quotations/quotations.api';
import { SendWhatsAppButton } from '../../components/common/SendWhatsAppButton';
import { Quotation } from '../../types/quotation';
import type { QuotationDocumentData } from '../../api/quotations/quotations.types';
import { QuotationStatusBadge } from './QuotationStatusBadge';
import { QuotationPrintDocument, printQuotationDocument } from './QuotationPrintDocument';
import { toast } from 'sonner';
import { Button } from '../../components/ui/button';
import { ConfirmButton } from '../../components/ui/confirm-button';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '../../components/ui/dialog';
import { formatDate } from '../../utils/formatters';
import {
  ArrowLeft,
  Share2,
  Printer,
  ShoppingCart,
  CheckCircle,
  XCircle,
  Clock,
  Send,
  Edit,
  AlertTriangle,
} from 'lucide-react';

export function QuotationDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { goBack, getChildState } = useNavigationContext('/quotations');
  const { currentUser } = useAuth();
  const {
    approveQuotation,
    rejectQuotation,
    submitForApproval,
    issueQuotation,
    convertToSalesOrder,
  } = useQuotations();

  const [quotation, setQuotation] = useState<Quotation | null>(null);
  const [printData, setPrintData] = useState<QuotationDocumentData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [isConverting, setIsConverting] = useState(false);

  const handleConvertToOrder = async () => {
    if (!quotation) return;
    try {
      setIsConverting(true);
      const res = await convertToSalesOrder(quotation.id, {
        deliveryAddress: quotation.customerAddressSnapshot,
        deliveryDate: new Date(Date.now() + 3 * 86400000).toISOString().split('T')[0],
      });
      toast.success(
        `Quotation ${quotation.quotationNumber} successfully converted to Sales Order ${res.orderNumber}!`,
        {
          action: {
            label: 'View Order',
            onClick: () => navigate(`/orders/${res.id || res.orderNumber}`),
          },
        }
      );
      await fetchQuotation();
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Failed to convert quotation to order.');
    } finally {
      setIsConverting(false);
    }
  };

  // Approval / Rejection dialog state
  const [actionType, setActionType] = useState<'APPROVE' | 'REJECT' | null>(null);
  const [actionComment, setActionComment] = useState('');
  const [isActionSubmitting, setIsActionSubmitting] = useState(false);

  const fetchQuotation = async () => {
    if (!id) return;
    try {
      setLoading(true);
      setError(null);
      const data = await quotationsApi.getDocumentData(id);
      if (!data.quotation) {
        setError('Quotation document not found.');
      } else {
        setQuotation(data.quotation);
        setPrintData(data);
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to load quotation.');
    } finally {
      setLoading(false);
    }
  };

  const handlePrintQuotation = async () => {
    if (!printData) {
      toast.error('Quotation document details are not available yet.');
      return;
    }
    try {
      await printQuotationDocument();
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Quotation could not be opened for printing.');
    }
  };

  useEffect(() => {
    fetchQuotation();
  }, [id]);

  const canApproveOrReject =
    ['SALES_MANAGER', 'MANAGER', 'DIRECTOR'].includes(currentUser.role) &&
    quotation?.status === 'PENDING_APPROVAL';

  const handleActionConfirm = async () => {
    if (!quotation || !actionType) return;
    try {
      setIsActionSubmitting(true);
      if (actionType === 'APPROVE') {
        await approveQuotation(quotation.id, actionComment || 'Approved by commercial authority.');
      } else {
        await rejectQuotation(quotation.id, actionComment || 'Rejected by commercial authority.');
      }
      setActionType(null);
      setActionComment('');
      await fetchQuotation();
    } catch (err: unknown) {
      alert(err instanceof Error ? err.message : 'Action failed.');
    } finally {
      setIsActionSubmitting(false);
    }
  };

  const handleSubmitForApproval = async () => {
    if (!quotation) return;
    try {
      setLoading(true);
      await submitForApproval(quotation.id, 'Quotation submitted for discount approval.');
      await fetchQuotation();
    } catch (err: unknown) {
      alert(err instanceof Error ? err.message : 'Submission failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleIssueQuotation = async () => {
    if (!quotation) return;
    try {
      setLoading(true);
      await issueQuotation(quotation.id);
      await fetchQuotation();
    } catch (err: unknown) {
      alert(err instanceof Error ? err.message : 'Issuing quotation failed.');
    } finally {
      setLoading(false);
    }
  };

  if (loading) {
    return <div className="p-12 text-center text-xs text-slate-500">Loading quotation document...</div>;
  }

  if (error || !quotation) {
    return (
      <div className="p-12 text-center space-y-3">
        <AlertTriangle className="h-10 w-10 text-rose-500 mx-auto" />
        <h3 className="font-bold text-slate-800 text-sm">Quotation Not Found</h3>
        <p className="text-xs text-slate-500">{error || 'The requested quotation could not be loaded.'}</p>
        <Button onClick={goBack} variant="outline" size="sm" className="mt-2">
          Back to Quotations List
        </Button>
      </div>
    );
  }

  return (
    <div className="space-y-6 w-full">
      {/* Top Navigation & Action Toolbar */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <button
          onClick={goBack}
          className="flex items-center gap-1.5 text-xs text-slate-500 hover:text-slate-800"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to Quotations List
        </button>

        <div className="flex flex-wrap items-center gap-2">
          {/* WhatsApp Button — enabled for approved/converted quotations with real public share link */}
          {(quotation.status === 'APPROVED' || quotation.status === 'CONVERTED') && (
            <SendWhatsAppButton
              documentType="QUOTATION"
              documentId={quotation.id}
              fallbackPhone={quotation.customerPhoneSnapshot}
              fallbackRecipientName={quotation.customerNameSnapshot}
              size="sm"
            />
          )}

          {/* Print Button */}
          <Button
            variant="outline"
            size="sm"
            onClick={() => void handlePrintQuotation()}
            className="text-xs gap-1.5 text-slate-700"
          >
            <Printer className="h-3.5 w-3.5 text-slate-500" />
            Print / Save PDF
          </Button>

          {/* Edit (if DRAFT) */}
          {quotation.status === 'DRAFT' && (
            <Button
              variant="outline"
              size="sm"
              onClick={() => navigate(`/quotations/${quotation.id}/edit`, { state: getChildState() })}
              className="text-xs gap-1.5"
            >
              <Edit className="h-3.5 w-3.5" />
              Edit Draft
            </Button>
          )}

          {/* Issue Quotation (if DRAFT and standard authority) */}
          {quotation.status === 'DRAFT' && !quotation.requiresApproval && (
            <ConfirmButton
              size="sm"
              confirmVariant="success"
              confirmTitle="Issue Quotation"
              confirmMessage={`Issue official Quotation ${quotation.quotationNumber} to ${quotation.customerNameSnapshot}?`}
              confirmText="Issue Quotation"
              onConfirm={handleIssueQuotation}
              className="bg-emerald-600 hover:bg-emerald-700 text-white text-xs gap-1.5"
            >
              <CheckCircle className="h-3.5 w-3.5" />
              Issue Quotation
            </ConfirmButton>
          )}

          {/* Submit for Approval (if DRAFT) */}
          {quotation.status === 'DRAFT' && quotation.requiresApproval && (
            <ConfirmButton
              size="sm"
              dialogVariant="warning"
              confirmTitle="Submit Quotation for Approval"
              confirmMessage={`Submit Quotation ${quotation.quotationNumber} (${quotation.approvalReason || 'exceeding configured credit days or loyalty discount limits'}) to Sales Manager for approval?`}
              confirmText="Submit for Approval"
              onConfirm={handleSubmitForApproval}
              className="bg-amber-600 hover:bg-amber-700 text-white text-xs gap-1.5"
            >
              <Send className="h-3.5 w-3.5" />
              Submit for Approval
            </ConfirmButton>
          )}

          {/* Approve / Reject (for Managers when PENDING_APPROVAL) */}
          {canApproveOrReject && (
            <>
              <Button
                size="sm"
                onClick={() => setActionType('APPROVE')}
                className="bg-emerald-600 hover:bg-emerald-700 text-white text-xs gap-1.5"
              >
                <CheckCircle className="h-3.5 w-3.5" />
                Approve Quotation
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={() => setActionType('REJECT')}
                className="text-rose-700 border-rose-300 hover:bg-rose-50 text-xs gap-1.5"
              >
                <XCircle className="h-3.5 w-3.5 text-rose-600" />
                Reject
              </Button>
            </>
          )}

          {/* Convert to Sales Order (if APPROVED and not expired) */}
          {quotation.status === 'APPROVED' && (
            <ConfirmButton
              size="sm"
              confirmTitle="Convert to Sales Order"
              confirmMessage={`Convert approved Quotation ${quotation.quotationNumber} into an official Sales Order? Line items and pricing snapshots will be locked.`}
              confirmText="Convert to Order"
              disabled={isConverting}
              onConfirm={handleConvertToOrder}
              className="bg-primary hover:bg-primary-hover text-primary-foreground text-xs gap-1.5 shadow-xs"
            >
              <ShoppingCart className="h-3.5 w-3.5" />
              {isConverting ? 'Converting...' : 'Convert to Sales Order'}
            </ConfirmButton>
          )}
        </div>
      </div>

      {/* Contextual Status Alerts */}
      {quotation.status === 'PENDING_APPROVAL' && (
        <div className="rounded-lg bg-amber-50 border border-amber-200 p-4 text-xs text-amber-900 flex items-start gap-3">
          <Clock className="h-5 w-5 text-amber-600 shrink-0 mt-0.5" />
          <div className="space-y-1">
            <h4 className="font-bold text-amber-900">Quotation Pending Special Discount Approval</h4>
            <p className="text-amber-800">
              This quotation contains line items with discount percentages exceeding the sales representative authority limit (5%).
              It has been routed to the <strong>Sales Manager</strong> for commercial review.
            </p>
            {quotation.approvalReason && (
              <p className="font-mono text-[11px] text-amber-950 bg-amber-100/60 p-1.5 rounded mt-1">
                Reason: {quotation.approvalReason}
              </p>
            )}
          </div>
        </div>
      )}

      {quotation.status === 'CONVERTED' && (
        <div className="rounded-lg bg-primary-light border border-primary-border p-4 text-xs text-blue-900 flex items-start gap-3">
          <CheckCircle className="h-5 w-5 text-primary shrink-0 mt-0.5" />
          <div>
            <h4 className="font-bold text-blue-900">Converted to Sales Order</h4>
            <p className="text-blue-800 mt-0.5">
              This quotation was converted to Sales Order{' '}
              <span className="font-mono font-bold">{quotation.convertedOrderNumber}</span> on{' '}
              {quotation.convertedAt ? formatDate(quotation.convertedAt) : 'recently'}. Historical price snapshots are locked.
            </p>
            {quotation.convertedToOrderId && (
              <Button
                variant="outline"
                size="sm"
                onClick={() => navigate(`/orders/${quotation.convertedToOrderId}`, { state: getChildState() })}
                className="mt-2 text-xs border-blue-300 text-blue-800 hover:bg-blue-100"
              >
                View Sales Order
              </Button>
            )}
          </div>
        </div>
      )}

      {quotation.status === 'REJECTED' && (
        <div className="rounded-lg bg-rose-50 border border-rose-200 p-4 text-xs text-rose-900 flex items-start gap-3">
          <XCircle className="h-5 w-5 text-rose-600 shrink-0 mt-0.5" />
          <div>
            <h4 className="font-bold text-rose-900">Quotation Rejected</h4>
            <p className="text-rose-800 mt-0.5">
              Rejected by {quotation.rejectedByName || 'Sales Manager'}: {quotation.rejectionReason || 'Discount terms not accepted.'}
            </p>
          </div>
        </div>
      )}

      {/* Customer-facing quotation document preview */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-sm font-semibold text-slate-800">Quotation Preview</h2>
          <QuotationStatusBadge status={quotation.status} />
        </div>
        {printData && <QuotationPrintDocument data={printData} preview />}
      </section>
      {/* Approval / Rejection Comment Modal */}
      {actionType && (
        <Dialog open={!!actionType} onOpenChange={() => setActionType(null)}>
          <DialogContent className="sm:max-w-md">
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2 text-slate-900">
                {actionType === 'APPROVE' ? (
                  <>
                    <CheckCircle className="h-5 w-5 text-emerald-600" />
                    Approve Quotation
                  </>
                ) : (
                  <>
                    <XCircle className="h-5 w-5 text-rose-600" />
                    Reject Quotation
                  </>
                )}
              </DialogTitle>
              <DialogDescription>
                {actionType === 'APPROVE'
                  ? `Confirm approval for quotation ${quotation.quotationNumber} with special discount.`
                  : `State reason for rejecting quotation ${quotation.quotationNumber}.`}
              </DialogDescription>
            </DialogHeader>

            <div className="py-2">
              <label className="block text-[13px] font-medium text-slate-700 mb-1.5">
                {actionType === 'APPROVE' ? 'Approval Notes (Optional)' : 'Rejection Reason (Required)'}
              </label>
              <textarea
                value={actionComment}
                onChange={(e) => setActionComment(e.target.value)}
                placeholder={
                  actionType === 'APPROVE'
                    ? 'e.g. Approved in accordance with customer annual commitment.'
                    : 'e.g. Requested 12% discount exceeds commercial margin limit.'
                }
                rows={3}
                className="w-full rounded-md border border-slate-200 p-2 text-sm focus:ring-1 focus:ring-primary"
              />
            </div>

            <DialogFooter>
              <Button variant="outline" size="sm" onClick={() => setActionType(null)} disabled={isActionSubmitting}>
                Cancel
              </Button>
              <Button
                size="sm"
                onClick={handleActionConfirm}
                disabled={isActionSubmitting || (actionType === 'REJECT' && !actionComment.trim())}
                className={actionType === 'APPROVE' ? 'bg-emerald-600 hover:bg-emerald-700 text-white' : 'bg-rose-600 hover:bg-rose-700 text-white'}
              >
                {isActionSubmitting ? 'Processing...' : actionType === 'APPROVE' ? 'Confirm Approval' : 'Confirm Rejection'}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}
    </div>
  );
}
