import { useEffect, useMemo, useState } from 'react';
import { flushSync } from 'react-dom';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { AlertCircle, AlertTriangle, Check, Clock3, FileText, Lock, Printer, Save, ShieldAlert, X } from 'lucide-react';
import { toast } from 'sonner';
import { Badge } from '../../components/ui/badge';
import { Button } from '../../components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '../../components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '../../components/ui/dialog';
import { Input } from '../../components/ui/input';
import { PageHeader } from '../../components/common/PageHeader';
import { SendWhatsAppButton } from '../../components/common/SendWhatsAppButton';
import { Textarea } from '../../components/ui/textarea';
import { useAuth } from '../../hooks/useAuth';
import { useInvoice, useInvoiceApprovalAction, useInvoicePdfData, useIssueInvoice, useUpdateInvoiceDraft } from '../../api/invoices/invoices.hooks';
import type { CreditLimitCheckDetails, InvoicePdfData, InvoiceStatus } from '../../api/invoices/invoices.types';
import { InvoicePrintDocument, printInvoiceDocument } from './InvoicePrintDocument';
import { InvoiceStatusBadge } from './InvoiceStatusBadge';
import { extractErrorMessage } from '../../api/client';
import { formatCurrency, formatDate } from '../../utils/formatters';

function statusVariant(status: InvoiceStatus): 'success' | 'warning' | 'destructive' | 'info' | 'outline' {
  if (status === 'ISSUED' || status === 'PAID') return 'success';
  if (status === 'PENDING_APPROVAL') return 'warning';
  if (status === 'CANCELLED') return 'destructive';
  if (status === 'PARTIALLY_PAID') return 'info';
  return 'outline';
}

