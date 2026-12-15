import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { DeliveryNoteCreatePage } from '../features/inventory/delivery-notes/DeliveryNoteCreatePage';
import { DeliveryNoteDetailPage } from '../features/inventory/delivery-notes/DeliveryNoteDetailPage';

const mockNavigate = vi.fn();
const mockUseAuth = vi.fn();
const mockUseEligibleDispatchOrders = vi.fn();
const mockLookupMutateAsync = vi.fn();
const mockCreateMutateAsync = vi.fn();
const mockUseDeliveryNote = vi.fn();
const mockUseDeliveryNoteUnits = vi.fn();
const mockSubmitOutcomeMutateAsync = vi.fn();
const mockReviewRejectionMutateAsync = vi.fn();
const mockManageReplacementsMutateAsync = vi.fn();
const mockGetOrderableBatches = vi.fn();
const mockPrintBarcodeStickers = vi.fn();

vi.mock('react-router-dom', async () => {
  const actual = await vi.importActual<typeof import('react-router-dom')>('react-router-dom');
  return { ...actual, useNavigate: () => mockNavigate };
});

vi.mock('../hooks/useAuth', () => ({
  useAuth: () => mockUseAuth(),
}));

vi.mock('../api/delivery-notes/delivery-notes.hooks', () => ({
  deliveryNoteQueryKeys: {
    all: ['delivery-notes'],
    detail: (id: string) => ['delivery-notes', 'detail', id],
  },
  useEligibleDispatchOrders: (params: unknown) => mockUseEligibleDispatchOrders(params),
  useCreateDeliveryNote: () => ({ mutateAsync: mockCreateMutateAsync, isPending: false }),
  useDeliveryNote: (id?: string) => mockUseDeliveryNote(id),
  useDeliveryNoteUnits: (id?: string, params?: unknown) => mockUseDeliveryNoteUnits(id, params),
  useSubmitDeliveryOutcome: () => ({ mutateAsync: mockSubmitOutcomeMutateAsync, isPending: false }),
  useReviewDeliveryRejection: () => ({ mutateAsync: mockReviewRejectionMutateAsync, isPending: false }),
  useManageDeliveryReplacements: () => ({
    mutateAsync: mockManageReplacementsMutateAsync,
    isPending: false,
  }),
}));

vi.mock('../api/units/units.hooks', () => ({
  useFindUnitByBarcode: () => ({ mutateAsync: mockLookupMutateAsync, isPending: false }),
}));

vi.mock('../api/products/products.api', () => ({
  productsApi: {
    getOrderableBatches: (productId: string, signal?: AbortSignal) =>
      mockGetOrderableBatches(productId, signal),
  },
}));

vi.mock('../services/PrinterService', () => ({
  printerService: {
    printBarcodeStickers: (labels: unknown) => mockPrintBarcodeStickers(labels),
  },
}));

vi.mock('sonner', () => ({
  toast: { success: vi.fn(), error: vi.fn() },
}));

function renderWithQuery(ui: React.ReactNode, route = '/') {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={[route]}>{ui}</MemoryRouter>
    </QueryClientProvider>,
  );
}

