import { FinanceEmptyState } from '../../components/FinanceEmptyState';
import { useDebounce } from '../../../../hooks/useDebounce';
import { useRef, useState } from 'react';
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
interface CreditNote {
  id: string;
  invoice: Invoice;
  amount: string;
  taxAmount: string;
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
  mode: 'credit' | 'allocation';
  embedded?: boolean;
}) {
  const credit = mode === 'credit';
  const title = credit ? 'Customer Credit Notes' : 'Apply Recorded Receipts to Invoices';
  const endpoint = credit ? 'credit-notes' : 'allocations';
  const [params] = useSearchParams();
  const [invoiceSearch, setInvoiceSearch] = useState('');
  const invoiceTerm = useDebounce(invoiceSearch.trim(), 300);
  const [historySearch, setHistorySearch] = useState('');
  const [invoiceId, setInvoiceId] = useState(params.get('invoiceId') || '');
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

  const invoices = useQuery({
    queryKey: [...queryKey, 'invoices', invoiceTerm],
    queryFn: ({ signal }) =>
      apiGet<Invoice[]>(`${root}/invoices`, {
        params: { search: invoiceTerm },
        signal,
      }),
  });
  const receipts = useQuery({
    queryKey: [...queryKey, 'receipts', invoiceId],
    queryFn: ({ signal }) =>
      apiGet<Receipt[]>(`${root}/receipts/${invoiceId}`, { signal }),
    enabled: !credit && Boolean(invoiceId),
  });
  const history = useQuery({
    queryKey: [...queryKey, endpoint, historySearch],
    queryFn: ({ signal }) =>
      apiGet<Array<CreditNote | Allocation>>(`${root}/${endpoint}`, {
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
      const payload = credit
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
      toast.success(credit ? 'Credit note posted.' : 'Receipt allocated.');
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
        credit ? 'Credit note voided.' : 'Receipt allocation removed.',
      );
      await refresh();
    },
    onError: (error) => toast.error(extractErrorMessage(error)),
  });

  const invoice = invoices.data?.find((item) => item.id === invoiceId);
  const receipt = receipts.data?.find((item) => item.id === voucherId);
  const validAmount =
    /^\d{1,15}(\.\d{1,4})?$/.test(amount) &&
    Number(amount) > 0 &&
    Number(amount) <= Number(invoice?.balanceAmount ?? 0) &&
    (credit || Number(amount) <= Number(receipt?.unallocatedAmount ?? 0));

  return (
    <div className="space-y-5">
      {!embedded && <PageHeader title={title} />}
      {!embedded && <div className="flex flex-wrap gap-4 text-sm text-primary">
        <Link to="/finance/receipts/new?type=sales">
          Record a new collection
        </Link>
        {!credit && (
          <Link to="/finance/ar/credit-notes">Customer credit notes</Link>
        )}
      </div>}
      <Card className="p-4">
        <form
          className="space-y-4"
          onSubmit={(event) => {
            event.preventDefault();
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
                  if (credit) setReason('');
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
                  if (credit) setReason('');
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
            {credit ? (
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
                disabled={!credit && !receipt}
                value={amount}
                onChange={(event) => setAmount(event.target.value)}
                required
              />
            </label>
          </div>
          {!credit && receipt && invoice && (
            <div className="flex flex-wrap items-center gap-3 text-sm">
              <span>Invoice due {currency(invoice.balanceAmount)} · Receipt available {currency(receipt.unallocatedAmount)}</span>
              <Button type="button" variant="outline" onClick={() => setAmount(String(Math.min(Number(invoice.balanceAmount), Number(receipt.unallocatedAmount))))}>
                Use maximum available
              </Button>
              {amount && !validAmount && <p role="alert" className="text-destructive">Enter a positive amount within both balances.</p>}
            </div>
          )}
          {!credit && invoiceTerm && invoices.isSuccess && invoices.data.length === 0 && (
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
          {!credit && invoice && receipts.data?.length === 0 && (
            <FinanceEmptyState title="No receipts available to apply" compact>
              Use a posted cash or bank-transfer receipt in this customer’s name, with Accounts Receivable (1020) as the offset account and a balance left to apply.
            </FinanceEmptyState>
          )}
          <Button
            type="submit"
            disabled={
              !invoice ||
              !validAmount ||
              (credit && (!date || !reason.trim())) ||
              submit.isPending
            }
          >
            {credit ? 'Post credit note' : 'Allocate receipt'}
          </Button>
        </form>
      </Card>

      <Card className="p-4">
        <div className="mb-4 max-w-sm">
          <Input
            aria-label={credit ? 'Credit note history' : 'Allocation history'}
            placeholder="Customer, invoice or reference"
            value={historySearch}
            onChange={(event) => setHistorySearch(event.target.value)}
          />
        </div>
        {history.isLoading && <p>Loading history…</p>}
        {history.error && <p role="alert">{history.error.message}</p>}
        {history.data?.length === 0 && (
          <FinanceEmptyState title="No matching records">Recorded credit notes or receipt allocations appear here.</FinanceEmptyState>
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
                      {note && (
                        <td className="p-2">{currency(note.taxAmount)}</td>
                      )}
                      <td className="p-2">
                        {voided ? 'Voided' : credit ? 'Posted' : 'Allocated'}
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
                            {credit ? 'Void' : 'Remove allocation'}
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
