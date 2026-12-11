import { ShowroomPostingRegister } from './journal/ShowroomPostingRegister';
import { FinanceLink } from '../components/FinanceLink';
import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useInvoicePayments } from '../../../api/invoice-payments';
import { extractErrorMessage } from '../../../api/client';
import { PageHeader } from '../../../components/common/PageHeader';
import { PaginationControls } from '../../../components/common/PaginationControls';
import { Button } from '../../../components/ui/button';
import { Badge } from '../../../components/ui/badge';
import { formatCurrency, formatDate } from '../../../utils/formatters';
import { FinanceHandoverQueue } from './ar/FinanceHandoverQueue';

export function IncomeDeskPage({ defaultTab }: { defaultTab?: 'handovers' | 'receipts' } = {}) {
  const [params, setParams] = useSearchParams();
  const tab = params.get('tab') ?? defaultTab ?? 'handovers';

  return (
    <div className="space-y-5">
      <PageHeader
        title="Income & Collections"
        breadcrumbs={[{ label: 'Finance', href: '/finance' }, { label: 'Income & Collections' }]}
        actions={
          <div className="flex flex-wrap gap-2">
            <FinanceLink variant="outline" to="/finance/ar/pdc-vault">PDC Vault</FinanceLink>
            <FinanceLink variant="outline" to="/finance/cash-book?type=receipt">Receipt vouchers</FinanceLink>
            <FinanceLink variant="outline" to="/finance/ar/allocate">Allocate existing receipt</FinanceLink>
            <FinanceLink to="/finance/receipts/new?type=sales">Record invoice collection</FinanceLink>
          </div>
        }
      />
      <nav aria-label="Income desk" className="flex flex-wrap gap-2">
        <Button variant={tab === 'handovers' ? 'default' : 'outline'} onClick={() => setParams({ tab: 'handovers' })}>Finance handovers</Button>
        <Button variant={tab === 'receipts' ? 'default' : 'outline'} onClick={() => setParams({ tab: 'receipts' })}>Invoice receipts</Button>
        <Button variant={tab === 'showroom-postings' ? 'default' : 'outline'}
          onClick={() => setParams({ tab: 'showroom-postings' })}>POS and warranty journals</Button>
        <FinanceLink variant="ghost" to="/finance/notes?tab=credit">Customer credit notes</FinanceLink>
      </nav>
      {tab === 'receipts' && <InvoiceReceipts />}
      {tab === 'showroom-postings' && <ShowroomPostingRegister />}
      {tab !== 'receipts' && tab !== 'showroom-postings' && <FinanceHandoverQueue />}
    </div>
  );
}

function InvoiceReceipts() {
  const [page, setPage] = useState(1);
  const receipts = useInvoicePayments({ page, limit: 20 });
  const items = receipts.data?.items ?? receipts.data?.data ?? [];
  return (
    <section className="space-y-3" aria-label="Invoice receipts">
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
          <table className="w-full text-left text-sm">
            <thead className="bg-muted/50">
              <tr>{['Receipt', 'Invoice', 'Customer', 'Collected', 'Method', 'Status', 'Amount'].map((label) => <th key={label} className="whitespace-nowrap p-3">{label}</th>)}</tr>
            </thead>
            <tbody>
              {items.map((receipt) => (
                <tr key={receipt.id} className="border-t">
                  <td className="whitespace-nowrap p-3"><Link className="font-medium text-primary" to={`/finance/collections/${receipt.id}`}>{receipt.batchReceiptNumber || receipt.paymentNumber || receipt.receiptNumber}</Link></td>
                  <td className="p-3">{receipt.invoice?.invoiceNumber ?? '—'}</td>
                  <td className="p-3">{receipt.invoice?.customer?.displayName || receipt.invoice?.customer?.name || receipt.invoice?.customerName || '—'}</td>
                  <td className="whitespace-nowrap p-3">{formatDate(receipt.collectionDate)}</td>
                  <td className="whitespace-nowrap p-3">{receipt.paymentMethod.replace(/_/g, ' ')}</td>
                  <td className="p-3"><Badge variant="outline">{receipt.status}</Badge></td>
                  <td className="whitespace-nowrap p-3">{formatCurrency(Number(receipt.amount))}</td>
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
