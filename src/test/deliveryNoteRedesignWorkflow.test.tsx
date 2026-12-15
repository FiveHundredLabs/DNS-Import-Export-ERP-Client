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
const mockReserveReplacements = vi.fn();
const mockDeferReplacements = vi.fn();
const mockCloseReplacements = vi.fn();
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
}));

vi.mock('../api/delivery-notes/delivery-notes.api', () => ({
  deliveryNotesApi: {
    reserveReplacements: (id: string, payload: unknown) => mockReserveReplacements(id, payload),
    deferReplacements: (id: string, payload: unknown) => mockDeferReplacements(id, payload),
    closeReplacements: (id: string, payload: unknown) => mockCloseReplacements(id, payload),
  },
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

describe('Delivery Note 5-Step Workflow & Replacement Reservation', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.scrollTo = vi.fn();
  });

  it('completes the 5-step Create Delivery Note workflow with barcode print step and scroll-to-top', async () => {
    mockUseAuth.mockReturnValue({ rawUser: { id: 'u1', role: 'STOCK_MANAGER' } });
    mockUseEligibleDispatchOrders.mockReturnValue({
      data: {
        data: [
          {
            order: {
              id: 'order-1',
              orderNumber: 'ORD-20261215-00001',
              customerId: 'cust-1',
              status: 'DISPATCHED',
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
                      quantity: 2,
                      stockBatch: { batchNumber: 'BAT-20261204-001', status: 'ACTIVE' },
                    },
                  ],
                  productName: 'Test Bulb',
                  productCode: 'DNS-TB-001',
                  orderedQuantity: 3,
                  unitPrice: 1000,
                  dispatchedQuantity: 0,
                  remainingQuantity: 2,
                  awaitingReplacementQuantity: 1,
                },
              ],
            },
            remainingQuantities: { 'line-1': 2 },
            totalRemainingQty: 2,
            totalAwaitingReplacementQty: 1,
            hasPartiallyRejectedDeliveryNote: true,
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
    mockPrintBarcodeStickers.mockResolvedValue(undefined);
    mockCreateMutateAsync.mockResolvedValue({
      id: 'dn-new',
      deliveryNoteNumber: 'DN-20261216-00001',
    });

    renderWithQuery(<DeliveryNoteCreatePage />);

    // Step 1 shows reserved dispatchable qty alongside pending replacement count
    expect(screen.getByText(/2 ready/i)).toBeTruthy();
    expect(screen.getByText(/1 pending replacement/i)).toBeTruthy();

    fireEvent.click(screen.getByText('ORD-20261215-00001'));
    fireEvent.click(screen.getByRole('button', { name: /Continue to Scan Units/i }));
    expect(window.scrollTo).toHaveBeenCalled();

    // Step 2: Scan unit
    fireEvent.change(screen.getByLabelText('Unit barcode'), { target: { value: 'BC-0001' } });
    fireEvent.click(screen.getByRole('button', { name: /Add Unit/i }));
    await waitFor(() => {
      expect(screen.getByText('BC-0001')).toBeTruthy();
    });

    // Step 3: Dedicated Barcode Print Step
    fireEvent.click(screen.getByRole('button', { name: /Next: Print Barcodes/i }));
    expect(screen.getByText(/Print or Reprint Scanned Barcodes/i)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Print Selected \(1\)/i }));
    await waitFor(() => {
      expect(mockPrintBarcodeStickers).toHaveBeenCalledWith([
        { productName: 'Test Bulb', sku: 'DNS-TB-001', unitBarcode: 'BC-0001' },
      ]);
    });

    // Step 4: Dispatch Details
    fireEvent.click(screen.getByRole('button', { name: /Continue to Dispatch Details/i }));
    fireEvent.change(screen.getByPlaceholderText(/Full name of driver/i), {
      target: { value: 'Kasun Perera' },
    });

    // Step 5: Review & Dispatch
    fireEvent.click(screen.getByRole('button', { name: /Review Delivery Note/i }));
    expect(screen.getAllByText('Kasun Perera').length).toBeGreaterThanOrEqual(1);
    fireEvent.click(screen.getByRole('button', { name: /Create & Dispatch Delivery Note/i }));

    await waitFor(() => {
      expect(mockCreateMutateAsync).toHaveBeenCalledWith(
        expect.objectContaining({
          orderId: 'order-1',
          deliveryPerson: 'Kasun Perera',
          deliveryAddress: '12 Bokundara Piliyandala',
          unitIds: ['unit-1'],
        }),
      );
    });
    expect(mockNavigate).toHaveBeenCalledWith('/inventory/delivery-notes/dn-new');
  });

  it('supports unselecting damaged units, prioritizes the original batch, and reserves partially (2 of 3)', async () => {
    mockUseAuth.mockReturnValue({ rawUser: { id: 'sm-1', role: 'STOCK_MANAGER' } });
    mockUseDeliveryNote.mockReturnValue({
      data: {
        id: 'dn-1',
        deliveryNoteNumber: 'DN-20261215-00002',
        orderId: 'order-1',
        status: 'REJECTED',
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
              stockBatchId: 'batch-orig',
              batchNumberSnapshot: 'BAT-ORIG-01',
              product: { id: 'prod-1', name: 'Product v.2', sku: 'DNS-PV-001' },
            },
          ],
        },
      },
      isPending: false,
      isError: false,
      refetch: vi.fn(),
    });

    const damagedUnits = [
      {
        id: 'dnu-1',
        unitId: 'u-1',
        status: 'REJECTED',
        orderProductId: 'line-1',
        returnCondition: 'DAMAGED',
        replacementStatus: 'AWAITING_RESERVATION',
        rejectionReason: 'Transit damage',
        unit: {
          id: 'u-1',
          barcode: 'BC-1',
          status: 'DAMAGED',
          stockBatchId: 'batch-orig',
          product: { id: 'prod-1', name: 'Product v.2', sku: 'DNS-PV-001' },
        },
      },
      {
        id: 'dnu-2',
        unitId: 'u-2',
        status: 'REJECTED',
        orderProductId: 'line-1',
        returnCondition: 'DAMAGED',
        replacementStatus: 'AWAITING_RESERVATION',
        rejectionReason: 'Defective',
        unit: {
          id: 'u-2',
          barcode: 'BC-2',
          status: 'DAMAGED',
          stockBatchId: 'batch-orig',
          product: { id: 'prod-1', name: 'Product v.2', sku: 'DNS-PV-001' },
        },
      },
      {
        id: 'dnu-3',
        unitId: 'u-3',
        status: 'REJECTED',
        orderProductId: 'line-1',
        returnCondition: 'DAMAGED',
        replacementStatus: 'AWAITING_RESERVATION',
        rejectionReason: 'Broken',
        unit: {
          id: 'u-3',
          barcode: 'BC-3',
          status: 'DAMAGED',
          stockBatchId: 'batch-orig',
          product: { id: 'prod-1', name: 'Product v.2', sku: 'DNS-PV-001' },
        },
      },
    ];

    mockUseDeliveryNoteUnits.mockImplementation((id?: string) => {
      if (!id) return { data: undefined, isPending: false };
      return {
        data: {
          data: damagedUnits,
          meta: { total: 3, page: 1, limit: 50, totalPages: 1 },
          summary: { DISPATCHED: 0, DELIVERED: 0, REJECTED: 3 },
          unitSummary: [],
          replacementSummary: { AWAITING_RESERVATION: 3 },
        },
        isPending: false,
      };
    });

    mockGetOrderableBatches.mockResolvedValue({
      product: {
        id: 'prod-1',
        sku: 'DNS-PV-001',
        name: 'Product v.2',
        minimumSellingPrice: 500,
        totalAvailableQuantity: 7,
      },
      batches: [
        { id: 'batch-alt', batchNumber: 'BAT-ALT-02', availableQuantity: 5, sellingPrice: 1000 },
        { id: 'batch-orig', batchNumber: 'BAT-ORIG-01', availableQuantity: 2, sellingPrice: 1000 },
        { id: 'batch-zero', batchNumber: 'BAT-ZERO-03', availableQuantity: 0, sellingPrice: 1000 },
      ],
    });
    mockReserveReplacements.mockResolvedValue({ deliveryNoteId: 'dn-1', remainingPending: 1 });

    renderWithQuery(
      <Routes>
        <Route path="/inventory/delivery-notes/:id" element={<DeliveryNoteDetailPage />} />
      </Routes>,
      '/inventory/delivery-notes/dn-1',
    );

    // Original batch is highlighted and prioritized first; 0-available batch is hidden
    await waitFor(() => {
      expect(screen.getByText('Original batch')).toBeTruthy();
      expect(screen.getByText('BAT-ORIG-01')).toBeTruthy();
    });
    expect(screen.queryByText('BAT-ZERO-03')).toBeNull();

    // Verify deselect / Clear bug is fixed: clicking Clear truly leaves 0 selected
    fireEvent.click(screen.getByRole('button', { name: /^Clear$/i }));
    expect(screen.getByText(/Damaged Units \(0 of 3 selected\)/i)).toBeTruthy();

    // Select all 3 again -> original batch has 2 available, so partial reservation reserves 2 of 3
    fireEvent.click(screen.getByRole('button', { name: /^Select all$/i }));
    await waitFor(() => {
      expect(screen.getByText(/Reserve 2 of 3 selected units/i)).toBeTruthy();
    });

    fireEvent.click(screen.getByRole('button', { name: /Reserve 2 Units/i }));
    await waitFor(() => {
      expect(mockReserveReplacements).toHaveBeenCalledWith('dn-1', {
        returnUnitIds: ['u-1', 'u-2'],
        batchId: 'batch-orig',
        remarks: undefined,
      });
    });
  });

  it('displays a clean no-stock message when no batches have available replacement units', async () => {
    mockUseAuth.mockReturnValue({ rawUser: { id: 'sm-1', role: 'STOCK_MANAGER' } });
    mockUseDeliveryNote.mockReturnValue({
      data: {
        id: 'dn-empty',
        deliveryNoteNumber: 'DN-20261215-00009',
        orderId: 'order-1',
        status: 'REJECTED',
        deliveryPerson: 'Kasun',
        deliveryAddress: '12 Bokundara',
        createdAt: '2026-12-15T10:00:00Z',
        order: {
          id: 'order-1',
          orderNumber: 'ORD-20261215-00001',
          customer: { companyName: 'Aadhya', customerCode: 'CUST-001' },
          items: [],
        },
      },
      isPending: false,
      isError: false,
      refetch: vi.fn(),
    });
    mockUseDeliveryNoteUnits.mockReturnValue({
      data: {
        data: [
          {
            id: 'dnu-1',
            unitId: 'u-1',
            status: 'REJECTED',
            returnCondition: 'DAMAGED',
            replacementStatus: 'AWAITING_RESERVATION',
            unit: {
              id: 'u-1',
              barcode: 'BC-1',
              status: 'DAMAGED',
              product: { id: 'prod-1', name: 'Product v.2', sku: 'DNS-PV-001' },
            },
          },
        ],
        meta: { total: 1, page: 1, limit: 50, totalPages: 1 },
        summary: { DISPATCHED: 0, DELIVERED: 0, REJECTED: 1 },
        unitSummary: [],
        replacementSummary: { AWAITING_RESERVATION: 1 },
      },
      isPending: false,
    });
    mockGetOrderableBatches.mockResolvedValue({
      product: {
        id: 'prod-1',
        sku: 'DNS-PV-001',
        name: 'Product v.2',
        minimumSellingPrice: 500,
        totalAvailableQuantity: 0,
      },
      batches: [],
    });

    renderWithQuery(
      <Routes>
        <Route path="/inventory/delivery-notes/:id" element={<DeliveryNoteDetailPage />} />
      </Routes>,
      '/inventory/delivery-notes/dn-empty',
    );

    await waitFor(() => {
      expect(screen.getByText(/No replacement units are currently available/i)).toBeTruthy();
    });
  });
});
