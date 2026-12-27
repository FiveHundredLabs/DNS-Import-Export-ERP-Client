import React, { useState, useMemo } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Card, CardHeader, CardTitle, CardContent } from '../../../components/ui/card';
import { Table, TableHeader, TableBody, TableHead, TableRow, TableCell } from '../../../components/ui/table';
import { Badge } from '../../../components/ui/badge';
import { Button } from '../../../components/ui/button';
import { Input } from '../../../components/ui/input';
import { PageHeader } from '../../../components/common/PageHeader';
import { TableLoadingSkeleton } from '../../../components/common/LoadingSkeleton';
import { useGrns, useSafeQueryClient } from '../../../api/grns/grns.hooks';
import { deliveryNoteQueryKeys, useDeliveryNotes } from '../../../api/delivery-notes/delivery-notes.hooks';
import type { DeliveryNoteApi } from '../../../api/delivery-notes/delivery-notes.types';
import { extractErrorMessage } from '../../../api/client';
import { useAuth } from '../../../hooks/useAuth';
import { formatDate, formatCurrency } from '../../../utils/formatters';
import { cn } from '../../../utils/cn';
import {
  Warehouse,
  Truck,
  CheckCircle2,
  AlertTriangle,
  Search,
  ShieldCheck,
  Clock,
  RefreshCw,
  ExternalLink,
} from 'lucide-react';

const REJECTION_DN_STATUSES = [
  'REJECTION_PENDING_APPROVAL',
  'REJECTION_APPROVED',
  'REJECTION_DECLINED',
  'PARTIALLY_REJECTED',
  'REJECTED',
].join(',');

function isApprovedRejectionStatus(status: DeliveryNoteApi['status']): boolean {
  return status === 'REJECTION_APPROVED' || status === 'PARTIALLY_REJECTED' || status === 'REJECTED';
}

function getDnCustomerName(dn: DeliveryNoteApi): string {
  return dn.order?.customer?.companyName || dn.order?.orderNumber || 'Customer';
}

function getDnDriverDisplay(dn: DeliveryNoteApi): string {
  const parts = [dn.deliveryPerson?.trim(), dn.vehicleNumber?.trim() ? `(${dn.vehicleNumber.trim()})` : ''].filter(Boolean);
  return parts.join(' ') || 'Unassigned';
}

function getDnCounts(dn: DeliveryNoteApi) {
  const total = dn.unitCounts?.total ?? dn._count?.deliveryNoteUnits ?? 0;
  const accepted = dn.unitCounts?.delivered ?? 0;
  const rejected = dn.unitCounts?.rejected ?? 0;
  return { total, accepted, rejected };
}

function getRoleHubLabel(role: string | null | undefined): string {
  if (role === 'DIRECTOR') return 'Director';
  if (role === 'MANAGER') return 'Manager';
  return 'Stock Manager';
}

