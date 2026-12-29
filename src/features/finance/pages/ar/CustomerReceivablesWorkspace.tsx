import { FinanceEmptyState } from '../../components/FinanceEmptyState';
import { useDebounce } from '../../../../hooks/useDebounce';
import { useRef, useState } from 'react';
import { ArrowUpRight, FileText, History, Info, UserRound, Wallet } from 'lucide-react';
import { CustomerPartyPicker, PartyPicker } from '../../components/PartyPicker';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useSearchParams } from 'react-router-dom';
import { toast } from 'sonner';
import { apiGet, apiPost, extractErrorMessage } from '../../../../api/client';
import { PageHeader } from '../../../../components/common/PageHeader';
import { Button } from '../../../../components/ui/button';
import { Card } from '../../../../components/ui/card';
import { Input } from '../../../../components/ui/input';
import { Select } from '../../../../components/ui/select';
import { formatCurrency, formatDate } from '../../../../utils/formatters';

const root = '/finance/receivables';
const queryKey = ['finance', 'receivables'];
const currency = (amount: string) => formatCurrency(Number(amount));

interface Invoice {
  id: string;
  invoiceNumber: string;
  customerId: string;
  customerName: string;
  balanceAmount: string;
}
interface OpenInvoice extends Invoice {
  availableAdjustmentAmount?: string | null;
}
interface JournalAdjustment {
  id: string;
  invoice: Invoice;
  amount: string;
  taxAmount?: string;
  reason: string;
  journal: { entryNumber: string; transactionDate: string };
  voidJournal: { entryNumber: string } | null;
}
interface Receipt {
  id: string;
  voucherNumber: string;
  partyName: string;
  transactionDate: string;
  unallocatedAmount: string;
}
interface Allocation {
  id: string;
  invoice: Invoice;
  voucher: { voucherNumber: string };
  amount: string;
  createdAt: string;
  voidedAt: string | null;
}
interface VoidTarget {
  id: string;
  reference: string;
}

