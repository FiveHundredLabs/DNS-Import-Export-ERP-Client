import { useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { AlertCircle, ChevronLeft, ChevronRight, FileText, Plus, Search } from 'lucide-react';
import { Badge } from '../../components/ui/badge';
import { Button } from '../../components/ui/button';
import { Card, CardContent } from '../../components/ui/card';
import { EmptyState } from '../../components/common/EmptyState';
import { PageHeader } from '../../components/common/PageHeader';
import { useAuth } from '../../hooks/useAuth';
import { useDebounce } from '../../hooks/useDebounce';
import { useInvoices } from '../../api/invoices/invoices.hooks';
import type { InvoiceStatus } from '../../api/invoices/invoices.types';
import type { InvoiceCollectionStatus } from '../../api/customers/customers.types';
import { InvoiceStatusBadge } from './InvoiceStatusBadge';
import { formatCurrency, formatDate } from '../../utils/formatters';
import { CLICKABLE_ROW_CLASS, getClickableRowProps } from '../../utils/clickableRow';

const filters: Array<InvoiceStatus | ''> = ['', 'DRAFT', 'PENDING_APPROVAL', 'ISSUED', 'PARTIALLY_PAID', 'PAID'];
const collectionFilters: Array<InvoiceCollectionStatus | ''> = [
  '',
  'PENDING',
  'NEARBY_DUE',
  'OVERDUE',
  'PARTIALLY_COLLECTED',
  'COLLECTED',
  'PARTIALLY_PAID',
  'PAID',
];

function statusVariant(status: InvoiceStatus): 'success' | 'warning' | 'destructive' | 'info' | 'outline' {
  if (status === 'ISSUED' || status === 'PAID') return 'success';
  if (status === 'PENDING_APPROVAL') return 'warning';
  if (status === 'CANCELLED') return 'destructive';
  if (status === 'PARTIALLY_PAID') return 'info';
  return 'outline';
}

export function InvoiceListPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const { rawUser } = useAuth();
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState<InvoiceStatus | ''>('');
  const [collectionStatus, setCollectionStatus] = useState<InvoiceCollectionStatus | ''>('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [page, setPage] = useState(1);
  const debouncedSearch = useDebounce(search.trim(), 350);
  const query = useInvoices({
    page,
    limit: 20,
    search: debouncedSearch || undefined,
    status: status || undefined,
    collectionStatus: collectionStatus || undefined,
    startDate: startDate || undefined,
    endDate: endDate || undefined,
  });
  const result = query.data;
  const canCreate = ['DIRECTOR', 'MANAGER', 'SALES_MANAGER', 'FINANCE_MANAGER', 'FINANCE_OFFICER'].includes(rawUser?.role ?? '');

  const resetPage = (update: () => void) => { update(); setPage(1); };

  return (
    <main className="w-full space-y-5 px-4 py-5 sm:px-6 lg:px-8">
      <PageHeader title="Invoices" subtitle="Draft, issue, and review invoices generated from delivered Sales Order quantities." breadcrumbs={[{ label: 'Sales', href: '/sales' }, { label: 'Invoices' }]} actions={canCreate ? <Button onClick={() => navigate('/invoices/new')} shortcut={['Alt', 'Shift', 'I']} shortcutLabel="Create Draft Invoice" className="gap-2"><Plus className="h-4 w-4" /><span>Create Draft Invoice</span></Button> : undefined} />
      <Card>
        <CardContent className="pt-5">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-6 2xl:grid-cols-12">
            <label className="flex min-w-0 flex-col gap-1 text-xs font-medium text-slate-500 sm:col-span-2 lg:col-span-2 2xl:col-span-4">
              <span>Search</span>
              <span className="relative block">
                <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                <input
                  value={search}
                  onChange={(event) => resetPage(() => setSearch(event.target.value))}
                  placeholder="Search invoice or customer"
                  aria-label="Search invoices"
                  className="h-9 w-full min-w-0 rounded-md border border-slate-200 bg-white pl-9 pr-3 text-sm font-normal text-slate-900 focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
                />
              </span>
            </label>
            <label className="flex min-w-0 flex-col gap-1 text-xs font-medium text-slate-500 lg:col-span-2 2xl:col-span-2">
              <span>Accounting Status</span>
              <select
                value={status}
                onChange={(event) => resetPage(() => setStatus(event.target.value as InvoiceStatus | ''))}
                className="h-9 w-full min-w-0 rounded-md border border-slate-200 bg-white px-3 text-sm font-normal text-slate-700"
                aria-label="Filter invoice status"
              >
                {filters.map((value) => (
                  <option key={value || 'ALL'} value={value}>
                    {value ? value.replace(/_/g, ' ') : 'All accounting statuses'}
                  </option>
                ))}
              </select>
            </label>
            <label className="flex min-w-0 flex-col gap-1 text-xs font-medium text-slate-500 lg:col-span-2 2xl:col-span-2">
              <span>Collection Status</span>
              <select
                value={collectionStatus}
                onChange={(event) => resetPage(() => setCollectionStatus(event.target.value as InvoiceCollectionStatus | ''))}
                className="h-9 w-full min-w-0 rounded-md border border-slate-200 bg-white px-3 text-sm font-normal text-slate-700"
                aria-label="Filter collection status"
              >
                {collectionFilters.map((value) => (
                  <option key={value || 'ALL_COLL'} value={value}>
                    {value ? value.replace(/_/g, ' ') : 'All collection statuses'}
                  </option>
                ))}
              </select>
            </label>
            <label className="flex min-w-0 flex-col gap-1 text-xs font-medium text-slate-500 lg:col-span-3 2xl:col-span-2">
              <span>From Date</span>
              <input
                type="date"
                value={startDate}
                onChange={(event) => resetPage(() => setStartDate(event.target.value))}
                className="h-9 w-full min-w-0 rounded-md border border-slate-200 bg-white px-2.5 text-sm font-normal text-slate-700"
                aria-label="Start date"
              />
            </label>
            <label className="flex min-w-0 flex-col gap-1 text-xs font-medium text-slate-500 lg:col-span-3 2xl:col-span-2">
              <span>To Date</span>
              <input
                type="date"
                value={endDate}
                onChange={(event) => resetPage(() => setEndDate(event.target.value))}
                className="h-9 w-full min-w-0 rounded-md border border-slate-200 bg-white px-2.5 text-sm font-normal text-slate-700"
                aria-label="End date"
              />
            </label>
          </div>
        </CardContent>
      </Card>

      {query.isPending ? <Card><CardContent className="space-y-3 p-5">{Array.from({ length: 6 }).map((_, i) => <div key={i} className="h-12 animate-pulse rounded bg-slate-100" />)}</CardContent></Card> : query.isError ? <Card><CardContent className="flex flex-col items-center gap-3 py-12 text-center"><AlertCircle className="h-8 w-8 text-rose-500" /><p className="font-semibold text-slate-900">Invoices could not be loaded</p><Button variant="outline" onClick={() => void query.refetch()}>Retry</Button></CardContent></Card> : result?.data.length ? (
        <Card>
          <div className="overflow-x-auto"><table className="w-full min-w-[840px] text-left text-sm"><thead className="border-b bg-slate-50 text-xs uppercase tracking-wide text-slate-500"><tr><th className="px-4 py-3">Invoice</th><th className="px-4 py-3">Customer</th><th className="px-4 py-3">Sales Order</th><th className="px-4 py-3">Invoice Date</th><th className="px-4 py-3 text-right">Total</th><th className="px-4 py-3">Status</th><th className="px-4 py-3" /></tr></thead><tbody className="divide-y divide-slate-100">{result.data.map((invoice) => <tr key={invoice.id} className={CLICKABLE_ROW_CLASS} {...getClickableRowProps(() => navigate(`/invoices/${invoice.id}`, { state: { from: location.pathname + location.search } }))}><td className="px-4 py-3 font-mono font-semibold text-slate-900">{invoice.invoiceNumber}<div className="font-sans text-xs font-normal text-slate-500">Due {formatDate(invoice.dueDate)}</div></td><td className="px-4 py-3"><span className="font-medium">{invoice.customerName}</span><div className="text-xs text-slate-500">{invoice.customer?.customerCode ?? ''}</div></td><td className="px-4 py-3 font-mono text-slate-700">{invoice.order?.orderNumber ?? '—'}</td><td className="px-4 py-3 text-slate-600">{formatDate(invoice.invoiceDate)}</td><td className="px-4 py-3 text-right font-mono tabular-nums">{formatCurrency(Number(invoice.totalAmount))}</td><td className="px-4 py-3"><InvoiceStatusBadge status={invoice.collectionStatus || invoice.status} writtenOffAmount={Number(invoice.badDebtWrittenOffAmount ?? 0)} /></td><td className="px-4 py-3 text-right" data-row-click-ignore="true" onClick={(event) => event.stopPropagation()}><Button type="button" size="sm" variant="outline" onClick={() => navigate(`/invoices/${invoice.id}`, { state: { from: location.pathname + location.search } })}>View</Button></td></tr>)}</tbody></table></div>
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 px-4 py-3 text-sm text-slate-600"><span>{result.meta.total} invoice(s)</span><div className="flex items-center gap-2"><Button size="sm" variant="outline" disabled={page <= 1 || query.isPlaceholderData} onClick={() => setPage((current) => Math.max(1, current - 1))}><ChevronLeft className="h-4 w-4" />Previous</Button><span>Page {result.meta.page} of {Math.max(1, result.meta.totalPages)}</span><Button size="sm" variant="outline" disabled={page >= result.meta.totalPages || query.isPlaceholderData} onClick={() => setPage((current) => current + 1)}>Next<ChevronRight className="ml-1 h-4 w-4" /></Button></div></div>
        </Card>
      ) : <EmptyState icon={FileText} title="No invoices found" description={search || status ? 'Adjust the search or filters and try again.' : 'Draft invoices can be created from eligible Delivery Notes.'} actionLabel={canCreate ? 'Create Draft Invoice' : undefined} onAction={canCreate ? () => navigate('/invoices/new') : undefined} />}
    </main>
  );
}

export default InvoiceListPage;
