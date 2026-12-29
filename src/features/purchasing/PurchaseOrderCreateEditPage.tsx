import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useNavigationContext } from '../../hooks/useSmartBack';
import { z } from 'zod';
import { useSuppliers, useSupplierLookup, useCreateSupplier } from '../../api/suppliers/suppliers.hooks';
import type { Supplier, CreateSupplierPayload } from '../../api/suppliers/suppliers.types';
import { SupplierFormDialog } from '../suppliers/SupplierFormDialog';
import { PageHeader, FormSection, FormField, DocumentActionBar } from '../../components';
import {
  DocumentLineItemsTable,
  type PurchaseDocumentLineRow,
} from '../../components/common/DocumentLineItemsTable';
import { useKeyboardShortcuts, usePageShortcuts } from '../../hooks/useKeyboardShortcuts';
import type { Product as UiProduct } from '../../types/product';
import { usePurchaseOrder, usePurchaseOrderActions } from '../../hooks/usePurchaseOrders';
import { useAuth } from '../../hooks/useAuth';
import type { CreatePurchaseOrderPayload } from '../../api/purchase-orders/purchase-orders.types';
import { formatCurrency } from '../../utils/formatters';
import {
  getVisibleQuantityError,
  toSafeCalculationQuantity,
  validateLineQuantity,
  type QuantityInputValue,
} from '../../utils/quantityValidation';
import { AlertCircle, ArrowLeft, Building2, Plus, Save, Send, UserPlus } from 'lucide-react';
import { Button } from '../../components/ui/button';
import { ConfirmButton } from '../../components/ui/confirm-button';
import { Input } from '../../components/ui/input';
import { Textarea } from '../../components/ui/textarea';
import { Card, CardContent, CardHeader, CardTitle } from '../../components/ui/card';
import { Badge } from '../../components/ui/badge';
import { TableLoadingSkeleton } from '../../components/common/LoadingSkeleton';
import { toast } from 'sonner';

type DiscountType = 'PERCENTAGE' | 'FIXED_AMOUNT';

interface LineFormState {
  id: string;
  productId: string;
  productCode: string;
  productName: string;
  quantity: QuantityInputValue;
  unitPrice: string;
  discountType: DiscountType;
  discountValue: number;
  notes: string;
}

const purchaseOrderFormSchema = z.object({
  supplierId: z.string().uuid('Select an active supplier.'),
  orderDate: z.string().min(1, 'PO date is required.'),
  expectedDeliveryDate: z.string().optional(),
  paymentTerms: z.string().max(100, 'Payment terms must be 100 characters or fewer.'),
  note: z.string().max(5000, 'Notes must be 5,000 characters or fewer.'),
  deliveryInstructions: z.string().max(5000, 'Delivery instructions must be 5,000 characters or fewer.'),
  items: z.array(z.object({
    productId: z.string().uuid('Select a product for each line.'),
    quantity: z.number().int('Quantity must be a whole number.').min(1, 'Quantity must be at least 1.'),
    unitPrice: z.number({ message: 'Unit price is required for every product line.' }).gt(0, 'Unit price must be greater than zero.'),
    discountType: z.enum(['PERCENTAGE', 'FIXED_AMOUNT']),
    discountValue: z.number().min(0, 'Discount cannot be negative.'),
    notes: z.string().max(2000, 'Line notes must be 2,000 characters or fewer.'),
  })).min(1, 'Add at least one product line.'),
}).superRefine((values, ctx) => {
  if (values.expectedDeliveryDate && values.expectedDeliveryDate < values.orderDate) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['expectedDeliveryDate'], message: 'Expected delivery cannot be earlier than the PO date.' });
  }
  values.items.forEach((line, index) => {
    if (line.discountType === 'PERCENTAGE' && line.discountValue > 100) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['items', index, 'discountValue'], message: 'Percentage discount cannot exceed 100%.' });
    }
    if (line.discountType === 'FIXED_AMOUNT' && line.discountValue > line.quantity * line.unitPrice) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['items', index, 'discountValue'], message: 'Discount cannot exceed the line amount.' });
    }
  });
  const selectedProducts = values.items.map((line) => line.productId).filter(Boolean);
  if (new Set(selectedProducts).size !== selectedProducts.length) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['items'], message: 'Each product can appear only once. Combine quantities on a single line.' });
  }
});

