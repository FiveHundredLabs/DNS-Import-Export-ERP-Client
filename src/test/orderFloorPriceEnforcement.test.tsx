import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { OrderCreateEditPage } from '../features/orders/OrderCreateEditPage';
import {
  DocumentLineItemsTable,
  type SalesDocumentLineRow,
} from '../components/common/DocumentLineItemsTable';
import type { Customer } from '../types/customer';
import type { Product } from '../types/product';

const state = vi.hoisted(() => ({
  role: 'DIRECTOR' as 'DIRECTOR' | 'MANAGER' | 'SALES_REP' | 'AREA_MANAGER' | 'SALES_MANAGER',
  createOrder: vi.fn(),
  customer: {
    id: 'cust-1',
    customerCode: 'CUST-0001',
    companyName: 'Apex Electricals',
    displayName: 'Apex Electricals',
    primaryContactNumber: '+94771234567',
    registrationAddress: '100 Main Street, Colombo',
    status: 'ACTIVE',
    loyaltyLevel: 'NEW',
    creditPeriod: 30,
    commercialTerms: {
      creditDays: 30,
      creditLimit: 500000,
    },
    financials: {
      creditLimit: 500000,
      outstandingBalance: 0,
      availableCredit: 500000,
      overdue: 0,
    },
  } as unknown as Customer,
  product: {
    id: 'prod-1',
    sku: 'SKU-FLR-1',
    name: 'Schneider Breaker 32A',
    uomCode: 'PCS',
    status: 'ACTIVE',
    stockOnHand: 20,
    damagedStock: 0,
    pricing: {
      costPrice: 1000,
      currentSellingPrice: 1300,
      minimumSellingPrice: 1150,
      minFloorPricePercentage: 15,
      discountLevel1: 5,
      discountLevel2: 10,
      discountLevel3: 15,
    },
    discountLevel1: 5,
    discountLevel2: 10,
    discountLevel3: 15,
    minFloorPricePercentage: 15,
  } as unknown as Product,
  batch: {
    id: 'batch-1',
    batchNumber: 'BAT-2026-001',
    availableQuantity: 20,
    unitCost: 1000,
    sellingPrice: 1300,
    minFloorPricePercentage: 15, // Floor = 1150
    status: 'ACTIVE',
  },
}));

vi.mock('../hooks/useAuth', () => ({
  useAuth: () => ({
    currentUser: {
      id: 'user-1',
      name: 'Test User',
      email: 'test@dns.lk',
      role: state.role,
      areaId: 'area-1',
    },
  }),
}));

vi.mock('../hooks/useOrders', () => ({
  useOrders: () => ({
    createOrder: state.createOrder,
    updateOrder: vi.fn(),
    approveOrder: vi.fn(),
    getOrderById: vi.fn(),
  }),
}));

vi.mock('../api/orders/orders.hooks', () => ({
  useApproveOrder: () => ({ mutateAsync: vi.fn() }),
}));

vi.mock('../api/credit-terms/credit-terms.hooks', () => ({
  useCreditTermsConfig: () => ({
    data: {
      defaultCreditDays: 30,
      defaultCreditLimit: 500000,
    },
  }),
}));

vi.mock('../api/products/products.api', () => ({
  productsApi: {
    getAll: vi.fn().mockResolvedValue({ items: [state.product] }),
    getById: vi.fn().mockResolvedValue(state.product),
    getOrderableBatches: vi.fn().mockResolvedValue({
      batches: [
        {
          ...state.batch,
          grn: { grnNumber: 'GRN-001' },
          receivedDate: '2026-12-01',
          initialQuantity: 20,
        },
      ],
    }),
  },
}));

vi.mock('../hooks/useSmartBack', () => ({
  useNavigationContext: () => ({
    goBack: vi.fn(),
    goBackToParent: vi.fn(),
    getParentReturnState: () => undefined,
  }),
}));

vi.mock('../hooks/useKeyboardShortcuts', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../hooks/useKeyboardShortcuts')>();
  return {
    ...actual,
    usePageShortcuts: vi.fn(),
    useKeyboardShortcuts: vi.fn(),
  };
});

vi.mock('../components/selectors/CustomerSelector', () => ({
  CustomerSelector: ({ onSelect }: { onSelect: (c: Customer) => void }) => (
    <button type="button" onClick={() => onSelect(state.customer)}>
      Select Test Customer
    </button>
  ),
}));

vi.mock('../components/selectors/ProductSelector', () => ({
  ProductSelector: ({ onSelect }: { onSelect: (p: Product) => void }) => (
    <button type="button" onClick={() => onSelect(state.product)}>
      Add Floor Test Product
    </button>
  ),
}));

