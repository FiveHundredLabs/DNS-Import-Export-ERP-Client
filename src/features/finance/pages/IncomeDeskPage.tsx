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
  const focusedHandover = params.get('handover') ?? undefined;
  const handoverPage = Number(params.get('handoverPage'));
  const initialPage = Number.isSafeInteger(handoverPage) && handoverPage > 0 ? handoverPage : 1;

  return (
    <div className="space-y-5">
      <PageHeader
        title="Income & Collections"
        subtitle="Review handovers, track invoice receipts and record collections."
        backUrl="/finance"
        backLabel="Finance Overview"
        breadcrumbs={[{ label: 'Finance', href: '/finance' }, { label: 'Income & Collections' }]}
        actions={<FinanceLink fromLabel="Income & Collections" to="/finance/receipts/new?type=sales">Record invoice collection</FinanceLink>}
      />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <nav aria-label="Income desk" className="finance-segmented w-fit">
          <Button aria-pressed={tab === 'handovers'} variant={tab === 'handovers' ? 'default' : 'outline'} onClick={() => setParams({ tab: 'handovers' }, { state: location.state })}>Finance handovers</Button>
          <Button aria-pressed={tab === 'receipts'} variant={tab === 'receipts' ? 'default' : 'outline'} onClick={() => setParams({ tab: 'receipts' }, { state: location.state })}>Invoice receipts</Button>
          <Button aria-pressed={tab === 'showroom-postings'} variant={tab === 'showroom-postings' ? 'default' : 'outline'}
            onClick={() => setParams({ tab: 'showroom-postings' }, { state: location.state })}>POS and warranty journals</Button>
        </nav>
        {!isFinanceOfficer && (
          <div className="flex flex-wrap gap-2">
            <FinanceLink fromLabel="Income & Collections" variant="outline" to="/finance/cash-book?type=receipt">Receipt vouchers</FinanceLink>
            <FinanceLink fromLabel="Income & Collections" variant="outline" to="/finance/ar/allocate">Allocate existing receipt</FinanceLink>
          </div>
        )}
      </div>
      {tab === 'receipts' && <InvoiceReceipts />}
      {tab === 'showroom-postings' && <ShowroomPostingRegister />}
      {tab !== 'receipts' && tab !== 'showroom-postings' && (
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
      {receipts.isSuccess && items.length === 0 && <p className="text-sm text-muted-foreground">No invoice receipts found.</p>}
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
                  <td data-label="Status" className="p-3"><Badge variant={receipt.status === 'APPROVED' ? 'success' : receipt.status === 'PENDING' ? 'secondary' : 'outline'}>{receipt.status}</Badge></td>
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
