import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AlertCircle, ChevronLeft, ChevronRight, Plus, Search, Truck } from 'lucide-react';
import { Badge } from '../../../components/ui/badge';
import { Button } from '../../../components/ui/button';
import { Card, CardContent } from '../../../components/ui/card';
import { EmptyState } from '../../../components/common/EmptyState';
import { PageHeader } from '../../../components/common/PageHeader';
import { useAuth } from '../../../hooks/useAuth';
import { useDebounce } from '../../../hooks/useDebounce';
import { useDeliveryNotes } from '../../../api/delivery-notes/delivery-notes.hooks';
import type { DeliveryNoteStatus } from '../../../api/delivery-notes/delivery-notes.types';
import { formatDate } from '../../../utils/formatters';
import { CLICKABLE_ROW_CLASS, getClickableRowProps } from '../../../utils/clickableRow';

const statuses: DeliveryNoteStatus[] = [
  'DISPATCHED', 'DELIVERED', 'REJECTION_PENDING_APPROVAL', 'REJECTION_APPROVED',
  'REJECTION_DECLINED', 'PARTIALLY_REJECTED', 'REJECTED', 'CANCELLATION_PENDING', 'CANCELLED',
];

function statusVariant(status: DeliveryNoteStatus): 'success' | 'warning' | 'destructive' | 'info' | 'outline' {
  if (status === 'DELIVERED' || status === 'REJECTION_APPROVED') return 'success';
  if (status === 'REJECTION_PENDING_APPROVAL' || status === 'CANCELLATION_PENDING') return 'warning';
  if (status === 'REJECTED' || status === 'CANCELLED') return 'destructive';
  if (status === 'DISPATCHED' || status === 'PARTIALLY_REJECTED') return 'info';
  return 'outline';
}

