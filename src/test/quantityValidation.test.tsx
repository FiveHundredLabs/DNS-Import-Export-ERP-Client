import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import type { ReactNode } from 'react';
import {
  QUANTITY_REQUIRED_MESSAGE,
  QUANTITY_INVALID_MESSAGE,
  parseQuantityInput,
  validateLineQuantity,
  getVisibleQuantityError,
  toSafeCalculationQuantity,
} from '../utils/quantityValidation';
import {
  DocumentLineItemsTable,
  type SalesDocumentLineRow,
  type PurchaseDocumentLineRow,
} from '../components/common/DocumentLineItemsTable';
import { PurchaseOrderCreateEditPage } from '../features/purchasing/PurchaseOrderCreateEditPage';
import { OrderCreateEditPage } from '../features/orders/OrderCreateEditPage';
import { QuotationCreateEditPage } from '../features/quotations/QuotationCreateEditPage';
import { GRNCreateEditPage } from '../features/inventory/GRNCreateEditPage';

const mockCreatePO = vi.fn();
const mockCreateOrder = vi.fn();
const mockCreateQuotation = vi.fn();
const mockToastError = vi.fn();
const mockRemainingItems = vi.fn();

const mockSupplier = {
  id: '11111111-1111-4111-8111-111111111111',
  name: 'Lanka Electrical Imports',
  supplierCode: 'SUP-001',
  status: 'ACTIVE',
  paymentTerms: 'Net 30',
};

const mockCustomer = {
  id: '22222222-2222-4222-8222-222222222222',
  code: 'CUST-001',
  name: 'Colombo Traders',
  type: 'DEALER',
  address: '12 Galle Road, Colombo',
  deliveryAddress: '12 Galle Road, Colombo',
  status: 'ACTIVE',
  approvalStage: 'APPROVED',
  loyaltyTier: 'SILVER',
  loyaltyLevel: 'SILVER',
  commercialTerms: {
    creditDays: 30,
    creditLimit: 500000,
    paymentTermNotes: '30 Days Credit',
  },
  financials: {
    overdue: 0,
    availableCredit: 500000,
    currentOutstanding: 0,
    outstandingBalance: 0,
  },
};

const mockProduct = {
  id: '33333333-3333-4333-8333-333333333333',
  sku: 'DNS-PG-001',
  name: 'Power Grill',
  uomCode: 'PCS',
  stockOnHand: 20,
  damagedStock: 0,
  pricing: {
    costPrice: 2000,
    currentSellingPrice: 3000,
    minimumSellingPrice: 2400,
  },
};

vi.mock('sonner', () => ({
  toast: {
    error: (...args: unknown[]) => mockToastError(...args),
    success: vi.fn(),
    warning: vi.fn(),
    info: vi.fn(),
  },
}));

const mockAuthUser = { id: 'usr-dir-1', name: 'Director User', role: 'DIRECTOR' };
const mockAuthState = {
  role: 'DIRECTOR',
  currentUser: mockAuthUser,
  user: mockAuthUser,
  hasPermission: () => true,
  canAccessRoute: () => true,
  refreshCurrentUser: vi.fn(),
};
const mockCreditConfigResult = {
  data: { defaultCreditDays: 30, defaultCreditLimit: 500000 },
};

vi.mock('../hooks/useAuth', () => ({
  useAuth: () => mockAuthState,
}));

vi.mock('../api/suppliers/suppliers.hooks', () => ({
  useSuppliers: () => ({ data: [mockSupplier], isLoading: false, isError: false }),
  useSupplierLookup: () => ({ data: [mockSupplier], isLoading: false, isError: false, refetch: vi.fn() }),
  useCreateSupplier: () => ({ mutateAsync: vi.fn(), isPending: false }),
}));

vi.mock('../hooks/usePurchaseOrders', () => ({
  purchaseOrderQueryKeys: { all: ['purchase-orders'] },
  usePurchaseOrder: () => ({ purchaseOrder: null, loading: false, error: null }),
  usePurchaseOrderActions: () => ({
    createPO: mockCreatePO,
    updatePO: vi.fn(),
    revisePO: vi.fn(),
  }),
  usePurchaseOrders: () => ({
    purchaseOrders: [
      {
        id: '44444444-4444-4444-8444-444444444444',
        poNumber: 'PO-2026-0100',
        supplierId: mockSupplier.id,
        supplierName: mockSupplier.name,
        status: 'APPROVED',
        items: [],
      },
    ],
    loading: false,
    refetch: vi.fn(),
  }),
}));

