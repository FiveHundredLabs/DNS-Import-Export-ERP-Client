import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { DeliveryNoteCreatePage } from '../features/inventory/delivery-notes/DeliveryNoteCreatePage';
import * as apiClient from '../api/client';
import { DeliveryNoteDetailPage } from '../features/inventory/delivery-notes/DeliveryNoteDetailPage';
import { DeliveryNoteListPage } from '../features/inventory/delivery-notes/DeliveryNoteListPage';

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
const mockListUnits = vi.fn();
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
  useDeliveryNotes: () => ({
    data: { data: [], meta: { total: 0, page: 1, limit: 20, totalPages: 1 } },
    isPending: false,
    isError: false,
  }),
  useDeliveryNote: (id?: string) => mockUseDeliveryNote(id),
  useDeliveryNoteUnits: (id?: string, params?: unknown) => mockUseDeliveryNoteUnits(id, params),
  useSubmitDeliveryOutcome: () => ({ mutateAsync: mockSubmitOutcomeMutateAsync, isPending: false }),
  useReviewDeliveryRejection: () => ({ mutateAsync: mockReviewRejectionMutateAsync, isPending: false }),
}));

vi.mock('../api/delivery-notes/delivery-notes.api', () => ({
  deliveryNotesApi: {
    units: (id: string, params?: unknown) => mockListUnits(id, params),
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

  it('switches the reserved batch and completes the five-step Delivery Note workflow', async () => {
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
    mockGetOrderableBatches.mockResolvedValue({
      batches: [{ id: 'batch-2', batchNumber: 'BAT-ALTERNATE', availableQuantity: 1 }],
    });
    const switchBatch = vi.spyOn(apiClient, 'apiPost').mockResolvedValue({
      reservations: [
        { stockBatchId: 'batch-1', quantity: 1, stockBatch: { batchNumber: 'BAT-20261204-001', status: 'ACTIVE' } },
        { stockBatchId: 'batch-2', quantity: 1, stockBatch: { batchNumber: 'BAT-ALTERNATE', status: 'ACTIVE' } },
      ],
    });
    mockLookupMutateAsync.mockResolvedValue({
      id: 'unit-1',
      barcode: 'BC-0001',
      status: 'AVAILABLE',
      productId: 'prod-1',
      stockBatchId: 'batch-2',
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

    fireEvent.click(screen.getByText('Reserved batch short?'));
    fireEvent.click(screen.getByRole('button', { name: /Switch Test Bulb/ }));
    await screen.findByRole('option', { name: /BAT-ALTERNATE/ });
    fireEvent.change(screen.getByRole('combobox', { name: 'New batch' }), { target: { value: 'batch-2' } });
    fireEvent.change(screen.getByRole('textbox', { name: 'Reason' }), { target: { value: 'Original batch short' } });
    fireEvent.click(screen.getByRole('button', { name: /^Switch batch$/ }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(switchBatch).toHaveBeenCalledWith('/delivery-notes/orders/order-1/lines/line-1/switch-batch', {
      fromBatchId: 'batch-1',
      toBatchId: 'batch-2',
      expectedSourceQuantity: 2,
      quantity: 1,
      reason: 'Original batch short',
    });
    switchBatch.mockRestore();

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

  it('prioritizes the original batch, allows partial reservation (2 of 3), and defers remaining 1 unit', async () => {
    mockUseAuth.mockReturnValue({ rawUser: { id: 'slm-1', role: 'SALES_MANAGER' } });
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

    // Original batch is prioritized by default; 0-available batch is excluded; partial reservation reserves 2 of 3
    const batchSelect = (await screen.findByLabelText(/Select replacement batch for Product v\.2/i)) as HTMLSelectElement;
    expect(batchSelect.value).toBe('batch-orig');
    expect(screen.queryByText(/BAT-ZERO-03/)).toBeNull();
    expect((screen.getByLabelText(/Reserve quantity for Product v\.2/i) as HTMLInputElement).value).toBe('2');
    expect(screen.getByText(/Remaining: 1 \(deferred\)/i)).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: /^Reserve$/i }));
    fireEvent.click(await screen.findByRole('button', { name: /Yes, Reserve Stock/i }));
    await waitFor(() => {
      expect(mockReserveReplacements).toHaveBeenCalledWith('dn-1', {
        productId: 'prod-1',
        originalBatchId: 'batch-orig',
        returnCondition: 'DAMAGED',
        quantity: 2,
        batchId: 'batch-orig',
        remarks: undefined,
      });
    });
  });

  it('displays a clean no-stock message when no batches have available replacement units', async () => {
    mockUseAuth.mockReturnValue({ rawUser: { id: 'slm-1', role: 'SALES_MANAGER' } });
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
      expect(screen.getByText(/No stock in any batch/i)).toBeTruthy();
    });
  });

  it('shows compact summary, collapsed units by default, and double-confirmed Confirm All as Delivered for 50+ units', async () => {
    mockUseAuth.mockReturnValue({ rawUser: { id: 'sk-1', role: 'STOCK_KEEPER' } });
    mockUseDeliveryNote.mockReturnValue({
      data: {
        id: 'dn-50',
        deliveryNoteNumber: 'DN-20261216-00050',
        orderId: 'order-50',
        status: 'DISPATCHED',
        deliveryPerson: 'Ruwan Silva',
        deliveryPersonContact: '0771234567',
        vehicleNumber: 'WP-CAA-1234',
        deliveryAddress: '279, Bokundara, Maharagama',
        dispatchedAt: '2026-12-16T08:00:00Z',
        createdAt: '2026-12-16T08:00:00Z',
        order: {
          id: 'order-50',
          orderNumber: 'ORD-20261216-00050',
          status: 'DISPATCHED',
          customer: { companyName: 'Devmini Electricals Test', customerCode: 'MA-DE-00003' },
          items: [
            {
              id: 'line-50',
              productId: 'prod-50',
              stockBatchId: 'batch-50',
              batchNumberSnapshot: 'BAT-20261216-427C28',
              qty: 50,
              unitPrice: 1000,
              discount: 0,
              totalPrice: 50000,
              product: { id: 'prod-50', name: 'Power Grill', sku: 'DNS-PG-001' },
            },
          ],
        },
      },
      isPending: false,
      isError: false,
      refetch: vi.fn(),
    });

    const sampleUnitRow = {
      id: 'dnu-50-1',
      unitId: 'u-50-1',
      status: 'DISPATCHED',
      orderProductId: 'line-50',
      unit: {
        id: 'u-50-1',
        barcode: 'BC-LARGE-001',
        status: 'DISPATCH',
        stockBatchId: 'batch-50',
        product: { id: 'prod-50', name: 'Power Grill', sku: 'DNS-PG-001' },
      },
    };

    mockUseDeliveryNoteUnits.mockImplementation((id?: string) => {
      if (!id) return { data: undefined, isPending: false };
      return {
        data: {
          data: [sampleUnitRow],
          meta: { total: 50, page: 1, limit: 50, totalPages: 1 },
          summary: { DISPATCHED: 50, DELIVERED: 0, REJECTED: 0 },
          unitSummary: [
            { productId: 'prod-50', orderProductId: 'line-50', status: 'DISPATCHED', quantity: 50 },
          ],
          replacementSummary: {},
        },
        isPending: false,
      };
    });
    mockSubmitOutcomeMutateAsync.mockResolvedValue({ status: 'DELIVERED' });

    renderWithQuery(
      <Routes>
        <Route path="/inventory/delivery-notes/:id" element={<DeliveryNoteDetailPage />} />
      </Routes>,
      '/inventory/delivery-notes/dn-50',
    );

    // Essential summary info visible; dispatched unit barcodes hidden (collapsed) by default
    expect(screen.getAllByText('DN-20261216-00050').length).toBeGreaterThan(0);
    expect(screen.getByText('ORD-20261216-00050')).toBeTruthy();
    expect(screen.getByText('Devmini Electricals Test')).toBeTruthy();
    expect(screen.getByText('Ruwan Silva')).toBeTruthy();
    expect(screen.queryByText('BC-LARGE-001')).toBeNull();

    // Expanding Dispatched Units reveals barcode + batch number
    fireEvent.click(screen.getByRole('button', { name: /Dispatched Units/i }));
    await waitFor(() => {
      expect(screen.getByText('BC-LARGE-001')).toBeTruthy();
      expect(screen.getByText('BAT-20261216-427C28')).toBeTruthy();
    });

    // Open Delivery Outcome modal and test double confirmation for Confirm All as Delivered
    fireEvent.click(screen.getByRole('button', { name: /Record Delivery Outcome/i }));
    fireEvent.click(screen.getByRole('button', { name: /Confirm All as Delivered/i }));

    // Must NOT submit yet — second confirmation step must appear first
    expect(mockSubmitOutcomeMutateAsync).not.toHaveBeenCalled();
    expect(screen.getByText(/Mark all 50 dispatched units as delivered\?/i)).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: /Yes, Confirm All 50 Delivered/i }));
    await waitFor(() => {
      expect(mockSubmitOutcomeMutateAsync).toHaveBeenCalledWith({
        outcomeGroups: [
          { orderProductId: 'line-50', productId: 'prod-50', deliveredQuantity: 50 },
        ],
        deliveredUnitIds: [],
        returnedUnits: [],
        remarks: undefined,
      });
    });
  });

  it('scans a rejected barcode in the modal, requires condition & reason, and delivers remaining units automatically', async () => {
    mockUseAuth.mockReturnValue({ rawUser: { id: 'sm-1', role: 'STOCK_MANAGER' } });
    mockUseDeliveryNote.mockReturnValue({
      data: {
        id: 'dn-50',
        deliveryNoteNumber: 'DN-20261216-00050',
        orderId: 'order-50',
        status: 'DISPATCHED',
        deliveryPerson: 'Ruwan Silva',
        deliveryAddress: '279, Bokundara, Maharagama',
        dispatchedAt: '2026-12-16T08:00:00Z',
        createdAt: '2026-12-16T08:00:00Z',
        order: {
          id: 'order-50',
          orderNumber: 'ORD-20261216-00050',
          status: 'DISPATCHED',
          customer: { companyName: 'Devmini Electricals Test', customerCode: 'MA-DE-00003' },
          items: [
            {
              id: 'line-50',
              productId: 'prod-50',
              stockBatchId: 'batch-50',
              batchNumberSnapshot: 'BAT-20261216-427C28',
              qty: 50,
              unitPrice: 1000,
              discount: 0,
              totalPrice: 50000,
              product: { id: 'prod-50', name: 'Power Grill', sku: 'DNS-PG-001' },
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
          data: [],
          meta: { total: 50, page: 1, limit: 1, totalPages: 50 },
          summary: { DISPATCHED: 50, DELIVERED: 0, REJECTED: 0 },
          unitSummary: [
            { productId: 'prod-50', orderProductId: 'line-50', status: 'DISPATCHED', quantity: 50 },
          ],
          replacementSummary: {},
        },
        isPending: false,
      };
    });
    mockListUnits.mockResolvedValue({
      data: [
        {
          id: 'dnu-50-7',
          unitId: 'u-50-7',
          status: 'DISPATCHED',
          orderProductId: 'line-50',
          unit: {
            id: 'u-50-7',
            barcode: 'BC-BAD-007',
            status: 'DISPATCH',
            stockBatchId: 'batch-50',
            product: { id: 'prod-50', name: 'Power Grill', sku: 'DNS-PG-001' },
          },
        },
      ],
      meta: { total: 1, page: 1, limit: 25, totalPages: 1 },
      summary: { DISPATCHED: 50 },
      unitSummary: [],
    });
    mockSubmitOutcomeMutateAsync.mockResolvedValue({ status: 'PARTIALLY_REJECTED' });

    renderWithQuery(
      <Routes>
        <Route path="/inventory/delivery-notes/:id" element={<DeliveryNoteDetailPage />} />
      </Routes>,
      '/inventory/delivery-notes/dn-50',
    );

    fireEvent.click(screen.getByRole('button', { name: /Record Delivery Outcome/i }));

    // Scan a rejected barcode
    const scanInput = screen.getByLabelText(/Scan rejected unit barcode/i);
    fireEvent.change(scanInput, { target: { value: 'BC-BAD-007' } });
    fireEvent.click(screen.getByRole('button', { name: /Identify/i }));

    await waitFor(() => {
      expect(screen.getByText('BC-BAD-007')).toBeTruthy();
      expect(screen.getByText(/Batch: BAT-20261216-427C28/i)).toBeTruthy();
    });

    // Validation prevents adding without condition & reason
    fireEvent.click(screen.getByRole('button', { name: /Add Rejected Unit/i }));
    expect(screen.getByRole('alert')).toBeTruthy();

    // Choose Damaged + Rejection Reason
    fireEvent.click(screen.getByRole('button', { name: /^Damaged$/i }));
    fireEvent.click(screen.getByRole('button', { name: /Damaged in transit/i }));
    fireEvent.click(screen.getByRole('button', { name: /Add Rejected Unit/i }));

    await waitFor(() => {
      expect(screen.getByText(/Marked Rejected Units \(1\)/i)).toBeTruthy();
    });

    // Submit: 49 remaining units delivered automatically + 1 rejected unit returned
    fireEvent.click(screen.getByRole('button', { name: /Save Outcome \(49 Delivered, 1 Rejected\)/i }));
    await waitFor(() => {
      expect(mockSubmitOutcomeMutateAsync).toHaveBeenCalledWith({
        outcomeGroups: [
          { orderProductId: 'line-50', productId: 'prod-50', deliveredQuantity: 49 },
        ],
        deliveredUnitIds: [],
        returnedUnits: [
          { unitId: 'u-50-7', condition: 'DAMAGED', reason: 'Damaged in transit' },
        ],
        remarks: undefined,
      });
    });
  });

  it.each(['DIRECTOR', 'MANAGER'] as const)(
    'grants %s full Delivery Notes access (create button, dispatch screen, record outcome, and review rejection)',
    (role) => {
      mockUseAuth.mockReturnValue({ rawUser: { id: 'exec-1', role } });
      mockUseEligibleDispatchOrders.mockReturnValue({
        data: { data: [], meta: { total: 0, page: 1, limit: 20, totalPages: 1 } },
        isPending: false,
        isError: false,
      });

      const listView = renderWithQuery(<DeliveryNoteListPage />, '/inventory/delivery-notes');
      expect(screen.getAllByRole('button', { name: /Create Delivery Note/i }).length).toBeGreaterThan(0);
      listView.unmount();

      const createView = renderWithQuery(<DeliveryNoteCreatePage />, '/inventory/delivery-notes/new');
      expect(screen.queryByText(/Your role cannot dispatch Delivery Notes/i)).toBeNull();
      createView.unmount();

      mockUseDeliveryNote.mockReturnValue({
        data: {
          id: 'dn-exec',
          deliveryNoteNumber: 'DN-20261218-00001',
          orderId: 'order-exec',
          status: 'DISPATCHED',
          deliveryPerson: 'Ruwan Silva',
          deliveryAddress: 'Colombo',
          createdAt: '2026-12-18T08:00:00Z',
          order: { id: 'order-exec', orderNumber: 'ORD-001', status: 'DISPATCHED', items: [] },
        },
        isPending: false,
        isError: false,
        refetch: vi.fn(),
      });
      mockUseDeliveryNoteUnits.mockReturnValue({
        data: {
          data: [],
          meta: { total: 1, page: 1, limit: 50, totalPages: 1 },
          summary: { DISPATCHED: 1, DELIVERED: 0, REJECTED: 0 },
          unitSummary: [],
          replacementSummary: {},
        },
        isPending: false,
      });

      const dispatchedDetail = renderWithQuery(
        <Routes>
          <Route path="/inventory/delivery-notes/:id" element={<DeliveryNoteDetailPage />} />
        </Routes>,
        '/inventory/delivery-notes/dn-exec',
      );
      expect(screen.getByRole('button', { name: /Record Delivery Outcome/i })).toBeTruthy();
      dispatchedDetail.unmount();

      mockUseDeliveryNote.mockReturnValue({
        data: {
          id: 'dn-exec-rej',
          deliveryNoteNumber: 'DN-20261218-00002',
          orderId: 'order-exec',
          status: 'REJECTION_PENDING_APPROVAL',
          rejectionSubmittedBy: 'exec-1',
          deliveryPerson: 'Ruwan Silva',
          deliveryAddress: 'Colombo',
          createdAt: '2026-12-18T08:00:00Z',
          order: { id: 'order-exec', orderNumber: 'ORD-001', status: 'DISPATCHED', items: [] },
        },
        isPending: false,
        isError: false,
        refetch: vi.fn(),
      });
      mockUseDeliveryNoteUnits.mockReturnValue({
        data: {
          data: [],
          meta: { total: 1, page: 1, limit: 50, totalPages: 1 },
          summary: { DISPATCHED: 0, DELIVERED: 0, REJECTED: 1 },
          unitSummary: [],
          replacementSummary: {},
        },
        isPending: false,
      });

      renderWithQuery(
        <Routes>
          <Route path="/inventory/delivery-notes/:id" element={<DeliveryNoteDetailPage />} />
        </Routes>,
        '/inventory/delivery-notes/dn-exec-rej',
      );
      fireEvent.change(screen.getByPlaceholderText(/Enter approval or decline remarks/i), {
        target: { value: 'Approved by executive user.' },
      });
      const approveButton = screen.getByRole('button', { name: /Approve Rejection/i });
      expect(approveButton).toBeTruthy();
      expect((approveButton as HTMLButtonElement).disabled).toBe(false);
      expect(screen.getByRole('button', { name: /Reject Request/i })).toBeTruthy();
    },
  );

  it.each(['SALES_MANAGER', 'MANAGER', 'DIRECTOR'] as const)(
    'shows the shared batch reservation, partial reservation, and deferral controls to %s',
    async (role) => {
      mockUseAuth.mockReturnValue({ rawUser: { id: `${role.toLowerCase()}-1`, role } });
      mockUseDeliveryNote.mockReturnValue({
        data: {
          id: 'dn-replacement',
          deliveryNoteNumber: 'DN-20261222-00001',
          orderId: 'order-replacement',
          status: 'DELIVERED',
          deliveryPerson: 'Ruwan Silva',
          deliveryAddress: 'Colombo',
          createdAt: '2026-12-22T08:00:00Z',
          order: {
            id: 'order-replacement',
            orderNumber: 'ORD-001',
            status: 'DELIVERED',
            items: [
              {
                id: 'line-replacement',
                productId: 'product-replacement',
                stockBatchId: 'batch-original',
                batchNumberSnapshot: 'BAT-ORIGINAL',
                product: { id: 'product-replacement', name: 'Replacement Product', sku: 'DNS-RP-001' },
              },
            ],
          },
        },
        isPending: false,
        isError: false,
        refetch: vi.fn(),
      });

      const pendingUnits = ['unit-replacement-1', 'unit-replacement-2', 'unit-replacement-3'].map(
        (unitId, index) => ({
          id: `delivery-${unitId}`,
          unitId,
          status: 'REJECTED',
          orderProductId: 'line-replacement',
          returnCondition: 'DAMAGED',
          replacementStatus: 'AWAITING_RESERVATION',
          rejectionReason: 'Damaged in transit',
          unit: {
            id: unitId,
            barcode: `DNS-U-00${index + 1}`,
            status: 'DAMAGED',
            stockBatchId: 'batch-original',
            stockBatch: { id: 'batch-original', batchNumber: 'BAT-ORIGINAL' },
            product: { id: 'product-replacement', name: 'Replacement Product', sku: 'DNS-RP-001' },
          },
        }),
      );
      mockUseDeliveryNoteUnits.mockImplementation((id?: string) => ({
        data: id
          ? {
              data: pendingUnits,
              meta: { total: 3, page: 1, limit: 100, totalPages: 1 },
              summary: { REJECTED: 3 },
              unitSummary: [],
              replacementSummary: { AWAITING_RESERVATION: 3 },
            }
          : undefined,
        isPending: false,
      }));
      mockGetOrderableBatches.mockResolvedValue({
        product: {
          id: 'product-replacement',
          sku: 'DNS-RP-001',
          name: 'Replacement Product',
          minimumSellingPrice: 500,
          totalAvailableQuantity: 3,
        },
        batches: [
          { id: 'batch-alternative-1', batchNumber: 'BAT-ALTERNATIVE-1', availableQuantity: 1, sellingPrice: 900 },
          { id: 'batch-alternative-2', batchNumber: 'BAT-ALTERNATIVE-2', availableQuantity: 2, sellingPrice: 950 },
        ],
      });

      renderWithQuery(
        <Routes>
          <Route path="/inventory/delivery-notes/:id" element={<DeliveryNoteDetailPage />} />
        </Routes>,
        '/inventory/delivery-notes/dn-replacement',
      );

      const batchSelect = (await screen.findByLabelText(/Select replacement batch for Replacement Product/i)) as HTMLSelectElement;
      expect(batchSelect.value).toBe('batch-alternative-1');
      fireEvent.change(batchSelect, { target: { value: 'batch-alternative-2' } });
      expect(batchSelect.value).toBe('batch-alternative-2');
      expect((screen.getByLabelText(/Reserve quantity for Replacement Product/i) as HTMLInputElement).value).toBe('2');

      fireEvent.click(screen.getByRole('button', { name: /^Defer$/i }));
      expect(screen.getByRole('button', { name: /Defer \(Keep Pending\)/i })).toBeTruthy();
      expect(screen.getByRole('button', { name: /Close Unfulfilled/i })).toBeTruthy();
    },
  );

  it('auto-selects and locks the original batch when sufficient stock exists, and unlocks alternatives only when insufficient', async () => {
    mockUseAuth.mockReturnValue({ rawUser: { id: 'slm-1', role: 'SALES_MANAGER' } });
    mockUseDeliveryNote.mockReturnValue({
      data: {
        id: 'dn-rep-1',
        deliveryNoteNumber: 'DN-20261222-00004',
        orderId: 'order-rep-1',
        status: 'PARTIALLY_REJECTED',
        deliveryPerson: 'Ruwan Silva',
        deliveryAddress: 'Colombo',
        createdAt: '2026-12-22T08:00:00Z',
        order: {
          id: 'order-rep-1',
          orderNumber: 'ORD-004',
          status: 'DISPATCHED',
          items: [
            {
              id: 'line-1',
              productId: 'prod-1',
              stockBatchId: 'batch-orig',
              batchNumberSnapshot: 'BAT-ORIG-01',
              product: { id: 'prod-1', name: 'Power Grill', sku: 'DNS-PG-001' },
            },
            {
              id: 'line-2',
              productId: 'prod-2',
              stockBatchId: 'batch-orig-2',
              batchNumberSnapshot: 'BAT-ORIG-02',
              product: { id: 'prod-2', name: 'Power Grinder', sku: 'DNS-PG-002' },
            },
          ],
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
            orderProductId: 'line-1',
            status: 'REJECTED',
            returnCondition: 'DAMAGED',
            replacementStatus: 'AWAITING_RESERVATION',
            unit: {
              id: 'u-1',
              barcode: 'BC-1',
              status: 'DAMAGED',
              stockBatchId: 'batch-orig',
              product: { id: 'prod-1', name: 'Power Grill', sku: 'DNS-PG-001' },
            },
          },
          {
            id: 'dnu-2',
            unitId: 'u-2',
            orderProductId: 'line-1',
            status: 'REJECTED',
            returnCondition: 'DAMAGED',
            replacementStatus: 'AWAITING_RESERVATION',
            unit: {
              id: 'u-2',
              barcode: 'BC-2',
              status: 'DAMAGED',
              stockBatchId: 'batch-orig',
              product: { id: 'prod-1', name: 'Power Grill', sku: 'DNS-PG-001' },
            },
          },
          {
            id: 'dnu-3',
            unitId: 'u-3',
            orderProductId: 'line-2',
            status: 'REJECTED',
            returnCondition: 'DAMAGED',
            replacementStatus: 'AWAITING_RESERVATION',
            unit: {
              id: 'u-3',
              barcode: 'BC-3',
              status: 'DAMAGED',
              stockBatchId: 'batch-orig-2',
              product: { id: 'prod-2', name: 'Power Grinder', sku: 'DNS-PG-002' },
            },
          },
          {
            id: 'dnu-4',
            unitId: 'u-4',
            orderProductId: 'line-2',
            status: 'REJECTED',
            returnCondition: 'DAMAGED',
            replacementStatus: 'AWAITING_RESERVATION',
            unit: {
              id: 'u-4',
              barcode: 'BC-4',
              status: 'DAMAGED',
              stockBatchId: 'batch-orig-2',
              product: { id: 'prod-2', name: 'Power Grinder', sku: 'DNS-PG-002' },
            },
          },
        ],
        meta: { total: 4, page: 1, limit: 100, totalPages: 1 },
        summary: { DISPATCHED: 0, DELIVERED: 0, REJECTED: 4 },
        unitSummary: [],
        replacementSummary: { AWAITING_RESERVATION: 4 },
      },
      isPending: false,
    });
    mockGetOrderableBatches.mockImplementation(async (productId: string) => {
      if (productId === 'prod-1') {
        // Original batch has sufficient stock (4 >= 2): locked to original batch
        return {
          product: { id: 'prod-1', sku: 'DNS-PG-001', name: 'Power Grill', minimumSellingPrice: 500, totalAvailableQuantity: 10 },
          batches: [
            { id: 'batch-orig', batchNumber: 'BAT-ORIG-01', availableQuantity: 4, sellingPrice: 1000 },
            { id: 'batch-alt', batchNumber: 'BAT-ALT-02', availableQuantity: 6, sellingPrice: 1050 },
          ],
        };
      }
      // Original batch has partial stock (1 < 2): alternative batch unlocked
      return {
        product: { id: 'prod-2', sku: 'DNS-PG-002', name: 'Power Grinder', minimumSellingPrice: 500, totalAvailableQuantity: 8 },
        batches: [
          { id: 'batch-orig-2', batchNumber: 'BAT-ORIG-02', availableQuantity: 1, sellingPrice: 1000 },
          { id: 'batch-alt-2', batchNumber: 'BAT-ALT-03', availableQuantity: 7, sellingPrice: 1050 },
        ],
      };
    });
    mockReserveReplacements.mockResolvedValue({
      deliveryNoteId: 'dn-rep-1',
      orderId: 'order-rep-1',
      batchId: 'batch-alt-2',
      batchNumber: 'BAT-ALT-03',
      quantity: 2,
      remainingPending: 0,
    });

    renderWithQuery(
      <Routes>
        <Route path="/inventory/delivery-notes/:id" element={<DeliveryNoteDetailPage />} />
      </Routes>,
      '/inventory/delivery-notes/dn-rep-1',
    );

    // Product 1: Original batch sufficient -> auto-selected, no <select> dropdown
    expect(await screen.findByText('Auto-selected')).toBeTruthy();
    expect(screen.queryByLabelText(/Select replacement batch for Power Grill/i)).toBeNull();

    // Product 2: Original batch partial (1 < 2) -> original prioritised by default, alternative batch selectable
    const prod2Select = (await screen.findByLabelText(/Select replacement batch for Power Grinder/i)) as HTMLSelectElement;
    expect(prod2Select.value).toBe('batch-orig-2');
    expect(screen.getByText(/Remaining: 1 \(deferred\)/i)).toBeTruthy();

    fireEvent.change(prod2Select, { target: { value: 'batch-alt-2' } });
    const reserveButtons = screen.getAllByRole('button', { name: /^Reserve$/i });
    fireEvent.click(reserveButtons[1]);
    fireEvent.click(await screen.findByRole('button', { name: /Yes, Reserve Stock/i }));

    await waitFor(() => {
      expect(mockReserveReplacements).toHaveBeenCalledWith('dn-rep-1', {
        productId: 'prod-2',
        originalBatchId: 'batch-orig-2',
        returnCondition: 'DAMAGED',
        quantity: 2,
        batchId: 'batch-alt-2',
        remarks: undefined,
      });
    });
  });

  it('recognizes and auto-selects original batch even when newer GRN raised product minimumSellingPrice above original batch price', async () => {
    mockUseAuth.mockReturnValue({ rawUser: { id: 'dir-1', role: 'DIRECTOR' } });
    mockUseDeliveryNote.mockReturnValue({
      data: {
        id: 'dn-rep-floor',
        deliveryNoteNumber: 'DN-20261222-00009',
        orderId: 'order-rep-floor',
        status: 'PARTIALLY_REJECTED',
        deliveryPerson: 'Ruwan Silva',
        deliveryAddress: 'Colombo',
        createdAt: '2026-12-22T08:00:00Z',
        order: {
          id: 'order-rep-floor',
          orderNumber: 'ORD-009',
          status: 'DISPATCHED',
          items: [
            {
              id: 'line-floor',
              productId: 'prod-floor',
              stockBatchId: 'batch-orig-floor',
              batchNumberSnapshot: 'BAT-20261216-D79A1B',
              product: { id: 'prod-floor', name: 'ggggg', sku: 'DNS-WEL-GG-000001' },
            },
          ],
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
            id: 'dnu-f1',
            unitId: 'u-f1',
            orderProductId: 'line-floor',
            status: 'REJECTED',
            returnCondition: 'DAMAGED',
            replacementStatus: 'AWAITING_RESERVATION',
            unit: {
              id: 'u-f1',
              barcode: 'BC-F1',
              status: 'DAMAGED',
              stockBatchId: 'batch-orig-floor',
              product: { id: 'prod-floor', name: 'ggggg', sku: 'DNS-WEL-GG-000001' },
            },
          },
          {
            id: 'dnu-f2',
            unitId: 'u-f2',
            orderProductId: 'line-floor',
            status: 'REJECTED',
            returnCondition: 'DAMAGED',
            replacementStatus: 'AWAITING_RESERVATION',
            unit: {
              id: 'u-f2',
              barcode: 'BC-F2',
              status: 'DAMAGED',
              stockBatchId: 'batch-orig-floor',
              product: { id: 'prod-floor', name: 'ggggg', sku: 'DNS-WEL-GG-000001' },
            },
          },
        ],
        meta: { total: 2, page: 1, limit: 100, totalPages: 1 },
        summary: { DISPATCHED: 0, DELIVERED: 0, REJECTED: 2 },
        unitSummary: [],
        replacementSummary: { AWAITING_RESERVATION: 2 },
      },
      isPending: false,
    });
    mockGetOrderableBatches.mockResolvedValue({
      product: {
        id: 'prod-floor',
        sku: 'DNS-WEL-GG-000001',
        name: 'ggggg',
        minimumSellingPrice: 366,
        totalAvailableQuantity: 7,
      },
      batches: [
        { id: 'batch-orig-floor', batchNumber: 'BAT-20261216-D79A1B', availableQuantity: 2, sellingPrice: 100 },
        { id: 'batch-alt-floor', batchNumber: 'BAT-20261222-AE2BC3', availableQuantity: 5, sellingPrice: 400 },
      ],
    });

    renderWithQuery(
      <Routes>
        <Route path="/inventory/delivery-notes/:id" element={<DeliveryNoteDetailPage />} />
      </Routes>,
      '/inventory/delivery-notes/dn-rep-floor',
    );

    expect(await screen.findByText('Auto-selected')).toBeTruthy();
    expect(screen.getByText(/2 avail \(sufficient\)/i)).toBeTruthy();
    expect(screen.queryByLabelText(/Select replacement batch for ggggg/i)).toBeNull();
  });
});