export function DeliveryNoteListPage() {
  const navigate = useNavigate();
  const { rawUser } = useAuth();
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState<DeliveryNoteStatus | ''>('');
  const [page, setPage] = useState(1);
  const debouncedSearch = useDebounce(search.trim(), 350);
  const query = useDeliveryNotes({ page, limit: 20, search: debouncedSearch || undefined, status: status || undefined });
  const canCreate = ['STOCK_KEEPER', 'STOCK_MANAGER', 'MANAGER', 'DIRECTOR'].includes(rawUser?.role ?? '');
  const result = query.data;

  return (
    <main className="w-full space-y-5 px-4 py-5 sm:px-6 lg:px-8">
      <PageHeader
        title="Delivery Notes"
        subtitle="Dispatch, confirm, and review customer delivery outcomes."
        breadcrumbs={[{ label: 'Inventory', href: '/inventory' }, { label: 'Delivery Notes' }]}
        actions={canCreate ? <Button onClick={() => navigate('/inventory/delivery-notes/new')} shortcut={['Alt', 'Shift', 'D']} shortcutLabel="Create Delivery Note" className="gap-2"><Plus className="h-4 w-4" /><span>Create Delivery Note</span></Button> : undefined}
      />

      <Card>
        <CardContent className="pt-5">
          <div className="grid gap-3 sm:grid-cols-[minmax(220px,1fr)_240px]">
            <label className="relative">
              <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
              <input
                value={search}
                onChange={(event) => { setSearch(event.target.value); setPage(1); }}
                placeholder="Search note, order, customer, driver or vehicle"
                className="h-9 w-full rounded-md border border-slate-200 bg-white pl-9 pr-3 text-sm focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
                aria-label="Search delivery notes"
              />
            </label>
            <select
              value={status}
              onChange={(event) => { setStatus(event.target.value as DeliveryNoteStatus | ''); setPage(1); }}
              className="h-9 rounded-md border border-slate-200 bg-white px-3 text-sm text-slate-700"
              aria-label="Filter by delivery note status"
            >
              <option value="">All statuses</option>
              {statuses.map((value) => <option key={value} value={value}>{value.replace(/_/g, ' ')}</option>)}
            </select>
          </div>
        </CardContent>
      </Card>

      {query.isPending ? (
        <Card><CardContent className="space-y-3 p-5">{Array.from({ length: 6 }).map((_, i) => <div key={i} className="h-12 animate-pulse rounded bg-slate-100" />)}</CardContent></Card>
      ) : query.isError ? (
        <Card><CardContent className="flex flex-col items-center gap-3 py-12 text-center">
          <AlertCircle className="h-8 w-8 text-rose-500" />
          <div><p className="font-semibold text-slate-900">Delivery Notes could not be loaded</p><p className="mt-1 text-sm text-slate-500">Check your connection and try again.</p></div>
          <Button variant="outline" onClick={() => void query.refetch()}>Retry</Button>
        </CardContent></Card>
      ) : result?.data.length ? (
        <Card>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] text-left text-sm">
              <thead className="border-b bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
                <tr><th className="px-4 py-3">Delivery Note</th><th className="px-4 py-3">Order / Customer</th><th className="px-4 py-3">Delivery Person</th><th className="px-4 py-3">Units</th><th className="px-4 py-3">Created</th><th className="px-4 py-3">Status</th><th className="px-4 py-3" /></tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {result.data.map((note) => (
                  <tr
                    key={note.id}
                    className={CLICKABLE_ROW_CLASS}
                    {...getClickableRowProps(() => navigate(`/inventory/delivery-notes/${note.id}`))}
                  >
                    <td className="px-4 py-3 font-mono font-semibold text-slate-900">{note.deliveryNoteNumber}</td>
                    <td className="px-4 py-3"><div className="font-medium text-slate-800">{note.order?.orderNumber ?? '—'}</div><div className="text-xs text-slate-500">{note.order?.customer?.companyName ?? '—'}</div></td>
                    <td className="px-4 py-3 text-slate-700">{note.deliveryPerson}<div className="text-xs text-slate-500">{note.vehicleNumber || 'No vehicle recorded'}</div></td>
                    <td className="px-4 py-3 tabular-nums">{note._count?.deliveryNoteUnits ?? '—'}</td>
                    <td className="px-4 py-3 text-slate-600">{formatDate(note.createdAt)}</td>
                    <td className="px-4 py-3"><Badge variant={statusVariant(note.status)}>{note.status.replace(/_/g, ' ')}</Badge></td>
                    <td className="px-4 py-3 text-right" data-row-click-ignore="true" onClick={(event) => event.stopPropagation()}><Link className="text-primary hover:underline" to={`/inventory/delivery-notes/${note.id}`}>View</Link></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="flex items-center justify-between gap-3 border-t border-slate-100 px-4 py-3 text-sm text-slate-600">
            <span>{result.meta.total} delivery note(s)</span>
            <div className="flex items-center gap-2"><Button size="sm" variant="outline" disabled={page <= 1 || query.isPlaceholderData} onClick={() => setPage((current) => Math.max(1, current - 1))}><ChevronLeft className="h-4 w-4" />Previous</Button><span>Page {result.meta.page} of {Math.max(1, result.meta.totalPages)}</span><Button size="sm" variant="outline" disabled={page >= result.meta.totalPages || query.isPlaceholderData} onClick={() => setPage((current) => current + 1)}>Next<ChevronRight className="ml-1 h-4 w-4" /></Button></div>
          </div>
        </Card>
      ) : (
        <EmptyState icon={Truck} title="No delivery notes found" description={search || status ? 'Clear or adjust the filters to see more delivery notes.' : 'Delivery Notes will appear here after physical units are dispatched.'} actionLabel={canCreate ? 'Create Delivery Note' : undefined} onAction={canCreate ? () => navigate('/inventory/delivery-notes/new') : undefined} />
      )}
    </main>
  );
}

export default DeliveryNoteListPage;
