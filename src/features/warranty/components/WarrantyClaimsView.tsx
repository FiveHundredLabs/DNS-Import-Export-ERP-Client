import React, { useEffect, useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  useCreateWarrantyClaim,
  useReplacementProducts,
  useWarrantyClaimLookup,
} from '../../../api/warranty/warranty.hooks';
import { warrantyApi } from '../../../api/warranty/warranty.api';
import { productsApi } from '../../../api/products/products.api';
import type {
  WarrantyClaimCandidate,
  WarrantyClaimRecord,
} from '../../../api/warranty/warranty.types';
import { extractErrorMessage } from '../../../api/client';
import { useDebounce } from '../../../hooks/useDebounce';
import { Card } from '../../../components/ui/card';
import { Button } from '../../../components/ui/button';
import { Badge } from '../../../components/ui/badge';
import { formatCurrency, formatDate } from '../../../utils/formatters';
import { cn } from '../../../utils/cn';
import { toast } from 'sonner';
import {
  AlertCircle,
  Barcode,
  Building2,
  CheckCircle2,
  Copy,
  FileText,
  PackageCheck,
  Search,
  ShieldAlert,
  ShieldCheck,
  UserCheck,
  XCircle,
} from 'lucide-react';

interface WarrantyClaimsViewProps {
  onClaimCreated?: (claim: WarrantyClaimRecord) => void;
}

