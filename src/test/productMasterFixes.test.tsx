import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import {
  PRODUCT_UNIT_OF_MEASURES,
  type ProductUnitOfMeasure,
} from '../api/products/products.types';
import { ApiProductRepository } from '../repositories/ApiProductRepository';
import { ProductCreateModal } from '../features/products/ProductCreateModal';
import { ProductEditModal } from '../features/products/ProductEditModal';
import { ProductDeleteDialog } from '../features/products/ProductDeleteDialog';
import { ProductTable } from '../features/products/ProductTable';
import { BatchPricingHistoryModal } from '../features/products/BatchPricingHistoryModal';
import { productsApi } from '../api/products/products.api';
import { brandsApi } from '../api/brands/brands.api';
import { categoriesApi } from '../api/categories/categories.api';
import { hasPermission } from '../rules/permissions';
import type { Product } from '../types/product';
import type { UserRole } from '../types/auth';

let mockRole: UserRole = 'DIRECTOR';

vi.mock('../hooks/useAuth', () => ({
  useAuth: () => ({
    currentUser: { id: 'u-1', name: 'Test User', role: mockRole },
    role: mockRole,
    isAuthenticated: true,
    hasPermission: (perm: any) => hasPermission(mockRole, perm),
  }),
}));

function renderWithQuery(ui: React.ReactElement) {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
      mutations: { retry: false },
    },
  });
  return render(<QueryClientProvider client={queryClient}>{ui}</QueryClientProvider>);
}

const sampleProduct: Product = {
  id: 'prod-uuid-1',
  sku: 'DNS-SCH-MC-000001',
  name: 'Schneider Acti9 16A MCB',
  description: 'Single pole MCB',
  categoryId: 'cat-1',
  categoryName: 'Switchgear',
  brandId: 'brand-1',
  brandName: 'Schneider',
  uomId: 'PCS',
  uomCode: 'PCS',
  barcode: '8901234567890',
  pricing: {
    costPrice: 800,
    currentSellingPrice: 1200,
    minimumSellingPrice: 950,
    minFloorPricePercentage: 15,
    maxDiscountPercentage: 10,
    showroomDiscountPercentage: 5,
    taxRatePercentage: 0,
    discountLevels: [5, 10],
  },
  minFloorPricePercentage: 15,
  discountLevels: [5, 10],
  warrantyPeriodMonths: 12,
  status: 'ACTIVE',
  approvalStatus: 'APPROVED',
  stockOnHand: 0,
  damagedStock: 0,
  lowStockAlertLevel: 5,
  requiresSerialNumber: false,
  createdAt: '2026-12-01T00:00:00Z',
  updatedAt: '2026-12-01T00:00:00Z',
};

