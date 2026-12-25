import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import {
  PRODUCT_UNIT_OF_MEASURES,
  type ProductUnitOfMeasure,
} from '../api/products/products.types';
import { ApiProductRepository } from '../repositories/ApiProductRepository';
import { ProductEditModal } from '../features/products/ProductEditModal';
import { ProductDeleteDialog } from '../features/products/ProductDeleteDialog';
import { ProductTable } from '../features/products/ProductTable';
import { productsApi } from '../api/products/products.api';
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
});