function makeLine(): LineFormState {
  return {
    id: `line-${crypto.randomUUID()}`,
    productId: '',
    productCode: '',
    productName: '',
    quantity: '',
    unitPrice: '',
    discountType: 'PERCENTAGE',
    discountValue: 0,
    notes: '',
  };
}

function asLocalDate(value?: string | null) {
  if (!value) return '';
  return value.slice(0, 10);
}

export function PurchaseOrderCreateEditPage() {
  const navigate = useNavigate();
  const { id } = useParams<{ id: string }>();
  const { currentUser, role } = useAuth();
  const [searchParams] = useSearchParams();
  const isEdit = Boolean(id);
  const { goBack, goBackToParent, getParentReturnState, getReturnLabel } = useNavigationContext(
    isEdit && id ? `/purchasing/orders/${id}` : '/purchasing/orders',
  );
  const canManageOrders = role === 'PURCHASING_OFFICER' || role === 'PURCHASING_MANAGER' || role === 'MANAGER' || role === 'DIRECTOR';
  const initialSupplierId = searchParams.get('supplierId') ?? '';
  const today = new Date().toISOString().slice(0, 10);

  const { purchaseOrder: existing, loading: poLoading, error: poError } = usePurchaseOrder(id);
  const { createPO, updatePO, revisePO } = usePurchaseOrderActions();
  const supplierQuery = useSupplierLookup();
  const suppliers = supplierQuery.data ?? [];

  const [selectedSupplierId, setSelectedSupplierId] = useState(initialSupplierId);
  const [isNewSupplierModalOpen, setIsNewSupplierModalOpen] = useState(false);
  const createSupplierMutation = useCreateSupplier();
  const [orderDate, setOrderDate] = useState(today);
  const [expectedDeliveryDate, setExpectedDeliveryDate] = useState('');
  const [paymentTerms, setPaymentTerms] = useState('');
  const [deliveryInstructions, setDeliveryInstructions] = useState('');
  const [note, setNote] = useState('');
  const [lines, setLines] = useState<LineFormState[]>([makeLine()]);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [showValidationErrors, setShowValidationErrors] = useState(false);

  useEffect(() => {
    if (!existing || !isEdit) return;
    setSelectedSupplierId(existing.supplierId);
    setOrderDate(asLocalDate(existing.orderDate) || today);
    setExpectedDeliveryDate(asLocalDate(existing.expectedDeliveryDate));
    setPaymentTerms(existing.paymentTerms || '');
    setDeliveryInstructions(existing.deliveryInstructions || '');
    setNote(existing.notes || '');
    setLines(existing.items.length > 0 ? existing.items.map((item) => ({
      id: item.id || `line-${crypto.randomUUID()}`,
      productId: item.productId,
      productCode: item.productCode,
      productName: item.productName,
      quantity: item.quantity > 0 ? item.quantity : '',
      unitPrice: item.unitPrice !== undefined && item.unitPrice !== null ? String(item.unitPrice) : '',
      discountType: item.discountType ?? (item.discountPercent > 0 ? 'PERCENTAGE' : 'FIXED_AMOUNT'),
      discountValue: item.discountValue ?? (item.discountPercent > 0 ? item.discountPercent : item.discountAmount),
      notes: item.notes || '',
    })) : [makeLine()]);
  }, [existing?.id, isEdit]);

  const selectedSupplier = useMemo<Supplier | null>(
    () => suppliers.find((supplier) => supplier.id === selectedSupplierId) ?? null,
    [suppliers, selectedSupplierId],
  );

  useEffect(() => {
    if (!isEdit && selectedSupplier?.paymentTerms) setPaymentTerms(selectedSupplier.paymentTerms);
  }, [selectedSupplier?.id, isEdit]);

  const calculation = useMemo(() => {
    const rows = lines.filter((line) => line.productId).map((line) => {
      const price = Number.parseFloat(line.unitPrice);
      const safePrice = Number.isFinite(price) && price > 0 ? price : 0;
      const safeQty = toSafeCalculationQuantity(line.quantity);
      const gross = safeQty * safePrice;
      const discount = line.discountType === 'PERCENTAGE'
        ? gross * line.discountValue / 100
        : line.discountValue;
      return { gross, discount, net: Math.max(0, gross - discount) };
    });
    const subtotal = rows.reduce((total, row) => total + row.gross, 0);
    const totalDiscount = rows.reduce((total, row) => total + row.discount, 0);
    return { subtotal, totalDiscount, grandTotal: subtotal - totalDiscount };
  }, [lines]);

  const poShortcutList = useMemo(
    () => [
      { keys: ['Alt', 'A'], description: 'Add a new product line' },
      { keys: ['Ctrl', 'Enter'], description: 'Submit Purchase Order' },
      { keys: ['Alt', 'S'], description: 'Save Purchase Order as Draft' },
    ],
    [],
  );

  const poLineRows: PurchaseDocumentLineRow[] = useMemo(() => {
    return lines.map((line) => {
      const parsedPrice = Number.parseFloat(line.unitPrice);
      const safePrice = Number.isFinite(parsedPrice) && parsedPrice > 0 ? parsedPrice : 0;
      const safeQty = toSafeCalculationQuantity(line.quantity);
      const gross = safeQty * safePrice;
      const discount =
        line.discountType === 'PERCENTAGE'
          ? (gross * line.discountValue) / 100
          : line.discountValue;
      const isMissingPrice =
        Boolean(line.productId) &&
        (!line.unitPrice.trim() || !Number.isFinite(parsedPrice) || parsedPrice <= 0);
      return {
        id: line.id,
        productId: line.productId,
        productCode: line.productCode,
        productName: line.productName,
        notes: line.notes,
        quantity: line.quantity,
        quantityError: getVisibleQuantityError(line.quantity, showValidationErrors),
        unitPrice: line.unitPrice,
        discountType: line.discountType,
        discountValue: line.discountValue,
        lineTotal: Math.max(0, gross - discount),
        isMissingPrice,
      };
    });
  }, [lines, showValidationErrors]);

  const canRenderForm =
    canManageOrders &&
    !((isEdit && poLoading) || supplierQuery.isLoading) &&
    !(isEdit && poError) &&
    !(isEdit && !poLoading && !existing) &&
    !(isEdit && existing && !['DRAFT', 'REJECTED'].includes(existing.status)) &&
    !supplierQuery.isError &&
    suppliers.length > 0;

  usePageShortcuts(poShortcutList, 'Purchase Order', canRenderForm);

  useKeyboardShortcuts(
    [
      {
        key: 'a',
        alt: true,
        keys: ['Alt', 'A'],
        description: 'Add a new product line',
        disabled: isNewSupplierModalOpen,
        handler: () => setLines((current) => [...current, makeLine()]),
      },
      {
        key: 'Enter',
        ctrlOrMeta: true,
        keys: ['Ctrl', 'Enter'],
        description: 'Submit Purchase Order',
        disabled: submitting || isNewSupplierModalOpen,
        handler: () => void handleSaveOrder(true),
      },
      {
        key: 's',
        alt: true,
        keys: ['Alt', 'S'],
        description: 'Save Purchase Order as Draft',
        disabled: submitting || isNewSupplierModalOpen,
        handler: () => void handleSaveOrder(false),
      },
    ],
    canRenderForm,
  );

  if (!canManageOrders) {
    return <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-6 text-sm text-rose-900">Your role is not authorized to create or edit purchase orders.</div>;
  }

  const updateLine = (lineId: string, patch: Partial<LineFormState>) => {
    setLines((current) => current.map((line) => line.id === lineId ? { ...line, ...patch } : line));
    setFormError(null);
  };

  const chooseProduct = (lineId: string, product: UiProduct) => {
    // Intentionally do NOT auto-populate unitPrice — user must enter the agreed supplier price manually
    updateLine(lineId, {
      productId: product.id,
      productCode: product.sku,
      productName: product.name,
    });
  };

  const validateOrderForm = () => {
    setFormError(null);
    setShowValidationErrors(true);

    for (const line of lines) {
      if (!line.productId) {
        const msg = 'Select a product for every product line.';
        setFormError(msg);
        toast.error(msg);
        return null;
      }
      const quantityError = validateLineQuantity(line.quantity);
      if (quantityError) {
        setFormError(quantityError);
        toast.error(quantityError);
        return null;
      }
      const trimmedPrice = line.unitPrice.trim();
      const parsedPrice = Number(trimmedPrice);
      if (!trimmedPrice || !Number.isFinite(parsedPrice) || parsedPrice <= 0) {
        const msg = `Unit price is required for "${line.productName || line.productCode || 'selected product'}". Please enter the agreed supplier price greater than zero.`;
        setFormError(msg);
        toast.error(msg);
        return null;
      }
    }

    const form = {
      supplierId: selectedSupplierId,
      orderDate,
      expectedDeliveryDate,
      paymentTerms,
      note,
      deliveryInstructions,
      items: lines.map((line) => ({
        productId: line.productId,
        quantity: Number(line.quantity),
        unitPrice: Number(line.unitPrice),
        discountType: line.discountType,
        discountValue: Number(line.discountValue),
        notes: line.notes,
      })),
    };
    const parsed = purchaseOrderFormSchema.safeParse(form);
    if (!parsed.success) {
      const msg = parsed.error.issues[0]?.message || 'Review the highlighted purchase order details.';
      setFormError(msg);
      toast.error(msg);
      return null;
    }
    if (!selectedSupplier || (selectedSupplier.status && selectedSupplier.status !== 'ACTIVE')) {
      const msg = 'Select an active supplier.';
      setFormError(msg);
      toast.error(msg);
      return null;
    }

    return parsed.data;
  };

  const handleSaveOrder = async (submitForApproval: boolean) => {
    const validatedData = validateOrderForm();
    if (!validatedData || !selectedSupplier) {
      return;
    }

    const payload: CreatePurchaseOrderPayload = {
      supplierId: selectedSupplier.id,
      orderDate: `${orderDate}T00:00:00.000Z`,
      expectedDeliveryDate: expectedDeliveryDate ? `${expectedDeliveryDate}T00:00:00.000Z` : null,
      paymentTerms: paymentTerms.trim() || undefined,
      deliveryInstructions: deliveryInstructions.trim() || undefined,
      note: note.trim() || undefined,
      items: validatedData.items.map((line) => ({
        productId: line.productId,
        qty: line.quantity,
        unitPrice: line.unitPrice,
        discountType: line.discountValue > 0 ? line.discountType : undefined,
        discountAmount: line.discountValue,
        notes: line.notes.trim() || undefined,
      })),
      submitForApproval,
    };

    setSubmitting(true);
    let revisionId: string | undefined;
    try {
      let result;
      if (!isEdit) {
        result = await createPO(payload);
      } else if (existing?.status === 'REJECTED' && id) {
        const revision = await revisePO(id);
        revisionId = revision.id;
        result = await updatePO(revision.id, payload);
      } else if (id && existing?.status === 'DRAFT') {
        result = await updatePO(id, payload);
      } else {
        setFormError('Only draft purchase orders can be edited. Create a revision for a rejected order.');
        return;
      }
      navigate(`/purchasing/orders/${result.id}`, { state: getParentReturnState() });
    } catch {
      if (revisionId) {
        toast.error('A draft revision was created but could not be updated. Continue editing the new revision.');
        navigate(`/purchasing/orders/${revisionId}/edit`, { state: getParentReturnState() });
      } else {
        setFormError('The purchase order could not be saved. Review the server error and try again.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleQuickCreateSupplier = async (payload: CreateSupplierPayload) => {
    const created = await createSupplierMutation.mutateAsync(payload);
    toast.success(`Supplier "${created.name}" created.`);
    setSelectedSupplierId(created.id);
    setIsNewSupplierModalOpen(false);
  };

  if ((isEdit && poLoading) || supplierQuery.isLoading) {
    return <TableLoadingSkeleton />;
  }

  if (isEdit && poError) {
    return (
      <div className="space-y-4">
        <Button variant="outline" onClick={() => navigate('/purchasing/orders')}><ArrowLeft className="mr-2 h-4 w-4" />Orders</Button>
        <p role="alert" className="rounded-lg border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800">{poError}</p>
      </div>
    );
  }

  if (isEdit && !poLoading && !existing) {
    return <div className="space-y-4 rounded-xl border border-rose-200 bg-rose-50 p-6">
      <h2 className="font-semibold text-rose-950">Purchase order not found</h2>
      <p className="text-sm text-rose-900">The requested purchase order could not be loaded.</p>
      <Button onClick={() => navigate('/purchasing/orders')}>Back to Purchase Orders</Button>
    </div>;
  }

  if (isEdit && existing && !['DRAFT', 'REJECTED'].includes(existing.status)) {
    return (
      <div className="space-y-4 rounded-xl border border-amber-200 bg-amber-50 p-6">
        <h2 className="font-semibold text-amber-950">This purchase order is locked</h2>
        <p className="text-sm text-amber-900">Only draft purchase orders can be edited. Its current status is {existing.status}.</p>
        <Button onClick={() => navigate(`/purchasing/orders/${existing.id}`)}>Return to Purchase Order</Button>
      </div>
    );
  }

  if (supplierQuery.isError) {
    return <div className="space-y-4 rounded-xl border border-rose-200 bg-rose-50 p-6">
      <h2 className="font-semibold text-rose-950">Supplier data could not be loaded</h2>
      <p className="text-sm text-rose-900">Reload the required purchasing data before saving a purchase order.</p>
      <div className="flex gap-2">
        <Button variant="outline" onClick={() => void supplierQuery.refetch()}>Retry Suppliers</Button>
      </div>
    </div>;
  }

  if (!supplierQuery.isLoading && suppliers.length === 0) {
    return (
      <div className="space-y-4 rounded-xl border border-slate-200 bg-white p-8 text-center">
        <Building2 className="mx-auto h-8 w-8 text-slate-400" />
        <h2 className="font-semibold text-slate-900">No active suppliers</h2>
        <p className="text-sm text-slate-500">Add or activate a supplier before creating a purchase order.</p>
        <Button onClick={() => navigate('/purchasing/suppliers')}>Manage Suppliers</Button>
      </div>
    );
  }

  return (
    <div className="space-y-6 pb-12">
      <PageHeader
        title={isEdit ? existing?.status === 'REJECTED' ? 'Create Purchase Order Revision' : 'Edit Draft Purchase Order' : 'Create Purchase Order'}
        subtitle="Prepare supplier, delivery, product, and discount details. Totals are recalculated by the server."
        backUrl="/purchasing/orders"
        backLabel={isEdit ? 'Purchase Order' : getReturnLabel('Orders')}
        onBack={() => (isEdit && id ? goBackToParent(`/purchasing/orders/${id}`) : goBack())}
        badge={<Badge variant="outline">{isEdit ? existing?.status : 'DRAFT'}</Badge>}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="outline" size="sm" disabled={submitting} onClick={() => void handleSaveOrder(false)} shortcut={['Alt', 'S']} shortcutLabel="Save Draft" className="gap-1.5">
              <Save className="h-4 w-4" />
              <span>Save Draft</span>
            </Button>
            <Button size="sm" disabled={submitting} onClick={() => void handleSaveOrder(true)} shortcut={['Ctrl', 'Enter']} shortcutLabel="Submit for Review" className="gap-1.5">
              <Send className="h-4 w-4" />
              <span>Submit for Review</span>
            </Button>
          </div>
        }
      />

      {supplierQuery.error && (
        <div role="alert" className="flex items-center gap-2 rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800">
          <AlertCircle className="h-4 w-4" />
          Supplier or product data could not be loaded. Refresh and try again.
        </div>
      )}
      {formError && <p role="alert" className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800">{formError}</p>}

      <FormSection icon={Building2} title="Supplier & Order Details" description="Supplier and delivery terms are captured on this purchase order.">
        <div className="grid gap-4 md:grid-cols-3">
          <FormField label="Supplier" required>
            <div className="flex gap-2">
              <select value={selectedSupplierId} onChange={(event) => setSelectedSupplierId(event.target.value)} className="h-9 w-full rounded-md border border-slate-300 bg-white px-3 text-sm">
                <option value="">Select an active supplier</option>
                {suppliers.map((supplier) => <option key={supplier.id} value={supplier.id}>{supplier.name}{supplier.supplierCode ? ` (${supplier.supplierCode})` : ''}</option>)}
              </select>
              <Button type="button" size="sm" variant="outline" className="shrink-0 text-xs gap-1" onClick={() => setIsNewSupplierModalOpen(true)}>
                <Plus className="h-3.5 w-3.5" />
                New
              </Button>
            </div>
          </FormField>
          <FormField label="PO Date" required>
            <Input type="date" value={orderDate} onChange={(event) => setOrderDate(event.target.value)} />
          </FormField>
          <FormField label="Expected Delivery Date">
            <Input type="date" value={expectedDeliveryDate} onChange={(event) => setExpectedDeliveryDate(event.target.value)} />
          </FormField>
          <FormField label="Payment Terms">
            <Input maxLength={100} placeholder="e.g. Net 30" value={paymentTerms} onChange={(event) => setPaymentTerms(event.target.value)} />
          </FormField>
          {selectedSupplier && <div className="md:col-span-2 rounded-lg border border-slate-200 bg-slate-50 p-3 text-sm text-slate-600">
            <div className="font-semibold text-slate-900">{selectedSupplier.name}</div>
            <div>{selectedSupplier.contactPerson || 'No contact person'}{selectedSupplier.phone ? ` · ${selectedSupplier.phone}` : ''}</div>
            <div>{selectedSupplier.address || 'No registered address'}</div>
            <div>Supplier terms: {selectedSupplier.paymentTerms || 'Not specified'}</div>
          </div>}
          <FormField label="Delivery Instructions" className="md:col-span-3">
            <Textarea maxLength={5000} rows={2} value={deliveryInstructions} onChange={(event) => setDeliveryInstructions(event.target.value)} placeholder="Delivery location and instructions" />
          </FormField>
        </div>
      </FormSection>

      <DocumentLineItemsTable
        mode="purchase"
        title="Product Lines"
        description="Enter quantities, agreed supplier unit prices, and any line discount."
        rows={poLineRows}
        onAddEmptyLine={() => setLines((current) => [...current, makeLine()])}
        onChooseProduct={chooseProduct}
        onUpdateLine={updateLine}
        onRemoveLine={(lineId) =>
          setLines((current) => current.filter((candidate) => candidate.id !== lineId))
        }
      />

      <div className="grid gap-4 lg:grid-cols-12">
        <Card className="lg:col-span-7">
          <CardHeader><CardTitle className="text-sm">Notes</CardTitle></CardHeader>
          <CardContent><Textarea maxLength={5000} rows={4} value={note} onChange={(event) => setNote(event.target.value)} placeholder="Internal purchasing notes and commercial terms" /></CardContent>
        </Card>
        <Card className="bg-slate-50 lg:col-span-5">
          <CardHeader><CardTitle className="text-sm">Order Preview (LKR)</CardTitle></CardHeader>
          <CardContent className="space-y-3 text-sm">
            <div className="flex justify-between"><span>Gross line total</span><span className="font-mono">{formatCurrency(calculation.subtotal, 'LKR')}</span></div>
            <div className="flex justify-between text-emerald-700"><span>Line discounts</span><span className="font-mono">−{formatCurrency(calculation.totalDiscount, 'LKR')}</span></div>
            <div className="flex justify-between border-t border-slate-300 pt-3 text-base font-bold"><span>Grand Total (LKR)</span><span className="font-mono">{formatCurrency(calculation.grandTotal, 'LKR')}</span></div>
            <p className="text-xs text-slate-500">The backend recalculates all discounts and totals before saving. Tax and additional charges are not configured for purchase orders.</p>
          </CardContent>
        </Card>
      </div>

      <DocumentActionBar
        status={<Badge variant="outline">{isEdit ? existing?.status : 'DRAFT'}</Badge>}
        summary={<span>Estimated total: <strong className="ml-1 font-mono">{formatCurrency(calculation.grandTotal, 'LKR')}</strong></span>}
        leftActions={<Button variant="ghost" onClick={() => navigate('/purchasing/orders')}><ArrowLeft className="mr-2 h-4 w-4" />Cancel</Button>}
        rightActions={<>
          <ConfirmButton variant="outline" confirmTitle="Save Draft Purchase Order" confirmMessage="Save the current purchase order as a draft?" confirmText="Save Draft" disabled={submitting} beforeOpen={() => Boolean(validateOrderForm())} onConfirm={() => void handleSaveOrder(false)} shortcut={['Alt', 'S']} shortcutLabel="Save Draft" className="gap-1.5"><Save className="h-4 w-4" /><span>Save Draft</span></ConfirmButton>
          <ConfirmButton
            variant="default"
            shortcut={['Ctrl', 'Enter']}
            shortcutLabel={
              role === 'DIRECTOR' || role === 'MANAGER'
                ? 'Approve & Create PO'
                : role === 'PURCHASING_MANAGER'
                  ? 'Submit for Approval'
                  : 'Submit for Review'
            }
            confirmTitle={
              role === 'DIRECTOR' || role === 'MANAGER'
                ? 'Approve & Create Purchase Order'
                : role === 'PURCHASING_MANAGER'
                  ? 'Submit for Manager Approval'
                  : 'Submit Purchase Order'
            }
            confirmMessage={
              role === 'DIRECTOR' || role === 'MANAGER'
                ? 'Create and directly approve this purchase order without additional review stages?'
                : role === 'PURCHASING_MANAGER'
                  ? 'Submit this purchase order directly for Manager/Director review? Stage 1 verification will be skipped.'
                  : 'Submit this purchase order to the Purchasing Manager for review?'
            }
            confirmText={
              role === 'DIRECTOR' || role === 'MANAGER'
                ? 'Approve & Create'
                : role === 'PURCHASING_MANAGER'
                  ? 'Submit for Approval'
                  : 'Submit for Review'
            }
            disabled={submitting}
            beforeOpen={() => Boolean(validateOrderForm())}
            onConfirm={() => void handleSaveOrder(true)}
          >
            <Send className="mr-1.5 h-4 w-4" />
            <span>
              {role === 'DIRECTOR' || role === 'MANAGER'
                ? 'Approve & Create PO'
                : role === 'PURCHASING_MANAGER'
                  ? 'Submit for Approval'
                  : 'Submit for Review'}
            </span>
          </ConfirmButton>
        </>}
      />

      <SupplierFormDialog
        open={isNewSupplierModalOpen}
        onOpenChange={setIsNewSupplierModalOpen}
        onSave={handleQuickCreateSupplier}
      />
    </div>
  );
}