export function CustomerReceivablesWorkspace({
  mode,
  embedded = false,
}: {
  mode: 'credit' | 'allocation' | 'bad-debt';
  embedded?: boolean;
}) {
  const credit = mode === 'credit';
  const writeOff = mode === 'bad-debt';
  const datedAdjustment = mode !== 'allocation';
  const title = writeOff ? 'Bad Debt Write-Offs · බොල් ණය'
    : credit ? 'Customer Credit Notes' : 'Apply Recorded Receipts to Invoices';
  const endpoint = writeOff ? 'bad-debt-write-offs' : credit ? 'credit-notes' : 'allocations';
  const [params] = useSearchParams();
  const [invoiceSearch, setInvoiceSearch] = useState('');
  const invoiceTerm = useDebounce(invoiceSearch.trim(), 300);
  const [historySearch, setHistorySearch] = useState('');
  const [invoiceId, setInvoiceId] = useState(params.get('invoiceId') || '');
  const [linkedInvoiceId, setLinkedInvoiceId] = useState(writeOff ? params.get('invoiceId') || '' : '');
  const [selectedCustomerId, setSelectedCustomerId] = useState('');
  const [voucherId, setVoucherId] = useState('');
  const [amount, setAmount] = useState('');
  const [reason, setReason] = useState('');
  const [date, setDate] = useState(() =>
    new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Colombo' }).format(
      new Date(),
    ),
  );
  const [voidTarget, setVoidTarget] = useState<VoidTarget | null>(null);
  const [voidReason, setVoidReason] = useState('');
  const request = useRef<{ payload: string; id: string } | null>(null);
  const queryClient = useQueryClient();

  const linkedInvoice = useQuery({
    queryKey: [...queryKey, 'invoice', linkedInvoiceId],
    queryFn: async ({ signal }) => (await apiGet<OpenInvoice[]>(`${root}/invoices`, {
      params: { invoiceId: linkedInvoiceId },
      signal,
    })).find((item) => item.id === linkedInvoiceId) ?? null,
    enabled: Boolean(linkedInvoiceId),
  });
  const customerId = writeOff ? selectedCustomerId || linkedInvoice.data?.customerId || '' : '';
  const invoices = useQuery({
    queryKey: [...queryKey, 'invoices', invoiceTerm, customerId],
    queryFn: ({ signal }) =>
      apiGet<OpenInvoice[]>(`${root}/invoices`, {
        params: { search: invoiceTerm, ...(customerId ? { customerId } : {}) },
        signal,
      }),
    enabled: !writeOff || Boolean(customerId),
  });
  const receipts = useQuery({
    queryKey: [...queryKey, 'receipts', invoiceId],
    queryFn: ({ signal }) =>
      apiGet<Receipt[]>(`${root}/receipts/${invoiceId}`, { signal }),
    enabled: !datedAdjustment && Boolean(invoiceId),
  });
  const history = useQuery({
    queryKey: [...queryKey, endpoint, historySearch],
    queryFn: ({ signal }) =>
      apiGet<Array<JournalAdjustment | Allocation>>(`${root}/${endpoint}`, {
        params: { search: historySearch },
        signal,
      }),
  });

  const refresh = async () => {
    await Promise.all(
      [
        queryKey,
        ['invoices'],
        ['customers'],
        ['finance', 'coa'],
        ['finance', 'journals'],
        ['finance', 'reports'],
      ].map((key) => queryClient.invalidateQueries({ queryKey: key })),
    );
  };

  const submit = useMutation({
    mutationFn: () => {
      const payload = datedAdjustment
        ? { invoiceId, amount, reason: reason.trim(), date }
        : { invoiceId, voucherId, amount };
      const serialized = JSON.stringify(payload);
      if (request.current?.payload !== serialized) {
        request.current = { payload: serialized, id: crypto.randomUUID() };
      }
      return apiPost(`${root}/${endpoint}`, {
        ...payload,
        requestId: request.current.id,
      });
    },
    onSuccess: async () => {
      request.current = null;
      setAmount('');
      setReason('');
      setVoucherId('');
      if (writeOff && customerId) setSelectedCustomerId(customerId);
      toast.success(writeOff ? 'Bad-debt write-off posted.' : credit ? 'Credit note posted.' : 'Receipt allocated.');
      await refresh();
    },
    onError: (error) => toast.error(extractErrorMessage(error)),
  });

  const voidRecord = useMutation({
    mutationFn: (target: VoidTarget) =>
      apiPost(`${root}/${endpoint}/${target.id}/void`, {
        reason: voidReason.trim(),
      }),
    onSuccess: async () => {
      setVoidTarget(null);
      setVoidReason('');
      toast.success(
        writeOff ? 'Bad-debt write-off reversed.' : credit ? 'Credit note voided.' : 'Receipt allocation removed.',
      );
      await refresh();
    },
    onError: (error) => toast.error(extractErrorMessage(error)),
  });

  const customerInvoices = invoices.data?.filter((item) => !writeOff || item.customerId === customerId);
  const invoice = customerInvoices?.find((item) => item.id === invoiceId)
    ?? (linkedInvoice.data?.id === invoiceId ? linkedInvoice.data : undefined);
  const changeCustomer = (id: string) => {
    setLinkedInvoiceId('');
    setSelectedCustomerId(id);
    setInvoiceId('');
    setInvoiceSearch('');
    setAmount('');
    setReason('');
  };
  const changeWriteOffInvoice = (id: string, search: string) => {
    if (linkedInvoiceId && customerId) setSelectedCustomerId(customerId);
    setLinkedInvoiceId('');
    setInvoiceId(id);
    setInvoiceSearch(search);
    setAmount('');
    setReason('');
  };
  const receipt = receipts.data?.find((item) => item.id === voucherId);
  const availableAmount = writeOff ? invoice?.availableAdjustmentAmount : invoice?.availableAdjustmentAmount ?? invoice?.balanceAmount;
  const hasWriteOffLimit = availableAmount != null && availableAmount !== '' && Number.isFinite(Number(availableAmount));
  const pendingCollectionAmount = invoice && hasWriteOffLimit
    ? Math.max(0, Number(invoice.balanceAmount) - Number(availableAmount))
    : 0;
  const validAmount =
    /^\d{1,15}(\.\d{1,4})?$/.test(amount) &&
    Number(amount) > 0 &&
    Number(amount) <= Number(availableAmount ?? 0) &&
    (datedAdjustment || Number(amount) <= Number(receipt?.unallocatedAmount ?? 0));

  return (
    <div className="space-y-5">
      {!embedded && !writeOff && <PageHeader title={title} />}
      {writeOff && (
        <header className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-primary/15 bg-primary/5 px-5 py-5 sm:px-6">
          <div className="flex min-w-0 items-start gap-3">
            <div className="rounded-lg bg-primary p-2.5 text-primary-foreground"><Wallet className="size-5" aria-hidden /></div>
            <div>
              <h1 className="text-xl font-semibold text-slate-900 sm:text-2xl">{title}</h1>
              <p className="mt-1 text-sm text-slate-600">Write off part or all of an unpaid customer invoice.</p>
            </div>
          </div>
          <Link className="inline-flex items-center gap-1.5 text-sm font-medium text-primary hover:underline" to="/finance/income?tab=receipts">
            Back to customer invoice payments <ArrowUpRight className="size-4" aria-hidden />
          </Link>
        </header>
      )}
      {!embedded && !writeOff && <div className="flex flex-wrap gap-4 text-sm text-primary">
        <Link to="/finance/receipts/new?type=sales">
          Record a new collection
        </Link>
        {!credit && <Link to="/finance/ar/credit-notes">Customer credit notes</Link>}
        {!writeOff && <Link to="/finance/ar/bad-debt-write-offs">Bad debt write-offs</Link>}
      </div>}
      {writeOff ? (
        <form className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(275px,0.55fr)]"
          onSubmit={(event) => {
            event.preventDefault();
            if (invoice && validAmount && date && reason.trim() && !submit.isPending) submit.mutate();
          }}>
          <Card className="divide-y divide-slate-100">
            <section className="space-y-4 p-5 sm:p-6" aria-labelledby="write-off-invoice-heading">
              <h2 id="write-off-invoice-heading" className="flex items-center gap-2 text-base font-semibold text-slate-900">
                <UserRound className="size-4 text-primary" aria-hidden /> Customer and invoice
              </h2>
              <div className="grid gap-4 sm:grid-cols-2">
                <CustomerPartyPicker label="Customer" id={customerId} onChange={changeCustomer} />
                {customerId ? (
                  <PartyPicker
                    label="Invoice"
                    placeholder="Search this customer's open invoices"
                    selected={invoice && { id: invoice.id, name: invoice.invoiceNumber }}
                    search={invoiceSearch}
                    onSearch={(value) => changeWriteOffInvoice('', value)}
                    onSelect={(item) => changeWriteOffInvoice(item.id, '')}
                    options={(customerInvoices ?? []).map((item) => ({
                      id: item.id,
                      name: item.invoiceNumber,
                      code: `${currency(item.balanceAmount)} due`,
                    }))}
                    loading={invoices.isFetching || invoiceTerm !== invoiceSearch.trim()}
                    failed={invoices.isError}
                    emptyMessage="No matching open invoices for this customer."
                    errorMessage="Open invoices could not be loaded."
                  />
                ) : (
                  <label className="text-sm font-medium">
                    <span className="mb-1.5 block">Invoice</span>
                    <Input disabled placeholder="Select a customer first" />
                  </label>
                )}
              </div>
              {linkedInvoiceId && linkedInvoice.isSuccess && !linkedInvoice.data && (
                <p className="text-sm text-amber-900" role="status">This invoice is no longer open. Select a customer to find another invoice.</p>
              )}
              {linkedInvoiceId && linkedInvoice.isError && (
                <p className="text-sm text-destructive" role="alert">This invoice could not be loaded. Select a customer to continue.</p>
              )}
            </section>
            <section className="space-y-4 p-5 sm:p-6" aria-labelledby="write-off-details-heading">
              <h2 id="write-off-details-heading" className="flex items-center gap-2 text-base font-semibold text-slate-900">
                <FileText className="size-4 text-primary" aria-hidden /> Write-off details
              </h2>
              <div className="grid gap-4 sm:grid-cols-2">
                <label className="space-y-1.5 text-sm font-medium">
                  <span>Amount to write off</span>
                  <Input inputMode="decimal" placeholder="0.00" value={amount} disabled={!invoice || !hasWriteOffLimit || Number(availableAmount) <= 0}
                    onChange={(event) => setAmount(event.target.value)} aria-invalid={Boolean(amount && !validAmount)} required />
                </label>
                <label className="space-y-1.5 text-sm font-medium">
                  <span>Write-off date</span>
                  <Input type="date" value={date} onChange={(event) => setDate(event.target.value)} disabled={!invoice} required />
                </label>
                <label className="space-y-1.5 text-sm font-medium sm:col-span-2">
                  <span>Reason</span>
                  <Input value={reason} onChange={(event) => setReason(event.target.value)} placeholder="Why is this balance uncollectible?"
                    maxLength={255} disabled={!invoice} required />
                </label>
              </div>
              {amount && !validAmount && <p role="alert" className="text-sm text-destructive">Enter a positive amount within the available balance.</p>}
            </section>
          </Card>
          <Card className="overflow-hidden">
            <div className="border-b border-primary/10 bg-primary/5 px-5 py-4">
              <h2 className="text-base font-semibold text-slate-900">Balance summary</h2>
              {invoice && <p className="mt-1 break-words text-sm text-slate-600">{invoice.invoiceNumber} · {invoice.customerName}</p>}
            </div>
            <div className="space-y-4 p-5">
              {!invoice ? (
                <p className="text-sm text-slate-600">Select an invoice to check how much can be written off.</p>
              ) : (
                <>
                  <dl className="space-y-3 text-sm" aria-live="polite">
                    <div className="flex flex-wrap justify-between gap-2"><dt className="text-slate-600">Invoice outstanding</dt><dd className="font-semibold">{currency(invoice.balanceAmount)}</dd></div>
                    {pendingCollectionAmount > 0 && (
                      <div className="flex flex-wrap justify-between gap-2"><dt className="text-slate-600">Held for pending collections</dt><dd className="font-semibold text-amber-900">{formatCurrency(pendingCollectionAmount)}</dd></div>
                    )}
                    <div className="rounded-lg border border-primary/15 bg-primary/5 p-3 text-primary">
                      <dt className="text-sm font-medium">Available to write off</dt>
                      <dd className="mt-1 text-xl font-semibold">{hasWriteOffLimit && availableAmount != null ? currency(availableAmount) : 'Unavailable'}</dd>
                    </div>
                    {validAmount && <div className="flex flex-wrap justify-between gap-2"><dt className="text-slate-600">Outstanding after write-off</dt><dd className="font-semibold">{formatCurrency(Number(invoice.balanceAmount) - Number(amount))}</dd></div>}
                  </dl>
                  {!hasWriteOffLimit || Number(availableAmount) <= 0 ? (
                    <div className="flex items-start gap-2 rounded-lg bg-amber-50 p-3 text-sm text-amber-900" role="status">
                      <Info className="mt-0.5 size-4 shrink-0" aria-hidden />
                      <p>{!hasWriteOffLimit ? 'The server did not provide a write-off limit. Refresh the page to retry.' :
                        pendingCollectionAmount > 0 ? 'Pending collections cover the full outstanding balance. Once they are processed, check this invoice again.' :
                        'This invoice has no balance available to write off.'}</p>
                    </div>
                  ) : (
                    <Button className="w-full" type="button" variant="outline" onClick={() => setAmount(availableAmount ?? '')}>
                      {Number(availableAmount) === Number(invoice.balanceAmount) ? 'Use full outstanding balance' : 'Use maximum available'}
                    </Button>
                  )}
                </>
              )}
              <Button className="w-full" type="submit" shortcut={['Ctrl', 'Enter']} shortcutLabel="Post write-off" disabled={!invoice || !validAmount || !date || !reason.trim() || submit.isPending}>
                {submit.isPending ? 'Posting write-off…' : 'Post write-off'}
              </Button>
            </div>
          </Card>
        </form>
      ) : (
      <Card className="p-4">
        <form
          className="space-y-4"
          onSubmit={(event) => {
            event.preventDefault();
            if (!invoice || !validAmount || (datedAdjustment && (!date || !reason.trim())) || submit.isPending) return;
            submit.mutate();
          }}
        >
          <div className="grid gap-4 md:grid-cols-2">
            <label className="text-sm">
              Find posted invoices
              <Input
                aria-label="Find posted invoices"
                value={invoiceSearch}
                onChange={(event) => {
                  setInvoiceSearch(event.target.value);
                  setInvoiceId('');
                  setVoucherId('');
                  setAmount('');
                  if (datedAdjustment) setReason('');
                }}
                placeholder="Invoice number or customer"
              />
            </label>
            <div>
              <label htmlFor="receivables-invoice" className="text-sm">
                Invoice
              </label>
              <Select
                id="receivables-invoice"
                searchable={false}
                disabled={invoices.isFetching || invoiceTerm !== invoiceSearch.trim() || !invoices.data?.length}
                value={invoiceId || 'choose-invoice'}
                onChange={(event) => {
                  setInvoiceId(event.target.value);
                  setVoucherId('');
                  setAmount('');
                  if (datedAdjustment) setReason('');
                }}
                required
              >
                <option value="choose-invoice" disabled>
                  {invoices.isFetching || invoiceTerm !== invoiceSearch.trim()
                    ? 'Loading invoices…'
                    : invoices.data?.length === 0 ? 'No matching posted invoices' : 'Select an open invoice'}
                </option>
                {invoices.data?.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.invoiceNumber} · {item.customerName} ·{' '}
                    {currency(item.balanceAmount)} due
                  </option>
                ))}
              </Select>
            </div>
            {datedAdjustment ? (
              <>
                <label className="text-sm">
                  Credit note date
                  <Input
                    type="date"
                    value={date}
                    onChange={(event) => setDate(event.target.value)}
                    required
                  />
                </label>
                <label className="text-sm">
                  Reason
                  <Input
                    value={reason}
                    onChange={(event) => setReason(event.target.value)}
                    maxLength={255}
                    required
                  />
                </label>
              </>
            ) : (
              <div>
                <label htmlFor="receivables-voucher" className="text-sm">
                  Receipt with an available balance
                </label>
                <Select
                  id="receivables-voucher"
                  value={voucherId || 'choose-voucher'}
                  onChange={(event) => { setVoucherId(event.target.value); setAmount(''); }}
                  required
                  disabled={!invoice || receipts.isFetching}
                >
                  <option value="choose-voucher" disabled>
                    {receipts.isFetching
                      ? 'Loading receipts…'
                      : 'Select a receipt'}
                  </option>
                  {receipts.data?.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.voucherNumber} · {item.partyName} ·{' '}
                      {formatDate(item.transactionDate)} ·{' '}
                      {currency(item.unallocatedAmount)} left
                    </option>
                  ))}
                </Select>
              </div>
            )}
            <label className="text-sm">
              {credit ? 'Credit amount including VAT' : 'Amount to allocate'}
              <Input
                inputMode="decimal"
                disabled={!datedAdjustment && !receipt}
                value={amount}
                onChange={(event) => setAmount(event.target.value)}
                required
              />
            </label>
          </div>
          {invoice && pendingCollectionAmount > 0 && (
            <p role="status" className="text-sm text-amber-900">
              Pending collections {formatCurrency(pendingCollectionAmount)} · Available {formatCurrency(Number(availableAmount))}
            </p>
          )}
          {!datedAdjustment && receipt && invoice && (
            <div className="flex flex-wrap items-center gap-3 text-sm">
              <span>Invoice due {currency(invoice.balanceAmount)} · Receipt available {currency(receipt.unallocatedAmount)}</span>
              <Button type="button" variant="outline" onClick={() => setAmount(String(Math.min(Number(availableAmount), Number(receipt.unallocatedAmount))))}>
                Use maximum available
              </Button>
              {amount && !validAmount && <p role="alert" className="text-destructive">Enter a positive amount within both balances.</p>}
            </div>
          )}
          {!datedAdjustment && invoiceTerm && invoices.isSuccess && invoices.data.length === 0 && (
            <FinanceEmptyState title="No posted invoice matches" compact>
              Search by invoice number or customer. Only posted invoices with a balance can receive an allocation.
            </FinanceEmptyState>
          )}
          {invoices.error && (
            <p role="alert" className="text-sm text-red-700">
              {invoices.error.message}
            </p>
          )}
          {receipts.error && (
            <p role="alert" className="text-sm text-red-700">
              {receipts.error.message}
            </p>
          )}
          {!datedAdjustment && invoice && receipts.data?.length === 0 && (
            <FinanceEmptyState title="No receipts available to apply" compact>
              Use a posted cash or bank-transfer receipt in this customer’s name, with Accounts Receivable (1020) as the offset account and a balance left to apply.
            </FinanceEmptyState>
          )}
          <Button
            type="submit"
            shortcut={['Ctrl', 'Enter']}
            shortcutLabel={credit ? 'Post credit note' : 'Allocate receipt'}
            disabled={
              !invoice ||
              !validAmount ||
              (datedAdjustment && (!date || !reason.trim())) ||
              submit.isPending
            }
          >
            {credit ? 'Post credit note' : 'Allocate receipt'}
          </Button>
        </form>
      </Card>

      )}

      <Card className="p-4">
        <div className={writeOff ? 'mb-4 flex flex-wrap items-center justify-between gap-3' : 'mb-4 max-w-sm'}>
          {writeOff && <h2 className="flex items-center gap-2 text-base font-semibold text-slate-900"><History className="size-4 text-primary" aria-hidden /> Write-off history</h2>}
          <Input className={writeOff ? 'w-full sm:max-w-xs' : undefined}
            aria-label={writeOff ? 'Write-off history' : credit ? 'Credit note history' : 'Allocation history'}
            placeholder="Customer, invoice or reference"
            value={historySearch}
            onChange={(event) => setHistorySearch(event.target.value)}
          />
        </div>
        {history.isLoading && <p>Loading history…</p>}
        {history.error && <p role="alert">{history.error.message}</p>}
        {history.data?.length === 0 && (
          <FinanceEmptyState title={writeOff && !historySearch ? 'No write-offs recorded yet' : 'No matching records'}> {writeOff ? 'Posted and reversed write-offs appear here.' : 'Recorded credit notes or receipt allocations appear here.'}</FinanceEmptyState>
        )}
        {history.data && history.data.length > 0 && (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b">
                  <th className="p-2">Reference</th>
                  <th className="p-2">Invoice</th>
                  <th className="p-2">Customer</th>
                  <th className="p-2">Date</th>
                  <th className="p-2">Amount</th>
                  {credit && <th className="p-2">VAT</th>}
                  <th className="p-2">Status</th>
                  <th className="p-2">Action</th>
                </tr>
              </thead>
              <tbody>
                {history.data.map((row) => {
                  const note = 'journal' in row ? row : null;
                  const allocation = 'voucher' in row ? row : null;
                  const reference =
                    note?.journal.entryNumber ??
                    allocation?.voucher.voucherNumber ??
                    '';
                  const voided = Boolean(
                    note?.voidJournal || allocation?.voidedAt,
                  );
                  return (
                    <tr key={row.id} className="border-b">
                      <td className="p-2">
                        {reference}
                        {note && (
                          <div className="text-xs text-slate-600">
                            {note.reason}
                          </div>
                        )}
                      </td>
                      <td className="p-2">{row.invoice.invoiceNumber}</td>
                      <td className="p-2">{row.invoice.customerName}</td>
                      <td className="p-2">
                        {formatDate(
                          note?.journal.transactionDate ??
                            allocation?.createdAt ??
                            '',
                        )}
                      </td>
                      <td className="p-2">{currency(row.amount)}</td>
                      {credit && note?.taxAmount !== undefined && (
                        <td className="p-2">{currency(note.taxAmount)}</td>
                      )}
                      <td className="p-2">
                        {writeOff ? (
                          <span className={voided ? 'rounded-full bg-slate-100 px-2 py-1 text-xs font-medium text-slate-700'
                            : 'rounded-full bg-emerald-50 px-2 py-1 text-xs font-medium text-emerald-800'}>
                            {voided ? 'Reversed' : 'Posted'}
                          </span>
                        ) : voided ? 'Voided' : datedAdjustment ? 'Posted' : 'Allocated'}
                        {note?.voidJournal && (
                          <div>{note.voidJournal.entryNumber}</div>
                        )}
                      </td>
                      <td className="p-2">
                        {!voided && (
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() => {
                              setVoidTarget({ id: row.id, reference });
                              setVoidReason('');
                            }}
                          >
                            {writeOff ? 'Reverse write-off' : credit ? 'Void' : 'Remove allocation'}
                          </Button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        {voidTarget && (
          <form
            className="mt-4 flex flex-wrap items-end gap-3"
            onSubmit={(event) => {
              event.preventDefault();
              voidRecord.mutate(voidTarget);
            }}
          >
            <Input
              aria-label={`Reason for reversing ${voidTarget.reference}`}
              value={voidReason}
              onChange={(event) => setVoidReason(event.target.value)}
              required
              maxLength={255}
            />
            <Button
              type="submit"
              shortcut={['Ctrl', 'Enter']}
              shortcutLabel="Confirm reversal"
              disabled={!voidReason.trim() || voidRecord.isPending}
            >
              Confirm reversal
            </Button>
            <Button
              type="button"
              variant="outline"
              disabled={voidRecord.isPending}
              onClick={() => setVoidTarget(null)}
            >
              Cancel
            </Button>
          </form>
        )}
      </Card>
    </div>
  );
}
