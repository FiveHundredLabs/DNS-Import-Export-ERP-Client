import { FinanceEmptyState } from '../../components/FinanceEmptyState';
import { FinanceLink } from '../../components/FinanceLink';
import { useState, type FormEvent } from 'react';
import { useLocation, useSearchParams } from 'react-router-dom';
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
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '../../../../components/ui/dialog';
import { ConfirmButton } from '../../../../components/ui/confirm-button';
import { formatCurrency, formatDate } from '../../../../utils/formatters';
import { useAuth } from '../../../../hooks/useAuth';

type Action = 'SOFT_LOCKED' | 'HARD_LOCKED' | 'REOPEN';

export function FinancialPeriodLockPage() {
  const [params, setParams] = useSearchParams();
  const location = useLocation();
  const page = Math.max(1, Number.parseInt(params.get('page') ?? '1', 10) || 1);
  const updateParam = (key: string, value: string) =>
    setParams((current) => {
      const next = new URLSearchParams(current);
      if (value) next.set(key, value); else next.delete(key);
      return next;
    }, { replace: true, state: location.state });
  const setPage = (value: number) => updateParam('page', value > 1 ? String(value) : '');
  const previewId = params.get('preview') ?? '';
  const setPreviewId = (id: string) => updateParam('preview', id);
  const [showCreate, setShowCreate] = useState(false);
  const [selected, setSelected] = useState<FiscalPeriod>();
  const [action, setAction] = useState<Action>('HARD_LOCKED');
  const [reason, setReason] = useState('');
  const [closingMessage, setClosingMessage] = useState('');
  const [createError, setCreateError] = useState('');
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
    const name = String(data.get('name') ?? '').trim();
    const startDate = String(data.get('start') ?? '');
    const endDate = String(data.get('end') ?? '');
    if (name.length < 2 || startDate > endDate) {
      setCreateError(name.length < 2 ? 'Enter a period name with at least two characters.' : 'The end date must be on or after the start date.');
      return;
    }
    setCreateError('');
    try {
      await create.mutateAsync({ name, startDate, endDate });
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
        actions={canManage && <Button onClick={() => { create.reset(); setCreateError(''); setShowCreate(!showCreate); }}>{showCreate ? 'Cancel' : 'New fiscal period'}</Button>}
      />
      {showCreate && (
        <form onSubmit={(event) => void submitCreate(event)} className="space-y-3 rounded-lg border bg-card p-4">
          <div className="grid gap-3 sm:grid-cols-3">
            <label className="grid gap-1 text-sm">Period name<Input name="name" required minLength={2} maxLength={100} /></label>
            <label className="grid gap-1 text-sm">Start date<Input name="start" type="date" required /></label>
            <label className="grid gap-1 text-sm">End date<Input name="end" type="date" required /></label>
          </div>
          {createError && <p role="alert" className="text-sm text-destructive">{createError}</p>}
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
      {periods.data && periods.data.meta.total > 20 && <PaginationControls currentPage={page} totalItems={periods.data.meta.total} pageSize={20} onPageChange={setPage} label="periods" />}
      {selected && (
        <Dialog open onOpenChange={(open) => { if (!open && !pending) setSelected(undefined); }}>
          <DialogHeader>
            <DialogTitle>{action === 'REOPEN' ? 'Reopen' : action === 'HARD_LOCKED' ? 'Hard lock' : 'Soft lock'} {selected.name}</DialogTitle>
            <DialogDescription>{formatDate(selected.startDate)} to {formatDate(selected.endDate)}</DialogDescription>
          </DialogHeader>
          <DialogContent>
          <label className="grid max-w-lg gap-1 text-sm">
            {action === 'REOPEN' ? 'Reason (required, at least 5 characters)' : 'Reason (optional, at least 3 characters)'}
            <Input autoFocus value={reason} onChange={(event) => setReason(event.target.value)} maxLength={255} />
          </label>
          {(lock.isError || reopen.isError) && <p role="alert" className="text-sm text-destructive">{extractErrorMessage(lock.error ?? reopen.error)}</p>}
          </DialogContent>
          <DialogFooter>
            <ConfirmButton
              variant={action === 'REOPEN' ? 'success' : 'outline'}
              className={action === 'REOPEN' ? undefined : 'finance-action-warning'}
              dialogVariant={action === 'REOPEN' ? 'success' : 'warning'}
              disabled={pending || (action === 'REOPEN' ? reason.trim().length < 5 : reason.trim().length > 0 && reason.trim().length < 3)}
              onConfirm={submitLock}
              confirmTitle="Change fiscal period status?"
              confirmMessage={`This changes whether journals can post to ${selected.name}.`}
            >Save status</ConfirmButton>
            <Button variant="outline" disabled={pending} onClick={() => setSelected(undefined)}>Cancel</Button>
          </DialogFooter>
        </Dialog>
      )}
      {previewId && (
        <Dialog open size="2xl" onOpenChange={(open) => { if (!open && !pending) setPreviewId(''); }}>
          <DialogHeader>
            <DialogTitle>Year-end closing preview</DialogTitle>
            <DialogDescription>{periods.data?.data.find((period) => period.id === previewId)?.name}</DialogDescription>
          </DialogHeader>
          <DialogContent className="space-y-3">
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
          </DialogContent>
          <DialogFooter className="flex-wrap">
            {canManage && preview.data && preview.data.fiscalPeriod.status !== 'CLOSED' && (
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
            <Button variant="outline" disabled={pending} onClick={() => setPreviewId('')}>Dismiss preview</Button>
            {preview.data && !pending && <FinanceLink
              variant="ghost" fromLabel="Fiscal Periods"
              to={`/finance/reports/pnl?startDate=${preview.data.fiscalPeriod.startDate.slice(0, 10)}&endDate=${preview.data.fiscalPeriod.endDate.slice(0, 10)}`}
            >Profit &amp; Loss for this period</FinanceLink>}
          </DialogFooter>
        </Dialog>
      )}
    </div>
  );
}
