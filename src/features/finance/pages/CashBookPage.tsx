import { FinanceLink } from '../components/FinanceLink';
import { useState, type FormEvent } from 'react';
import { useSearchParams } from 'react-router-dom';
import { extractErrorMessage } from '../../../api/client';
import {
  useAccounts,
  useCreateVoucher,
  useVoucherPage,
  type FinanceVoucherType,
  type VoucherPaymentMethod,
} from '../../../api/finance';
import { PageHeader } from '../../../components/common/PageHeader';
import { PaginationControls } from '../../../components/common/PaginationControls';
import { Button } from '../../../components/ui/button';
import { Input } from '../../../components/ui/input';
import { formatCurrency, formatDate } from '../../../utils/formatters';

export function CashBookPage() {
  const [params] = useSearchParams();
  const type = params.get('type') === 'receipt' ? 'RECEIPT' : 'PAYMENT';
  const creating = params.get('view') === 'new';
  const typeParam = type.toLowerCase();
  const label = type === 'PAYMENT' ? 'Payment voucher' : 'Receipt voucher';
  return (
    <div className="space-y-5">
      <PageHeader
        title={creating ? `New ${label.toLowerCase()}` : 'Cash Book & Vouchers'}
        breadcrumbs={[{ label: 'Finance', href: '/finance' }, { label: 'Cash Book & Vouchers', href: '/finance/cash-book' }]}
        actions={
          creating
            ? <FinanceLink variant="outline" to={`/finance/cash-book?type=${typeParam}`}>Back to vouchers</FinanceLink>
            : <FinanceLink to={`/finance/cash-book?type=${typeParam}&view=new`}>New {label.toLowerCase()}</FinanceLink>
        }
      />
      {creating ? (
        <VoucherForm key={type} type={type} />
      ) : (
        <>
          <nav aria-label="Voucher type" className="flex gap-2">
            <FinanceLink variant={type === 'PAYMENT' ? 'default' : 'outline'} to="/finance/cash-book?type=payment">Payment vouchers</FinanceLink>
            <FinanceLink variant={type === 'RECEIPT' ? 'default' : 'outline'} to="/finance/cash-book?type=receipt">Receipt vouchers</FinanceLink>
          </nav>
          <VoucherRegistry key={type} type={type} />
        </>
      )}
    </div>
  );
}

