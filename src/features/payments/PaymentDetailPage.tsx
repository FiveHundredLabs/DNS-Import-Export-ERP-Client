import { ConfirmButton } from '../../components/ui/confirm-button';
import { extractErrorMessage } from '../../api/client';
import { useAuth } from '../../hooks/useAuth';
import { FinanceLink } from '../finance/components/FinanceLink';
import { DocumentExportActions } from '../../components/common/DocumentExportActions';
import React, { useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useSmartBack } from '../../hooks/useSmartBack';
import { useApproveInvoicePayment, useInvoicePayment } from '../../api/invoice-payments/invoice-payments.hooks';
import { CollectionReceiptModal } from './components/CollectionReceiptModal';
import {
  CollectionReceiptPayload,
  collectionReceiptDocument,
  downloadCollectionReceiptPdf,
} from '../../services/CollectionReceiptService';
import { SendWhatsAppButton } from '../../components/common/SendWhatsAppButton';
import { Button } from '../../components/ui/button';
import { Badge } from '../../components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '../../components/ui/card';
import { formatCurrency, formatDate, formatDateTime } from '../../utils/formatters';
import { toast } from 'sonner';
import {
  ArrowLeft,
  Building,
  Clock,
  CreditCard,
  FileDown,
  FileText,
  Printer,
  UserCheck,
} from 'lucide-react';

