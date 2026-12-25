import { useState, useEffect, useMemo } from 'react';
import {
  Dialog,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '../../components/ui/dialog';
import { Button } from '../../components/ui/button';
import { Input } from '../../components/ui/input';
import { Select } from '../../components/ui/select';
import { Product, UnitOfMeasure } from '../../types/product';
import { validateProductData } from '../../rules/productRules';
import { Percent, Info, Plus, Sparkles, AlertCircle } from 'lucide-react';
import { useBrands, useCreateBrand } from '../../api/brands/brands.hooks';
import { useCategories, useCreateCategory } from '../../api/categories/categories.hooks';
import { productsApi } from '../../api/products/products.api';
import { useDebounce } from '../../hooks/useDebounce';
import { submitFormOnCtrlEnter } from '../../hooks/useKeyboardShortcuts';
import { ShortcutKbd } from '../../components/common/ShortcutHints';

interface ProductCreateModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  uoms: UnitOfMeasure[];
  existingProducts: Product[];
  onCreate: (product: any) => Promise<void>;
}

export function ProductCreateModal({
  open,
  onOpenChange,
  uoms,
  existingProducts,
  onCreate,
}: ProductCreateModalProps) {
  // Master data queries (Active only)
  const { data: brands = [], refetch: refetchBrands } = useBrands({ status: 'ACTIVE' });
  const { data: categories = [], refetch: refetchCategories } = useCategories({ status: 'ACTIVE' });

  // Inline mutations
  const createBrandMutation = useCreateBrand();
  const createCategoryMutation = useCreateCategory();

  // Step 1: Basic Information
  const [name, setName] = useState('');
  const [brandId, setBrandId] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [description, setDescription] = useState('');

  // SKU Preview state
  const [skuPreview, setSkuPreview] = useState('DNS-GEN-PR-000001');
  const [skuLoading, setSkuLoading] = useState(false);

  // Specifications
  const [uomId, setUomId] = useState('');
  const [hasWarranty, setHasWarranty] = useState<boolean>(true);
  const [warrantyMonthsInput, setWarrantyMonthsInput] = useState<string>('12');
  const [requiresSerialNumber, setRequiresSerialNumber] = useState(false);

  // Commercial Pricing Defaults & Floor Controls (cost & selling price come from GRN batches)
  const [minFloorPricePercentage, setMinFloorPricePercentage] = useState<string>('0');
  const [showroomDiscountPercentage, setShowroomDiscountPercentage] = useState<string>('5');

  // Customer Loyalty Discount Levels
  const [showDiscountInfo, setShowDiscountInfo] = useState(false);
  const [discLevel1, setDiscLevel1] = useState<string>('');
  const [discLevel2, setDiscLevel2] = useState<string>('');
  const [discLevel3, setDiscLevel3] = useState<string>('');

  // Inline Quick Add Modals
  const [quickAddBrandOpen, setQuickAddBrandOpen] = useState(false);
  const [newBrandName, setNewBrandName] = useState('');
  const [brandModalError, setBrandModalError] = useState<string | null>(null);

  const [quickAddCatOpen, setQuickAddCatOpen] = useState(false);
  const [newCatName, setNewCatName] = useState('');
  const [newCatCode, setNewCatCode] = useState('');
  const [catModalError, setCatModalError] = useState<string | null>(null);

  // Submission state & validation
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);

  // Auto-select initial brand / category / UOM
  useEffect(() => {
    if (brands.length > 0 && !brandId) {
      const general = brands.find((b) => b.name.toLowerCase() === 'general');
      setBrandId(general ? general.id : brands[0].id);
    }
  }, [brands, brandId]);

  useEffect(() => {
    if (categories.length > 0 && !categoryId) {
      setCategoryId(categories[0].id);
    }
  }, [categories, categoryId]);

  useEffect(() => {
    if (uoms.length > 0 && !uomId) {
      setUomId(uoms[0].id);
    }
  }, [uoms, uomId]);

  // Dynamic SKU preview generator
  const debouncedName = useDebounce(name, 300);
  const selectedBrand = useMemo(() => brands.find((b) => b.id === brandId), [brands, brandId]);

  useEffect(() => {
    let active = true;

    async function fetchSku() {
      if (!debouncedName.trim()) {
        const brandCode = (selectedBrand?.name || 'GEN').replace(/[^a-zA-Z]/g, '').slice(0, 3).toUpperCase().padEnd(3, 'X');
        setSkuPreview(`DNS-${brandCode}-PR-XXXXXX`);
        return;
      }

      try {
        setSkuLoading(true);
        const res = await productsApi.getSkuPreview({
          brandId: selectedBrand?.id,
          brandName: selectedBrand?.name,
          productName: debouncedName,
        });
        if (active) {
          setSkuPreview(res.previewSku);
        }
      } catch {
        if (active) {
          const bCode = (selectedBrand?.name || 'GEN').replace(/[^a-zA-Z]/g, '').slice(0, 3).toUpperCase().padEnd(3, 'X');
          const words = debouncedName.trim().split(/\s+/).filter(Boolean);
          const pCode = (words.length >= 2 ? words[0][0] + words[1][0] : debouncedName.slice(0, 2)).toUpperCase().padEnd(2, 'X');
          setSkuPreview(`DNS-${bCode}-${pCode}-000001`);
        }
      } finally {
        if (active) setSkuLoading(false);
      }
    }

    fetchSku();
    return () => {
      active = false;
    };
  }, [debouncedName, selectedBrand]);

  // Quick Add Brand
  const handleCreateQuickBrand = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newBrandName.trim();
    if (trimmed.length < 2) {
      setBrandModalError('Brand name must be at least 2 characters.');
      return;
    }
    try {
      setBrandModalError(null);
      const created = await createBrandMutation.mutateAsync({ name: trimmed });
      await refetchBrands();
      setBrandId(created.id);
      setNewBrandName('');
      setQuickAddBrandOpen(false);
    } catch (err: unknown) {
      setBrandModalError(err instanceof Error ? err.message : 'Failed to create brand');
    }
  };

  // Quick Add Category
  const handleCreateQuickCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newCatName.trim();
    if (trimmed.length < 2) {
      setCatModalError('Category name must be at least 2 characters.');
      return;
    }
    try {
      setCatModalError(null);
      const created = await createCategoryMutation.mutateAsync({
        name: trimmed,
        code: newCatCode.trim() ? newCatCode.trim().toUpperCase() : undefined,
      });
      await refetchCategories();
      setCategoryId(created.id);
      setNewCatName('');
      setNewCatCode('');
      setQuickAddCatOpen(false);
    } catch (err: unknown) {
      setCatModalError(err instanceof Error ? err.message : 'Failed to create category');
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    const selectedCategory = categories.find((c) => c.id === categoryId);
    const selectedUOM = uoms.find((u) => u.id === uomId) || uoms[0];

    const parsedFloorPct = Number(minFloorPricePercentage) || 0;
    const parsedShowroom = Number(showroomDiscountPercentage) || 5;

    // Up to 3 discount levels
    const rawLevels = [discLevel1, discLevel2, discLevel3]
      .map((v) => (v.trim() !== '' ? Number(v) : null))
      .filter((v): v is number => v !== null && !isNaN(v) && v >= 0 && v <= 100);
    const discountLevels = Array.from(new Set(rawLevels)).sort((a, b) => a - b);

    const trimmedWarranty = warrantyMonthsInput.trim();
    const parsedWarrantyMonths = /^\d+$/.test(trimmedWarranty)
      ? Number.parseInt(trimmedWarranty, 10)
      : NaN;
    if (hasWarranty && (!Number.isInteger(parsedWarrantyMonths) || parsedWarrantyMonths < 1)) {
      setErrors({
        warrantyMonths: 'Warranty period must be a whole number of at least 1 month when warranty is enabled.',
      });
      return;
    }

    const productPayload = {
      name: name.trim(),
      description: description.trim() || undefined,
      brandId: brandId || undefined,
      brandName: selectedBrand?.name,
      categoryId: selectedCategory?.id || '',
      categoryName: selectedCategory?.name || '',
      uomId: selectedUOM?.id || 'PCS',
      uomCode: selectedUOM?.code || 'PCS',
      unitOfMeasure: (selectedUOM?.code || 'PCS') as any,
      pricing: {
        costPrice: 0,
        currentSellingPrice: 0,
        minimumSellingPrice: 0,
        minFloorPricePercentage: parsedFloorPct,
        maxDiscountPercentage: discountLevels.length > 0 ? Math.max(...discountLevels) : 0,
        showroomDiscountPercentage: parsedShowroom,
        taxRatePercentage: 18,
        discountLevels,
      },
      minFloorPricePercentage: parsedFloorPct,
      discountLevels,
      warrantyPeriodMonths: hasWarranty ? parsedWarrantyMonths : 0,
      status: 'ACTIVE' as const,
      approvalStatus: 'APPROVED' as const,
      stockOnHand: 0,
      damagedStock: 0,
      requiresSerialNumber,
    };

    const validation = validateProductData({ ...productPayload, existingProducts });
    if (!validation.isValid) {
      setErrors(validation.errors);
      return;
    }

    try {
      setSubmitting(true);
      setErrors({});
      await onCreate(productPayload);
      onOpenChange(false);
      // Reset form
      setName('');
      setDescription('');
      setHasWarranty(true);
      setWarrantyMonthsInput('12');
      setMinFloorPricePercentage('0');
      setShowroomDiscountPercentage('5');
      setDiscLevel1('');
      setDiscLevel2('');
      setDiscLevel3('');
    } catch (err: unknown) {
      setErrors({ form: err instanceof Error ? err.message : 'Creation failed' });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <>
      <Dialog open={open} onOpenChange={onOpenChange} size="xl">
        <DialogHeader>
          <DialogTitle>Create Product Master Item</DialogTitle>
          <DialogDescription>
            Add an authoritative product definition. SKU and barcodes are automatically generated and enforced.
          </DialogDescription>
        </DialogHeader>

        <form
          onSubmit={handleSubmit}
          onKeyDown={submitFormOnCtrlEnter}
          className="space-y-4 max-h-[75vh] overflow-y-auto pr-1"
        >
          {errors.form && (
            <div className="flex items-center gap-2 p-2.5 rounded-lg bg-rose-50 text-rose-700 text-xs">
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>{errors.form}</span>
            </div>
          )}

          {/* Step 1: Product Name, Brand, Category */}
          <div className="space-y-3 p-3.5 bg-slate-50/80 rounded-xl border border-slate-200/80">
            <div>
              <label className="block text-xs font-semibold text-slate-800 mb-1">
                Product Full Name <span className="text-rose-500">*</span>
              </label>
              <Input
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Schneider Acti9 32A Double Pole MCB"
                error={errors.name}
                autoFocus
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="block text-xs font-semibold text-slate-800">
                    Brand
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      setNewBrandName('');
                      setBrandModalError(null);
                      setQuickAddBrandOpen(true);
                    }}
                    className="text-[11px] text-indigo-600 hover:text-indigo-800 font-semibold inline-flex items-center gap-0.5 hover:underline focus:outline-none"
                  >
                    <Plus className="h-3 w-3" /> New Brand
                  </button>
                </div>
                <Select value={brandId} onChange={(e) => setBrandId(e.target.value)}>
                  {brands.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name}
                    </option>
                  ))}
                </Select>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="block text-xs font-semibold text-slate-800">
                    Category <span className="text-rose-500">*</span>
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      setNewCatName('');
                      setNewCatCode('');
                      setCatModalError(null);
                      setQuickAddCatOpen(true);
                    }}
                    className="text-[11px] text-indigo-600 hover:text-indigo-800 font-semibold inline-flex items-center gap-0.5 hover:underline focus:outline-none"
                  >
                    <Plus className="h-3 w-3" /> New Category
                  </button>
                </div>
                <Select value={categoryId} onChange={(e) => setCategoryId(e.target.value)}>
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} {c.code ? `(${c.code})` : ''}
                    </option>
                  ))}
                </Select>
              </div>
            </div>

            {/* Automatically Generated SKU Preview */}
            <div className="pt-1">
              <div className="flex items-center justify-between mb-1">
                <label className="block text-xs font-semibold text-slate-700">
                  Auto-Generated SKU Preview
                </label>
                <span className="text-[10px] text-indigo-600 font-medium inline-flex items-center gap-1 bg-indigo-50 px-2 py-0.5 rounded-full border border-indigo-100">
                  <Sparkles className="h-3 w-3" /> DNS-BBB-PP-NNNNNN
                </span>
              </div>
              <div className="relative">
                <Input
                  value={skuPreview}
                  readOnly
                  disabled
                  className="bg-white/80 font-mono font-bold text-slate-800 text-xs tracking-wider cursor-not-allowed border-indigo-200"
                />
                {skuLoading && (
                  <span className="absolute right-3 top-2.5 text-[11px] text-slate-400">
                    Updating...
                  </span>
                )}
              </div>
              <p className="text-[11px] text-slate-500 mt-1">
                The atomic PostgreSQL sequence generates an authoritative unique 6-digit sequence upon creation.
              </p>
            </div>
          </div>

          {/* Unit of Measure & Warranty */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Unit of Measure <span className="text-rose-500">*</span>
              </label>
              <Select value={uomId} onChange={(e) => setUomId(e.target.value)}>
                {uoms.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.name} ({u.symbol})
                  </option>
                ))}
              </Select>
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <label className="block text-xs font-semibold text-slate-700">
                  Warranty Coverage
                </label>
                <div className="inline-flex rounded-md border border-slate-200 bg-slate-50 p-0.5 text-xs">
                  <button
                    type="button"
                    onClick={() => {
                      setHasWarranty(true);
                      const current = Number.parseInt(warrantyMonthsInput.trim(), 10);
                      if (!Number.isInteger(current) || current < 1) {
                        setWarrantyMonthsInput('12');
                      }
                    }}
                    className={`px-2.5 py-1 rounded font-medium cursor-pointer transition-colors ${
                      hasWarranty
                        ? 'bg-primary text-white shadow-2xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Yes
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setHasWarranty(false);
                      setWarrantyMonthsInput('');
                    }}
                    className={`px-2.5 py-1 rounded font-medium cursor-pointer transition-colors ${
                      !hasWarranty
                        ? 'bg-slate-700 text-white shadow-2xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    No
                  </button>
                </div>
              </div>
              {hasWarranty ? (
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <Input
                      type="number"
                      min="1"
                      step="1"
                      value={warrantyMonthsInput}
                      onChange={(e) => setWarrantyMonthsInput(e.target.value)}
                      placeholder="12"
                      error={errors.warrantyMonths}
                      className="flex-1"
                    />
                    <span className="text-xs text-slate-500 shrink-0">Months</span>
                  </div>
                </div>
              ) : (
                <p className="text-[11px] text-slate-500">
                  No warranty coverage — sold units will not require warranty registration.
                </p>
              )}
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Description / Remarks
              </label>
              <Input
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Optional notes"
              />
            </div>
          </div>

          {/* Track Serial Numbers */}
          <div className="flex items-center gap-2.5 p-3 rounded-lg border border-indigo-100 bg-indigo-50/50">
            <input
              type="checkbox"
              id="modalRequiresSerial"
              checked={requiresSerialNumber}
              onChange={(e) => setRequiresSerialNumber(e.target.checked)}
              className="h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500 cursor-pointer"
            />
            <label
              htmlFor="modalRequiresSerial"
              className="text-xs font-semibold text-slate-800 cursor-pointer select-none"
            >
              Track Serial Numbers (Requires mandatory unit-wise manufacturer serial numbers in GRN receiving)
            </label>
          </div>

          {/* Commercial Pricing & Floor Controls */}
          <div className="rounded-xl border border-slate-200 p-3.5 space-y-3 bg-white">
            <div className="font-semibold text-xs text-slate-900 flex items-center justify-between">
              <span>Commercial Pricing & Floor Controls</span>
              <span className="text-[11px] font-normal text-indigo-600 bg-indigo-50 px-2 py-0.5 rounded-full border border-indigo-100">
                Batch-Level Pricing
              </span>
            </div>

            <div className="p-3 bg-slate-50/80 rounded-lg border border-slate-200 text-xs text-slate-600 flex items-start gap-2.5">
              <Info className="h-4 w-4 text-indigo-600 shrink-0 mt-0.5" />
              <div>
                <p className="font-medium text-slate-800">Batch-Level Cost & Selling Prices</p>
                <p className="text-[11px] text-slate-500 mt-0.5 leading-relaxed">
                  Cost and selling prices are determined when inventory batches are received through GRN costing and pricing.
                  Once stock is received, batch-level prices will reflect automatically in the Product Master.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="block text-xs font-semibold text-slate-700">
                    Default Min Floor %
                  </label>
                  <span className="text-[10px] text-indigo-600 font-medium">0 - 100%</span>
                </div>
                <Input
                  type="number"
                  step="0.1"
                  min="0"
                  max="100"
                  value={minFloorPricePercentage}
                  onChange={(e) => setMinFloorPricePercentage(e.target.value)}
                  placeholder="0.00"
                  error={errors.minFloorPricePercentage}
                />
                <p className="text-[10px] text-slate-400 mt-0.5">
                  Default floor markup percentage inherited by future GRN batches.
                </p>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Showroom Discount (%)
                </label>
                <Input
                  type="number"
                  step="0.1"
                  min="0"
                  max="100"
                  value={showroomDiscountPercentage}
                  onChange={(e) => setShowroomDiscountPercentage(e.target.value)}
                  placeholder="5"
                />
                <p className="text-[10px] text-slate-400 mt-0.5">
                  Standard showroom walk-in customer discount limit.
                </p>
              </div>
            </div>
          </div>

          {/* Discount Levels Card */}
          <div className="rounded-xl border border-indigo-200/90 bg-indigo-50/40 p-3.5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <div className="flex h-6 w-6 items-center justify-center rounded-md bg-indigo-100 text-indigo-700 shrink-0">
                  <Percent className="h-3.5 w-3.5" />
                </div>
                <span className="font-semibold text-xs text-slate-900">
                  Product Discount Levels (Up to 3 levels)
                </span>
              </div>
              <button
                type="button"
                onClick={() => setShowDiscountInfo(!showDiscountInfo)}
                className="text-[11px] text-indigo-600 hover:text-indigo-800 font-medium inline-flex items-center gap-1 focus:outline-none"
              >
                <Info className="h-3 w-3" />
                {showDiscountInfo ? 'Hide policy' : 'View policy'}
              </button>
            </div>

            {showDiscountInfo && (
              <div className="p-2.5 rounded-lg bg-white/90 border border-indigo-100 text-[11px] text-slate-600 space-y-1">
                <p>
                  <strong>Level 1:</strong> Standard limit for <em>New</em> customer tier.
                </p>
                <p>
                  <strong>Level 2:</strong> Intermediate limit for <em>Premium</em> customer tier.
                </p>
                <p>
                  <strong>Level 3:</strong> Maximum commercial limit for <em>Platinum</em> VIP tier.
                </p>
              </div>
            )}

            <div className="grid grid-cols-3 gap-2.5">
              <div>
                <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                  Level 1 (%)
                </label>
                <Input
                  type="number"
                  step="0.1"
                  min="0"
                  max="100"
                  value={discLevel1}
                  onChange={(e) => setDiscLevel1(e.target.value)}
                  placeholder="e.g. 5.0"
                  className="bg-white"
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                  Level 2 (%)
                </label>
                <Input
                  type="number"
                  step="0.1"
                  min="0"
                  max="100"
                  value={discLevel2}
                  onChange={(e) => setDiscLevel2(e.target.value)}
                  placeholder="e.g. 10.0"
                  className="bg-white"
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                  Level 3 (%)
                </label>
                <Input
                  type="number"
                  step="0.1"
                  min="0"
                  max="100"
                  value={discLevel3}
                  onChange={(e) => setDiscLevel3(e.target.value)}
                  placeholder="e.g. 15.0"
                  className="bg-white"
                />
              </div>
            </div>
            <p className="text-[10px] text-slate-500">
              Leave unused levels blank. Values are automatically ordered from lowest to highest.
            </p>
          </div>

          <DialogFooter className="pt-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => onOpenChange(false)}
              disabled={submitting}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              size="sm"
              disabled={submitting}
              aria-keyshortcuts="Control+Enter Meta+Enter"
              className="gap-1.5"
            >
              <span>{submitting ? 'Creating Product...' : 'Create Product Master Item'}</span>
              <ShortcutKbd keys={['Ctrl', 'Enter']} className="border-white/25 bg-white/15 text-white" />
            </Button>
          </DialogFooter>
        </form>
      </Dialog>

      {/* Quick Add Brand Modal */}
      <Dialog open={quickAddBrandOpen} onOpenChange={setQuickAddBrandOpen} size="sm">
        <DialogHeader>
          <DialogTitle>Quick Add Brand</DialogTitle>
          <DialogDescription>
            Add a new brand without leaving the product creation form.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={handleCreateQuickBrand} onKeyDown={submitFormOnCtrlEnter} className="space-y-3 pt-2">
          {brandModalError && (
            <div className="p-2 rounded bg-rose-50 text-rose-700 text-xs">
              {brandModalError}
            </div>
          )}
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Brand Name <span className="text-rose-500">*</span>
            </label>
            <Input
              value={newBrandName}
              onChange={(e) => setNewBrandName(e.target.value)}
              placeholder="e.g. Siemens"
              autoFocus
            />
          </div>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setQuickAddBrandOpen(false)}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              size="sm"
              disabled={createBrandMutation.isPending}
              aria-keyshortcuts="Control+Enter Meta+Enter"
              className="gap-1.5"
            >
              <span>{createBrandMutation.isPending ? 'Saving...' : 'Save Brand'}</span>
              <ShortcutKbd keys={['Ctrl', 'Enter']} className="border-white/25 bg-white/15 text-white" />
            </Button>
          </DialogFooter>
        </form>
      </Dialog>

      {/* Quick Add Category Modal */}
      <Dialog open={quickAddCatOpen} onOpenChange={setQuickAddCatOpen} size="sm">
        <DialogHeader>
          <DialogTitle>Quick Add Category</DialogTitle>
          <DialogDescription>
            Add a new classification category for organizing products.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={handleCreateQuickCategory} onKeyDown={submitFormOnCtrlEnter} className="space-y-3 pt-2">
          {catModalError && (
            <div className="p-2 rounded bg-rose-50 text-rose-700 text-xs">
              {catModalError}
            </div>
          )}
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Category Name <span className="text-rose-500">*</span>
            </label>
            <Input
              value={newCatName}
              onChange={(e) => {
                setNewCatName(e.target.value);
                if (!newCatCode) {
                  setNewCatCode(e.target.value.trim().toUpperCase().replace(/[^A-Z0-9]/g, '-').slice(0, 15));
                }
              }}
              placeholder="e.g. Industrial Automation"
              autoFocus
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Category Code
            </label>
            <Input
              value={newCatCode}
              onChange={(e) => setNewCatCode(e.target.value.toUpperCase())}
              placeholder="e.g. IND-AUTO"
            />
          </div>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setQuickAddCatOpen(false)}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              size="sm"
              disabled={createCategoryMutation.isPending}
              aria-keyshortcuts="Control+Enter Meta+Enter"
              className="gap-1.5"
            >
              <span>{createCategoryMutation.isPending ? 'Saving...' : 'Save Category'}</span>
              <ShortcutKbd keys={['Ctrl', 'Enter']} className="border-white/25 bg-white/15 text-white" />
            </Button>
          </DialogFooter>
        </form>
      </Dialog>
    </>
  );
}
