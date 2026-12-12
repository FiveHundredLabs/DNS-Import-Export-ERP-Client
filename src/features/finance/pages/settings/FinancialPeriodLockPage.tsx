import { FinanceEmptyState } from '../../components/FinanceEmptyState';
import { FinanceLink } from '../../components/FinanceLink';
import { useState, type FormEvent } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  fiscalPeriodsApi,
  periodKeys,
  useCreateFiscalPeriod,
  useExecuteYearEndClose,
  useLockFiscalPeriod,
  useReopenFiscalPeriod,
  type FiscalPeriod,
} from '../../../../api/finance';
import { extractErrorMessage } from '../../../../api/client';
import { PageHeader } from '../../../../components/common/PageHeader';
import { PaginationControls } from '../../../../components/common/PaginationControls';
import { Badge } from '../../../../components/ui/badge';
import { Button } from '../../../../components/ui/button';
import { Input } from '../../../../components/ui/input';
import { ConfirmButton } from '../../../../components/ui/confirm-button';
import { formatCurrency, formatDate } from '../../../../utils/formatters';
import { useAuth } from '../../../../hooks/useAuth';

type Action = 'SOFT_LOCKED' | 'HARD_LOCKED' | 'REOPEN';

export function FinancialPeriodLockPage() {
  const [page, setPage] = useState(1);
  const [showCreate, setShowCreate] = useState(false);
  const [selected, setSelected] = useState<FiscalPeriod>();
  const [action, setAction] = useState<Action>('HARD_LOCKED');
  const [reason, setReason] = useState('');
  const [previewId, setPreviewId] = useState('');
  const [closingMessage, setClosingMessage] = useState('');
  const { hasPermission } = useAuth();
  const canManage = hasPermission('finance:voucher_approve');
  const periods = useQuery({
    queryKey: [...periodKeys.lists(), 'page', page],
    queryFn: ({ signal }) => fiscalPeriodsApi.listPage({ page, limit: 20 }, signal),
  });
  const preview = useQuery({
    queryKey: [...periodKeys.detail(previewId), 'closing-preview'],
    queryFn: ({ signal }) => fiscalPeriodsApi.previewYearEndClose(previewId, signal),
    enabled: Boolean(previewId),
    staleTime: 0,
  });
  const create = useCreateFiscalPeriod();
  const lock = useLockFiscalPeriod();
  const reopen = useReopenFiscalPeriod();
  const close = useExecuteYearEndClose();
  const pending = lock.isPending || reopen.isPending || close.isPending;

  async function submitCreate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (create.isPending) return;
    const data = new FormData(event.currentTarget);
    try {
      await create.mutateAsync({
        name: String(data.get('name') ?? '').trim(),
        startDate: String(data.get('start') ?? ''),
        endDate: String(data.get('end') ?? ''),
      });
      setPage(1);
      setShowCreate(false);
    } catch {
      // The returned error stays with the form.
    }
  }

  function beginAction(period: FiscalPeriod, nextAction: Action) {
    lock.reset();
    reopen.reset();
    setSelected(period);
    setAction(nextAction);
    setReason('');
  }

  async function submitLock() {
    if (!selected || pending) return;
    if (action === 'REOPEN') {
      await reopen.mutateAsync({ id: selected.id, payload: { reopenReason: reason.trim() } });
    } else {
      await lock.mutateAsync({ id: selected.id, payload: { status: action, lockReason: reason.trim() || undefined } });
    }
    setSelected(undefined);
  }

  async function finalize() {
    if (!previewId || pending) return;
    const result = await close.mutateAsync(previewId);
    setClosingMessage(result.closingJournal
      ? `${result.fiscalPeriod.name} closed with journal ${result.closingJournal.entryNumber}.`
      : `${result.fiscalPeriod.name} closed with no nominal balances to transfer.`);
    setPreviewId('');
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title="Fiscal Periods & Year-End Close"
        breadcrumbs={[{ label: 'Finance', href: '/finance' }, { label: 'Fiscal Periods' }]}
        actions={canManage && <Button onClick={() => { create.reset(); setShowCreate(!showCreate); }}>{showCreate ? 'Cancel' : 'New fiscal period'}</Button>}
      />
      {showCreate && (
        <form onSubmit={(event) => void submitCreate(event)} className="space-y-3 rounded-lg border bg-card p-4">
          <div className="grid gap-3 sm:grid-cols-3">
            <label className="grid gap-1 text-sm">Period name<Input name="name" required minLength={2} maxLength={100} /></label>
            <label className="grid gap-1 text-sm">Start date<Input name="start" type="date" required /></label>
            <label className="grid gap-1 text-sm">End date<Input name="end" type="date" required /></label>
          </div>
          {create.isError && <p role="alert" className="text-sm text-destructive">{extractErrorMessage(create.error)}</p>}
          <Button type="submit" disabled={create.isPending}>{create.isPending ? 'Creating…' : 'Create fiscal period'}</Button>
        </form>
      )}
      {closingMessage && <p role="status" className="rounded-lg border bg-card p-3 text-sm">{closingMessage}</p>}
      {periods.isPending && <p role="status" className="text-sm text-muted-foreground">Loading fiscal periods…</p>}
      {periods.isError && (
        <div role="alert" className="flex items-center gap-2 text-sm text-destructive">
          {extractErrorMessage(periods.error) || 'Could not load fiscal periods.'}
          <Button variant="outline" onClick={() => void periods.refetch()}>Retry</Button>
        </div>
      )}
      {periods.data?.data.length === 0 && <FinanceEmptyState title="No fiscal periods configured">Create a fiscal period to define the dates available for posting.</FinanceEmptyState>}
      {periods.data?.data.map((period) => (
        <article key={period.id} className="flex flex-wrap items-center justify-between gap-3 rounded-lg border bg-card p-4">
          <div>
            <h2 className="font-semibold">{period.name} <Badge variant={period.status === 'OPEN' ? 'success' : period.status.endsWith('_LOCKED') ? 'warning' : 'outline'}>{period.status.replace(/_/g, ' ')}</Badge></h2>
            <p className="text-sm text-muted-foreground">{formatDate(period.startDate)} to {formatDate(period.endDate)}</p>
            {period.lockReason && <p className="text-sm">{period.lockReason}</p>}
          </div>
          {period.status !== 'CLOSED' && (
            <div className="flex flex-wrap gap-2">
              {canManage && period.status === 'OPEN' && <Button variant="outline" className="finance-action-warning" onClick={() => beginAction(period, 'SOFT_LOCKED')}>Soft lock</Button>}
              {canManage && period.status !== 'HARD_LOCKED' && <Button variant="outline" className="finance-action-warning" onClick={() => beginAction(period, 'HARD_LOCKED')}>Hard lock</Button>}
              {canManage && period.status !== 'OPEN' && <Button variant="outline" onClick={() => beginAction(period, 'REOPEN')}>Reopen</Button>}
              <Button variant="outline" onClick={() => { close.reset(); setClosingMessage(''); setPreviewId(period.id); }}>Preview year-end close</Button>
            </div>
          )}
        </article>
      ))}
      {periods.data && <PaginationControls currentPage={page} totalItems={periods.data.meta.total} pageSize={20} onPageChange={setPage} label="periods" />}
      {selected && (
        <section className="space-y-3 rounded-lg border bg-card p-4">
          <h2 className="font-semibold">{action === 'REOPEN' ? 'Reopen' : action === 'HARD_LOCKED' ? 'Hard lock' : 'Soft lock'} {selected.name}</h2>
          <label className="grid max-w-lg gap-1 text-sm">Reason{action === 'REOPEN' ? ' (required)' : ''}<Input value={reason} onChange={(event) => setReason(event.target.value)} maxLength={255} /></label>
          {(lock.isError || reopen.isError) && <p role="alert" className="text-sm text-destructive">{extractErrorMessage(lock.error ?? reopen.error)}</p>}
          <div className="flex gap-2">
            <ConfirmButton
              variant={action === 'REOPEN' ? 'success' : 'outline'}
              className={action === 'REOPEN' ? undefined : 'finance-action-warning'}
              dialogVariant={action === 'REOPEN' ? 'success' : 'warning'}
              disabled={pending || (action === 'REOPEN' ? reason.trim().length < 5 : reason.trim().length > 0 && reason.trim().length < 3)}
              onConfirm={submitLock}
              confirmTitle="Change fiscal period status?"
              confirmMessage={`This changes whether journals can post to ${selected.name}.`}
            >Save status</ConfirmButton>
            <Button variant="outline" onClick={() => setSelected(undefined)}>Cancel</Button>
          </div>
        </section>
      )}
      {previewId && (
        <section className="space-y-3 rounded-lg border bg-card p-4">
          <h2 className="font-semibold">Year-end closing preview</h2>
          {preview.isPending && <p role="status" className="text-sm text-muted-foreground">Calculating closing balances…</p>}
          {preview.isError && <p role="alert" className="text-sm text-destructive">{extractErrorMessage(preview.error)} <Button variant="outline" onClick={() => void preview.refetch()}>Retry</Button></p>}
          {preview.data && (
            <>
              <p className="text-sm">{preview.data.fiscalPeriod.name} · Net income transfer {formatCurrency(Number(preview.data.netProfit))}</p>
              {preview.data.accounts.length === 0 ? <FinanceEmptyState title="No nominal balances to transfer">There are no nominal balances to move to retained earnings for this period.</FinanceEmptyState> : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead><tr><th className="p-2">Account</th><th className="p-2">Debit</th><th className="p-2">Credit</th></tr></thead>
                    <tbody>{preview.data.accounts.map((account) => (
                      <tr key={account.id} className="border-t"><td className="p-2">{account.code} · {account.name}</td><td className="p-2">{formatCurrency(Number(account.debit))}</td><td className="p-2">{formatCurrency(Number(account.credit))}</td></tr>
                    ))}</tbody>
                  </table>
                </div>
              )}
              {close.isError && <p role="alert" className="text-sm text-destructive">{extractErrorMessage(close.error)}</p>}
            </>
          )}
          <div className="flex gap-2">
            {canManage && preview.data?.fiscalPeriod.status !== 'CLOSED' && (
              <ConfirmButton
                variant="outline"
                className="finance-action-warning"
                dialogVariant="warning"
                disabled={!preview.data || pending}
                onConfirm={finalize}
                confirmTitle="Finalize this fiscal period?"
                confirmMessage="This posts the closing journal and permanently closes the period."
              >Finalize year-end close</ConfirmButton>
            )}
            <Button variant="outline" onClick={() => setPreviewId('')}>Dismiss preview</Button>
            <FinanceLink variant="ghost" to="/finance/reports/pnl">Profit & Loss</FinanceLink>
          </div>
        </section>
      )}
    </div>
  );
}
