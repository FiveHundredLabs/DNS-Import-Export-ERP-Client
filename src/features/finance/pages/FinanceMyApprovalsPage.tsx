import { useLocation, useSearchParams } from 'react-router-dom';
import { Badge } from '../../../components/ui/badge';
import { commissionReviewState } from '../../commissions/commissionReviewState';
import { useQuery } from '@tanstack/react-query';
import { FinanceLink } from '../components/FinanceLink';
import { FinanceEmptyState } from '../components/FinanceEmptyState';
import { ArrowRight, BookOpen, HandCoins, Landmark, ReceiptText, RefreshCw, Tags, Truck, WalletCards } from 'lucide-react';
import { cn } from '../../../utils/cn';
import { apiGetPaginated, extractErrorMessage } from '../../../api/client';
import { useCommissionPeriods } from '../../../api/commissions/commissions.hooks';
import { journalKeys, useJournals } from '../../../api/finance/journals/journals.hooks';
import type { JournalEntry } from '../../../api/finance/journals/journals.types';
import { useOpeningBalanceBatches } from '../../../api/finance/opening-balances/opening-balances.hooks';
import { listSupplierReturnDebitNotes } from '../../../api/finance/supplier-return-debit-notes/supplier-return-debit-notes.api';
import { useGrns } from '../../../api/grns/grns.hooks';
import { useFinanceHandovers } from '../../../api/invoice-payments';
import { PageHeader } from '../../../components/common/PageHeader';
import { Button } from '../../../components/ui/button';
import { useAuth } from '../../../hooks/useAuth';
import { formatCurrency, formatDate } from '../../../utils/formatters';
import { OPENING_BALANCE_DESCRIPTION } from '../openingBalanceSetup';

type ApprovalItem = { id: string; title: string; detail?: string; href: string; action?: string };

type QueuePage = { page: number; onPageChange: (page: number) => void };

type ApprovalQueueData = {
  title: string;
  href: string;
  items: ApprovalItem[];
  pending: boolean;
  error?: unknown;
  retry: () => void;
  emptyMessage?: string;
  page?: number;
  hasNext?: boolean;
  onPageChange?: (page: number) => void;
  count?: number;
  countUnavailable?: boolean;
  hasMoreThanCount?: boolean;
};

function ApprovalQueue({
  title, href, items, pending, error, retry, emptyMessage, page = 1, hasNext = false, onPageChange,
}: ApprovalQueueData) {
  return (
    <section className="rounded-lg border bg-card" aria-label={title}>
      <header className="flex flex-wrap items-center justify-between gap-3 border-b px-4 py-3">
        <div>
          <h2 className="font-semibold">{title}</h2>
          {!pending && !error && <p className="text-xs text-muted-foreground">{items.length} {items.length === 1 ? 'item' : 'items'} on this page</p>}
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" size="sm" onClick={retry} disabled={pending}><RefreshCw className="mr-1.5 size-3.5" />Refresh</Button>
          <FinanceLink variant="outline" fromLabel="My Approvals" to={href}>
            Open full queue<span className="sr-only"> for {title}</span>
          </FinanceLink>
        </div>
      </header>
      {pending && <p className="p-4 text-sm text-muted-foreground" role="status">Loading…</p>}
      {Boolean(error) && (
        <div className="flex flex-wrap items-center gap-3 p-4 text-sm" role="alert">
          <span className="text-destructive">{extractErrorMessage(error) || 'Could not load this queue.'}</span>
          <Button variant="outline" size="sm" onClick={retry}>Retry</Button>
        </div>
      )}
      {!pending && !error && items.length === 0 && (
        <div className="p-3"><FinanceEmptyState title={page > 1 ? 'No items on this page' : 'No items awaiting action'}>{emptyMessage ?? 'Documents will appear here when they are ready for Finance review.'}</FinanceEmptyState></div>
      )}
      <ul className="divide-y">
        {items.map((item) => (
          <li key={item.id}>
            <FinanceLink variant="ghost" fromLabel="My Approvals" className="flex h-auto w-full justify-between gap-3 rounded-none px-4 py-3 text-left" to={item.href}>
              <span className="min-w-0">
                <span className="block break-words text-sm font-medium">{item.title}</span>
                {item.detail && <span className="block break-words text-xs text-muted-foreground">{item.detail}</span>}
              </span>
              <span className="flex shrink-0 items-center gap-2">
                {item.action && <Badge variant="outline">{item.action}</Badge>}
                <ArrowRight className="h-4 w-4 text-muted-foreground" aria-hidden />
              </span>
            </FinanceLink>
          </li>
        ))}
      </ul>
      {onPageChange && (page > 1 || hasNext) && (
        <nav className="flex items-center justify-end gap-3 border-t p-3" aria-label={`${title} pages`}>
          <Button variant="outline" size="sm" disabled={page === 1 || pending} onClick={() => onPageChange(page - 1)}>Previous</Button>
          <span className="text-sm">Page {page}</span>
          <Button variant="outline" size="sm" disabled={!hasNext || pending} onClick={() => onPageChange(page + 1)}>Next</Button>
        </nav>
      )}
    </section>
  );
}

