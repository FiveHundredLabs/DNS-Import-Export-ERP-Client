import { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useNavigationContext } from '../../hooks/useSmartBack';
import { useAuth } from '../../hooks/useAuth';
import { useQuotations } from '../../hooks/useQuotations';
import { quotationsApi } from '../../api/quotations/quotations.api';
import { whatsAppService } from '../../services/WhatsAppService';
import { printerService } from '../../services/PrinterService';
import { pdfService } from '../../services/PdfService';
import { Quotation } from '../../types/quotation';
import { QuotationStatusBadge } from './QuotationStatusBadge';
import { toast } from 'sonner';
import { Card, CardHeader, CardTitle, CardContent } from '../../components/ui/card';
import { Button } from '../../components/ui/button';
import { ConfirmButton } from '../../components/ui/confirm-button';
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from '../../components/ui/table';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '../../components/ui/dialog';
import { formatCurrency, formatDate } from '../../utils/formatters';
import {
  FileSpreadsheet,
  ArrowLeft,
  Share2,
  Printer,
  Download,
  ShoppingCart,
  CheckCircle,
  XCircle,
  Clock,
  Send,
  Edit,
  ShieldCheck,
  Building2,
  User,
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
      const data = await quotationsApi.getById(id);
      if (!data) {
        setError('Quotation document not found.');
      } else {
        setQuotation(data);
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to load quotation.');
    } finally {
      setLoading(false);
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
          {/* WhatsApp Button */}
          <Button
            variant="outline"
            size="sm"
            onClick={() => whatsAppService.shareQuotation(quotation)}
            className="text-xs gap-1.5 text-emerald-700 border-emerald-200 hover:bg-emerald-50"
          >
            <Share2 className="h-3.5 w-3.5 text-emerald-600" />
            Send via WhatsApp
          </Button>

          {/* Print Button */}
          <Button
            variant="outline"
            size="sm"
            onClick={() => printerService.printQuotation(quotation)}
            className="text-xs gap-1.5 text-slate-700"
          >
            <Printer className="h-3.5 w-3.5 text-slate-500" />
            Print
          </Button>

          {/* PDF Download Button */}
          <Button
            variant="outline"
            size="sm"
            onClick={() => pdfService.downloadQuotationPdf(quotation)}
            className="text-xs gap-1.5 text-slate-700"
          >
            <Download className="h-3.5 w-3.5 text-slate-500" />
            Download PDF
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

      {/* Main Quotation Document Container */}
      <Card className="shadow-sm border border-slate-200 bg-white">
        <CardContent className="p-4 sm:p-8 space-y-6">
          {/* Document Header */}
          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 border-b border-slate-200 pb-6">
            <div className="flex items-start gap-3.5">
              <div className="h-12 w-12 rounded-lg bg-white border border-slate-200 p-1 shadow-2xs flex items-center justify-center shrink-0 overflow-hidden">
                <img src="/logo.png" alt="DNS Logo" className="h-full w-full object-contain" />
              </div>
              <div>
                <h2 className="text-2xl font-semibold text-slate-900 tracking-tight">DNS IMPORT & EXPORT (PVT) LTD</h2>
              <p className="text-xs text-slate-500 font-medium mt-0.5">
                Authorized Electrical, Automation & Industrial Wholesale Distributor
              </p>
              <p className="text-xs text-slate-500 mt-1">
                142 First Cross Street, Colombo 11, Sri Lanka | Tel: +94 11 234 5678
              </p>
              <p className="text-xs text-slate-400">VAT Registration No: 109847291-7000</p>
            </div>
            </div>

            <div className="text-left sm:text-right space-y-1">
              <span className="text-xs font-medium text-slate-500 block">
                Official Commercial Document
              </span>
              <div className="text-xl font-semibold font-mono text-primary tabular-nums whitespace-nowrap shrink-0">
                {quotation.quotationNumber}
              </div>
              <div className="pt-1 shrink-0">
                <QuotationStatusBadge status={quotation.status} />
              </div>
              <div className="text-xs text-slate-500 pt-2">
                <span>Date Issued: </span>
                <strong className="text-slate-700 font-medium">{formatDate(quotation.createdAt)}</strong>
              </div>
              <div className="text-xs text-rose-600">
                <span>Valid Until: </span>
                <strong className="font-semibold">{quotation.validUntil}</strong>
              </div>
              {quotation.creditDays !== undefined && (
                <div className="text-xs text-slate-600">
                  <span>Credit Terms: </span>
                  <strong className="font-semibold text-slate-800">{quotation.creditDays} Days</strong>
                </div>
              )}
            </div>
          </div>

          {/* Customer & Rep Meta Box */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 rounded-lg bg-slate-50/80 border border-slate-200 p-4 text-xs">
            <div>
              <div className="flex items-center gap-1.5 font-medium text-xs text-slate-500 mb-1">
                <Building2 className="h-3.5 w-3.5 text-primary" />
                Quoted Customer / Dealer
              </div>
              <h4 className="font-semibold text-slate-900 text-sm">{quotation.customerNameSnapshot}</h4>
              <p className="text-slate-500 mt-0.5">Dealer Code: <span className="font-mono">{quotation.customerCodeSnapshot}</span></p>
              {quotation.customerAddressSnapshot && (
                <p className="text-slate-600 mt-0.5">{quotation.customerAddressSnapshot}</p>
              )}
              <p className="text-slate-600 mt-0.5">Contact: {quotation.customerPhoneSnapshot}</p>
            </div>

            <div className="sm:text-right">
              <div className="flex items-center gap-1.5 font-medium text-xs text-slate-500 mb-1 sm:justify-end">
                <User className="h-3.5 w-3.5 text-primary" />
                Sales Representative
              </div>
              <h4 className="font-semibold text-slate-900 text-sm">{quotation.salesRepNameSnapshot}</h4>
              <p className="text-slate-500 mt-0.5">Commercial Sales Division</p>
              <p className="text-slate-500 mt-0.5">Ref: Territory Western Central</p>
            </div>
          </div>

          {/* Line Items Snapshot Table */}
          <div className="rounded-lg border border-slate-200 overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow className="bg-slate-50">
                  <TableHead className="w-12 text-center">#</TableHead>
                  <TableHead>Item & Description</TableHead>
                  <TableHead className="w-20 text-center">Qty</TableHead>
                  <TableHead className="w-28 text-right">List Price</TableHead>
                  <TableHead className="w-20 text-right">Disc %</TableHead>
                  <TableHead className="w-24 text-right">
                    {quotation.taxEnabled !== false && quotation.taxAmount > 0
                      ? `VAT (${quotation.taxRatePercentage ?? 18}%)`
                      : 'Tax (0%)'}
                  </TableHead>
                  <TableHead className="w-32 text-right">Line Total</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {quotation.items.map((it, idx) => (
                  <TableRow key={it.id || idx}>
                    <TableCell className="text-center text-[13px] text-slate-400 tabular-nums">{idx + 1}</TableCell>
                    <TableCell>
                      <div className="font-semibold text-[13px] text-slate-900">{it.productNameSnapshot}</div>
                      <div className="font-mono text-xs text-slate-500">
                        SKU: {it.skuSnapshot} {it.requiresApproval && <span className="text-amber-600 font-sans ml-1 font-medium">(Approval Required)</span>}
                      </div>
                    </TableCell>
                    <TableCell className="text-center text-[13px] text-slate-700 tabular-nums">
                      {it.quantity} {it.uomSnapshot || 'pcs'}
                    </TableCell>
                    <TableCell className="text-right font-mono text-[13px] text-slate-700 tabular-nums">
                      {formatCurrency(it.unitPriceSnapshot)}
                    </TableCell>
                    <TableCell className="text-right font-mono text-[13px] text-slate-700 tabular-nums">
                      <div>{it.discountPercentage}%</div>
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
                    </TableCell>
                    <TableCell className="text-right font-mono text-[13px] text-slate-500 tabular-nums">
                      {formatCurrency(it.taxAmount)}
                    </TableCell>
                    <TableCell className="text-right font-mono text-[13px] font-semibold text-slate-900 tabular-nums">
                      {formatCurrency(it.lineTotal)}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>

          {/* Financial Breakdown & Totals */}
          <div className="flex flex-col sm:flex-row justify-between gap-6 pt-2">
            <div className="flex-1 space-y-3 text-xs text-slate-600">
              <div>
                <strong className="block text-slate-800 font-semibold mb-1">Standard Terms & Conditions:</strong>
                <p className="leading-relaxed bg-slate-50 p-2.5 rounded border border-slate-200 text-xs">
                  {quotation.termsAndConditions || 'Payment within agreed credit period. Prices valid until validity date.'}
                </p>
              </div>

              {quotation.notes && (
                <div>
                  <strong className="block text-slate-800 font-semibold mb-1">Special Notes / Remarks:</strong>
                  <p className="text-xs text-slate-600 bg-slate-50 p-2 rounded border border-slate-200">
                    {quotation.notes}
                  </p>
                </div>
              )}
            </div>

            <div className="w-full sm:w-80 space-y-2 text-xs">
              <div className="flex justify-between text-slate-600 py-1">
                <span>Subtotal (List Price):</span>
                <span className="font-mono font-medium tabular-nums">{formatCurrency(quotation.subtotal)}</span>
              </div>

              <div className="flex justify-between text-emerald-600 py-1">
                <span>Total Applied Discount:</span>
                <span className="font-mono font-medium tabular-nums">- {formatCurrency(quotation.discountAmount)}</span>
              </div>

              <div className="flex justify-between text-slate-600 py-1">
                <span>
                  {quotation.taxEnabled !== false && quotation.taxAmount > 0
                    ? `VAT (${quotation.taxRatePercentage ?? 18}% Included):`
                    : 'Tax:'}
                </span>
                <span className="font-mono font-medium tabular-nums">{formatCurrency(quotation.taxAmount)}</span>
              </div>

              <div className="border-t-2 border-slate-900 pt-2 flex justify-between font-semibold text-base text-slate-900">
                <span>Grand Total:</span>
                <span className="text-primary font-mono font-semibold tabular-nums">{formatCurrency(quotation.totalAmount)}</span>
              </div>
            </div>
          </div>
        </CardContent>
      </Card>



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
