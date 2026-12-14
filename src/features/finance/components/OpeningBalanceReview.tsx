import { FinanceLink } from './FinanceLink';
import { extractErrorMessage } from '../../../api/client';
import { useOpeningBalanceBatch, usePostOpeningBalanceBatch } from '../../../api/finance/opening-balances/opening-balances.hooks';
import { PageHeader } from '../../../components/common/PageHeader';
import { Badge } from '../../../components/ui/badge';
import { Button } from '../../../components/ui/button';
import { ConfirmButton } from '../../../components/ui/confirm-button';
import { useAuth } from '../../../hooks/useAuth';
import { formatCurrency, formatDate } from '../../../utils/formatters';

export function OpeningBalanceReview({ batchId, canPostSetup }: { batchId: string; canPostSetup: boolean }) {
  const { hasPermission } = useAuth();
  const batchQuery = useOpeningBalanceBatch(batchId);
  const posting = usePostOpeningBalanceBatch();
  const batch = batchQuery.data;
  const canPost = canPostSetup && hasPermission('finance:voucher_approve') && batch?.status === 'VALIDATED' && batch.isEquilibrium;
  const money = (value: string) => formatCurrency(Number(value));

  return (
    <section className="space-y-4">
      <PageHeader title={batch ? `Opening balance ${batch.batchNumber}` : 'Review opening balances'}
        backUrl="/finance/accounts" backLabel="Chart of Accounts"
        breadcrumbs={[{ label: 'Finance', href: '/finance' }, { label: 'Chart of Accounts', href: '/finance/accounts' }, { label: 'Review opening balances' }]}
      />
      {batchQuery.isPending && <p role="status">Loading opening balance batch…</p>}
      {batchQuery.isError && (
        <div role="alert" className="space-y-2 text-sm text-destructive">
          <p>{extractErrorMessage(batchQuery.error) || 'Could not load the opening balance batch.'}</p>
          <Button type="button" variant="outline" onClick={() => void batchQuery.refetch()}>Retry</Button>
        </div>
      )}
      {batch && (
        <div className="space-y-3 rounded-lg border bg-card p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <Badge variant={batch.status === 'POSTED' ? 'success' : 'outline'}>{batch.status}</Badge>
              <p className="mt-1 text-sm text-muted-foreground">As of {formatDate(batch.asOfDate)} · {batch.description}</p>
            </div>
            {canPost && (
              <ConfirmButton type="button" variant="success" disabled={posting.isPending}
                confirmTitle="Post this opening balance batch?"
                confirmMessage={`Post the validated lines of ${batch.batchNumber} to the General Ledger as of ${formatDate(batch.asOfDate)}.`}
                confirmText="Post opening balances"
                onConfirm={async () => { await posting.mutateAsync(batch.id); }}>
                Post opening balances
              </ConfirmButton>
            )}
          </div>
          {batch.status === 'POSTED' && (
            <div className="flex flex-wrap items-center gap-2">
              <p role="status" className="text-sm text-emerald-700">This batch is posted to the General Ledger.</p>
              {batch.journalEntryId && <FinanceLink variant="outline" fromLabel="Opening balance batch"
                to={`/finance/journal/new?id=${encodeURIComponent(batch.journalEntryId)}`}>View posted journal</FinanceLink>}
            </div>
          )}
          {posting.isError && <p role="alert" className="text-sm text-destructive">{extractErrorMessage(posting.error)}</p>}
          <div className="overflow-x-auto rounded-md border">
            <table className="finance-records w-full text-sm">
              <thead className="bg-muted/50 text-left">
                <tr>{['Account', 'Description', 'Debit', 'Credit'].map((label) => <th scope="col" className="px-3 py-2" key={label}>{label}</th>)}</tr>
              </thead>
              <tbody>
                {batch.items.map((item) => (
                  <tr key={item.id} className="border-t">
                    <td data-label="Account" className="px-3 py-2">{item.account.code} · {item.account.name}</td>
                    <td data-label="Description" className="px-3 py-2">{item.description || '—'}</td>
                    <td data-label="Debit" className="whitespace-nowrap px-3 py-2">{money(item.debit)}</td>
                    <td data-label="Credit" className="whitespace-nowrap px-3 py-2">{money(item.credit)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="text-sm font-medium">Total debit {money(batch.totalDebit)} · Total credit {money(batch.totalCredit)}</p>
        </div>
      )}
    </section>
  );
}
