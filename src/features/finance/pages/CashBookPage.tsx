import { useQuery } from '@tanstack/react-query';
import { useSafeQueryClient } from '../../../api/finance/vouchers/vouchers.hooks';
import { isBankAccount, isCashAccount } from '../cashBankAccounts';
import { Download } from 'lucide-react';
import { toast } from 'sonner';
import { exportDocument } from '../../../services/documentExport';
import { paymentVoucherDocument, printableFinanceVoucher } from '../services/financeExportDocuments';
import { FinanceEmptyState } from '../components/FinanceEmptyState';
import { VoucherPartyPicker } from '../components/PartyPicker';
import { Select } from '../../../components/ui/select';
import { PaymentMethodChoices } from '../components/PaymentMethodChoices';
import { FinanceLink } from '../components/FinanceLink';
import { useState, type FormEvent } from 'react';
import { useLocation, useSearchParams } from 'react-router-dom';
import { getOriginalReturnTo, getReturnLabel } from '../../../utils/navigationContext';
import { ArrowDownLeft, ArrowUpRight, BookOpen, Search, CheckCircle2 } from 'lucide-react';
import { Badge } from '../../../components/ui/badge';
import { extractErrorMessage } from '../../../api/client';
import {
  useAccounts,
  useCreateVoucher,
  useVoucherPage,
  vouchersApi,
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
  const location = useLocation();
  const type = params.get('type') === 'receipt' ? 'RECEIPT' : 'PAYMENT';
  const creating = params.get('view') === 'new';
  const typeParam = type.toLowerCase();
  const label = type === 'PAYMENT' ? 'Payment voucher' : 'Receipt voucher';
  const registry = `/finance/cash-book?type=${typeParam}`;
  const origin = getOriginalReturnTo(location.state, location.pathname + location.search);
  const labelForOrigin = getReturnLabel(location.state, 'previous screen');
  const returnToVouchers = origin?.split('?')[0] === location.pathname ? origin : registry;
  const draft = new URLSearchParams(params);
  draft.set('view', 'new');
  draft.set('type', typeParam);
  return (
    <div className="space-y-5">
      <PageHeader
        title={creating ? `New ${label.toLowerCase()}` : 'Cash Book & Vouchers'}
        subtitle={creating ? undefined : 'Track payments and receipts with their journal references.'}
        backUrl={origin}
        backLabel={origin ? labelForOrigin : undefined}
        breadcrumbs={[
          { label: 'Finance', href: '/finance' },
          { label: 'Cash Book & Vouchers', href: registry },
          ...(creating ? [{ label: `New ${label.toLowerCase()}` }] : []),
        ]}
        actions={
          creating
            ? <FinanceLink variant="outline" to={returnToVouchers}>{origin && origin !== returnToVouchers ? 'View vouchers' : 'Back to vouchers'}</FinanceLink>
            : <FinanceLink fromLabel="vouchers" to={`${registry.split('?')[0]}?${draft}`}>New {label.toLowerCase()}</FinanceLink>
        }
      />
      {creating ? (
        <VoucherForm key={type} type={type} registry={returnToVouchers} />
      ) : (
        <>
          <nav aria-label="Voucher type" className="finance-segmented w-fit">
            <FinanceLink variant={type === 'PAYMENT' ? 'default' : 'outline'} aria-current={type === 'PAYMENT' ? 'page' : undefined} to="/finance/cash-book?type=payment"><ArrowUpRight className="mr-1.5 h-4 w-4" />Payment vouchers</FinanceLink>
            <FinanceLink variant={type === 'RECEIPT' ? 'default' : 'outline'} aria-current={type === 'RECEIPT' ? 'page' : undefined} to="/finance/cash-book?type=receipt"><ArrowDownLeft className="mr-1.5 h-4 w-4" />Receipt vouchers</FinanceLink>
          </nav>
          <VoucherRegistry key={type} type={type} />
        </>
      )}
    </div>
  );
}