describe('Product Master fixes (UOM, Status, Warranty Editing, Soft Delete)', () => {
  beforeEach(() => {
    mockRole = 'DIRECTOR';
    vi.restoreAllMocks();
  });

  it('exposes all 13 valid Prisma ProductUnitOfMeasure values and zero invalid codes', async () => {
    const expected: ProductUnitOfMeasure[] = [
      'PCS',
      'BOX',
      'PACK',
      'SET',
      'KG',
      'G',
      'L',
      'ML',
      'M',
      'CM',
      'ROLL',
      'PAIR',
      'DOZEN',
    ];

    expect(PRODUCT_UNIT_OF_MEASURES.map((u) => u.code)).toEqual(expected);
    expect(PRODUCT_UNIT_OF_MEASURES.map((u) => u.id)).toEqual(expected);
    for (const invalid of ['MTR', 'PKT', 'LTR']) {
      expect(PRODUCT_UNIT_OF_MEASURES.some((u) => u.code === (invalid as any))).toBe(false);
    }

    const repo = new ApiProductRepository();
    const repoUoms = await repo.getUOMs();
    expect(repoUoms.map((u) => u.code)).toEqual(expected);
  });

  it('grants products:delete strictly to DIRECTOR and MANAGER', () => {
    expect(hasPermission('DIRECTOR', 'products:delete')).toBe(true);
    expect(hasPermission('MANAGER', 'products:delete')).toBe(true);
    expect(hasPermission('SALES_MANAGER', 'products:delete')).toBe(false);
    expect(hasPermission('STOCK_MANAGER', 'products:delete')).toBe(false);
    expect(hasPermission('PURCHASING_MANAGER', 'products:delete')).toBe(false);
    expect(hasPermission('FINANCE_MANAGER', 'products:delete')).toBe(false);
  });

  it('ProductEditModal excludes DISCONTINUED and lets users clear & edit warranty period cleanly', async () => {
    const updateSpy = vi
      .spyOn(productsApi, 'updateProduct')
      .mockResolvedValue({ ...sampleProduct, warrantyPeriodMonths: 24 } as any);
    const onOpenChange = vi.fn();

    renderWithQuery(
      <ProductEditModal product={sampleProduct} open={true} onOpenChange={onOpenChange} />,
    );

    expect(screen.queryByText('DISCONTINUED')).not.toBeInTheDocument();

    const warrantyInput = screen.getByPlaceholderText('Months') as HTMLInputElement;
    expect(warrantyInput.value).toBe('12');

    // Clearing the field must NOT snap back to "1"
    fireEvent.change(warrantyInput, { target: { value: '' } });
    expect(warrantyInput.value).toBe('');

    // Submitting while empty shows validation error instead of sending invalid value
    fireEvent.click(screen.getByRole('button', { name: /save changes/i }));
    expect(
      await screen.findByText(/warranty period must be a whole number of at least 1 month/i),
    ).toBeInTheDocument();
    expect(updateSpy).not.toHaveBeenCalled();

    // Entering 24 submits updated warrantyPeriod cleanly
    fireEvent.change(warrantyInput, { target: { value: '24' } });
    fireEvent.click(screen.getByRole('button', { name: /save changes/i }));

    await waitFor(() => {
      expect(updateSpy).toHaveBeenCalledWith(
        sampleProduct.id,
        expect.objectContaining({
          hasWarranty: true,
          warrantyPeriod: 24,
          status: 'ACTIVE',
        }),
      );
    });
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  it('ProductDeleteDialog invokes DELETE /products/:id on confirmation and displays guard errors', async () => {
    const deleteSpy = vi
      .spyOn(productsApi, 'deleteProduct')
      .mockRejectedValueOnce(
        new Error(
          "Cannot delete product 'Schneider Acti9 16A MCB' because commercial or transaction records reference it. Change status to INACTIVE instead.",
        ),
      )
      .mockResolvedValueOnce({ message: 'Product deleted.' });

    const onOpenChange = vi.fn();
    const onDeleted = vi.fn();

    renderWithQuery(
      <ProductDeleteDialog
        product={sampleProduct}
        open={true}
        onOpenChange={onOpenChange}
        onDeleted={onDeleted}
      />,
    );

    // First attempt surfaces backend guard error
    fireEvent.click(screen.getByRole('button', { name: /confirm delete/i }));
    expect(await screen.findByText(/Change status to INACTIVE instead/i)).toBeInTheDocument();
    expect(onOpenChange).not.toHaveBeenCalled();

    // Second attempt succeeds and closes modal
    fireEvent.click(screen.getByRole('button', { name: /confirm delete/i }));
    await waitFor(() => {
      expect(deleteSpy).toHaveBeenCalledTimes(2);
      expect(deleteSpy).toHaveBeenCalledWith(sampleProduct.id);
      expect(onOpenChange).toHaveBeenCalledWith(false);
      expect(onDeleted).toHaveBeenCalledWith(sampleProduct);
    });
  });

  it('ProductTable renders Soft Delete action only for DIRECTOR / MANAGER', () => {
    const onDelete = vi.fn();
    const { rerender } = renderWithQuery(
      <ProductTable products={[sampleProduct]} onView={vi.fn()} onDelete={onDelete} />,
    );

    expect(screen.getByTitle('Soft Delete Product')).toBeInTheDocument();

    mockRole = 'SALES_MANAGER';
    rerender(
      <QueryClientProvider client={new QueryClient()}>
        <ProductTable products={[sampleProduct]} onView={vi.fn()} onDelete={onDelete} />
      </QueryClientProvider>,
    );

    expect(screen.queryByTitle('Soft Delete Product')).not.toBeInTheDocument();
  });

  it('ProductCreateModal does not show a Minimum Floor Price / Default Min Floor % input field and creates product without requiring it', async () => {
    vi.spyOn(brandsApi, 'listBrands').mockResolvedValue([
      { id: 'brand-1', name: 'General', status: 'ACTIVE' } as any,
    ]);
    vi.spyOn(categoriesApi, 'listCategories').mockResolvedValue([
      { id: 'cat-1', name: 'Switchgear', code: 'SWG', status: 'ACTIVE' } as any,
    ]);
    vi.spyOn(productsApi, 'getSkuPreview').mockResolvedValue({
      previewPrefix: 'DNS-GEN-TE',
      previewSku: 'DNS-GEN-TE-XXXXXX',
      note: '',
    });

    const onCreate = vi.fn().mockResolvedValue(undefined);
    const onOpenChange = vi.fn();

    renderWithQuery(
      <ProductCreateModal
        open={true}
        onOpenChange={onOpenChange}
        uoms={PRODUCT_UNIT_OF_MEASURES}
        existingProducts={[]}
        onCreate={onCreate}
      />,
    );

    expect(screen.queryByText(/Default Min Floor %/i)).not.toBeInTheDocument();
    expect(screen.queryByPlaceholderText('0.00')).not.toBeInTheDocument();

    // Clicking the compact (i) InfoHint reveals batch-level pricing guidance cleanly
    fireEvent.click(screen.getByRole('button', { name: /Batch pricing info/i }));
    expect(
      screen.getByText(/minimum floor percentage are configured at the batch level during GRN costing and pricing/i),
    ).toBeInTheDocument();

    const nameInput = screen.getByPlaceholderText(/Schneider Acti9 32A Double Pole MCB/i);
    fireEvent.change(nameInput, { target: { value: 'ABB 20A Single Pole Breaker' } });

    await waitFor(() => {
      const selects = screen.getAllByRole('combobox');
      expect(selects[1]).toHaveTextContent(/Switchgear/i);
    });

    fireEvent.click(screen.getByRole('button', { name: /Create Product Master Item/i }));

    await waitFor(() => {
      expect(onCreate).toHaveBeenCalledTimes(1);
    });

    const submittedPayload = onCreate.mock.calls[0][0];
    expect(submittedPayload.name).toBe('ABB 20A Single Pole Breaker');
    expect(submittedPayload.minFloorPricePercentage).toBeUndefined();
    expect(submittedPayload.pricing?.minFloorPricePercentage).toBeUndefined();
  });

  it('ProductTable removes the Floor % column and does not render product-level floor percentages', () => {
    renderWithQuery(
      <ProductTable
        products={[sampleProduct]}
        onView={vi.fn()}
        onEdit={vi.fn()}
        onDelete={vi.fn()}
        onViewBatchPricing={vi.fn()}
      />,
    );

    expect(screen.queryByText('Floor %')).not.toBeInTheDocument();
    expect(screen.queryByTitle('Update Floor Price Percentage')).not.toBeInTheDocument();
    expect(screen.queryByText('15%')).not.toBeInTheDocument();
    expect(screen.getByTitle('View Batch Pricing & Stock Breakdown')).toBeInTheDocument();
  });

  it('ProductEditModal does not expose a product-level Default Min Floor Price % field or send minFloorPricePercentage', async () => {
    const updateSpy = vi
      .spyOn(productsApi, 'updateProduct')
      .mockResolvedValue({ ...sampleProduct } as any);

    renderWithQuery(
      <ProductEditModal product={sampleProduct} open={true} onOpenChange={vi.fn()} />,
    );

    expect(screen.queryByText(/Default Min Floor Price %/i)).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /save changes/i }));

    await waitFor(() => {
      expect(updateSpy).toHaveBeenCalledTimes(1);
    });
    const sentPayload = updateSpy.mock.calls[0][1] as Record<string, unknown>;
    expect(sentPayload.minFloorPricePercentage).toBeUndefined();
  });

  it('BatchPricingHistoryModal displays each batch Minimum Floor Price in a dedicated Minimum Floor Price column', async () => {
    vi.spyOn(productsApi, 'getBatchPricing').mockResolvedValue({
      productId: sampleProduct.id,
      productName: sampleProduct.name,
      sku: sampleProduct.sku,
      barcode: sampleProduct.barcode,
      summary: {
        totalBatches: 2,
        activeBatches: 2,
        holdBatches: 0,
        depletedBatches: 0,
        totalAvailableQty: 25,
        latestCostPrice: 1000,
        latestSellingPrice: 1450,
        eligibleForPriceUpdate: 2,
      },
      batches: [
        {
          id: 'batch-1',
          batchNumber: 'BATCH-001',
          grnId: 'grn-1',
          grnNumber: 'GRN-0001',
          grnDate: '2026-12-01T00:00:00Z',
          grnStatus: 'COMPLETED',
          supplierName: 'Acme Electricals',
          unitCost: 900,
          sellingPrice: 1400,
          minFloorPricePercentage: 0,
          minimumFloorPrice: 900,
          initialQuantity: 10,
          availableQuantity: 10,
          status: 'ACTIVE',
          receivedDate: '2026-12-01T00:00:00Z',
          createdAt: '2026-12-01T00:00:00Z',
          updatedAt: '2026-12-01T00:00:00Z',
        },
        {
          id: 'batch-2',
          batchNumber: 'BATCH-002',
          grnId: 'grn-2',
          grnNumber: 'GRN-0002',
          grnDate: '2026-12-10T00:00:00Z',
          grnStatus: 'COMPLETED',
          supplierName: 'Acme Electricals',
          unitCost: 1000,
          sellingPrice: 1450,
          minFloorPricePercentage: 15,
          minimumFloorPrice: 1150,
          initialQuantity: 15,
          availableQuantity: 15,
          status: 'ACTIVE',
          receivedDate: '2026-12-10T00:00:00Z',
          createdAt: '2026-12-10T00:00:00Z',
          updatedAt: '2026-12-10T00:00:00Z',
        },
      ],
      priceHistory: [],
    });

    renderWithQuery(
      <BatchPricingHistoryModal
        productId={sampleProduct.id}
        productName={sampleProduct.name}
        sku={sampleProduct.sku}
        open={true}
        onOpenChange={vi.fn()}
      />,
    );

    expect(await screen.findByText('Minimum Floor Price')).toBeInTheDocument();
    expect(screen.queryByText('Floor %')).not.toBeInTheDocument();
    expect(screen.getByText('BATCH-001')).toBeInTheDocument();
    expect(screen.getByText('BATCH-002')).toBeInTheDocument();
    expect(screen.getAllByText('LKR 900.00').length).toBeGreaterThanOrEqual(2);
    expect(screen.getByText('LKR 1,150.00')).toBeInTheDocument();
    expect(screen.getByText('0% floor')).toBeInTheDocument();
    expect(screen.getByText('15% floor')).toBeInTheDocument();
  });
});
