import React, { useEffect, useState } from 'react';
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
  const [resolutionOption, setResolutionOption] = useState<'SAME' | 'DIFFERENT'>('SAME');
  const [productSearch, setProductSearch] = useState('');
  const debouncedProductSearch = useDebounce(productSearch.trim(), 250);
  const [selectedReplacementProductId, setSelectedReplacementProductId] = useState('');
  const [selectedReplacementBatchId, setSelectedReplacementBatchId] = useState('');
  const [notes, setNotes] = useState('');
  const [createdClaim, setCreatedClaim] = useState<WarrantyClaimRecord | null>(null);

  const { data: lookup, isLoading: lookupLoading } = useWarrantyClaimLookup(activeBarcode);
  const { data: replProductsRes, isLoading: replProductsLoading } = useReplacementProducts(
    debouncedProductSearch,
    resolutionOption === 'DIFFERENT' && Boolean(lookup?.canClaim),
  );
  const createClaimMutation = useCreateWarrantyClaim();
  const replacementBatches = useQuery({
    queryKey: ['orderable-batches', selectedReplacementProductId],
    queryFn: ({ signal }) => productsApi.getOrderableBatches(selectedReplacementProductId, signal),
    enabled: Boolean(selectedReplacementProductId && lookup?.canClaim),
  });

  // Default to Same Product when eligible unit loads
  useEffect(() => {
    if (lookup?.product?.id) {
      setResolutionOption('SAME');
      setSelectedReplacementProductId(lookup.product.id);
    }
  }, [lookup?.product?.id]);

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
      resolutionOption === 'SAME' ? lookup.product?.id : selectedReplacementProductId;
    if (!targetProductId) {
      toast.error('Please select a replacement product with available stock.');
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
    }
  };

  const replacementProducts = replProductsRes?.data ?? [];
  const sameProductAvailable = lookup?.product?.availableQuantity ?? 0;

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

                {/* Replacement Product Selection (No physical barcode selected at claim creation) */}
                <div className="space-y-2.5">
                  <label className="block text-xs font-semibold text-slate-700">
                    Replacement Product Resolution * (1 unit reserved in StockBalance; physical
                    barcode scanned at POS)
                  </label>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <button
                      type="button"
                      disabled={sameProductAvailable <= 0}
                      onClick={() => {
                        setResolutionOption('SAME');
                        setSelectedReplacementProductId(lookup.product!.id);
                        setSelectedReplacementBatchId('');
                      }}
                      className={cn(
                        'p-3 rounded-lg border text-left transition-all cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed',
                        resolutionOption === 'SAME'
                          ? 'border-primary ring-2 ring-primary/15 bg-primary/[0.03]'
                          : 'border-slate-200 hover:bg-slate-50',
                      )}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold text-slate-900">
                          Option 1: Replace with Same Product
                        </span>
                        <Badge variant={sameProductAvailable > 0 ? 'success' : 'destructive'}>
                          {sameProductAvailable} Available
                        </Badge>
                      </div>
                      <div className="text-[11px] text-slate-600 mt-1 truncate">
                        {lookup.product.name} ({lookup.product.sku})
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setResolutionOption('DIFFERENT');
                        setSelectedReplacementBatchId('');
                        if (selectedReplacementProductId === lookup.product?.id) {
                          setSelectedReplacementProductId('');
                        }
                      }}
                      className={cn(
                        'p-3 rounded-lg border text-left transition-all cursor-pointer',
                        resolutionOption === 'DIFFERENT'
                          ? 'border-primary ring-2 ring-primary/15 bg-primary/[0.03]'
                          : 'border-slate-200 hover:bg-slate-50',
                      )}
                    >
                      <div className="text-xs font-bold text-slate-900">
                        Option 2: Replace with Different Product
                      </div>
                      <div className="text-[11px] text-slate-600 mt-1">
                        Select another in-stock product for zero-charge replacement
                      </div>
                    </button>
                  </div>

                  {resolutionOption === 'DIFFERENT' && (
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
                          No products with available stock matched your search.
                        </div>
                      ) : (
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-48 overflow-y-auto">
                          {replacementProducts.map((p) => (
                            <button
                              key={p.id}
                              type="button"
                              onClick={() => { setSelectedReplacementProductId(p.id); setSelectedReplacementBatchId(''); }}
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
                  )}
                </div>

                <div className="space-y-1.5">
                  <label className="block text-xs font-semibold text-slate-700">Replacement stock batch *</label>
                  <select
                    value={selectedReplacementBatchId}
                    onChange={(event) => setSelectedReplacementBatchId(event.target.value)}
                    disabled={!selectedReplacementProductId || replacementBatches.isPending}
                    required
                    className="w-full h-10 px-3 text-sm rounded-lg border border-slate-300 bg-white disabled:bg-slate-100"
                  >
                    <option value="">{replacementBatches.isPending ? 'Loading eligible batches…' : 'Select an eligible batch'}</option>
                    {replacementBatches.data?.batches.filter((batch) => batch.availableQuantity > 0).map((batch) => (
                      <option key={batch.id} value={batch.id}>{batch.batchNumber} · {batch.availableQuantity} available</option>
                    ))}
                  </select>
                  {replacementBatches.data && replacementBatches.data.batches.filter((batch) => batch.availableQuantity > 0).length === 0 && (
                    <p className="text-xs text-amber-700">No eligible batch currently has available stock. A warranty claim cannot be created until a batch is selected.</p>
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
