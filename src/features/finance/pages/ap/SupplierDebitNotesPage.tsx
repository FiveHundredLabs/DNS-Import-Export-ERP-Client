import { FinanceEmptyState } from '../../components/FinanceEmptyState';
import { Select } from '../../../../components/ui/select';
import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import {
  listSupplierReturnDebitNotes,
  postSupplierReturnDebitNote,
} from '../../../../api/finance/supplier-return-debit-notes/supplier-return-debit-notes.api';
import { inventoryQueryKeys } from '../../../../api/inventory/inventory.hooks';
import type { SupplierReturnSettlement } from '../../../../api/inventory/inventory.types';
import { extractErrorMessage } from '../../../../api/client';
import { PageHeader } from '../../../../components/common/PageHeader';
import { PaginationControls } from '../../../../components/common/PaginationControls';
import { Badge } from '../../../../components/ui/badge';
import { Button } from '../../../../components/ui/button';
import { ConfirmButton } from '../../../../components/ui/confirm-button';
import { useAuth } from '../../../../hooks/useAuth';
import { formatCurrency, formatDate } from '../../../../utils/formatters';

export function SupplierDebitNotesPage({ hideTopSwitcher = false }: { hideTopSwitcher?: boolean } = {}) {
  const { hasPermission } = useAuth();
  const queryClient = useQueryClient();
  const [params] = useSearchParams();
  const requestedPage = Number(params.get('page'));
  const focusedReturnId = params.get('returnId');
  const [page, setPage] = useState(Number.isSafeInteger(requestedPage) && requestedPage > 0 ? requestedPage : 1);
  const [status, setStatus] = useState<'ALL' | 'PENDING_FINANCE_REVIEW' | 'POSTED'>(params.get('status') === 'pending' ? 'PENDING_FINANCE_REVIEW' : 'ALL');
  const [settlements, setSettlements] = useState<Record<string, SupplierReturnSettlement>>({});
  const notesKey = ['finance', 'supplier-return-debit-notes'] as const;
  const notes = useQuery({
    queryKey: [...notesKey, page, status],
    queryFn: ({ signal }) => listSupplierReturnDebitNotes(page, status, signal),
  });
  const post = useMutation({
    mutationFn: ({ returnId, settlement }: { returnId: string; settlement: SupplierReturnSettlement }) =>
      postSupplierReturnDebitNote(returnId, settlement),
    onSuccess: async () => {
      toast.success('Supplier debit note posted.');
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['finance'] }),
        queryClient.invalidateQueries({ queryKey: inventoryQueryKeys.all }),
      ]);
    },
    onError: (error) => toast.error(extractErrorMessage(error) || 'Could not post the supplier debit note.'),
  });

  const records = notes.data?.data ?? [];
  const focusedReturn = records.find((record) => record.id === focusedReturnId);
  const orderedRecords = focusedReturn ? [focusedReturn, ...records.filter((record) => record !== focusedReturn)] : records;

  return (
    <section className="space-y-4">
      {!hideTopSwitcher && (
        <PageHeader title="Supplier Debit Notes" backUrl="/finance/expense" backLabel="Expenses & Payables" breadcrumbs={[{ label: 'Finance', href: '/finance' }]} />
      )}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <label className="flex items-center gap-2 text-sm">
          Status
          <Select
            className="rounded-md border bg-background px-3 py-2"
            value={status}
            onChange={(event) => {
              const value = event.target.value;
              if (value === 'ALL' || value === 'PENDING_FINANCE_REVIEW' || value === 'POSTED') {
                setStatus(value);
                setPage(1);
              }
            }}
          >
            <option value="ALL">All returns</option>
            <option value="PENDING_FINANCE_REVIEW">Awaiting Finance review</option>
            <option value="POSTED">Posted</option>
          </Select>
        </label>
        <Link to="/inventory/damaged-stock" className="text-sm font-medium text-primary">Damaged Stock</Link>
      </div>
      {notes.isPending && <p className="text-sm text-muted-foreground" role="status">Loading debit notes…</p>}
      {notes.isError && (
        <div className="flex items-center gap-3" role="alert">
          <p className="text-sm text-destructive">{extractErrorMessage(notes.error) || 'Could not load debit notes.'}</p>
          <Button variant="outline" onClick={() => void notes.refetch()}>Retry</Button>
        </div>
      )}
      {notes.data?.data.length === 0 && <FinanceEmptyState title="No matching supplier debit notes">Try another status to review supplier returns at a different stage.</FinanceEmptyState>}
      {orderedRecords.map((record) => {
        const note = record.debitNote;
        const settlement = settlements[record.id];
        const supplierCost = record.supplierCostAmount == null
          ? null
          : formatCurrency(Number(record.supplierCostAmount));
        const posted = record.financeStatus === 'POSTED';
        return (
          <article key={record.id} className={`space-y-3 rounded-lg border bg-card p-4 ${record.id === focusedReturnId ? 'border-primary' : ''}`}>
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <h3 className="font-semibold">{note?.noteNumber ?? record.returnNumber}</h3>
                <p className="text-sm text-muted-foreground">{record.supplier.name} · {record.product.sku} · {record.quantity} units · {formatDate(record.createdAt)}</p>
              </div>
              <div className="space-x-2">
                <Badge variant={record.financeStatus === 'POSTED' ? 'success' : 'warning'}>
                  {posted ? 'Posted' : note && supplierCost !== null ? 'Awaiting review' : 'Needs reconciliation'}
                </Badge>
                <span className="font-mono text-sm font-semibold">
                  {posted && note
                    ? `Posted credit ${formatCurrency(Number(note.amount))}`
                    : supplierCost !== null ? `Supplier cost ${supplierCost}` : 'Supplier cost unavailable'}
                </span>
              </div>
            </div>
            <p className="text-sm">{record.reason}</p>
            <p className="text-sm text-muted-foreground">
              Stock carrying value {formatCurrency(Number(record.totalEstimatedValue))}
            </p>
            <details className="text-sm">
              <summary className="cursor-pointer">Returned barcodes</summary>
              <ul className="mt-2 grid gap-1 sm:grid-cols-2 lg:grid-cols-3">
                {record.units.map((unit) => (
                  <li key={unit.barcode} className="font-mono text-xs">{unit.barcode} · {formatCurrency(Number(unit.estimatedUnitCost))}</li>
                ))}
              </ul>
            </details>
            {note?.journalEntryId && <p className="font-mono text-xs text-muted-foreground">Journal {note.journalEntry?.entryNumber ?? note.journalEntryId}</p>}
            {note && record.financeStatus === 'PENDING_FINANCE_REVIEW' && hasPermission('finance:voucher_approve') && (
              <div className="flex flex-wrap items-end gap-3">
                <label className="grid gap-1 text-sm">
                  Settlement
                  <Select
                    className="rounded-md border bg-background px-3 py-2"
                    value={settlement ?? ''}
                    onChange={(event) => {
                      const value = event.target.value;
                      if (value === 'PAYABLE_CREDIT' || value === 'SUPPLIER_CLAIM') {
                        setSettlements((previous) => ({ ...previous, [record.id]: value }));
                      }
                    }}
                  >
                    <option value="" disabled>Choose settlement</option>
                    <option value="PAYABLE_CREDIT">Reduce supplier payable</option>
                    <option value="SUPPLIER_CLAIM">Recognize supplier claim</option>
                  </Select>
                </label>
                <ConfirmButton
                  variant="success"
                  dialogVariant="success"
                  disabled={!settlement || supplierCost === null || post.isPending}
                  confirmTitle="Post supplier debit note?"
                  confirmMessage={`Post ${note.noteNumber} at the original supplier cost of ${supplierCost}?`}
                  onConfirm={async () => {
                    if (settlement && supplierCost !== null) await post.mutateAsync({ returnId: record.id, settlement });
                  }}
                >
                  Post debit note
                </ConfirmButton>
              </div>
            )}
          </article>
        );
      })}
      {notes.data && notes.data.meta.total > notes.data.meta.pageSize && (
        <PaginationControls currentPage={page} totalItems={notes.data.meta.total} pageSize={notes.data.meta.pageSize} onPageChange={setPage} label="returns" />
      )}
    </section>
  );
}
