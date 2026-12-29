import { FinanceEmptyState } from '../../components/FinanceEmptyState';
import { FinanceLink } from '../../components/FinanceLink';
import { useState, type FormEvent } from 'react';
import { useLocation, useSearchParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  fiscalPeriodsApi,
  periodKeys,
  useChangeFiscalMonthLock,
  useCreateFiscalPeriod,
  useFiscalMonths,
  useExecuteYearEndClose,
  useLockFiscalPeriod,
  useReopenFiscalPeriod,
  type FiscalPeriod,
  type FiscalMonth,
  type FiscalMonthAutoLock,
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
type LockTarget = { period: FiscalPeriod; month?: FiscalMonth };

function monthLabel(month: string) {
  return new Intl.DateTimeFormat('en-LK', { year: 'numeric', month: 'long', timeZone: 'UTC' })
    .format(new Date(`${month}-01T00:00:00Z`));
}

function Status({ status }: { status: FiscalPeriod['status'] }) {
  return <Badge variant={status === 'OPEN' ? 'success' : status.endsWith('_LOCKED') ? 'warning' : 'outline'}>{status.replace(/_/g, ' ')}</Badge>;
}

function FiscalMonths({ period, canManage, onAction }: {
  period: FiscalPeriod;
  canManage: boolean;
  onAction: (month: FiscalMonth, action: Action) => void;
}) {
  const months = useFiscalMonths(period.id);
  return (
    <div className="space-y-3 border-t pt-3">
      <p className="text-sm text-muted-foreground">Lock individual months to block posting dates in those months. Monthly locks create no journal entries.</p>
      {months.isPending && <p role="status" className="text-sm text-muted-foreground">Loading monthly periods…</p>}
      {months.isError && <div role="alert" className="flex flex-wrap items-center gap-2 text-sm text-destructive">
        {extractErrorMessage(months.error) || 'Could not load months.'}
        <Button variant="outline" size="sm" onClick={() => void months.refetch()}>Retry months</Button>
      </div>}
      {months.data && <ul aria-label={`Months in ${period.name}`} className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
        {months.data.map((month) => {
          const label = monthLabel(month.month);
          return <li key={month.month} className="flex flex-wrap items-start justify-between gap-2 rounded-md border bg-card p-3">
            <div className="min-w-0 space-y-1">
              <p className="flex flex-wrap items-center gap-2 text-sm font-medium">
                {label}<Status status={month.status} />
              </p>
              <p className="text-xs text-muted-foreground">{formatDate(month.startDate)} to {formatDate(month.endDate)}</p>
              {month.lockReason && <p className="break-words text-xs text-muted-foreground">{month.lockReason}</p>}
            </div>
            {canManage && period.status === 'OPEN' && (
              <Button variant="outline" size="sm" aria-label={`${month.lockedByMonth ? 'Reopen' : 'Lock'} ${label}`}
                onClick={() => onAction(month, month.lockedByMonth ? 'REOPEN' : 'HARD_LOCKED')}>
                {month.lockedByMonth ? 'Reopen month' : 'Lock month'}
              </Button>
            )}
          </li>;
        })}
      </ul>}
    </div>
  );
}

function MonthlyAutoLockSettings({ canManage }: { canManage: boolean }) {
  const queryClient = useQueryClient();
  const queryKey = [...periodKeys.all, 'monthly-auto-lock'];
  const settings = useQuery({
    queryKey,
    queryFn: ({ signal }) => fiscalPeriodsApi.getMonthAutoLock(signal),
  });
  const [draft, setDraft] = useState<FiscalMonthAutoLock>();
  const save = useMutation({
    mutationFn: fiscalPeriodsApi.setMonthAutoLock,
    onSuccess: (updated) => {
      queryClient.setQueryData(queryKey, updated);
      setDraft(undefined);
    },
  });
  const values = draft ?? settings.data;
  return (
    <section className="space-y-2 rounded-lg border bg-card p-4">
      <h2 className="font-semibold">Automatic monthly lock</h2>
      <p className="text-sm text-muted-foreground">
        Lock the previous month on the selected day in Sri Lanka time. Shorter months use their last day.
        If the cutoff has passed, the previous month locks on the next check. Reopened months stay open.
      </p>
      {settings.isPending && <p role="status" className="text-sm">Loading automatic lock settings…</p>}
      {settings.isError && <div role="alert" className="flex flex-wrap items-center gap-2 text-sm text-destructive">
        {extractErrorMessage(settings.error) || 'Could not load automatic lock settings.'}
        <Button variant="outline" size="sm" onClick={() => void settings.refetch()}>Retry settings</Button>
      </div>}
      {values && (canManage ? (
        <form className="flex flex-wrap items-end gap-3" onSubmit={(event) => {
          event.preventDefault();
          if (!save.isPending && draft) save.mutate(draft);
        }}>
          <label className="flex min-h-9 items-center gap-2 text-sm">
            <input type="checkbox" checked={values.enabled} disabled={save.isPending}
              onChange={(event) => setDraft({ ...values, enabled: event.target.checked, dayOfMonth: values.dayOfMonth || settings.data?.dayOfMonth || 5 })} />
            Automatically lock the previous month
          </label>
          <label className="grid gap-1 text-sm">
            Day of the month
            <Input className="w-28" type="number" min={1} max={31} step={1} required
              value={values.dayOfMonth || ''} disabled={!values.enabled || save.isPending}
              onChange={(event) => setDraft({ ...values, dayOfMonth: Number(event.target.value) })} />
          </label>
          <Button type="submit" shortcut={['Ctrl', 'Enter']} shortcutLabel="Save schedule" disabled={!draft || !draft.dayOfMonth || save.isPending}>
            {save.isPending ? 'Saving…' : 'Save schedule'}
          </Button>
          {save.isError && <p role="alert" className="basis-full text-sm text-destructive">{extractErrorMessage(save.error)}</p>}
        </form>
      ) : (
        <p className="text-sm font-medium">{values.enabled ? `Enabled · Day ${values.dayOfMonth} of each month` : 'Disabled'}</p>
      ))}
    </section>
  );
}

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
  const [selected, setSelected] = useState<LockTarget>();
  const expandedYear = params.get('months') ?? '';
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
  const monthLock = useChangeFiscalMonthLock();
  const pending = lock.isPending || reopen.isPending || close.isPending || monthLock.isPending;
  const targetName = selected?.month ? monthLabel(selected.month.month) : selected?.period.name;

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

  function beginAction(period: FiscalPeriod, nextAction: Action, month?: FiscalMonth) {
    lock.reset();
    reopen.reset();
    monthLock.reset();
    setSelected({ period, month });
    setAction(nextAction);
    setReason('');
  }

  async function submitLock() {
    if (!selected || pending) return;
    const id = selected.period.id;
    if (selected.month) {
      await monthLock.mutateAsync({ id, month: selected.month.month, reopen: action === 'REOPEN', reason: reason.trim() });
    } else if (action === 'REOPEN') {
      await reopen.mutateAsync({ id, payload: { reopenReason: reason.trim() } });
    } else {
      await lock.mutateAsync({ id, payload: { status: action, lockReason: reason.trim() || undefined } });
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
        subtitle="Manage monthly posting locks and close the full fiscal year."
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
          <Button type="submit" shortcut={['Ctrl', 'Enter']} shortcutLabel="Create fiscal period" disabled={create.isPending}>{create.isPending ? 'Creating…' : 'Create fiscal period'}</Button>
        </form>
      )}
      <MonthlyAutoLockSettings canManage={canManage} />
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
        <article key={period.id} className="space-y-3 rounded-lg border bg-card p-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-semibold">{period.name} <Status status={period.status} /></h2>
              <p className="text-sm text-muted-foreground">{formatDate(period.startDate)} to {formatDate(period.endDate)}</p>
              {period.lockReason && <p className="text-sm">{period.lockReason}</p>}
            </div>
            <div className="flex flex-wrap gap-2">
              <Button variant="outline" aria-expanded={expandedYear === period.id}
                onClick={() => updateParam('months', expandedYear === period.id ? '' : period.id)}>
                {expandedYear === period.id ? 'Hide monthly locks' : 'Monthly locks'}
              </Button>
              {period.status !== 'CLOSED' && <>
                {canManage && period.status === 'OPEN' && <Button variant="outline" className="finance-action-warning" onClick={() => beginAction(period, 'SOFT_LOCKED')}>Soft lock year</Button>}
                {canManage && period.status !== 'HARD_LOCKED' && <Button variant="outline" className="finance-action-warning" onClick={() => beginAction(period, 'HARD_LOCKED')}>Hard lock year</Button>}
                {canManage && period.status !== 'OPEN' && <Button variant="outline" onClick={() => beginAction(period, 'REOPEN')}>Reopen year</Button>}
                <Button variant="outline" onClick={() => { close.reset(); setClosingMessage(''); setPreviewId(period.id); }}>Preview year-end close</Button>
              </>}
            </div>
          </div>
          {expandedYear === period.id && <FiscalMonths period={period} canManage={canManage}
            onAction={(month, nextAction) => beginAction(period, nextAction, month)} />}
        </article>
      ))}
      {periods.data && periods.data.meta.total > 20 && <PaginationControls currentPage={page} totalItems={periods.data.meta.total} pageSize={20} onPageChange={setPage} label="periods" />}
      {selected && (
        <Dialog open onOpenChange={(open) => { if (!open && !pending) setSelected(undefined); }}>
          <DialogHeader>
            <DialogTitle>{action === 'REOPEN' ? 'Reopen' : selected.month ? 'Lock' : action === 'HARD_LOCKED' ? 'Hard lock' : 'Soft lock'} {targetName}</DialogTitle>
            <DialogDescription>{formatDate((selected.month ?? selected.period).startDate)} to {formatDate((selected.month ?? selected.period).endDate)}</DialogDescription>
          </DialogHeader>
          <DialogContent>
          <label className="grid max-w-lg gap-1 text-sm">
            {action === 'REOPEN' ? 'Reason (required, at least 5 characters)' : 'Reason (optional, at least 3 characters)'}
            <Input autoFocus value={reason} onChange={(event) => setReason(event.target.value)} maxLength={255} />
          </label>
          {(lock.isError || reopen.isError || monthLock.isError) && <p role="alert" className="text-sm text-destructive">{extractErrorMessage(lock.error ?? reopen.error ?? monthLock.error)}</p>}
          </DialogContent>
          <DialogFooter>
            <ConfirmButton
              variant={action === 'REOPEN' ? 'success' : 'outline'}
              className={action === 'REOPEN' ? undefined : 'finance-action-warning'}
              dialogVariant={action === 'REOPEN' ? 'success' : 'warning'}
              disabled={pending || (action === 'REOPEN' ? reason.trim().length < 5 : reason.trim().length > 0 && reason.trim().length < 3)}
              onConfirm={submitLock}
              confirmTitle="Change fiscal period status?"
              confirmMessage={`This changes whether journals can post to ${targetName}.${selected.month ? ' No journal is created.' : ''}`}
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
              <p className="text-sm">{preview.data.fiscalPeriod.name} · Full fiscal year · Net income transfer {formatCurrency(Number(preview.data.netProfit))}</p>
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
                confirmMessage="This permanently closes the full fiscal year and posts a closing journal if balances need to be transferred."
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
