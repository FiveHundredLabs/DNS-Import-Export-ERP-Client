import { FileMinus, Plus } from 'lucide-react';
import { useDebounce } from '../../../hooks/useDebounce';
import { Input } from '../../../components/ui/input';
import { Select } from '../../../components/ui/select';
import type { InvoicePaymentStatus } from '../../../api/invoice-payments';
import { FinanceEmptyState } from '../components/FinanceEmptyState';
import { InvoiceReceiptForm } from './ar/FinanceInvoiceReceiptPage';
import { CustomerReceivablesWorkspace } from './ar/CustomerReceivablesWorkspace';
import { VoucherForm, VoucherRegistry } from './CashBookPage';
import { useAuth } from '../../../hooks/useAuth';
import { ShowroomPostingRegister } from './journal/ShowroomPostingRegister';
import { FinanceLink } from '../components/FinanceLink';
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { buildEntryNavigationState, getOriginalReturnTo, getReturnLabel } from '../../../utils/navigationContext';
import { CLICKABLE_ROW_CLASS, getClickableRowProps } from '../../../utils/clickableRow';
import { useInvoicePayments } from '../../../api/invoice-payments';
import { extractErrorMessage } from '../../../api/client';
import { PageHeader } from '../../../components/common/PageHeader';
import { PaginationControls } from '../../../components/common/PaginationControls';
import { Button } from '../../../components/ui/button';
import { Badge } from '../../../components/ui/badge';
import { formatCurrency, formatDate } from '../../../utils/formatters';
import { FinanceHandoverQueue } from './ar/FinanceHandoverQueue';

export function IncomeDeskPage({ defaultTab }: { defaultTab?: 'handovers' | 'receipts' } = {}) {
  const { role } = useAuth();
  const isFinanceOfficer = role === 'FINANCE_OFFICER';
  const [params, setParams] = useSearchParams();
  const location = useLocation();
  const tab = params.get('tab') ?? defaultTab ?? 'handovers';
  const creating = params.get('view') === 'new';
  const other = tab === 'other-receipts' && !isFinanceOfficer;
  const allocating = tab === 'receipts' && params.get('view') === 'apply' && !isFinanceOfficer;
  const from = `/finance/income?tab=${other ? 'other-receipts' : 'receipts'}`;
  const formTitle = allocating ? 'Apply a recorded receipt to invoices' : other ? 'Record other receipt' : 'Record customer invoice payment';
  const formOpen = allocating || (creating && (other || tab === 'receipts'));
  const backParams = new URLSearchParams(params);
  backParams.delete('view');
  const tabReturn = `/finance/income?${backParams}`;
  const focusedHandover = params.get('handover') ?? undefined;
  const handoverPage = Number(params.get('handoverPage'));
  const initialPage = Number.isSafeInteger(handoverPage) && handoverPage > 0 ? handoverPage : 1;

  return (
    <div className="space-y-5">
      <PageHeader
        title={formOpen ? formTitle : 'Income & Collections'}
        subtitle={formOpen ? undefined : 'Review handovers and record customer invoice payments or other receipts.'}
        backUrl={formOpen ? tabReturn : '/finance'}
        backLabel={formOpen ? 'Income & Collections' : 'Finance Overview'}
        breadcrumbs={[{ label: 'Finance', href: '/finance' }, { label: 'Income & Collections', href: formOpen ? tabReturn : undefined }, ...(formOpen ? [{ label: formTitle }] : [])]}
        actions={!formOpen && tab !== 'showroom-postings' && (
          <>
            {tab === 'receipts' && !isFinanceOfficer && (
              <FinanceLink variant="outline" fromLabel="Customer invoice payments" to="/finance/ar/bad-debt-write-offs">
                <FileMinus className="mr-2 size-4" aria-hidden /> Bad Debt Write-Offs
              </FinanceLink>
            )}
            <FinanceLink fromLabel="Income & Collections" to={`${from}&view=new`}>
              <Plus className="mr-2 size-4" aria-hidden />
              {other ? 'Record other receipt' : 'Record customer invoice payment'}
            </FinanceLink>
          </>
        )}
      />

      {!formOpen && (
        <nav aria-label="Income desk" className="finance-segmented w-fit">
          {[
            ['handovers', 'Finance handovers'],
            ['receipts', 'Customer invoice payments'],
            ...(!isFinanceOfficer ? [['other-receipts', 'Other receipts']] : []),
            ['showroom-postings', 'POS and warranty journals'],
          ].map(([key, label]) => (
            <Button key={key} aria-pressed={tab === key} variant={tab === key ? 'default' : 'ghost'}
              onClick={() => setParams({ tab: key }, { state: location.state })}>{label}</Button>
          ))}
        </nav>
      )}

      {allocating ? (
        <>
          <p className="text-sm text-muted-foreground">Choose one unpaid invoice per allocation. Repeat with the remaining receipt balance to apply it to another invoice.</p>
          <CustomerReceivablesWorkspace mode="allocation" embedded />
        </>
      ) : formOpen ? (
        other ? <VoucherForm type="RECEIPT" registry={from} /> : <InvoiceReceiptForm embedded />
      ) : tab === 'receipts' ? (
        <InvoiceReceipts />
      ) : other ? (
        <>
          <p className="text-sm text-muted-foreground">Receipts without an invoice, including money received from outside parties.</p>
          <VoucherRegistry type="RECEIPT" />
        </>
      ) : tab === 'showroom-postings' ? <ShowroomPostingRegister /> : (
        <FinanceHandoverQueue key={focusedHandover ?? 'queue'} focusedHandover={focusedHandover} initialPage={initialPage} />
      )}
    </div>
  );
}

