import { FinanceLink } from '../../components/FinanceLink';
import { FinanceEmptyState } from '../../components/FinanceEmptyState';
import { Select } from '../../../../components/ui/select';
import { useLocation } from 'react-router-dom';
import { useState } from 'react';
import { ChevronRight, RefreshCw } from 'lucide-react';
import { toast } from 'sonner';
import {
  getChequeAllocationKey,
  useApproveInvoicePayment,
  useFinanceHandoverCollectors,
  useFinanceHandovers,
  useRejectInvoicePayment,
} from '../../../../api/invoice-payments';
import type { InvoicePaymentRecord, InvoicePaymentStatus, PaymentRejectionDisposition } from '../../../../api/invoice-payments';
import { Badge } from '../../../../components/ui/badge';
import { Button } from '../../../../components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '../../../../components/ui/dialog';
import { Textarea } from '../../../../components/ui/textarea';
import { formatCurrency, formatDate, formatDateTime } from '../../../../utils/formatters';

const statusLabels: Record<InvoicePaymentStatus, string> = {
  PENDING: 'Pending',
  APPROVED: 'Approved',
  REJECTED: 'Rejected',
  REVERSED: 'Reversed',
  BOUNCED: 'Bounced',
};

const methodLabels = { CASH: 'Cash', CHEQUE: 'Cheque', BANK_TRANSFER: 'Bank transfer' };

type Decision = { allocations: InvoicePaymentRecord[]; action: 'approve' | 'reject' };