export function PaymentDetailPage({ backPath = '/payments' }: { backPath?: string }) {
  const { id = '' } = useParams<{ id: string }>();
  const goBack = useSmartBack(backPath);
  const { data: payment, isLoading } = useInvoicePayment(id);
  const { currentUser, role, hasPermission } = useAuth();
  const approval = useApproveInvoicePayment();
  const financeDetail = backPath === '/finance/collections';
  const [receiptOpen, setReceiptOpen] = useState(false);

  const receiptPayload = useMemo<CollectionReceiptPayload | null>(() => {
    if (!payment) return null;
    const customerName =
      payment.invoice?.customer?.displayName ||
      payment.invoice?.customer?.companyName ||
      payment.invoice?.customerName ||
      'Customer';
    return {
      receiptNumber: financeDetail
        ? payment.paymentNumber || payment.batchReceiptNumber || payment.id
        : payment.batchReceiptNumber || payment.paymentNumber || payment.id,
      collectionDate: payment.collectionDate || payment.createdAt,
      customerName,
      customerCode: payment.invoice?.customer?.customerCode ?? null,
      customerPhone: payment.invoice?.customer?.primaryContactNumber ?? null,
      customerWhatsapp: payment.invoice?.customer?.whatsappNumber ?? null,
      collectorName: payment.collector?.fullName || 'Collector',
      totalAmount: Number(payment.amount ?? 0),
      remainingCustomerBalance:
        payment.invoice?.balanceAmount !== undefined
          ? Number(payment.invoice.balanceAmount)
          : undefined,
      lines: [
        {
          invoiceId: payment.invoiceId,
          invoiceNumber: payment.invoice?.invoiceNumber || payment.invoiceId,
          paymentNumber: payment.paymentNumber || payment.id,
          paymentMethod: payment.paymentMethod,
          amount: Number(payment.amount ?? 0),
          referenceNumber: payment.referenceNumber,
          transferDate: payment.transferDate,
          chequeNumber: payment.chequeNumber,
          chequeDate: payment.chequeDate,
        },
      ],
    };
  }, [payment, financeDetail]);

  if (isLoading) {
    return (
      <div className="p-6 text-center text-sm text-slate-500">
        Loading payment collection details...
      </div>
    );
  }

  if (!payment || !receiptPayload) {
    return (
      <div className="p-12 text-center max-w-md mx-auto space-y-3">
        <h2 className="text-base font-bold text-slate-900">Payment Not Found</h2>
        <p className="text-xs text-slate-500">
          The requested payment receipt record could not be found or is outside your territory.
        </p>
        <Link to={backPath} className="text-primary text-xs font-semibold underline block">
          {backPath === '/payments' ? 'Return to Daily Handover & Payments' : 'Return to Sales Collection Tracking'}
        </Link>
      </div>
    );
  }

  const financeCollector = ['FINANCE_MANAGER', 'FINANCE_OFFICER'].includes(payment.collector?.role?.code ?? '');
  const isDirectPending = financeDetail && financeCollector && payment.status === 'PENDING' &&
    payment.handoverStatus === 'NOT_HANDED_OVER' && !payment.handoverProcessedAt;
  const canApproveOwnCollection = ['DIRECTOR', 'MANAGER'].includes(role ?? '');
  const canApproveDirect = isDirectPending && hasPermission('payments:approve') &&
    Boolean(currentUser?.id) &&
    (payment.collector?.id !== currentUser?.id || canApproveOwnCollection);
  const handoverLabel = isDirectPending ? 'Awaiting Finance approval' :
    payment.handoverStatus === 'HANDED_OVER'
      ? 'Handed Over / Received by Finance'
      : payment.handoverStatus === 'HANDOVER_REQUESTED'
        ? 'Handover Requested'
        : 'Collected – Not Yet Handed Over';

  return (
    <div className="p-3 sm:p-6 max-w-4xl mx-auto space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <Button type="button" variant="outline" size="sm" onClick={goBack}>
            <ArrowLeft className="h-4 w-4 mr-1" /> Back
          </Button>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h1 className="text-lg font-bold font-mono text-slate-900">
                {payment.paymentNumber || payment.receiptNumber}
              </h1>
              <Badge
                variant={
                  payment.status === 'APPROVED'
                    ? 'success'
                    : payment.status === 'REJECTED' || payment.status === 'BOUNCED'
                      ? 'destructive'
                      : 'warning'
                }
              >
                {payment.status}
              </Badge>
              <Badge
                variant={
                  payment.handoverStatus === 'HANDED_OVER'
                    ? 'success'
                    : payment.handoverStatus === 'HANDOVER_REQUESTED'
                      ? 'info'
                      : 'warning'
                }
              >
                {handoverLabel}
              </Badge>
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              Collected on {formatDateTime(payment.collectionDate)}
              {financeDetail && payment.batchReceiptNumber && payment.batchReceiptNumber !== payment.paymentNumber && (
                <span className="block">Allocation from receipt {payment.batchReceiptNumber}</span>
              )}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {backPath === '/finance/collections' ? (
            <DocumentExportActions load={() => collectionReceiptDocument(receiptPayload)} />
          ) : (
            <>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setReceiptOpen(true)}
                className="gap-1.5 text-xs"
              >
                <Printer className="h-3.5 w-3.5" /> Thermal Receipt
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => {
                  const file = downloadCollectionReceiptPdf(receiptPayload);
                  toast.success(`Downloaded ${file}`);
                }}
                className="gap-1.5 text-xs"
              >
                <FileDown className="h-3.5 w-3.5" /> Save PDF
              </Button>
            </>
          )}
          <SendWhatsAppButton
            documentType="PAYMENT_RECEIPT"
            documentId={payment.batchReceiptNumber || payment.id}
            fallbackPhone={receiptPayload.customerWhatsapp || receiptPayload.customerPhone}
            fallbackRecipientName={receiptPayload.customerName}
            size="sm"
          />
        </div>
      </div>

      {isDirectPending && (
        <section className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm">
          <div>
            <p className="font-medium">Recorded by Finance</p>
            <p className="text-muted-foreground">Review and approve this payment before it posts.</p>
            {approval.isError && <p role="alert" className="text-destructive">{extractErrorMessage(approval.error)}</p>}
          </div>
          {canApproveDirect && (
            <ConfirmButton variant="success" confirmTitle={payment.paymentMethod === 'CHEQUE' ? 'Receive cheque into the vault?' : 'Approve this payment?'}
              confirmMessage={payment.paymentMethod === 'CHEQUE' ? 'Receiving the cheque posts the linked allocations and adds the cheque to the PDC Vault.' : 'Approval posts this payment and updates the invoice balance.'}
              confirmLabel={payment.paymentMethod === 'CHEQUE' ? 'Receive cheque' : 'Approve payment'}
              disabled={approval.isPending}
              onConfirm={async () => { await approval.mutateAsync({ id }); }}>
              {payment.paymentMethod === 'CHEQUE' ? 'Receive cheque' : 'Approve payment'}
            </ConfirmButton>
          )}
        </section>
      )}
      {financeDetail && payment.handoverStatus === 'HANDOVER_REQUESTED' && payment.handoverNumber && hasPermission('payments:approve') && (
        <FinanceLink variant="outline" fromLabel="Payment details" to={`/finance/income?${new URLSearchParams({ tab: 'handovers', handover: payment.handoverNumber })}`}>Review this handover</FinanceLink>
      )}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm flex items-center gap-2">
              <CreditCard className="h-4 w-4 text-primary" /> Collection Details
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-xs">
            <div className="flex justify-between">
              <span className="text-slate-500">Collected Amount</span>
              <span className="font-bold text-base text-slate-900 tabular-nums">
                {formatCurrency(Number(payment.amount))}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">Payment Method</span>
              <span className="font-semibold">{payment.paymentMethod.replace('_', ' ')}</span>
            </div>
            {payment.paymentMethod === 'BANK_TRANSFER' && (
              <>
                <div className="flex justify-between">
                  <span className="text-slate-500">Transfer Reference</span>
                  <span className="font-mono font-semibold">{payment.referenceNumber || '-'}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Transfer Date</span>
                  <span>{payment.transferDate ? formatDate(payment.transferDate) : '-'}</span>
                </div>
              </>
            )}
            {payment.paymentMethod === 'CHEQUE' && (
              <>
                <div className="flex justify-between">
                  <span className="text-slate-500">Cheque Number</span>
                  <span className="font-mono font-semibold">{payment.chequeNumber || '-'}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Cheque Date</span>
                  <span>{payment.chequeDate ? formatDate(payment.chequeDate) : '-'}</span>
                </div>
              </>
            )}
            {payment.batchReceiptNumber && (
              <div className="flex justify-between">
                <span className="text-slate-500">Bulk Receipt Ref</span>
                <span className="font-mono">{payment.batchReceiptNumber}</span>
              </div>
            )}
            {payment.notes && (
              <div className="pt-1 border-t border-slate-100">
                <span className="text-slate-500 block">Notes:</span>
                <p className="text-slate-800 mt-0.5">{payment.notes}</p>
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm flex items-center gap-2">
              <Building className="h-4 w-4 text-primary" /> Customer, Collector &amp; Handover
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-xs">
            <div className="flex justify-between">
              <span className="text-slate-500">Customer</span>
              <span className="font-bold text-slate-900">{receiptPayload.customerName}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">Invoice</span>
              <Link
                to={`/invoices/${payment.invoiceId}`}
                className="font-mono font-semibold text-primary hover:underline flex items-center gap-1"
              >
                <FileText className="h-3.5 w-3.5" />
                {payment.invoice?.invoiceNumber}
              </Link>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">Collected By</span>
              <span className="font-semibold inline-flex items-center gap-1">
                <UserCheck className="h-3.5 w-3.5 text-primary" />
                {payment.collector?.fullName || 'Collector'}
                {payment.collector?.role?.name ? ` (${payment.collector.role.name})` : ''}
              </span>
            </div>
            {payment.handoverNumber && (
              <div className="flex justify-between">
                <span className="text-slate-500">Handover Number</span>
                <span className="font-mono font-semibold">{payment.handoverNumber}</span>
              </div>
            )}
            {payment.handoverRecipient && (
              <div className="flex justify-between">
                <span className="text-slate-500">Finance Recipient</span>
                <span className="font-semibold">{payment.handoverRecipient.fullName}</span>
              </div>
            )}
            {payment.handoverRequestedAt && (
              <div className="flex justify-between">
                <span className="text-slate-500">Handover Requested</span>
                <span className="inline-flex items-center gap-1">
                  <Clock className="h-3.5 w-3.5 text-slate-400" />
                  {formatDateTime(payment.handoverRequestedAt)}
                </span>
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      <CollectionReceiptModal
        open={receiptOpen}
        onClose={() => setReceiptOpen(false)}
        receipt={receiptPayload}
      />
    </div>
  );
}