function InvoiceReceipts() {
  const [params, setParams] = useSearchParams();
  const location = useLocation();
  const navigate = useNavigate();
  const previousReturnTo = getOriginalReturnTo(location.state, location.pathname + location.search);
  const receiptNavState = {
    ...buildEntryNavigationState(location, 'Customer invoice payments'),
    financeParentState: previousReturnTo
      ? { returnTo: previousReturnTo, returnLabel: getReturnLabel(location.state, 'previous screen') }
      : undefined,
  };
  const requestedPage = Number(params.get('receiptPage'));
  const page = Number.isSafeInteger(requestedPage) && requestedPage > 0 ? requestedPage : 1;
  const search = params.get('receiptSearch') ?? '';
  const debouncedSearch = useDebounce(search.trim(), 300);
  const statuses: InvoicePaymentStatus[] = ['PENDING', 'APPROVED', 'REJECTED', 'REVERSED', 'BOUNCED'];
  const status = statuses.find((item) => item === params.get('receiptStatus'));
  function update(name: 'receiptPage' | 'receiptSearch' | 'receiptStatus', value: string) {
    setParams((current) => {
      const next = new URLSearchParams(current);
      if (name !== 'receiptPage') next.delete('receiptPage');
      if (value) next.set(name, value);
      else next.delete(name);
      return next;
    }, { state: location.state, replace: name === 'receiptSearch' });
  }
  const receipts = useInvoicePayments({ page, limit: 10, search: debouncedSearch || undefined, status });
  const waitingForSearch = search.trim() !== debouncedSearch;
  const items = waitingForSearch ? [] : (receipts.data?.items ?? receipts.data?.data ?? []);
  return (
    <section className="space-y-3 rounded-2xl border border-slate-200 bg-white p-3 shadow-sm sm:p-4" aria-label="Invoice receipts">
      <div className="flex flex-wrap items-end gap-3">
        <label className="min-w-40 flex-1 text-sm">Search payments
          <Input value={search} placeholder="Receipt, invoice or customer" onChange={(event) => update('receiptSearch', event.target.value)} />
        </label>
        <label className="min-w-32 text-sm">Payment status
          <Select value={status ?? 'ALL'} onValueChange={(value) => update('receiptStatus', value === 'ALL' ? '' : value)}>
            <option value="ALL">All statuses</option>
            {statuses.map((item) => <option key={item} value={item}>{item[0] + item.slice(1).toLowerCase()}</option>)}
          </Select>
        </label>
        {(search || status) && <Button type="button" variant="outline" onClick={() => {
          setParams({ tab: 'receipts' }, { state: location.state });
        }}>Clear filters</Button>}
      </div>
      {(receipts.isPending || waitingForSearch) && <p role="status" className="text-sm text-muted-foreground">Loading invoice receipts…</p>}
      {receipts.isError && (
        <div role="alert" className="flex items-center gap-2 text-sm text-destructive">
          {extractErrorMessage(receipts.error) || 'Could not load invoice receipts.'}
          <Button variant="outline" onClick={() => void receipts.refetch()}>Retry</Button>
        </div>
      )}
      {receipts.isSuccess && !waitingForSearch && items.length === 0 && <FinanceEmptyState title={search || status ? 'No payments match your filters' : 'No customer invoice payments'}>{search || status ? 'Try another receipt reference, customer or payment status.' : 'Payments recorded against customer invoices will appear here.'}</FinanceEmptyState>}
      {items.length > 0 && (
        <div className="overflow-x-auto rounded-lg border">
          <table className="finance-records w-full text-left text-sm">
            <thead className="bg-muted/50">
              <tr>{['Receipt', 'Invoice', 'Customer', 'Collected', 'Method', 'Status', 'Amount'].map((label) => <th key={label} className="whitespace-nowrap p-3">{label}</th>)}</tr>
            </thead>
            <tbody>
              {items.map((receipt) => (
                <tr
                  key={receipt.id}
                  className={`border-t ${CLICKABLE_ROW_CLASS}`}
                  {...getClickableRowProps(() =>
                    navigate(`/finance/collections/${receipt.id}`, { state: receiptNavState }),
                  )}
                >
                  <td data-label="Receipt" className="whitespace-nowrap p-3"><FinanceLink variant="ghost" fromLabel="Customer invoice payments" className="min-h-0 p-0 font-medium text-primary" to={`/finance/collections/${receipt.id}`}>{receipt.batchReceiptNumber || receipt.paymentNumber || receipt.receiptNumber}</FinanceLink></td>
                  <td data-label="Invoice" className="p-3">{receipt.invoice?.invoiceNumber ?? '—'}</td>
                  <td data-label="Customer" className="p-3">{receipt.invoice?.customer?.displayName || receipt.invoice?.customer?.name || receipt.invoice?.customerName || '—'}</td>
                  <td data-label="Collected" className="whitespace-nowrap p-3">{formatDate(receipt.collectionDate)}</td>
                  <td data-label="Method" className="whitespace-nowrap p-3">{receipt.paymentMethod.replace(/_/g, ' ')}</td>
                  <td data-label="Status" className="p-3"><Badge variant={receipt.status === 'APPROVED' ? 'success' : receipt.status === 'PENDING' ? 'warning' : ['REJECTED', 'REVERSED', 'BOUNCED'].includes(receipt.status) ? 'destructive' : 'outline'}>{receipt.status}</Badge></td>
                  <td data-label="Amount" className="whitespace-nowrap p-3">{formatCurrency(Number(receipt.amount))}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {!waitingForSearch && receipts.data && receipts.data.meta.total > 0 && <PaginationControls currentPage={page} totalItems={receipts.data.meta.total} pageSize={10} onPageChange={(value) => update('receiptPage', String(value))} label="payments" />}
    </section>
  );
}