const PAGE_SIZE = 10;

function useGrnApprovals({ queue, title, page, onPageChange }: QueuePage & { queue: 'COSTING' | 'COSTED'; title: string }, enabled = true): ApprovalQueueData {
  const costing = queue === 'COSTING';
  const grns = useGrns({
    page, limit: PAGE_SIZE, ...(costing ? { statuses: 'SUBMITTED,APPROVED' } : { status: 'COSTED' }),
  }, enabled);
  const href = '/finance/ap/bills';
  return {
    title, href: `${href}?queue=${queue}`, page, onPageChange,
    count: grns.data?.meta.total,
    hasNext: page * PAGE_SIZE < (grns.data?.meta.total ?? 0),
    pending: grns.isPending, error: grns.error, retry: grns.refetch,
    items: (grns.data?.data ?? []).map((grn) => ({
      id: grn.id, title: grn.grnNumber, detail: grn.supplierName,
      action: costing ? 'Enter costing' : 'Set pricing',
      href: `${href}?queue=${queue}&grnId=${encodeURIComponent(grn.id)}&view=detail`,
    })),
  };
}

function useHandoverApprovals({ page, onPageChange }: QueuePage): ApprovalQueueData {
  const handovers = useFinanceHandovers(page, 'PENDING');
  const firstPage = useFinanceHandovers(1, 'PENDING', undefined, page > 1);
  const summary = page === 1 ? handovers : firstPage;
  const href = '/finance/income?tab=handovers';
  return {
    title: 'Cash and payment handovers', href, page, onPageChange,
    count: summary.isSuccess ? summary.data.groups.length : undefined,
    countUnavailable: summary.isError,
    hasMoreThanCount: summary.data?.hasNextPage,
    hasNext: handovers.data?.hasNextPage,
    pending: handovers.isPending, error: handovers.error,
    retry: () => {
      void handovers.refetch();
      if (page > 1) void firstPage.refetch();
    },
    items: (handovers.data?.groups ?? []).flatMap(({ handoverNumber, items }) => {
      const pending = items.filter((item) => item.status === 'PENDING' && item.handoverStatus === 'HANDOVER_REQUESTED');
      if (!pending.length) return [];
      const collector = pending[0].collector;
      const amount = formatCurrency(pending.reduce((total, item) => total + Number(item.amount), 0));
      return [{
        id: handoverNumber, title: handoverNumber,
        detail: [collector?.displayName || collector?.fullName, amount].filter(Boolean).join(' · '),
        action: 'Review handover',
        href: `${href}&handover=${encodeURIComponent(handoverNumber)}`,
      }];
    }),
  };
}

function useCommissionApprovals(enabled: boolean): ApprovalQueueData {
  const periods = useCommissionPeriods(enabled);
  const href = '/finance/commissions';
  const items = (periods.data ?? []).flatMap((period) => {
    const state = commissionReviewState(period);
    if (state !== 'ready-to-approve' && state !== 'ready-to-submit') return [];
    return [{
      id: period.id, title: period.label,
      detail: `${formatDate(period.startDate)} – ${formatDate(period.endDate)}`,
      action: state === 'ready-to-approve' ? 'Ready to approve' : 'Ready to submit',
      href: `${href}?periodId=${encodeURIComponent(period.id)}`,
    }];
  });
  items.sort((first, second) => Number(second.action === 'Ready to approve') - Number(first.action === 'Ready to approve'));
  return {
    title: 'Sales commission approvals', href,
    pending: periods.isPending, error: periods.error, retry: periods.refetch,
    emptyMessage: 'Ended periods ready to submit and submitted periods awaiting approval appear here.',
    count: periods.isSuccess ? items.length : undefined,
    items,
  };
}

