import React, { useEffect, useMemo, useState } from 'react';
import {
  useRegisterWarrantyNote,
  useWarrantyUnitLookup,
} from '../../../api/warranty/warranty.hooks';
import { extractErrorMessage } from '../../../api/client';
import { Card } from '../../../components/ui/card';
import { Button } from '../../../components/ui/button';
import { Badge } from '../../../components/ui/badge';
import { formatCurrency, formatDate } from '../../../utils/formatters';
import { toast } from 'sonner';
import {
  AlertCircle,
  Barcode,
  Building2,
  Calendar,
  CheckCircle2,
  FileText,
  Phone,
  Search,
  ShieldCheck,
  UserCheck,
} from 'lucide-react';

function toColomboYmd(value: Date | string): string {
  const date = typeof value === 'string' ? new Date(value) : value;
  if (Number.isNaN(date.getTime())) return '';
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Colombo',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(date);
}

function addMonthsDisplay(dateStr: string, months: number): string {
  if (!dateStr || months <= 0) return '-';
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr.trim());
  if (!match) return '-';
  const year = Number(match[1]);
  const month = Number(match[2]) - 1;
  const day = Number(match[3]);
  const targetMonthIdx = month + months;
  const targetYear = year + Math.floor(targetMonthIdx / 12);
  const normalizedMonth = ((targetMonthIdx % 12) + 12) % 12;
  const maxDay = new Date(Date.UTC(targetYear, normalizedMonth + 1, 0)).getUTCDate();
  const clamped = Math.min(day, maxDay);
  return formatDate(new Date(Date.UTC(targetYear, normalizedMonth, clamped)).toISOString());
}

interface WarrantyRegistrationViewProps {
  initialBarcode?: string;
  onRegistered?: () => void;
}