export const StockManagerApprovalHub: React.FC = () => {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { role } = useAuth();
  const queryClient = useSafeQueryClient();

  const activeTabParam = searchParams.get('tab') as 'grn' | 'delivery-notes' | 'replacements' | 'history' | null;
  const [activeTab, setActiveTab] = useState<'grn' | 'delivery-notes' | 'replacements' | 'history'>(
    activeTabParam || 'grn'
  );

  // Filters & Search
  const [searchQuery, setSearchQuery] = useState('');
  const [grnStatusFilter, setGrnStatusFilter] = useState<'PENDING' | 'AUTHORIZED' | 'REJECTED' | 'ALL'>('PENDING');
  const [dnStatusFilter, setDnStatusFilter] = useState<'ALL' | 'PENDING' | 'APPROVED' | 'DECLINED'>('ALL');

  // Real backend PostgreSQL queries
  const grnsQuery = useGrns({ limit: 100 });
  const deliveryNotesQuery = useDeliveryNotes({
    statuses: REJECTION_DN_STATUSES,
    limit: 100,
  });

  const grns = grnsQuery.data?.data ?? [];
  const deliveryNotes = deliveryNotesQuery.data?.data ?? [];

  const isRefreshing = grnsQuery.isFetching || deliveryNotesQuery.isFetching;

  const handleRefresh = () => {
    void grnsQuery.refetch();
    void deliveryNotesQuery.refetch();
    void queryClient.invalidateQueries({ queryKey: deliveryNoteQueryKeys.lists() });
  };

  const handleTabChange = (tab: 'grn' | 'delivery-notes' | 'replacements' | 'history') => {
    setActiveTab(tab);
    setSearchParams({ tab });
  };

  // Stage 1: GRNs Pending Stock Manager Approval
  const stage1PendingGrns = useMemo(() => {
    return grns.filter((g) => {
      const isPending = g.status === 'PENDING_STOCK_MANAGER_APPROVAL';
      if (!isPending) return false;

      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase().trim();
        const matchesRef = g.grnNumber.toLowerCase().includes(q);
        const matchesSup = g.supplierName.toLowerCase().includes(q);
        const matchesPo = (g.purchaseOrderNumber || g.poNumber || '').toLowerCase().includes(q);
        const matchesWh = (g.warehouseId || '').toLowerCase().includes(q);
        const matchesBy = (g.receivedByName || '').toLowerCase().includes(q);
        if (!matchesRef && !matchesSup && !matchesPo && !matchesWh && !matchesBy) return false;
      }
      return true;
    });
  }, [grns, searchQuery]);

  // Stage 2: GRNs Pending Finance Manager Approval (Stock Manager verified, awaiting Finance landed costing)
  const stage2PendingFinanceGrns = useMemo(() => {
    return grns.filter((g) => {
      const isStage2 = g.status === 'SUBMITTED';
      if (!isStage2) return false;

      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase().trim();
        const matchesRef = g.grnNumber.toLowerCase().includes(q);
        const matchesSup = g.supplierName.toLowerCase().includes(q);
        const matchesPo = (g.purchaseOrderNumber || g.poNumber || '').toLowerCase().includes(q);
        const matchesWh = (g.warehouseId || '').toLowerCase().includes(q);
        const matchesBy = (g.receivedByName || g.verifiedByName || '').toLowerCase().includes(q);
        if (!matchesRef && !matchesSup && !matchesPo && !matchesWh && !matchesBy) return false;
      }
      return true;
    });
  }, [grns, searchQuery]);

  // Table GRNs when a non-pending filter is selected
  const tableFilteredGrns = useMemo(() => {
    return grns.filter((g) => {
      if (grnStatusFilter === 'AUTHORIZED') {
        const isAuth = g.status === 'APPROVED' || g.status === 'COSTED' || g.status === 'PRICED';
        if (!isAuth) return false;
      } else if (grnStatusFilter === 'REJECTED') {
        const isRej = g.status === 'STOCK_MANAGER_REJECTED' || g.status === 'REJECTED';
        if (!isRej) return false;
      }

      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase().trim();
        const matchesRef = g.grnNumber.toLowerCase().includes(q);
        const matchesSup = g.supplierName.toLowerCase().includes(q);
        const matchesPo = (g.purchaseOrderNumber || g.poNumber || '').toLowerCase().includes(q);
        const matchesWh = (g.warehouseId || '').toLowerCase().includes(q);
        const matchesBy = (g.receivedByName || g.verifiedByName || g.approvedByName || '').toLowerCase().includes(q);
        if (!matchesRef && !matchesSup && !matchesPo && !matchesWh && !matchesBy) return false;
      }
      return true;
    });
  }, [grns, grnStatusFilter, searchQuery]);

  // Pending counts
  const pendingGRNCount = useMemo(
    () => grns.filter((g) => g.status === 'PENDING_STOCK_MANAGER_APPROVAL').length,
    [grns]
  );
  const pendingRejectionCount = useMemo(
    () => deliveryNotes.filter((d) => d.status === 'REJECTION_PENDING_APPROVAL').length,
    [deliveryNotes]
  );

  // Pending and Rejected Delivery Notes list (live backend data)
  const pendingAndRejectedDns = useMemo(() => {
    return deliveryNotes.filter((d) => {
      const counts = getDnCounts(d);
      const isRejectionRelevant =
        d.status === 'REJECTION_PENDING_APPROVAL' ||
        d.status === 'REJECTION_APPROVED' ||
        d.status === 'REJECTION_DECLINED' ||
        d.status === 'PARTIALLY_REJECTED' ||
        d.status === 'REJECTED' ||
        counts.rejected > 0;
      if (!isRejectionRelevant) return false;

      if (dnStatusFilter !== 'ALL') {
        if (dnStatusFilter === 'PENDING' && d.status !== 'REJECTION_PENDING_APPROVAL') return false;
        if (dnStatusFilter === 'APPROVED' && !isApprovedRejectionStatus(d.status)) return false;
        if (dnStatusFilter === 'DECLINED' && d.status !== 'REJECTION_DECLINED') return false;
      }

      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase().trim();
        const matchesDn = d.deliveryNoteNumber.toLowerCase().includes(q);
        const matchesCust = getDnCustomerName(d).toLowerCase().includes(q);
        const matchesOrder = (d.order?.orderNumber || '').toLowerCase().includes(q);
        const matchesDriver = getDnDriverDisplay(d).toLowerCase().includes(q);
        if (!matchesDn && !matchesCust && !matchesOrder && !matchesDriver) return false;
      }
      return true;
    });
  }, [deliveryNotes, searchQuery, dnStatusFilter]);

  // Verification audit log entries built strictly from real backend GRNs & Delivery Notes
  const grnHistoryEntries = useMemo(() => {
    return grns.filter(
      (g) =>
        Boolean(g.verifiedById || g.verifiedByName || g.approvedById || g.approvedByName) ||
        g.status === 'STOCK_MANAGER_REJECTED' ||
        g.status === 'REJECTED'
    );
  }, [grns]);

  const dnHistoryEntries = useMemo(() => {
    return deliveryNotes.filter(
      (d) =>
        Boolean(d.rejectionReviewedAt || d.rejectionReviewedBy || d.rejectionReviewer) ||
        isApprovedRejectionStatus(d.status) ||
        d.status === 'REJECTION_DECLINED'
    );
  }, [deliveryNotes]);

  return (
    <div className="space-y-5 pb-12">
      {/* Page Header */}
      <PageHeader
        title="Stock Manager Verification & Approvals Hub"
        subtitle="Independent physical stock verification for inbound goods receipts (prior to Finance landed costing) and customer delivery note rejections."
        badge={
          <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-amber-500/10 text-amber-800 border border-amber-300 text-xs font-semibold select-none">
            <ShieldCheck className="h-3.5 w-3.5 text-amber-700" />
            <span>Stock Approvals &amp; Verification Hub &bull; {getRoleHubLabel(role)}</span>
          </div>
        }
        actions={
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={handleRefresh}
              disabled={isRefreshing}
              className="gap-1.5 text-xs bg-white hover:bg-slate-50 text-slate-700 shadow-2xs"
            >
              <RefreshCw className={cn('h-3.5 w-3.5', isRefreshing && 'animate-spin')} />
              <span>Refresh Queues</span>
            </Button>
          </div>
        }
      />

      {/* Main Approval Category Tabs */}
      <div className="flex flex-wrap border-b border-slate-200 gap-4">
        <button
          type="button"
          onClick={() => handleTabChange('grn')}
          className={cn(
            'flex items-center gap-2 pb-3 text-xs font-bold transition-colors relative border-b-2',
            activeTab === 'grn'
              ? 'border-primary text-primary'
              : 'border-transparent text-slate-500 hover:text-slate-900'
          )}
        >
          <Warehouse className="h-4 w-4" />
          <span>Inbound Goods Receipts (GRN)</span>
          {pendingGRNCount > 0 ? (
            <Badge className="bg-amber-100 text-amber-800 border-amber-300 text-[10px] px-1.5 py-0 font-bold animate-pulse">
              {pendingGRNCount} Pending
            </Badge>
          ) : (
            <Badge variant="secondary" className="text-[10px] px-1.5 py-0">
              0
            </Badge>
          )}
        </button>

        <button
          type="button"
          onClick={() => handleTabChange('delivery-notes')}
          className={cn(
            'flex items-center gap-2 pb-3 text-xs font-bold transition-colors relative border-b-2',
            activeTab === 'delivery-notes'
              ? 'border-primary text-primary'
              : 'border-transparent text-slate-500 hover:text-slate-900'
          )}
        >
          <Truck className="h-4 w-4" />
          <span>Delivery Note Customer Rejections</span>
          {pendingRejectionCount > 0 ? (
            <Badge className="bg-rose-100 text-rose-800 border-rose-300 text-[10px] px-1.5 py-0 font-bold animate-pulse">
              {pendingRejectionCount} Awaiting
            </Badge>
          ) : (
            <Badge variant="secondary" className="text-[10px] px-1.5 py-0">
              0
            </Badge>
          )}
        </button>

        <button
          type="button"
          className={cn(
            'border-b-2 pb-3 text-xs font-bold transition-colors',
            activeTab === 'replacements'
              ? 'border-primary text-primary'
              : 'border-transparent text-slate-500 hover:text-slate-900'
          )}
          onClick={() => handleTabChange('replacements')}
        >
          Pending replacements
        </button>

        <button
          type="button"
          onClick={() => handleTabChange('history')}
          className={cn(
            'flex items-center gap-2 pb-3 text-xs font-bold transition-colors relative border-b-2',
            activeTab === 'history'
              ? 'border-primary text-primary'
              : 'border-transparent text-slate-500 hover:text-slate-900'
          )}
        >
          <Clock className="h-4 w-4" />
          <span>Verification Audit Log &amp; History</span>
        </button>
      </div>

      {/* ═══════════════════════════════════════════════════════════════════════ */}
      {/* TAB 3: PENDING REPLACEMENTS (LIVE BACKEND)                             */}
      {/* ═══════════════════════════════════════════════════════════════════════ */}
      {activeTab === 'replacements' && <PendingReplacements />}

      {/* ═══════════════════════════════════════════════════════════════════════ */}
      {/* TAB 1: GRN PHYSICAL INTAKE VERIFICATIONS (TWO-STAGE APPROVAL WORKFLOW)  */}
      {/* ═══════════════════════════════════════════════════════════════════════ */}
      {activeTab === 'grn' && (
        <div className="space-y-4">
          {/* SEARCH & STATUS FILTER TOOLBAR */}
          <Card className="border-slate-200 shadow-2xs bg-white">
            <CardContent className="p-3">
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
                <div className="relative flex-1">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400" />
                  <Input
                    placeholder="Search by GRN #, supplier name, PO #, or receiver..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="pl-9 h-8 text-xs bg-slate-50/50 border-slate-200 focus-visible:bg-white"
                  />
                </div>

                <div className="flex items-center gap-1.5 overflow-x-auto pb-1 sm:pb-0 shrink-0">
                  <Button
                    variant={grnStatusFilter === 'PENDING' ? 'default' : 'outline'}
                    size="sm"
                    onClick={() => setGrnStatusFilter('PENDING')}
                    className="h-7 text-xs font-semibold whitespace-nowrap"
                  >
                    Active Queues (Pending SM &amp; Finance)
                  </Button>
                  <Button
                    variant={grnStatusFilter === 'AUTHORIZED' ? 'default' : 'outline'}
                    size="sm"
                    onClick={() => setGrnStatusFilter('AUTHORIZED')}
                    className="h-7 text-xs font-semibold whitespace-nowrap"
                  >
                    Authorized / Costed
                  </Button>
                  <Button
                    variant={grnStatusFilter === 'REJECTED' ? 'default' : 'outline'}
                    size="sm"
                    onClick={() => setGrnStatusFilter('REJECTED')}
                    className="h-7 text-xs font-semibold whitespace-nowrap"
                  >
                    Rejected
                  </Button>
                  <Button
                    variant={grnStatusFilter === 'ALL' ? 'default' : 'outline'}
                    size="sm"
                    onClick={() => setGrnStatusFilter('ALL')}
                    className="h-7 text-xs font-semibold whitespace-nowrap"
                  >
                    All Requests
                  </Button>
                </div>
              </div>
            </CardContent>
          </Card>

          {grnsQuery.isPending ? (
            <TableLoadingSkeleton />
          ) : grnsQuery.isError ? (
            <Card className="p-8 text-center border-rose-200 bg-rose-50/30">
              <AlertTriangle className="h-8 w-8 text-rose-500 mx-auto mb-2" />
              <h3 className="text-sm font-bold text-slate-900">Unable to load GRN approval queues</h3>
              <p className="text-xs text-slate-600 mt-1" role="alert">
                {extractErrorMessage(grnsQuery.error, 'Could not retrieve goods receipt records from the server.')}
              </p>
              <Button size="sm" variant="outline" onClick={() => void grnsQuery.refetch()} className="mt-3">
                Retry
              </Button>
            </Card>
          ) : grnStatusFilter === 'PENDING' ? (
            /* TWO SECTIONS FOR STOCK MANAGER:
               1. GRNs Pending Stock Manager Approval
               2. GRNs Pending Finance Manager Approval */
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-stretch">
              {/* SECTION 1: GRNs Pending Stock Manager Approval */}
              <Card className="border-slate-200 shadow-2xs bg-white flex flex-col h-full">
                <CardHeader className="bg-amber-50/70 border-b border-amber-200/70 px-4 py-3 shrink-0">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <Warehouse className="h-4 w-4 text-amber-600" />
                      <CardTitle className="text-sm font-bold text-slate-900">
                        GRNs Pending Stock Manager Approval
                      </CardTitle>
                    </div>
                    <Badge variant="outline" className="bg-amber-100 text-amber-800 border-amber-300 font-mono text-xs font-bold">
                      {stage1PendingGrns.length} Awaiting SM
                    </Badge>
                  </div>
                  <p className="text-2xs text-slate-500 mt-0.5">
                    Stage 1: Inbound goods receipts submitted by Stock Keepers awaiting Stock Manager physical verification.
                  </p>
                </CardHeader>
                <CardContent className="p-3 space-y-2.5 flex-1 flex flex-col justify-start">
                  {stage1PendingGrns.length === 0 ? (
                    <div className="flex-1 flex flex-col items-center justify-center py-8 text-center text-slate-400 text-xs min-h-[160px]">
                      <CheckCircle2 className="h-6 w-6 text-emerald-400 mx-auto mb-1 opacity-70" />
                      <p className="font-semibold text-slate-600">No GRNs Pending Stock Manager Approval</p>
                      <p className="text-2xs">All inbound receipts have been verified or no receipts are currently in Stage 1.</p>
                    </div>
                  ) : (
                    stage1PendingGrns.map((g) => {
                      const totalDamaged = (g.items || []).reduce((sum, item) => sum + (item.damagedQuantity || 0), 0);
                      const totalReceived = (g.items || []).reduce((sum, item) => sum + (item.receivedQuantity || 0), 0);
                      return (
                        <div
                          key={g.id}
                          onClick={() => navigate(`/inventory/grn/${g.id}`, { state: { from: '/inventory/approvals' } })}
                          className="p-3 rounded-xl border border-slate-200 bg-white hover:border-amber-400 hover:bg-amber-50/40 text-xs cursor-pointer transition-all space-y-2 shadow-2xs group"
                        >
                          <div className="flex items-start justify-between gap-3">
                            <div className="space-y-1 min-w-0 flex-1">
                              <div className="flex items-center gap-2 flex-wrap">
                                <span className="font-mono font-bold text-slate-900 text-xs group-hover:text-amber-800">
                                  {g.grnNumber}
                                </span>
                                <Badge variant="outline" className="bg-amber-100 text-amber-800 border-amber-300 text-2xs font-semibold">
                                  Pending SM Approval
                                </Badge>
                                {totalDamaged > 0 && (
                                  <Badge variant="outline" className="bg-rose-100 text-rose-800 border-rose-300 text-2xs font-bold">
                                    {totalDamaged} Damaged
                                  </Badge>
                                )}
                              </div>
                              <div className="text-2xs text-slate-600 truncate">
                                <span className="text-slate-400">Supplier:</span>{' '}
                                <span className="font-semibold text-slate-700">{g.supplierName}</span>
                              </div>
                              <div className="text-2xs text-slate-500 flex items-center gap-2">
                                <span><span className="text-slate-400">PO:</span> {g.purchaseOrderNumber || g.poNumber || 'N/A'}</span>
                              </div>
                              <div className="text-2xs text-slate-500">
                                <span className="text-slate-400">Received By:</span> {g.receivedByName || 'Stock Keeper'}
                              </div>
                            </div>

                            <div className="text-right shrink-0">
                              <div className="font-mono font-bold text-slate-900 text-xs">
                                {formatCurrency(g.totalValue || 0)}
                              </div>
                              <div className="text-2xs text-slate-400 mt-1">
                                {formatDate(g.receivedDate || g.createdAt || '')}
                              </div>
                              <div className="text-2xs text-slate-500 font-mono mt-0.5">
                                {g.items?.length || 0} lines &bull; {totalReceived} units
                              </div>
                            </div>
                          </div>

                          <div className="pt-2 border-t border-slate-100 flex items-center justify-between">
                            <span className="text-2xs text-slate-500">Stage 1: Physical Verification</span>
                            <Button
                              size="sm"
                              onClick={(e) => {
                                e.stopPropagation();
                                navigate(`/inventory/grn/${g.id}`, { state: { from: '/inventory/approvals' } });
                              }}
                              className="h-6 text-2xs font-semibold gap-1 bg-amber-600 hover:bg-amber-700 text-white shadow-2xs"
                            >
                              <span>Inspect &amp; Verify</span>
                              <ExternalLink className="h-2.5 w-2.5" />
                            </Button>
                          </div>
                        </div>
                      );
                    })
                  )}
                </CardContent>
              </Card>

              {/* SECTION 2: GRNs Pending Finance Manager Approval */}
              <Card className="border-slate-200 shadow-2xs bg-white flex flex-col h-full">
                <CardHeader className="bg-blue-50/70 border-b border-blue-200/70 px-4 py-3 shrink-0">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <ShieldCheck className="h-4 w-4 text-blue-600" />
                      <CardTitle className="text-sm font-bold text-slate-900">
                        GRNs Pending Finance Manager Approval
                      </CardTitle>
                    </div>
                    <Badge variant="outline" className="bg-blue-100 text-blue-800 border-blue-300 font-mono text-xs font-bold">
                      {stage2PendingFinanceGrns.length} Awaiting Finance
                    </Badge>
                  </div>
                  <p className="text-2xs text-slate-500 mt-0.5">
                    Stage 2: Stock-verified GRNs awaiting Finance landed costing and inventory posting.
                  </p>
                </CardHeader>
                <CardContent className="p-3 space-y-2.5 flex-1 flex flex-col justify-start">
                  {stage2PendingFinanceGrns.length === 0 ? (
                    <div className="flex-1 flex flex-col items-center justify-center py-8 text-center text-slate-400 text-xs min-h-[160px]">
                      <Clock className="h-6 w-6 text-slate-300 mx-auto mb-1 opacity-70" />
                      <p className="font-semibold text-slate-600">No GRNs Pending Finance Approval</p>
                      <p className="text-2xs">No verified inbound receipts are currently awaiting Finance landed costing.</p>
                    </div>
                  ) : (
                    stage2PendingFinanceGrns.map((g) => {
                      const totalDamaged = (g.items || []).reduce((sum, item) => sum + (item.damagedQuantity || 0), 0);
                      const totalReceived = (g.items || []).reduce((sum, item) => sum + (item.receivedQuantity || 0), 0);
                      return (
                        <div
                          key={g.id}
                          onClick={() => navigate(`/inventory/grn/${g.id}`, { state: { from: '/inventory/approvals' } })}
                          className="p-3 rounded-xl border border-slate-200 bg-white hover:border-blue-400 hover:bg-blue-50/40 text-xs cursor-pointer transition-all space-y-2 shadow-2xs group"
                        >
                          <div className="flex items-start justify-between gap-3">
                            <div className="space-y-1 min-w-0 flex-1">
                              <div className="flex items-center gap-2 flex-wrap">
                                <span className="font-mono font-bold text-slate-900 text-xs group-hover:text-blue-800">
                                  {g.grnNumber}
                                </span>
                                <Badge variant="outline" className="bg-blue-100 text-blue-800 border-blue-300 text-2xs font-semibold">
                                  Awaiting Finance
                                </Badge>
                                {totalDamaged > 0 && (
                                  <Badge variant="outline" className="bg-rose-100 text-rose-800 border-rose-300 text-2xs font-bold">
                                    {totalDamaged} Damaged
                                  </Badge>
                                )}
                              </div>
                              <div className="text-2xs text-slate-600 truncate">
                                <span className="text-slate-400">Supplier:</span>{' '}
                                <span className="font-semibold text-slate-700">{g.supplierName}</span>
                              </div>
                              <div className="text-2xs text-slate-500 flex items-center gap-2">
                                <span><span className="text-slate-400">PO:</span> {g.purchaseOrderNumber || g.poNumber || 'N/A'}</span>
                              </div>
                              <div className="text-2xs text-slate-500">
                                <span className="text-slate-400">Verified by:</span>{' '}
                                <span className="font-semibold text-slate-700">
                                  {g.verifiedByName || g.receivedByName || 'Stock Manager'}
                                </span>
                              </div>
                            </div>

                            <div className="text-right shrink-0">
                              <div className="font-mono font-bold text-slate-900 text-xs">
                                {formatCurrency(g.totalValue || 0)}
                              </div>
                              <div className="text-2xs text-slate-400 mt-1">
                                {formatDate(g.updatedAt || g.receivedDate || '')}
                              </div>
                              <div className="text-2xs text-slate-500 font-mono mt-0.5">
                                {g.items?.length || 0} lines &bull; {totalReceived} units
                              </div>
                            </div>
                          </div>

                          <div className="pt-2 border-t border-slate-100 flex items-center justify-between">
                            <span className="text-2xs text-slate-500">
                              {role === 'STOCK_MANAGER'
                                ? 'Awaiting Finance (View-Only)'
                                : 'Awaiting Finance Landed Costing'}
                            </span>
                            <Button
                              size="sm"
                              onClick={(e) => {
                                e.stopPropagation();
                                navigate(`/inventory/grn/${g.id}`, { state: { from: '/inventory/approvals' } });
                              }}
                              className="h-6 text-2xs font-semibold gap-1 bg-blue-600 hover:bg-blue-700 text-white shadow-2xs"
                            >
                              <span>
                                {role === 'STOCK_MANAGER'
                                  ? 'View Details (View-Only)'
                                  : 'Review & Costing'}
                              </span>
                              <ExternalLink className="h-2.5 w-2.5" />
                            </Button>
                          </div>
                        </div>
                      );
                    })
                  )}
                </CardContent>
              </Card>
            </div>
          ) : (
            /* NON-PENDING FILTERED GRNS TABLE */
            <Card className="border-slate-200 shadow-2xs overflow-hidden bg-white mb-4">
              <CardHeader className="bg-slate-50/70 border-b border-slate-200/80 p-3.5 sm:p-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                  <div className="flex items-center gap-2">
                    <div className="p-1.5 rounded-md bg-amber-500/10 text-amber-600">
                      <Warehouse className="h-4 w-4" />
                    </div>
                    <div>
                      <CardTitle className="text-sm font-bold text-slate-900 flex items-center gap-2">
                        <span>Inbound Goods Receipts Records</span>
                        <Badge variant="outline" className="text-2xs font-mono font-semibold bg-white text-slate-700 border-slate-300">
                          {tableFilteredGrns.length} Records
                        </Badge>
                      </CardTitle>
                      <p className="text-xs text-slate-500 mt-0.5">
                        Inbound warehouse receipts matching the selected status filter.
                      </p>
                    </div>
                  </div>
                </div>
              </CardHeader>
              <CardContent className="p-0">
                <div className="overflow-x-auto">
                  <Table className="text-xs">
                    <TableHeader className="bg-slate-100/70 border-b border-slate-200 text-slate-600 font-semibold text-2xs uppercase tracking-wider">
                      <TableRow>
                        <TableHead className="w-36 py-2.5 px-3">GRN Reference #</TableHead>
                        <TableHead className="py-2.5 px-3">Supplier Name</TableHead>
                        <TableHead className="py-2.5 px-3">Linked PO #</TableHead>
                        <TableHead className="py-2.5 px-3">Date Received</TableHead>
                        <TableHead className="py-2.5 px-3">Verified / Received By</TableHead>
                        <TableHead className="py-2.5 px-3 text-center">Lines &amp; Units</TableHead>
                        <TableHead className="py-2.5 px-3 text-center">Damaged</TableHead>
                        <TableHead className="py-2.5 px-3 text-center">Status</TableHead>
                        <TableHead className="py-2.5 px-3 text-right">Action</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody className="divide-y divide-slate-100 font-sans">
                      {tableFilteredGrns.length === 0 ? (
                        <TableRow>
                          <TableCell colSpan={9} className="py-8 text-center text-slate-400">
                            No goods receipts found matching this filter.
                          </TableCell>
                        </TableRow>
                      ) : (
                        tableFilteredGrns.map((g) => {
                          const totalDamaged = (g.items || []).reduce((sum, item) => sum + (item.damagedQuantity || 0), 0);
                          const totalReceived = (g.items || []).reduce((sum, item) => sum + (item.receivedQuantity || 0), 0);
                          return (
                            <TableRow
                              key={g.id}
                              onClick={() => navigate(`/inventory/grn/${g.id}`, { state: { from: '/inventory/approvals' } })}
                              className="cursor-pointer hover:bg-slate-50/70 transition-colors"
                            >
                              <TableCell className="py-3 px-3 font-mono font-bold text-primary">
                                <div className="flex items-center gap-1.5">
                                  <Warehouse className="h-3.5 w-3.5 text-primary shrink-0" />
                                  <span>{g.grnNumber}</span>
                                </div>
                              </TableCell>
                              <TableCell className="py-3 px-3 font-bold text-slate-900">
                                {g.supplierName}
                              </TableCell>
                              <TableCell className="py-3 px-3 font-mono text-slate-700">
                                {g.purchaseOrderNumber || g.poNumber || 'N/A'}
                              </TableCell>
                              <TableCell className="py-3 px-3 text-slate-600">
                                <div className="text-[11.5px] text-slate-700 font-mono">
                                  {formatDate(g.receivedDate || g.createdAt || '')}
                                </div>
                              </TableCell>
                              <TableCell className="py-3 px-3 text-slate-700">
                                {g.verifiedByName || g.approvedByName || g.receivedByName || 'Stock Personnel'}
                              </TableCell>
                              <TableCell className="py-3 px-3 text-center font-mono font-semibold">
                                {g.items?.length || 0} lines &bull; {totalReceived} units
                              </TableCell>
                              <TableCell className="py-3 px-3 text-center font-mono">
                                {totalDamaged > 0 ? (
                                  <Badge className="bg-rose-100 text-rose-800 border-rose-200 text-2xs font-bold">
                                    {totalDamaged} Damaged
                                  </Badge>
                                ) : (
                                  <span className="text-slate-400 font-normal">0 Damaged</span>
                                )}
                              </TableCell>
                              <TableCell className="py-3 px-3 text-center">
                                <Badge
                                  className={cn(
                                    'text-[10px] font-semibold py-0.5 px-2',
                                    g.status === 'APPROVED' || g.status === 'COSTED' || g.status === 'PRICED'
                                      ? 'bg-emerald-100 text-emerald-800 border-emerald-300'
                                      : g.status === 'STOCK_MANAGER_REJECTED' || g.status === 'REJECTED'
                                        ? 'bg-rose-100 text-rose-800 border-rose-300'
                                        : 'bg-blue-100 text-blue-800 border-blue-300'
                                  )}
                                >
                                  {g.status.replace(/_/g, ' ')}
                                </Badge>
                              </TableCell>
                              <TableCell className="py-3 px-3 text-right">
                                <Button
                                  size="sm"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    navigate(`/inventory/grn/${g.id}`, { state: { from: '/inventory/approvals' } });
                                  }}
                                  className="h-7 text-xs font-semibold gap-1.5 bg-primary hover:bg-primary-hover text-white shadow-2xs"
                                >
                                  <ExternalLink className="h-3 w-3" />
                                  <span>Inspect Full Document</span>
                                </Button>
                              </TableCell>
                            </TableRow>
                          );
                        })
                      )}
                    </TableBody>
                  </Table>
                </div>
              </CardContent>
            </Card>
          )}
        </div>
      )}

      {/* ═══════════════════════════════════════════════════════════════════════ */}
      {/* TAB 2: DELIVERY NOTE REJECTED ITEMS APPROVALS (LIVE BACKEND)            */}
      {/* ═══════════════════════════════════════════════════════════════════════ */}
      {activeTab === 'delivery-notes' && (
        <div className="space-y-4">
          <Card className="border-slate-200 shadow-2xs bg-white">
            <CardContent className="p-3">
              <div className="relative">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400" />
                <Input
                  placeholder="Search by Delivery Note #, customer, order #, or driver..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="pl-9 h-8 text-xs bg-slate-50/50 border-slate-200 focus-visible:bg-white"
                />
              </div>
            </CardContent>
          </Card>

          {deliveryNotesQuery.isPending ? (
            <TableLoadingSkeleton />
          ) : deliveryNotesQuery.isError ? (
            <Card className="p-8 text-center border-rose-200 bg-rose-50/30">
              <AlertTriangle className="h-8 w-8 text-rose-500 mx-auto mb-2" />
              <h3 className="text-sm font-bold text-slate-900">Unable to load delivery note rejections</h3>
              <p className="text-xs text-slate-600 mt-1" role="alert">
                {extractErrorMessage(deliveryNotesQuery.error, 'Could not retrieve delivery note records from the server.')}
              </p>
              <Button size="sm" variant="outline" onClick={() => void deliveryNotesQuery.refetch()} className="mt-3">
                Retry
              </Button>
            </Card>
          ) : (
            <Card className="border-slate-200 shadow-2xs overflow-hidden bg-white mb-4">
              <CardHeader className="bg-slate-50/70 border-b border-slate-200/80 p-3.5 sm:p-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5">
                    <div className="p-2 rounded-lg bg-primary/10 text-primary">
                      <Truck className="h-4 w-4" />
                    </div>
                    <div>
                      <CardTitle className="text-sm font-bold text-slate-900 flex items-center gap-2">
                        <span>Pending &amp; Rejected Distribution Notes</span>
                        <Badge variant="outline" className="text-2xs font-mono font-semibold bg-white text-slate-700">
                          {pendingAndRejectedDns.length} Total
                        </Badge>
                      </CardTitle>
                      <p className="text-xs text-slate-500 mt-0.5">
                        Submitted customer rejections are routed to the Sales Manager for approval. Click any Delivery Note to review full unit details and replacement status.
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 flex-wrap">
                    <Badge className="bg-amber-100 text-amber-800 border-amber-300 text-xs font-semibold mr-2">
                      {pendingRejectionCount} Awaiting Sales Manager
                    </Badge>
                    {(['ALL', 'PENDING', 'APPROVED', 'DECLINED'] as const).map((st) => (
                      <Button
                        key={st}
                        variant={dnStatusFilter === st ? 'default' : 'outline'}
                        size="sm"
                        onClick={() => setDnStatusFilter(st)}
                        className={cn(
                          'h-7 text-xs px-2.5',
                          dnStatusFilter === st
                            ? 'bg-primary text-white font-bold'
                            : 'bg-white text-slate-600'
                        )}
                      >
                        {st === 'ALL' && 'All Rejections'}
                        {st === 'PENDING' && `Pending (${pendingRejectionCount})`}
                        {st === 'APPROVED' && 'Approved'}
                        {st === 'DECLINED' && 'Declined'}
                      </Button>
                    ))}
                  </div>
                </div>
              </CardHeader>
              <CardContent className="p-0">
                {pendingAndRejectedDns.length === 0 ? (
                  <div className="p-12 text-center">
                    <Truck className="h-10 w-10 text-slate-300 mx-auto mb-2" />
                    <h3 className="text-sm font-bold text-slate-700">No Delivery Note Rejections Found</h3>
                    <p className="text-xs text-slate-500 mt-1">
                      There are no customer rejections matching the selected filter.
                    </p>
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <Table className="text-xs">
                      <TableHeader className="bg-slate-100/70 border-b border-slate-200 text-slate-600 font-semibold text-2xs uppercase tracking-wider">
                        <TableRow>
                          <TableHead className="w-36 py-2.5 px-3">Note Number</TableHead>
                          <TableHead className="py-2.5 px-3">Customer / Consignee</TableHead>
                          <TableHead className="py-2.5 px-3">Driver &amp; Vehicle</TableHead>
                          <TableHead className="py-2.5 px-3 text-center">Dispatched</TableHead>
                          <TableHead className="py-2.5 px-3 text-center">Accepted</TableHead>
                          <TableHead className="py-2.5 px-3 text-center">Rejected Units</TableHead>
                          <TableHead className="py-2.5 px-3 text-center">Status</TableHead>
                          <TableHead className="py-2.5 px-3 text-right">Action</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody className="divide-y divide-slate-100 font-sans">
                        {pendingAndRejectedDns.map((dn) => {
                          const counts = getDnCounts(dn);
                          return (
                            <TableRow
                              key={dn.id}
                              onClick={() => navigate(`/inventory/delivery-notes/${dn.id}`, { state: { from: '/inventory/approvals' } })}
                              className="cursor-pointer transition-colors hover:bg-slate-50/80"
                            >
                              <TableCell className="py-3 px-3 font-mono font-bold text-primary">
                                <div className="flex items-center gap-1.5">
                                  <Truck className="h-3.5 w-3.5 text-primary shrink-0" />
                                  <span>{dn.deliveryNoteNumber}</span>
                                </div>
                              </TableCell>
                              <TableCell className="py-3 px-3 font-semibold text-slate-800">
                                {getDnCustomerName(dn)}
                              </TableCell>
                              <TableCell className="py-3 px-3 text-slate-600">
                                {getDnDriverDisplay(dn)}
                              </TableCell>
                              <TableCell className="py-3 px-3 text-center font-mono">
                                {counts.total}
                              </TableCell>
                              <TableCell className="py-3 px-3 text-center font-mono text-emerald-700 font-semibold">
                                {counts.accepted}
                              </TableCell>
                              <TableCell className="py-3 px-3 text-center font-mono text-rose-700 font-bold">
                                {counts.rejected}
                              </TableCell>
                              <TableCell className="py-3 px-3 text-center">
                                {dn.status === 'REJECTION_PENDING_APPROVAL' && (
                                  <Badge className="bg-amber-100 text-amber-800 border-amber-300 text-[10px] font-semibold py-0.5 px-2">
                                    AWAITING SALES MANAGER
                                  </Badge>
                                )}
                                {isApprovedRejectionStatus(dn.status) && (
                                  <Badge className="bg-purple-100 text-purple-800 border-purple-300 text-[10px] font-semibold py-0.5 px-2">
                                    {dn.status.replace(/_/g, ' ')}
                                  </Badge>
                                )}
                                {dn.status === 'REJECTION_DECLINED' && (
                                  <Badge className="bg-rose-100 text-rose-800 border-rose-300 text-[10px] font-semibold py-0.5 px-2">
                                    DECLINED
                                  </Badge>
                                )}
                                {dn.status !== 'REJECTION_PENDING_APPROVAL' &&
                                  !isApprovedRejectionStatus(dn.status) &&
                                  dn.status !== 'REJECTION_DECLINED' && (
                                    <Badge variant="outline" className="text-[10px]">
                                      {dn.status.replace(/_/g, ' ')}
                                    </Badge>
                                  )}
                              </TableCell>
                              <TableCell className="py-3 px-3 text-right">
                                <Button
                                  size="sm"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    navigate(`/inventory/delivery-notes/${dn.id}`, { state: { from: '/inventory/approvals' } });
                                  }}
                                  className={cn(
                                    'h-7 text-xs font-semibold gap-1.5 shadow-2xs',
                                    dn.status === 'REJECTION_PENDING_APPROVAL'
                                      ? 'bg-amber-600 hover:bg-amber-700 text-white'
                                      : 'bg-primary hover:bg-primary-hover text-white'
                                  )}
                                >
                                  <ExternalLink className="h-3 w-3" />
                                  <span>
                                    {dn.status === 'REJECTION_PENDING_APPROVAL'
                                      ? 'View Rejection'
                                      : 'Inspect Delivery Note'}
                                  </span>
                                </Button>
                              </TableCell>
                            </TableRow>
                          );
                        })}
                      </TableBody>
                    </Table>
                  </div>
                )}
              </CardContent>
            </Card>
          )}
        </div>
      )}

      {/* ═══════════════════════════════════════════════════════════════════════ */}
      {/* TAB 4: VERIFICATION AUDIT LOG & HISTORY (LIVE BACKEND)                 */}
      {/* ═══════════════════════════════════════════════════════════════════════ */}
      {activeTab === 'history' && (
        <Card className="border-slate-200 shadow-2xs">
          <CardHeader className="p-4 border-b border-slate-100">
            <CardTitle className="text-sm font-semibold text-slate-900 flex items-center gap-2">
              <Clock className="h-4 w-4 text-slate-500" />
              <span>Stock Manager Verification Audit Log</span>
            </CardTitle>
          </CardHeader>
          <CardContent className="p-0">
            {grnsQuery.isPending || deliveryNotesQuery.isPending ? (
              <div className="p-4">
                <TableLoadingSkeleton />
              </div>
            ) : grnsQuery.isError || deliveryNotesQuery.isError ? (
              <div className="p-8 text-center">
                <AlertTriangle className="h-8 w-8 text-rose-500 mx-auto mb-2" />
                <p className="text-xs text-slate-600" role="alert">
                  {extractErrorMessage(grnsQuery.error ?? deliveryNotesQuery.error, 'Could not load verification history.')}
                </p>
                <Button size="sm" variant="outline" onClick={handleRefresh} className="mt-3">
                  Retry
                </Button>
              </div>
            ) : grnHistoryEntries.length === 0 && dnHistoryEntries.length === 0 ? (
              <div className="p-10 text-center text-xs text-slate-500">
                No GRN or Delivery Note verification decisions have been recorded yet.
              </div>
            ) : (
              <div className="divide-y divide-slate-100 text-xs">
                {grnHistoryEntries.map((g) => {
                  const isRejected = g.status === 'STOCK_MANAGER_REJECTED' || g.status === 'REJECTED';
                  const actorName = g.verifiedByName || g.approvedByName || g.receivedByName || 'Authorized Reviewer';
                  const decisionDate = g.approvedAt || g.updatedAt || g.receivedDate || '';
                  return (
                    <div
                      key={g.id}
                      onClick={() => navigate(`/inventory/grn/${g.id}`, { state: { from: '/inventory/approvals' } })}
                      className="p-4 hover:bg-slate-50/60 flex items-center justify-between cursor-pointer transition-colors"
                    >
                      <div>
                        <div className="font-bold text-slate-900 flex items-center gap-2">
                          <Warehouse className="h-3.5 w-3.5 text-primary" />
                          <span>GRN {g.grnNumber}</span>
                          <span className="text-slate-400 font-normal">&bull; {g.supplierName}</span>
                        </div>
                        <div className="text-[11px] text-slate-500 mt-1">
                          Status: <strong>{g.status.replace(/_/g, ' ')}</strong> &bull; Reviewer: {actorName}
                          {decisionDate ? ` on ${formatDate(decisionDate)}` : ''}
                        </div>
                        {(g.rejectedReason || g.notes) && (
                          <p className="text-[11px] text-slate-600 italic mt-0.5">
                            &ldquo;{g.rejectedReason || g.notes}&rdquo;
                          </p>
                        )}
                      </div>
                      <Badge
                        className={
                          isRejected
                            ? 'bg-rose-100 text-rose-800 border-rose-300'
                            : 'bg-emerald-100 text-emerald-800 border-emerald-300'
                        }
                      >
                        {isRejected ? 'REJECTED' : g.status.replace(/_/g, ' ')}
                      </Badge>
                    </div>
                  );
                })}

                {dnHistoryEntries.map((d) => {
                  const counts = getDnCounts(d);
                  const reviewerName =
                    d.rejectionReviewer?.fullName ||
                    d.rejectionReviewer?.email ||
                    'Authorized Reviewer';
                  return (
                    <div
                      key={d.id}
                      onClick={() => navigate(`/inventory/delivery-notes/${d.id}`, { state: { from: '/inventory/approvals' } })}
                      className="p-4 hover:bg-slate-50/60 flex items-center justify-between cursor-pointer transition-colors"
                    >
                      <div>
                        <div className="font-bold text-slate-900 flex items-center gap-2">
                          <Truck className="h-3.5 w-3.5 text-primary" />
                          <span>Delivery Note {d.deliveryNoteNumber}</span>
                          <span className="text-slate-400 font-normal">&bull; {getDnCustomerName(d)}</span>
                        </div>
                        <div className="text-[11px] text-slate-500 mt-1">
                          Customer Rejection: <strong>{counts.rejected} units</strong> &bull; Decision:{' '}
                          <strong>{d.status.replace(/_/g, ' ')}</strong> by {reviewerName}
                          {d.rejectionReviewedAt ? ` on ${formatDate(d.rejectionReviewedAt)}` : ''}
                        </div>
                        {d.rejectionReviewRemarks && (
                          <p className="text-[11px] text-slate-600 italic mt-0.5">
                            &ldquo;{d.rejectionReviewRemarks}&rdquo;
                          </p>
                        )}
                      </div>
                      <Badge
                        className={
                          isApprovedRejectionStatus(d.status)
                            ? 'bg-purple-100 text-purple-800 border-purple-300'
                            : 'bg-rose-100 text-rose-800 border-rose-300'
                        }
                      >
                        {d.status.replace(/_/g, ' ')}
                      </Badge>
                    </div>
                  );
                })}
              </div>
            )}
          </CardContent>
        </Card>
      )}
    </div>
  );
};