function useSupplierDebitNoteApprovals({ page, onPageChange }: QueuePage, enabled: boolean): ApprovalQueueData {
  const status = 'PENDING_FINANCE_REVIEW';
  const notes = useQuery({
    queryKey: ['finance', 'supplier-return-debit-notes', page, status],
    enabled,
    queryFn: ({ signal }) => listSupplierReturnDebitNotes(page, status, signal),
  });
  const href = '/finance/ap/debit-notes?status=pending';
  return {
    title: 'Supplier debit notes', href, page, onPageChange,
    hasNext: Boolean(notes.data && page * notes.data.meta.pageSize < notes.data.meta.total),
    count: notes.data?.meta.total,
    pending: notes.isPending, error: notes.error, retry: notes.refetch,
    items: (notes.data?.data ?? []).flatMap((record) => record.debitNote ? [{
      id: record.id, title: record.debitNote.noteNumber, detail: record.supplier.name, action: 'Review debit note',
      href: `${href}&page=${page}&returnId=${encodeURIComponent(record.id)}`,
    }] : []),
  };
}

function useJournalApprovals({ page, onPageChange }: QueuePage, enabled: boolean): ApprovalQueueData {
  const params = { page, limit: PAGE_SIZE, status: 'DRAFT', sourceType: 'MANUAL' } as const;
  const journals = useQuery({
    queryKey: [...journalKeys.lists(), 'paginated', params],
    enabled,
    queryFn: ({ signal }) => apiGetPaginated<JournalEntry>('/finance/journals', { params, signal }),
  });
  const href = '/finance/journal/new';
  return {
    title: 'Manual journals awaiting posting', href, page, onPageChange,
    hasNext: page * PAGE_SIZE < (journals.data?.meta.total ?? 0),
    count: journals.data?.meta.total,
    pending: journals.isPending, error: journals.error, retry: journals.refetch,
    items: (journals.data?.data ?? []).map((journal) => ({
      id: journal.id, title: journal.entryNumber, detail: journal.description, action: 'Review draft',
      href: `${href}?id=${encodeURIComponent(journal.id)}`,
    })),
  };
}

function useOpeningBalanceApprovals(enabled: boolean): ApprovalQueueData {
  const setup = useOpeningBalanceBatches({ search: OPENING_BALANCE_DESCRIPTION }, enabled);
  const earlierSetup = useJournals({ search: OPENING_BALANCE_DESCRIPTION, status: 'POSTED' }, enabled);
  const earlierReference = useJournals({ search: 'SETUP-OB-INIT', status: 'POSTED' }, enabled);
  const verified = setup.isSuccess && earlierSetup.isSuccess && earlierReference.isSuccess;
  const alreadyPosted = setup.data?.some((batch) => batch.status === 'POSTED') || earlierSetup.data?.length || earlierReference.data?.length;
  const batches = verified && !alreadyPosted ? setup.data?.filter((item) => item.status === 'VALIDATED') ?? [] : [];
  const href = '/finance/accounts';
  return {
    title: 'Opening balances awaiting posting', href,
    pending: setup.isPending || earlierSetup.isPending || earlierReference.isPending,
    error: setup.error ?? earlierSetup.error ?? earlierReference.error,
    retry: () => { void Promise.all([setup.refetch(), earlierSetup.refetch(), earlierReference.refetch()]); },
    emptyMessage: alreadyPosted ? 'Opening balances have already been posted.' : 'Validated opening balance batches appear here when ready to post.',
    count: verified ? batches.length : undefined,
    items: batches.map((batch) => ({
      id: batch.id, title: batch.batchNumber, detail: formatDate(batch.asOfDate),
      action: 'Review batch', href: `${href}?openingBatchId=${encodeURIComponent(batch.id)}`,
    })),
  };
}