export function WarrantyClaimsView({ onClaimCreated }: WarrantyClaimsViewProps) {
  const [barcodeInput, setBarcodeInput] = useState('');
  const [activeBarcode, setActiveBarcode] = useState('');

  // Secondary customer/phone search
  const [showCustomerSearch, setShowCustomerSearch] = useState(false);
  const [customerQuery, setCustomerQuery] = useState('');
  const [candidates, setCandidates] = useState<WarrantyClaimCandidate[]>([]);
  const [candidatesLoading, setCandidatesLoading] = useState(false);

  // Claim form state
  const [complaintReason, setComplaintReason] = useState('');
  const [resolutionOption, setResolutionOption] = useState<
    'SAME_BATCH' | 'DIFFERENT_BATCH' | 'DIFFERENT_PRODUCT'
  >('SAME_BATCH');
  const [productSearch, setProductSearch] = useState('');
  const debouncedProductSearch = useDebounce(productSearch.trim(), 250);
  const [selectedReplacementProductId, setSelectedReplacementProductId] = useState('');
  const [selectedReplacementBatchId, setSelectedReplacementBatchId] = useState('');
  const [notes, setNotes] = useState('');
  const [createdClaim, setCreatedClaim] = useState<WarrantyClaimRecord | null>(null);

  const { data: lookup, isLoading: lookupLoading } = useWarrantyClaimLookup(activeBarcode);
  const createClaimMutation = useCreateWarrantyClaim();

  // Always fetch live eligible batches for the defective unit's original product
  const originalProductId = lookup?.product?.id ?? '';
  const originalBatchId = lookup?.unit?.stockBatchId ?? null;
  const originalProductBatchesQuery = useQuery({
    queryKey: ['orderable-batches', originalProductId],
    queryFn: ({ signal }) => productsApi.getOrderableBatches(originalProductId, signal),
    enabled: Boolean(originalProductId && lookup?.canClaim),
    staleTime: 10_000,
  });

  const {
    originalBatchOption,
    otherSameProductBatches,
    option1Enabled,
    option2Enabled,
    option3Enabled,
    originalStockResolved,
  } = useMemo(() => {
    const data = originalProductBatchesQuery.data;
    if (!data) {
      return {
        originalBatchOption: null,
        otherSameProductBatches: [],
        option1Enabled: false,
        option2Enabled: false,
        option3Enabled: false,
        originalStockResolved: false,
      };
    }
    const productAvail = Math.max(0, data.product.totalAvailableQuantity ?? 0);
    const eligible =
      productAvail > 0
        ? data.batches
            .filter((b) => b.availableQuantity > 0)
            .map((b) => ({
              ...b,
              usableQuantity: Math.min(b.availableQuantity, productAvail),
            }))
            .filter((b) => b.usableQuantity > 0)
        : [];
    const orig = originalBatchId ? (eligible.find((b) => b.id === originalBatchId) ?? null) : null;
    const others = eligible.filter((b) => b.id !== originalBatchId);

    const opt1 = Boolean(orig);
    const opt2 = !opt1 && others.length > 0;
    const opt3 = !opt1 && !opt2;

    return {
      originalBatchOption: orig,
      otherSameProductBatches: others,
      option1Enabled: opt1,
      option2Enabled: opt2,
      option3Enabled: opt3,
      originalStockResolved: true,
    };
  }, [originalProductBatchesQuery.data, originalBatchId]);

  const { data: replProductsRes, isLoading: replProductsLoading } = useReplacementProducts(
    debouncedProductSearch,
    option3Enabled && resolutionOption === 'DIFFERENT_PRODUCT' && Boolean(lookup?.canClaim),
  );

  // Fetch eligible batches for the selected different product (Option 3 only)
  const differentProductBatchesQuery = useQuery({
    queryKey: ['orderable-batches', selectedReplacementProductId],
    queryFn: ({ signal }) => productsApi.getOrderableBatches(selectedReplacementProductId, signal),
    enabled: Boolean(
      option3Enabled &&
        resolutionOption === 'DIFFERENT_PRODUCT' &&
        selectedReplacementProductId &&
        selectedReplacementProductId !== originalProductId &&
        lookup?.canClaim,
    ),
    staleTime: 10_000,
  });

  // Automatically enforce the active priority option when original product stock resolves
  useEffect(() => {
    if (!lookup?.product?.id || !originalStockResolved) return;
    if (option1Enabled && originalBatchOption) {
      setResolutionOption('SAME_BATCH');
      setSelectedReplacementProductId(lookup.product.id);
      setSelectedReplacementBatchId(originalBatchOption.id);
    } else if (option2Enabled) {
      setResolutionOption('DIFFERENT_BATCH');
      setSelectedReplacementProductId(lookup.product.id);
      setSelectedReplacementBatchId((prev) =>
        otherSameProductBatches.some((b) => b.id === prev)
          ? prev
          : (otherSameProductBatches[0]?.id ?? ''),
      );
    } else if (option3Enabled) {
      setResolutionOption('DIFFERENT_PRODUCT');
      if (selectedReplacementProductId === lookup.product.id) {
        setSelectedReplacementProductId('');
        setSelectedReplacementBatchId('');
      }
    }
  }, [
    lookup?.product?.id,
    originalStockResolved,
    option1Enabled,
    option2Enabled,
    option3Enabled,
    originalBatchOption,
    otherSameProductBatches,
  ]);

  const handleBarcodeSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = barcodeInput.trim();
    if (!clean) {
      toast.error('Scan or enter a unit barcode.');
      return;
    }
    setCreatedClaim(null);
    setActiveBarcode(clean);
  };

  const handleCustomerSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (customerQuery.trim().length < 2) {
      toast.error('Enter at least 2 characters to search by customer name or phone.');
      return;
    }
    try {
      setCandidatesLoading(true);
      const list = await warrantyApi.searchClaimCandidates(customerQuery.trim());
      setCandidates(list);
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Failed to search registered units.'));
    } finally {
      setCandidatesLoading(false);
    }
  };

  const handleCreateClaim = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!lookup?.canClaim || !lookup.unit) return;
    if (complaintReason.trim().length < 5) {
      toast.error('Please enter a defect/complaint reason (at least 5 characters).');
      return;
    }
    const targetProductId =
      resolutionOption === 'DIFFERENT_PRODUCT' ? selectedReplacementProductId : lookup.product?.id;
    if (!targetProductId || !selectedReplacementBatchId) {
      toast.error('Please select a replacement product and eligible batch with available stock.');
      return;
    }

    try {
      const claim = await createClaimMutation.mutateAsync({
        defectiveBarcode: lookup.unit.barcode,
        complaintReason: complaintReason.trim(),
        replacementProductId: targetProductId,
        replacementBatchId: selectedReplacementBatchId,
        notes: notes.trim() || undefined,
      });
      setCreatedClaim(claim);
      setComplaintReason('');
      setNotes('');
      onClaimCreated?.(claim);
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Failed to create warranty claim.'));
      void originalProductBatchesQuery.refetch();
      if (resolutionOption === 'DIFFERENT_PRODUCT' && selectedReplacementProductId) {
        void differentProductBatchesQuery.refetch();
      }
    }
  };

  const replacementProducts = (replProductsRes?.data ?? []).filter(
    (p) => p.id !== originalProductId,
  );
  const differentProductEligibleBatches = useMemo(() => {
    const data = differentProductBatchesQuery.data;
    if (!data) return [];
    const avail = Math.max(0, data.product.totalAvailableQuantity ?? 0);
    if (avail <= 0) return [];
    return data.batches
      .filter((b) => b.availableQuantity > 0)
      .map((b) => ({ ...b, usableQuantity: Math.min(b.availableQuantity, avail) }))
      .filter((b) => b.usableQuantity > 0);
  }, [differentProductBatchesQuery.data]);

  return (
    <div className="space-y-4">
      {/* Primary Barcode Search + Secondary Customer/Phone Toggle */}
      <Card className="p-4 border-slate-200 space-y-3">
        <form onSubmit={handleBarcodeSubmit} className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label className="text-xs font-bold uppercase tracking-wide text-slate-700">
              Primary Lookup — Scan or Enter Defective Unit Barcode
            </label>
            <button
              type="button"
              onClick={() => setShowCustomerSearch((prev) => !prev)}
              className="text-xs font-semibold text-primary hover:underline cursor-pointer"
            >
              {showCustomerSearch
                ? 'Hide Customer / Phone Search'
                : 'Search by Customer Name / Phone'}
            </button>
          </div>
          <div className="flex flex-col sm:flex-row gap-2">
            <div className="relative flex-1">
              <Barcode className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
              <input
                type="text"
                autoFocus
                value={barcodeInput}
                onChange={(e) => setBarcodeInput(e.target.value)}
                placeholder="Scan or enter physical unit barcode..."
                className="w-full pl-9 pr-3 h-11 text-sm font-mono rounded-lg border border-slate-300 bg-white focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary"
              />
            </div>
            <Button type="submit" className="h-11 px-5 gap-1.5 font-semibold">
              <Search className="h-4 w-4" /> Validate Barcode
            </Button>
          </div>
        </form>

        {showCustomerSearch && (
          <div className="pt-3 border-t border-slate-100 space-y-2.5">
            <form onSubmit={handleCustomerSearch} className="flex flex-col sm:flex-row gap-2">
              <input
                type="text"
                value={customerQuery}
                onChange={(e) => setCustomerQuery(e.target.value)}
                placeholder="Search dealer/customer or end-customer name or phone..."
                className="flex-1 h-9 px-3 text-xs rounded-lg border border-slate-300 bg-slate-50 focus:bg-white"
              />
              <Button type="submit" variant="outline" size="sm" disabled={candidatesLoading}>
                {candidatesLoading ? 'Searching...' : 'Find Registered Units'}
              </Button>
            </form>
            {candidates.length > 0 && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-56 overflow-y-auto">
                {candidates.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => {
                      setBarcodeInput(c.unit.barcode);
                      setActiveBarcode(c.unit.barcode);
                      setCreatedClaim(null);
                    }}
                    className="text-left rounded-lg border border-slate-200 hover:border-primary/60 hover:bg-primary/[0.02] p-2.5 text-xs space-y-0.5 cursor-pointer transition-colors"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono font-bold text-slate-900">{c.unit.barcode}</span>
                      <Badge variant={c.isExpired ? 'destructive' : 'success'} className="text-[10px]">
                        {c.isExpired ? 'Expired' : `${c.remainingDays}d left`}
                      </Badge>
                    </div>
                    <div className="font-medium text-slate-800 truncate">{c.product.name}</div>
                    <div className="text-[11px] text-slate-500 truncate">
                      End Customer: {c.endCustomerName} {c.endCustomerPhone ? `• ${c.endCustomerPhone}` : ''}
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
      </Card>

      {/* Newly Created Claim Code Banner */}
      {createdClaim && (
        <Card className="p-4 border-emerald-300 bg-emerald-50/70 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-emerald-900">
              <CheckCircle2 className="h-5 w-5 text-emerald-600" />
              <span className="font-bold text-sm">
                Warranty Claim Created ({createdClaim.claimNumber})
              </span>
            </div>
            <Badge variant="success">Awaiting POS Replacement Issuance</Badge>
          </div>
          <div className="rounded-lg bg-white border border-emerald-200 p-3 flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="text-[11px] text-slate-500 uppercase font-semibold">
                14-Day Showroom POS Claim Code
              </div>
              <div className="text-xl font-mono font-black text-slate-900 tracking-wider">
                {createdClaim.referenceCode}
              </div>
              <div className="text-[11px] text-slate-500">
                Valid until {formatDate(createdClaim.referenceCodeExpiresAt)} • Defective unit moved
                to DAMAGED stock • 1 replacement product unit reserved
              </div>
            </div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => {
                navigator.clipboard?.writeText(createdClaim.referenceCode);
                toast.success(`Copied ${createdClaim.referenceCode}`);
              }}
              className="gap-1.5"
            >
              <Copy className="h-3.5 w-3.5" /> Copy Code
            </Button>
          </div>
        </Card>
      )}

      {lookupLoading && (
        <Card className="p-6 text-center text-sm text-slate-500">
          Validating barcode <span className="font-mono font-semibold">{activeBarcode}</span>...
        </Card>
      )}

      {lookup && !lookupLoading && (
        <div className="space-y-4">
          {/* 4-Case Status Banner */}
          <Card
            className={cn(
              'p-4 flex items-start gap-3',
              lookup.canClaim
                ? 'border-emerald-200 bg-emerald-50/60'
                : lookup.validationCase === 'CASE_C_UNREGISTERED'
                  ? 'border-amber-200 bg-amber-50/60'
                  : 'border-red-200 bg-red-50/60',
            )}
          >
            {lookup.canClaim ? (
              <ShieldCheck className="h-5 w-5 text-emerald-600 shrink-0 mt-0.5" />
            ) : lookup.validationCase === 'CASE_C_UNREGISTERED' ? (
              <ShieldAlert className="h-5 w-5 text-amber-600 shrink-0 mt-0.5" />
            ) : (
              <XCircle className="h-5 w-5 text-red-600 shrink-0 mt-0.5" />
            )}
            <div className="text-xs space-y-1 min-w-0">
              <div className="font-bold text-sm text-slate-900">
                {lookup.validationCase === 'CASE_A_VALID' &&
                  (lookup.canClaim
                    ? 'Case A — Warranty Registered & Valid'
                    : 'Warranty Valid, But Claim Blocked')}
                {lookup.validationCase === 'CASE_B_EXPIRED' && 'Case B — Warranty Expired'}
                {lookup.validationCase === 'CASE_C_UNREGISTERED' &&
                  'Case C — Warranty Note Not Registered'}
                {lookup.validationCase === 'CASE_D_INVALID_BARCODE' && 'Case D — Invalid Barcode'}
              </div>
              <p className="text-slate-700">{lookup.message}</p>
              {lookup.activeClaim && (
                <p className="font-semibold text-red-700">
                  Existing Claim: {lookup.activeClaim.claimNumber} ({lookup.activeClaim.referenceCode}{' '}
                  — {lookup.activeClaim.status})
                </p>
              )}
              {lookup.warranty?.inheritedFromReplacement && lookup.warranty.inheritedFromClaim && (
                <p className="text-indigo-700 font-medium">
                  Replacement Unit Lineage: Issued under{' '}
                  {lookup.warranty.inheritedFromClaim.claimNumber} (
                  {lookup.warranty.inheritedFromClaim.referenceCode}); inheriting remaining coverage
                  from original Warranty Note {lookup.warranty.warrantyNoteNumber}.
                </p>
              )}
            </div>
          </Card>

          {/* Unit, Invoice, Warranty & Cost Details (for Cases A, B, C) */}
          {lookup.validationCase !== 'CASE_D_INVALID_BARCODE' && lookup.unit && lookup.product && (
            <Card className="p-4 border-slate-200 grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
              <div className="space-y-1.5 rounded-lg bg-slate-50 p-3 border border-slate-100">
                <div className="text-[10.5px] font-bold uppercase text-slate-500">
                  Unit &amp; Cost Details
                </div>
                <div className="font-bold text-sm text-slate-900">{lookup.product.name}</div>
                <div className="font-mono text-slate-600">
                  SKU: {lookup.product.sku} • Barcode: {lookup.unit.barcode}
                </div>
                <div>
                  Unit Status: <Badge variant="outline">{lookup.unit.status}</Badge>
                </div>
                {lookup.pricing && (
                  <div className="pt-1 border-t border-slate-200/70 space-y-0.5">
                    <div className="flex justify-between">
                      <span className="text-slate-500">Landed Cost:</span>
                      <span className="font-semibold tabular-nums">
                        {formatCurrency(lookup.pricing.landedUnitCost)}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-500">Original Selling Price:</span>
                      <span className="tabular-nums">
                        {formatCurrency(lookup.pricing.originalSellingPrice)}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-500">Discounted Price:</span>
                      <span className="font-bold text-emerald-700 tabular-nums">
                        {formatCurrency(lookup.pricing.discountedSellingPrice)}
                      </span>
                    </div>
                  </div>
                )}
              </div>

              <div className="space-y-1.5 rounded-lg bg-slate-50 p-3 border border-slate-100">
                <div className="text-[10.5px] font-bold uppercase text-slate-500">
                  Original Invoice &amp; Dealer
                </div>
                {lookup.originalInvoice ? (
                  <>
                    <div className="flex items-center gap-1.5 font-mono font-bold text-slate-900">
                      <FileText className="h-3.5 w-3.5 text-primary" />
                      {lookup.originalInvoice.invoiceNumber}
                    </div>
                    <div>Invoice Date: {formatDate(lookup.originalInvoice.invoiceDate)}</div>
                    <div>
                      Delivered:{' '}
                      {lookup.originalInvoice.deliveredAt
                        ? formatDate(lookup.originalInvoice.deliveredAt)
                        : 'N/A'}
                    </div>
                  </>
                ) : (
                  <div className="text-slate-500">No invoice linked</div>
                )}
                {lookup.customer && (
                  <div className="pt-1 border-t border-slate-200/70">
                    <div className="flex items-center gap-1 font-semibold text-slate-900">
                      <Building2 className="h-3.5 w-3.5 text-slate-500" />
                      {lookup.customer.displayName || lookup.customer.companyName}
                    </div>
                    <div className="text-slate-500">{lookup.customer.primaryContactNumber}</div>
                  </div>
                )}
                {lookup.salesRep && (
                  <div className="flex items-center gap-1 text-slate-600">
                    <UserCheck className="h-3.5 w-3.5 text-slate-400" />
                    Rep: <strong>{lookup.salesRep.fullName}</strong>
                  </div>
                )}
              </div>

              <div className="space-y-1.5 rounded-lg bg-slate-50 p-3 border border-slate-100">
                <div className="text-[10.5px] font-bold uppercase text-slate-500">
                  Warranty Note &amp; End Customer
                </div>
                {lookup.warranty ? (
                  <>
                    <div className="font-mono font-bold text-slate-900">
                      {lookup.warranty.warrantyNoteNumber} ({lookup.warranty.warrantyPeriodMonths}M)
                    </div>
                    <div>Start: {formatDate(lookup.warranty.warrantyStartDate)}</div>
                    <div>
                      Expiry:{' '}
                      <strong
                        className={lookup.warranty.isExpired ? 'text-red-700' : 'text-emerald-700'}
                      >
                        {formatDate(lookup.warranty.warrantyExpiryDate)}
                      </strong>
                    </div>
                    <div>
                      Remaining:{' '}
                      <strong>
                        {lookup.warranty.isExpired
                          ? 'Expired'
                          : `${lookup.warranty.remainingDays} day(s)`}
                      </strong>
                    </div>
                    {lookup.endCustomer && (
                      <div className="pt-1 border-t border-slate-200/70">
                        <div className="font-semibold text-slate-900">
                          End Customer: {lookup.endCustomer.name}
                        </div>
                        {lookup.endCustomer.phone && (
                          <div className="text-slate-500">{lookup.endCustomer.phone}</div>
                        )}
                      </div>
                    )}
                  </>
                ) : (
                  <div className="text-amber-800 font-medium">
                    No Warranty Note registered for this unit.
                  </div>
                )}
              </div>
            </Card>
          )}

          {/* Claim Processing Form (Only when Case A & Eligible) */}
          {lookup.canClaim && lookup.product && (
            <Card className="p-4 border-primary/30 bg-white space-y-4">
              <div className="flex items-center gap-2">
                <PackageCheck className="h-4 w-4 text-primary" />
                <h3 className="text-sm font-bold text-slate-900">
                  Process Warranty Claim &amp; Reserve Replacement Product
                </h3>
              </div>

              <form onSubmit={handleCreateClaim} className="space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Defect / Complaint Reason *
                  </label>
                  <textarea
                    required
                    minLength={5}
                    rows={2}
                    value={complaintReason}
                    onChange={(e) => setComplaintReason(e.target.value)}
                    placeholder="Describe the defect reported by the customer..."
                    className="w-full p-2.5 text-sm rounded-lg border border-slate-300 bg-white focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary"
                  />
                </div>

                {/* Replacement Product Selection (3-tier priority: Same Batch -> Different Batch -> Different Product) */}
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label className="block text-xs font-semibold text-slate-700">
                      Replacement Product Resolution * (1 unit reserved in StockBalance; physical
                      barcode scanned at POS)
                    </label>
                    {originalProductBatchesQuery.isPending && (
                      <span className="text-[11px] text-slate-500">Checking live batch stock…</span>
                    )}
                  </div>

                  <div className="grid grid-cols-1 lg:grid-cols-3 gap-3">
                    {/* Option 1: Same Product, Same Batch */}
                    <button
                      type="button"
                      disabled={!option1Enabled}
                      title={!option1Enabled ? 'No available stock in the original batch.' : undefined}
                      onClick={() => {
                        if (!option1Enabled || !originalBatchOption) return;
                        setResolutionOption('SAME_BATCH');
                        setSelectedReplacementProductId(lookup.product!.id);
                        setSelectedReplacementBatchId(originalBatchOption.id);
                      }}
                      className={cn(
                        'p-3 rounded-lg border text-left transition-all',
                        option1Enabled
                          ? 'cursor-pointer border-emerald-500 ring-2 ring-emerald-500/15 bg-emerald-50/40'
                          : 'opacity-60 cursor-not-allowed border-slate-200 bg-slate-50/70',
                      )}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold text-slate-900">
                          Option 1: Same Product, Same Batch
                        </span>
                        <Badge variant={option1Enabled ? 'success' : 'outline'} className="text-[10px] shrink-0">
                          {option1Enabled
                            ? `${originalBatchOption!.usableQuantity} Avail`
                            : 'Unavailable'}
                        </Badge>
                      </div>
                      <div className="text-[11px] text-slate-700 mt-1 truncate">
                        {lookup.product.name} ·{' '}
                        <span className="font-mono">
                          {lookup.unit?.batchNumber ?? originalBatchOption?.batchNumber ?? 'Original Batch'}
                        </span>
                      </div>
                      {!option1Enabled && originalStockResolved && (
                        <p className="text-[11px] text-amber-700 mt-1.5">
                          No available stock in the original batch.
                        </p>
                      )}
                    </button>

                    {/* Option 2: Same Product, Different Batch */}
                    <button
                      type="button"
                      disabled={!option2Enabled}
                      title={
                        !option2Enabled
                          ? option1Enabled
                            ? 'Original batch has available stock (Option 1 is preferred).'
                            : 'No available stock in any other batch of this product.'
                          : undefined
                      }
                      onClick={() => {
                        if (!option2Enabled) return;
                        setResolutionOption('DIFFERENT_BATCH');
                        setSelectedReplacementProductId(lookup.product!.id);
                        setSelectedReplacementBatchId(otherSameProductBatches[0]?.id ?? '');
                      }}
                      className={cn(
                        'p-3 rounded-lg border text-left transition-all',
                        option2Enabled
                          ? 'cursor-pointer border-primary ring-2 ring-primary/15 bg-primary/[0.03]'
                          : 'opacity-60 cursor-not-allowed border-slate-200 bg-slate-50/70',
                      )}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold text-slate-900">
                          Option 2: Same Product, Different Batch
                        </span>
                        <Badge variant={option2Enabled ? 'info' : 'outline'} className="text-[10px] shrink-0">
                          {option2Enabled
                            ? `${otherSameProductBatches.length} Batch${otherSameProductBatches.length === 1 ? '' : 'es'}`
                            : 'Unavailable'}
                        </Badge>
                      </div>
                      <div className="text-[11px] text-slate-700 mt-1 truncate">
                        {lookup.product.name} ({lookup.product.sku})
                      </div>
                      {!option2Enabled && originalStockResolved && (
                        <p className="text-[11px] text-slate-500 mt-1.5">
                          {option1Enabled
                            ? 'Original batch has available stock (Option 1 is preferred).'
                            : 'No available stock in any other batch of this product.'}
                        </p>
                      )}
                    </button>

                    {/* Option 3: Different Product */}
                    <button
                      type="button"
                      disabled={!option3Enabled}
                      title={
                        !option3Enabled
                          ? "A replacement is available from the original product's stock."
                          : undefined
                      }
                      onClick={() => {
                        if (!option3Enabled) return;
                        setResolutionOption('DIFFERENT_PRODUCT');
                        if (selectedReplacementProductId === lookup.product?.id) {
                          setSelectedReplacementProductId('');
                          setSelectedReplacementBatchId('');
                        }
                      }}
                      className={cn(
                        'p-3 rounded-lg border text-left transition-all',
                        option3Enabled
                          ? 'cursor-pointer border-primary ring-2 ring-primary/15 bg-primary/[0.03]'
                          : 'opacity-60 cursor-not-allowed border-slate-200 bg-slate-50/70',
                      )}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold text-slate-900">
                          Option 3: Different Product
                        </span>
                        <Badge variant={option3Enabled ? 'warning' : 'outline'} className="text-[10px] shrink-0">
                          {option3Enabled ? 'Enabled' : 'Disabled'}
                        </Badge>
                      </div>
                      <div className="text-[11px] text-slate-600 mt-1">
                        Select another in-stock product and eligible batch
                      </div>
                      {!option3Enabled && originalStockResolved && (
                        <p className="text-[11px] text-slate-500 mt-1.5">
                          A replacement is available from the original product&apos;s stock.
                        </p>
                      )}
                    </button>
                  </div>

                  {/* Option 1 Confirmation */}
                  {option1Enabled && originalBatchOption && (
                    <div className="rounded-lg border border-emerald-200 bg-emerald-50/50 px-3.5 py-2.5 text-xs text-emerald-950 flex flex-wrap items-center justify-between gap-2">
                      <span>
                        Reserved from original batch:{' '}
                        <strong className="font-mono">{originalBatchOption.batchNumber}</strong> ·{' '}
                        {originalBatchOption.usableQuantity} available
                      </span>
                      <Badge variant="success" className="text-[10px]">
                        Preferred Match
                      </Badge>
                    </div>
                  )}

                  {/* Option 2 Alternative Batch Selector */}
                  {option2Enabled && (
                    <div className="space-y-1.5">
                      <label className="block text-xs font-semibold text-slate-700">
                        Select Alternative Batch for {lookup.product.name} *
                      </label>
                      <select
                        value={selectedReplacementBatchId}
                        onChange={(event) => setSelectedReplacementBatchId(event.target.value)}
                        required
                        className="w-full h-10 px-3 text-sm rounded-lg border border-slate-300 bg-white"
                      >
                        <option value="">Select an eligible alternative batch</option>
                        {otherSameProductBatches.map((batch) => (
                          <option key={batch.id} value={batch.id}>
                            {batch.batchNumber} · {batch.usableQuantity} available
                          </option>
                        ))}
                      </select>
                    </div>
                  )}

                  {/* Option 3 Different Product + Batch Selector */}
                  {option3Enabled && (
                    <div className="space-y-3">
                      <div className="rounded-lg border border-slate-200 bg-slate-50/60 p-3 space-y-2.5">
                        <input
                          type="text"
                          value={productSearch}
                          onChange={(e) => setProductSearch(e.target.value)}
                          placeholder="Search available replacement products by name, SKU, or barcode..."
                          className="w-full h-9 px-3 text-xs rounded-lg border border-slate-300 bg-white"
                        />
                        {replProductsLoading ? (
                          <div className="text-xs text-slate-500">Loading available products...</div>
                        ) : replacementProducts.length === 0 ? (
                          <div className="text-xs text-slate-500 flex items-center gap-1.5">
                            <AlertCircle className="h-3.5 w-3.5 text-amber-600" />
                            No different products with available stock matched your search.
                          </div>
                        ) : (
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-48 overflow-y-auto">
                            {replacementProducts.map((p) => (
                              <button
                                key={p.id}
                                type="button"
                                onClick={() => {
                                  setSelectedReplacementProductId(p.id);
                                  setSelectedReplacementBatchId('');
                                }}
                                className={cn(
                                  'p-2.5 rounded-lg border text-left text-xs transition-all cursor-pointer',
                                  selectedReplacementProductId === p.id
                                    ? 'border-primary bg-white ring-2 ring-primary/15'
                                    : 'border-slate-200 bg-white hover:bg-slate-50',
                                )}
                              >
                                <div className="flex items-center justify-between gap-2">
                                  <span className="font-bold text-slate-900 truncate">{p.name}</span>
                                  <Badge variant="success" className="text-[10px] shrink-0">
                                    {p.availableQuantity} Avail
                                  </Badge>
                                </div>
                                <div className="text-[11px] font-mono text-slate-500">{p.sku}</div>
                              </button>
                            ))}
                          </div>
                        )}
                      </div>

                      <div className="space-y-1.5">
                        <label className="block text-xs font-semibold text-slate-700">
                          Replacement Stock Batch *
                        </label>
                        <select
                          value={selectedReplacementBatchId}
                          onChange={(event) => setSelectedReplacementBatchId(event.target.value)}
                          disabled={!selectedReplacementProductId || differentProductBatchesQuery.isPending}
                          required
                          className="w-full h-10 px-3 text-sm rounded-lg border border-slate-300 bg-white disabled:bg-slate-100"
                        >
                          <option value="">
                            {differentProductBatchesQuery.isPending
                              ? 'Loading eligible batches…'
                              : 'Select an eligible batch'}
                          </option>
                          {differentProductEligibleBatches.map((batch) => (
                            <option key={batch.id} value={batch.id}>
                              {batch.batchNumber} · {batch.usableQuantity} available
                            </option>
                          ))}
                        </select>
                        {selectedReplacementProductId &&
                          differentProductBatchesQuery.data &&
                          differentProductEligibleBatches.length === 0 && (
                            <p className="text-xs text-amber-700">
                              No eligible batch currently has available stock for the selected product.
                            </p>
                          )}
                      </div>
                    </div>
                  )}
                </div>

                <div>
                  <input
                    type="text"
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="Optional internal claim remarks..."
                    className="w-full h-9 px-3 text-xs rounded-lg border border-slate-200 bg-slate-50 focus:bg-white"
                  />
                </div>

                <div className="flex justify-end">
                  <Button
                    type="submit"
                    disabled={createClaimMutation.isPending || !selectedReplacementProductId || !selectedReplacementBatchId}
                    className="h-10 px-6 font-semibold"
                  >
                    {createClaimMutation.isPending
                      ? 'Creating Claim...'
                      : 'Create Claim & Generate Claim Code'}
                  </Button>
                </div>
              </form>
            </Card>
          )}
        </div>
      )}
    </div>
  );
}
