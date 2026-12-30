import { useState, useEffect, useMemo } from 'react';
import { Dialog, DialogHeader, DialogTitle, DialogFooter } from '../../components/ui/dialog';
import { InfoHint } from '../../components/ui/info-hint';
import { Button } from '../../components/ui/button';
import { Input } from '../../components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '../../components/ui/select';
import { Alert, AlertDescription } from '../../components/ui/alert';
import type { WarrantyClaim, WarrantyRecord } from '../../types/warranty';
import { warrantyService } from '../../services/WarrantyService';
import { useAuth } from '../../hooks/useAuth';
import { isWarrantyValid } from '../../rules/warrantyRules';
import { formatDate } from '../../utils/formatters';
import { useCustomers } from '../../hooks/useCustomers';
import { AlertTriangle, CheckCircle, ShieldAlert, Search } from 'lucide-react';

interface NewClaimModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSuccess: (createdClaim?: WarrantyClaim) => void;
  preselectedRecord?: WarrantyRecord | null;
}

export function NewClaimModal({
  open,
  onOpenChange,
  onSuccess,
  preselectedRecord,
}: NewClaimModalProps) {
  const { currentUser } = useAuth();
  const { customers } = useCustomers({ status: 'ACTIVE', page: 1, pageSize: 100 });
  const [records, setRecords] = useState<WarrantyRecord[]>([]);
  const [selectedCustomerId, setSelectedCustomerId] = useState<string>('ALL');
  const [warrantySearch, setWarrantySearch] = useState<string>('');
  const [selectedRecordId, setSelectedRecordId] = useState<string>('');
  const [complaintDate, setComplaintDate] = useState<string>(
    new Date().toISOString().split('T')[0]
  );
  const [complaintReason, setComplaintReason] = useState<string>('');
  const [serialNumber, setSerialNumber] = useState<string>('');
  const [loading, setLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setError(null);
      setComplaintReason('');
      setWarrantySearch('');
      const today = new Date().toISOString().split('T')[0];
      setComplaintDate(today);

      if (preselectedRecord) {
        setSelectedCustomerId(preselectedRecord.customerId);
        setSelectedRecordId(preselectedRecord.id);
        setSerialNumber(preselectedRecord.serialNumber || '');
        setRecords([preselectedRecord]);
      } else {
        setSelectedCustomerId('ALL');
        warrantyService.getWarrantyRecords({ status: 'ACTIVE', pageSize: 100 }).then((res) => {
          setRecords(res.data);
          if (res.data.length > 0) {
            setSelectedRecordId(res.data[0].id);
            setSerialNumber(res.data[0].serialNumber || '');
          }
        });
      }
    }
  }, [open, preselectedRecord]);

  const filteredRecords = useMemo(() => {
    return records.filter((r) => {
      const matchCustomer = selectedCustomerId === 'ALL' || r.customerId === selectedCustomerId;
      const q = warrantySearch.toLowerCase().trim();
      const matchSearch =
        !q ||
        r.productName.toLowerCase().includes(q) ||
        r.sku.toLowerCase().includes(q) ||
        r.invoiceNumber.toLowerCase().includes(q) ||
        (r.serialNumber && r.serialNumber.toLowerCase().includes(q));
      return matchCustomer && matchSearch;
    });
  }, [records, selectedCustomerId, warrantySearch]);

  const selectedRecord = records.find((r) => r.id === selectedRecordId);
  const isExpired = selectedRecord
    ? !isWarrantyValid(selectedRecord.warrantyExpiryDate, complaintDate, selectedRecord.warrantyStartDate)
    : false;

  const isDealerSale = selectedRecord?.saleType === 'DEALER';
  const hasVerifiedNote = Boolean(
    selectedRecord?.notesReceived && selectedRecord?.warrantyNoteStatus === 'VERIFIED'
  );
  const isNotePending = selectedRecord?.warrantyNoteStatus === 'PENDING_REVIEW';

  const handleRecordChange = (recordId: string) => {
    setSelectedRecordId(recordId);
    const rec = records.find((r) => r.id === recordId);
    if (rec) {
      setSerialNumber(rec.serialNumber || '');
    }
  };

  const handleCustomerChange = (custId: string) => {
    setSelectedCustomerId(custId);
    const matching = records.filter((r) => custId === 'ALL' || r.customerId === custId);
    if (matching.length > 0 && !matching.some((r) => r.id === selectedRecordId)) {
      setSelectedRecordId(matching[0].id);
      setSerialNumber(matching[0].serialNumber || '');
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedRecord) {
      setError('Please select an active warranty record.');
      return;
    }
    if (isDealerSale && !hasVerifiedNote) {
      setError(
        'Warranty claim cannot be processed: Distributor sales require a valid warranty note reviewed and verified by the Sales Manager.'
      );
      return;
    }
    if (!complaintReason.trim()) {
      setError('Please provide a detailed complaint / defect description.');
      return;
    }
    if (isExpired) {
      setError(`Cannot submit claim: warranty expired on ${formatDate(selectedRecord.warrantyExpiryDate)}.`);
      return;
    }

    try {
      setLoading(true);
      setError(null);
      const created = await warrantyService.createClaim(
        {
          warrantyRecordId: selectedRecord.id,
          complaintDate,
          complaintReason: complaintReason.trim(),
          serialNumber: serialNumber.trim() || undefined,
        },
        currentUser
      );
      onSuccess(created);
      onOpenChange(false);
    } catch (err: any) {
      setError(err.message || 'Failed to submit warranty claim');
    } finally {
      setLoading(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange} size="xl">
      <DialogHeader>
        <div className="flex items-center gap-1.5">
          <DialogTitle className="flex items-center gap-2 text-slate-900">
            <ShieldAlert className="h-5 w-5 text-primary shrink-0" />
            <span>Lodge Warranty Claim</span>
          </DialogTitle>
          <InfoHint
            title="Sales Manager Single-Step Approval"
            label="Warranty claim approval info"
            content="Submitting approves the claim immediately and generates a unique 14-day Reference Code for Showroom POS replacement issuance."
          />
        </div>
      </DialogHeader>

      <form onSubmit={handleSubmit} className="space-y-4 text-xs">
        {error && (
          <Alert variant="destructive">
            <AlertTriangle className="h-4 w-4" />
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        )}

        {/* Customer Selector & Search */}
        {!preselectedRecord && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label className="block font-semibold text-slate-700">
                Select Customer
              </label>
              <Select
                value={selectedCustomerId}
                onValueChange={(val) => handleCustomerChange(val)}
              >
                <SelectTrigger className="w-full text-xs h-9">
                  <SelectValue placeholder="All Customers" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="ALL">All Customers</SelectItem>
                  {customers.map((c) => (
                    <SelectItem key={c.id} value={c.id}>
                      {c.name} ({c.type})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <label className="block font-semibold text-slate-700">
                Search Invoice / Product
              </label>
              <div className="relative">
                <Search className="h-3.5 w-3.5 absolute left-2.5 top-2.5 text-slate-400" />
                <Input
                  type="text"
                  placeholder="Filter invoice, SKU, serial..."
                  value={warrantySearch}
                  onChange={(e) => setWarrantySearch(e.target.value)}
                  className="pl-8 text-xs h-9"
                />
              </div>
            </div>
          </div>
        )}

        {/* Warranty Record Selector */}
        <div>
          <label className="block font-semibold text-slate-700 mb-1">
            Registered Warranty Record <span className="text-rose-500">*</span>
          </label>
          {preselectedRecord ? (
            <div className="p-3 bg-slate-50 rounded-lg border border-slate-200">
              <div className="font-semibold text-slate-900">{preselectedRecord.productName}</div>
              <div className="text-slate-500 text-[11px] mt-0.5">
                SKU: {preselectedRecord.sku} | Invoice: {preselectedRecord.invoiceNumber} | Customer: {preselectedRecord.customerName}
              </div>
            </div>
          ) : filteredRecords.length === 0 ? (
            <div className="p-3 bg-slate-50 rounded-lg border border-dashed border-slate-300 text-center text-slate-500">
              No matching warranty records found.
            </div>
          ) : (
            <Select
              value={selectedRecordId}
              onValueChange={(val) => handleRecordChange(val)}
            >
              <SelectTrigger className="w-full text-xs h-9">
                <SelectValue placeholder="Select warranty record" />
              </SelectTrigger>
              <SelectContent>
                {filteredRecords.map((r) => (
                  <SelectItem key={r.id} value={r.id}>
                    {r.productName} ({r.sku}) - {r.customerName} [Exp: {r.warrantyExpiryDate}]
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}
        </div>

        {/* Warranty Validity Indicator */}
        {selectedRecord && (
          <div
            className={`p-3 rounded-lg border text-xs flex items-center justify-between ${
              isExpired
                ? 'bg-rose-50 border-rose-200 text-rose-800'
                : 'bg-emerald-50 border-emerald-200 text-emerald-800'
            }`}
          >
            <div className="flex items-center gap-2">
              {isExpired ? (
                <AlertTriangle className="h-4 w-4 text-rose-600 shrink-0" />
              ) : (
                <CheckCircle className="h-4 w-4 text-emerald-600 shrink-0" />
              )}
              <span>
                {isExpired
                  ? `Warranty EXPIRED on ${formatDate(selectedRecord.warrantyExpiryDate)}`
                  : `Warranty ACTIVE until ${formatDate(selectedRecord.warrantyExpiryDate)}`}
              </span>
            </div>
            <span className="font-medium text-[11px]">
              Channel: {selectedRecord.saleType}
            </span>
          </div>
        )}

        {/* Distributor Warranty Note Validation Status */}
        {selectedRecord && isDealerSale && (
          <div
            className={`p-3 rounded-lg border text-xs space-y-1.5 ${
              hasVerifiedNote
                ? 'bg-emerald-50/70 border-emerald-200 text-emerald-900'
                : isNotePending
                ? 'bg-amber-50/70 border-amber-200 text-amber-900'
                : 'bg-rose-50/70 border-rose-200 text-rose-900'
            }`}
          >
            <div className="flex items-center gap-1.5 font-semibold">
              {hasVerifiedNote ? (
                <>
                  <CheckCircle className="h-4 w-4 text-emerald-600 shrink-0" />
                  <span>Distributor Warranty Note Verified: {selectedRecord.warrantyNoteNumber || 'Verified'}</span>
                </>
              ) : isNotePending ? (
                <>
                  <AlertTriangle className="h-4 w-4 text-amber-600 shrink-0" />
                  <span>Distributor Warranty Note Pending Sales Manager Review</span>
                </>
              ) : (
                <>
                  <AlertTriangle className="h-4 w-4 text-rose-600 shrink-0" />
                  <span>Missing Distributor Warranty Note</span>
                </>
              )}
            </div>
            <p className="text-[11px] leading-relaxed">
              {hasVerifiedNote
                ? `Validated based on warranty note received from distributor. End customer: ${selectedRecord.endCustomerName || 'Retail Customer'}. Claim processing is authorized.`
                : isNotePending
                ? 'A warranty note was entered but is awaiting Sales Manager review and verification before this warranty claim can be lodged.'
                : 'Because DNS ERP sells products to distributors rather than direct end customers, this warranty claim must be validated based on the warranty note received from the distributor. The Sales Manager must enter and verify the warranty note first.'}
            </p>
          </div>
        )}

        {/* Complaint Date & Serial Number */}
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block font-semibold text-slate-700 mb-1">
              Complaint Date <span className="text-rose-500">*</span>
            </label>
            <Input
              type="date"
              value={complaintDate}
              onChange={(e) => setComplaintDate(e.target.value)}
              required
            />
          </div>
          <div>
            <label className="block font-semibold text-slate-700 mb-1">
              Unit Serial Number
            </label>
            <Input
              type="text"
              placeholder="e.g. SN-SCH-2025-..."
              value={serialNumber}
              onChange={(e) => setSerialNumber(e.target.value)}
            />
          </div>
        </div>

        {/* Complaint Reason */}
        <div>
          <label className="block font-semibold text-slate-700 mb-1">
            Defect / Complaint Reason <span className="text-rose-500">*</span>
          </label>
          <textarea
            rows={3}
            value={complaintReason}
            onChange={(e) => setComplaintReason(e.target.value)}
            placeholder="Describe the failure, test observations, and customer report..."
            className="w-full rounded-md border border-slate-300 p-2.5 text-xs text-slate-900 focus:outline-none focus:ring-1 focus:ring-primary"
            required
          />
        </div>

        <DialogFooter className="mt-4 pt-2 border-t border-slate-100">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => onOpenChange(false)}
            disabled={loading}
          >
            Cancel
          </Button>
          <Button
            type="submit"
            size="sm"
            disabled={loading || isExpired || !selectedRecord || (isDealerSale && !hasVerifiedNote)}
            className="bg-primary hover:bg-primary-hover text-primary-foreground font-semibold"
          >
            {loading
              ? 'Approving & Generating Code...'
              : isDealerSale && !hasVerifiedNote
              ? 'Validation Required'
              : 'Register & Approve (Generate POS Code)'}
          </Button>
        </DialogFooter>
      </form>
    </Dialog>
  );
}
