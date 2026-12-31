import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useParams, useNavigate, useLocation, Link } from 'react-router-dom';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '../../components/ui/card';
import { Badge } from '../../components/ui/badge';
import { Button } from '../../components/ui/button';
import { ConfirmButton } from '../../components/ui/confirm-button';
import { Skeleton } from '../../components/ui/skeleton';
import { Input } from '../../components/ui/input';
import { useGRN } from '../../hooks/useGRN';
import { grnsApi } from '../../api/grns/grns.api';
import { grnKeys, useGrnActivity, useGrnCosting } from '../../api/grns/grns.hooks';
import { purchaseOrderQueryKeys } from '../../hooks/usePurchaseOrders';
import { useAuth } from '../../hooks/useAuth';
import { getOriginalReturnTo, getReturnLabel } from '../../utils/navigationContext';
import { useNavigationContext } from '../../hooks/useSmartBack';
import { formatCurrency, formatDate } from '../../utils/formatters';
import { UnitBarcodeModal } from '../../components/inventory/UnitBarcodeModal';
import { unitBarcodeService } from '../../services/UnitBarcodeService';
import { GRN, GRNItem, ElectricalProductCategory } from '../../types/inventory';
import { toast } from 'sonner';
import { StatusBadge } from '../../components/common/StatusBadge';
import { GRNStockManagerVerificationPanel } from './components/GRNStockManagerVerificationPanel';
import { GRNActivityTimeline } from './components/GRNActivityTimeline';
import { PrintableGRN } from './PrintableGRN';
import { getGrnCostingExpenses } from './utils/grnDocumentNotes';
import { cn } from '../../utils/cn';
import {
  Barcode,
  Printer,
  CheckCircle2,
  Clock,
  ShieldCheck,
  ChevronDown,
  ChevronUp,
  Copy,
  ArrowLeft,
  AlertTriangle,
  Building2,
  FileText,
  Calendar,
  Truck,
  Hash,
  Boxes,
  Zap,
  Cable,
  Cpu,
  Layers,
  FileCheck2,
  Check,
  XCircle,
  Download,
  ExternalLink,
  Paperclip,
  UserCheck,
  PackageCheck,
  ClipboardList,
  AlertOctagon,
  FileSpreadsheet,
  HelpCircle,
  Eye,
  Info,
  DollarSign,
  Search,
  Send,
  FileEdit,
  Lock,
  History,
} from 'lucide-react';

interface GRNDetailPageProps {
  backUrl?: string;
  backTitle?: string;
}

