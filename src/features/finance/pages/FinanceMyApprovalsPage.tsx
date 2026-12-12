import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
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

type ApprovalItem = { id: string; title: string; detail?: string; href: string };

function ApprovalQueue({
  title, href, items, pending, error, retry, page = 1, hasNext = false, onPageChange,
}: {
  title: string;
  href: string;
  items: ApprovalItem[];
  pending: boolean;
  error?: unknown;
  retry: () => void;
  page?: number;
  hasNext?: boolean;
  onPageChange?: (page: number) => void;
}) {
  return (
    <section className="rounded-lg border bg-card" aria-label={title}>
      <header className="flex items-center justify-between gap-3 border-b px-4 py-3">
        <h2 className="font-semibold">{title}</h2>
        <Link className="shrink-0 text-sm font-medium text-primary hover:underline" to={href}>
          Open queue<span className="sr-only"> for {title}</span>
        </Link>
      </header>
      {pending && <p className="p-4 text-sm text-muted-foreground" role="status">Loading…</p>}
      {Boolean(error) && (
        <div className="flex flex-wrap items-center gap-3 p-4 text-sm" role="alert">
          <span className="text-destructive">{extractErrorMessage(error) || 'Could not load this queue.'}</span>
          <Button variant="outline" size="sm" onClick={retry}>Retry</Button>
        </div>
      )}
      {!pending && !error && items.length === 0 && (
        <p className="p-4 text-sm text-muted-foreground">No items awaiting action{page > 1 ? ' on this page' : ''}.</p>
      )}
      <ul className="divide-y">
        {items.map((item) => (
          <li key={item.id}>
            <Link className="flex items-center justify-between gap-3 px-4 py-3 hover:bg-muted/50 focus-visible:outline-primary" to={item.href}>
              <span className="min-w-0">
                <span className="block break-words text-sm font-medium">{item.title}</span>
                {item.detail && <span className="block break-words text-xs text-muted-foreground">{item.detail}</span>}
              </span>
              <ArrowRight className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden />
            </Link>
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

function GrnApprovals({ status, title }: { status: 'SUBMITTED' | 'APPROVED' | 'COSTED'; title: string }) {
  const [page, setPage] = useState(1);
  const grns = useGrns({ page, limit: PAGE_SIZE, status });
  const href = '/finance/ap/bills';
  return (
    <ApprovalQueue title={title} href={`${href}?queue=${status}`} page={page} onPageChange={setPage}
      hasNext={page * PAGE_SIZE < (grns.data?.meta.total ?? 0)} pending={grns.isPending} error={grns.error} retry={grns.refetch}
      items={(grns.data?.data ?? []).map((grn) => ({
        id: grn.id, title: grn.grnNumber, detail: grn.supplierName,
        href: `${href}?grnId=${encodeURIComponent(grn.id)}&view=detail`,
      }))}
    />
  );
}

function HandoverApprovals() {
  const [page, setPage] = useState(1);
  const handovers = useFinanceHandovers(page, 'PENDING');
  const href = '/finance/income?tab=handovers';
  return (
    <ApprovalQueue title="Cash and payment handovers" href={href} page={page} onPageChange={setPage}
      hasNext={handovers.data?.hasNextPage} pending={handovers.isPending} error={handovers.error} retry={handovers.refetch}
      items={(handovers.data?.groups ?? []).flatMap(({ handoverNumber, items }) => {
        const pending = items.filter((item) => item.status === 'PENDING' && item.handoverStatus === 'HANDOVER_REQUESTED');
        if (!pending.length) return [];
        const collector = pending[0].collector;
        const amount = formatCurrency(pending.reduce((total, item) => total + Number(item.amount), 0));
        return [{
          id: handoverNumber, title: handoverNumber,
          detail: [collector?.displayName || collector?.fullName, amount].filter(Boolean).join(' · '),
          href: `${href}&handover=${encodeURIComponent(handoverNumber)}&handoverPage=${page}`,
        }];
      })}
    />
  );
}

function CommissionApprovals() {
  const periods = useCommissionPeriods();
  const href = '/finance/commissions';
  return (
    <ApprovalQueue title="Sales commission approvals" href={href}
      pending={periods.isPending} error={periods.error} retry={periods.refetch}
      items={(periods.data ?? []).filter((period) => period.status === 'PENDING_APPROVAL').map((period) => ({
        id: period.id, title: period.label, href: `${href}?periodId=${encodeURIComponent(period.id)}`,
      }))}
    />
  );
}

function SupplierDebitNoteApprovals() {
  const [page, setPage] = useState(1);
  const status = 'PENDING_FINANCE_REVIEW';
  const notes = useQuery({
    queryKey: ['finance', 'supplier-return-debit-notes', page, status],
    queryFn: ({ signal }) => listSupplierReturnDebitNotes(page, status, signal),
  });
  const href = '/finance/ap/debit-notes?status=pending';
  return (
    <ApprovalQueue title="Supplier debit notes" href={href} page={page} onPageChange={setPage}
      hasNext={Boolean(notes.data && page * notes.data.meta.pageSize < notes.data.meta.total)}
      pending={notes.isPending} error={notes.error} retry={notes.refetch}
      items={(notes.data?.data ?? []).flatMap((record) => record.debitNote ? [{
        id: record.id, title: record.debitNote.noteNumber, detail: record.supplier.name,
        href: `${href}&page=${page}&returnId=${encodeURIComponent(record.id)}`,
      }] : [])}
    />
  );
}

function JournalApprovals() {
  const [page, setPage] = useState(1);
  const params = { page, limit: PAGE_SIZE, status: 'DRAFT', sourceType: 'MANUAL' } as const;
  const journals = useQuery({
    queryKey: [...journalKeys.lists(), 'paginated', params],
    queryFn: ({ signal }) => apiGetPaginated<JournalEntry>('/finance/journals', { params, signal }),
  });
  const href = '/finance/journal/new';
  return (
    <ApprovalQueue title="Manual journals awaiting posting" href={href} page={page} onPageChange={setPage}
      hasNext={page * PAGE_SIZE < (journals.data?.meta.total ?? 0)} pending={journals.isPending}
      error={journals.error} retry={journals.refetch}
      items={(journals.data?.data ?? []).map((journal) => ({
        id: journal.id, title: journal.entryNumber, detail: journal.description,
        href: `${href}?id=${encodeURIComponent(journal.id)}`,
      }))}
    />
  );
}

function OpeningBalanceApprovals() {
  const setup = useOpeningBalanceBatches({ search: OPENING_BALANCE_DESCRIPTION });
  const earlierSetup = useJournals({ search: OPENING_BALANCE_DESCRIPTION, status: 'POSTED' });
  const earlierReference = useJournals({ search: 'SETUP-OB-INIT', status: 'POSTED' });
  const verified = setup.isSuccess && earlierSetup.isSuccess && earlierReference.isSuccess;
  const alreadyPosted = setup.data?.some((batch) => batch.status === 'POSTED') || earlierSetup.data?.length || earlierReference.data?.length;
  const batch = verified && !alreadyPosted ? setup.data?.find((item) => item.status === 'VALIDATED') : undefined;
  const href = '/finance/accounts';
  return (
    <ApprovalQueue title="Opening balances awaiting posting" href={href}
      pending={setup.isPending || earlierSetup.isPending || earlierReference.isPending}
      error={setup.error ?? earlierSetup.error ?? earlierReference.error}
      retry={() => { void Promise.all([setup.refetch(), earlierSetup.refetch(), earlierReference.refetch()]); }}
      items={batch ? [{ id: batch.id, title: batch.batchNumber, detail: formatDate(batch.asOfDate), href }] : []}
    />
  );
}

export function FinanceMyApprovalsPage() {
  const { role } = useAuth();
  const canPost = role === 'FINANCE_MANAGER';
  return (
    <div className="space-y-5">
      <PageHeader title="My Approvals" breadcrumbs={[{ label: 'Finance', href: '/finance' }, { label: 'My Approvals' }]} />
      <div className="grid items-start gap-4 xl:grid-cols-2">
        <HandoverApprovals />
        {canPost && <CommissionApprovals />}
        {canPost && <GrnApprovals status="SUBMITTED" title="GRNs awaiting commercial approval" />}
        <GrnApprovals status="APPROVED" title="Approved GRNs awaiting costing" />
        {canPost && <GrnApprovals status="COSTED" title="GRNs awaiting pricing and posting" />}
        {canPost && <SupplierDebitNoteApprovals />}
        {canPost && <JournalApprovals />}
        {canPost && <OpeningBalanceApprovals />}
      </div>
    </div>
  );
}
