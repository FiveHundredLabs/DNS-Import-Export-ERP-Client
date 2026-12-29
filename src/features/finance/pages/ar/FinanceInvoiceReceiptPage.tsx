import { pdcApi } from '../../../../api/finance/pdc/pdc.api';
import { useDebounce } from '../../../../hooks/useDebounce';
import { CalendarDays, FileText, Info, Wallet } from 'lucide-react';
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
import { formatCurrency, formatDate } from '../../../../utils/formatters';
import type { InvoiceApi } from '../../../../api/invoices/invoices.types';
import { FinanceLink } from '../../components/FinanceLink';
import { getOriginalReturnTo, getReturnLabel } from '../../../../utils/navigationContext';

const methods: Record<ApiPaymentMethod, string> = { CASH: 'Cash', BANK_TRANSFER: 'Bank transfer', CHEQUE: 'Cheque' };
const paymentAmount = new Intl.NumberFormat('en-LK', {
  style: 'currency', currency: 'LKR', minimumFractionDigits: 2, maximumFractionDigits: 4,
});

function invoiceAmounts(invoice: InvoiceApi) {
  const outstanding = Number(invoice.balanceAmount ?? 0);
  const pending = Number(invoice.pendingPaymentAmount ?? Math.max(0, outstanding - Number(invoice.uncollectedAmount ?? outstanding)));
  const available = Number(invoice.uncollectedAmount ?? Math.max(0, outstanding - pending));
  return { outstanding, pending, available };
}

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
  const record = useRecordBulkInvoicePayment('finance');
  const customerInvoices = invoices.data?.data.filter((invoice) => invoice.customerId === customerId) ?? [];
  const selected = Object.entries(allocations).filter(([, line]) => Number(line.value) > 0);
  const invalidAllocation = Object.entries(allocations).some(([id, line]) => {
    const displayed = customerInvoices.find((invoice) => invoice.id === id);
    const limit = displayed ? invoiceAmounts(displayed).available : line.available;
    return line.value !== '' && (!Number.isFinite(Number(line.value)) || Number(line.value) < 0 || Number(line.value) > limit);
  });

  function setAllocation(invoice: InvoiceApi, value: string) {
    setAllocations((previous) => ({
      ...previous,
      [invoice.id]: { number: invoice.invoiceNumber, value, available: invoiceAmounts(invoice).available },
    }));
  }
  const today = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Colombo' }).format(new Date());

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (record.isPending || !customerId || !selected.length || invalidAllocation || receipt) return;
    if (event.currentTarget.querySelector('[data-checking-cheque]')) return;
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
          <p className="text-sm text-muted-foreground">Approved and posted. Invoice balances have been updated.</p>
          <FinanceLink to={`/finance/income?${new URLSearchParams({ tab: 'receipts', receiptSearch: receipt.batchReceiptNumber })}`}>Find this payment</FinanceLink>
        </section>
      ) : (
        <form className="finance-entry-layout !max-w-none" onSubmit={(event) => void submit(event)}>
          <div className="min-w-0 space-y-4">
          <section className="finance-entry-panel finance-entry-fields">
            <div className="col-span-full">
              <h2 className="flex items-center gap-2 font-semibold text-slate-900">
                <Wallet aria-hidden className="size-4 text-primary" /> Customer payment details
              </h2>
            </div>
            <CustomerPartyPicker label="Customer" id={customerId} onChange={(id) => {
              if (id === customerId) return;
              setCustomerId(id);
              setAllocations({});
              setPage(1);
              record.reset();
            }} />
            <label className="grid gap-1.5 text-sm font-medium">Collection date<Input name="collectionDate" type="date" defaultValue={today} required /></label>
            <div className="col-span-full">
              <PaymentMethodChoices value={method} onChange={setMethod} />
            </div>
            {method === 'BANK_TRANSFER' && (
              <><label className="grid gap-1 text-sm">Bank reference<Input name="reference" required /></label><label className="grid gap-1 text-sm">Transfer date<Input name="transferDate" type="date" required /></label></>
            )}
            {method === 'CHEQUE' && (
              <ChequeFields customerId={customerId} />
            )}
            <label className="col-span-full grid gap-1.5 text-sm font-medium">Notes <span className="sr-only">(optional)</span><Input name="notes" placeholder="Add a note (optional)" /></label>
          </section>
          <section className="overflow-hidden rounded-xl border bg-card" aria-labelledby="payment-invoice-list">
            <div className="border-b bg-primary/5 px-4 py-3 sm:px-5">
              <h2 id="payment-invoice-list" className="flex items-center gap-2 font-semibold text-slate-900">
                <FileText aria-hidden className="size-4 text-primary" /> Allocate to invoices
              </h2>
              <p className="mt-1 text-sm text-slate-600">Enter the payment amount for each invoice, or use its full available balance.</p>
            </div>
            <div className="space-y-3 p-4 sm:p-5">
              {!customerId && <p className="text-sm text-slate-600">Select a customer to see their open invoices.</p>}
              {customerId && invoices.isPending && <p role="status" className="text-sm text-muted-foreground">Loading invoices…</p>}
              {invoices.isError && <p role="alert" className="text-sm text-destructive">{extractErrorMessage(invoices.error)} <Button type="button" variant="outline" onClick={() => void invoices.refetch()}>Retry</Button></p>}
              {invoices.isSuccess && customerInvoices.length === 0 && (
                <FinanceEmptyState title="No collectible invoices">This customer has no balance available for a new collection. Check their payment history or choose another customer.</FinanceEmptyState>
              )}
              {customerInvoices.map((invoice) => {
                const { outstanding, pending, available } = invoiceAmounts(invoice);
                const value = allocations[invoice.id]?.value ?? '';
                const invalid = value !== '' && (Number(value) < 0 || Number(value) > available);
                const amountId = `allocation-${invoice.id}`;
                return (
                  <article key={invoice.id} aria-label={invoice.invoiceNumber}
                    className={`space-y-3 rounded-lg border p-3 sm:p-4 ${Number(value) > 0 ? 'border-primary/30 bg-primary/5' : 'bg-white'}`}>
                    <div className="flex flex-wrap items-center justify-between gap-1">
                      <h3 className="text-sm font-semibold text-slate-900">{invoice.invoiceNumber}</h3>
                      {invoice.dueDate && <p className="flex items-center gap-1.5 text-xs text-slate-600">
                        <CalendarDays aria-hidden className="size-3.5" /> Due {formatDate(invoice.dueDate)}
                      </p>}
                    </div>
                    <dl className="grid gap-2 sm:grid-cols-3">
                      <div className="rounded-md bg-slate-50 px-3 py-2">
                        <dt className="text-xs font-medium text-slate-600">Outstanding</dt>
                        <dd className="mt-0.5 font-semibold tabular-nums">{paymentAmount.format(outstanding)}</dd>
                      </div>
                      <div className={`rounded-md px-3 py-2 ${pending > 0 ? 'bg-amber-50 text-amber-900' : 'bg-slate-50 text-slate-600'}`}>
                        <dt className="text-xs font-medium">Pending approval</dt>
                        <dd className="mt-0.5 font-semibold tabular-nums">{paymentAmount.format(pending)}</dd>
                      </div>
                      <div className="rounded-md bg-emerald-50 px-3 py-2 text-emerald-900">
                        <dt className="text-xs font-medium">Available to collect</dt>
                        <dd className="mt-0.5 font-semibold tabular-nums">{paymentAmount.format(available)}</dd>
                      </div>
                    </dl>
                    <div className="flex flex-wrap items-end gap-2">
                      <label className="min-w-40 flex-1 space-y-1.5 text-sm font-medium" htmlFor={amountId}>
                        <span>Apply this payment (LKR)</span>
                        <Input id={amountId} aria-label={`Allocation for ${invoice.invoiceNumber}`} type="number" min={0} max={available}
                          step="0.0001" disabled={available <= 0} placeholder="0.00" value={value}
                          aria-invalid={invalid} aria-describedby={invalid ? `${amountId}-error` : undefined}
                          onChange={(event) => setAllocation(invoice, event.target.value)} />
                      </label>
                      <Button type="button" variant="outline" disabled={available <= 0 || Number(value) === available}
                        className="border-primary/20 text-primary hover:bg-primary/5"
                        aria-label={`Use available balance for ${invoice.invoiceNumber}`}
                        onClick={() => setAllocation(invoice, String(available))}>Use available balance</Button>
                    </div>
                    {invalid && <p id={`${amountId}-error`} role="alert" className="text-sm text-destructive">Enter an amount between zero and {paymentAmount.format(available)}.</p>}
                  </article>
                );
              })}
              {invoices.data && <PaginationControls currentPage={page} totalItems={invoices.data.meta.total} pageSize={10} onPageChange={setPage} label="invoices" />}
            </div>
          </section>
          </div>
          <aside className="finance-collection-summary min-w-0 space-y-3">
            <section className="overflow-hidden rounded-xl border bg-card" aria-labelledby="invoice-payment-total">
              <div className="border-b bg-primary/5 p-4">
                <h2 id="invoice-payment-total" className="text-sm font-semibold text-primary">Payment summary</h2>
                <p className="mt-2 text-2xl font-semibold tabular-nums text-primary" aria-live="polite">{paymentAmount.format(selected.reduce((total, [, line]) => total + Number(line.value), 0))}</p>
              </div>
              <div className="space-y-3 p-4">
                <dl className="grid grid-cols-2 gap-2 text-sm">
                  <div><dt className="text-slate-600">Payment method</dt><dd className="font-semibold">{methods[method]}</dd></div>
                  <div><dt className="text-slate-600">Invoices allocated</dt><dd className="font-semibold">{selected.length}</dd></div>
                </dl>
                {selected.length > 0 ? (
                  <ul aria-label="Selected invoice allocations" className="divide-y border-t text-sm">
                    {selected.map(([id, line]) => <li key={id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                      <div><span className="block font-medium">{line.number}</span><span className="tabular-nums text-slate-600">{paymentAmount.format(Number(line.value))}</span></div>
                      <Button type="button" variant="ghost" size="sm" aria-label={`Remove allocation for ${line.number}`} onClick={() => {
                        setAllocations((previous) => { const updated = { ...previous }; delete updated[id]; return updated; });
                      }}>Remove</Button>
                    </li>)}
                  </ul>
                ) : (
                  <p className="flex items-start gap-2 rounded-md bg-slate-50 p-3 text-sm text-slate-600">
                    <Info aria-hidden className="mt-0.5 size-4 shrink-0" />
                    {customerId ? 'Enter an amount against at least one invoice.' : 'Choose a customer to get started.'}
                  </p>
                )}
              </div>
            </section>
            {invalidAllocation && <p role="alert" className="text-sm text-destructive">Check the amounts entered before recording the payment.</p>}
            {record.isError && <p role="alert" className="text-sm text-destructive">{extractErrorMessage(record.error) || 'Could not record the collection.'}</p>}
            <Button className="w-full" type="submit" shortcut={['Ctrl', 'Enter']} shortcutLabel="Record customer payment" disabled={!selected.length || invalidAllocation || record.isPending}>{record.isPending ? 'Recording…' : 'Record customer payment'}</Button>
          </aside>
        </form>
      )}
    </div>
  );
}