vi.mock('../api/purchase-orders/purchase-orders.api', () => ({
  purchaseOrdersApi: {
    remainingItems: (...args: unknown[]) => mockRemainingItems(...args),
  },
}));

vi.mock('../hooks/useOrders', () => ({
  useOrders: () => ({
    createOrder: mockCreateOrder,
    updateOrder: vi.fn(),
  }),
}));

vi.mock('../api/orders/orders.hooks', () => ({
  useApproveOrder: () => ({ mutateAsync: vi.fn(), isPending: false }),
}));

vi.mock('../hooks/useQuotations', () => ({
  useQuotations: () => ({
    createQuotation: mockCreateQuotation,
    updateQuotation: vi.fn(),
  }),
}));

vi.mock('../api/credit-terms/credit-terms.hooks', () => ({
  useCreditTermsConfig: () => mockCreditConfigResult,
}));

vi.mock('../hooks/useGRN', () => ({
  useGRN: () => ({ refetch: vi.fn() }),
}));

vi.mock('../hooks/useProducts', () => ({
  useProducts: () => ({ products: [mockProduct] }),
}));

vi.mock('../services/CustomerService', () => ({
  customerService: {
    getCustomer: vi.fn(async () => mockCustomer),
  },
}));

vi.mock('../api/products/products.api', () => ({
  productsApi: {
    getOrderableBatches: vi.fn(async () => ({
      batches: [
        {
          id: '55555555-5555-4555-8555-555555555555',
          batchNumber: 'BAT-2026-001',
          availableQuantity: 12,
          initialQuantity: 20,
          unitCost: 2000,
          sellingPrice: 3000,
          minFloorPricePercentage: 10,
          receivedDate: '2026-12-01T00:00:00.000Z',
          grn: { grnNumber: 'GRN-001' },
        },
      ],
    })),
  },
}));

vi.mock('../components/selectors/ProductSelector', () => ({
  ProductSelector: ({
    onSelect,
    selectedProductLabel,
  }: {
    onSelect: (p: typeof mockProduct) => void;
    selectedProductLabel?: string;
  }) => (
    <button type="button" onClick={() => onSelect(mockProduct)}>
      {selectedProductLabel || 'Select Mock Product'}
    </button>
  ),
}));

vi.mock('../components/selectors/CustomerSelector', () => ({
  CustomerSelector: ({ onSelect }: { onSelect: (c: typeof mockCustomer) => void }) => (
    <button type="button" onClick={() => onSelect(mockCustomer)}>
      Select Mock Customer
    </button>
  ),
}));

function renderApp(ui: ReactNode, route = '/') {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[route]}>{ui}</MemoryRouter>
    </QueryClientProvider>,
  );
}