export function GRNDetailPage({ backUrl, backTitle }: GRNDetailPageProps = {}) {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const location = useLocation();
  const { refetch: refetchGRNs } = useGRN();
  const queryClient = useQueryClient();
  const { user } = useAuth();

  const isPurchasingRoute = location.pathname.startsWith('/purchasing/grn');
  const defaultGrnListPath = isPurchasingRoute ? '/purchasing/grn' : '/inventory/grn';
  const { getChildState } = useNavigationContext(defaultGrnListPath);
  const statFrom = getOriginalReturnTo(location.state, location.pathname);
  const isFromMyApprovals = Boolean(statFrom?.includes('my-approvals'));
  const resolvedBackPath = statFrom || backUrl || defaultGrnListPath;
  const resolvedBackTitle =
    backTitle ||
    (isFromMyApprovals
      ? 'Back to My Approvals'
      : statFrom
        ? `Back to ${getReturnLabel(location.state, isPurchasingRoute ? 'Goods Received Notes' : 'Inward GRN Registry')}`
        : isPurchasingRoute
          ? 'Back to Goods Received Notes'
          : 'Back to Inward GRN Registry');

  const [grn, setGrn] = useState<GRN | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [comment, setComment] = useState('');
  const [isBarcodeModalOpen, setIsBarcodeModalOpen] = useState(false);
  const [isPrintModalOpen, setIsPrintModalOpen] = useState(false);
  const [selectedProductForModal, setSelectedProductForModal] = useState<string>('ALL');
  const [expandedIntakeItemId, setExpandedIntakeItemId] = useState<string | null>(null);
  const [intakeSearch, setIntakeSearch] = useState('');
  const costingIsAvailable = Boolean(
    grn?.backendManaged && (grn.status === 'COSTED' || grn.status === 'PRICED'),
  );
  const costingQuery = useGrnCosting(costingIsAvailable ? id : undefined);
  const activityQuery = useGrnActivity(
    grn?.backendManaged ? id : undefined,
    Boolean(grn?.backendManaged && id),
  );
  const landedCostByGrnProductId = useMemo(
    () => new Map<string, number>(
      (costingQuery.data?.breakdown ?? []).map((line) => [
        line.grnProductId,
        Number(line.landedUnitCost),
      ] as const),
    ),
    [costingQuery.data],
  );

  // Active workspace tab: 'items' | 'activity'
  const [activeTab, setActiveTab] = useState<'items' | 'activity'>('items');

  // Product category filter for the items table
  const [categoryFilter, setCategoryFilter] = useState<'ALL' | 'GENERAL_ELECTRICAL' | 'SERIAL_TRACKED' | 'WIRES_CABLES' | 'DAMAGED'>('ALL');

  const fetchGRN = useCallback(async () => {
    if (!id) return;
    try {
      setLoading(true);
      const data = await grnsApi.getById(id);
      if (!data) {
        setError('GRN record not found');
      } else {
        setGrn(data);
      }
    } catch (err: any) {
      setError(err.message || 'Error loading GRN');
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    fetchGRN();
  }, [fetchGRN]);

  const refreshAfterGRNAction = async () => {
    await refetchGRNs();
    if (grn?.backendManaged) {
      await queryClient.invalidateQueries({ queryKey: purchaseOrderQueryKeys.all });
      if (id) {
        await queryClient.invalidateQueries({ queryKey: grnKeys.activity(id) });
        await queryClient.invalidateQueries({ queryKey: grnKeys.unitsPrefix(id) });
      }
    }
  };

  // Ensure all GRN items have unitRecords populated and categorical classifications
  const preparedItems = useMemo(() => {
    if (!grn?.items) return [];
    const itemsWithRecords = grn.backendManaged
      ? grn.items
      : unitBarcodeService.generateAllForGRN(
          grn.items,
          grn.grnNumber || grn.id || 'GRN-2025-001'
        );

    return itemsWithRecords.map((item: any, index: number) => {
      // Automatic category inference for imported electrical items
      let category: ElectricalProductCategory = item.category || 'GENERAL_ELECTRICAL';
      const name = (item.productNameSnapshot || '').toLowerCase();
      const sku = (item.skuSnapshot || '').toLowerCase();

      if (
        name.includes('cable') ||
        name.includes('wire') ||
        name.includes('flex') ||
        name.includes('cord') ||
        name.includes('twin') ||
        sku.includes('cbl') ||
        sku.includes('wir')
      ) {
        category = 'WIRES_CABLES';
      } else if (
        item.serialNumbers?.length > 0 ||
        item.unitRecords?.some((r: any) => !!r.serialNumber) ||
        name.includes('inverter') ||
        name.includes('solar') ||
        name.includes('motor') ||
        name.includes('drill') ||
        name.includes('generator') ||
        name.includes('chainsaw') ||
        name.includes('breaker') && name.includes('mccb')
      ) {
        category = 'SERIAL_TRACKED';
      }

      // Quantity calculations
      const orderedQty = item.expectedQuantity ?? item.orderedQuantity ?? item.receivedQuantity ?? 0;
      const prevQty = item.previouslyReceivedQuantity ?? 0;
      const currentRecvQty = item.receivedQuantity ?? 0;
      const damagedQty = item.damagedQuantity ?? 0;
      const rejectedQty = item.rejectedQuantity ?? 0;
      const acceptedQty = item.acceptedQuantity ?? Math.max(0, currentRecvQty - damagedQty - rejectedQty);
      const unitCost = item.unitCostSnapshot ?? item.unitCost ?? 0;
      const lineTotal = acceptedQty * unitCost;

      // Inferred Cable Specs if applicable
      const cableSpecs = item.cableSpecs || (category === 'WIRES_CABLES' ? {
        coreCount: name.includes('4c') ? '4 Core' : name.includes('3c') ? '3 Core' : 'Single Core',
        conductorSize: name.includes('2.5') ? '2.5 mm²' : name.includes('4.0') ? '4.0 mm²' : name.includes('1.5') ? '1.5 mm²' : '16 mm²',
        voltageGrade: '600/1000V Cu/PVC',
        lengthPerRoll: 100,
        drumNumber: `DRUM-${(grn.grnNumber || '2025').slice(-3)}-01`,
      } : undefined);

      // Inferred Batch Number
      const batchNumber = item.batchNumber || `BAT-${(grn.grnNumber || '2025').replace(/[^0-9]/g, '')}-${item.productId?.slice(-2) || '01'}`;

      // Inferred Supplier Item Code
      const supplierItemCode = item.supplierItemCode || `SUP-${(item.skuSnapshot || 'SKU').replace('DNS-', '')}`;

      return {
        ...item,
        intakeKey: item.id || `${item.productId}-${index}`,
        category,
        expectedQuantity: orderedQty,
        previouslyReceivedQuantity: prevQty,
        receivedQuantity: currentRecvQty,
        acceptedQuantity: acceptedQty,
        damagedQuantity: damagedQty,
        rejectedQuantity: rejectedQty,
        unitCostSnapshot: unitCost,
        lineValue: lineTotal,
        cableSpecs,
        batchNumber,
        supplierItemCode,
      };
    });
  }, [grn]);

  // Aggregate KPI Calculations
  const metrics = useMemo(() => {
    let totalOrdered = 0;
    let totalPrevReceived = 0;
    let totalCurrentReceived = 0;
    let totalAccepted = 0;
    let totalDamaged = 0;
    let totalRejected = 0;
    let totalValue = 0;

    preparedItems.forEach((item: any) => {
      totalOrdered += item.expectedQuantity;
      totalPrevReceived += item.previouslyReceivedQuantity;
      totalCurrentReceived += item.receivedQuantity;
      totalAccepted += item.acceptedQuantity;
      totalDamaged += item.damagedQuantity;
      totalRejected += item.rejectedQuantity;
      totalValue += item.lineValue;
    });

    const remainingPO = Math.max(0, totalOrdered - totalPrevReceived - totalAccepted);

    return {
      totalOrdered,
      totalPrevReceived,
      totalCurrentReceived,
      totalAccepted,
      totalDamaged,
      totalRejected,
      remainingPO,
      totalValue,
    };
  }, [preparedItems]);

  const costingExpenses = useMemo(
    () => getGrnCostingExpenses(grn?.notes, grn?.costing),
    [grn?.notes, grn?.costing],
  );

  // Category Filtered Items
  const filteredItems = useMemo(() => {
    const query = intakeSearch.trim().toLowerCase();
    return preparedItems.filter((item: any) => {
      const matchesCategory = categoryFilter === 'ALL'
        ? true
        : categoryFilter === 'DAMAGED'
          ? (item.damagedQuantity || 0) > 0 || (item.rejectedQuantity || 0) > 0
          : item.category === categoryFilter;
      const matchesSearch = !query || [
        item.productNameSnapshot,
        item.skuSnapshot,
        item.supplierItemCode,
        item.batchNumber,
      ].some((value) => String(value ?? '').toLowerCase().includes(query));
      return matchesCategory && matchesSearch;
    });
  }, [preparedItems, categoryFilter, intakeSearch]);

  const handleReject = async () => {
    if (!id || !user) return;
    if (!comment || comment.length < 3) {
      toast.error('Rejection requires a documented reason (minimum 3 characters)');
      return;
    }
    try {
      await grnsApi.reject(id, { rejectionReason: comment });
      await refreshAfterGRNAction();
      toast.success('GRN rejected and returned for inspection resolution.');
      fetchGRN();
    } catch (err: any) {
      toast.error(err.message || 'Failed to reject GRN');
    }
  };

  const handleStockManagerApprove = async (remarks?: string) => {
    if (!id || !user) return;
    try {
      await grnsApi.verify(id, { remark: remarks });
      await refreshAfterGRNAction();
      toast.success('GRN physical verification approved! Forwarded to Finance for costing.');
      fetchGRN();
    } catch (err: any) {
      toast.error(err.message || 'Failed to verify GRN');
    }
  };

  const handleStockManagerReject = async (reason: string) => {
    if (!id || !user) return;
    try {
      await grnsApi.reject(id, { rejectionReason: reason });
      await refreshAfterGRNAction();
      toast.success('GRN verification rejected.');
      fetchGRN();
    } catch (err: any) {
      toast.error(err.message || 'Failed to reject GRN');
    }
  };

  const handleSubmitDraft = async () => {
    if (!id || !user) return;
    try {
      const submitted = await grnsApi.submit(id);
      await refreshAfterGRNAction();
      toast.success(
        submitted?.status === 'SUBMITTED'
          ? 'GRN submitted directly to Finance for costing.'
          : 'GRN submitted for Stock Manager physical verification.',
      );
      fetchGRN();
    } catch (err: any) {
      toast.error(err.message || 'Failed to submit GRN for approval');
    }
  };

  const hasDamagedStock = useMemo(() => {
    return grn?.items?.some((i) => (i.damagedQuantity || 0) > 0) ?? false;
  }, [grn]);

  const isStockKeeper = user?.role === 'STOCK_KEEPER';
  const isStockManager = user?.role === 'STOCK_MANAGER';
  const isFinanceManager = user?.role === 'FINANCE_MANAGER';
  const isFinanceOfficer = user?.role === 'FINANCE_OFFICER';
  const isManagerOrDirector = user?.role === 'MANAGER' || user?.role === 'DIRECTOR';
  const canVerifyPhysical = isStockManager || isManagerOrDirector;
  const isStockManagerApproved =
    grn?.stockManagerApproval?.status === 'APPROVED' ||
    ['SUBMITTED', 'APPROVED', 'COSTED', 'PRICED'].includes(grn?.status ?? '');
  const isDirectSubmittedToFinance = Boolean(
    isStockManagerApproved &&
      grn?.receivedById &&
      grn?.verifiedById &&
      grn.receivedById === grn.verifiedById,
  );
  const isFinanceRole = isFinanceManager || isFinanceOfficer || isManagerOrDirector;
  const canEditDraft = ['STOCK_KEEPER', 'STOCK_MANAGER', 'MANAGER', 'DIRECTOR'].includes(user?.role || '');

  if (loading) {
    return (
      <div className="w-full space-y-5 p-6">
        <Skeleton className="h-10 w-96 rounded-xl" />
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          <Skeleton className="h-24 w-full rounded-xl" />
          <Skeleton className="h-24 w-full rounded-xl" />
          <Skeleton className="h-24 w-full rounded-xl" />
          <Skeleton className="h-24 w-full rounded-xl" />
        </div>
        <Skeleton className="h-96 w-full rounded-xl" />
      </div>
    );
  }

  if (error || !grn) {
    return (
      <div className="p-12 text-center space-y-4 max-w-lg mx-auto bg-white rounded-2xl border border-slate-200 mt-8 shadow-sm">
        <AlertTriangle className="h-12 w-12 text-rose-500 mx-auto" />
        <h2 className="text-xl font-bold text-slate-900">Goods Received Note Unavailable</h2>
        <p className="text-sm text-slate-500">{error || 'Unable to locate the requested GRN manifest.'}</p>
        <Button onClick={() => navigate(resolvedBackPath)} className="mt-2">
          {resolvedBackTitle}
        </Button>
      </div>
    );
  }

  // Fallbacks for header metadata
  const supplierAddress = grn.supplierAddress || 'Bay 1, Colombo Port Logistics Corridor, Colombo 13, Sri Lanka';
  const supplierContact = grn.supplierContact || '+94 11 234 5678 / sales@schneider.lk';
  const supplierInvoice = grn.supplierInvoiceNumber || 'INV-2025-8841';
  const supplierDN = grn.supplierDeliveryNoteNumber || 'DN-LOG-99214';
  const poDate = grn.poDate || '15 May 2025';
  const grnDate = grn.receivedDate || grn.createdAt || new Date().toISOString();
  const expectedDate = grn.expectedDeliveryDate || formatDate(grnDate);
  const locationBay = grn.receivingLocationBay || 'Main Receiving Bay 01';
  const receivedBy = grn.receivedByName || grn.receivedById || 'Nimal Perera (Warehouse Lead)';
  const verifiedBy = grn.verifiedByName || grn.verifiedById || 'Sunil Weerasinghe (Quality Inspector)';
  const approvedBy = grn.approvedByName || grn.approvedById || 'Anura De Silva (Logistics Director)';
  const refNumber = grn.referenceNumber || `DNS-INW-${(grn.grnNumber || grn.id).replace(/[^0-9]/g, '')}`;

  // Quality Inspection object
  const inspection = grn.inspection || {
    status: metrics.totalDamaged > 0 ? 'PASSED_WITH_EXCEPTION' : 'PASSED',
    inspectorName: verifiedBy,
    inspectedAt: formatDate(grnDate),
    packagingCondition: metrics.totalDamaged > 0 ? 'DAMAGED' : 'INTACT',
    visualInspectionPassed: true,
    specVerificationPassed: true,
    notes: metrics.totalDamaged > 0
      ? 'Transit impact identified on outer packaging carton. Damaged units segregated into Quarantine Bay.'
      : 'All physical units verified against original bill of lading, catalog specifications, and voltage requirements.',
    damageDetails: metrics.totalDamaged > 0
      ? `${metrics.totalDamaged} units suffered corner casing crack during container de-stuffing. Held in quarantine.`
      : 'No visible transit or physical damage detected.',
  };

  return (
    <div className="w-full space-y-6 pb-12">
      {/* ───────────────────────────────────────────────────────────────────────── */}
      {/* 1. TOP COMMAND BAR & AUDIT TRAIL */}
      {/* ───────────────────────────────────────────────────────────────────────── */}
      <div className="flex flex-col gap-3">
        {/* Breadcrumb & Navigation */}
        <div className="flex items-center justify-between">
          <Button
            variant="ghost"
            size="sm"
            onClick={() => navigate(resolvedBackPath)}
            className="text-slate-600 hover:text-slate-900 -ml-2 text-xs font-semibold gap-1.5"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>{resolvedBackTitle}</span>
          </Button>

          <div className="flex items-center gap-2">
            <span className="text-[11px] font-mono text-slate-400">Ref: {refNumber}</span>
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                navigator.clipboard.writeText(grn.grnNumber || grn.id);
                toast.success('GRN Number copied to clipboard');
              }}
              className="h-7 text-xs gap-1 px-2 text-slate-600"
            >
              <Copy className="h-3 w-3" />
              Copy GRN #
            </Button>
          </div>
        </div>

        {/* Title, Status & Primary Actions */}
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 bg-white p-5 rounded-2xl border border-slate-200 shadow-2xs">
          <div className="space-y-1">
            <div className="flex items-center gap-3 flex-wrap">
              <div className="h-10 w-10 rounded-xl bg-primary/10 text-primary flex items-center justify-center font-bold">
                <PackageCheck className="h-5 w-5" />
              </div>
              <div>
                <div className="flex items-center gap-2.5 flex-wrap">
                  <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900 font-mono">
                    GRN Number: {grn.grnNumber || grn.id}
                  </h1>
                  <StatusBadge status={grn.status} />
                  <Badge variant="outline" className="text-xs bg-slate-50 text-slate-700 border-slate-300 font-medium">
                    PO: {grn.purchaseOrderNumber || grn.poNumber || 'PO-2025-001'}
                  </Badge>
                </div>
                <p className="text-xs text-slate-500 mt-0.5">
                  Commercial Inward Receiving Manifest • Electrical Import Inspection &amp; Physical Serial Registry
                </p>
              </div>
            </div>
          </div>

          {/* Action Button Suite */}
          <div className="flex flex-wrap items-center gap-2">
            {/* Official Print A4 Button */}
            <Button
              variant="outline"
              size="sm"
              onClick={() => setIsPrintModalOpen(true)}
              className="gap-1.5 text-xs font-semibold text-slate-800 bg-white hover:bg-slate-50 border-slate-300 shadow-2xs"
            >
              <Printer className="h-3.5 w-3.5 text-slate-600" />
              <span>{isStockManagerApproved ? 'Print Approved GRN (A4)' : 'Preview GRN (A4)'}</span>
            </Button>

            {/* Unit Barcodes Button */}
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                setSelectedProductForModal('ALL');
                setIsBarcodeModalOpen(true);
              }}
              className="gap-1.5 text-xs font-semibold text-primary border-primary/30 hover:bg-primary/5 shadow-2xs"
            >
              <Barcode className="h-3.5 w-3.5" />
              <span>Unit Stickers ({metrics.totalAccepted})</span>
            </Button>

            {/* Approval Workflow Actions */}
            {/* 0. DRAFT WORKFLOW: Edit draft or submit for Stock Manager approval */}
            {canEditDraft && grn.status === 'DRAFT' && (
              <>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => navigate(`/inventory/grn/${id}/edit`, { state: getChildState() })}
                  className="gap-1.5 text-xs font-semibold text-slate-700 bg-white hover:bg-slate-50 border-slate-300 shadow-2xs"
                >
                  <FileEdit className="h-3.5 w-3.5 text-slate-600" />
                  <span>Edit GRN</span>
                </Button>
                <ConfirmButton
                  variant="default"
                  size="sm"
                  dialogVariant="success"
                  confirmTitle="Submit GRN for Approval"
                  confirmMessage={`Are you sure you want to submit ${grn.grnNumber || grn.id} for Stock Manager physical verification? Once submitted, the draft cannot be edited until reviewed.`}
                  confirmText="Submit for Approval"
                  onConfirm={handleSubmitDraft}
                  className="gap-1.5 text-xs font-semibold bg-emerald-600 hover:bg-emerald-700 text-white shadow-xs"
                >
                  <Send className="h-3.5 w-3.5" />
                  <span>Submit for Approval</span>
                </ConfirmButton>
              </>
            )}

            {/* 1. STOCK MANAGER WORKFLOW: Verifies physical intake and forwards to Finance */}
            {canVerifyPhysical && grn.status === 'PENDING_STOCK_MANAGER_APPROVAL' && (
              <>
                <ConfirmButton
                  variant="default"
                  size="sm"
                  dialogVariant="success"
                  confirmTitle="Approve Physical Inbound Verification"
                  confirmMessage={`Confirm physical verification of ${grn.grnNumber || grn.id}? This forwards the verified receipt to Finance for costing. Inventory posts when Finance completes pricing.`}
                  confirmText="Approve & Forward to Finance"
                  onConfirm={() => handleStockManagerApprove(comment || 'Physical quantities & barcode compliance verified by Stock Manager. Forwarded to Finance AP.')}
                  className="gap-1.5 text-xs font-semibold bg-emerald-600 hover:bg-emerald-700 text-white shadow-xs"
                >
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  Approve &amp; Forward to Finance
                </ConfirmButton>
                <ConfirmButton
                  variant="outline"
                  size="sm"
                  dialogVariant="destructive"
                  confirmTitle="Reject Physical Inbound Verification"
                  confirmMessage={`Are you sure you want to reject ${grn.grnNumber || grn.id}? The shipment will be marked rejected and returned to the Stock Keeper for resolution.`}
                  confirmText="Reject GRN"
                  onConfirm={() => handleStockManagerReject(comment || 'Physical stock verification rejected by Stock Manager.')}
                  className="gap-1.5 text-xs font-semibold text-rose-700 border-rose-300 hover:bg-rose-50"
                >
                  <XCircle className="h-3.5 w-3.5" />
                  Reject GRN
                </ConfirmButton>
              </>
            )}

            {/* If Stock Manager is viewing a GRN that has already been approved and forwarded to Finance */}
            {isStockManager && (grn.status === 'SUBMITTED' || grn.status === 'COSTED') && (
              <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-blue-50 border border-blue-300 text-blue-800 text-xs font-semibold select-none">
                <Clock className="h-3.5 w-3.5 text-blue-600" />
                <span>
                  {isDirectSubmittedToFinance
                    ? 'Submitted Directly to Finance'
                    : 'Physical Intake Verified • Forwarded to Finance'}
                </span>
              </div>
            )}

            {isFinanceRole && (grn.status === 'SUBMITTED' || grn.status === 'COSTED') && (
              <ConfirmButton
                variant="outline"
                size="sm"
                dialogVariant="destructive"
                confirmTitle="Reject Goods Received Note"
                confirmMessage={`Are you sure you want to reject ${grn.grnNumber || grn.id}? The shipment will be marked rejected and returned for inspection resolution.`}
                confirmText="Reject GRN"
                onConfirm={handleReject}
                className="gap-1.5 text-xs font-semibold text-rose-700 border-rose-300 hover:bg-rose-50"
              >
                <XCircle className="h-3.5 w-3.5" />
                Reject GRN
              </ConfirmButton>
            )}

            {/* Legacy approval and final inventory posting */}
            {(grn.status === 'APPROVED' || grn.status === 'PRICED') && (
              <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-50 border border-emerald-300 text-emerald-800 text-xs font-semibold select-none">
                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                <span>{grn.status === 'PRICED' ? 'Pricing Completed • Posted to Inventory' : 'Ready for Finance Costing'}</span>
              </div>
            )}

            {/* Finance Costing Redirect */}
            {isFinanceRole && isStockManagerApproved && (
              <Button
                variant="default"
                size="sm"
                onClick={() => navigate(`/finance/ap/bills?grnId=${grn.id}`)}
                className="gap-1.5 text-xs font-semibold bg-indigo-700 hover:bg-indigo-800 text-white shadow-xs"
              >
                <DollarSign className="h-3.5 w-3.5" />
                {grn.status === 'PRICED' ? 'View Vendor Bill'
                  : grn.status === 'COSTED' ? 'Set Pricing in Finance' : 'Cost in Finance (AP)'}
              </Button>
            )}

            {/* Damaged Stock Debit Note Redirect */}
            {hasDamagedStock && isFinanceRole && (
              <Button
                variant="outline"
                size="sm"
                onClick={() => navigate(`/finance/ap/debit-notes?grnId=${grn.id}`)}
                className="gap-1.5 text-xs font-semibold border-rose-300 text-rose-700 hover:bg-rose-50 shadow-xs"
              >
                <AlertTriangle className="h-3.5 w-3.5" />
                Return Damaged Stock (Debit Note)
              </Button>
            )}
          </div>
        </div>

        {/* Workflow Lifecycle Stepper */}
        <div className="bg-slate-50 px-4 py-2.5 rounded-xl border border-slate-200 flex items-center justify-between text-xs overflow-x-auto">
          <div className="flex items-center gap-1 sm:gap-4 shrink-0 font-medium">
            <span className={cn('flex items-center gap-1.5', grn.status ? 'text-emerald-700 font-semibold' : 'text-slate-400')}>
              <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
              1. PO Issued
            </span>
            <span className="text-slate-300">→</span>
            <span className={cn('flex items-center gap-1.5', grn.status ? 'text-emerald-700 font-semibold' : 'text-slate-400')}>
              <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
              2. Warehouse Intake &amp; Barcodes
            </span>
            {!isDirectSubmittedToFinance && (
              <>
                <span className="text-slate-300">→</span>
                <span className={cn('flex items-center gap-1.5', isStockManagerApproved ? 'text-emerald-700 font-semibold' : grn.status === 'PENDING_STOCK_MANAGER_APPROVAL' ? 'text-amber-700 font-semibold' : 'text-slate-400')}>
                  {isStockManagerApproved ? <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" /> : <Clock className="h-3.5 w-3.5" />}
                  3. Stock Manager Physical Verification
                </span>
              </>
            )}
            <span className="text-slate-300">→</span>
            <span className={cn('flex items-center gap-1.5', ['COSTED', 'PRICED'].includes(grn.status) ? 'text-emerald-700 font-semibold' : isDirectSubmittedToFinance && grn.status === 'SUBMITTED' ? 'text-amber-700 font-semibold' : 'text-slate-400')}>
              {['COSTED', 'PRICED'].includes(grn.status) ? <CheckCircle2 className="h-3.5 w-3.5" /> : <DollarSign className="h-3.5 w-3.5" />}
              {isDirectSubmittedToFinance ? '3. Landed Cost in AP' : '4. Landed Cost in AP'}
            </span>
            <span className="text-slate-300">→</span>
            <span className={cn('flex items-center gap-1.5', grn.status === 'PRICED' ? 'text-emerald-700 font-semibold' : 'text-slate-400')}>
              {grn.status === 'PRICED' ? <CheckCircle2 className="h-3.5 w-3.5" /> : <Clock className="h-3.5 w-3.5" />}
              {isDirectSubmittedToFinance ? '4. Final Pricing & Posting' : '5. Final Pricing & Posting'}
            </span>
          </div>
        </div>
      </div>

      {/* ───────────────────────────────────────────────────────────────────────── */}
      {/* Stock Manager Verification Workspace (UI Reference Standard) */}
      <GRNStockManagerVerificationPanel
        grn={grn}
        grnId={grn.backendManaged ? grn.id : undefined}
        currentUser={user}
        onApprove={handleStockManagerApprove}
        onReject={handleStockManagerReject}
      />

      {/* 2. EXECUTIVE GRN QUANTITY & VALUATION SUMMARY (KPI GRID) */}
      {/* ───────────────────────────────────────────────────────────────────────── */}
      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-3">
        <div className="bg-white p-3 rounded-xl border border-slate-200 shadow-2xs">
          <p className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Ordered (PO)</p>
          <p className="text-lg font-bold text-slate-900 mt-1 font-mono">{metrics.totalOrdered.toLocaleString()}</p>
          <span className="text-[10px] text-slate-400">PO Contract Qty</span>
        </div>

        <div className="bg-white p-3 rounded-xl border border-slate-200 shadow-2xs">
          <p className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Prev Received</p>
          <p className="text-lg font-bold text-slate-700 mt-1 font-mono">{metrics.totalPrevReceived.toLocaleString()}</p>
          <span className="text-[10px] text-slate-400">Prior Shipments</span>
        </div>

        <div className="bg-white p-3 rounded-xl border border-slate-200 shadow-2xs">
          <p className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Current Recv</p>
          <p className="text-lg font-bold text-blue-700 mt-1 font-mono">{metrics.totalCurrentReceived.toLocaleString()}</p>
          <span className="text-[10px] text-blue-600 font-medium">Physical Intake</span>
        </div>

        <div className="bg-emerald-50/60 p-3 rounded-xl border border-emerald-200/80 shadow-2xs">
          <p className="text-[11px] font-semibold text-emerald-800 uppercase tracking-wider">Accepted</p>
          <p className="text-lg font-bold text-emerald-700 mt-1 font-mono">{metrics.totalAccepted.toLocaleString()}</p>
          <span className="text-[10px] text-emerald-700 font-medium">Good Stock In</span>
        </div>

        <div className={cn('p-3 rounded-xl border shadow-2xs', metrics.totalDamaged > 0 ? 'bg-amber-50/70 border-amber-300' : 'bg-white border-slate-200')}>
          <p className="text-[11px] font-semibold text-amber-800 uppercase tracking-wider">Damaged</p>
          <p className="text-lg font-bold text-amber-700 mt-1 font-mono">{metrics.totalDamaged.toLocaleString()}</p>
          <span className="text-[10px] text-amber-700 font-medium">Transit Damage</span>
        </div>

        <div className={cn('p-3 rounded-xl border shadow-2xs', metrics.totalRejected > 0 ? 'bg-rose-50/70 border-rose-300' : 'bg-white border-slate-200')}>
          <p className="text-[11px] font-semibold text-rose-800 uppercase tracking-wider">Rejected</p>
          <p className="text-lg font-bold text-rose-700 mt-1 font-mono">{metrics.totalRejected.toLocaleString()}</p>
          <span className="text-[10px] text-rose-700 font-medium">QC Spec Fail</span>
        </div>

        <div className="bg-white p-3 rounded-xl border border-slate-200 shadow-2xs">
          <p className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Remaining PO</p>
          <p className="text-lg font-bold text-slate-900 mt-1 font-mono">{metrics.remainingPO.toLocaleString()}</p>
          <span className="text-[10px] text-slate-400">Balance Pending</span>
        </div>

        <div className="bg-slate-900 text-white p-3 rounded-xl border border-slate-900 shadow-2xs col-span-2 sm:col-span-1">
          <p className="text-[10px] font-semibold text-slate-300 uppercase tracking-wider">GRN Landed Value</p>
          <p className="text-base font-bold text-emerald-400 mt-1 font-mono truncate">{formatCurrency(metrics.totalValue)}</p>
          <span className="text-[9.5px] text-slate-400">Accepted Net Total</span>
        </div>
      </div>

      {/* ───────────────────────────────────────────────────────────────────────── */}
      {/* 3. MASTER HEADER & SUPPLIER SPECIFICATION CARDS */}
      {/* ───────────────────────────────────────────────────────────────────────── */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Left: GRN Inbound Document & Location Details */}
        <Card className="shadow-2xs border-slate-200 overflow-hidden min-w-0">
          <CardHeader className="py-3 px-4 border-b border-slate-100 flex flex-row items-center justify-between gap-2 bg-slate-50/50">
            <div className="flex items-center gap-2 min-w-0">
              <ClipboardList className="h-4 w-4 text-primary shrink-0" />
              <CardTitle className="text-sm font-bold text-slate-800 truncate">
                Inbound Receiving Manifest
              </CardTitle>
            </div>
            <Badge variant="outline" className="text-[10px] bg-white font-mono shrink-0">
              Receiving Bay: Main
            </Badge>
          </CardHeader>
          <CardContent className="p-4 grid grid-cols-2 sm:grid-cols-3 gap-3.5 text-xs">
            <div className="min-w-0">
              <span className="text-slate-400 block text-[11px]">GRN Intake Number</span>
              <span className="font-bold font-mono text-slate-900 text-[13px] break-all">{grn.grnNumber || grn.id}</span>
            </div>
            <div className="min-w-0">
              <span className="text-slate-400 block text-[11px]">Received Date &amp; Time</span>
              <span className="font-semibold text-slate-800">{formatDate(grnDate)} 10:30 AM</span>
            </div>
            <div className="min-w-0">
              <span className="text-slate-400 block text-[11px]">Lifecycle Status</span>
              <StatusBadge
                status={grn.status}
                className="mt-1 max-w-full whitespace-normal text-left leading-snug py-1 px-2 text-[10.5px]"
              />
            </div>
            <div className="min-w-0">
              <span className="text-slate-400 block text-[11px]">Linked Purchase Order</span>
              <Link to="/purchasing/orders" className="font-mono text-primary font-semibold hover:underline inline-flex items-center gap-1 max-w-full break-all">
                {grn.purchaseOrderNumber || grn.poNumber || 'PO-2025-001'}
                <ExternalLink className="h-3 w-3 shrink-0" />
              </Link>
            </div>
            <div className="min-w-0">
              <span className="text-slate-400 block text-[11px]">Supplier Invoice #</span>
              <span className="font-mono font-medium text-slate-800 break-all">{supplierInvoice}</span>
            </div>
            <div className="min-w-0">
              <span className="text-slate-400 block text-[11px]">Delivery Note / Waybill #</span>
              <span className="font-mono font-medium text-slate-800 break-all">{supplierDN}</span>
            </div>
            <div className="min-w-0">
              <span className="text-slate-400 block text-[11px]">Receiving Warehouse</span>
              <span className="font-medium text-slate-800">{locationBay}</span>
            </div>
            <div className="min-w-0">
              <span className="text-slate-400 block text-[11px]">Received &amp; Counted By</span>
              <span className="font-medium text-slate-800 block truncate" title={receivedBy}>{receivedBy}</span>
            </div>
            <div className="min-w-0">
              <span className="text-slate-400 block text-[11px]">Physical Barcode State</span>
              {grn.barcodesConfirmed ? (
                <span className="text-emerald-700 font-semibold flex items-center gap-1">
                  <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 shrink-0" /> Affixed to Units
                </span>
              ) : (
                <span className="text-amber-700 font-semibold flex items-center gap-1">
                  <Clock className="h-3.5 w-3.5 text-amber-600 shrink-0" /> Pending Affixing
                </span>
              )}
            </div>
          </CardContent>
        </Card>

        {/* Right: Supplier & Purchase Order Profile */}
        <Card className="shadow-2xs border-slate-200 overflow-hidden min-w-0">
          <CardHeader className="py-3 px-4 border-b border-slate-100 flex flex-row items-center justify-between gap-2 bg-slate-50/50">
            <div className="flex items-center gap-2 min-w-0">
              <Building2 className="h-4 w-4 text-primary shrink-0" />
              <CardTitle className="text-sm font-bold text-slate-800 truncate">
                Supplier &amp; Procurement Details
              </CardTitle>
            </div>
            <Badge
              variant="outline"
              className="text-[10px] bg-white font-mono shrink-0 max-w-[190px] sm:max-w-[220px] truncate block"
              title={`Vendor ID: ${grn.supplierId || 'SUP-001'}`}
            >
              Vendor ID: {grn.supplierId || 'SUP-001'}
            </Badge>
          </CardHeader>
          <CardContent className="p-4 grid grid-cols-2 sm:grid-cols-3 gap-3.5 text-xs">
            <div className="col-span-2 min-w-0">
              <span className="text-slate-400 block text-[11px]">Supplier / Vendor Corporate Name</span>
              <span className="font-bold text-slate-900 text-[13px] break-words">{grn.supplierName || 'Schneider Electric Lanka (Pvt) Ltd'}</span>
            </div>
            <div className="min-w-0">
              <span className="text-slate-400 block text-[11px]">Country of Origin</span>
              <span className="font-semibold text-slate-800">Singapore / France</span>
            </div>
            <div className="col-span-2 min-w-0">
              <span className="text-slate-400 block text-[11px]">Supplier Facility Address</span>
              <span className="text-slate-700 break-words">{supplierAddress}</span>
            </div>
            <div className="min-w-0">
              <span className="text-slate-400 block text-[11px]">Vendor Contact</span>
              <span className="text-slate-700 break-words">{supplierContact}</span>
            </div>
            <div className="min-w-0">
              <span className="text-slate-400 block text-[11px]">PO Contract Date</span>
              <span className="text-slate-800 font-medium">{poDate}</span>
            </div>
            <div className="min-w-0">
              <span className="text-slate-400 block text-[11px]">Expected Delivery Date</span>
              <span className="text-slate-800 font-medium">{expectedDate}</span>
            </div>
            <div className="min-w-0">
              <span className="text-slate-400 block text-[11px]">Payment Terms</span>
              <span className="text-slate-800 font-medium">LC at Sight (60 Days)</span>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* ───────────────────────────────────────────────────────────────────────── */}
      {costingExpenses.length > 0 && (
        <Card className="shadow-2xs border-slate-200">
          <CardHeader className="py-3 px-4 border-b border-slate-100 bg-slate-50/50">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <FileSpreadsheet className="h-4 w-4 text-primary" />
                <CardTitle className="text-sm font-bold text-slate-800">Landed Cost Expenses</CardTitle>
              </div>
              <Badge variant="outline" className="bg-white text-[10px]">
                {costingExpenses.length} line{costingExpenses.length === 1 ? '' : 's'}
              </Badge>
            </div>
          </CardHeader>
          <CardContent className="p-0">
            <div className="divide-y divide-slate-100">
              {costingExpenses.map((expense, index) => (
                <div key={`${expense.name}-${index}`} className="flex items-start justify-between gap-4 px-4 py-3 text-xs">
                  <span className="font-medium text-slate-700">{expense.name}</span>
                  <span className="shrink-0 font-mono font-semibold text-slate-900">{formatCurrency(expense.amount)}</span>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}

      {/* 4. TABBED WORKSPACE: ITEMS, QUALITY INSPECTION, SIGN-OFFS & ATTACHMENTS */}
      {/* ───────────────────────────────────────────────────────────────────────── */}
      <div className="space-y-4">
        {/* Navigation Tabs Header */}
        <div className="flex border-b border-slate-200 gap-2 overflow-x-auto">
          <button
            type="button"
            onClick={() => setActiveTab('items')}
            className={cn(
              'flex items-center gap-2 py-2.5 px-4 text-xs font-semibold border-b-2 transition-all whitespace-nowrap cursor-pointer',
              activeTab === 'items'
                ? 'border-primary text-primary bg-primary/5 rounded-t-lg'
                : 'border-transparent text-slate-500 hover:text-slate-900 hover:border-slate-300'
            )}
          >
            <Boxes className="h-4 w-4" />
            <span>Received Items &amp; Quantity Verification ({preparedItems.length})</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('activity')}
            className={cn(
              'flex items-center gap-2 py-2.5 px-4 text-xs font-semibold border-b-2 transition-all whitespace-nowrap cursor-pointer',
              activeTab === 'activity'
                ? 'border-primary text-primary bg-primary/5 rounded-t-lg'
                : 'border-transparent text-slate-500 hover:text-slate-900 hover:border-slate-300'
            )}
          >
            <History className="h-4 w-4" />
            <span>
              Activity Timeline
              {activityQuery.data ? ` (${activityQuery.data.length})` : ''}
            </span>
          </button>
        </div>

        {/* ── TAB 1: RECEIVED ITEMS & QUANTITY VERIFICATION ── */}
        {activeTab === 'items' && (
          <Card className="overflow-hidden border-slate-200 shadow-sm">
            <CardHeader className="gap-4 border-b border-slate-100 bg-slate-50/70 p-4">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                <div className="min-w-0 space-y-1">
                  <CardTitle className="text-base font-bold text-slate-900">
                    Physical Intake Verification
                  </CardTitle>
                  <CardDescription className="max-w-3xl text-xs leading-relaxed">
                    Review received quantities and finalized Finance costing by product. Barcode and serial details are available in Goods Receipt Verification above.
                  </CardDescription>
                </div>
                <Badge variant="outline" className="w-fit shrink-0 bg-white font-mono text-[11px]">
                  {preparedItems.length} product {preparedItems.length === 1 ? 'line' : 'lines'}
                </Badge>
              </div>

              <div className="grid grid-cols-1 gap-3 lg:grid-cols-[minmax(0,1fr)_auto] lg:items-center">
                <div className="relative min-w-0">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <Input
                    aria-label="Search intake products"
                    value={intakeSearch}
                    onChange={(event) => setIntakeSearch(event.target.value)}
                    placeholder="Search product, SKU, supplier code, or batch..."
                    className="h-9 pl-9 text-sm"
                  />
                </div>
                <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Filter intake products">
                  <Button
                    size="sm"
                    variant={categoryFilter === 'ALL' ? 'default' : 'outline'}
                    onClick={() => setCategoryFilter('ALL')}
                    className="h-8 text-xs"
                  >
                    All products ({preparedItems.length})
                  </Button>
                  {metrics.totalDamaged > 0 && (
                    <Button
                      size="sm"
                      variant={categoryFilter === 'DAMAGED' ? 'destructive' : 'outline'}
                      onClick={() => setCategoryFilter('DAMAGED')}
                      className="h-8 gap-1.5 border-rose-200 text-xs text-rose-700"
                    >
                      <AlertTriangle className="h-3.5 w-3.5" />
                      Damaged / QC ({preparedItems.filter((item: any) => item.damagedQuantity > 0 || item.rejectedQuantity > 0).length})
                    </Button>
                  )}
                </div>
              </div>
            </CardHeader>

            <CardContent className="space-y-3 p-3 sm:p-4">
              {costingIsAvailable && costingQuery.isError && (
                <div className="flex flex-col gap-2 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900 sm:flex-row sm:items-center sm:justify-between">
                  <span>Finance costing details could not be loaded. Saved batch costing will be shown where available.</span>
                  <Button type="button" size="sm" variant="outline" onClick={() => costingQuery.refetch()} className="w-fit bg-white">
                    Retry costing details
                  </Button>
                </div>
              )}
              {costingIsAvailable && costingQuery.isFetching && !costingQuery.data && (
                <p role="status" className="text-xs text-slate-500">Loading Finance costing details…</p>
              )}

              {filteredItems.length > 0 ? (
                <div className="grid grid-cols-1 gap-3 xl:grid-cols-2">
                  {filteredItems.map((item: any) => {
                    const isExpanded = expandedIntakeItemId === item.intakeKey;
                    const hasDamages = Number(item.damagedQuantity || 0) > 0;
                    const hasRejections = Number(item.rejectedQuantity || 0) > 0;
                    const landedUnitCost = item.id
                      ? landedCostByGrnProductId.get(item.id) ?? item.landedUnitCost
                      : item.landedUnitCost;
                    const hasFloorPercentage = item.minFloorPricePercentage !== undefined && item.minFloorPricePercentage !== null;
                    const hasFloorAmount = item.minimumSellingPrice !== undefined && item.minimumSellingPrice !== null;
                    const hasFloorPrice = grn?.status === 'PRICED' && hasFloorPercentage && hasFloorAmount;

                    return (
                      <article
                        key={item.intakeKey}
                        className={cn(
                          'min-w-0 overflow-hidden rounded-xl border bg-white transition-colors',
                          isExpanded ? 'border-primary/40 shadow-sm' : 'border-slate-200 hover:border-slate-300',
                        )}
                      >
                        <div className="space-y-3 p-3 sm:p-4">
                          <div className="flex min-w-0 items-start justify-between gap-3">
                            <div className="min-w-0 space-y-1">
                              <h3 className="break-words text-sm font-semibold leading-snug text-slate-900">
                                {item.productNameSnapshot || 'Electrical Product'}
                              </h3>
                              <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-slate-500">
                                <span className="break-all font-mono font-medium text-slate-700">{item.skuSnapshot || item.productId}</span>
                                {item.batchNumber && <span className="break-all">Batch: <span className="font-mono">{item.batchNumber}</span></span>}
                              </div>
                              <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                                {item.category === 'SERIAL_TRACKED' ? (
                                  <Badge className="border border-indigo-200 bg-indigo-50 px-1.5 py-0 text-[9px] text-indigo-700">
                                    <Cpu className="mr-1 h-2.5 w-2.5" /> Serial-tracked
                                  </Badge>
                                ) : item.category === 'WIRES_CABLES' ? (
                                  <Badge className="border border-amber-200 bg-amber-50 px-1.5 py-0 text-[9px] text-amber-800">
                                    <Cable className="mr-1 h-2.5 w-2.5" /> {item.cableSpecs?.coreCount || 'Cable'}
                                  </Badge>
                                ) : (
                                  <Badge variant="outline" className="px-1.5 py-0 text-[9px] text-slate-600">
                                    <Zap className="mr-1 h-2.5 w-2.5" /> General electrical
                                  </Badge>
                                )}
                                {hasDamages && <Badge className="border border-amber-200 bg-amber-50 px-1.5 py-0 text-[9px] text-amber-800">Damaged {item.damagedQuantity}</Badge>}
                                {hasRejections && <Badge className="border border-rose-200 bg-rose-50 px-1.5 py-0 text-[9px] text-rose-800">Rejected {item.rejectedQuantity}</Badge>}
                              </div>
                            </div>
                            <div className="shrink-0 rounded-lg bg-slate-50 px-2.5 py-2 text-right">
                              <span className="block text-[9px] font-semibold uppercase tracking-wide text-slate-500">Received</span>
                              <span className="font-mono text-sm font-bold tabular-nums text-slate-900">
                                {Number(item.receivedQuantity || 0).toLocaleString()} <span className="text-[10px] font-medium text-slate-500">{item.uom || 'PCS'}</span>
                              </span>
                            </div>
                          </div>

                          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                            <div className="rounded-lg border border-emerald-100 bg-emerald-50/60 px-2.5 py-2">
                              <span className="block text-[9px] font-semibold uppercase tracking-wide text-emerald-800">Accepted</span>
                              <span className="font-mono text-sm font-bold tabular-nums text-emerald-800">{Number(item.acceptedQuantity || 0).toLocaleString()}</span>
                            </div>
                            <div className="rounded-lg border border-blue-100 bg-blue-50/50 px-2.5 py-2">
                              <span className="block text-[9px] font-semibold uppercase tracking-wide text-blue-800">Current receipt</span>
                              <span className="font-mono text-sm font-bold tabular-nums text-blue-800">{Number(item.receivedQuantity || 0).toLocaleString()}</span>
                            </div>
                            <div className={cn('rounded-lg border px-2.5 py-2', hasDamages ? 'border-amber-100 bg-amber-50/60' : 'border-slate-100 bg-slate-50/70')}>
                              <span className={cn('block text-[9px] font-semibold uppercase tracking-wide', hasDamages ? 'text-amber-800' : 'text-slate-500')}>Damaged</span>
                              <span className={cn('font-mono text-sm font-bold tabular-nums', hasDamages ? 'text-amber-800' : 'text-slate-500')}>{Number(item.damagedQuantity || 0).toLocaleString()}</span>
                            </div>
                            <div className={cn('rounded-lg border px-2.5 py-2', hasRejections ? 'border-rose-100 bg-rose-50/60' : 'border-slate-100 bg-slate-50/70')}>
                              <span className={cn('block text-[9px] font-semibold uppercase tracking-wide', hasRejections ? 'text-rose-800' : 'text-slate-500')}>Rejected</span>
                              <span className={cn('font-mono text-sm font-bold tabular-nums', hasRejections ? 'text-rose-800' : 'text-slate-500')}>{Number(item.rejectedQuantity || 0).toLocaleString()}</span>
                            </div>
                          </div>

                          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4">
                            <div className="rounded-lg border border-slate-200 bg-slate-50/80 px-3 py-2.5">
                              <span className="block text-[10px] font-semibold uppercase tracking-wide text-slate-600">Supplier unit cost</span>
                              <span className="mt-0.5 block break-words font-mono text-sm font-bold tabular-nums text-slate-900">
                                {Number(item.unitCostSnapshot || 0) > 0
                                  ? formatCurrency(Number(item.unitCostSnapshot))
                                  : '—'}
                              </span>
                            </div>
                            <div className="rounded-lg border border-violet-100 bg-violet-50/60 px-3 py-2.5">
                              <span className="block text-[10px] font-semibold uppercase tracking-wide text-violet-800">Final landed cost / unit</span>
                              <span className="mt-0.5 block break-words font-mono text-sm font-bold tabular-nums text-violet-950">
                                {costingIsAvailable && landedUnitCost !== undefined && landedUnitCost !== null
                                  ? formatCurrency(Number(landedUnitCost))
                                  : costingIsAvailable && costingQuery.isFetching
                                    ? 'Loading…'
                                    : 'Not available'}
                              </span>
                            </div>
                            <div className="rounded-lg border border-emerald-100 bg-emerald-50/60 px-3 py-2.5">
                              <span className="block text-[10px] font-semibold uppercase tracking-wide text-emerald-800">Selling price</span>
                              <span className="mt-0.5 block break-words font-mono text-sm font-bold tabular-nums text-emerald-950">
                                {item.currentSellingPrice !== undefined && item.currentSellingPrice !== null
                                  ? formatCurrency(Number(item.currentSellingPrice))
                                  : 'Not set'}
                              </span>
                            </div>
                            <div className="rounded-lg border border-sky-100 bg-sky-50/70 px-3 py-2.5">
                              <span className="block text-[10px] font-semibold uppercase tracking-wide text-sky-800">Minimum floor price</span>
                              {hasFloorPrice ? (
                                <div className="mt-0.5 flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                                  <span className="font-mono text-sm font-bold tabular-nums text-sky-800">{Number(item.minFloorPricePercentage).toLocaleString()}%</span>
                                  <span className="text-[10px] text-slate-500">floor rate</span>
                                  <span className="font-mono text-sm font-bold tabular-nums text-slate-900">{formatCurrency(Number(item.minimumSellingPrice))}</span>
                                </div>
                              ) : (
                                <span className="mt-0.5 block text-xs text-slate-500">
                                  {grn?.status === 'PRICED' ? 'Not available' : 'Available after Finance pricing'}
                                </span>
                              )}
                            </div>
                          </div>

                          <button
                            type="button"
                            aria-expanded={isExpanded}
                            aria-controls={`intake-details-${item.intakeKey}`}
                            onClick={() => setExpandedIntakeItemId(isExpanded ? null : item.intakeKey)}
                            className="flex min-h-9 w-full items-center justify-between gap-2 rounded-lg border border-slate-200 px-3 py-2 text-left text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
                          >
                            <span>{isExpanded ? 'Hide receipt details' : 'View receipt details'}</span>
                            {isExpanded ? <ChevronUp className="h-4 w-4 shrink-0" /> : <ChevronDown className="h-4 w-4 shrink-0" />}
                          </button>

                          {isExpanded && (
                            <div id={`intake-details-${item.intakeKey}`} className="grid grid-cols-2 gap-2 border-t border-slate-100 pt-3 sm:grid-cols-3 lg:grid-cols-4">
                              {[
                                ['Supplier code', item.supplierItemCode || '—'],
                                ['Unit of measure', item.uom || 'PCS'],
                                ['PO quantity', Number(item.expectedQuantity || 0).toLocaleString()],
                                ['Previously received', Number(item.previouslyReceivedQuantity || 0).toLocaleString()],
                                ['Supplier unit cost', formatCurrency(Number(item.unitCostSnapshot || 0))],
                                ['Supplier line value', formatCurrency(Number(item.lineValue || 0))],
                              ].map(([label, value]) => (
                                <div key={label} className="min-w-0 rounded-lg bg-slate-50 px-2.5 py-2">
                                  <span className="block text-[9px] font-semibold uppercase tracking-wide text-slate-500">{label}</span>
                                  <span className="mt-0.5 block break-words text-xs font-medium text-slate-800">{value}</span>
                                </div>
                              ))}
                              {item.category === 'WIRES_CABLES' && item.cableSpecs && (
                                <div className="col-span-2 rounded-lg border border-amber-100 bg-amber-50/60 px-2.5 py-2 sm:col-span-3 lg:col-span-4">
                                  <span className="block text-[9px] font-semibold uppercase tracking-wide text-amber-800">Cable specifications</span>
                                  <span className="mt-0.5 block break-words text-xs text-amber-950">
                                    {[item.cableSpecs.coreCount, item.cableSpecs.conductorSize, item.cableSpecs.voltageGrade].filter(Boolean).join(' · ') || '—'}
                                  </span>
                                </div>
                              )}
                              <p className="col-span-2 text-[10px] leading-relaxed text-slate-500 sm:col-span-3 lg:col-span-4">
                                Unit barcode and serial details are listed in the Goods Receipt Verification section above.
                              </p>
                            </div>
                          )}
                        </div>
                      </article>
                    );
                  })}
                </div>
              ) : (
                <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50/60 px-4 py-10 text-center">
                  <p className="text-sm font-medium text-slate-700">No products found</p>
                  <p className="mt-1 text-xs text-slate-500">
                    {intakeSearch ? 'Try another search term or clear the search.' : 'No products match the selected filter.'}
                  </p>
                  {(intakeSearch || categoryFilter !== 'ALL') && (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => { setIntakeSearch(''); setCategoryFilter('ALL'); }}
                      className="mt-3"
                    >
                      Clear filters
                    </Button>
                  )}
                </div>
              )}
            </CardContent>
          </Card>
        )}

        {/* ── TAB 2: GRN ACTIVITY TIMELINE ── */}
        {activeTab === 'activity' && (
          <GRNActivityTimeline
            records={activityQuery.data}
            isLoading={grn.backendManaged ? activityQuery.isPending : false}
            isError={grn.backendManaged ? activityQuery.isError : false}
            error={activityQuery.error}
            onRetry={
              grn.backendManaged
                ? () => {
                    void activityQuery.refetch();
                  }
                : undefined
            }
            grnNumber={grn.grnNumber || grn.id}
          />
        )}
      </div>

      {/* ───────────────────────────────────────────────────────────────────────── */}
      {/* 5. MODALS & PRINT DIALOGS */}
      {/* ───────────────────────────────────────────────────────────────────────── */}
      {/* Printable Official GRN A4 Dialog */}
      {isPrintModalOpen && (
        <PrintableGRN
          grn={grn}
          open={isPrintModalOpen}
          onOpenChange={setIsPrintModalOpen}
        />
      )}

      {/* Unit Barcode & Sticker Printing Studio Modal */}
      {isBarcodeModalOpen && grn && (
        <UnitBarcodeModal
          isOpen={isBarcodeModalOpen}
          onClose={() => setIsBarcodeModalOpen(false)}
          grnId={grn.backendManaged ? grn.id : undefined}
          items={preparedItems}
          grnNumber={grn.grnNumber || grn.id}
          supplierName={grn.supplierName}
          initialProductId={selectedProductForModal}
          onConfirmLabeled={async (updatedItems) => {
            setGrn((prev) => (prev ? { ...prev, items: updatedItems, barcodesConfirmed: true } : prev));
            toast.success('All unit barcode stickers marked as printed and physically affixed.');
          }}
        />
      )}
    </div>
  );
}