describe('Delivery Note Redesign & Replacement Tracking', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('guides users through Create Delivery Note steps, validates scans, and dispatches payload', async () => {
    mockUseAuth.mockReturnValue({ rawUser: { id: 'u1', role: 'STOCK_MANAGER' } });
    mockUseEligibleDispatchOrders.mockReturnValue({
      data: {
        data: [
          {
            order: {
              id: 'order-1',
              orderNumber: 'ORD-20261215-00001',
              customerId: 'cust-1',
              status: 'APPROVED',
              createdAt: '2026-12-15T00:00:00Z',
              customer: {
                id: 'cust-1',
                customerCode: 'CUST-001',
                companyName: 'Aadhya Test Company',
                registrationAddress: '12 Bokundara Piliyandala',
              },
              items: [
                {
                  id: 'line-1',
                  productId: 'prod-1',
                  batchId: 'batch-1',
                  batchNumber: 'BAT-20261204-001',
                  reservations: [
                    {
                      stockBatchId: 'batch-1',
                      quantity: 1,
                      stockBatch: { batchNumber: 'BAT-20261204-001', status: 'ACTIVE' },
                    },
                  ],
                  productName: 'Test Bulb',
                  productCode: 'DNS-TB-001',
                  orderedQuantity: 1,
                  unitPrice: 1000,
                  dispatchedQuantity: 0,
                  remainingQuantity: 1,
                },
              ],
            },
            remainingQuantities: { 'line-1': 1 },
            totalRemainingQty: 1,
          },
        ],
        meta: { total: 1, page: 1, limit: 10, totalPages: 1 },
      },
      isPending: false,
      isError: false,
      isPlaceholderData: false,
      refetch: vi.fn(),
    });
    mockLookupMutateAsync.mockResolvedValue({
      id: 'unit-1',
      barcode: 'BC-0001',
      status: 'AVAILABLE',
      productId: 'prod-1',
      stockBatchId: 'batch-1',
      product: { id: 'prod-1', name: 'Test Bulb', sku: 'DNS-TB-001' },
    });
    mockCreateMutateAsync.mockResolvedValue({
      id: 'dn-new',
      deliveryNoteNumber: 'DN-20261216-00001',
    });

    renderWithQuery(<DeliveryNoteCreatePage />);

    // Step 1: Select Sales Order
    fireEvent.click(screen.getByText('ORD-20261215-00001'));
    fireEvent.click(screen.getByRole('button', { name: /Continue to Scan Units/i }));

    // Step 2: Scan unit barcode (primary action)
    const scanner = screen.getByLabelText('Unit barcode');
    fireEvent.change(scanner, { target: { value: 'BC-0001' } });
    fireEvent.click(screen.getByRole('button', { name: /Add Unit/i }));

    await waitFor(() => {
      expect(screen.getByText('BC-0001')).toBeTruthy();
    });

    // Optional barcode utility starts collapsed
    const optionalToggle = screen.getByRole('button', {
      name: /View or Reprint Available Unit Barcodes/i,
    });
    expect(optionalToggle.getAttribute('aria-expanded')).toBe('false');

    // Step 3: Enter Dispatch Details
    fireEvent.click(screen.getByRole('button', { name: /Continue to Dispatch Details/i }));
    fireEvent.change(screen.getByPlaceholderText(/Full name of driver/i), {
      target: { value: 'Kasun Perera' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Review Delivery Note/i }));

    // Step 4: Review & Submit
    expect(screen.getAllByText('Kasun Perera').length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText('BC-0001')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Create & Dispatch Delivery Note/i }));

    await waitFor(() => {
      expect(mockCreateMutateAsync).toHaveBeenCalledWith(
        expect.objectContaining({
          orderId: 'order-1',
          deliveryPerson: 'Kasun Perera',
          deliveryAddress: '12 Bokundara Piliyandala',
          unitIds: ['unit-1'],
          assignments: [{ unitId: 'unit-1', orderProductId: 'line-1' }],
        }),
      );
    });
    expect(mockNavigate).toHaveBeenCalledWith('/inventory/delivery-notes/dn-new');
  });

  it('shows "No available replacement units in any batch." when stock is unavailable and allows deferring', async () => {
    mockUseAuth.mockReturnValue({ rawUser: { id: 'sm-1', role: 'STOCK_MANAGER' } });
    mockUseDeliveryNote.mockReturnValue({
      data: {
        id: 'dn-1',
        deliveryNoteNumber: 'DN-20261215-00002',
        orderId: 'order-1',
        status: 'PARTIALLY_REJECTED',
        deliveryPerson: 'Kasun',
        deliveryAddress: '12 Bokundara',
        createdAt: '2026-12-15T10:00:00Z',
        order: {
          id: 'order-1',
          orderNumber: 'ORD-20261215-00001',
          customer: { companyName: 'Aadhya Test Company', customerCode: 'CUST-001' },
          items: [
            {
              id: 'line-1',
              productId: 'prod-1',
              batchNumberSnapshot: 'BAT-OLD-01',
              product: { id: 'prod-1', name: 'Test Bulb', sku: 'DNS-TB-001' },
            },
          ],
        },
      },
      isPending: false,
      isError: false,
      refetch: vi.fn(),
    });
    mockUseDeliveryNoteUnits.mockImplementation((id?: string) => {
      if (!id) return { data: undefined, isPending: false };
      return {
        data: {
          data: [
            {
              id: 'dnu-1',
              unitId: 'unit-ret-1',
              status: 'REJECTED',
              orderProductId: 'line-1',
              returnCondition: 'DAMAGED',
              replacementStatus: 'AWAITING_RESERVATION',
              rejectionReason: 'Transit damage',
              unit: {
                id: 'unit-ret-1',
                barcode: 'BC-RET-01',
                status: 'DAMAGED',
                product: { id: 'prod-1', name: 'Test Bulb', sku: 'DNS-TB-001' },
              },
            },
          ],
          meta: { total: 1, page: 1, limit: 50, totalPages: 1 },
          summary: { DISPATCHED: 0, DELIVERED: 0, REJECTED: 1 },
          unitSummary: [],
          replacementSummary: { AWAITING_RESERVATION: 1 },
        },
        isPending: false,
      };
    });
    mockGetOrderableBatches.mockResolvedValue({
      product: {
        id: 'prod-1',
        sku: 'DNS-TB-001',
        name: 'Test Bulb',
        minimumSellingPrice: 500,
        totalAvailableQuantity: 0,
      },
      batches: [],
    });

    renderWithQuery(
      <Routes>
        <Route path="/inventory/delivery-notes/:id" element={<DeliveryNoteDetailPage />} />
      </Routes>,
      '/inventory/delivery-notes/dn-1',
    );

    await waitFor(() => {
      expect(screen.getByText('No available replacement units in any batch.')).toBeTruthy();
    });
    // Must not render an empty selectable batch dropdown when no batches are available
    expect(screen.queryByLabelText('Choose replacement batch')).toBeNull();
  });

  it('lists alternate available batches for the same product and reserves replacement stock', async () => {
    mockUseAuth.mockReturnValue({ rawUser: { id: 'sm-1', role: 'STOCK_MANAGER' } });
    mockUseDeliveryNote.mockReturnValue({
      data: {
        id: 'dn-2',
        deliveryNoteNumber: 'DN-20261215-00003',
        orderId: 'order-1',
        status: 'PARTIALLY_REJECTED',
        deliveryPerson: 'Kasun',
        deliveryAddress: '12 Bokundara',
        createdAt: '2026-12-15T10:00:00Z',
        order: {
          id: 'order-1',
          orderNumber: 'ORD-20261215-00001',
          customer: { companyName: 'Aadhya Test Company', customerCode: 'CUST-001' },
          items: [
            {
              id: 'line-1',
              productId: 'prod-1',
              batchNumberSnapshot: 'BAT-EMPTY-01',
              product: { id: 'prod-1', name: 'Test Bulb', sku: 'DNS-TB-001' },
            },
          ],
        },
      },
      isPending: false,
      isError: false,
      refetch: vi.fn(),
    });
    mockUseDeliveryNoteUnits.mockImplementation((id?: string) => {
      if (!id) return { data: undefined, isPending: false };
      return {
        data: {
          data: [
            {
              id: 'dnu-2',
              unitId: 'unit-ret-2',
              status: 'REJECTED',
              orderProductId: 'line-1',
              returnCondition: 'DAMAGED',
              replacementStatus: 'AWAITING_RESERVATION',
              unit: {
                id: 'unit-ret-2',
                barcode: 'BC-RET-02',
                status: 'DAMAGED',
                product: { id: 'prod-1', name: 'Test Bulb', sku: 'DNS-TB-001' },
              },
            },
          ],
          meta: { total: 1, page: 1, limit: 50, totalPages: 1 },
          summary: { DISPATCHED: 0, DELIVERED: 0, REJECTED: 1 },
          unitSummary: [],
          replacementSummary: { AWAITING_RESERVATION: 1 },
        },
        isPending: false,
      };
    });
    mockGetOrderableBatches.mockResolvedValue({
      product: {
        id: 'prod-1',
        sku: 'DNS-TB-001',
        name: 'Test Bulb',
        minimumSellingPrice: 500,
        totalAvailableQuantity: 5,
      },
      batches: [
        { id: 'batch-zero', batchNumber: 'BAT-ZERO', availableQuantity: 0, sellingPrice: 1000 },
        { id: 'batch-alt', batchNumber: 'BAT-ALT-02', availableQuantity: 5, sellingPrice: 1000 },
      ],
    });
    mockManageReplacementsMutateAsync.mockResolvedValue({
      deliveryNoteId: 'dn-2',
      orderId: 'order-1',
      remainingPending: 0,
    });

    renderWithQuery(
      <Routes>
        <Route path="/inventory/delivery-notes/:id" element={<DeliveryNoteDetailPage />} />
      </Routes>,
      '/inventory/delivery-notes/dn-2',
    );

    const select = await screen.findByLabelText('Choose replacement batch');
    // Unavailable batch must NOT appear as an option
    expect(select.textContent).not.toContain('BAT-ZERO');
    expect(select.textContent).toContain('BAT-ALT-02');
    expect(select.textContent).toContain('5 available');

    fireEvent.change(select, { target: { value: 'batch-alt' } });
    fireEvent.click(screen.getByRole('button', { name: /Reserve Selected/i }));

    await waitFor(() => {
      expect(mockManageReplacementsMutateAsync).toHaveBeenCalledWith({
        action: 'reserve',
        payload: {
          returnUnitIds: ['unit-ret-2'],
          batchId: 'batch-alt',
          remarks: undefined,
        },
      });
    });
  });
});
