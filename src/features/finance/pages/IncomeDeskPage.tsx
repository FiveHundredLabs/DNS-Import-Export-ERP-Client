import { FinanceEmptyState } from '../components/FinanceEmptyState';
import { InvoiceReceiptForm } from './ar/FinanceInvoiceReceiptPage';
import { CustomerReceivablesWorkspace } from './ar/CustomerReceivablesWorkspace';
import { VoucherForm, VoucherRegistry } from './CashBookPage';
import { useAuth } from '../../../hooks/useAuth';
import { ShowroomPostingRegister } from './journal/ShowroomPostingRegister';
import { FinanceLink } from '../components/FinanceLink';
import { useLocation, useSearchParams } from 'react-router-dom';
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
  const focusedHandover = params.get('handover') ?? undefined;
  const handoverPage = Number(params.get('handoverPage'));
  const initialPage = Number.isSafeInteger(handoverPage) && handoverPage > 0 ? handoverPage : 1;

  return (
    <div className="space-y-5">
      <PageHeader
        title={formOpen ? formTitle : 'Income & Collections'}
        subtitle={formOpen ? undefined : 'Review handovers and record customer invoice payments or other receipts.'}
        backUrl={formOpen ? from : '/finance'}
        backLabel={formOpen ? 'Income & Collections' : 'Finance Overview'}
        breadcrumbs={[{ label: 'Finance', href: '/finance' }, { label: 'Income & Collections', href: formOpen ? from : undefined }, ...(formOpen ? [{ label: formTitle }] : [])]}
        actions={!formOpen && (
          <FinanceLink fromLabel="Income & Collections" to={`${from}&view=new`}>
            {other ? 'Record other receipt' : 'Record customer invoice payment'}
          </FinanceLink>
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
          <p className="text-sm text-muted-foreground">Apply money already recorded to one or more unpaid invoices. This does not record a second payment.</p>
          <CustomerReceivablesWorkspace mode="allocation" embedded />
        </>
      ) : formOpen ? (
        other ? <VoucherForm type="RECEIPT" registry={from} /> : <InvoiceReceiptForm embedded />
      ) : tab === 'receipts' ? (
        <>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm text-muted-foreground">Payments against customer invoices.</p>
            {!isFinanceOfficer && <FinanceLink variant="outline" fromLabel="Customer invoice payments" to={`${from}&view=apply`}>Apply recorded receipt to invoices</FinanceLink>}
          </div>
          <InvoiceReceipts />
        </>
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
  const requestedPage = Number(params.get('receiptPage'));
  const page = Number.isSafeInteger(requestedPage) && requestedPage > 0 ? requestedPage : 1;
  function setPage(nextPage: number) {
    setParams((current) => {
      const next = new URLSearchParams(current);
      next.set('receiptPage', String(nextPage));
      return next;
    }, { state: location.state });
  }
  const receipts = useInvoicePayments({ page, limit: 20 });
  const items = receipts.data?.items ?? receipts.data?.data ?? [];
  return (
    <section className="space-y-3 rounded-2xl border border-slate-200 bg-white p-3 shadow-sm sm:p-4" aria-label="Invoice receipts">
      {receipts.isPending && <p role="status" className="text-sm text-muted-foreground">Loading invoice receipts…</p>}
      {receipts.isError && (
        <div role="alert" className="flex items-center gap-2 text-sm text-destructive">
          {extractErrorMessage(receipts.error) || 'Could not load invoice receipts.'}
          <Button variant="outline" onClick={() => void receipts.refetch()}>Retry</Button>
        </div>
      )}
      {receipts.isSuccess && items.length === 0 && <FinanceEmptyState title="No customer invoice payments">Payments recorded against customer invoices will appear here.</FinanceEmptyState>}
      {items.length > 0 && (
        <div className="overflow-x-auto rounded-lg border">
          <table className="finance-records w-full text-left text-sm">
            <thead className="bg-muted/50">
              <tr>{['Receipt', 'Invoice', 'Customer', 'Collected', 'Method', 'Status', 'Amount'].map((label) => <th key={label} className="whitespace-nowrap p-3">{label}</th>)}</tr>
            </thead>
            <tbody>
              {items.map((receipt) => (
                <tr key={receipt.id} className="border-t">
                  <td data-label="Receipt" className="whitespace-nowrap p-3"><FinanceLink variant="ghost" fromLabel="Invoice receipts" className="min-h-0 p-0 font-medium text-primary" to={`/finance/collections/${receipt.id}`}>{receipt.batchReceiptNumber || receipt.paymentNumber || receipt.receiptNumber}</FinanceLink></td>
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
      {receipts.data && <PaginationControls currentPage={page} totalItems={receipts.data.meta.total} pageSize={20} onPageChange={setPage} label="receipts" />}
    </section>
  );
}