export function VoucherRegistry({ type }: { type: FinanceVoucherType }) {
  const { pathname } = useLocation();
  const [params, setParams] = useSearchParams();
  const requestedPage = Number(params.get('page'));
  const page = Number.isSafeInteger(requestedPage) && requestedPage > 0 ? requestedPage : 1;
  const search = params.get('search') ?? '';
  function update(key: 'page' | 'search', value: string) {
    setParams((current) => {
      const next = new URLSearchParams(current);
      if (key === 'search') next.delete('page');
      if (value) next.set(key, value); else next.delete(key);
      return next;
    }, { replace: key === 'search' });
  }
  const vouchers = useVoucherPage({ type, page, limit: 20, search: search.trim() || undefined });
  const pageTotal = vouchers.data?.items.reduce((total, item) => total + Number(item.amount), 0) ?? 0;
  return (
    <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-3 shadow-sm sm:p-4">
      {vouchers.data && (
        <div className="finance-metrics gap-3">
          <div className="rounded-lg border border-border bg-primary-light/50 p-3.5">
            <p className="text-sm font-medium">{type === 'PAYMENT' ? 'Payments on this page' : 'Receipts on this page'}</p>
            <p className="mt-1 text-xl font-bold tabular-nums">{formatCurrency(pageTotal)}</p>
          </div>
          <div className="rounded-lg border border-border bg-primary-light/50 p-3.5">
            <p className="text-sm font-medium">Matching vouchers</p>
            <p className="mt-1 text-xl font-bold tabular-nums">{vouchers.data.meta.total}</p>
          </div>
        </div>
      )}
      <div className="relative max-w-md">
      <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-500" />
      <Input
        aria-label="Search vouchers"
        className="pl-9"
        placeholder="Search voucher, party or reference"
        value={search}
        onChange={(event) => update('search', event.target.value)}
      />
      </div>
      {vouchers.isPending && <p role="status" className="text-sm text-muted-foreground">Loading vouchers…</p>}
      {vouchers.isError && (
        <div role="alert" className="flex items-center gap-2 text-sm text-destructive">
          {extractErrorMessage(vouchers.error) || 'Could not load vouchers.'}
          <Button variant="outline" onClick={() => void vouchers.refetch()}>Retry</Button>
        </div>
      )}
      {vouchers.data?.items.length === 0 && (
        <FinanceEmptyState title={search ? 'No matching vouchers' : 'No vouchers recorded'}
          action={search ? (
            <Button variant="outline" onClick={() => update('search', '')}>Clear search</Button>
          ) : (
            <FinanceLink fromLabel="vouchers" to={`${pathname}?${new URLSearchParams({ ...Object.fromEntries(params), view: 'new' })}`}>
              {type === 'PAYMENT' ? 'Record expense' : 'Record receipt'}
            </FinanceLink>
          )}>
          {search ? 'Try a different voucher number, party, or reference.' : 'Posted vouchers will appear here and remain available for PDF download.'}
        </FinanceEmptyState>
      )}
      {!!vouchers.data?.items.length && (
        <div className="overflow-x-auto rounded-lg border">
          <table className="finance-records w-full text-left text-sm">
            <thead className="bg-muted/50">
              <tr>{['Voucher', 'Date', 'Party', 'Description', 'Accounts', 'Journal', 'Amount', 'Download'].map((label) => <th key={label} className="whitespace-nowrap p-3">{label}</th>)}</tr>
            </thead>
            <tbody>
              {vouchers.data.items.map((voucher) => (
                <tr key={voucher.id} className="border-t">
                  <td data-label="Voucher" className="whitespace-nowrap p-3 font-medium">{voucher.voucherNumber}</td>
                  <td data-label="Date" className="whitespace-nowrap p-3">{formatDate(voucher.transactionDate)}</td>
                  <td data-label="Party" className="p-3">{voucher.partyName ?? '—'}</td>
                  <td data-label="Description" className="p-3">{voucher.narration}</td>
                  <td data-label="Accounts" className="p-3">{voucher.liquidAccount.code} · {voucher.offsetAccount.code}</td>
                  <td data-label="Journal" className="whitespace-nowrap p-3"><div className="flex flex-wrap items-center gap-1.5"><FinanceLink variant="ghost" fromLabel={type === 'PAYMENT' ? 'Payment vouchers' : 'Receipt vouchers'} className="min-h-0 p-0 text-xs font-semibold text-primary hover:underline" to={`/finance/journal/new?id=${encodeURIComponent(voucher.journalEntryId)}`}>{voucher.journalEntry.entryNumber}</FinanceLink><Badge variant={voucher.journalEntry.status === 'POSTED' ? 'success' : 'outline'}>{voucher.journalEntry.status}</Badge></div></td>
                  <td data-label="Amount" className="whitespace-nowrap p-3">{formatCurrency(Number(voucher.amount))}</td>
                  <td data-label="Download" className="p-3"><VoucherDownload id={voucher.id} number={voucher.voucherNumber} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {vouchers.data && <PaginationControls currentPage={page} totalItems={vouchers.data.meta.total} pageSize={20} onPageChange={(nextPage) => update('page', String(nextPage))} label="vouchers" />}
    </section>
  );
}

function VoucherDownload({ id, number }: { id: string; number: string }) {
  const [busy, setBusy] = useState(false);
  async function download() {
    setBusy(true);
    try {
      await exportDocument(async () => paymentVoucherDocument(printableFinanceVoucher(await vouchersApi.getById(id))), 'pdf');
    } catch (error) {
      toast.error(extractErrorMessage(error, 'Could not download the voucher.'));
    } finally {
      setBusy(false);
    }
  }
  return (
    <Button type="button" variant="outline" size="sm" aria-label={`Download ${number} PDF`} disabled={busy}
      onClick={() => void download()} className="gap-1.5">
      <Download className="size-3.5" aria-hidden />{busy ? 'Preparing…' : 'PDF'}
    </Button>
  );
}

export function VoucherForm({ type, registry, freight = false }: { type: FinanceVoucherType; registry?: string; freight?: boolean }) {
  const [grnId, setGrnId] = useState('');
  const balances = useQuery({
    queryKey: ['finance', 'vouchers', 'freight'],
    queryFn: ({ signal }) => vouchersApi.freight(signal),
    enabled: freight,
    staleTime: 0,
  }, useSafeQueryClient());
  const selected = balances.data?.find((row) => row.id === grnId);
  const accounts = useAccounts({ isActive: true, limit: 100 });
  const [party, setParty] = useState('');
  const [method, setMethod] = useState<VoucherPaymentMethod>('CASH');
  const [amount, setAmount] = useState('');
  const [liquidId, setLiquidId] = useState('');
  const [offsetId, setOffsetId] = useState('');
  const [formError, setFormError] = useState('');
  const [confirmation, setConfirmation] = useState<{ id: string; number: string; journal: string }>();
  const create = useCreateVoucher();
  const today = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Colombo' }).format(new Date());
  const receiptCheque = type === 'RECEIPT' && method === 'CHEQUE';
  const liquidAccounts = (accounts.data ?? []).filter((account) =>
    receiptCheque ? account.code === '1018' :
      !account.protectedPostingWorkflow && (method === 'CASH' ? isCashAccount(account) : isBankAccount(account)),
  );

  const offsetAccounts = (accounts.data ?? []).filter((account) =>
    account.id !== liquidId && account.code !== '1018' &&
    !account.protectedPostingWorkflow &&
    (type !== 'RECEIPT' || account.code !== '1020'),
  );

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (create.isPending || confirmation) return;
    const invalid = event.currentTarget.querySelector<HTMLInputElement | HTMLSelectElement>(':invalid');
    if (invalid) {
      const label = invalid.closest('label')?.firstChild?.textContent?.trim() ?? 'this field';
      setFormError(`${label}: ${invalid.validationMessage}`);
      invalid.focus();
      return;
    }
    if (freight && (!selected || !party.trim() || Number(amount) > Number(selected.outstanding))) {
      setFormError('Choose a GRN, enter the carrier and check the outstanding amount.');
      return;
    }
    if (!liquidAccounts.some((account) => account.id === liquidId) || (!freight && !offsetAccounts.some((account) => account.id === offsetId))) {
      setFormError('Choose two different ledger accounts.');
      return;
    }
    setFormError('');
    const form = new FormData(event.currentTarget);
    const value = (name: string) => String(form.get(name) ?? '').trim();
    try {
      const voucher = await create.mutateAsync({
        type,
        transactionDate: value('date'),
        amount: Number(value('amount')),
        liquidAccountId: liquidId,
        offsetAccountId: selected?.accountId ?? offsetId,
        freightGrnId: selected?.id,
        narration: value('narration'),
        paymentMethod: method,
        partyName: party.trim() || undefined,
        referenceNumber: value('reference') || undefined,
        ...(method === 'CHEQUE' && {
          chequeNumber: value('chequeNumber'),
          chequeDate: value('chequeDate'),
          bankName: value('bankName') || undefined,
        }),
      });
      setConfirmation({ id: voucher.id, number: voucher.voucherNumber, journal: voucher.journalEntry.entryNumber });
    } catch {
      // The mutation exposes the server error without changing the entered values.
    }
  }

  if (confirmation) {
    return (
      <section className="flex max-w-xl items-start gap-4 rounded-2xl border border-border bg-white p-5 text-foreground" role="status">
        <CheckCircle2 className="mt-0.5 h-6 w-6 shrink-0 text-emerald-700" />
        <div className="space-y-2">
          <h2 className="font-semibold">Voucher posted</h2>
          <p className="text-sm">{confirmation.number} · Journal {confirmation.journal}</p>
          <VoucherDownload id={confirmation.id} number={confirmation.number} />
          <FinanceLink className="ml-2" to={registry ?? `/finance/cash-book?type=${type.toLowerCase()}`} variant="outline">View vouchers</FinanceLink>
        </div>
      </section>
    );
  }

  const receipt = type === 'RECEIPT';
  const liquid = accounts.data?.find((account) => account.id === liquidId);
  const offset = freight ? { code: '2120', name: 'Accrued Freight Clearing' } : offsetAccounts.find((account) => account.id === offsetId);
  const journalLines = [
    { side: 'Debit', account: receipt ? liquid : offset },
    { side: 'Credit', account: receipt ? offset : liquid },
  ];
  const money = Number(amount);
  return (
    <form noValidate onSubmit={(event) => void save(event)} className="finance-entry-layout">
      <div className="space-y-4 min-w-0">
        {freight && (
          <section className="space-y-3 rounded-xl border border-sky-200 bg-sky-50 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-semibold text-sky-950">Outstanding freight</h2>
              {selected && <strong className="tabular-nums text-sky-900">{formatCurrency(Number(selected.outstanding))} due</strong>}
            </div>
            {balances.isPending ? <p role="status">Loading GRNs…</p> : balances.isError ?
              <button type="button" className="text-sm text-red-800 underline" onClick={() => void balances.refetch()}>Unable to load freight. Retry</button> :
              !balances.data?.length ? <p className="text-sm">No posted GRNs have unpaid freight.</p> :
              <Select aria-label="Goods received note" placeholder="Choose a GRN" value={selected?.id ?? ''} onValueChange={(id) => {
                setGrnId(id);
                setAmount(String(balances.data?.find((row) => row.id === id)?.outstanding ?? ''));
                setFormError('');
              }}>
                {balances.data.map((row) => <option key={row.id} value={row.id}>{row.grnNumber} · {row.supplierName} · {formatCurrency(Number(row.outstanding))}</option>)}
              </Select>}
            <p className="text-xs text-sky-900">Pay in full or enter a partial amount. This clears freight separately from the supplier bill.</p>
          </section>
        )}
        <section className="finance-entry-panel space-y-4" aria-labelledby="voucher-details">
          <h2 id="voucher-details" className="font-semibold text-slate-900">{receipt ? 'Receipt details' : 'Expense details'}</h2>
          <div className="finance-entry-fields">
            <label className="grid gap-1.5 text-sm font-medium">Amount (LKR)
              <Input className="border-input font-semibold tabular-nums" name="amount" type="number"
                min="0.0001" max={selected?.outstanding} step="0.0001" inputMode="decimal" placeholder="0.00" value={amount}
                onChange={(event) => setAmount(event.target.value)} required />
            </label>
            <label className="grid gap-1.5 text-sm font-medium">Date
              <Input name="date" type="date" defaultValue={today} required />
            </label>
          </div>
          <PaymentMethodChoices value={method} onChange={(next) => { setMethod(next); setLiquidId(''); }} />
          {method === 'CHEQUE' && (
            <div className="finance-entry-fields rounded-xl border border-amber-200 bg-amber-50 p-3">
              <label className="grid gap-1 text-sm">Cheque number<Input name="chequeNumber" maxLength={50} required /></label>
              <label className="grid gap-1 text-sm">Cheque date<Input name="chequeDate" type="date" required /></label>
              <label className="grid gap-1 text-sm">Bank name<Input name="bankName" maxLength={100} required={receiptCheque} /></label>
            </div>
          )}
          <div className="finance-entry-fields">
            <VoucherPartyPicker label={receipt ? 'Received from' : freight ? 'Carrier / payee' : 'Paid to'} onChange={setParty} />
            {freight ? <label className="grid gap-1 text-sm">GRN reference<Input readOnly value={selected?.grnNumber ?? ''} /></label> :
              <label className="grid gap-1 text-sm">Reference<Input name="reference" maxLength={100} /></label>}
            <label className="col-span-full grid gap-1 text-sm">Description<Input name="narration" defaultValue={freight ? 'Freight charges' : ''} maxLength={freight ? 255 : 500} required /></label>
          </div>
        </section>

        <section className="finance-entry-panel space-y-3" aria-labelledby="voucher-accounts">
          <h2 id="voucher-accounts" className="font-semibold text-slate-900">Ledger accounts</h2>
          {accounts.isPending && <p role="status" className="text-sm text-muted-foreground">Loading accounts…</p>}
          {accounts.isError && <p role="alert" className="text-sm text-destructive">{extractErrorMessage(accounts.error)} <Button type="button" variant="outline" onClick={() => void accounts.refetch()}>Retry</Button></p>}
          <div className="finance-entry-fields">
            <label className="grid gap-1 text-sm">{receiptCheque ? 'Cheque-in-hand account' : 'Cash or bank account'}
              <Select aria-label={receiptCheque ? 'Cheque-in-hand account' : 'Cash or bank account'} value={liquidId} placeholder="Choose account" disabled={accounts.isPending} onValueChange={(id) => {
                setLiquidId(id);
                if (id === offsetId) setOffsetId('');
              }}>
                {liquidAccounts.map((account) => <option key={account.id} value={account.id}>{account.code} · {account.name}</option>)}
              </Select>
            </label>
            {freight ? <label className="grid gap-1 text-sm">Clearing account<Input readOnly value="2120 · Accrued Freight Clearing" /></label> :
            <label className="grid gap-1 text-sm">Offset account
              <Select aria-label="Offset account" value={offsetId} placeholder="Choose offset account" disabled={accounts.isPending} onValueChange={setOffsetId}>
                {offsetAccounts.map((account) => <option key={account.id} value={account.id}>{account.code} · {account.name}</option>)}
              </Select>
            </label>}
          </div>
        </section>
      </div>

      <div className="min-w-0 space-y-3">
        <section className="finance-entry-preview space-y-3" data-type={type} aria-labelledby="voucher-preview">
          <div className="flex items-center gap-2 text-sm font-medium text-primary-text"><BookOpen className="h-4 w-4" /><h2 id="voucher-preview">Journal preview</h2></div>
          <p className="text-2xl font-semibold tabular-nums">{formatCurrency(Number.isFinite(money) ? money : 0)}</p>
          <dl className="grid gap-2 text-sm">
            {journalLines.map(({ side, account }) => (
              <div key={side} className="rounded-lg border border-border bg-white p-2.5">
                <dt className="text-xs font-semibold text-muted-foreground">{side}</dt>
                <dd className="mt-0.5">{account ? `${account.code} · ${account.name}` : 'Choose an account'}</dd>
              </div>
            ))}
          </dl>
        </section>
        {formError && <p role="alert" className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800">{formError}</p>}
        {create.isError && <p role="alert" className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800">{extractErrorMessage(create.error) || 'Could not post the voucher.'}</p>}
        <Button
          variant="success"
          className="min-h-10 w-full"
          type="submit"
          shortcut={['Ctrl', 'Enter']}
          shortcutLabel={receipt ? 'Post receipt voucher' : freight ? 'Post freight payment' : 'Post payment voucher'}
          disabled={(freight && (!selected || balances.isError || !party.trim() || !liquidId || !(money > 0) || money > Number(selected.outstanding))) || accounts.isPending || accounts.isError || create.isPending}>
          {create.isPending ? 'Posting…' : receipt ? 'Post receipt voucher' : freight ? 'Post freight payment' : 'Post payment voucher'}
        </Button>
      </div>
    </form>
  );
}
