import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { AlertCircle, Check, Clock3, FileText, Printer, Save, ShieldAlert, X } from 'lucide-react';
import { toast } from 'sonner';
import { Badge } from '../../components/ui/badge';
import { Button } from '../../components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '../../components/ui/card';
import { Input } from '../../components/ui/input';
import { PageHeader } from '../../components/common/PageHeader';
import { Textarea } from '../../components/ui/textarea';
import { useAuth } from '../../hooks/useAuth';
import { useInvoice, useInvoiceApprovalAction, useInvoicePdfData, useIssueInvoice, useUpdateInvoiceDraft } from '../../api/invoices/invoices.hooks';
import type { InvoicePdfData, InvoiceStatus } from '../../api/invoices/invoices.types';
import { InvoiceStatusBadge } from './InvoiceStatusBadge';
import { extractErrorMessage } from '../../api/client';
import { formatCurrency, formatDate } from '../../utils/formatters';
import { ConfirmButton } from '../../components/ui/confirm-button';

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
  const [creditDays, setCreditDays] = useState('');
  const [notes, setNotes] = useState('');
  const [approvalComment, setApprovalComment] = useState('');
  const [issueReasons, setIssueReasons] = useState<string[]>([]);
  const [printData, setPrintData] = useState<InvoicePdfData | null>(null);
  const updateDraft = useUpdateInvoiceDraft(id ?? '');
  const issueInvoice = useIssueInvoice(id ?? '');
  const approvalAction = useInvoiceApprovalAction(id ?? '');
  const loadPdfData = useInvoicePdfData();

  useEffect(() => {
    if (!invoice) return;
    setVatEnabled(invoice.vatEnabled);
    setVatRate(String(invoice.vatRate));
    setCreditDays(String(invoice.creditDays));
    setNotes(invoice.notes ?? '');
  }, [invoice?.id, invoice?.updatedAt]);

  const lines = invoice?.items ?? [];
  const history = useMemo(() => [...(invoice?.records ?? [])].reverse(), [invoice?.records]);
  const canEdit = invoice?.status === 'DRAFT' && invoice.createdBy === rawUser?.id;
  const canReview = invoice?.status === 'PENDING_APPROVAL' && ['MANAGER', 'DIRECTOR'].includes(rawUser?.role ?? '') && invoice.createdBy !== rawUser?.id;
  const canIssue = canEdit && ['DIRECTOR', 'MANAGER', 'SALES_MANAGER', 'FINANCE_MANAGER', 'FINANCE_OFFICER'].includes(rawUser?.role ?? '');
  const exceptionReasons = useMemo(() => {
    const record = [...(invoice?.records ?? [])].reverse().find((item) => item.actionType === 'INVOICE_APPROVAL_REQUESTED');
    return record?.remark ? [record.remark] : [];
  }, [invoice?.records]);

  const save = async () => {
    if (!invoice || !canEdit) return;
    const parsedRate = vatEnabled ? Number(vatRate) : 0;
    const parsedDays = Number(creditDays);
    if (!Number.isFinite(parsedRate) || parsedRate < 0) return toast.error('Enter a valid VAT rate.');
    if (!Number.isInteger(parsedDays) || parsedDays < 0) return toast.error('Credit days must be a non-negative whole number.');
    try {
      await updateDraft.mutateAsync({ vatEnabled, vatRate: parsedRate, creditDays: parsedDays, notes: notes.trim() });
      toast.success('Invoice draft updated.');
    } catch (error) {
      toast.error(extractErrorMessage(error, 'Invoice draft could not be updated.'));
    }
  };

  const issue = async () => {
    if (!invoice || !canIssue) return;
    try {
      const result = await issueInvoice.mutateAsync();
      const reasons = result.approvalReasons ?? [];
      setIssueReasons(reasons);
      if (result.status === 'PENDING_APPROVAL' || result.approvalRequired) {
        toast.warning('Invoice submitted for Manager or Director approval. No stock or unit status changes occur until approval.');
      } else {
        toast.success(`${result.invoiceNumber} issued. Delivered units have been assigned and marked Sold.`);
      }
    } catch (error) {
      toast.error(extractErrorMessage(error, 'Invoice could not be issued.'));
    }
  };

  const decide = async (action: 'APPROVE' | 'REJECT') => {
    if (!invoice || !canReview || approvalComment.trim().length < 3) return toast.error('Enter an approval comment or rejection reason.');
    try {
      await approvalAction.mutateAsync({ action, comment: approvalComment.trim(), ...(action === 'REJECT' ? { rejectionReason: approvalComment.trim() } : {}) });
      toast.success(action === 'APPROVE' ? 'Invoice approved and issued.' : 'Invoice rejected and returned to the creatorâ€™s drafts.');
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
      setPrintData(data);
      requestAnimationFrame(() => window.print());
    } catch (error) {
      toast.error(extractErrorMessage(error, 'Printable invoice data could not be loaded.'));
    }
  };

  if (query.isPending) return <main className="space-y-4 p-5"><div className="h-8 w-72 animate-pulse rounded bg-slate-100" /><div className="h-64 animate-pulse rounded-xl bg-slate-100" /></main>;
  if (query.isError || !invoice) return <main className="space-y-4 p-5"><PageHeader title="Invoice" backUrl="/invoices" backLabel="Invoices" /><div className="flex flex-col items-center gap-3 rounded-xl border border-rose-200 bg-rose-50 p-8 text-center text-rose-800"><AlertCircle className="h-8 w-8" /><p>Invoice could not be loaded or you do not have access to it.</p><Button variant="outline" onClick={() => void query.refetch()}>Retry</Button></div></main>;

  return (
    <main className="w-full space-y-5 px-4 py-5 sm:px-6 lg:px-8">
      <div className="screen-only"><PageHeader title={invoice.invoiceNumber} subtitle={`${invoice.customerName} · Order ${invoice.order?.orderNumber ?? '—'}`} badge={<div className="flex items-center gap-2"><InvoiceStatusBadge status={invoice.collectionStatus || invoice.status} />{invoice.postedToGL && <Badge variant="success">Posted to GL</Badge>}</div>} backUrl="/invoices" backLabel="Invoices" actions={<Button variant="outline" onClick={() => void print()}><Printer className="mr-2 h-4 w-4" />Print / Save PDF</Button>} /></div>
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
            <CardContent><div className="overflow-x-auto"><table className="w-full min-w-[650px] text-left text-sm"><thead className="border-b bg-slate-50 text-xs uppercase text-slate-500"><tr><th className="px-3 py-2">Product</th><th className="px-3 py-2 text-right">Qty</th><th className="px-3 py-2 text-right">Unit Price</th><th className="px-3 py-2 text-right">Discount</th><th className="px-3 py-2 text-right">Line Total</th></tr></thead><tbody className="divide-y divide-slate-100">{lines.map((item) => <tr key={item.id}><td className="px-3 py-3">{item.productName}<div className="text-xs text-slate-500">{item.productCode}{item.uom ? ` Â· ${item.uom}` : ''}</div>{item.units?.length ? <div className="mt-1 text-[11px] text-slate-500">Barcodes: {item.units.map((row) => row.unit.barcode).join(', ')}</div> : null}</td><td className="px-3 py-3 text-right font-mono tabular-nums">{item.qty}</td><td className="px-3 py-3 text-right font-mono tabular-nums">{formatCurrency(Number(item.unitPrice))}</td><td className="px-3 py-3 text-right font-mono tabular-nums">{Number(item.discountPercentage).toFixed(2)}%</td><td className="px-3 py-3 text-right font-mono tabular-nums">{formatCurrency(Number(item.lineTotal))}</td></tr>)}</tbody></table></div>{lines.length === 0 && <p className="py-6 text-center text-sm text-slate-500">This invoice contains no lines.</p>}
              <div className="ml-auto mt-5 max-w-sm space-y-2 border-t border-slate-200 pt-4 text-sm"><div className="flex justify-between"><span className="text-slate-500">Subtotal</span><span className="font-mono tabular-nums">{formatCurrency(Number(invoice.subTotal))}</span></div><div className="flex justify-between"><span className="text-slate-500">Discount</span><span className="font-mono tabular-nums">âˆ’ {formatCurrency(Number(invoice.discountTotal))}</span></div><div className="flex justify-between"><span className="text-slate-500">VAT {invoice.vatEnabled ? `(${Number(invoice.vatRate).toFixed(2)}%)` : ''}</span><span className="font-mono tabular-nums">{formatCurrency(Number(invoice.taxAmount))}</span></div><div className="flex justify-between border-t border-slate-200 pt-2 text-base font-semibold"><span>Total</span><span className="font-mono tabular-nums">{formatCurrency(Number(invoice.totalAmount))}</span></div></div>
            </CardContent>
          </Card>
          <Card>
            <CardHeader><CardTitle>Delivery Notes</CardTitle></CardHeader>
            <CardContent>{invoice.deliveryNotes?.length ? <ul className="space-y-2">{invoice.deliveryNotes.map(({ deliveryNote }) => <li key={deliveryNote.id} className="flex items-center justify-between rounded-md border border-slate-100 px-3 py-2 text-sm"><Link to={`/inventory/delivery-notes/${deliveryNote.id}`} className="font-mono font-medium text-primary hover:underline">{deliveryNote.deliveryNoteNumber}</Link><span className="text-xs text-slate-500">{deliveryNote.status.replace(/_/g, ' ')}</span></li>)}</ul> : <p className="text-sm text-slate-500">No Delivery Note references are available.</p>}</CardContent>
          </Card>
        </div>
        <aside className="space-y-5 screen-only">
          {canEdit && <Card>
            <CardHeader><CardTitle>Edit Draft Terms</CardTitle><p className="text-xs text-slate-500">Approved line prices and discounts cannot be changed here.</p></CardHeader>
            <CardContent className="space-y-4"><label className="flex items-center gap-2 text-sm font-medium"><input type="checkbox" checked={vatEnabled} onChange={(event) => setVatEnabled(event.target.checked)} />Apply VAT</label>{vatEnabled && <label className="block space-y-1 text-sm font-medium text-slate-700">VAT rate (%)<Input type="number" min="0" step="0.01" value={vatRate} onChange={(event) => setVatRate(event.target.value)} /></label>}<label className="block space-y-1 text-sm font-medium text-slate-700">Credit days<Input type="number" min="0" step="1" value={creditDays} onChange={(event) => setCreditDays(event.target.value)} /></label><label className="block space-y-1 text-sm font-medium text-slate-700">Notes<Textarea maxLength={2000} value={notes} onChange={(event) => setNotes(event.target.value)} /></label><Button className="w-full" disabled={updateDraft.isPending} onClick={() => void save()}><Save className="mr-2 h-4 w-4" />{updateDraft.isPending ? 'Savingâ€¦' : 'Save Draft Changes'}</Button></CardContent>
          </Card>}
          {canIssue && <Card className="border-primary/20">
            <CardHeader><CardTitle>Issue Invoice</CardTitle><p className="text-xs text-slate-500">The backend revalidates eligible delivered units, approved prices, credit limit, and landed cost on issue.</p></CardHeader>
            <CardContent><ConfirmButton className="w-full" disabled={issueInvoice.isPending} confirmTitle="Submit and Issue Invoice" confirmMessage="Issue this invoice now? If a price, discount, or credit limit exception is found, it will be sent for Manager or Director approval." confirmText="Submit and Issue" dialogVariant="warning" onConfirm={issue}><FileText className="mr-2 h-4 w-4" />{issueInvoice.isPending ? 'Processingâ€¦' : 'Submit and Issue'}</ConfirmButton><p className="mt-3 text-xs text-slate-500">Units are assigned to this invoice and marked Sold only after immediate issue or final approval.</p></CardContent>
          </Card>}
          {canReview && <Card className="border-amber-200">
            <CardHeader><CardTitle className="flex items-center gap-2"><Clock3 className="h-4 w-4 text-amber-700" />Approval Required</CardTitle><p className="text-xs text-slate-500">Review the exception. The invoice creator cannot approve their own invoice.</p></CardHeader>
            <CardContent className="space-y-3"><label className="block space-y-1 text-xs font-medium text-slate-700">Approval comment / rejection reason <span className="text-rose-600">*</span><Textarea required minLength={3} maxLength={2000} value={approvalComment} onChange={(event) => setApprovalComment(event.target.value)} /></label><div className="flex gap-2"><Button className="flex-1" disabled={approvalComment.trim().length < 3 || approvalAction.isPending} onClick={() => void decide('APPROVE')}><Check className="mr-2 h-4 w-4" />Approve</Button><Button variant="destructive" className="flex-1" disabled={approvalComment.trim().length < 3 || approvalAction.isPending} onClick={() => void decide('REJECT')}><X className="mr-2 h-4 w-4" />Reject</Button></div></CardContent>
          </Card>}
          {invoice.notes && <Card><CardHeader><CardTitle>Invoice Notes</CardTitle></CardHeader><CardContent><p className="whitespace-pre-wrap text-sm text-slate-700">{invoice.notes}</p></CardContent></Card>}
          {history.length > 0 && <Card><CardHeader><CardTitle>Invoice Activity</CardTitle></CardHeader><CardContent><ol className="space-y-4">{history.map((record) => <li key={record.id} className="relative border-l border-slate-200 pb-1 pl-4 last:border-transparent"><span className="absolute -left-[5px] top-1 h-2 w-2 rounded-full bg-primary" /><p className="text-sm font-medium text-slate-800">{record.actionType.replace(/_/g, ' ')}</p><p className="text-xs text-slate-500">{record.actor?.fullName || record.actorName || record.actorRole || 'System'} Â· {formatDate(record.createdAt)}</p>{record.remark && <p className="mt-1 text-xs text-slate-600">{record.remark}</p>}</li>)}</ol></CardContent></Card>}
        </aside>
      </div>

      {printData && <section id="invoice-print" className="print-document mx-auto max-w-4xl bg-white p-10 text-slate-900">
        <div className="border-b-2 border-slate-900 pb-5"><h1 className="text-2xl font-bold">{printData.company.name}</h1><p className="mt-1 text-sm">{printData.company.address}</p><p className="text-sm">{printData.company.phone} Â· {printData.company.email} Â· VAT {printData.company.taxNumber}</p></div>
        <div className="mt-6 flex justify-between gap-6"><div><h2 className="text-xl font-bold">INVOICE</h2><p className="mt-2 font-mono">{printData.invoice.invoiceNumber}</p><p className="text-sm">Date: {formatDate(printData.invoice.invoiceDate)}</p><p className="text-sm">Due: {formatDate(printData.invoice.dueDate)}</p></div><div className="max-w-sm text-right"><p className="font-semibold">Bill To</p><p>{printData.invoice.customerName}</p><p className="whitespace-pre-line text-sm">{printData.invoice.billingAddress}</p>{printData.invoice.customerTaxNumber && <p className="text-sm">Tax: {printData.invoice.customerTaxNumber}</p>}</div></div>
        <table className="mt-8 w-full border-collapse text-sm"><thead><tr className="border-y border-slate-400"><th className="py-2 text-left">Description</th><th className="py-2 text-right">Qty</th><th className="py-2 text-right">Unit Price</th><th className="py-2 text-right">Discount</th><th className="py-2 text-right">Amount</th></tr></thead><tbody>{printData.invoice.items.map((item) => <tr key={item.id} className="border-b border-slate-200"><td className="py-3">{item.productName}<div className="text-xs text-slate-500">{item.productCode}{item.serialNumbers.length ? ` Â· ${item.serialNumbers.join(', ')}` : ''}</div></td><td className="py-3 text-right">{item.qty}</td><td className="py-3 text-right">{formatCurrency(Number(item.unitPrice))}</td><td className="py-3 text-right">{Number(item.discountPercentage).toFixed(2)}%</td><td className="py-3 text-right">{formatCurrency(Number(item.lineTotal))}</td></tr>)}</tbody></table>
        <div className="ml-auto mt-6 max-w-xs space-y-2 text-sm"><div className="flex justify-between"><span>Subtotal</span><span>{formatCurrency(Number(printData.invoice.financials.subTotal))}</span></div><div className="flex justify-between"><span>Discount</span><span>{formatCurrency(Number(printData.invoice.financials.discountTotal))}</span></div><div className="flex justify-between"><span>VAT {printData.invoice.financials.vatEnabled ? `(${Number(printData.invoice.financials.vatRate).toFixed(2)}%)` : ''}</span><span>{formatCurrency(Number(printData.invoice.financials.taxAmount))}</span></div><div className="flex justify-between border-t border-slate-400 pt-2 text-base font-bold"><span>Total</span><span>{formatCurrency(Number(printData.invoice.financials.totalAmount))}</span></div></div>
        {printData.invoice.notes && <p className="mt-8 whitespace-pre-wrap text-sm">Notes: {printData.invoice.notes}</p>}
      </section>}
      <style>{'@media screen { .print-document { display: none; } } @media print { body { background: #fff !important; } .screen-only, main > :not(#invoice-print) { display: none !important; } #invoice-print { display: block !important; max-width: none !important; padding: 0 !important; } }'}</style>
    </main>
  );
}

export default InvoiceDetailPage;
