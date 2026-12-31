import { useState, useEffect, useMemo, useRef } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useNavigationContext } from '../../hooks/useSmartBack';
import { useAuth } from '../../hooks/useAuth';
import { useOrders } from '../../hooks/useOrders';
import { customerService } from '../../services/CustomerService';
import { productService } from '../../services/ProductService';
import { quotationsApi } from '../../api/quotations/quotations.api';
import { toast } from 'sonner';
import { Customer } from '../../types/customer';
import { Product } from '../../types/product';
import { SalesOrder } from '../../types/order';
import { ordersApi } from '../../api/orders/orders.api';
import { useApproveOrder } from '../../api/orders/orders.hooks';
import { CustomerSelector } from '../../components/selectors/CustomerSelector';
import { CustomerSummaryCard } from '../../components/selectors/CustomerSummaryCard';
import { DocumentActionBar } from '../../components/common/DocumentActionBar';
import {
  DocumentLineItemsTable,
  type SalesDocumentLineRow,
} from '../../components/common/DocumentLineItemsTable';
import { PageHeader } from '../../components/common/PageHeader';
import { FormSection } from '../../components/common/FormSection';
import { FormField } from '../../components/common/FormField';
import { StatCard } from '../../components/common/StatCard';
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
import { evaluateOrderApproval, canApproveOrder } from '../../rules/orderRules';
import { useCreditTermsConfig } from '../../api/credit-terms/credit-terms.hooks';
import {
  useKeyboardShortcuts,
  usePageShortcuts,
  type ShortcutItem,
} from '../../hooks/useKeyboardShortcuts';
import {
  getProductDiscountLevels,
  getAllowedDiscountLevels,
  getMaxAllowedDiscount,
  normalizeCustomerLoyaltyLevel,
} from '../../rules/discountRules';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from '../../components/ui/dialog';
import {
  ShoppingCart,
  AlertTriangle,
  CheckCircle,
  Building2,
  Save,
  Send,
  ArrowLeft,
  ShieldAlert,
  CreditCard,
  Clock,
  Calendar,
  Truck,
} from 'lucide-react';
import { productsApi } from '../../api/products/products.api';
import { StockBatch } from '../../types/inventory';

interface LocalItem {
  id: string;
  product: Product;
  quantity: QuantityInputValue;
  discountPercentage: number;
  selectedBatchId?: string;
  selectedBatchNumber?: string;
  selectedUnitPrice?: number;
  sourceQuotationItemId?: string;
}