describe('Shared Quantity Validation Across ERP Forms', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockRemainingItems.mockResolvedValue({
      poId: '44444444-4444-4444-8444-444444444444',
      poNumber: 'PO-2026-0100',
      supplierId: mockSupplier.id,
      supplierName: mockSupplier.name,
      items: [
        {
          productId: mockProduct.id,
          productName: mockProduct.name,
          sku: mockProduct.sku,
          remainingQty: 15,
          receivedQty: 0,
          unitPrice: 2000,
          unitOfMeasure: 'PCS',
          hasSerialNumber: false,
        },
      ],
    });
  });

  describe('quantityValidation utility', () => {
    it('keeps empty input empty and rejects empty, zero, negative, and decimal quantities', () => {
      expect(parseQuantityInput('')).toBe('');
      expect(parseQuantityInput('   ')).toBe('');
      expect(parseQuantityInput('0')).toBe(0);
      expect(parseQuantityInput('-3')).toBe(-3);
      expect(parseQuantityInput('2.5')).toBe(2.5);
      expect(parseQuantityInput('7')).toBe(7);

      expect(validateLineQuantity('')).toBe(QUANTITY_REQUIRED_MESSAGE);
      expect(validateLineQuantity(null)).toBe(QUANTITY_REQUIRED_MESSAGE);
      expect(validateLineQuantity(undefined)).toBe(QUANTITY_REQUIRED_MESSAGE);
      expect(validateLineQuantity(0)).toBe(QUANTITY_INVALID_MESSAGE);
      expect(validateLineQuantity(-2)).toBe(QUANTITY_INVALID_MESSAGE);
      expect(validateLineQuantity(1.5)).toBe(QUANTITY_INVALID_MESSAGE);
      expect(validateLineQuantity(4)).toBeNull();

      expect(getVisibleQuantityError('', false)).toBeNull();
      expect(getVisibleQuantityError('', true)).toBe(QUANTITY_REQUIRED_MESSAGE);
      expect(getVisibleQuantityError(0, false)).toBe(QUANTITY_INVALID_MESSAGE);

      expect(toSafeCalculationQuantity('')).toBe(0);
      expect(toSafeCalculationQuantity(0)).toBe(0);
      expect(toSafeCalculationQuantity(-5)).toBe(0);
      expect(toSafeCalculationQuantity(9)).toBe(9);
    });
  });

  describe('DocumentLineItemsTable empty-by-default and validation behavior', () => {
    it('renders empty quantity without auto-filling 0 or 1 and surfaces inline validation error', () => {
      const onQuantityChange = vi.fn();
      const salesRow: SalesDocumentLineRow = {
        id: 'line-1',
        productName: 'Power Grill',
        sku: 'DNS-PG-001',
        uomCode: 'PCS',
        selectedBatchId: 'batch-1',
        selectedBatchNumber: 'BAT-001',
        selectedBatchAvailable: 10,
        totalEligibleAvailable: 10,
        eligibleBatches: [
          { id: 'batch-1', batchNumber: 'BAT-001', availableQuantity: 10, sellingPrice: 3000 },
        ],
        unitPrice: 3000,
        quantity: '',
        quantityError: QUANTITY_REQUIRED_MESSAGE,
        discountPercentage: 0,
        discountAmount: 0,
        lineTotal: 0,
        configuredDiscountLevels: [],
        allowedDiscountLevels: [],
        isExcessDiscount: false,
      };

      const { rerender } = renderApp(
        <DocumentLineItemsTable
          mode="sales"
          title="Order Line Items"
          rows={[salesRow]}
          onAddProduct={vi.fn()}
          onSelectBatch={vi.fn()}
          onQuantityChange={onQuantityChange}
          onDiscountChange={vi.fn()}
          onRemoveLine={vi.fn()}
        />,
      );

      const input = screen.getByLabelText('Quantity for Power Grill') as HTMLInputElement;
      expect(input.value).toBe('');
      expect(input.getAttribute('aria-invalid')).toBe('true');
      expect(screen.getByText('Quantity is required.')).toBeTruthy();

      fireEvent.change(input, { target: { value: '0' } });
      expect(onQuantityChange).toHaveBeenCalledWith(0, 0);

      // Clearing a previously populated quantity must pass '' rather than snapping to 0 or 1
      const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
      rerender(
        <QueryClientProvider client={client}>
          <MemoryRouter>
            <DocumentLineItemsTable
              mode="sales"
              title="Order Line Items"
              rows={[{ ...salesRow, quantity: 5, quantityError: null }]}
              onAddProduct={vi.fn()}
              onSelectBatch={vi.fn()}
              onQuantityChange={onQuantityChange}
              onDiscountChange={vi.fn()}
              onRemoveLine={vi.fn()}
            />
          </MemoryRouter>
        </QueryClientProvider>,
      );
      const populatedInput = screen.getByLabelText('Quantity for Power Grill') as HTMLInputElement;
      expect(populatedInput.value).toBe('5');
      fireEvent.change(populatedInput, { target: { value: '' } });
      expect(onQuantityChange).toHaveBeenCalledWith(0, '');
    });

    it('keeps Purchase Order mode quantity empty and displays inline error without coercing to 1', () => {
      const onUpdateLine = vi.fn();
      const poRow: PurchaseDocumentLineRow = {
        id: 'po-1',
        productId: mockProduct.id,
        productCode: mockProduct.sku,
        productName: mockProduct.name,
        notes: '',
        quantity: '',
        quantityError: QUANTITY_REQUIRED_MESSAGE,
        unitPrice: '2000',
        discountType: 'PERCENTAGE',
        discountValue: 0,
        lineTotal: 0,
        isMissingPrice: false,
      };

      renderApp(
        <DocumentLineItemsTable
          mode="purchase"
          title="Product Lines"
          rows={[poRow]}
          onAddEmptyLine={vi.fn()}
          onChooseProduct={vi.fn()}
          onUpdateLine={onUpdateLine}
          onRemoveLine={vi.fn()}
        />,
      );

      const input = screen.getByLabelText('Quantity for Power Grill') as HTMLInputElement;
      expect(input.value).toBe('');
      expect(screen.getByText('Quantity is required.')).toBeTruthy();

      fireEvent.change(input, { target: { value: '0' } });
      expect(onUpdateLine).toHaveBeenCalledWith('po-1', { quantity: 0 });
    });
  });

  describe('PurchaseOrderCreateEditPage', () => {
    it('leaves quantity empty by default and blocks save/submit with "Quantity is required."', async () => {
      renderApp(
        <Routes>
          <Route path="/purchasing/orders/new" element={<PurchaseOrderCreateEditPage />} />
        </Routes>,
        '/purchasing/orders/new',
      );

      // Select product on the first line
      fireEvent.click(screen.getByRole('button', { name: 'Select Mock Product' }));

      const qtyInput = screen.getByLabelText('Quantity for Power Grill') as HTMLInputElement;
      expect(qtyInput.value).toBe('');

      // Attempt Submit for Review without quantity -> shows "Quantity is required." and blocks API
      fireEvent.click(screen.getAllByRole('button', { name: /Submit for Review/i })[0]);

      await waitFor(() => {
        expect(screen.getAllByText('Quantity is required.').length).toBeGreaterThan(0);
      });
      expect(mockCreatePO).not.toHaveBeenCalled();

      // Zero is also rejected
      fireEvent.change(qtyInput, { target: { value: '0' } });
      fireEvent.click(screen.getAllByRole('button', { name: /Save Draft/i })[0]);
      await waitFor(() => {
        expect(screen.getAllByText(QUANTITY_INVALID_MESSAGE).length).toBeGreaterThan(0);
      });
      expect(mockCreatePO).not.toHaveBeenCalled();
    });
  });

  describe('OrderCreateEditPage (Sales Orders)', () => {
    it('leaves quantity empty when adding a product and blocks Save/Submit with "Quantity is required."', async () => {
      renderApp(
        <Routes>
          <Route path="/orders/new" element={<OrderCreateEditPage />} />
        </Routes>,
        `/orders/new?customerId=${mockCustomer.id}`,
      );

      await waitFor(() => {
        expect(screen.getByRole('button', { name: 'Select Mock Product' })).toBeTruthy();
      });

      fireEvent.click(screen.getByRole('button', { name: 'Select Mock Product' }));

      const qtyInput = (await screen.findByLabelText('Quantity for Power Grill')) as HTMLInputElement;
      expect(qtyInput.value).toBe('');

      // Click Submit Order -> beforeOpen immediately blocks confirmation dialog & shows error
      fireEvent.click(screen.getByRole('button', { name: /Submit Order/i }));
      await waitFor(() => {
        expect(screen.getAllByText('Quantity is required.').length).toBeGreaterThan(0);
      });
      expect(screen.queryByRole('alertdialog')).toBeNull();
      expect(mockCreateOrder).not.toHaveBeenCalled();

      // Zero is also rejected
      fireEvent.change(qtyInput, { target: { value: '0' } });
      fireEvent.click(screen.getByRole('button', { name: /Save as Draft/i }));
      await waitFor(() => {
        expect(screen.getAllByText(QUANTITY_INVALID_MESSAGE).length).toBeGreaterThan(0);
      });
      expect(mockCreateOrder).not.toHaveBeenCalled();
    });
  });

  describe('QuotationCreateEditPage', () => {
    it('leaves quantity empty when adding a product and blocks Save/Generate with "Quantity is required."', async () => {
      renderApp(
        <Routes>
          <Route path="/quotations/new" element={<QuotationCreateEditPage />} />
        </Routes>,
        `/quotations/new?customerId=${mockCustomer.id}`,
      );

      await waitFor(() => {
        expect(screen.getByRole('button', { name: 'Select Mock Product' })).toBeTruthy();
      });

      fireEvent.click(screen.getByRole('button', { name: 'Select Mock Product' }));

      const qtyInput = (await screen.findByLabelText('Quantity for Power Grill')) as HTMLInputElement;
      expect(qtyInput.value).toBe('');

      fireEvent.click(screen.getByRole('button', { name: /Generate Quotation/i }));
      await waitFor(() => {
        expect(screen.getAllByText('Quantity is required.').length).toBeGreaterThan(0);
      });
      expect(screen.queryByRole('alertdialog')).toBeNull();
      expect(mockCreateQuotation).not.toHaveBeenCalled();

      // Zero is rejected too
      fireEvent.change(qtyInput, { target: { value: '0' } });
      fireEvent.click(screen.getByRole('button', { name: /Save as Draft/i }));
      await waitFor(() => {
        expect(screen.getAllByText(QUANTITY_INVALID_MESSAGE).length).toBeGreaterThan(0);
      });
      expect(mockCreateQuotation).not.toHaveBeenCalled();
    });

    it('ignores localStorage global tax config (18% VAT) and submits non-VAT quotation totals', async () => {
      localStorage.setItem(
        'dns_erp_global_tax_config',
        JSON.stringify({ taxEnabled: true, taxRate: 18, taxName: 'VAT' }),
      );
      mockCreateQuotation.mockResolvedValueOnce({ id: 'qt-created-1' });

      renderApp(
        <Routes>
          <Route path="/quotations/new" element={<QuotationCreateEditPage />} />
          <Route path="/quotations/:id" element={<div>Quotation Detail</div>} />
        </Routes>,
        `/quotations/new?customerId=${mockCustomer.id}`,
      );

      await waitFor(() => {
        expect(screen.getByRole('button', { name: 'Select Mock Product' })).toBeTruthy();
      });

      fireEvent.click(screen.getByRole('button', { name: 'Select Mock Product' }));
      const qtyInput = (await screen.findByLabelText('Quantity for Power Grill')) as HTMLInputElement;
      fireEvent.change(qtyInput, { target: { value: '2' } });

      // 2 * LKR 3,000.00 = LKR 6,000.00 (never 7,080.00 with hidden 18% VAT)
      await waitFor(() => {
        expect(screen.getAllByText(/6,000\.00/).length).toBeGreaterThan(0);
      });
      expect(screen.queryByText(/7,080\.00/)).toBeNull();

      fireEvent.click(screen.getByRole('button', { name: /Generate Quotation/i }));
      const confirmBtn = await screen.findByRole('button', { name: /Issue Quotation/i });
      fireEvent.click(confirmBtn);

      await waitFor(() => {
        expect(mockCreateQuotation).toHaveBeenCalledWith(
          expect.objectContaining({
            taxEnabled: false,
            taxRatePercentage: 0,
          }),
        );
      });
    });
  });

  describe('GRNCreateEditPage (Received Quantities)', () => {
    it('leaves Received Qty empty after loading PO items, blocks Step 2 continuation with "Quantity is required.", and proceeds after valid entry', async () => {
      renderApp(
        <Routes>
          <Route path="/inventory/grn/new" element={<GRNCreateEditPage />} />
        </Routes>,
        '/inventory/grn/new',
      );

      // Select PO in Step 1
      fireEvent.click(screen.getByRole('button', { name: 'PO-2026-0100' }));
      await waitFor(() => {
        expect(mockRemainingItems).toHaveBeenCalledWith('44444444-4444-4444-8444-444444444444');
      });

      // Continue to Step 2
      fireEvent.click(screen.getByRole('button', { name: /Next Step.*Products/i }));
      const receivedInput = (await screen.findByLabelText(
        'Received quantity for Power Grill',
      )) as HTMLInputElement;
      expect(receivedInput.value).toBe('');

      // Attempt to continue to Step 3 without entering quantity
      fireEvent.click(screen.getByRole('button', { name: /Next Step.*Serials/i }));
      await waitFor(() => {
        expect(screen.getByText('Quantity is required.')).toBeTruthy();
      });
      expect(mockToastError).toHaveBeenCalledWith('Quantity is required.');

      // Entering 0 also blocks continuing
      fireEvent.change(receivedInput, { target: { value: '0' } });
      fireEvent.click(screen.getByRole('button', { name: /Next Step.*Serials/i }));
      await waitFor(() => {
        expect(screen.getByText(QUANTITY_INVALID_MESSAGE)).toBeTruthy();
      });

      // Entering valid quantity allows proceeding to Step 3
      fireEvent.change(receivedInput, { target: { value: '10' } });
      fireEvent.click(screen.getByRole('button', { name: /Next Step.*Serials/i }));
      expect(await screen.findByText(/Step 3: Serial Numbers/)).toBeTruthy();
    });
  });
});
