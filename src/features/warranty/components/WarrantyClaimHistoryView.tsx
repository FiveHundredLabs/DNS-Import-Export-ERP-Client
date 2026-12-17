import React, { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  useCancelWarrantyClaim,
  useReissueWarrantyClaim,
  useWarrantyClaimDetail,
  useWarrantyClaims,
} from '../../../api/warranty/warranty.hooks';
import type { WarrantyClaimRecord } from '../../../api/warranty/warranty.types';
import { apiPost, extractErrorMessage } from '../../../api/client';
import { useAuth } from '../../../hooks/useAuth';
import { useDebounce } from '../../../hooks/useDebounce';
import { BatchSwitchDialog } from '../../../components/inventory/BatchSwitchDialog';
import { Card } from '../../../components/ui/card';
import { Button } from '../../../components/ui/button';
import { Badge } from '../../../components/ui/badge';
import { formatDate, formatDateTime } from '../../../utils/formatters';
import { cn } from '../../../utils/cn';
import { toast } from 'sonner';
import { productsApi } from '../../../api/products/products.api';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '../../../components/ui/dialog';
import {
  Ban,
  ChevronLeft,
  ChevronRight,
  Clock,
  Copy,
  Eye,
  FileText,
  PackageCheck,
  RefreshCw,
  RotateCcw,
  Search,
  X,
} from 'lucide-react';

type IssuanceTab = 'ALL' | 'AWAITING_ISSUANCE' | 'ISSUED' | 'EXPIRED_OR_CANCELLED';

function getClaimStatusBadge(claim: WarrantyClaimRecord) {
  if (claim.status === 'REPLACED') {
    return <Badge variant="success">Replacement Issued (POS)</Badge>;
  }
  if (claim.status === 'APPROVED') {
    return <Badge variant="warning">Awaiting POS Issuance</Badge>;
  }
  if (claim.status === 'EXPIRED') {
    return <Badge variant="destructive">Code Expired (Stock Released)</Badge>;
  }
  if (claim.status === 'CANCELLED') {
    return <Badge variant="outline">Cancelled</Badge>;
  }
  return <Badge variant="destructive">{claim.status}</Badge>;
}