export function OrderCreateEditPage() {
  const navigate = useNavigate();
  const { id } = useParams<{ id: string }>();
  const [searchParams] = useSearchParams();
  const { currentUser, refreshCurrentUser } = useAuth();
  const { createOrder, updateOrder } = useOrders();
  const approveOrderMutation = useApproveOrder();
  const productSearchRef = useRef<HTMLInputElement | null>(null);

  const isEdit = Boolean(id);
  const { goBack, goBackToParent, getParentReturnState } = useNavigationContext(
    isEdit && id ? `/orders/${id}` : '/orders',
  );
  const quotationId = searchParams.get('quotationId');
  const initialCustomerId = searchParams.get('customerId');

  const [selectedCustomer, setSelectedCustomer] = useState<Customer | null>(null);
  const [isCustomerSelectorOpen, setIsCustomerSelectorOpen] = useState(false);
  const [items, setItems] = useState<LocalItem[]>([]);
  const [liveBatchesByProduct, setLiveBatchesByProduct] = useState<Record<string, StockBatch[]>>({});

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

  // Orders are allocated from eligible batches. When no batch is selected yet,
  // show the total free quantity across those batches instead of the product
  // balance, which can include legacy/unassigned stock and differ from batch stock.
  const getAvailableStockForItem = (item: LocalItem): number => {
    const productBatches = liveBatchesByProduct[item.product.id] ?? [];
    if (item.selectedBatchId) {
      return productBatches.find((batch) => batch.id === item.selectedBatchId)?.availableQuantity ?? 0;
    }
    return productBatches
      .filter((batch) => batch.status === 'ACTIVE')
      .reduce((total, batch) => total + Math.max(0, batch.availableQuantity), 0);
  };

  const [requestedCreditDays, setRequestedCreditDays] = useState<number>(30);
  const [additionalDiscountPercentage, setAdditionalDiscountPercentage] = useState<number>(0);
  const [deliveryAddress, setDeliveryAddress] = useState<string>('');
  const [requestedDeliveryDate, setRequestedDeliveryDate] = useState<string>(
    new Date(Date.now() + 3 * 86400000).toISOString().split('T')[0]
  );
  const [customerPoNumber, setCustomerPoNumber] = useState<string>('');
  const [paymentTerms, setPaymentTerms] = useState<string>('');
  const [notes, setNotes] = useState<string>('');
  const [quotationNumber, setQuotationNumber] = useState<string | undefined>(undefined);

  const [existingOrder, setExistingOrder] = useState<SalesOrder | null>(null);
  const [isRemarkModalOpen, setIsRemarkModalOpen] = useState(false);
  const [changeRemarks, setChangeRemarks] = useState('');
  const [pendingAction, setPendingAction] = useState<'save' | 'approve'>(
    searchParams.get('action') === 'approve' ? 'approve' : 'save'
  );

  const isPendingOrder =
    existingOrder?.status === 'PENDING_APPROVAL' || existingOrder?.status === 'SPECIAL_APPROVAL';
  const userCanApprove = Boolean(
    isPendingOrder &&
    existingOrder &&
    canApproveOrder(
      currentUser?.role || 'SALES_REP',
      existingOrder.currentApprovalOwnerRole ||
        existingOrder.currentApproverRole ||
        existingOrder.targetApproverRole,
      existingOrder.isSpecialApproval,
      ((existingOrder as { createdBy?: string }).createdBy || existingOrder.salesRepId) ===
        currentUser?.id,
    )
  );

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [pageLoading, setPageLoading] = useState(true);
  const [formError, setFormError] = useState<string | null>(null);
  const [showValidationErrors, setShowValidationErrors] = useState(false);

  const { data: creditConfig } = useCreditTermsConfig();

  // Load initial data (edit mode, quotation prefill, or customer prefill)
  useEffect(() => {
    async function loadData() {
      try {
        setPageLoading(true);

        if (isEdit && id) {
          if (['SALES_REP', 'AREA_MANAGER'].includes(currentUser.role)) {
            setFormError('Sales Representatives and Area Managers do not have permission to edit Sales Orders.');
            return;
          }
          const existing = await ordersApi.getById(id);
          if (!existing) {
            setFormError('Sales Order not found.');
            return;
          }
          if (
            existing.status !== 'DRAFT' &&
            existing.status !== 'PENDING_APPROVAL' &&
            existing.status !== 'SPECIAL_APPROVAL'
          ) {
            setFormError(`Only DRAFT or PENDING approval orders can be edited. Current status is ${existing.status}`);
            return;
          }
          setExistingOrder(existing);

          const cust = await customerService.getCustomer(existing.customerId);
          if (cust) {
            setSelectedCustomer(cust);
          }

          setRequestedCreditDays(existing.requestedCreditDays || 30);
          setDeliveryAddress(existing.deliveryAddress || '');
          setRequestedDeliveryDate(existing.requestedDeliveryDate || '');
          setCustomerPoNumber(existing.customerPoNumber || '');
          setPaymentTerms(existing.paymentTerms || '');
          setNotes(existing.notes || '');
          setQuotationNumber(existing.quotationNumber);

          const localItems: LocalItem[] = [];
          for (const it of existing.items) {
            const prod = await productService.getProduct(it.productId);
            if (prod) {
              await loadActiveBatchesForProduct(prod);
              localItems.push({
                id: it.id,
                product: prod,
                quantity: it.orderedQuantity,
                discountPercentage: it.discountPercentage,
                selectedUnitPrice: it.unitPriceSnapshot,
                selectedBatchId: it.stockBatchId,
                selectedBatchNumber: it.batchNumberSnapshot,
              });
            }
          }
          setItems(localItems);
        } else if (quotationId) {
          // Pre-fill from converted or referenced Quotation
          const quote = await quotationsApi.getById(quotationId);
          if (quote) {
            const cust = await customerService.getCustomer(quote.customerId);
            if (cust) {
              setSelectedCustomer(cust);
              const defaultDays = cust.commercialTerms?.creditDays || creditConfig?.defaultCreditDays || 30;
              setRequestedCreditDays(defaultDays);
              setPaymentTerms(cust.commercialTerms?.paymentTermNotes || `${defaultDays} Days Credit`);
            }
            setQuotationNumber(quote.quotationNumber);
            setDeliveryAddress(quote.customerAddressSnapshot || '');

            const localItems: LocalItem[] = [];
            for (const it of quote.items) {
              const prod = await productService.getProduct(it.productId);
              if (prod) {
                const availableBatches = await loadActiveBatchesForProduct(prod);
                const originalBatch = quote.items.find((quoteItem) => quoteItem.id === it.id)?.stockBatchId;
                const originalBatchIsAvailable = Boolean(originalBatch && availableBatches.some((batch) => batch.id === originalBatch));
                localItems.push({
                  id: `it-${Date.now()}-${Math.random().toString(36).substring(2, 5)}`,
                  product: prod,
                  quantity: it.quantity,
                  discountPercentage: it.discountPercentage,
                  sourceQuotationItemId: it.id,
                  selectedBatchId: originalBatchIsAvailable ? originalBatch ?? undefined : undefined,
                  selectedBatchNumber: originalBatchIsAvailable ? it.batchNumberSnapshot ?? undefined : undefined,
                  selectedUnitPrice: it.unitPriceSnapshot,
                });
              }
            }
            setItems(localItems);
          }
        } else if (initialCustomerId) {
          const cust = await customerService.getCustomer(initialCustomerId);
          if (cust) {
            setSelectedCustomer(cust);
            const defaultDays = cust.commercialTerms?.creditDays || creditConfig?.defaultCreditDays || 30;
            setRequestedCreditDays(defaultDays);
            setDeliveryAddress(cust.deliveryAddress || cust.address || '');
            setPaymentTerms(cust.commercialTerms?.paymentTermNotes || `${defaultDays} Days Credit`);
          }
        }
      } catch (err: unknown) {
        setFormError(err instanceof Error ? err.message : 'Error loading initial data.');
      } finally {
        setPageLoading(false);
      }
    }
    loadData();
  }, [id, isEdit, quotationId, initialCustomerId, creditConfig]);

  useEffect(() => {
    if (currentUser?.role === 'AREA_MANAGER') {
      void refreshCurrentUser();
    }
  }, [currentUser?.id, currentUser?.role, refreshCurrentUser]);

  // When customer changes, update defaults
  const handleSelectCustomer = (customer: Customer) => {
    if (currentUser?.role === 'SALES_REP' && customer.assignedRepId && customer.assignedRepId !== currentUser.id) {
      setFormError(`Cannot select ${customer.name}: this customer is assigned to another sales representative.`);
      return;
    }
    if (
      currentUser?.role === 'AREA_MANAGER' &&
      (!currentUser.areaId || customer.areaId !== currentUser.areaId)
    ) {
      setFormError(`Cannot select ${customer.name}: Area Managers can only create orders for customers in their assigned area.`);
      return;
    }
    setFormError(null);
    setSelectedCustomer(customer);
    const defaultDays = customer.commercialTerms?.creditDays || creditConfig?.defaultCreditDays || 30;
    setRequestedCreditDays(defaultDays);
    setDeliveryAddress(customer.deliveryAddress || customer.address || '');
    setPaymentTerms(customer.commercialTerms?.paymentTermNotes || `${defaultDays} Days Credit`);
    setIsCustomerSelectorOpen(false);
  };

  const handleAddProduct = async (product: Product) => {
    const activeBatches = await loadActiveBatchesForProduct(product);
    if (activeBatches.length === 0) {
      toast.error(`"${product.name}" has no eligible stock batches available.`);
      return;
    }

    // Automatically select the oldest available batch (FIFO) by default
    const oldestAvailableBatch =
      activeBatches.find((b) => (b.availableQuantity ?? 0) > 0) ?? activeBatches[0];

    setItems([
      ...items,
      {
        id: `line-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
        product,
        quantity: '',
        discountPercentage: 0,
        selectedBatchId: oldestAvailableBatch?.id,
        selectedBatchNumber: oldestAvailableBatch?.batchNumber,
        selectedUnitPrice: oldestAvailableBatch?.sellingPrice,
      },
    ]);
  };

  const handleSelectBatch = (index: number, batchId: string) => {
    const next = [...items];
    const item = next[index];
    if (batchId === 'DEFAULT') {
      next[index] = {
        ...item,
        selectedBatchId: undefined,
        selectedBatchNumber: undefined,
        selectedUnitPrice: item.product.pricing.currentSellingPrice,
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
        next[index] = {
          ...item,
          quantity: clampedQty,
          selectedBatchId: batch.id,
          selectedBatchNumber: batch.batchNumber,
          selectedUnitPrice: batch.sellingPrice,
        };
      }
    }
    setItems(next);
  };

  const handleQuantityChange = (index: number, val: QuantityInputValue) => {
    const next = [...items];
    const item = next[index];
    let safeVal: QuantityInputValue = val;
    if (typeof val === 'number' && Number.isInteger(val) && val > 0) {
      const maxAllowed = getAvailableStockForItem(item);
      if (maxAllowed > 0 && val > maxAllowed) {
        safeVal = maxAllowed;
        toast.warning(
          `Quantity capped at ${maxAllowed} ${item.product.uomCode || 'units'} (available in selected batch).`
        );
      }
    }
    next[index] = {
      ...item,
      quantity: safeVal,
    };
    setItems(next);
    setFormError(null);
  };

  const handleDiscountChange = (index: number, val: number) => {
    const next = [...items];
    next[index] = {
      ...next[index],
      discountPercentage: val,
    };
    setItems(next);
  };

  const handleRemoveItem = (index: number) => {
    setItems(items.filter((_, i) => i !== index));
  };

  // Real-time Credit Limit & Business Rule Evaluation
  const evaluation = useMemo(() => {
    if (!selectedCustomer) {
      return null;
    }

    return evaluateOrderApproval({
      customer: selectedCustomer,
      items: items.map((i) => ({
        productId: i.product.id,
        productNameSnapshot: i.product.name,
        unitPriceSnapshot: i.selectedUnitPrice ?? 0,
        orderedQuantity: toSafeCalculationQuantity(i.quantity),
        discountPercentage: i.discountPercentage,
        taxPercentage: 0,
        product: i.product,
      })),
      requestedCreditDays,
      additionalDiscountPercentage,
      userRole: currentUser.role,
      standardCreditDays: creditConfig?.defaultCreditDays,
      standardCreditLimit: creditConfig?.defaultCreditLimit,
    });
  }, [
    selectedCustomer,
    items,
    requestedCreditDays,
    additionalDiscountPercentage,
    currentUser.role,
    creditConfig?.defaultCreditDays,
    creditConfig?.defaultCreditLimit,
  ]);

  // Strict Minimum Floor Price: MinimumFloorPrice = CostPrice * (1 + FloorPercentage / 100)
  // Uses the specific selected batch's cost & minimum floor percentage when a batch is selected.
  const computeItemMinimumFloorPrice = (it: LocalItem): number => {
    const productBatches = (
      liveBatchesByProduct[it.product.id] ?? []
    ).filter((b) => b.status === 'ACTIVE' && b.availableQuantity > 0);
    const selectedBatch = it.selectedBatchId
      ? productBatches.find((b) => b.id === it.selectedBatchId) ?? null
      : null;

    const costPrice = selectedBatch
      ? selectedBatch.unitCost > 0
        ? selectedBatch.unitCost
        : it.product.pricing.costPrice ?? 0
      : it.product.pricing.latestBatchCostPrice ??
        it.product.pricing.costPrice ??
        0;
    const floorPct = selectedBatch
      ? selectedBatch.minFloorPricePercentage ??
        it.product.pricing.minFloorPricePercentage ??
        it.product.minFloorPricePercentage ??
        0
      : it.product.pricing.minFloorPricePercentage ??
        it.product.minFloorPricePercentage ??
        it.product.pricing.latestBatchFloorPct ??
        0;
    const safeFloorPct = Math.max(0, Number(floorPct) || 0);
    if (costPrice > 0) {
      return Number((costPrice * (1 + safeFloorPct / 100)).toFixed(4));
    }
    return Number((it.product.pricing.minimumSellingPrice || 0).toFixed(4));
  };

  // Price floor validation: checks if net price (after item & additional order discount) drops below MinimumFloorPrice
  const floorBreachedItems = useMemo(() => {
    const safeOrderDisc = Math.max(0, Math.min(100, Number(additionalDiscountPercentage) || 0));
    return items
      .map((it) => {
        const unitPrice = it.selectedUnitPrice ?? 0;
        const netUnitPrice = Number(
          (unitPrice * (1 - it.discountPercentage / 100) * (1 - safeOrderDisc / 100)).toFixed(4),
        );
        const floorPrice = computeItemMinimumFloorPrice(it);
        const isBreached = floorPrice > 0 && netUnitPrice < floorPrice;
        return {
          id: it.id,
          product: it.product,
          unitPrice,
          netUnitPrice,
          floorPrice,
          isBreached,
          deficit: Number(Math.max(0, floorPrice - netUnitPrice).toFixed(2)),
        };
      })
      .filter((it) => it.isBreached);
  }, [items, additionalDiscountPercentage, liveBatchesByProduct]);

  const hasFloorViolation = floorBreachedItems.length > 0;


  const validateOrderBeforeSubmit = (): boolean => {
    setFormError(null);
    setShowValidationErrors(true);

    if (!selectedCustomer) {
      const msg = 'Please select a customer.';
      setFormError(msg);
      toast.error(msg);
      return false;
    }

    if (items.length === 0) {
      const msg = 'Order must contain at least one product item.';
      setFormError(msg);
      toast.error(msg);
      return false;
    }

    for (const item of items) {
      const quantityError = validateLineQuantity(item.quantity);
      if (quantityError) {
        setFormError(quantityError);
        toast.error(quantityError);
        return false;
      }
    }

    if (!isEdit && items.some((item) => !item.selectedBatchId)) {
      const msg = 'Select an eligible stock batch for every order line.';
      setFormError(msg);
      toast.error(msg);
      return false;
    }
    const productBatchKeys = items.map((item) => `${item.product.id}:${item.selectedBatchId}`);
    if (!isEdit && new Set(productBatchKeys).size !== productBatchKeys.length) {
      const msg = 'Each product and batch combination can appear once. Combine quantities on that line or choose another batch.';
      setFormError(msg);
      toast.error(msg);
      return false;
    }

    if (floorBreachedItems.length > 0) {
      const first = floorBreachedItems[0];
      const msg = `Minimum Floor Price violation on "${first.product.name}": Net unit price (${formatCurrency(first.netUnitPrice)}) is below Minimum Floor Price (${formatCurrency(first.floorPrice)}). No role can sell below Minimum Floor Price.`;
      setFormError(msg);
      toast.error(msg);
      return false;
    }

    // Restrict: quantity cannot exceed available stock
    for (const i of items) {
      const availableStock = getAvailableStockForItem(i);
      const numericQty = Number(i.quantity);
      if (availableStock > 0 && numericQty > availableStock) {
        const msg = `Ordered quantity for "${i.product.name}" (${numericQty}) cannot exceed available stock (${availableStock} ${i.product.uomCode || 'units'}).`;
        setFormError(msg);
        toast.error(msg);
        return false;
      }
    }

    if (!deliveryAddress.trim()) {
      const msg = 'Delivery address is required.';
      setFormError(msg);
      toast.error(msg);
      return false;
    }

    return true;
  };

  const handleSubmit = async (saveAsDraft: boolean, remark?: string, shouldApprove?: boolean) => {
    try {
      if (!validateOrderBeforeSubmit() || !selectedCustomer) {
        return;
      }

      setIsSubmitting(true);

      const itemsPayload = items.map((i) => ({
        id: /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(i.id) ? i.id : undefined,
        productId: i.product.id,
        orderedQuantity: Number(i.quantity),
        requestedDiscountPercentage: i.discountPercentage,
        batchId: i.selectedBatchId,
        sourceQuotationItemId: i.sourceQuotationItemId,
        batchNumber: i.selectedBatchNumber,
        unitPrice: i.selectedUnitPrice,
      }));

      if (isEdit && id) {
        await updateOrder(id, {
          expectedVersion: existingOrder?.version,
          customerId: selectedCustomer.id,
          items: itemsPayload,
          requestedCreditDays,
          deliveryAddress,
          requestedDeliveryDate,
          customerPoNumber: customerPoNumber.trim() || undefined,
          paymentTerms: paymentTerms.trim() || undefined,
          notes: notes.trim() || undefined,
          changeRemarks: remark,
          saveAsDraft: isPendingOrder ? false : saveAsDraft,
        });

        if (shouldApprove) {
          await approveOrderMutation.mutateAsync({
            id,
            payload: { remark: remark || 'Order verified, updated and approved.' },
          });
          toast.success(`Sales Order ${existingOrder?.orderNumber || id} updated and approved!`);
        } else {
          toast.success(
            isPendingOrder
              ? `Sales Order ${existingOrder?.orderNumber || id} updated with change remarks!`
              : `Sales Order draft updated successfully!`
          );
        }

        navigate(`/orders/${id}`, { state: getParentReturnState() });
      } else {
        const created = await createOrder({
          customerId: selectedCustomer.id,
          items: itemsPayload,
          requestedCreditDays,
          deliveryAddress,
          requestedDeliveryDate,
          customerPoNumber: customerPoNumber.trim() || undefined,
          paymentTerms: paymentTerms.trim() || undefined,
          notes: notes.trim() || undefined,
          additionalDiscountPercentage: additionalDiscountPercentage > 0 ? additionalDiscountPercentage : undefined,
          saveAsDraft,
          quotationId: quotationId || undefined,
          quotationNumber,
        });

        navigate(`/orders/${created.id}`);
      }
    } catch (err: unknown) {
      setFormError(err instanceof Error ? err.message : 'Failed to save sales order.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleInitiatePendingSave = (action: 'save' | 'approve') => {
    if (!validateOrderBeforeSubmit()) {
      return;
    }
    setPendingAction(action);
    setChangeRemarks('');
    setIsRemarkModalOpen(true);
  };

  const lineItemRows: SalesDocumentLineRow[] = useMemo(() => {
    const loyaltyLabel = normalizeCustomerLoyaltyLevel(selectedCustomer);
    return items.map((it) => {
      const price = it.selectedUnitPrice ?? 0;
      const safeQty = toSafeCalculationQuantity(it.quantity);
      const sub = price * safeQty;
      const disc = (sub * it.discountPercentage) / 100;
      const lineTotal = sub - disc;

      const configuredLevels = getProductDiscountLevels(it.product);
      const allowedLevels = getAllowedDiscountLevels(it.product, selectedCustomer);
      const maxAllowed = getMaxAllowedDiscount(it.product, selectedCustomer);
      const isExcessDiscount =
        configuredLevels.length === 0
          ? it.discountPercentage > 0
          : it.discountPercentage > maxAllowed;

      const eligibleBatches = (liveBatchesByProduct[it.product.id] ?? []).filter(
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

      const safeOrderDisc = Math.max(0, Math.min(100, Number(additionalDiscountPercentage) || 0));
      const floorPrice = computeItemMinimumFloorPrice(it);
      const netUnitPrice = Number(
        (price * (1 - it.discountPercentage / 100) * (1 - safeOrderDisc / 100)).toFixed(4),
      );
      const isBelowFloor = floorPrice > 0 && netUnitPrice < floorPrice;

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
        unitPrice: price,
        quantity: it.quantity,
        quantityError: getVisibleQuantityError(it.quantity, showValidationErrors),
        discountPercentage: it.discountPercentage,
        discountAmount: disc,
        lineTotal,
        configuredDiscountLevels: configuredLevels,
        allowedDiscountLevels: allowedLevels,
        isExcessDiscount,
        discountTooltip: `Available for ${loyaltyLabel}`,
        isBelowFloor,
        floorPrice,
        enforceBatchStockCap: true,
      };
    });
  }, [items, additionalDiscountPercentage, liveBatchesByProduct, selectedCustomer, showValidationErrors]);

  const salesOrderShortcuts: ShortcutItem[] = useMemo(
    () => [
      { keys: ['Alt', 'A'], description: 'Focus product search to add an item' },
      ...(isPendingOrder
        ? [{ keys: ['Ctrl', 'Enter'], description: 'Save pending order changes' }]
        : [
            { keys: ['Alt', 'S'], description: 'Save sales order as draft' },
            { keys: ['Ctrl', 'Enter'], description: 'Submit sales order' },
          ]),
      { keys: ['↑', '↓', 'Enter'], description: 'Navigate and select from product dropdown' },
      { keys: ['Esc'], description: 'Close open dropdown or dialog' },
    ],
    [isPendingOrder],
  );

  usePageShortcuts(salesOrderShortcuts, 'Sales Order', !pageLoading);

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
        enabled: !isPendingOrder && !isSubmitting && !isRemarkModalOpen,
        handler: () => {
          void handleSubmit(true);
        },
      },
      {
        key: 'Enter',
        ctrlOrMeta: true,
        allowInInputs: true,
        enabled: !isSubmitting,
        handler: () => {
          if (isRemarkModalOpen) {
            const remarks = changeRemarks.trim();
            if (remarks) {
              setIsRemarkModalOpen(false);
              void handleSubmit(false, remarks, pendingAction === 'approve');
            }
            return;
          }
          if (isPendingOrder) {
            handleInitiatePendingSave('save');
          } else {
            void handleSubmit(false);
          }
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
    return <div className="p-12 text-center text-xs text-slate-500">Loading order editor...</div>;
  }

  return (
    <div className="space-y-6 w-full pb-28">
      {/* Top Header */}
      <PageHeader
        title={
          isEdit
            ? existingOrder?.status === 'DRAFT'
              ? 'Edit Sales Order Draft'
              : `Edit Sales Order (${existingOrder?.orderNumber || id})`
            : 'Create Enterprise Sales Order'
        }
        breadcrumbs={[
          { label: 'Sales Orders', href: '/orders' },
          { label: isEdit ? 'Edit Order' : 'New Order' },
        ]}
        onBack={() => (isEdit && id ? goBackToParent(`/orders/${id}`) : goBack())}
        badge={
          quotationNumber ? (
            <Badge variant="outline" className="bg-primary/10 text-primary border-primary/20 text-xs font-mono">
              Quote #{quotationNumber}
            </Badge>
          ) : undefined
        }
      />

      {formError && (
        <div className="rounded-lg bg-rose-50 border border-rose-200 p-4 text-xs text-rose-800 flex items-start gap-3">
          <AlertTriangle className="h-5 w-5 text-rose-600 shrink-0 mt-0.5" />
          <div>
            <h4 className="font-semibold">Validation Error</h4>
            <p>{formError}</p>
          </div>
        </div>
      )}

      {/* Real-time Credit Limit & Credit Days Validation Banner */}
      {selectedCustomer && evaluation && (
        <div className="space-y-3">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            <StatCard
              title="Credit Limit"
              value={formatCurrency(
                selectedCustomer.commercialTerms?.creditLimit ?? creditConfig?.defaultCreditLimit ?? 500000
              )}
              icon={CreditCard}
              variant="default"
            />

            <StatCard
              title="Available Credit"
              value={formatCurrency(evaluation.availableCredit)}
              icon={evaluation.creditLimitBreached ? AlertTriangle : CheckCircle}
              variant={evaluation.creditLimitBreached ? 'rose' : 'emerald'}
            />

            <StatCard
              title="Credit Days"
              value={`${requestedCreditDays} days req.`}
              icon={Clock}
              variant={evaluation.creditDaysBreached ? 'rose' : 'default'}
            />

            <StatCard
              title="Projected Total"
              value={formatCurrency(evaluation.totalAmount)}
              icon={ShoppingCart}
              variant={evaluation.creditLimitBreached ? 'amber' : 'default'}
            />
          </div>

          {/* Visible Special Approval Warning Banner (hidden when a strict floor violation blocks submission) */}
          {evaluation.isSpecialApproval && !hasFloorViolation && (
            <div className="rounded-xl border border-amber-200 bg-amber-50/80 p-4 shadow-2xs">
              <div className="flex items-start gap-3">
                <ShieldAlert className="h-5 w-5 text-amber-600 shrink-0 mt-0.5" />
                <div className="space-y-1.5 flex-1 min-w-0">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <h3 className="font-semibold text-xs text-amber-900 uppercase tracking-wide">
                      Special Approval Required
                    </h3>
                    <Badge variant="outline" className="bg-amber-100 text-amber-800 font-semibold text-xs border-amber-300">
                      Routes to {evaluation.targetApproverRole.replace('_', ' ')}
                    </Badge>
                  </div>
                  <p className="text-xs text-amber-800">
                    This order breaches standard authority or credit limits. It cannot be approved at the Sales Representative level and requires senior commercial review:
                  </p>
                  <ul className="list-disc pl-5 text-xs text-amber-900 space-y-0.5 font-medium">
                    {evaluation.specialApprovalReasons.map((reason, idx) => (
                      <li key={idx}>{reason}</li>
                    ))}
                  </ul>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Visible Price Floor Validation Warning Banner (shown regardless of customer selection) */}
      {hasFloorViolation && (
        <div
          role="alert"
          className="rounded-lg bg-rose-50 border-2 border-rose-400 p-4 text-xs text-rose-900 shadow-xs flex items-start gap-3"
        >
          <AlertTriangle className="h-5 w-5 text-rose-600 shrink-0 mt-0.5" />
          <div className="space-y-1.5 flex-1 min-w-0">
            <div className="flex items-center justify-between flex-wrap gap-2">
              <h4 className="font-bold text-rose-950 text-sm">
                Minimum Floor Price Violation (Submission Blocked)
              </h4>
              <Badge variant="outline" className="bg-rose-100 text-rose-800 border-rose-300 font-semibold text-[10px]">
                Strict Policy — All Roles
              </Badge>
            </div>
            <p className="text-rose-800 leading-relaxed">
              The net selling price on <strong>{floorBreachedItems.length} line item(s)</strong> drops below the batch Minimum Floor Price (<code>CostPrice × (1 + Floor% / 100)</code>). Orders below Minimum Floor Price are strictly blocked for all roles (including Director and Manager) and cannot be sent for special approval:
            </p>
            <ul className="list-disc pl-5 space-y-1 text-rose-900 font-mono text-[11.5px] pt-0.5">
              {floorBreachedItems.map((item) => (
                <li key={item.id}>
                  <strong className="font-sans font-bold">{item.product.name}:</strong> Net unit price of {formatCurrency(item.netUnitPrice)} is below minimum floor price of {formatCurrency(item.floorPrice)} (Deficit: -{formatCurrency(item.deficit)} per unit)
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}

      {/* Customer & Delivery Terms */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* Customer Information */}
        <FormSection
          title="Customer Information"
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
                onSelect={handleSelectCustomer}
                selectedCustomerId={selectedCustomer?.id}
                assignedRepId={currentUser?.role === 'SALES_REP' ? currentUser.id : undefined}
                areaId={currentUser?.role === 'AREA_MANAGER' ? (currentUser.areaId ?? undefined) : undefined}
              />
            </div>
          )}
        </FormSection>

        {/* Order Terms & Delivery Details */}
        <FormSection
          title="Delivery & Commercial Terms"
          icon={Truck}
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="sm:col-span-2">
              <FormField label="Delivery Address" required>
                <textarea
                  value={deliveryAddress}
                  onChange={(e) => setDeliveryAddress(e.target.value)}
                  placeholder="Warehouse or store delivery location..."
                  rows={2}
                  className="w-full rounded-md border border-slate-200 p-2 text-xs focus:ring-1 focus:ring-primary font-sans"
                />
              </FormField>
            </div>

            <FormField label="Requested Delivery Date">
              <div className="relative">
                <Calendar className="absolute left-3 top-2.5 h-3.5 w-3.5 text-slate-400" />
                <Input
                  type="date"
                  value={requestedDeliveryDate}
                  onChange={(e) => setRequestedDeliveryDate(e.target.value)}
                  className="pl-9 text-xs"
                />
              </div>
            </FormField>

            <FormField label="Customer PO / Reference #">
              <Input
                value={customerPoNumber}
                onChange={(e) => setCustomerPoNumber(e.target.value)}
                placeholder="e.g. PO-89210"
                className="text-xs"
              />
            </FormField>

            <FormField label="Requested Credit Days">
              <div>
                <Input
                  type="number"
                  min={0}
                  max={90}
                  value={requestedCreditDays}
                  onChange={(e) => setRequestedCreditDays(Number(e.target.value))}
                  className="text-xs"
                />
                <span className="text-[11px] text-slate-400 block mt-1">
                  Customer limit: {selectedCustomer?.commercialTerms?.creditDays || creditConfig?.defaultCreditDays || 30} days
                </span>
              </div>
            </FormField>

            <FormField label="Payment Terms Notes">
              <Input
                value={paymentTerms}
                onChange={(e) => setPaymentTerms(e.target.value)}
                placeholder="e.g. 30 Days PDC upon invoice"
                className="text-xs"
              />
            </FormField>

            <div className="sm:col-span-2">
              <FormField label="Order Notes / Instructions">
                <Input
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Delivery timing, gate instructions, packaging requirements..."
                  className="text-xs"
                />
              </FormField>
            </div>
          </div>
        </FormSection>
      </div>

      {/* Product Line Items */}
      <DocumentLineItemsTable
        mode="sales"
        title="Order Line Items"
        emptyMessage="No products added yet. Search by name, SKU, or barcode above to add products."
        searchPlaceholder="Search & add product by name, SKU, or barcode..."
        searchInputRef={productSearchRef}
        rows={lineItemRows}
        onAddProduct={handleAddProduct}
        onSelectBatch={handleSelectBatch}
        onQuantityChange={handleQuantityChange}
        onDiscountChange={handleDiscountChange}
        onRemoveLine={handleRemoveItem}
        footer={
          evaluation ? (
            <div className="border-t border-slate-200 p-3.5 sm:p-4 bg-slate-50/70">
              <div className="w-full sm:w-72 sm:ml-auto text-xs space-y-2">
                <div className="flex items-center justify-between gap-3 text-slate-600">
                  <span>Subtotal (List):</span>
                  <span className="font-mono font-medium tabular-nums">{formatCurrency(evaluation.subtotal)}</span>
                </div>
                <div className="flex items-center justify-between gap-3 text-slate-700">
                  <span>Additional Order Disc (%):</span>
                  <Input
                    type="number"
                    min={0}
                    max={100}
                    step={0.5}
                    value={additionalDiscountPercentage}
                    onChange={(e) =>
                      setAdditionalDiscountPercentage(
                        Math.max(0, Math.min(100, parseFloat(e.target.value) || 0)),
                      )
                    }
                    disabled={isEdit}
                    className="w-20 h-8 sm:h-7 text-right font-mono text-xs bg-white shrink-0"
                  />
                </div>
                <div className="flex items-center justify-between gap-3 text-emerald-600">
                  <span>Total Discount:</span>
                  <span className="font-mono font-medium tabular-nums">- {formatCurrency(evaluation.discountAmount)}</span>
                </div>
                <div className="flex items-center justify-between gap-3 border-t border-slate-300 pt-2.5 font-semibold text-sm text-slate-900">
                  <span>Grand Total:</span>
                  <span className="font-mono font-semibold text-primary tabular-nums">{formatCurrency(evaluation.totalAmount)}</span>
                </div>
              </div>
            </div>
          ) : null
        }
      />

      {/* Sticky Document Action Bar */}
      <DocumentActionBar
        status={
          hasFloorViolation ? (
            <Badge variant="destructive" className="text-xs">Below Minimum Floor Price</Badge>
          ) : evaluation?.isSpecialApproval ? (
            <Badge variant="warning" className="text-xs">Special Approval Required</Badge>
          ) : (
            <Badge variant="success" className="text-xs">Standard Approval</Badge>
          )
        }
        summary={
          evaluation ? (
            <div className="text-right">
              <span className="text-xs text-slate-500 mr-2">Grand Total:</span>
              <span className="text-base font-bold font-mono text-primary tabular-nums">
                {formatCurrency(evaluation.totalAmount)}
              </span>
            </div>
          ) : null
        }
        rightActions={
          isPendingOrder ? (
            <>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => navigate(`/orders/${id}`)}
                disabled={isSubmitting}
                className="gap-1.5 font-medium cursor-pointer"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                <span>Cancel</span>
              </Button>
              <Button
                type="button"
                size="sm"
                onClick={() => handleInitiatePendingSave('save')}
                disabled={isSubmitting || hasFloorViolation}
                shortcut={['Ctrl', 'Enter']}
                shortcutLabel="Save Changes"
                className="bg-primary hover:bg-primary-hover text-primary-foreground gap-1.5 font-semibold cursor-pointer shadow-xs"
              >
                <Save className="h-3.5 w-3.5" />
                <span>Save Changes</span>
              </Button>
              {userCanApprove && (
                <ConfirmButton
                  type="button"
                  size="sm"
                  dialogVariant="success"
                  confirmTitle="Save & Approve Order"
                  confirmMessage="Confirm changes and approve this sales order immediately?"
                  confirmText="Save & Approve"
                  beforeOpen={validateOrderBeforeSubmit}
                  onConfirm={() => handleInitiatePendingSave('approve')}
                  disabled={isSubmitting || hasFloorViolation}
                  className="bg-emerald-600 hover:bg-emerald-700 text-white gap-1.5 font-semibold cursor-pointer shadow-xs"
                >
                  <CheckCircle className="h-3.5 w-3.5" />
                  <span>Save & Approve</span>
                </ConfirmButton>
              )}
            </>
          ) : (
            <>
              <ConfirmButton
                type="button"
                variant="outline"
                size="sm"
                confirmTitle="Save Order as Draft"
                confirmMessage="Save changes as an unsubmitted draft? You can return to edit it later before submitting."
                confirmText="Save as Draft"
                beforeOpen={validateOrderBeforeSubmit}
                onConfirm={() => handleSubmit(true)}
                disabled={isSubmitting || hasFloorViolation}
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
                dialogVariant="warning"
                confirmTitle="Submit Sales Order"
                confirmMessage="Are you sure you want to submit this sales order? It will be entered into the approval queue and reserve available inventory."
                confirmText="Submit Order"
                beforeOpen={validateOrderBeforeSubmit}
                onConfirm={() => handleSubmit(false)}
                disabled={isSubmitting || hasFloorViolation}
                shortcut={['Ctrl', 'Enter']}
                shortcutLabel="Submit Order"
                className="bg-primary hover:bg-primary-hover text-primary-foreground gap-1.5 font-semibold cursor-pointer shadow-xs"
              >
                <Send className="h-3.5 w-3.5" />
                <span>Submit Order</span>
              </ConfirmButton>
            </>
          )
        }
      />

      {/* Change Remarks Dialog for Pending Approval Orders */}
      <Dialog open={isRemarkModalOpen} onOpenChange={setIsRemarkModalOpen}>
        <DialogContent className="sm:max-w-md bg-white">
          <DialogHeader>
            <DialogTitle className="text-sm font-bold flex items-center gap-2 text-slate-900">
              <AlertTriangle className="h-4 w-4 text-amber-500" />
              Order Change Remarks Required
            </DialogTitle>
            <DialogDescription className="text-xs text-slate-500">
              This sales order is currently {existingOrder?.status === 'SPECIAL_APPROVAL' ? 'pending special approval' : 'pending approval'}. Please provide a clear remark describing the changes made before saving.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-3 py-2">
            <div>
              <label className="text-xs font-semibold text-slate-700 block mb-1">
                Change Remarks / Reason <span className="text-rose-500">*</span>
              </label>
              <textarea
                value={changeRemarks}
                onChange={(e) => setChangeRemarks(e.target.value)}
                placeholder="e.g. Adjusted quantities and item pricing as requested by customer..."
                rows={3}
                className="w-full text-xs rounded-lg border border-slate-200 p-2.5 focus:border-primary focus:ring-1 focus:ring-primary outline-hidden"
                autoFocus
              />
            </div>
            {pendingAction === 'approve' && (
              <div className="p-2.5 rounded-lg bg-emerald-50 border border-emerald-200 text-[11px] text-emerald-800 flex items-center gap-2">
                <CheckCircle className="h-4 w-4 text-emerald-600 shrink-0" />
                <span>Saving will update order items and pricing, record change remarks to activity log, and complete the approval workflow.</span>
              </div>
            )}
          </div>

          <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setIsRemarkModalOpen(false)}
              className="text-xs"
            >
              Cancel
            </Button>
            <Button
              type="button"
              size="sm"
              disabled={!changeRemarks.trim() || isSubmitting}
              onClick={() => {
                const remarks = changeRemarks.trim();
                setIsRemarkModalOpen(false);
                handleSubmit(false, remarks, pendingAction === 'approve');
              }}
              className={cn(
                "text-xs font-semibold gap-1.5",
                pendingAction === 'approve'
                  ? "bg-emerald-600 hover:bg-emerald-700 text-white"
                  : "bg-primary hover:bg-primary-hover text-primary-foreground"
              )}
            >
              {pendingAction === 'approve' ? (
                <>
                  <CheckCircle className="h-3.5 w-3.5" />
                  Save & Approve
                </>
              ) : (
                <>
                  <Save className="h-3.5 w-3.5" />
                  Confirm & Save Changes
                </>
              )}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