function VoucherRegistry({ type }: { type: FinanceVoucherType }) {
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const vouchers = useVoucherPage({ type, page, limit: 20, search: search.trim() || undefined });
  return (
    <section className="space-y-3">
      <Input
        aria-label="Search vouchers"
        className="max-w-md"
        placeholder="Search voucher, party or reference"
        value={search}
        onChange={(event) => { setSearch(event.target.value); setPage(1); }}
      />
      {vouchers.isPending && <p role="status" className="text-sm text-muted-foreground">Loading vouchers…</p>}
      {vouchers.isError && (
        <div role="alert" className="flex items-center gap-2 text-sm text-destructive">
          {extractErrorMessage(vouchers.error) || 'Could not load vouchers.'}
          <Button variant="outline" onClick={() => void vouchers.refetch()}>Retry</Button>
        </div>
      )}
      {vouchers.data?.items.length === 0 && <p className="text-sm text-muted-foreground">No vouchers found.</p>}
      {!!vouchers.data?.items.length && (
        <div className="overflow-x-auto rounded-lg border">
          <table className="w-full text-left text-sm">
            <thead className="bg-muted/50">
              <tr>{['Voucher', 'Date', 'Party', 'Description', 'Accounts', 'Journal', 'Amount'].map((label) => <th key={label} className="whitespace-nowrap p-3">{label}</th>)}</tr>
            </thead>
            <tbody>
              {vouchers.data.items.map((voucher) => (
                <tr key={voucher.id} className="border-t">
                  <td className="whitespace-nowrap p-3 font-medium">{voucher.voucherNumber}</td>
                  <td className="whitespace-nowrap p-3">{formatDate(voucher.transactionDate)}</td>
                  <td className="p-3">{voucher.partyName ?? '—'}</td>
                  <td className="p-3">{voucher.narration}</td>
                  <td className="p-3">{voucher.liquidAccount.code} · {voucher.offsetAccount.code}</td>
                  <td className="whitespace-nowrap p-3">{voucher.journalEntry.entryNumber} · {voucher.journalEntry.status}</td>
                  <td className="whitespace-nowrap p-3">{formatCurrency(Number(voucher.amount))}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {vouchers.data && <PaginationControls currentPage={page} totalItems={vouchers.data.meta.total} pageSize={20} onPageChange={setPage} label="vouchers" />}
    </section>
  );
}

function VoucherForm({ type }: { type: FinanceVoucherType }) {
  const accounts = useAccounts({ isActive: true, limit: 100 });
  const [method, setMethod] = useState<VoucherPaymentMethod>('CASH');
  const [liquidId, setLiquidId] = useState('');
  const [offsetId, setOffsetId] = useState('');
  const [confirmation, setConfirmation] = useState<{ number: string; journal: string }>();
  const create = useCreateVoucher();
  const today = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Colombo' }).format(new Date());
  const receiptCheque = type === 'RECEIPT' && method === 'CHEQUE';
  const liquidAccounts = (accounts.data ?? []).filter((account) =>
    receiptCheque ? account.code === '1018' : account.category?.rootClass === 'ASSET' && account.code !== '1018',
  );

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (create.isPending || confirmation || !liquidId || !offsetId || offsetId === liquidId) return;
    const form = new FormData(event.currentTarget);
    const value = (name: string) => String(form.get(name) ?? '').trim();
    try {
      const voucher = await create.mutateAsync({
        type,
        transactionDate: value('date'),
        amount: Number(value('amount')),
        liquidAccountId: liquidId,
        offsetAccountId: offsetId,
        narration: value('narration'),
        paymentMethod: method,
        partyName: value('party') || undefined,
        referenceNumber: value('reference') || undefined,
        ...(method === 'CHEQUE' && {
          chequeNumber: value('chequeNumber'),
          chequeDate: value('chequeDate'),
          bankName: value('bankName') || undefined,
        }),
      });
      setConfirmation({ number: voucher.voucherNumber, journal: voucher.journalEntry.entryNumber });
    } catch {
      // The mutation exposes the server error without changing the entered values.
    }
  }

  if (confirmation) {
    return (
      <div className="space-y-3 rounded-lg border bg-card p-4" role="status">
        <p>Voucher <strong>{confirmation.number}</strong> posted to journal <strong>{confirmation.journal}</strong>.</p>
        <FinanceLink to={`/finance/cash-book?type=${type.toLowerCase()}`}>View vouchers</FinanceLink>
      </div>
    );
  }

  return (
    <form onSubmit={(event) => void save(event)} className="max-w-3xl space-y-4 rounded-lg border bg-card p-4">
      <p className="text-sm text-muted-foreground">Posting records a balanced journal for this voucher.</p>
      {accounts.isPending && <p role="status" className="text-sm text-muted-foreground">Loading ledger accounts…</p>}
      {accounts.isError && <p role="alert" className="text-sm text-destructive">{extractErrorMessage(accounts.error)} <Button type="button" variant="outline" onClick={() => void accounts.refetch()}>Retry</Button></p>}
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="grid gap-1 text-sm">Date<Input name="date" type="date" defaultValue={today} required /></label>
        <label className="grid gap-1 text-sm">Amount (LKR)<Input name="amount" type="number" min="0.0001" step="0.0001" required /></label>
        <label className="grid gap-1 text-sm">Payment method
          <select className="rounded-md border bg-background p-2" value={method} onChange={(event) => {
            const value = event.target.value;
            if (value === 'CASH' || value === 'BANK_TRANSFER' || value === 'CHEQUE') {
              setMethod(value);
              setLiquidId('');
            }
          }}>
            <option value="CASH">Cash</option>
            <option value="BANK_TRANSFER">Bank transfer</option>
            <option value="CHEQUE">Cheque</option>
          </select>
        </label>
        <label className="grid gap-1 text-sm">Party<Input name="party" maxLength={150} /></label>
        <label className="grid gap-1 text-sm">{receiptCheque ? 'Cheque-in-hand account' : 'Cash or bank account'}
          <select className="min-w-0 rounded-md border bg-background p-2" value={liquidId} onChange={(event) => {
            const id = event.target.value;
            setLiquidId(id);
            if (id === offsetId) setOffsetId('');
          }} required>
            <option value="">Select account</option>
            {liquidAccounts.map((account) => <option key={account.id} value={account.id}>{account.code} · {account.name}</option>)}
          </select>
        </label>
        <label className="grid gap-1 text-sm">Offset account
          <select className="min-w-0 rounded-md border bg-background p-2" value={offsetId} onChange={(event) => setOffsetId(event.target.value)} required>
            <option value="">Select account</option>
            {accounts.data?.filter((account) => account.id !== liquidId && account.code !== '1018').map((account) => <option key={account.id} value={account.id}>{account.code} · {account.name}</option>)}
          </select>
        </label>
        <label className="grid gap-1 text-sm sm:col-span-2">Description<Input name="narration" maxLength={500} required /></label>
        <label className="grid gap-1 text-sm">Reference<Input name="reference" maxLength={100} /></label>
        {method === 'CHEQUE' && (
          <>
            <label className="grid gap-1 text-sm">Cheque number<Input name="chequeNumber" maxLength={50} required /></label>
            <label className="grid gap-1 text-sm">Cheque date<Input name="chequeDate" type="date" required /></label>
            <label className="grid gap-1 text-sm">Bank name<Input name="bankName" maxLength={100} required={receiptCheque} /></label>
          </>
        )}
      </div>
      {create.isError && <p role="alert" className="text-sm text-destructive">{extractErrorMessage(create.error) || 'Could not post the voucher.'}</p>}
      <Button type="submit" disabled={accounts.isPending || accounts.isError || create.isPending}>{create.isPending ? 'Posting…' : 'Post voucher'}</Button>
    </form>
  );
}