export function InvoiceDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { rawUser } = useAuth();
  const query = useInvoice(id);
  const invoice = query.data;
  const [vatEnabled, setVatEnabled] = useState(false);
  const [vatRate, setVatRate] = useState('');
  const [notes, setNotes] = useState('');
  const [approvalComment, setApprovalComment] = useState('');
  const [issueReasons, setIssueReasons] = useState<string[]>([]);
  const [creditLimitWarning, setCreditLimitWarning] = useState<CreditLimitCheckDetails | null>(null);
  const [printData, setPrintData] = useState<InvoicePdfData | null>(null);
  const updateDraft = useUpdateInvoiceDraft(id ?? '');
  const issueInvoice = useIssueInvoice(id ?? '');
  const approvalAction = useInvoiceApprovalAction(id ?? '');
  const loadPdfData = useInvoicePdfData();

  useEffect(() => {
    if (!invoice) return;
    setVatEnabled(invoice.vatEnabled);
    setVatRate(String(invoice.vatRate));
    setNotes(invoice.notes ?? '');
  }, [invoice?.id, invoice?.updatedAt]);

  const lines = invoice?.items ?? [];
  const history = useMemo(() => [...(invoice?.records ?? [])].reverse(), [invoice?.records]);
  const canEdit = invoice?.status === 'DRAFT' && invoice.createdBy === rawUser?.id;
  const canReview = invoice?.status === 'PENDING_APPROVAL' && ['MANAGER', 'DIRECTOR'].includes(rawUser?.role ?? '') && invoice.createdBy !== rawUser?.id;
  const canIssue = canEdit && ['DIRECTOR', 'MANAGER', 'SALES_MANAGER', 'FINANCE_MANAGER', 'FINANCE_OFFICER'].includes(rawUser?.role ?? '');
  const canShareWhatsApp = Boolean(
    invoice && ['ISSUED', 'PARTIALLY_PAID', 'PAID'].includes(invoice.status),
  );
  const exceptionReasons = useMemo(() => {
    const record = [...(invoice?.records ?? [])].reverse().find((item) => item.actionType === 'INVOICE_APPROVAL_REQUESTED');
    return record?.remark ? [record.remark] : [];
  }, [invoice?.records]);

  const save = async () => {
    if (!invoice || !canEdit) return;
    const parsedRate = vatEnabled ? Number(vatRate) : 0;
    if (!Number.isFinite(parsedRate) || parsedRate < 0) return toast.error('Enter a valid VAT rate.');
    try {
      await updateDraft.mutateAsync({ vatEnabled, vatRate: parsedRate, notes: notes.trim() });
      toast.success('Invoice draft updated.');
    } catch (error) {
      toast.error(extractErrorMessage(error, 'Invoice draft could not be updated.'));
    }
  };

  const issue = async (confirmCreditLimitOverride = false) => {
    if (!invoice || !canIssue || issueInvoice.isPending) return;
    try {
      const result = await issueInvoice.mutateAsync({ confirmCreditLimitOverride });
      setCreditLimitWarning(null);
      const reasons = result.approvalReasons ?? [];
      setIssueReasons(reasons);
      if (result.status === 'PENDING_APPROVAL' || result.approvalRequired) {
        toast.warning('Invoice submitted for Manager or Director approval. No stock or unit status changes occur until approval.');
      } else {
        toast.success(`${result.invoiceNumber} issued. Delivered units have been assigned and marked Sold.`);
      }
    } catch (error: unknown) {
      const responseData = (error as { response?: { data?: { code?: string; details?: CreditLimitCheckDetails } } })
        ?.response?.data;
      if (
        !confirmCreditLimitOverride &&
        responseData?.code === 'CREDIT_LIMIT_EXCEEDED' &&
        responseData.details
      ) {
        setCreditLimitWarning(responseData.details);
        return;
      }
      toast.error(extractErrorMessage(error, 'Invoice could not be issued.'));
    }
  };

  const decide = async (action: 'APPROVE' | 'REJECT') => {
    if (!invoice || !canReview || approvalComment.trim().length < 3) return toast.error('Enter an approval comment or rejection reason.');
    try {
      await approvalAction.mutateAsync({ action, comment: approvalComment.trim(), ...(action === 'REJECT' ? { rejectionReason: approvalComment.trim() } : {}) });
      toast.success(action === 'APPROVE' ? 'Invoice approved and issued.' : "Invoice rejected and returned to the creator's drafts.");
      setApprovalComment('');
      setIssueReasons([]);
    } catch (error) {
      toast.error(extractErrorMessage(error, 'Invoice approval action failed.'));
    }
  };

  const print = async () => {
    if (!invoice) return;
    try {
      const data = await loadPdfData.mutateAsync(invoice.id);
      flushSync(() => setPrintData(data));
      await printInvoiceDocument();
    } catch (error) {
      toast.error(extractErrorMessage(error, 'Printable invoice data could not be loaded.'));
    }
  };

  if (query.isPending) return <main className="space-y-4 p-5"><div className="h-8 w-72 animate-pulse rounded bg-slate-100" /><div className="h-64 animate-pulse rounded-xl bg-slate-100" /></main>;
  if (query.isError || !invoice) return <main className="space-y-4 p-5"><PageHeader title="Invoice" backUrl="/invoices" backLabel="Invoices" /><div className="flex flex-col items-center gap-3 rounded-xl border border-rose-200 bg-rose-50 p-8 text-center text-rose-800"><AlertCircle className="h-8 w-8" /><p>Invoice could not be loaded or you do not have access to it.</p><Button variant="outline" onClick={() => void query.refetch()}>Retry</Button></div></main>;

  return (
    <main className="w-full space-y-5 px-4 py-5 sm:px-6 lg:px-8">
      <div className="screen-only"><PageHeader title={invoice.invoiceNumber} subtitle={`${invoice.customerName} · Order ${invoice.order?.orderNumber ?? '—'}`} badge={<div className="flex items-center gap-2"><InvoiceStatusBadge status={invoice.collectionStatus || invoice.status} writtenOffAmount={Number(invoice.badDebtWrittenOffAmount ?? 0)} />{invoice.postedToGL && <Badge variant="success">Posted to GL</Badge>}</div>} backUrl="/invoices" backLabel="Invoices" actions={<div className="flex flex-wrap items-center gap-2">{canShareWhatsApp && <SendWhatsAppButton documentType="SALES_INVOICE" documentId={invoice.id} fallbackRecipientName={invoice.customer?.displayName || invoice.customerName} />}<Button variant="outline" onClick={() => void print()}><Printer className="mr-2 h-4 w-4" />Print / Save PDF</Button></div>} /></div>
      {Number(invoice.badDebtWrittenOffAmount ?? 0) > 0 && (
        <p className="screen-only text-sm text-muted-foreground">
          Bad debt written off {formatCurrency(Number(invoice.badDebtWrittenOffAmount))}
        </p>
      )}
      {issueReasons.length > 0 && <div className="screen-only flex items-start gap-3 rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900"><ShieldAlert className="mt-0.5 h-5 w-5 shrink-0" /><div><p className="font-semibold">Manager or Director approval required</p><ul className="mt-1 list-disc pl-5">{issueReasons.map((reason) => <li key={reason}>{reason}</li>)}</ul></div></div>}
      {invoice.status === 'PENDING_APPROVAL' && exceptionReasons.length > 0 && <div className="screen-only flex items-start gap-3 rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900"><ShieldAlert className="mt-0.5 h-5 w-5 shrink-0" /><div><p className="font-semibold">Exception sent for review</p><p className="mt-1">{exceptionReasons[0]}</p></div></div>}
      <div className="grid gap-5 xl:grid-cols-[minmax(0,1.45fr)_minmax(320px,.75fr)]">
        <div className="space-y-5">
          <Card>
            <CardHeader><CardTitle>Invoice and Customer</CardTitle></CardHeader>
            <CardContent className="grid gap-4 text-sm sm:grid-cols-2"><div><p className="text-xs uppercase text-slate-500">Customer</p><p className="mt-1 font-medium">{invoice.customerName}</p><p className="text-xs text-slate-500">{invoice.customer?.customerCode ?? ''}</p></div><div><p className="text-xs uppercase text-slate-500">Sales Order</p><Link to={`/orders/${invoice.orderId}`} className="mt-1 inline-block font-mono font-medium text-primary hover:underline">{invoice.order?.orderNumber ?? invoice.orderId}</Link></div><div><p className="text-xs uppercase text-slate-500">Invoice / Due Date</p><p className="mt-1">{formatDate(invoice.invoiceDate)} · Due {formatDate(invoice.dueDate)}</p></div><div><p className="text-xs uppercase text-slate-500">Credit Days / Created By</p><p className="mt-1">{invoice.creditDays} days · {invoice.creator?.fullName || invoice.creator?.email || invoice.createdBy}</p></div><div><p className="text-xs uppercase text-slate-500">General Ledger</p>{invoice.postedToGL && invoice.journalEntryId ? <Link to={`/finance/journal/new?id=${invoice.journalEntryId}`} className="mt-1 inline-block font-mono font-medium text-primary hover:underline">{invoice.journal?.entryNumber || 'View Journal Entry'}</Link> : <p className="mt-1 text-slate-500">Not posted yet</p>}</div><div className="sm:col-span-2"><p className="text-xs uppercase text-slate-500">Billing Address</p><p className="mt-1 whitespace-pre-wrap">{invoice.billingAddress || invoice.customer?.registrationAddress || '—'}</p></div></CardContent>
          </Card>
          <Card>
            <CardHeader><CardTitle>Delivered Items</CardTitle><p className="text-xs text-slate-500">Quantities, prices, and discounts are calculated from delivered units and the approved Sales Order.</p></CardHeader>
            <CardContent><div className="overflow-x-auto"><table className="w-full min-w-[650px] text-left text-sm"><thead className="border-b bg-slate-50 text-xs uppercase text-slate-500"><tr><th className="px-3 py-2">Product</th><th className="px-3 py-2 text-right">Qty</th><th className="px-3 py-2 text-right">Unit Price</th><th className="px-3 py-2 text-right">Discount</th><th className="px-3 py-2 text-right">Line Total</th></tr></thead><tbody className="divide-y divide-slate-100">{lines.map((item) => <tr key={item.id}><td className="px-3 py-3">{item.productName}<div className="text-xs text-slate-500">{item.productCode}{item.uom ? ` · ${item.uom}` : ''}</div>{item.units?.length ? <div className="mt-1 text-[11px] text-slate-500">Barcodes: {item.units.map((row) => row.unit.barcode).join(', ')}</div> : null}</td><td className="px-3 py-3 text-right font-mono tabular-nums">{item.qty}</td><td className="px-3 py-3 text-right font-mono tabular-nums">{formatCurrency(Number(item.unitPrice))}</td><td className="px-3 py-3 text-right font-mono tabular-nums">{Number(item.discountPercentage).toFixed(2)}%</td><td className="px-3 py-3 text-right font-mono tabular-nums">{formatCurrency(Number(item.lineTotal))}</td></tr>)}</tbody></table></div>{lines.length === 0 && <p className="py-6 text-center text-sm text-slate-500">This invoice contains no lines.</p>}
              <div className="ml-auto mt-5 max-w-sm space-y-2 border-t border-slate-200 pt-4 text-sm"><div className="flex justify-between"><span className="text-slate-500">Subtotal</span><span className="font-mono tabular-nums">{formatCurrency(Number(invoice.subTotal))}</span></div><div className="flex justify-between"><span className="text-slate-500">Discount</span><span className="font-mono tabular-nums">− {formatCurrency(Number(invoice.discountTotal))}</span></div><div className="flex justify-between border-t border-slate-200 pt-2 text-base font-semibold"><span>Total</span><span className="font-mono tabular-nums">{formatCurrency(Number(invoice.totalAmount))}</span></div></div>
            </CardContent>
          </Card>
          <Card>
            <CardHeader><CardTitle>Delivery Notes</CardTitle></CardHeader>
            <CardContent>{invoice.deliveryNotes?.length ? <ul className="space-y-2">{invoice.deliveryNotes.map(({ deliveryNote }) => <li key={deliveryNote.id} className="flex items-center justify-between rounded-md border border-slate-100 px-3 py-2 text-sm"><Link to={`/inventory/delivery-notes/${deliveryNote.id}`} className="font-mono font-medium text-primary hover:underline">{deliveryNote.deliveryNoteNumber}</Link><span className="text-xs text-slate-500">{deliveryNote.status.replace(/_/g, ' ')}</span></li>)}</ul> : <p className="text-sm text-slate-500">No Delivery Note references are available.</p>}</CardContent>
          </Card>
        </div>
        <aside className="space-y-5 screen-only">
          {canEdit && <Card>
            <CardHeader><CardTitle>Edit Draft Terms</CardTitle><p className="text-xs text-slate-500">Approved line prices, discounts, and credit days cannot be changed here.</p></CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <label htmlFor="invoice-detail-credit-days" className="text-sm font-medium text-slate-700">
                    Credit days
                  </label>
                  <span className="inline-flex items-center gap-1 rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-600">
                    <Lock className="h-3 w-3" />
                    Read-only
                  </span>
                </div>
                <Input
                  id="invoice-detail-credit-days"
                  type="text"
                  readOnly
                  disabled
                  value={`${invoice.creditDays} days`}
                  className="cursor-not-allowed bg-slate-50 font-mono text-slate-700"
                />
                <p className="text-[11px] text-slate-500">
                  Inherited from approved Sales Order {invoice.order?.orderNumber ?? ''}.
                </p>
              </div>
              <label className="block space-y-1 text-sm font-medium text-slate-700">Notes<Textarea maxLength={2000} value={notes} onChange={(event) => setNotes(event.target.value)} /></label>
              <Button className="w-full" disabled={updateDraft.isPending} onClick={() => void save()}><Save className="mr-2 h-4 w-4" />{updateDraft.isPending ? 'Saving…' : 'Save Draft Changes'}</Button>
            </CardContent>
          </Card>}
          {canIssue && <Card className="border-primary/20">
            <CardHeader><CardTitle>Issue Invoice</CardTitle><p className="text-xs text-slate-500">The backend revalidates eligible delivered units, approved prices, credit limit, and landed cost on issue.</p></CardHeader>
            <CardContent>
              <Button
                type="button"
                className="w-full"
                disabled={issueInvoice.isPending}
                onClick={() => void issue(false)}
              >
                <FileText className="mr-2 h-4 w-4" />
                {issueInvoice.isPending ? 'Processing…' : 'Submit and Issue'}
              </Button>
              <p className="mt-3 text-xs text-slate-500">Units are assigned to this invoice and marked Sold only after immediate issue or final approval.</p>
            </CardContent>
          </Card>}
          {canReview && <Card className="border-amber-200">
            <CardHeader><CardTitle className="flex items-center gap-2"><Clock3 className="h-4 w-4 text-amber-700" />Approval Required</CardTitle><p className="text-xs text-slate-500">Review the exception. The invoice creator cannot approve their own invoice.</p></CardHeader>
            <CardContent className="space-y-3"><label className="block space-y-1 text-xs font-medium text-slate-700">Approval comment / rejection reason <span className="text-rose-600">*</span><Textarea required minLength={3} maxLength={2000} value={approvalComment} onChange={(event) => setApprovalComment(event.target.value)} /></label><div className="flex gap-2"><Button className="flex-1" disabled={approvalComment.trim().length < 3 || approvalAction.isPending} onClick={() => void decide('APPROVE')}><Check className="mr-2 h-4 w-4" />Approve</Button><Button variant="destructive" className="flex-1" disabled={approvalComment.trim().length < 3 || approvalAction.isPending} onClick={() => void decide('REJECT')}><X className="mr-2 h-4 w-4" />Reject</Button></div></CardContent>
          </Card>}
          {invoice.notes && <Card><CardHeader><CardTitle>Invoice Notes</CardTitle></CardHeader><CardContent><p className="whitespace-pre-wrap text-sm text-slate-700">{invoice.notes}</p></CardContent></Card>}
          {history.length > 0 && <Card><CardHeader><CardTitle>Invoice Activity</CardTitle></CardHeader><CardContent><ol className="space-y-4">{history.map((record) => <li key={record.id} className="relative border-l border-slate-200 pb-1 pl-4 last:border-transparent"><span className="absolute -left-[5px] top-1 h-2 w-2 rounded-full bg-primary" /><p className="text-sm font-medium text-slate-800">{record.actionType.replace(/_/g, ' ')}</p><p className="text-xs text-slate-500">{record.actor?.fullName || record.actorName || record.actorRole || 'System'} · {formatDate(record.createdAt)}</p>{record.remark && <p className="mt-1 text-xs text-slate-600">{record.remark}</p>}</li>)}</ol></CardContent></Card>}
        </aside>
      </div>
      {/* Credit Limit Exceeded Confirmation Dialog */}
      <Dialog
        open={Boolean(creditLimitWarning)}
        onOpenChange={(nextOpen) => {
          if (!nextOpen && !issueInvoice.isPending) {
            setCreditLimitWarning(null);
          }
        }}
      >
        <DialogContent className="sm:max-w-md bg-white">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-base font-semibold text-slate-900">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-amber-100 text-amber-700">
                <AlertTriangle className="h-4 w-4" />
              </span>
              <span>Customer Credit Limit Exceeded</span>
            </DialogTitle>
            <DialogDescription className="pt-1 text-xs leading-relaxed text-slate-600">
              Issuing <strong>{invoice.invoiceNumber}</strong> will cause{' '}
              <strong>{creditLimitWarning?.customerName || invoice.customerName}</strong> to exceed
              their approved credit limit. Review the live credit exposure below before deciding
              whether to proceed.
            </DialogDescription>
          </DialogHeader>

          {creditLimitWarning && (
            <div className="space-y-2.5 rounded-xl border border-amber-200 bg-amber-50/50 p-3.5 text-xs">
              <div className="flex items-center justify-between text-slate-600">
                <span>Approved Credit Limit</span>
                <span className="font-mono font-semibold tabular-nums text-slate-900">
                  {creditLimitWarning.creditLimit !== null
                    ? formatCurrency(creditLimitWarning.creditLimit)
                    : '—'}
                </span>
              </div>
              <div className="flex items-center justify-between text-slate-600">
                <span>Current Outstanding Exposure</span>
                <span className="font-mono font-medium tabular-nums text-slate-800">
                  {formatCurrency(creditLimitWarning.currentOutstanding)}
                </span>
              </div>
              <div className="flex items-center justify-between text-slate-600">
                <span>This Invoice Amount</span>
                <span className="font-mono font-medium tabular-nums text-slate-800">
                  + {formatCurrency(creditLimitWarning.invoiceAmount)}
                </span>
              </div>
              <div className="flex items-center justify-between border-t border-amber-200/80 pt-2 font-semibold text-slate-900">
                <span>Projected Total Exposure</span>
                <span className="font-mono tabular-nums text-slate-900">
                  {formatCurrency(creditLimitWarning.projectedExposure)}
                </span>
              </div>
              <div className="flex items-center justify-between rounded-lg bg-rose-50 px-2.5 py-2 font-semibold text-rose-700 border border-rose-200/80">
                <span>Exceeds Credit Limit By</span>
                <span className="font-mono tabular-nums">
                  {formatCurrency(creditLimitWarning.exceededBy)}
                </span>
              </div>
            </div>
          )}

          <DialogFooter className="gap-2 pt-2">
            <Button
              type="button"
              variant="outline"
              disabled={issueInvoice.isPending}
              onClick={() => setCreditLimitWarning(null)}
            >
              Cancel
            </Button>
            <Button
              type="button"
              disabled={issueInvoice.isPending}
              onClick={() => void issue(true)}
              className="bg-amber-600 hover:bg-amber-700 text-white font-semibold"
            >
              {issueInvoice.isPending ? 'Issuing…' : 'Proceed'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {printData?.invoice.id === invoice.id && <InvoicePrintDocument data={printData} />}
    </main>
  );
}

export default InvoiceDetailPage;