export function FinanceMyApprovalsPage() {
  const { role } = useAuth();
  const canPost = role === 'FINANCE_MANAGER' || role === 'DIRECTOR' || role === 'MANAGER';
  const [params, setParams] = useSearchParams();
  const location = useLocation();
  const requestedQueue = params.get('queue');
  const selected = canPost ? requestedQueue ?? 'handovers' : requestedQueue === 'costing' ? 'costing' : 'handovers';
  const requestedPage = Number(params.get('page'));
  const pageFor = (queue: string): QueuePage => ({
    page: queue === selected && Number.isSafeInteger(requestedPage) && requestedPage > 0 ? requestedPage : 1,
    onPageChange: (page) => setParams({ queue, page: String(page) }, { state: location.state }),
  });
  const handovers = useHandoverApprovals(pageFor('handovers'));
  const costing = useGrnApprovals({ ...pageFor('costing'), queue: 'COSTING', title: 'GRNs awaiting costing' });
  const pricing = useGrnApprovals({ ...pageFor('pricing'), queue: 'COSTED', title: 'GRNs awaiting pricing and posting' }, canPost);
  const commissions = useCommissionApprovals(canPost);
  const debits = useSupplierDebitNoteApprovals(pageFor('debits'), canPost);
  const journals = useJournalApprovals(pageFor('journals'), canPost);
  const balances = useOpeningBalanceApprovals(canPost);
  const queues = [
    { id: 'handovers', label: 'Cash and payment handovers', icon: HandCoins, tone: 'border-l-emerald-500', accent: 'bg-emerald-50 text-emerald-800', data: handovers },
    { id: 'costing', label: 'GRN Costing', icon: Truck, tone: 'border-l-amber-500', accent: 'bg-amber-50 text-amber-900', data: costing },
    ...(canPost ? [
      { id: 'pricing', label: 'GRN Pricing', icon: Tags, tone: 'border-l-sky-500', accent: 'bg-sky-50 text-sky-800', data: pricing },
      { id: 'commissions', label: 'Commission Approvals', icon: WalletCards, tone: 'border-l-violet-500', accent: 'bg-violet-50 text-violet-800', data: commissions },
      { id: 'debits', label: 'Supplier debit notes', icon: ReceiptText, tone: 'border-l-rose-500', accent: 'bg-rose-50 text-rose-800', data: debits },
      { id: 'journals', label: 'Manual journals', icon: BookOpen, tone: 'border-l-indigo-500', accent: 'bg-indigo-50 text-indigo-800', data: journals },
      { id: 'balances', label: 'Opening balances', icon: Landmark, tone: 'border-l-teal-500', accent: 'bg-teal-50 text-teal-800', data: balances },
    ] : []),
  ];
  const queue = queues.find(({ id }) => id === selected) ?? queues[0];
  return (
    <div className="space-y-4">
      <PageHeader title="My Approvals" subtitle="Choose a queue to review documents awaiting Finance action."
        breadcrumbs={[{ label: 'Finance', href: '/finance' }, { label: 'My Approvals' }]} />
      <div className="grid items-start gap-4 lg:grid-cols-[18rem_minmax(0,1fr)]">
      <nav aria-label="Approval queues" className="grid gap-1 rounded-xl border bg-card p-2 sm:grid-cols-2 lg:grid-cols-1">
        {queues.map(({ id, label, icon: Icon, tone, accent, data }) => {
          const unavailable = data.countUnavailable || Boolean(data.error);
          const count = unavailable ? undefined : data.count;
          const number = count === undefined ? '—' : count.toLocaleString('en-LK') + (data.hasMoreThanCount ? '+' : '');
          const caption = unavailable ? 'Unavailable' : count === undefined ? 'Loading' : count ? 'Pending' : 'Clear';
          return (
            <button type="button" key={id} onClick={() => setParams({ queue: id }, { state: location.state })}
              aria-pressed={id === queue.id} aria-label={label} aria-describedby={`approval-count-${id}`}
              className={cn(
                'flex min-w-0 items-center gap-3 rounded-lg border-l-[3px] px-3 py-3 text-left transition-colors focus-visible:outline-2 focus-visible:outline-primary',
                id === queue.id ? 'bg-slate-100 ring-1 ring-inset ring-slate-200' : 'hover:bg-slate-50',
                id === queue.id ? tone : 'border-transparent',
              )}>
              <span aria-hidden className={cn('grid size-9 shrink-0 place-items-center rounded-lg', accent)}><Icon className="size-5" /></span>
              <span className="flex-1 text-sm font-semibold leading-snug">{label}</span>
              <span aria-hidden className={cn('min-w-12 rounded-md px-2 py-1 text-center',
                unavailable ? 'bg-rose-50 text-rose-800' : count === undefined ? 'text-muted-foreground' :
                  count ? 'bg-amber-100 text-amber-900' : 'bg-emerald-50 text-emerald-800')}>
                <span className="block text-lg font-bold leading-5 tabular-nums">{number}</span>
                <span className="block text-[11px] font-medium">{caption}</span>
              </span>
              <span className="sr-only" id={`approval-count-${id}`}>
                {unavailable ? 'Pending count unavailable' : count === undefined ? 'Loading pending count' : `${data.hasMoreThanCount ? 'More than ' : ''}${count} pending`}
              </span>
            </button>
          );
        })}
      </nav>
      <div className="min-w-0" key={queue.id}><ApprovalQueue {...queue.data} /></div>
      </div>
    </div>
  );
}
