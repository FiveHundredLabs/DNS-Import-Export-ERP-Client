import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  AlertTriangle,
  Barcode,
  CheckCircle2,
  ExternalLink,
  FileText,
  Package,
  RefreshCw,
  RotateCcw,
  Search,
  X,
} from 'lucide-react';
import { extractErrorMessage } from '../../api/client';
import { listSupplierReturnDebitNotes } from '../../api/finance/supplier-return-debit-notes/supplier-return-debit-notes.api';
import type { PendingSupplierReturn } from '../../api/inventory/inventory.types';
import { PageHeader } from '../../components/common/PageHeader';
import { PaginationControls } from '../../components/common/PaginationControls';
import { Badge } from '../../components/ui/badge';
import { Button } from '../../components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '../../components/ui/card';
import { Input } from '../../components/ui/input';
import { useAuth } from '../../hooks/useAuth';
import { CLICKABLE_ROW_CLASS, getClickableRowProps } from '../../utils/clickableRow';
import { formatCurrency, formatDate } from '../../utils/formatters';

type StatusFilter = 'ALL' | PendingSupplierReturn['financeStatus'];

export function SupplierReturnsPage() {
  const { currentUser } = useAuth();
  const [page, setPage] = useState(1);
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedReturn, setSelectedReturn] = useState<PendingSupplierReturn | null>(null);

  const canManageDamagedStock = ['STOCK_MANAGER', 'MANAGER', 'DIRECTOR'].includes(currentUser.role);
  const canOpenDebitNotes = ['FINANCE_MANAGER', 'FINANCE_OFFICER', 'MANAGER', 'DIRECTOR'].includes(currentUser.role);

  const returnsQuery = useQuery({
    queryKey: ['purchasing', 'damaged-supplier-returns', page, statusFilter],
    queryFn: ({ signal }) => listSupplierReturnDebitNotes(page, statusFilter, signal),
  });

  const allRecords = returnsQuery.data?.data ?? [];
  const meta = returnsQuery.data?.meta;
  const totalPages = Math.max(1, Math.ceil((meta?.total ?? 0) / Math.max(meta?.pageSize || 20, 1)));

  const filteredRecords = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return allRecords;
    return allRecords.filter((record) => {
      const haystacks = [
        record.returnNumber,
        record.supplier.name,
        record.product.name,
        record.product.sku,
        record.reason,
        record.debitNote?.noteNumber ?? '',
        record.debitNote?.journalEntry?.entryNumber ?? '',
        ...record.units.map((u) => u.barcode),
      ];
      return haystacks.some((value) => value.toLowerCase().includes(q));
    });
  }, [allRecords, searchQuery]);

  const pageSummary = useMemo(() => {
    let pendingCount = 0;
    let postedCount = 0;
    let totalUnits = 0;
    let totalEstimatedValue = 0;
    for (const record of filteredRecords) {
      if (record.financeStatus === 'POSTED') postedCount += 1;
      else pendingCount += 1;
      totalUnits += record.quantity;
      totalEstimatedValue += Number(record.totalEstimatedValue) || 0;
    }
    return { pendingCount, postedCount, totalUnits, totalEstimatedValue };
  }, [filteredRecords]);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Supplier Returns & RMA"
        subtitle="Damaged-stock supplier returns, returned unit barcodes, and linked Finance debit notes."
        breadcrumbs={[
          { label: 'Purchasing', href: '/purchasing/orders' },
          { label: 'Supplier Returns', href: '/purchasing/returns' },
        ]}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => void returnsQuery.refetch()}
              disabled={returnsQuery.isFetching}
            >
              <RefreshCw className={`mr-1.5 h-4 w-4 ${returnsQuery.isFetching ? 'animate-spin' : ''}`} />
              Refresh
            </Button>
            {canOpenDebitNotes && (
              <Link to="/finance/ap/debit-notes">
                <Button variant="outline" size="sm">
                  <FileText className="mr-1.5 h-4 w-4" />
                  Supplier Debit Notes
                </Button>
              </Link>
            )}
            {canManageDamagedStock && (
              <Link to="/inventory/damaged-stock">
                <Button size="sm">
                  <RotateCcw className="mr-1.5 h-4 w-4" />
                  Return from Damaged Stock
                </Button>
              </Link>
            )}
          </div>
        }
      />

      <div className="flex items-start gap-3 rounded-lg border border-blue-200 bg-blue-50/70 px-4 py-3 text-sm text-blue-900 dark:border-blue-900/50 dark:bg-blue-950/30 dark:text-blue-200">
        <Package className="mt-0.5 h-4 w-4 shrink-0" />
        <p>
          Supplier returns are managed exclusively through the{' '}
          <span className="font-semibold">Damaged Stock</span> workflow. Damaged items recorded during GRN
          inspection are dispatched to suppliers from Damaged Stock with full barcode tracking and Finance debit note
          review.
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
              Total Returns
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{meta?.total ?? allRecords.length}</div>
            <p className="text-xs text-muted-foreground">{pageSummary.totalUnits} units on current page</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
              Awaiting Finance Review
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="flex items-center gap-2 text-2xl font-bold text-amber-600 dark:text-amber-400">
              <AlertTriangle className="h-5 w-5" />
              {pageSummary.pendingCount}
            </div>
            <p className="text-xs text-muted-foreground">On current page</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
              Posted Debit Notes
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="flex items-center gap-2 text-2xl font-bold text-emerald-600 dark:text-emerald-400">
              <CheckCircle2 className="h-5 w-5" />
              {pageSummary.postedCount}
            </div>
            <p className="text-xs text-muted-foreground">On current page</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
              Page Stock Carrying Value
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{formatCurrency(pageSummary.totalEstimatedValue)}</div>
            <p className="text-xs text-muted-foreground">Quarantine carrying value</p>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardContent className="space-y-4 pt-6">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="relative flex-1 sm:max-w-md">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={searchQuery}
                onChange={(event) => setSearchQuery(event.target.value)}
                placeholder="Search return #, supplier, SKU, debit note, or barcode..."
                className="pl-9"
              />
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {([
                { value: 'ALL', label: 'All Statuses' },
                { value: 'PENDING_FINANCE_REVIEW', label: 'Awaiting Finance' },
                { value: 'POSTED', label: 'Posted' },
              ] as const).map((option) => (
                <Button
                  key={option.value}
                  size="sm"
                  variant={statusFilter === option.value ? 'default' : 'outline'}
                  onClick={() => {
                    setStatusFilter(option.value);
                    setPage(1);
                  }}
                >
                  {option.label}
                </Button>
              ))}
            </div>
          </div>

          {returnsQuery.isPending && (
            <div className="py-10 text-center text-sm text-muted-foreground" role="status">
              Loading damaged-stock supplier returns...
            </div>
          )}

          {returnsQuery.isError && (
            <div
              className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-destructive/30 bg-destructive/5 p-4"
              role="alert"
            >
              <p className="text-sm text-destructive">
                {extractErrorMessage(returnsQuery.error) || 'Failed to load supplier returns.'}
              </p>
              <Button variant="outline" size="sm" onClick={() => void returnsQuery.refetch()}>
                Retry
              </Button>
            </div>
          )}

          {!returnsQuery.isPending && !returnsQuery.isError && filteredRecords.length === 0 && (
            <div className="rounded-lg border border-dashed py-12 text-center">
              <RotateCcw className="mx-auto mb-3 h-8 w-8 text-muted-foreground/60" />
              <p className="font-medium">No supplier returns found</p>
              <p className="mt-1 text-sm text-muted-foreground">
                {searchQuery.trim()
                  ? 'Try clearing your search filter.'
                  : 'Returns dispatched from Damaged Stock will appear here with barcode and debit note details.'}
              </p>
            </div>
          )}

          {!returnsQuery.isPending && !returnsQuery.isError && filteredRecords.length > 0 && (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b bg-muted/40 text-xs uppercase tracking-wide text-muted-foreground">
                  <tr>
                    <th className="px-3 py-2.5">Return #</th>
                    <th className="px-3 py-2.5">Date</th>
                    <th className="px-3 py-2.5">Supplier</th>
                    <th className="px-3 py-2.5">Product</th>
                    <th className="px-3 py-2.5 text-right">Qty</th>
                    <th className="px-3 py-2.5">Debit Note</th>
                    <th className="px-3 py-2.5">Finance Status</th>
                    <th className="px-3 py-2.5 text-right">Stock Carrying Value</th>
                    <th className="px-3 py-2.5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {filteredRecords.map((record) => {
                    const amount = Number(record.totalEstimatedValue);
                    const isPosted = record.financeStatus === 'POSTED';
                    return (
                      <tr
                        key={record.id}
                        className={CLICKABLE_ROW_CLASS}
                        {...getClickableRowProps(() => setSelectedReturn(record))}
                      >
                        <td className="px-3 py-3 font-mono text-xs font-semibold">{record.returnNumber}</td>
                        <td className="px-3 py-3 whitespace-nowrap text-muted-foreground">
                          {formatDate(record.createdAt)}
                        </td>
                        <td className="px-3 py-3 font-medium">{record.supplier.name}</td>
                        <td className="px-3 py-3">
                          <div className="font-medium">{record.product.name}</div>
                          <div className="font-mono text-xs text-muted-foreground">{record.product.sku}</div>
                        </td>
                        <td className="px-3 py-3 text-right font-semibold">{record.quantity}</td>
                        <td className="px-3 py-3">
                          {record.debitNote ? (
                            <div>
                              <div className="font-mono text-xs font-medium">{record.debitNote.noteNumber}</div>
                              {record.debitNote.journalEntry?.entryNumber && (
                                <div className="font-mono text-[11px] text-muted-foreground">
                                  {record.debitNote.journalEntry.entryNumber}
                                </div>
                              )}
                            </div>
                          ) : (
                            <span className="text-xs text-muted-foreground">—</span>
                          )}
                        </td>
                        <td className="px-3 py-3">
                          <Badge variant={isPosted ? 'success' : 'warning'}>
                            {isPosted ? 'Posted' : 'Awaiting Finance'}
                          </Badge>
                        </td>
                        <td className="px-3 py-3 text-right font-mono font-medium">
                          {formatCurrency(amount)}
                        </td>
                        <td className="px-3 py-3 text-right" data-row-click-ignore="true" onClick={(e) => e.stopPropagation()}>
                          <Button variant="outline" size="sm" onClick={() => setSelectedReturn(record)}>
                            View Units
                          </Button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          {meta && meta.total > 0 && (
            <PaginationControls
              currentPage={page}
              totalItems={meta.total}
              pageSize={meta.pageSize || 20}
              onPageChange={setPage}
            />
          )}
        </CardContent>
      </Card>

      {selectedReturn && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-3 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="supplier-return-detail-title"
          onClick={() => setSelectedReturn(null)}
        >
          <div
            className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-slate-200/90 bg-white shadow-2xl"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain [scrollbar-width:thin] p-5 sm:p-6">
            <div className="flex items-start justify-between gap-4 border-b border-slate-100 pb-4">
              <div>
                <h2 id="supplier-return-detail-title" className="text-lg font-semibold text-slate-900">
                  {selectedReturn.returnNumber}
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  {selectedReturn.supplier.name} · {formatDate(selectedReturn.createdAt)} · Dispatched by{' '}
                  {selectedReturn.createdBy.fullName}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedReturn(null)}
                aria-label="Close"
                title="Close (Esc)"
                className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-slate-200/90 bg-white text-slate-600 shadow-2xs transition-colors hover:border-slate-300 hover:bg-slate-100 hover:text-slate-900 cursor-pointer"
              >
                <X className="h-4 w-4 stroke-[2.25]" />
              </button>
            </div>

            <div className="mt-4 space-y-4 text-sm">
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="rounded-lg border bg-muted/30 p-3">
                  <div className="text-xs text-muted-foreground">Product</div>
                  <div className="font-medium">{selectedReturn.product.name}</div>
                  <div className="font-mono text-xs text-muted-foreground">{selectedReturn.product.sku}</div>
                </div>
                <div className="rounded-lg border bg-muted/30 p-3">
                  <div className="text-xs text-muted-foreground">Finance Status & Debit Note</div>
                  <div className="mt-1 flex items-center gap-2">
                    <Badge variant={selectedReturn.financeStatus === 'POSTED' ? 'success' : 'warning'}>
                      {selectedReturn.financeStatus === 'POSTED' ? 'Posted' : 'Awaiting Finance Review'}
                    </Badge>
                    {selectedReturn.debitNote && (
                      <span className="font-mono text-xs">{selectedReturn.debitNote.noteNumber}</span>
                    )}
                  </div>
                  {selectedReturn.debitNote?.settlement && (
                    <div className="mt-1 text-xs text-muted-foreground">
                      Settlement: {selectedReturn.debitNote.settlement.replaceAll('_', ' ')}
                    </div>
                  )}
                  {selectedReturn.debitNote?.journalEntry?.entryNumber && (
                    <div className="mt-1 font-mono text-xs text-muted-foreground">
                      Journal: {selectedReturn.debitNote.journalEntry.entryNumber}
                    </div>
                  )}
                </div>
              </div>

              <div className="rounded-lg border p-3">
                <div className="text-xs font-medium text-muted-foreground">Return Reason</div>
                <p className="mt-1">{selectedReturn.reason}</p>
              </div>

              <div>
                <div className="mb-2 flex items-center gap-2 font-medium">
                  <Barcode className="h-4 w-4 text-muted-foreground" />
                  Returned Unit Barcodes ({selectedReturn.units.length})
                </div>
                <div className="overflow-x-auto rounded-lg border">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b bg-muted/40 uppercase tracking-wide text-muted-foreground">
                      <tr>
                        <th className="px-3 py-2">Barcode</th>
                        <th className="px-3 py-2 text-right">Estimated Unit Cost</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y">
                      {selectedReturn.units.map((unit) => (
                        <tr key={unit.barcode}>
                          <td className="px-3 py-2 font-mono">{unit.barcode}</td>
                          <td className="px-3 py-2 text-right font-mono">
                            {formatCurrency(Number(unit.estimatedUnitCost))}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 border-t pt-4">
                <div className="font-semibold">
                  Stock carrying value{' '}
                  <span className="font-mono">{formatCurrency(Number(selectedReturn.totalEstimatedValue))}</span>
                  {selectedReturn.debitNote && (
                    <p className="mt-1 text-sm font-normal">
                      {selectedReturn.financeStatus === 'POSTED' ? 'Posted supplier credit' : 'Original supplier cost'}{' '}
                      <span className="font-mono">
                        {selectedReturn.financeStatus === 'POSTED'
                          ? formatCurrency(Number(selectedReturn.debitNote.amount))
                          : selectedReturn.supplierCostAmount == null
                            ? 'Needs reconciliation'
                            : formatCurrency(Number(selectedReturn.supplierCostAmount))}
                      </span>
                    </p>
                  )}
                </div>
                <div className="flex items-center gap-2">
                  {canOpenDebitNotes && (
                    <Link to={`/finance/ap/debit-notes?returnId=${encodeURIComponent(selectedReturn.id)}`}>
                      <Button variant="outline" size="sm">
                        <ExternalLink className="mr-1.5 h-3.5 w-3.5" />
                        Open in Debit Notes
                      </Button>
                    </Link>
                  )}
                  <Button size="sm" onClick={() => setSelectedReturn(null)}>
                    Close
                  </Button>
                </div>
              </div>
            </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default SupplierReturnsPage;
