import { FinanceEmptyState } from '../../components/FinanceEmptyState';
import { PaymentMethodChoices } from '../../components/PaymentMethodChoices';
import { useAuth } from '../../../../hooks/useAuth';
import { useState, type FormEvent } from 'react';
import { Navigate, useLocation, useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { CustomerPartyPicker } from '../../components/PartyPicker';
import { invoicesApi } from '../../../../api/invoices/invoices.api';
import { useRecordBulkInvoicePayment } from '../../../../api/invoice-payments';
import type { ApiPaymentMethod, BulkPaymentResponse } from '../../../../api/invoice-payments/invoice-payments.types';
import { extractErrorMessage } from '../../../../api/client';
import { PageHeader } from '../../../../components/common/PageHeader';
import { PaginationControls } from '../../../../components/common/PaginationControls';
import { Button } from '../../../../components/ui/button';
import { Input } from '../../../../components/ui/input';
import { formatCurrency } from '../../../../utils/formatters';
import { FinanceLink } from '../../components/FinanceLink';
import { getOriginalReturnTo, getReturnLabel } from '../../../../utils/navigationContext';

export function FinanceInvoiceReceiptPage() {
  const [params] = useSearchParams();
  const { role } = useAuth();
  const canCreateVoucher = role !== 'FINANCE_OFFICER';
  if (canCreateVoucher && params.get('type') === 'other') return <Navigate to="/finance/cash-book?type=receipt&view=new" replace />;
  return <InvoiceReceiptForm initialCustomerId={params.get('customerId') ?? ''} initialMethod={params.get('method') === 'cheque' ? 'CHEQUE' : 'CASH'} canCreateVoucher={canCreateVoucher} />;
}

export function InvoiceReceiptForm({ initialCustomerId = '', initialMethod = 'CASH', canCreateVoucher = false, embedded = false }: { initialCustomerId?: string; initialMethod?: ApiPaymentMethod; canCreateVoucher?: boolean; embedded?: boolean }) {
  const location = useLocation();
  const returnPath = getOriginalReturnTo(location.state, location.pathname + location.search) ?? '/finance/income?tab=receipts';
  const returnLabel = getReturnLabel(location.state, 'Income & Collections');
  const [customerId, setCustomerId] = useState(initialCustomerId);
  const [page, setPage] = useState(1);
  const [method, setMethod] = useState<ApiPaymentMethod>(initialMethod);
  const [allocations, setAllocations] = useState<Record<string, { number: string; value: string; available: number }>>({});
  const [receipt, setReceipt] = useState<BulkPaymentResponse>();
  const invoices = useQuery({
    queryKey: ['invoices', 'finance-receipt', customerId, page],
    queryFn: ({ signal }) => invoicesApi.list({ customerId, collectibleOnly: true, page, limit: 10 }, signal),
    enabled: Boolean(customerId),
  });
  const record = useRecordBulkInvoicePayment();
  const selected = Object.entries(allocations).filter(([, line]) => Number(line.value) > 0);
  const invalidAllocation = selected.some(([, line]) => Number(line.value) > line.available);
  const today = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Colombo' }).format(new Date());

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (record.isPending || !customerId || !selected.length || invalidAllocation || receipt) return;
    const data = new FormData(event.currentTarget);
    const value = (field: string) => String(data.get(field) ?? '').trim();
    try {
      const result = await record.mutateAsync({
        customerId,
        collectionDate: value('collectionDate'),
        items: selected.map(([invoiceId, line]) => ({
          invoiceId,
          amount: Number(line.value),
          paymentMethod: method,
          notes: value('notes') || undefined,
          ...(method === 'BANK_TRANSFER' && {
            referenceNumber: value('reference'),
            transferDate: value('transferDate'),
          }),
          ...(method === 'CHEQUE' && {
            chequeNumber: value('chequeNumber'),
            chequeDate: value('chequeDate'),
            bankName: value('bankName'),
          }),
        })),
      });
      setReceipt(result);
    } catch {
      // The mutation preserves entered values and exposes the server error.
    }
  }

  return (
    <div className="space-y-5">
      {!embedded && <PageHeader
        title="Record Invoice Collection"
        backUrl={returnPath}
        backLabel={returnLabel}
        breadcrumbs={[{ label: 'Finance', href: '/finance' }, { label: returnLabel, href: returnPath }, { label: 'Record invoice collection' }]}
        actions={canCreateVoucher && <FinanceLink variant="outline" fromLabel="invoice collection" to="/finance/income?tab=other-receipts&view=new">Record other receipt</FinanceLink>}
      />}
      {receipt ? (
        <section className="space-y-3 rounded-lg border bg-card p-4" role="status">
          <p>Receipt <strong>{receipt.batchReceiptNumber}</strong> recorded for {formatCurrency(receipt.totalCollected)}.</p>
          <p className="text-sm text-muted-foreground">Recorded as pending. A different authorized Finance user can open the payment in Customer invoice payments to approve it.</p>
          <FinanceLink to={`/finance/income?${new URLSearchParams({ tab: 'receipts', receiptSearch: receipt.batchReceiptNumber })}`}>Find this payment</FinanceLink>
        </section>
      ) : (
        <form className="finance-entry-layout" onSubmit={(event) => void submit(event)}>
          <div className="min-w-0 space-y-4">
          <section className="finance-entry-panel finance-entry-fields">
            <div className="col-span-full">
              <h2 className="font-semibold">Customer payment details</h2>
              {!customerId && <p className="text-sm text-muted-foreground">Choose the customer who made the payment to load their collectible invoices.</p>}
            </div>
            <CustomerPartyPicker label="Customer" id={customerId} onChange={(id) => {
              if (id === customerId) return;
              setCustomerId(id);
              setAllocations({});
              setPage(1);
              record.reset();
            }} />
            <label className="grid gap-1 text-sm">Collection date<Input name="collectionDate" type="date" defaultValue={today} required /></label>
            <div className="col-span-full">
              <PaymentMethodChoices value={method} onChange={setMethod} />
            </div>
            {method === 'BANK_TRANSFER' && (
              <><label className="grid gap-1 text-sm">Bank reference<Input name="reference" required /></label><label className="grid gap-1 text-sm">Transfer date<Input name="transferDate" type="date" required /></label></>
            )}
            {method === 'CHEQUE' && (
              <><label className="grid gap-1 text-sm">Cheque number<Input name="chequeNumber" required /></label><label className="grid gap-1 text-sm">Cheque date<Input name="chequeDate" type="date" required /></label><label className="grid gap-1 text-sm">Drawer bank<Input name="bankName" required /></label></>
            )}
            <label className="grid gap-1 text-sm">Notes<Input name="notes" /></label>
          </section>
          {customerId && (
            <section className="space-y-3 rounded-lg border bg-card p-4">
              <div>
                <h2 className="font-semibold">Allocate to invoices</h2>
                <p className="text-sm text-muted-foreground">Includes unpaid and partially paid invoices. Amounts awaiting Finance approval are already deducted.</p>
              </div>
              {invoices.isPending && <p role="status" className="text-sm text-muted-foreground">Loading invoices…</p>}
              {invoices.isError && <p role="alert" className="text-sm text-destructive">{extractErrorMessage(invoices.error)} <Button type="button" variant="outline" onClick={() => void invoices.refetch()}>Retry</Button></p>}
              {invoices.data?.data.length === 0 && <FinanceEmptyState title="No collectible invoices">This customer has no balance available for a new collection. Check their payment history or choose another customer.</FinanceEmptyState>}
              {invoices.data?.data.map((invoice) => {
                const available = Number(invoice.uncollectedAmount ?? invoice.balanceAmount ?? 0);
                return (
                  <label key={invoice.id} className="flex flex-wrap items-center justify-between gap-2 border-t py-2 text-sm">
                    <span><strong>{invoice.invoiceNumber}</strong><span className="block text-muted-foreground">{formatCurrency(available)} available</span></span>
                    <Input aria-label={`Allocation for ${invoice.invoiceNumber}`} type="number" min={0} max={available} step="0.01" disabled={available <= 0} className="w-36" value={allocations[invoice.id]?.value ?? ''} onChange={(event) => {
                      const value = event.target.value;
                      setAllocations((previous) => ({ ...previous, [invoice.id]: { number: invoice.invoiceNumber, value, available } }));
                    }} />
                  </label>
                );
              })}
              {invoices.data && <PaginationControls currentPage={page} totalItems={invoices.data.meta.total} pageSize={10} onPageChange={setPage} label="invoices" />}
            </section>
          )}
          </div>
          <aside className="finance-collection-summary min-w-0 space-y-3">
            <section className="finance-entry-preview space-y-3" aria-labelledby="invoice-payment-total">
              <h2 id="invoice-payment-total" className="text-sm font-semibold">Payment summary</h2>
              <p className="text-2xl font-semibold tabular-nums">{formatCurrency(selected.reduce((total, [, line]) => total + Number(line.value), 0))}</p>
              <p className="text-sm text-muted-foreground">{selected.length} {selected.length === 1 ? 'invoice' : 'invoices'} selected</p>
          {selected.length > 0 && (
            <ul className="space-y-1 text-sm">
              {selected.map(([id, line]) => <li key={id} className="flex items-center gap-2">{line.number} · {formatCurrency(Number(line.value))}<Button type="button" variant="ghost" size="sm" onClick={() => {
                setAllocations((previous) => { const updated = { ...previous }; delete updated[id]; return updated; });
              }}>Remove</Button></li>)}
            </ul>
          )}
            </section>
          {!!selected.length && <p className="text-xs text-muted-foreground">Check the amount and method before recording the payment.</p>}
          {invalidAllocation && <p role="alert" className="text-sm text-destructive">An allocation exceeds the available invoice balance.</p>}
          {record.isError && <p role="alert" className="text-sm text-destructive">{extractErrorMessage(record.error) || 'Could not record the collection.'}</p>}
          <Button className="w-full" type="submit" aria-keyshortcuts="Control+Enter Meta+Enter" disabled={!selected.length || invalidAllocation || record.isPending}>{record.isPending ? 'Recording…' : 'Record customer payment'}</Button>
            <p className="text-xs text-muted-foreground">Submit with <kbd>Ctrl</kbd> / <kbd>⌘</kbd> + <kbd>Enter</kbd></p>
          </aside>
        </form>
      )}
    </div>
  );
}