export function WarrantyClaimHistoryView() {
  const { role } = useAuth();
  const queryClient = useQueryClient();
  const isDirector = role === 'DIRECTOR';
  const canManageClaims = role === 'MANAGER' || role === 'SALES_MANAGER';

  const [page, setPage] = useState(1);
  const [issuanceFilter, setIssuanceTab] = useState<IssuanceTab>('ALL');
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebounce(search.trim(), 300);
  const [selectedClaimId, setSelectedClaimId] = useState<string>('');
  const [reissueClaim, setReissueClaim] = useState<WarrantyClaimRecord | null>(null);
  const [reissueBatchId, setReissueBatchId] = useState('');
  const [switchClaim, setSwitchClaim] = useState<WarrantyClaimRecord | null>(null);

  const { data, isLoading, isFetching, refetch } = useWarrantyClaims({
    page,
    limit: 20,
    issuanceFilter,
    search: debouncedSearch || undefined,
  });

  const { data: detail, isLoading: detailLoading } = useWarrantyClaimDetail(selectedClaimId);
  const cancelMutation = useCancelWarrantyClaim();
  const reissueMutation = useReissueWarrantyClaim();
  const reissueBatches = useQuery({
    queryKey: ['orderable-batches', reissueClaim?.replacementProductId],
    queryFn: ({ signal }) => productsApi.getOrderableBatches(reissueClaim!.replacementProductId!, signal),
    enabled: Boolean(reissueClaim?.replacementProductId),
  });

  const claims = data?.data ?? [];
  const meta = data?.meta ?? { page: 1, limit: 20, total: 0, totalPages: 1 };
  const kpi = data?.kpi ?? {
    totalClaims: 0,
    awaitingIssuance: 0,
    issued: 0,
    expired: 0,
    cancelled: 0,
  };

  const handleCancelClaim = async (claim: WarrantyClaimRecord) => {
    const reason = window.prompt(`Enter cancellation reason for ${claim.claimNumber}:`);
    if (!reason || reason.trim().length < 3) return;
    try {
      await cancelMutation.mutateAsync({ id: claim.id, reason: reason.trim() });
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Failed to cancel warranty claim.'));
    }
  };

  const handleReissueClaim = async (claim: WarrantyClaimRecord) => {
    setReissueBatchId('');
    setReissueClaim(claim);
  };

  const confirmReissue = async () => {
    if (!reissueClaim || !reissueBatchId) return;
    try {
      await reissueMutation.mutateAsync({ id: reissueClaim.id, replacementBatchId: reissueBatchId });
      setReissueClaim(null);
      setReissueBatchId('');
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Failed to reissue 14-day claim code.'));
    }
  };

  return (
    <div className="space-y-4">
      {/* KPI Summary Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <Card className="p-3 border-slate-200">
          <div className="text-[11px] text-slate-500">Total Claims</div>
          <div className="text-lg sm:text-xl font-bold text-slate-900 mt-0.5 tabular-nums">
            {kpi.totalClaims}
          </div>
        </Card>
        <Card className="p-3 border-amber-200 bg-amber-50/40">
          <div className="text-[11px] text-amber-800 font-medium">Awaiting POS Issuance</div>
          <div className="text-lg sm:text-xl font-bold text-amber-900 mt-0.5 tabular-nums">
            {kpi.awaitingIssuance}
          </div>
        </Card>
        <Card className="p-3 border-emerald-200 bg-emerald-50/40">
          <div className="text-[11px] text-emerald-700 font-medium">Issued via POS</div>
          <div className="text-lg sm:text-xl font-bold text-emerald-800 mt-0.5 tabular-nums">
            {kpi.issued}
          </div>
        </Card>
        <Card className="p-3 border-slate-200 bg-slate-50/70">
          <div className="text-[11px] text-slate-600 font-medium">Expired / Cancelled</div>
          <div className="text-lg sm:text-xl font-bold text-slate-800 mt-0.5 tabular-nums">
            {kpi.expired + kpi.cancelled}
          </div>
        </Card>
      </div>

      {/* Filters & Search */}
      <Card className="p-3 border-slate-200 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                { id: 'ALL', label: 'All Claims' },
                { id: 'AWAITING_ISSUANCE', label: 'Awaiting POS Issuance' },
                { id: 'ISSUED', label: 'Issued via POS' },
                { id: 'EXPIRED_OR_CANCELLED', label: 'Expired / Cancelled' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  setIssuanceTab(tab.id);
                  setPage(1);
                }}
                className={cn(
                  'px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer',
                  issuanceFilter === tab.id
                    ? 'bg-slate-900 text-white'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200',
                )}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => refetch()}
            disabled={isFetching}
            className="h-8 text-xs gap-1.5"
          >
            <RefreshCw className={cn('h-3.5 w-3.5', isFetching && 'animate-spin')} />
            Refresh
          </Button>
        </div>

        <div className="relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="Search by Claim Code (WRC-...), Claim #, Barcode, Invoice #, Customer, or End Customer..."
            className="w-full pl-9 pr-3 h-10 sm:h-9 text-sm rounded-lg border border-slate-300 bg-white focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary"
          />
        </div>
      </Card>

      {/* Claims List */}
      {isLoading ? (
        <Card className="p-8 text-center text-sm text-slate-500">Loading warranty claims...</Card>
      ) : claims.length === 0 ? (
        <Card className="p-8 text-center text-sm text-slate-500">
          No warranty claims match the selected filters.
        </Card>
      ) : (
        <div className="space-y-3">
          {claims.map((claim) => (
            <Card key={claim.id} className="p-4 border-slate-200 space-y-2.5">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="space-y-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-mono font-bold text-sm text-slate-900">
                      {claim.referenceCode}
                    </span>
                    <span className="font-mono text-xs text-slate-500">({claim.claimNumber})</span>
                    {getClaimStatusBadge(claim)}
                  </div>
                  <div className="text-xs text-slate-600 flex flex-wrap gap-x-3 gap-y-0.5">
                    <span>
                      Customer: <strong>{claim.customerName}</strong>
                    </span>
                    {claim.warrantyNote?.endCustomerName && (
                      <span>
                        End Customer: <strong>{claim.warrantyNote.endCustomerName}</strong>
                      </span>
                    )}
                    {claim.invoiceNumber && (
                      <span className="font-mono">Invoice: {claim.invoiceNumber}</span>
                    )}
                  </div>
                </div>

                <div className="text-right text-xs text-slate-500">
                  <div>Created: {formatDateTime(claim.createdAt)}</div>
                  {claim.status === 'REPLACED' && claim.issuedAt ? (
                    <div className="text-emerald-700 font-semibold">
                      Issued: {formatDateTime(claim.issuedAt)}
                    </div>
                  ) : claim.status === 'APPROVED' ? (
                    <div className="text-amber-700 font-medium">
                      Expires: {formatDate(claim.referenceCodeExpiresAt)}
                    </div>
                  ) : null}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 rounded-lg bg-slate-50 p-2.5 text-xs">
                <div>
                  <div className="text-[10.5px] font-semibold uppercase text-slate-500">
                    Defective Unit (Returned to Damaged Stock)
                  </div>
                  <div className="font-semibold text-slate-900">{claim.product?.name || '-'}</div>
                  <div className="font-mono text-[11px] text-slate-600">
                    Barcode: {claim.defectiveBarcode || '-'}
                  </div>
                </div>
                <div>
                  <div className="text-[10.5px] font-semibold uppercase text-slate-500">
                    Replacement Product &amp; Issuance
                  </div>
                  <div className="font-semibold text-slate-900">
                    {claim.replacementProduct?.name || claim.product?.name || '-'}
                  </div>
                  {claim.replacementBarcode ? (
                    <div className="font-mono text-[11px] text-emerald-700 font-bold">
                      Issued Barcode: {claim.replacementBarcode}
                      {claim.posReceiptNumber ? ` • POS Ref: ${claim.posReceiptNumber}` : ''}
                    </div>
                  ) : (
                    <div className="text-[11px] text-amber-700">
                      1 unit reserved — awaiting barcode scan at Showroom POS
                    </div>
                  )}
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-slate-100 text-xs">
                <div className="text-slate-500 flex flex-wrap gap-x-3">
                  <span>Created by: {claim.registeredBy?.fullName || '-'}</span>
                  {claim.salesRep?.fullName && <span>Sales Rep: {claim.salesRep.fullName}</span>}
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      navigator.clipboard?.writeText(claim.referenceCode);
                      toast.success(`Copied ${claim.referenceCode}`);
                    }}
                    className="h-8 text-xs gap-1"
                  >
                    <Copy className="h-3.5 w-3.5" /> Code
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => setSelectedClaimId(claim.id)}
                    className="h-8 text-xs gap-1"
                  >
                    <Eye className="h-3.5 w-3.5" /> Details
                  </Button>
                  {canManageClaims && !isDirector && claim.status === 'APPROVED' && (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={cancelMutation.isPending}
                      onClick={() => handleCancelClaim(claim)}
                      className="h-8 text-xs gap-1 text-red-700 border-red-200 hover:bg-red-50"
                    >
                      <Ban className="h-3.5 w-3.5" /> Cancel
                    </Button>
                  )}
                  {canManageClaims && claim.status === 'APPROVED' && claim.isStockReserved &&
                    claim.replacementBatchId && claim.replacementProductId &&
                    new Date(claim.referenceCodeExpiresAt).getTime() > Date.now() && (
                      <Button type="button" size="sm" variant="outline" onClick={() => setSwitchClaim(claim)}>
                        Switch batch
                      </Button>
                    )}
                  {canManageClaims && !isDirector && claim.status === 'EXPIRED' && (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={reissueMutation.isPending}
                      onClick={() => handleReissueClaim(claim)}
                      className="h-8 text-xs gap-1 text-primary border-primary/30 hover:bg-primary/5"
                    >
                      <RotateCcw className="h-3.5 w-3.5" /> Reissue Code
                    </Button>
                  )}
                </div>
              </div>
            </Card>
          ))}
        </div>
      )}

      {/* Pagination */}
      {meta.totalPages > 1 && (
        <div className="flex items-center justify-between text-xs text-slate-600">
          <span>
            Page {meta.page} of {meta.totalPages} ({meta.total} claims)
          </span>
          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={meta.page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
            >
              <ChevronLeft className="h-4 w-4" /> Prev
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={meta.page >= meta.totalPages}
              onClick={() => setPage((p) => p + 1)}
            >
              Next <ChevronRight className="h-4 w-4" />
            </Button>
          </div>
        </div>
      )}

      {/* Claim Detail Modal */}
      {selectedClaimId && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-3">
          <Card className="w-full max-w-2xl max-h-[85vh] overflow-y-auto p-4 sm:p-5 bg-white space-y-4">
            <div className="flex items-center justify-between border-b border-slate-200 pb-2.5">
              <div className="flex items-center gap-2">
                <PackageCheck className="h-4 w-4 text-primary" />
                <h3 className="text-sm font-bold text-slate-900">
                  Warranty Claim Audit &amp; Lineage
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setSelectedClaimId('')}
                className="p-1 rounded-md text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {detailLoading || !detail ? (
              <div className="py-8 text-center text-xs text-slate-500">Loading claim details...</div>
            ) : (
              <div className="space-y-3 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="font-mono font-bold text-base text-slate-900">
                      {detail.referenceCode} ({detail.claimNumber})
                    </div>
                    <div className="text-slate-500">
                      Original Invoice: {detail.invoiceNumber || '-'} • Warranty Note:{' '}
                      {detail.warrantyNoteNumber || '-'}
                    </div>
                  </div>
                  {getClaimStatusBadge(detail)}
                </div>

                <div className="rounded-lg bg-slate-50 p-3 border border-slate-200 space-y-1">
                  <div>
                    <strong>Complaint:</strong> {detail.complaintReason}
                  </div>
                  {detail.issuedAt && (
                    <div>
                      <strong>POS Issuance:</strong> {formatDateTime(detail.issuedAt)} • Terminal:{' '}
                      {detail.posTerminalId || '-'} • Receipt: {detail.posReceiptNumber || '-'} •
                      Cashier: {detail.issuedByCashierName || '-'}
                    </div>
                  )}
                  {detail.cancellationReason && (
                    <div className="text-red-700">
                      <strong>Cancellation Reason:</strong> {detail.cancellationReason}
                    </div>
                  )}
                </div>

                {detail.stockMovements && detail.stockMovements.length > 0 && (
                  <div className="space-y-1.5">
                    <div className="font-bold text-slate-700 flex items-center gap-1">
                      <Clock className="h-3.5 w-3.5" /> Stock Movements
                    </div>
                    <div className="rounded-lg border border-slate-200 divide-y divide-slate-100">
                      {detail.stockMovements.map((m) => (
                        <div key={m.id} className="px-3 py-2 flex justify-between gap-2">
                          <div>
                            <Badge variant="outline" className="text-[10px] mr-1.5">
                              {m.movementType}
                            </Badge>
                            <span>{m.reason}</span>
                          </div>
                          <span className="text-slate-400 shrink-0">
                            {formatDateTime(m.createdAt)}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {detail.claimChain && detail.claimChain.length > 1 && (
                  <div className="space-y-1.5">
                    <div className="font-bold text-slate-700 flex items-center gap-1">
                      <FileText className="h-3.5 w-3.5" /> Replacement Lineage Chain
                    </div>
                    <div className="rounded-lg border border-slate-200 divide-y divide-slate-100">
                      {detail.claimChain.map((c) => (
                        <div key={c.id} className="px-3 py-2 flex justify-between gap-2">
                          <span className="font-mono">
                            {c.claimNumber} ({c.referenceCode}): {c.defectiveBarcode} →{' '}
                            {c.replacementBarcode || 'Pending POS'}
                          </span>
                          <Badge variant="outline" className="text-[10px]">
                            {c.status}
                          </Badge>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}
          </Card>
        </div>
      )}
      {switchClaim?.replacementBatchId && switchClaim.replacementProductId && (
        <BatchSwitchDialog
          fromBatchId={switchClaim.replacementBatchId}
          productId={switchClaim.replacementProductId}
          maxQuantity={1}
          description={`Reserve a replacement from another batch for ${switchClaim.claimNumber}. The claim keeps its current reference code.`}
          onClose={() => setSwitchClaim(null)}
          onSwitch={async ({ toBatchId, reason }) => {
            await apiPost(`/warranty/claims/${switchClaim.id}/switch-batch`, {
              fromBatchId: switchClaim.replacementBatchId, toBatchId, reason,
            });
            void queryClient.invalidateQueries({ queryKey: ['warranty'] });
            void queryClient.invalidateQueries({ queryKey: ['batch-switch-choices'] });
            void queryClient.invalidateQueries({ queryKey: ['orderable-batches'] });
            toast.success('Warranty reservation switched.');
          }}
        />
      )}
      <Dialog open={Boolean(reissueClaim)} onOpenChange={(open) => { if (!open) { setReissueClaim(null); setReissueBatchId(''); } }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Reissue warranty claim code</DialogTitle>
            <DialogDescription>Select the eligible batch from which the replacement unit will be reserved again.</DialogDescription>
          </DialogHeader>
          <div className="space-y-2">
            <p className="text-sm font-medium text-slate-700">{reissueClaim?.replacementProduct?.name ?? 'Replacement product'}</p>
            <select value={reissueBatchId} onChange={(event) => setReissueBatchId(event.target.value)} disabled={reissueBatches.isPending} className="h-10 w-full rounded-md border border-slate-300 bg-white px-3 text-sm">
              <option value="">{reissueBatches.isPending ? 'Loading eligible batches…' : 'Select active batch'}</option>
              {reissueBatches.data?.batches.filter((batch) => batch.availableQuantity > 0).map((batch) => <option key={batch.id} value={batch.id}>{batch.batchNumber} · {batch.availableQuantity} available</option>)}
            </select>
            {reissueBatches.isError && <p className="text-sm text-rose-700">Eligible replacement batches could not be loaded. Retry after restoring connectivity.</p>}
            {reissueBatches.data && reissueBatches.data.batches.every((batch) => batch.availableQuantity <= 0) && <p className="text-sm text-amber-700">No active batch has free stock for this replacement product.</p>}
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setReissueClaim(null)}>Cancel</Button>
            <Button type="button" disabled={!reissueBatchId || reissueMutation.isPending} onClick={() => void confirmReissue()}>{reissueMutation.isPending ? 'Reserving…' : 'Reserve and reissue'}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