function renderOrderPage() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={['/orders/new']}>
        <OrderCreateEditPage />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe('Strict Minimum Floor Price Enforcement UI', () => {
  beforeEach(() => {
    state.role = 'DIRECTOR';
    state.createOrder.mockReset();
  });

  it('blocks DIRECTOR from submitting when line discount or additional order discount drops below batch floor price', async () => {
    renderOrderPage();

    fireEvent.click(await screen.findByRole('button', { name: 'Select Test Customer' }));
    fireEvent.click(screen.getByRole('button', { name: 'Add Floor Test Product' }));

    const qtyInput = await screen.findByLabelText('Quantity for Schneider Breaker 32A');
    fireEvent.change(qtyInput, { target: { value: '2' } });

    const discountInput = screen.getByLabelText('Discount percentage for Schneider Breaker 32A');
    // 15% discount on 1300 => 1105 < 1150 floor -> blocked even for DIRECTOR
    fireEvent.change(discountInput, { target: { value: '15' } });

    expect(await screen.findByText(/Minimum Floor Price Violation \(Submission Blocked\)/i)).toBeInTheDocument();
    expect(screen.getByText('Below Minimum Floor Price')).toBeInTheDocument();
    expect(screen.getByText(/Blocked — Below Floor/i)).toBeInTheDocument();
    expect(screen.queryByText(/Special Approval Required/i)).not.toBeInTheDocument();

    expect(screen.getByRole('button', { name: /Submit Order/i })).toBeDisabled();
    expect(screen.getByRole('button', { name: /Save as Draft/i })).toBeDisabled();

    // Lower line discount to 10% (net 1170 >= 1150) -> unblocked
    fireEvent.change(discountInput, { target: { value: '10' } });
    await waitFor(() => {
      expect(screen.queryByText(/Minimum Floor Price Violation/i)).not.toBeInTheDocument();
    });
    expect(screen.getByRole('button', { name: /Submit Order/i })).toBeEnabled();

    // Apply 5% additional order discount -> 1170 * 0.95 = 1111.50 < 1150 -> blocked again AND row flagged
    const additionalDiscountSpinbuttons = screen.getAllByRole('spinbutton');
    const additionalOrderDiscountInput = additionalDiscountSpinbuttons[additionalDiscountSpinbuttons.length - 1];
    fireEvent.change(additionalOrderDiscountInput, { target: { value: '5' } });

    expect(await screen.findByText(/Minimum Floor Price Violation \(Submission Blocked\)/i)).toBeInTheDocument();
    expect(screen.getByText(/Blocked — Below Floor/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Submit Order/i })).toBeDisabled();
    expect(state.createOrder).not.toHaveBeenCalled();
  });

  it('preserves Special Approval Required workflow for SALES_REP when excess discount stays >= minimum floor price', async () => {
    state.role = 'SALES_REP';
    renderOrderPage();

    fireEvent.click(await screen.findByRole('button', { name: 'Select Test Customer' }));
    fireEvent.click(screen.getByRole('button', { name: 'Add Floor Test Product' }));

    const qtyInput = await screen.findByLabelText('Quantity for Schneider Breaker 32A');
    fireEvent.change(qtyInput, { target: { value: '2' } });

    const discountInput = screen.getByLabelText('Discount percentage for Schneider Breaker 32A');
    // 10% exceeds NEW customer's 5% tier 1 limit, but 1300 * 0.90 = 1170 >= 1150 floor -> Special Approval allowed
    fireEvent.change(discountInput, { target: { value: '10' } });

    expect(await screen.findByRole('heading', { name: /Special Approval Required/i })).toBeInTheDocument();
    expect(screen.getByText('Approval Req.')).toBeInTheDocument();
    expect(screen.queryByText(/Minimum Floor Price Violation/i)).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Submit Order/i })).toBeEnabled();
  });

  it('renders Blocked — Below Floor instead of Approval Req. in DocumentLineItemsTable when a row violates floor price', () => {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const rows: SalesDocumentLineRow[] = [
      {
        id: 'line-1',
        productName: 'Industrial Relay',
        sku: 'REL-1',
        uomCode: 'PCS',
        selectedBatchId: 'batch-1',
        selectedBatchNumber: 'BAT-1',
        selectedBatchAvailable: 10,
        totalEligibleAvailable: 10,
        eligibleBatches: [{ id: 'batch-1', batchNumber: 'BAT-1', availableQuantity: 10, sellingPrice: 1300 }],
        unitPrice: 1300,
        quantity: 1,
        discountPercentage: 20,
        discountAmount: 260,
        lineTotal: 1040,
        configuredDiscountLevels: [5, 10, 15],
        allowedDiscountLevels: [5],
        isExcessDiscount: true,
        isBelowFloor: true,
        floorPrice: 1150,
      },
    ];

    render(
      <QueryClientProvider client={client}>
        <DocumentLineItemsTable
          mode="sales"
          title="Order Line Items"
          rows={rows}
          onAddProduct={vi.fn()}
          onSelectBatch={vi.fn()}
          onQuantityChange={vi.fn()}
          onDiscountChange={vi.fn()}
          onRemoveLine={vi.fn()}
        />
      </QueryClientProvider>,
    );

    expect(screen.getByText(/Blocked — Below Floor/i)).toBeInTheDocument();
    expect(screen.getByText(/Below Floor \(/i)).toBeInTheDocument();
    expect(screen.queryByText('Approval Req.')).not.toBeInTheDocument();
  });
});