function PendingReplacements() {
  const [page, setPage] = useState(1);
  const navigate = useNavigate();
  const query = useDeliveryNotes({ replacements: 'pending', page, limit: 20 });
  if (query.isPending) return <p role="status">Loading pending replacements...</p>;
  if (query.isError) return <Button onClick={() => void query.refetch()}>Retry loading pending replacements</Button>;
  return (
    <Card>
      <CardHeader>
        <CardTitle>Approved returns awaiting stock (Read-Only)</CardTitle>
        <p className="text-xs text-slate-500">Replacement reservations are managed by the Sales Manager, Manager, or Director.</p>
      </CardHeader>
      <CardContent className="space-y-3">
        {query.data.data.length === 0 && <p>No pending replacements on this page.</p>}
        {query.data.data.map((note) => (
          <button
            key={note.id}
            className="flex w-full flex-wrap justify-between gap-2 rounded border p-3 text-left"
            onClick={() => navigate('/inventory/delivery-notes/' + note.id)}
          >
            <span>{note.deliveryNoteNumber} / {note.order?.orderNumber} / {note.order?.customer?.companyName}</span>
            <span>{note.pendingReplacementCount} awaiting reservation</span>
          </button>
        ))}
        <div className="flex items-center gap-3">
          <Button disabled={page <= 1} onClick={() => setPage(page - 1)}>Previous</Button>
          <span>Page {page}</span>
          <Button disabled={query.isFetching || page >= query.data.meta.totalPages} onClick={() => setPage(page + 1)}>Next</Button>
        </div>
      </CardContent>
    </Card>
  );
}
