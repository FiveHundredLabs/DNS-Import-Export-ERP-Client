import { useState, useEffect, useMemo, useRef } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useNavigationContext } from '../../hooks/useSmartBack';
import { useAuth } from '../../hooks/useAuth';
import { useQuotations } from '../../hooks/useQuotations';
import { quotationsApi } from '../../api/quotations/quotations.api';
import { customerService } from '../../services/CustomerService';
import { productService } from '../../services/ProductService';
import { productsApi } from '../../api/products/products.api';
import { useCreditTermsConfig } from '../../api/credit-terms/credit-terms.hooks';
import {
  useKeyboardShortcuts,
  usePageShortcuts,
  type ShortcutItem,
} from '../../hooks/useKeyboardShortcuts';
import { toast } from 'sonner';
import { Customer } from '../../types/customer';
import { Product } from '../../types/product';
import { StockBatch } from '../../types/inventory';
import { CustomerSelector } from '../../components/selectors/CustomerSelector';
import { CustomerSummaryCard } from '../../components/selectors/CustomerSummaryCard';
import {
  DocumentLineItemsTable,
  type SalesDocumentLineRow,
} from '../../components/common/DocumentLineItemsTable';
import { PageHeader } from '../../components/common/PageHeader';
import { StatusBadge } from '../../components/common/StatusBadge';
import { FormSection } from '../../components/common/FormSection';
import { FormField } from '../../components/common/FormField';
import { DocumentActionBar } from '../../components/common/DocumentActionBar';
import { Card, CardHeader, CardTitle, CardContent } from '../../components/ui/card';
import { Button } from '../../components/ui/button';
import { ConfirmButton } from '../../components/ui/confirm-button';
import { Input } from '../../components/ui/input';
import { Badge } from '../../components/ui/badge';
import { formatCurrency } from '../../utils/formatters';
import { cn } from '../../utils/cn';
import {
  getVisibleQuantityError,
  toSafeCalculationQuantity,
  validateLineQuantity,
  type QuantityInputValue,
} from '../../utils/quantityValidation';
import {
  evaluateCustomerProductDiscount,
  getProductDiscountLevels,
  getAllowedDiscountLevels,
  getMaxAllowedDiscount,
  normalizeCustomerLoyaltyLevel,
} from '../../rules/discountRules';
import {
  AlertTriangle,
  CheckCircle,
  Building2,
  Calendar,
  Save,
  Send,
  ShieldAlert,
  FileText,
} from 'lucide-react';

interface LocalItem {
  id: string;
  product: Product;
  quantity: QuantityInputValue;
  discountPercentage: number;
  selectedBatchId?: string;
  selectedBatchNumber?: string;
}