export function FinanceHandoverQueue({ focusedHandover, initialPage = 1 }: { focusedHandover?: string; initialPage?: number } = {}) {
  const location = useLocation();
  const [status, setStatus] = useState<InvoicePaymentStatus | 'ALL'>(focusedHandover ? 'ALL' : 'PENDING');
  const [page, setPage] = useState(focusedHandover ? 1 : initialPage);
  const [collectedBy, setCollectedBy] = useState('');
  const [decision, setDecision] = useState<Decision | null>(null);
  const [reason, setReason] = useState('');
  const [disposition, setDisposition] = useState<PaymentRejectionDisposition | null>(null);
  const [decisionError, setDecisionError] = useState('');
  const handovers = useFinanceHandovers(
    page, status === 'ALL' ? undefined : status, focusedHandover, true, collectedBy || undefined,
  );
  const collectors = useFinanceHandoverCollectors(!focusedHandover);
  const approve = useApproveInvoicePayment();
  const reject = useRejectInvoicePayment();
  const saving = approve.isPending || reject.isPending;

  function openDecision(allocations: InvoicePaymentRecord[], action: Decision['action']) {
    setReason('');
    setDisposition(null);
    setDecisionError('');
    setDecision({ allocations, action });
  }

  async function confirmDecision() {
    if (!decision || saving) return;
    const payment = decision.allocations[0];
    const handoverNumber = payment.handoverNumber ?? undefined;
    try {
      if (decision.action === 'approve') {
        await approve.mutateAsync({ id: payment.id, payload: { handoverNumber } });
        toast.success(decision.allocations[0].paymentMethod === 'CHEQUE' ? 'Cheque received into PDC Vault' : 'Invoice collection approved');
      } else {
        if (!disposition || !reason.trim()) return;
        await reject.mutateAsync({
          id: payment.id,
          payload: { rejectionReason: reason.trim(), disposition, handoverNumber },
        });
        toast.success(disposition === 'RETURN_FOR_CORRECTION' ? 'Handover returned for correction' : 'Payment rejected');
      }
      setDecision(null);
    } catch (error) {
      setDecisionError(error instanceof Error ? error.message : 'Could not save the decision.');
    }
  }

  const selected = decision?.allocations[0];
  const selectedCheque = selected?.paymentMethod === 'CHEQUE';
  const selectedAmount = decision?.allocations.reduce((sum, item) => sum + Number(item.amount), 0) ?? 0;

  return (
    <section className="space-y-4" aria-label="Invoice handover approvals">
      <div className="flex flex-wrap items-center justify-between gap-3">
        {focusedHandover ? (
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-sm font-semibold">Handover {focusedHandover}</span>
            <FinanceLink variant="outline" state={location.state} to="/finance/income?tab=handovers">Show all handovers</FinanceLink>
          </div>
        ) : <div className="flex min-w-0 flex-wrap items-center gap-3">
          <div className="flex items-center gap-2">
            <label htmlFor="handover-status" className="shrink-0 text-sm font-medium">Status</label>
            <Select
              id="handover-status"
              className="h-9 rounded-md border border-input bg-background px-3 text-sm"
              value={status}
              onChange={(event) => {
                setPage(1);
                setStatus(event.target.value as InvoicePaymentStatus | 'ALL');
              }}
            >
              <option value="PENDING">Pending allocations</option>
              <option value="APPROVED">Approved allocations</option>
              <option value="REJECTED">Rejected allocations</option>
              <option value="ALL">Any status</option>
            </Select>
          </div>
          <div className="flex items-center gap-2">
            <label htmlFor="handover-user" className="shrink-0 text-sm font-medium">Filter by user</label>
            <Select
              id="handover-user"
              className="w-48"
              value={collectedBy}
              disabled={!collectors.data}
              onValueChange={(value) => {
                setPage(1);
                setCollectedBy(value);
              }}
            >
              <option value="">{collectors.isPending ? 'Loading users…' : 'All users'}</option>
              {collectors.data?.map((user) => (
                <option key={user.id} value={user.id}>{user.fullName}</option>
              ))}
            </Select>
          </div>
        </div>}
        <Button variant="outline" size="sm" onClick={() => {
          void handovers.refetch();
          if (!focusedHandover) void collectors.refetch();
        }} disabled={handovers.isFetching || collectors.isFetching}>
          <RefreshCw className="mr-2 h-4 w-4" />
          Refresh
        </Button>
      </div>

      {!focusedHandover && collectors.isError && (
        <p role="alert" className="text-sm text-destructive">Could not load users. Select Refresh to try again.</p>
      )}
      {handovers.isPending && <p role="status" className="py-8 text-center text-sm text-muted-foreground">Loading handovers…</p>}
      {handovers.isError && <p role="alert" className="py-8 text-center text-sm text-destructive">{handovers.error.message}</p>}
      {handovers.data?.groups.length === 0 && (
        <FinanceEmptyState title="No matching handovers">Change the filters or check again after a payment is handed over.</FinanceEmptyState>
      )}

      {!focusedHandover && handovers.data?.groups.length && handovers.data.groups.length > 1 ? (
        <p className="text-sm text-muted-foreground">Expand a handover to check its receipts and make a decision.</p>
      ) : null}

      {handovers.data?.groups.map(({ handoverNumber, items }) => {
        const first = items[0];
        const collector = first?.collector;
        const submitterName = collector?.fullName?.trim() || collector?.displayName?.trim() || 'Unknown user';
        const pending = items.filter((item) => item.status === 'PENDING' && item.handoverStatus === 'HANDOVER_REQUESTED').length;
        const total = items.reduce((sum, item) => sum + Number(item.amount), 0);

        return (
          <details key={handoverNumber} open={handoverNumber === focusedHandover || handovers.data?.groups.length === 1 ? true : undefined} className="group overflow-hidden rounded-xl border border-indigo-100 bg-white shadow-sm">
            <summary className="flex cursor-pointer list-none flex-wrap items-center gap-3 bg-primary-light/50 px-4 py-3 hover:bg-primary-light [&::-webkit-details-marker]:hidden">
              <ChevronRight className="h-4 w-4 shrink-0 text-indigo-600 transition-transform group-open:rotate-90" aria-hidden />
              <div className="min-w-40">
                <div className="font-semibold">{handoverNumber}</div>
                <div className="text-sm font-medium">Handed over by {submitterName}</div>
                {first?.handoverRequestedAt && (
                  <div className="text-xs text-muted-foreground">{formatDateTime(first.handoverRequestedAt)}</div>
                )}
              </div>
              <div className="text-xs text-muted-foreground sm:ml-auto">
                {items.length} {items.length === 1 ? 'allocation' : 'allocations'}
                {first?.handoverRecipient && ` · Recipient: ${first.handoverRecipient.displayName || first.handoverRecipient.fullName}`}
              </div>
              <Badge variant={pending ? 'warning' : 'success'}>{pending ? `${pending} pending` : 'Reviewed'}</Badge>
              <span className="min-w-28 text-right text-sm font-semibold tabular-nums">{formatCurrency(total)}</span>
            </summary>

            <div className="overflow-x-auto">
              {first?.handoverNotes && <p className="border-t px-4 py-3 text-sm text-muted-foreground">{first.handoverNotes}</p>}
              <table className="finance-records w-full text-left text-sm">
                <thead className="border-y bg-muted/20 text-xs text-muted-foreground">
                  <tr>
                    <th scope="col" className="px-4 py-2">Invoice / customer</th>
                    <th scope="col" className="px-4 py-2">Payment details</th>
                    <th scope="col" className="px-4 py-2 text-right">Allocation</th>
                    <th scope="col" className="px-4 py-2">Status</th>
                    <th scope="col" className="px-4 py-2 text-right">Decision</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {items.map((item) => {
                    const invoiceNumber = item.invoice?.invoiceNumber ?? item.invoiceId;
                    const chequeKey = getChequeAllocationKey(item);
                    const allocations = chequeKey
                      ? items.filter((other) => getChequeAllocationKey(other) === chequeKey)
                      : [item];
                    const isCheque = item.paymentMethod === 'CHEQUE';
                    const canDecide = item.id === allocations[0].id
                      && allocations.every((allocation) =>
                        allocation.status === 'PENDING' && allocation.handoverStatus === 'HANDOVER_REQUESTED',
                      );
                    const instrument = item.chequeInstrument ?? item.pdcCheque;
                    const returned = item.status === 'PENDING' &&
                      item.handoverStatus === 'NOT_HANDED_OVER' && Boolean(item.handoverProcessedAt);
                    return (
                      <tr key={item.id}>
                        <td data-label="Invoice" className="px-4 py-3">
                          <div className="font-semibold">{invoiceNumber}</div>
                          <div className="text-xs text-muted-foreground">{item.invoice?.customerName}</div>
                        </td>
                        <td data-label="Payment" className="px-4 py-3">
                          <div>{methodLabels[item.paymentMethod]}</div>
                          <div className="text-xs text-muted-foreground">{item.batchReceiptNumber ?? item.paymentNumber}</div>
                          {item.chequeNumber && (
                            <div className="text-xs text-muted-foreground">
                              {item.chequeNumber}{item.bankName && ` · ${item.bankName}`}
                              {item.chequeDate && ` · ${formatDate(item.chequeDate)}`}
                            </div>
                          )}
                          {item.referenceNumber && (
                            <div className="text-xs text-muted-foreground">
                              {item.referenceNumber}{item.transferDate && ` · ${formatDate(item.transferDate)}`}
                            </div>
                          )}
                        </td>
                        <td data-label="Allocation" className="whitespace-nowrap px-4 py-3 text-right tabular-nums">{formatCurrency(Number(item.amount))}</td>
                        <td data-label="Status" className="px-4 py-3">
                          <Badge variant={['REJECTED', 'REVERSED', 'BOUNCED'].includes(item.status) ? 'destructive' : item.status === 'APPROVED' ? 'success' : item.status === 'PENDING' ? 'warning' : 'outline'}>{returned ? 'Returned for correction' : statusLabels[item.status]}</Badge>
                          {item.rejectionReason && <p className="mt-1 text-xs text-muted-foreground">{item.rejectionReason}</p>}
                          {item.journalEntry && <p className="mt-1 text-xs text-muted-foreground">{item.journalEntry.entryNumber}</p>}
                          {instrument && <p className="mt-1 text-xs text-muted-foreground">PDC · {instrument.status.replace(/_/g, ' ')}</p>}
                        </td>
                        <td data-label="Decision" className="px-4 py-3">
                          {canDecide ? (
                            <div className="flex flex-wrap gap-2 sm:justify-end">
                              <Button type="button" size="sm" variant="success" aria-label={isCheque ? `Receive cheque ${item.chequeNumber}` : `Approve ${invoiceNumber}`} onClick={() => openDecision(allocations, 'approve')}>
                                {isCheque ? 'Receive cheque' : 'Approve'}
                              </Button>
                              <Button type="button" size="sm" variant="destructive" aria-label={isCheque ? `Reject cheque ${item.chequeNumber}` : `Reject ${invoiceNumber}`} onClick={() => openDecision(allocations, 'reject')}>
                                {isCheque ? 'Reject cheque' : 'Reject'}
                              </Button>
                            </div>
                          ) : allocations.length > 1 && item.status === 'PENDING' && (
                            <p className="text-right text-xs text-muted-foreground">Part of cheque {item.chequeNumber}</p>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </details>
        );
      })}

      {(page > 1 || handovers.data?.hasNextPage) && (
        <nav aria-label="Handover pages" className="flex items-center justify-end gap-3">
          <Button variant="outline" size="sm" onClick={() => setPage(page - 1)} disabled={page === 1 || handovers.isFetching}>Previous</Button>
          <span className="text-sm">Page {page}</span>
          <Button variant="outline" size="sm" onClick={() => setPage(page + 1)} disabled={!handovers.data?.hasNextPage || handovers.isFetching}>Next</Button>
        </nav>
      )}

      <Dialog open={Boolean(decision)} onOpenChange={(open) => { if (!open && !saving) setDecision(null); }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {selectedCheque
                ? `${decision?.action === 'approve' ? 'Receive' : 'Reject'} cheque ${selected?.chequeNumber}`
                : `${decision?.action === 'approve' ? 'Approve' : 'Reject'} collection for ${selected?.invoice?.invoiceNumber}`}
            </DialogTitle>
            <DialogDescription>
              {decision?.action === 'approve'
                ? selectedCheque
                  ? `Receive ${formatCurrency(selectedAmount)} into the PDC Vault and settle the linked invoice allocations.`
                  : `Confirm receipt of ${formatCurrency(selectedAmount)} for this invoice.`
                : selectedCheque
                  ? 'Record why Finance declined the whole cheque.'
                  : 'Record why Finance declined this allocation.'}
            </DialogDescription>
          </DialogHeader>
          {selectedCheque && (
            <ul className="divide-y rounded-md border px-3 text-sm" aria-label="Linked invoices">
              {decision?.allocations.map((allocation) => (
                <li key={allocation.id} className="flex justify-between gap-3 py-2">
                  <span>{allocation.invoice?.invoiceNumber ?? allocation.invoiceId}</span>
                  <span>{formatCurrency(Number(allocation.amount))}</span>
                </li>
              ))}
            </ul>
          )}
          {decision?.action === 'reject' && (
            <div className="space-y-2">
              <fieldset className="space-y-2" disabled={saving}>
                <legend className="mb-2 text-sm font-medium">Rejection outcome</legend>
                <label className="flex items-start gap-3 rounded-md border p-3 text-sm">
                  <input
                    className="mt-1"
                    type="radio"
                    name="invoice-rejection-outcome"
                    checked={disposition === 'RETURN_FOR_CORRECTION'}
                    onChange={() => setDisposition('RETURN_FOR_CORRECTION')}
                  />
                  <span>
                    <span className="block font-medium">Return for correction</span>
                    <span className="text-muted-foreground">Keep the collection pending so the rep can correct and resubmit the handover.</span>
                  </span>
                </label>
                <label className="flex items-start gap-3 rounded-md border p-3 text-sm">
                  <input
                    className="mt-1"
                    type="radio"
                    name="invoice-rejection-outcome"
                    checked={disposition === 'REJECT_PAYMENT'}
                    onChange={() => setDisposition('REJECT_PAYMENT')}
                  />
                  <span>
                    <span className="block font-medium">Reject payment</span>
                    <span className="text-muted-foreground">Remove the payment from the invoice’s collected amount.</span>
                  </span>
                </label>
              </fieldset>
              <label htmlFor="invoice-rejection-reason" className="text-sm font-medium">Rejection reason</label>
              <Textarea id="invoice-rejection-reason" value={reason} onChange={(event) => setReason(event.target.value)} maxLength={500} disabled={saving} required />
            </div>
          )}
          {decisionError && <p role="alert" className="text-sm text-destructive">{decisionError}</p>}
          <DialogFooter>
            <Button variant="outline" disabled={saving} onClick={() => setDecision(null)}>Cancel</Button>
            <Button
              variant={decision?.action === 'reject' ? 'destructive' : 'success'}
              disabled={saving || (decision?.action === 'reject' && (!disposition || !reason.trim()))}
              onClick={() => void confirmDecision()}
            >
              {saving ? 'Saving…' : decision?.action === 'reject' ? 'Confirm rejection' : 'Confirm approval'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </section>
  );
}