function ChequeFields({ customerId }: { customerId: string }) {
  const [number, setNumber] = useState('');
  const [date, setDate] = useState('');
  const [bank, setBank] = useState('');
  const search = useDebounce(number.trim(), 350);
  const ready = Boolean(customerId && date && bank.trim() && search && search === number.trim());
  const matches = useQuery({
    queryKey: ['receipt-cheque-check', customerId, search, date],
    enabled: ready,
    retry: false,
    queryFn: async ({ signal }) => {
      const items = [];
      for (let page = 1; ; page++) {
        const result = await pdcApi.list({ view: 'ALL', customerId, search, page, limit: 50 }, signal);
        items.push(...result.items.filter(item =>
          item.customerId === customerId && item.chequeDate.slice(0, 10) === date &&
          item.chequeNumber.trim().toLowerCase() === search.toLowerCase()
        ));
        if (page >= result.meta.totalPages || !result.items.length) return items;
      }
    },
  });
  const duplicate = ready && matches.data?.some(item =>
    item.drawerBank?.trim().toLowerCase() === bank.trim().toLowerCase()
  );
  return (
    <>
      <label className="grid gap-1 text-sm">Cheque number<Input name="chequeNumber" onChange={e => setNumber(e.target.value)} required /></label>
      <label className="grid gap-1 text-sm">Cheque date<Input name="chequeDate" onChange={e => setDate(e.target.value)} type="date" required /></label>
      <label className="grid gap-1 text-sm">Drawer bank<Input name="bankName" onChange={e => setBank(e.target.value)} required /></label>
      {customerId && number.trim() && bank.trim() && date && (!ready || matches.isFetching) && (
        <p data-checking-cheque role="status" className="col-span-full text-sm">Checking cheque history…</p>
      )}
      {duplicate && (
        <p role="alert" className="col-span-full rounded border border-amber-300 bg-amber-50 p-3 text-sm text-amber-950">
          Possible duplicate cheque. The vault already contains this customer, cheque number, date and bank.
          Check the earlier receipt and its status before recording another payment.
          <label className="mt-2 flex items-center gap-2">
            <input key={JSON.stringify([customerId, number, date, bank, matches.data?.map(item => item.id)])}
              type="checkbox" required />
            I checked the matching receipt and confirmed this payment is separate.
          </label>
        </p>
      )}
      {ready && matches.isError && (
        <p role="status" className="col-span-full text-sm">Cheque history unavailable. Verify the receipt with Finance.</p>
      )}
    </>
  );
}