export function WarrantyRegistrationView({
  initialBarcode = '',
  onRegistered,
}: WarrantyRegistrationViewProps) {
  const [barcodeInput, setBarcodeInput] = useState(initialBarcode);
  const [lookupBarcode, setLookupBarcode] = useState(initialBarcode);

  const maxSaleDate = useMemo(() => toColomboYmd(new Date()), []);
  const [endCustomerName, setEndCustomerName] = useState('');
  const [endCustomerSaleDate, setEndCustomerSaleDate] = useState(() => toColomboYmd(new Date()));
  const [endCustomerPhone, setEndCustomerPhone] = useState('');
  const [notes, setNotes] = useState('');

  useEffect(() => {
    if (initialBarcode.trim()) {
      setBarcodeInput(initialBarcode.trim());
      setLookupBarcode(initialBarcode.trim());
    }
  }, [initialBarcode]);

  const { data: dossier, isLoading, isError, error } = useWarrantyUnitLookup(lookupBarcode);
  const registerMutation = useRegisterWarrantyNote();

  const minSaleDate = useMemo(() => {
    if (!dossier?.invoice?.invoiceDate) return undefined;
    const ymd = toColomboYmd(dossier.invoice.invoiceDate);
    return ymd || undefined;
  }, [dossier?.invoice?.invoiceDate]);

  useEffect(() => {
    if (!minSaleDate) return;
    setEndCustomerSaleDate((current) => {
      if (!current) return maxSaleDate >= minSaleDate ? maxSaleDate : minSaleDate;
      if (current < minSaleDate) return minSaleDate;
      if (current > maxSaleDate) return maxSaleDate;
      return current;
    });
  }, [minSaleDate, maxSaleDate]);

  const expiryPreview = useMemo(() => {
    if (!dossier?.product?.warrantyPeriodMonths) return '-';
    return addMonthsDisplay(endCustomerSaleDate, dossier.product.warrantyPeriodMonths);
  }, [endCustomerSaleDate, dossier?.product?.warrantyPeriodMonths]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = barcodeInput.trim();
    if (!trimmed) {
      toast.error('Scan or enter a unit barcode to look up.');
      return;
    }
    setLookupBarcode(trimmed);
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!dossier?.canRegister) return;
    if (!endCustomerName.trim()) {
      toast.error('End Customer Name is required.');
      return;
    }
    if (!endCustomerSaleDate) {
      toast.error('Date Sold to End Customer is required.');
      return;
    }
    if (minSaleDate && endCustomerSaleDate < minSaleDate) {
      toast.error(
        `Date Sold to End Customer cannot be earlier than the invoice issue date (${formatDate(minSaleDate)}).`,
      );
      return;
    }
    if (endCustomerSaleDate > maxSaleDate) {
      toast.error('Date Sold to End Customer cannot be in the future.');
      return;
    }

    try {
      const created = await registerMutation.mutateAsync({
        barcode: dossier.unit.barcode,
        endCustomerName: endCustomerName.trim(),
        endCustomerSaleDate,
        endCustomerPhone: endCustomerPhone.trim() || undefined,
        notes: notes.trim() || undefined,
      });
      toast.success(`Registered ${created.warrantyNoteNumber} for ${dossier.unit.barcode}`);
      setEndCustomerName('');
      setEndCustomerPhone('');
      setNotes('');
      setBarcodeInput('');
      setLookupBarcode('');
      onRegistered?.();
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Failed to register Warranty Note.'));
    }
  };

  return (
    <div className="space-y-4">
      {/* Barcode Scanner / Search */}
      <Card className="p-4 border-slate-200">
        <form onSubmit={handleSearchSubmit} className="space-y-2">
          <label className="block text-xs font-bold uppercase tracking-wide text-slate-700">
            Scan or Enter Sold Unit Barcode
          </label>
          <div className="flex flex-col sm:flex-row gap-2">
            <div className="relative flex-1">
              <Barcode className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
              <input
                type="text"
                autoFocus
                value={barcodeInput}
                onChange={(e) => setBarcodeInput(e.target.value)}
                placeholder="Scan or type physical unit barcode (e.g. DNS-WEL-DP-000001-0001)"
                className="w-full pl-9 pr-3 h-11 text-sm font-mono rounded-lg border border-slate-300 bg-white focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary"
              />
            </div>
            <Button type="submit" className="h-11 px-5 gap-1.5 font-semibold">
              <Search className="h-4 w-4" /> Lookup Barcode
            </Button>
          </div>
          <p className="text-[11px] text-slate-500">
            All product, cost, selling price, invoice, delivery, and dealer details are loaded
            automatically from ERP records.
          </p>
        </form>
      </Card>

      {isLoading && (
        <Card className="p-6 text-center text-sm text-slate-500">
          Looking up barcode <span className="font-mono font-semibold">{lookupBarcode}</span>...
        </Card>
      )}

      {isError && (
        <Card className="p-5 border-red-200 bg-red-50/50 flex items-start gap-3">
          <AlertCircle className="h-5 w-5 text-red-600 shrink-0 mt-0.5" />
          <div className="text-xs text-red-800 space-y-1">
            <div className="font-bold text-sm">Barcode Not Found</div>
            <p>{extractErrorMessage(error, 'Unit barcode does not exist in the ERP system.')}</p>
          </div>
        </Card>
      )}

      {dossier && (
        <div className="space-y-4">
          {/* Eligibility Banner */}
          {!dossier.canRegister && (
            <Card className="p-4 border-amber-200 bg-amber-50/70 flex items-start gap-3">
              <AlertCircle className="h-5 w-5 text-amber-700 shrink-0 mt-0.5" />
              <div className="text-xs text-amber-900 space-y-1">
                <div className="font-bold text-sm">
                  {dossier.eligibility === 'ALREADY_REGISTERED'
                    ? 'Warranty Note Already Registered'
                    : dossier.eligibility === 'REPLACEMENT_UNIT'
                      ? 'Replacement Unit (Inherits Original Warranty)'
                      : dossier.eligibility === 'NO_WARRANTY_PRODUCT'
                        ? 'Product Has No Warranty Coverage'
                        : 'Unit Not Eligible for Registration'}
                </div>
                <p>{dossier.eligibilityReason}</p>
              </div>
            </Card>
          )}

          {/* Read-Only ERP Product, Pricing, Invoice & Dealer Dossier */}
          <Card className="p-4 border-slate-200 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <ShieldCheck className="h-4 w-4 text-primary" />
                <h3 className="text-sm font-bold text-slate-900">
                  ERP Sale &amp; Product Record (Read-Only)
                </h3>
              </div>
              <div className="flex items-center gap-2">
                <Badge variant="outline" className="font-mono text-xs">
                  {dossier.unit.barcode}
                </Badge>
                <Badge variant={dossier.canRegister ? 'success' : 'warning'} className="text-xs">
                  {dossier.unit.status}
                </Badge>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
              {/* Product & Warranty */}
              <div className="space-y-1.5 rounded-lg bg-slate-50 p-3 border border-slate-100">
                <div className="text-[10.5px] font-bold uppercase text-slate-500">
                  Product &amp; Warranty Policy
                </div>
                <div className="font-bold text-sm text-slate-900">{dossier.product.name}</div>
                <div className="font-mono text-slate-600">SKU: {dossier.product.sku}</div>
                <div className="pt-1">
                  <Badge variant={dossier.product.hasWarranty ? 'info' : 'outline'}>
                    {dossier.product.hasWarranty
                      ? `${dossier.product.warrantyPeriodMonths} Months Warranty`
                      : 'No Warranty (0 Months)'}
                  </Badge>
                </div>
              </div>

              {/* Cost & Pricing */}
              <div className="space-y-1.5 rounded-lg bg-slate-50 p-3 border border-slate-100">
                <div className="text-[10.5px] font-bold uppercase text-slate-500">
                  Cost &amp; Invoice Pricing
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Landed Cost:</span>
                  <span className="font-semibold tabular-nums text-slate-900">
                    {formatCurrency(dossier.pricing.landedUnitCost)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Original Selling Price:</span>
                  <span className="font-semibold tabular-nums text-slate-900">
                    {formatCurrency(dossier.pricing.originalSellingPrice)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Actual Price (After Discount):</span>
                  <span className="font-bold tabular-nums text-emerald-700">
                    {formatCurrency(dossier.pricing.discountedSellingPrice)}
                  </span>
                </div>
              </div>

              {/* Invoice, Delivery, Sales Rep & Dealer */}
              <div className="space-y-1.5 rounded-lg bg-slate-50 p-3 border border-slate-100">
                <div className="text-[10.5px] font-bold uppercase text-slate-500">
                  Invoice &amp; Dealer Details
                </div>
                {dossier.invoice ? (
                  <>
                    <div className="flex items-center gap-1.5 font-mono font-bold text-slate-900">
                      <FileText className="h-3.5 w-3.5 text-primary" />
                      {dossier.invoice.invoiceNumber}
                    </div>
                    <div className="text-slate-600">
                      Invoice Date: {formatDate(dossier.invoice.invoiceDate)}
                    </div>
                    <div className="text-slate-600">
                      Delivered:{' '}
                      {dossier.invoice.deliveredAt
                        ? formatDate(dossier.invoice.deliveredAt)
                        : 'N/A'}
                    </div>
                  </>
                ) : (
                  <div className="text-slate-500">No issued invoice linked</div>
                )}
                {dossier.customer && (
                  <div className="pt-1 border-t border-slate-200/70 space-y-0.5">
                    <div className="flex items-center gap-1 font-semibold text-slate-900">
                      <Building2 className="h-3.5 w-3.5 text-slate-500" />
                      {dossier.customer.displayName || dossier.customer.companyName}
                    </div>
                    <div className="text-slate-500">
                      {dossier.customer.customerCode || ''} • {dossier.customer.primaryContactNumber}
                    </div>
                  </div>
                )}
                {dossier.salesRep && (
                  <div className="flex items-center gap-1 text-slate-600">
                    <UserCheck className="h-3.5 w-3.5 text-slate-400" />
                    Rep: <strong>{dossier.salesRep.fullName}</strong>
                  </div>
                )}
              </div>
            </div>

            {/* Already Registered Summary */}
            {dossier.existingWarrantyNote && (
              <div className="rounded-lg border border-emerald-200 bg-emerald-50/40 p-3 text-xs space-y-1">
                <div className="flex items-center gap-2 font-bold text-emerald-900">
                  <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                  Registered Note: {dossier.existingWarrantyNote.warrantyNoteNumber}
                </div>
                <div className="flex flex-wrap gap-x-4 gap-y-1 text-emerald-800">
                  <span>End Customer: {dossier.existingWarrantyNote.endCustomerName}</span>
                  {dossier.existingWarrantyNote.endCustomerPhone && (
                    <span>Phone: {dossier.existingWarrantyNote.endCustomerPhone}</span>
                  )}
                  <span>
                    Start: {formatDate(dossier.existingWarrantyNote.warrantyStartDate)}
                  </span>
                  <span>
                    Expiry: {formatDate(dossier.existingWarrantyNote.warrantyExpiryDate)}
                  </span>
                </div>
              </div>
            )}
          </Card>

          {/* End-Customer Registration Form */}
          {dossier.canRegister && (
            <Card className="p-4 border-primary/30 bg-white space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-bold text-slate-900">
                  End-Customer Warranty Registration
                </h3>
                <div className="flex items-center gap-2 text-xs">
                  <span className="text-slate-500">Warranty Period (Non-Editable):</span>
                  <Badge variant="info">{dossier.product.warrantyPeriodMonths} Months</Badge>
                </div>
              </div>

              <form onSubmit={handleRegister} className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      End Customer Name *
                    </label>
                    <input
                      type="text"
                      required
                      value={endCustomerName}
                      onChange={(e) => setEndCustomerName(e.target.value)}
                      placeholder="Full name of end customer"
                      className="w-full h-10 px-3 text-sm rounded-lg border border-slate-300 bg-white focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Date Sold to End Customer *
                    </label>
                    <div className="relative">
                      <Calendar className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400 pointer-events-none" />
                      <input
                        type="date"
                        required
                        min={minSaleDate}
                        max={maxSaleDate}
                        value={endCustomerSaleDate}
                        onChange={(e) => setEndCustomerSaleDate(e.target.value)}
                        className="w-full pl-9 pr-3 h-10 text-sm rounded-lg border border-slate-300 bg-white focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary"
                      />
                    </div>
                    {minSaleDate && (
                      <p className="mt-1 text-[11px] text-slate-500">
                        Selectable range: {formatDate(minSaleDate)} – {formatDate(maxSaleDate)}
                      </p>
                    )}
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      End Customer Phone (Optional)
                    </label>
                    <div className="relative">
                      <Phone className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400 pointer-events-none" />
                      <input
                        type="text"
                        value={endCustomerPhone}
                        onChange={(e) => setEndCustomerPhone(e.target.value)}
                        placeholder="+9477..."
                        className="w-full pl-9 pr-3 h-10 text-sm rounded-lg border border-slate-300 bg-white focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary"
                      />
                    </div>
                  </div>
                </div>

                {/* Live Coverage Window Preview */}
                <div className="rounded-lg bg-slate-50 border border-slate-200 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
                    <span>
                      Warranty Start Date:{' '}
                      <strong className="text-slate-900">
                        {endCustomerSaleDate ? formatDate(endCustomerSaleDate) : '-'}
                      </strong>
                    </span>
                    <span>
                      Warranty Expiry Date:{' '}
                      <strong className="text-emerald-700">{expiryPreview}</strong>
                    </span>
                  </div>
                  <span className="text-[11px] text-slate-500">
                    Calculated from Date Sold to End Customer ({dossier.product.warrantyPeriodMonths}{' '}
                    months)
                  </span>
                </div>

                <div>
                  <input
                    type="text"
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="Optional registration remarks..."
                    className="w-full h-9 px-3 text-xs rounded-lg border border-slate-200 bg-slate-50 focus:bg-white"
                  />
                </div>

                <div className="flex justify-end">
                  <Button
                    type="submit"
                    disabled={registerMutation.isPending}
                    className="h-10 px-6 font-semibold"
                  >
                    {registerMutation.isPending ? 'Registering...' : 'Register Warranty Note'}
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