export function QuotationCreateEditPage() {
  const navigate = useNavigate();
  const { id } = useParams<{ id: string }>();
  const [searchParams] = useSearchParams();
  const { currentUser, refreshCurrentUser } = useAuth();

  useEffect(() => {
    if (currentUser?.role === 'AREA_MANAGER') {
      void refreshCurrentUser();
    }
  }, [currentUser?.id, currentUser?.role, refreshCurrentUser]);
  const { createQuotation, updateQuotation } = useQuotations();
  const { data: creditConfig } = useCreditTermsConfig();
  const productSearchRef = useRef<HTMLInputElement | null>(null);

  const isEdit = Boolean(id);
  const { goBack, goBackToParent, getParentReturnState } = useNavigationContext(
    isEdit && id ? `/quotations/${id}` : '/quotations',
  );

  const [selectedCustomer, setSelectedCustomer] = useState<Customer | null>(null);
  const [isCustomerSelectorOpen, setIsCustomerSelectorOpen] = useState(false);
  const [items, setItems] = useState<LocalItem[]>([]);
  const [liveBatchesByProduct, setLiveBatchesByProduct] = useState<Record<string, StockBatch[]>>({});
  const [savedTaxConfig, setSavedTaxConfig] = useState<{ taxEnabled: boolean; taxRate: number } | null>(null);
  const [creditDays, setCreditDays] = useState<number>(30);
  const [validUntil, setValidUntil] = useState(
    new Date(Date.now() + 30 * 86400000).toISOString().split('T')[0]
  );
  const [notes, setNotes] = useState('');
  const [terms, setTerms] = useState(
    'Standard 30 days payment terms upon delivery. Goods warranty as specified per manufacturer guidelines.'
  );
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [pageLoading, setPageLoading] = useState(true);
  const [formError, setFormError] = useState<string | null>(null);
  const [showValidationErrors, setShowValidationErrors] = useState(false);

  const loadActiveBatchesForProduct = async (product: Product): Promise<StockBatch[]> => {
    try {
      const res = await productsApi.getOrderableBatches(product.id);
      const activeOnly: StockBatch[] = (res.batches ?? []).map((b) => ({
          id: b.id,
          batchNumber: b.batchNumber,
          productId: product.id,
          productName: product.name,
          sku: product.sku,
          grnId: '',
          grnNumber: b.grn.grnNumber,
          warehouseId: 'WH-MAIN',
          receivedDate: b.receivedDate,
          initialQuantity: b.initialQuantity,
          availableQuantity: b.availableQuantity,
          unitCost: b.unitCost,
          sellingPrice: b.sellingPrice,
          minFloorPricePercentage: b.minFloorPricePercentage,
          status: 'ACTIVE' as const,
        }))
        .sort((a, b) => {
          const timeA = a.receivedDate ? new Date(a.receivedDate).getTime() : Number.MAX_SAFE_INTEGER;
          const timeB = b.receivedDate ? new Date(b.receivedDate).getTime() : Number.MAX_SAFE_INTEGER;
          if (timeA !== timeB) return timeA - timeB;
          return (a.batchNumber || '').localeCompare(b.batchNumber || '');
        });
      setLiveBatchesByProduct((prev) => ({ ...prev, [product.id]: activeOnly }));
      return activeOnly;
    } catch {
      setLiveBatchesByProduct((prev) => ({ ...prev, [product.id]: [] }));
      return [];
    }
  };

  // Load customer or existing quotation if editing
  useEffect(() => {
    async function loadInitialData() {
      try {
        setPageLoading(true);
        if (isEdit && id) {
          const existing = await quotationsApi.getById(id);
          if (!existing) {
            setFormError('Quotation not found.');
            return;
          }
          if (existing.status !== 'DRAFT') {
            setFormError(`Only DRAFT quotations can be edited. Current status is ${existing.status}`);
            return;
          }

          if (existing.taxEnabled !== undefined) {
            setSavedTaxConfig({
              taxEnabled: existing.taxEnabled,
              taxRate: existing.taxRatePercentage ?? (existing.taxEnabled ? 18 : 0),
            });
          }

          const cust = await customerService.getCustomer(existing.customerId);
          if (cust) setSelectedCustomer(cust);

          setValidUntil(existing.validUntil);
          setCreditDays(
            existing.creditDays ??
              cust?.commercialTerms?.creditDays ??
              cust?.creditPeriod ??
              creditConfig?.defaultCreditDays ??
              30,
          );
          setNotes(existing.notes || '');
          setTerms(existing.termsAndConditions || terms);

          const localItems: LocalItem[] = [];
          for (const it of existing.items) {
            const prod = await productService.getProduct(it.productId);
            if (prod) {
              await loadActiveBatchesForProduct(prod);
              localItems.push({
                id: it.id,
                product: prod,
                quantity: it.quantity,
                discountPercentage: it.discountPercentage,
                selectedBatchId: it.stockBatchId ?? undefined,
                selectedBatchNumber: it.batchNumberSnapshot ?? undefined,
              });
            }
          }
          setItems(localItems);
        } else {
          const queryCustId = searchParams.get('customerId');
          if (queryCustId) {
            const cust = await customerService.getCustomer(queryCustId);
            if (cust) {
              if (currentUser.role === 'SALES_REP' && cust.assignedRepId && cust.assignedRepId !== currentUser.id) {
                setFormError('Selected customer is not in your assigned sales territory.');
              } else if (currentUser.role === 'AREA_MANAGER' && currentUser.areaId && cust.areaId !== currentUser.areaId) {
                setFormError('Selected customer is outside your assigned area.');
              } else {
                setSelectedCustomer(cust);
                setCreditDays(
                  cust.commercialTerms?.creditDays ??
                    cust.creditPeriod ??
                    creditConfig?.defaultCreditDays ??
                    30,
                );
                if (cust.commercialTerms?.paymentTermNotes) {
                  setTerms(cust.commercialTerms.paymentTermNotes);
                }
              }
            }
          }
        }
      } catch (err: unknown) {
        setFormError(err instanceof Error ? err.message : 'Error loading quotation data.');
      } finally {
        setPageLoading(false);
      }
    }

    loadInitialData();
  }, [id, isEdit, searchParams, currentUser]);

  const handleCustomerSelect = (customer: Customer) => {
    if (currentUser.role === 'SALES_REP' && customer.assignedRepId && customer.assignedRepId !== currentUser.id) {
      setFormError(`Cannot select ${customer.name}: this customer is assigned to another representative.`);
      return;
    }
    if (
      currentUser.role === 'AREA_MANAGER' &&
      (!currentUser.areaId || customer.areaId !== currentUser.areaId)
    ) {
      setFormError(`Cannot select ${customer.name}: this customer belongs to another area.`);
      return;
    }
    setFormError(null);
    setSelectedCustomer(customer);
    setCreditDays(
      customer.commercialTerms?.creditDays ??
        customer.creditPeriod ??
        creditConfig?.defaultCreditDays ??
        30,
    );
    setIsCustomerSelectorOpen(false);
    if (customer.commercialTerms?.paymentTermNotes) {
      setTerms(customer.commercialTerms.paymentTermNotes);
    }
  };

  const handleAddProduct = async (product: Product) => {
    const activeBatches = await loadActiveBatchesForProduct(product);
    const oldestAvailableBatch =
      activeBatches.find((b) => (b.availableQuantity ?? 0) > 0) ?? activeBatches[0];
    setItems([
      ...items,
      {
        id: `tmp-${Date.now()}-${items.length}`,
        product,
        quantity: '',
        discountPercentage: 0,
        selectedBatchId: oldestAvailableBatch?.id,
        selectedBatchNumber: oldestAvailableBatch?.batchNumber,
      },
    ]);
  };

  const handleSelectBatch = (index: number, batchId: string) => {
    const updated = [...items];
    const item = updated[index];
    if (batchId === 'DEFAULT') {
      updated[index] = {
        ...item,
        selectedBatchId: undefined,
        selectedBatchNumber: undefined,
      };
    } else {
      const productBatches = liveBatchesByProduct[item.product.id] ?? [];
      const batch = productBatches.find((b) => b.id === batchId);
      if (batch) {
        const clampedQty: QuantityInputValue =
          typeof item.quantity === 'number' &&
          batch.availableQuantity > 0 &&
          item.quantity > batch.availableQuantity
            ? batch.availableQuantity
            : item.quantity;
        if (clampedQty !== item.quantity) {
          toast.info(
            `Quantity adjusted to ${clampedQty} ${item.product.uomCode || 'units'} to match selected batch ${batch.batchNumber} stock.`
          );
        }
        updated[index] = {
          ...item,
          quantity: clampedQty,
          selectedBatchId: batch.id,
          selectedBatchNumber: batch.batchNumber,
        };
      }
    }
    setItems(updated);
  };

  const handleQuantityChange = (index: number, value: QuantityInputValue) => {
    const updated = [...items];
    const item = updated[index];
    let safeValue: QuantityInputValue = value;
    if (typeof value === 'number' && Number.isInteger(value) && value > 0) {
      const productBatches = liveBatchesByProduct[item.product.id] ?? [];
      const selectedBatch = item.selectedBatchId
        ? productBatches.find((b) => b.id === item.selectedBatchId) ?? null
        : null;
      const maxAllowed = selectedBatch?.availableQuantity ?? 0;
      if (maxAllowed > 0 && value > maxAllowed) {
        safeValue = maxAllowed;
        toast.warning(
          `Quantity capped at ${maxAllowed} ${item.product.uomCode || 'units'} (available in selected batch).`
        );
      }
    }
    updated[index] = { ...item, quantity: safeValue };
    setItems(updated);
    setFormError(null);
  };

  const handleDiscountChange = (index: number, value: number) => {
    const updated = [...items];
    updated[index] = { ...updated[index], discountPercentage: value };
    setItems(updated);
  };

  const handleRemoveItem = (index: number) => {
    setItems(items.filter((_, i) => i !== index));
  };

  // Quotations operate non-VAT by default (matching Sales Orders), decoupled from browser localStorage.
  // Only legacy DRAFT quotations originally saved with taxEnabled=true preserve their saved tax configuration.
  const effectiveTaxEnabled = isEdit && savedTaxConfig !== null ? savedTaxConfig.taxEnabled : false;
  const effectiveTaxRate =
    isEdit && savedTaxConfig !== null && savedTaxConfig.taxEnabled ? savedTaxConfig.taxRate : 0;

  // Calculations & Validations per line item
  const calculatedItems = useMemo(() => {
    return items.map((it) => {
      const productBatches = liveBatchesByProduct[it.product.id] ?? [];
      const selectedBatch = it.selectedBatchId
        ? productBatches.find((b) => b.id === it.selectedBatchId) ?? null
        : null;
      const unitPrice = selectedBatch?.sellingPrice ?? 0;
      const safeQty = toSafeCalculationQuantity(it.quantity);
      const subtotal = unitPrice * safeQty;
      const discountRate = Math.max(0, Math.min(100, it.discountPercentage || 0));
      const discountAmount = (subtotal * discountRate) / 100;
      const net = subtotal - discountAmount;
      const taxAmount = effectiveTaxEnabled ? Math.round(((net * effectiveTaxRate) / 100) * 100) / 100 : 0;
      const total = net + taxAmount;

      const configuredLevels = getProductDiscountLevels(it.product);
      const availableLevels = getAllowedDiscountLevels(it.product, selectedCustomer);
      const maxAllowed = getMaxAllowedDiscount(it.product, selectedCustomer);

      const loyaltyEval = evaluateCustomerProductDiscount({
        product: it.product,
        customer: selectedCustomer,
        requestedDiscountPercentage: discountRate,
        userRole: currentUser.role,
      });

      const evalResult = {
        ...loyaltyEval,
        requiresSpecialApproval: loyaltyEval.requiresApproval,
      };

      const availableStock = selectedBatch
        ? selectedBatch.availableQuantity
        : Math.max(0, (it.product.stockOnHand ?? 0) - (it.product.damagedStock ?? 0));

      const costPrice = selectedBatch
        ? selectedBatch.unitCost > 0
          ? selectedBatch.unitCost
          : it.product.pricing.costPrice ?? 0
        : it.product.pricing.latestBatchCostPrice ??
          it.product.pricing.costPrice ??
          0;
      const rawFloorPct = selectedBatch
        ? selectedBatch.minFloorPricePercentage ??
          it.product.pricing.minFloorPricePercentage ??
          it.product.minFloorPricePercentage ??
          0
        : it.product.pricing.minFloorPricePercentage ??
          it.product.minFloorPricePercentage ??
          it.product.pricing.latestBatchFloorPct ??
          0;
      const safeFloorPct = Math.max(0, Number(rawFloorPct) || 0);
      const floorPrice =
        costPrice > 0 ? Number((costPrice * (1 + safeFloorPct / 100)).toFixed(4)) : 0;
      const netUnitPrice = Number((unitPrice * (1 - discountRate / 100)).toFixed(4));
      const isBelowFloor = floorPrice > 0 && unitPrice > 0 && netUnitPrice < floorPrice;

      return {
        ...it,
        unitPrice,
        netUnitPrice,
        floorPrice,
        isBelowFloor,
        subtotal,
        discountRate,
        discountAmount,
        taxAmount,
        total,
        evalResult,
        configuredLevels,
        availableLevels,
        maxAllowed,
        productBatches,
        availableStock,
      };
    });
  }, [items, selectedCustomer, currentUser, effectiveTaxEnabled, effectiveTaxRate, liveBatchesByProduct]);

  const floorBreachedItems = useMemo(
    () =>
      calculatedItems
        .filter((it) => it.isBelowFloor)
        .map((it) => ({
          id: it.id,
          product: it.product,
          netUnitPrice: it.netUnitPrice,
          floorPrice: it.floorPrice,
          deficit: Number(Math.max(0, it.floorPrice - it.netUnitPrice).toFixed(2)),
        })),
    [calculatedItems],
  );
  const hasFloorViolation = floorBreachedItems.length > 0;

  const customerConfiguredCreditDays =
    selectedCustomer?.commercialTerms?.creditDays ??
    selectedCustomer?.creditPeriod ??
    creditConfig?.defaultCreditDays ??
    30;
  const creditDaysExceeded = Boolean(selectedCustomer) && creditDays > customerConfiguredCreditDays;

  const totals = useMemo(() => {
    const grossSubtotal = calculatedItems.reduce((acc, it) => acc + it.subtotal, 0);
    const totalDiscount = calculatedItems.reduce((acc, it) => acc + it.discountAmount, 0);
    const totalTax = calculatedItems.reduce((acc, it) => acc + it.taxAmount, 0);
    const grandTotal = calculatedItems.reduce((acc, it) => acc + it.total, 0);
    const discountRequiresApproval = calculatedItems.some((it) => it.evalResult.requiresSpecialApproval);
    const anyRequiresApproval = discountRequiresApproval || creditDaysExceeded;

    return {
      grossSubtotal,
      totalDiscount,
      totalTax,
      grandTotal,
      discountRequiresApproval,
      creditDaysExceeded,
      anyRequiresApproval,
    };
  }, [calculatedItems, creditDaysExceeded]);

  const validateQuotationBeforeSubmit = (): boolean => {
    setFormError(null);
    setShowValidationErrors(true);

    if (!selectedCustomer) {
      const msg = 'Please select a customer for this quotation.';
      setFormError(msg);
      toast.error(msg);
      return false;
    }
    if (items.length === 0) {
      const msg = 'Please add at least one product line item.';
      setFormError(msg);
      toast.error(msg);
      return false;
    }
    for (const it of items) {
      const quantityError = validateLineQuantity(it.quantity);
      if (quantityError) {
        setFormError(quantityError);
        toast.error(quantityError);
        return false;
      }
    }
    if (items.some((it) => !it.selectedBatchId)) {
      const msg = 'Select an eligible stock batch for every product line.';
      setFormError(msg);
      toast.error(msg);
      return false;
    }
    const lineKeys = items.map((it) => `${it.product.id}:${it.selectedBatchId}`);
    if (new Set(lineKeys).size !== lineKeys.length) {
      const msg = 'Each product and batch combination can appear once. Combine quantities on the same batch line or choose a different batch.';
      setFormError(msg);
      toast.error(msg);
      return false;
    }
    for (const it of items) {
      const productBatches = liveBatchesByProduct[it.product.id] ?? [];
      const selectedBatch = it.selectedBatchId
        ? productBatches.find((b) => b.id === it.selectedBatchId) ?? null
        : null;
      const maxAllowed = selectedBatch?.availableQuantity ?? 0;
      const numericQty = Number(it.quantity);
      if (maxAllowed > 0 && numericQty > maxAllowed) {
        const msg = `Quantity for "${it.product.name}" (${numericQty}) cannot exceed available stock (${maxAllowed} ${it.product.uomCode || 'units'}).`;
        setFormError(msg);
        toast.error(msg);
        return false;
      }
    }

    if (floorBreachedItems.length > 0) {
      const first = floorBreachedItems[0];
      const msg = `Minimum Floor Price violation on "${first.product.name}": Net unit price (${formatCurrency(first.netUnitPrice)}) is below Minimum Floor Price (${formatCurrency(first.floorPrice)}). No role can sell below Minimum Floor Price.`;
      setFormError(msg);
      toast.error(msg);
      return false;
    }

    return true;
  };

  const handleSubmit = async (saveAsDraft: boolean) => {
    if (!validateQuotationBeforeSubmit() || !selectedCustomer) {
      return;
    }

    try {
      setIsSubmitting(true);
      setFormError(null);

      const itemsPayload = items.map((it) => ({
        productId: it.product.id,
        stockBatchId: it.selectedBatchId || '',
        quantity: Number(it.quantity),
        requestedDiscountPercentage: Math.max(0, it.discountPercentage),
      }));

      if (isEdit && id) {
        await updateQuotation(id, {
          customerId: selectedCustomer.id,
          items: itemsPayload,
          validUntil,
          creditDays,
          taxEnabled: effectiveTaxEnabled,
          taxRatePercentage: effectiveTaxRate,
          notes,
          termsAndConditions: terms,
          saveAsDraft,
        });
        navigate(`/quotations/${id}`, { state: getParentReturnState() });
      } else {
        const created = await createQuotation({
          customerId: selectedCustomer.id,
          salesRepId: currentUser.id,
          items: itemsPayload,
          validUntil,
          creditDays,
          taxEnabled: false,
          taxRatePercentage: 0,
          notes,
          termsAndConditions: terms,
          saveAsDraft,
        });
        navigate(`/quotations/${created.id}`);
      }
    } catch (err: unknown) {
      setFormError(err instanceof Error ? err.message : 'Failed to save quotation.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const lineItemRows: SalesDocumentLineRow[] = useMemo(() => {
    const loyaltyLabel = normalizeCustomerLoyaltyLevel(selectedCustomer);
    return calculatedItems.map((it) => {
      const eligibleBatches = it.productBatches.filter(
        (b) => b.status === 'ACTIVE' && b.availableQuantity > 0,
      );
      const selectedBatch = it.selectedBatchId
        ? eligibleBatches.find((b) => b.id === it.selectedBatchId) ?? null
        : null;
      const selectedBatchAvailable = selectedBatch?.availableQuantity ?? 0;
      const totalEligibleAvailable = eligibleBatches.reduce(
        (sum, b) => sum + Math.max(0, b.availableQuantity),
        0,
      );

      return {
        id: it.id,
        productName: it.product.name,
        sku: it.product.sku,
        uomCode: it.product.uomCode || 'PCS',
        selectedBatchId: it.selectedBatchId,
        selectedBatchNumber: it.selectedBatchNumber,
        selectedBatchAvailable,
        totalEligibleAvailable,
        eligibleBatches: eligibleBatches.map((b) => ({
          id: b.id,
          batchNumber: b.batchNumber,
          availableQuantity: b.availableQuantity,
          sellingPrice: b.sellingPrice,
        })),
        unitPrice: it.unitPrice,
        quantity: it.quantity,
        quantityError: getVisibleQuantityError(it.quantity, showValidationErrors),
        discountPercentage: it.discountPercentage,
        discountAmount: it.discountAmount,
        lineTotal: it.total,
        configuredDiscountLevels: it.configuredLevels,
        allowedDiscountLevels: it.availableLevels,
        isExcessDiscount: it.evalResult.requiresSpecialApproval,
        discountTooltip: `Permitted for ${loyaltyLabel}`,
        isBelowFloor: it.isBelowFloor,
        floorPrice: it.floorPrice,
        enforceBatchStockCap: true,
      };
    });
  }, [calculatedItems, selectedCustomer, showValidationErrors]);

  const quotationShortcuts: ShortcutItem[] = useMemo(
    () => [
      { keys: ['Alt', 'A'], description: 'Focus product search to add an item' },
      { keys: ['Alt', 'S'], description: 'Save quotation as draft' },
      { keys: ['Ctrl', 'Enter'], description: 'Generate / submit quotation' },
      { keys: ['↑', '↓', 'Enter'], description: 'Navigate and select from product dropdown' },
      { keys: ['Esc'], description: 'Close open dropdown or selector' },
    ],
    [],
  );

  usePageShortcuts(quotationShortcuts, 'Quotation', !pageLoading);

  useKeyboardShortcuts(
    [
      {
        key: 'a',
        alt: true,
        allowInInputs: true,
        handler: () => {
          productSearchRef.current?.focus();
          productSearchRef.current?.select();
        },
      },
      {
        key: 's',
        alt: true,
        allowInInputs: true,
        enabled: !isSubmitting && Boolean(selectedCustomer) && items.length > 0,
        handler: () => {
          void handleSubmit(true);
        },
      },
      {
        key: 'Enter',
        ctrlOrMeta: true,
        allowInInputs: true,
        enabled: !isSubmitting && Boolean(selectedCustomer) && items.length > 0,
        handler: () => {
          void handleSubmit(false);
        },
      },
      {
        key: 'Escape',
        allowInInputs: true,
        enabled: isCustomerSelectorOpen,
        handler: () => setIsCustomerSelectorOpen(false),
      },
    ],
    !pageLoading,
  );

  if (pageLoading) {
    return <div className="p-8 text-center text-xs text-slate-500">Loading quotation editor...</div>;
  }

  return (
    <div className="space-y-6 pb-24">
      {/* Canonical Page Header */}
      <PageHeader
        title={isEdit ? 'Edit Draft Quotation' : 'Create New Quotation'}
        breadcrumbs={[
          { label: 'Quotations', href: '/quotations' },
          { label: isEdit ? 'Edit Draft' : 'New Quotation' },
        ]}
        onBack={() => (isEdit && id ? goBackToParent(`/quotations/${id}`) : goBack())}
        badge={
          <StatusBadge
            status={isEdit ? 'DRAFT' : 'NEW'}
            label={isEdit ? 'Draft' : 'New'}
          />
        }
      />

      {formError && (
        <div className="rounded-lg bg-rose-50 border border-rose-200 p-3 text-xs text-rose-700 flex items-center gap-2">
          <AlertTriangle className="h-4 w-4 shrink-0 text-rose-600" />
          <span>{formError}</span>
        </div>
      )}

      {/* Top Details Grid: Customer + Commercial Terms */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* Customer Information */}
        <FormSection
          title="Customer & Commercial Terms"
          icon={Building2}
          overflowVisible
        >
          {selectedCustomer && !isCustomerSelectorOpen ? (
            <CustomerSummaryCard
              customer={selectedCustomer}
              onChangeCustomer={() => setIsCustomerSelectorOpen(true)}
            />
          ) : (
            <div className="space-y-2">
              {selectedCustomer && (
                <div className="flex justify-end">
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => setIsCustomerSelectorOpen(false)}
                    className="text-xs h-7 text-slate-500"
                  >
                    Cancel
                  </Button>
                </div>
              )}
              <CustomerSelector
                onSelect={handleCustomerSelect}
                selectedCustomerId={selectedCustomer?.id}
                assignedRepId={currentUser.role === 'SALES_REP' ? currentUser.id : undefined}
                areaId={currentUser.role === 'AREA_MANAGER' ? currentUser.areaId : undefined}
              />
            </div>
          )}
        </FormSection>

        {/* Validity & Commercial Terms */}
        <FormSection
          title="Document Validity & Terms"
          icon={Calendar}
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <FormField label="Valid Until Date" required>
              <Input
                type="date"
                value={validUntil}
                onChange={(e) => setValidUntil(e.target.value)}
                className="h-8 text-xs font-mono"
              />
            </FormField>

            <FormField label={`Credit Days (Customer Limit: ${customerConfiguredCreditDays}d)`}>
              <Input
                type="number"
                min={0}
                max={365}
                value={creditDays}
                onChange={(e) => setCreditDays(Math.max(0, Math.min(365, parseInt(e.target.value, 10) || 0)))}
                className={cn(
                  'h-8 text-xs font-mono',
                  creditDaysExceeded ? 'border-amber-400 bg-amber-50/40 text-amber-900' : '',
                )}
              />
              {creditDaysExceeded && (
                <p className="text-[10px] text-amber-700 mt-1 font-medium">
                  Exceeds customer configured {customerConfiguredCreditDays} credit days — Sales Manager approval required.
                </p>
              )}
            </FormField>

            <div className="sm:col-span-2">
              <FormField label="Payment & Delivery Terms">
                <textarea
                  value={terms}
                  onChange={(e) => setTerms(e.target.value)}
                  rows={3}
                  className="w-full rounded-md border border-slate-200 p-2 text-xs focus:ring-1 focus:ring-primary font-sans"
                  placeholder="Standard payment terms..."
                />
              </FormField>
            </div>
          </div>
        </FormSection>
      </div>

      {/* Full-Width Product Line Items Section */}
      <DocumentLineItemsTable
        mode="sales"
        title="Product Line Items"
        emptyMessage="No product line items added yet. Search by product name, SKU, or barcode above to add items from the central catalog."
        searchPlaceholder="Search & add product by name, SKU, or barcode..."
        searchInputRef={productSearchRef}
        rows={lineItemRows}
        onAddProduct={handleAddProduct}
        onSelectBatch={handleSelectBatch}
        onQuantityChange={handleQuantityChange}
        onDiscountChange={handleDiscountChange}
        onRemoveLine={handleRemoveItem}
      />

      {/* Bottom Remarks & Financial Summary Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* Remarks */}
        <FormSection
          title="Internal Remarks"
          description="Fulfillment instructions and commercial notes"
          icon={FileText}
        >
          <FormField label="Internal Notes (Optional)">
            <textarea
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Delivery schedule, customer specifications, or internal instructions..."
              rows={4}
              className="w-full rounded-md border border-slate-200 p-2 text-xs focus:ring-1 focus:ring-primary"
            />
          </FormField>
        </FormSection>

        {/* Pricing Summary */}
        <Card className="border-slate-200 shadow-2xs">
          <CardHeader className="py-3 px-4 border-b border-slate-100">
            <CardTitle className="text-sm font-semibold text-slate-800">
              Quotation Financial Summary
            </CardTitle>
          </CardHeader>
          <CardContent className="p-4 space-y-3">
            <div className="space-y-2 text-xs">
              <div className="flex justify-between text-slate-600">
                <span>Gross Subtotal:</span>
                <span className="font-mono tabular-nums font-medium">{formatCurrency(totals.grossSubtotal)}</span>
              </div>

              <div className="flex justify-between text-emerald-600">
                <span>Total Discount:</span>
                <span className="font-mono tabular-nums font-medium">- {formatCurrency(totals.totalDiscount)}</span>
              </div>

              {effectiveTaxEnabled && totals.totalTax > 0 && (
                <div className="flex justify-between text-slate-600">
                  <span>VAT ({effectiveTaxRate}%):</span>
                  <span className="font-mono tabular-nums font-medium">+ {formatCurrency(totals.totalTax)}</span>
                </div>
              )}

              <div className="border-t border-slate-200 pt-2 flex justify-between font-semibold text-sm text-slate-900">
                <span>Grand Total:</span>
                <span className="text-primary font-mono font-semibold tabular-nums">{formatCurrency(totals.grandTotal)}</span>
              </div>
            </div>

            {/* Floor violation or Approval status banner */}
            {hasFloorViolation ? (
              <div
                role="alert"
                className="rounded-lg bg-rose-50 border border-rose-300 p-2.5 text-xs text-rose-900 flex items-start gap-2"
              >
                <AlertTriangle className="h-4 w-4 text-rose-600 shrink-0 mt-0.5" />
                <div>
                  <span className="font-bold block text-rose-950">
                    Minimum Floor Price Violation (Submission Blocked)
                  </span>
                  <span className="text-[11px] text-rose-800 block mt-0.5">
                    {floorBreachedItems.length} line item(s) fall below the batch Minimum Floor Price. Quotations below floor price are strictly blocked for all roles:
                  </span>
                  <ul className="list-disc pl-4 mt-1 space-y-0.5 font-mono text-[11px] text-rose-900">
                    {floorBreachedItems.map((breach) => (
                      <li key={breach.id}>
                        <strong className="font-sans">{breach.product.name}:</strong>{' '}
                        {formatCurrency(breach.netUnitPrice)} &lt; {formatCurrency(breach.floorPrice)}
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            ) : totals.anyRequiresApproval ? (
              <div className="rounded-lg bg-amber-50 border border-amber-200 p-2.5 text-xs text-amber-900 flex items-start gap-2">
                <ShieldAlert className="h-4 w-4 text-amber-600 shrink-0 mt-0.5" />
                <div>
                  <span className="font-semibold block">Sales Manager Approval Required</span>
                  <span className="text-[11px] text-amber-800">
                    {totals.creditDaysExceeded && totals.discountRequiresApproval
                      ? 'Credit days exceed customer limit and product discounts exceed loyalty allowance. Issuing will route to Sales Manager for approval.'
                      : totals.creditDaysExceeded
                      ? `Requested credit days (${creditDays}d) exceed customer configured ${customerConfiguredCreditDays}d limit. Issuing will route to Sales Manager for approval.`
                      : 'Product discounts exceed customer loyalty allowance. Issuing will route to Sales Manager for approval.'}
                  </span>
                </div>
              </div>
            ) : (
              <div className="rounded-lg bg-emerald-50 border border-emerald-200 p-2.5 text-xs text-emerald-900 flex items-center gap-2">
                <CheckCircle className="h-4 w-4 text-emerald-600 shrink-0" />
                <span className="text-[11px] text-emerald-800 font-medium">
                  Within customer credit days and loyalty discount limits. Quotation will be issued directly without approval.
                </span>
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Sticky Document Action Bar */}
      <DocumentActionBar
        status={
          hasFloorViolation ? (
            <Badge variant="destructive" className="text-xs">Below Minimum Floor Price</Badge>
          ) : totals.anyRequiresApproval ? (
            <Badge variant="warning" className="text-xs">Approval Required</Badge>
          ) : (
            <Badge variant="success" className="text-xs">Standard Authority</Badge>
          )
        }
        summary={
          <div className="text-right">
            <span className="text-xs text-slate-500 mr-2">Grand Total:</span>
            <span className="text-base font-bold font-mono text-primary tabular-nums">
              {formatCurrency(totals.grandTotal)}
            </span>
          </div>
        }
        rightActions={
          <>
            <ConfirmButton
              type="button"
              variant="outline"
              size="sm"
              confirmTitle="Save Draft Quotation"
              confirmMessage="Save quotation as draft? You can return and modify pricing or line items later."
              confirmText="Save Draft"
              beforeOpen={validateQuotationBeforeSubmit}
              onConfirm={() => handleSubmit(true)}
              disabled={isSubmitting || !selectedCustomer || items.length === 0 || hasFloorViolation}
              shortcut={['Alt', 'S']}
              shortcutLabel="Save as Draft"
              className="gap-1.5 font-medium cursor-pointer"
            >
              <Save className="h-3.5 w-3.5" />
              <span>Save as Draft</span>
            </ConfirmButton>
            <ConfirmButton
              type="button"
              size="sm"
              confirmTitle={totals.anyRequiresApproval ? 'Submit Quotation for Sales Manager Approval' : 'Issue Quotation'}
              confirmMessage={
                totals.anyRequiresApproval
                  ? `Quotation exceeds configured credit days or customer loyalty discount limits. Submit to Sales Manager for approval?`
                  : `Issue official quotation totaling ${formatCurrency(totals.grandTotal)} directly without approval?`
              }
              confirmText={totals.anyRequiresApproval ? 'Submit for Approval' : 'Issue Quotation'}
              beforeOpen={validateQuotationBeforeSubmit}
              onConfirm={() => handleSubmit(false)}
              disabled={isSubmitting || !selectedCustomer || items.length === 0 || hasFloorViolation}
              shortcut={['Ctrl', 'Enter']}
              shortcutLabel={totals.anyRequiresApproval ? 'Submit for Approval' : 'Generate Quotation'}
              className="bg-primary hover:bg-primary-hover text-primary-foreground gap-1.5 font-semibold cursor-pointer shadow-xs"
            >
              <Send className="h-3.5 w-3.5" />
              <span>
                {isSubmitting
                  ? 'Submitting...'
                  : totals.anyRequiresApproval
                  ? 'Submit for Approval'
                  : 'Generate Quotation'}
              </span>
            </ConfirmButton>
          </>
        }
      />
    </div>
  );
}
