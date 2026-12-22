import { describe, it, expect, vi, beforeEach } from 'vitest';
import React from 'react';
import '@testing-library/jest-dom';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { GRNCreateEditPage } from '../features/inventory/GRNCreateEditPage';
import { grnsApi } from '../api/grns/grns.api';
import { usePurchaseOrders } from '../hooks/usePurchaseOrders';
import { User } from '../types/auth';

const mockStockKeeper: User = {
  id: 'usr-107',
  name: 'Gamini Silva',
  email: 'warehouse@dnserp.com',
  role: 'STOCK_KEEPER',
  phone: '+94 77 789 0123',
  isActive: true,
};

vi.mock('../hooks/useAuth', () => ({
  useAuth: () => ({
    currentUser: mockStockKeeper,
    role: 'STOCK_KEEPER',
    user: mockStockKeeper,
  }),
}));

vi.mock('../api/purchase-orders/purchase-orders.api', () => ({
  purchaseOrdersApi: {
    remainingItems: vi.fn(async () => ({
      id: 'po-2025-001',
      poNumber: 'PO-2025-001',
      supplierId: 'sup-001',
      supplierName: 'Schneider Electric Lanka (Pvt) Ltd',
      items: [
        {
          id: 'poi-1',
          poId: 'po-2025-001',
          productId: 'prod-001',
          productName: 'Schneider Acti9 32A Double Pole MCB',
          sku: 'DNS-MCB-32A-2P',
          orderedQty: 5,
          receivedQty: 0,
          remainingQty: 5,
          unitPrice: 2500,
          unitOfMeasure: 'PCS',
          hasSerialNumber: false,
        },
      ],
    })),
  },
}));

vi.mock('../hooks/usePurchaseOrders', () => ({
  purchaseOrderQueryKeys: { all: ['purchase-orders'] },
  usePurchaseOrders: vi.fn(() => ({
    purchaseOrders: [
      {
        id: 'po-2025-001',
        poNumber: 'PO-2025-001',
        supplierId: 'sup-001',
        supplierName: 'Schneider Electric Lanka (Pvt) Ltd',
        status: 'APPROVED',
        items: [
          {
            id: 'poi-1',
            productId: 'prod-001',
            productName: 'Schneider Acti9 32A Double Pole MCB',
            productSku: 'DNS-MCB-32A-2P',
            qty: 5,
            receivedQty: 0,
            unitPrice: 2500,
          },
        ],
      },
    ],
    loading: false,
    refetch: vi.fn(),
  })),
}));

describe('GRN Intake API Payload & Submission Confirmation Workflow', () => {
  let queryClient: QueryClient;

  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(usePurchaseOrders).mockReturnValue({
      purchaseOrders: [
        {
          id: 'po-2025-001',
          poNumber: 'PO-2025-001',
          supplierId: 'sup-001',
          supplierName: 'Schneider Electric Lanka (Pvt) Ltd',
          status: 'APPROVED',
          items: [
            {
              id: 'poi-1',
              productId: 'prod-001',
              productName: 'Schneider Acti9 32A Double Pole MCB',
              productSku: 'DNS-MCB-32A-2P',
              qty: 5,
              receivedQty: 0,
              unitPrice: 2500,
            },
          ],
        },
      ],
      loading: false,
      refetch: vi.fn(),
    } as any);
    queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
  });

  it('keeps a PO with a pending GRN visible but disabled when no PO is selectable', async () => {
    vi.mocked(usePurchaseOrders).mockReturnValue({
      purchaseOrders: [
        {
          id: 'po-pending-001',
          poNumber: 'PO-PENDING-001',
          supplierId: 'sup-001',
          supplierName: 'Schneider Electric Lanka (Pvt) Ltd',
          status: 'APPROVED',
          items: [],
          grn: {
            id: 'grn-pending-001',
            grnNumber: 'GRN-2026-0001',
            status: 'PENDING_STOCK_MANAGER_APPROVAL',
          },
        },
      ],
      loading: false,
      refetch: vi.fn(),
    } as any);

    render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter>
          <GRNCreateEditPage />
        </MemoryRouter>
      </QueryClientProvider>,
    );

    const purchaseOrderTrigger = screen.getByText(/Choose Purchase Order/i).closest('button');
    expect(purchaseOrderTrigger).toBeEnabled();
    expect(screen.getByText(/All approved Purchase Orders already have a GRN/i)).toBeInTheDocument();

    fireEvent.click(purchaseOrderTrigger!);
    const pendingOption = await screen.findByRole('option', {
      name: /PO-PENDING-001.*GRN Pending Approval.*GRN-2026-0001/i,
    });
    expect(pendingOption).toHaveAttribute('aria-disabled', 'true');
  });

  it('Step 3 intakeUnits call sends ONLY whitelisted properties without poId or supplierId', async () => {
    const intakeUnitsSpy = vi.spyOn(grnsApi, 'intakeUnits').mockResolvedValue({
      id: 'grn-existing-001',
      grnNumber: 'GRN-2026-0001',
      status: 'DRAFT',
      supplierId: 'sup-001',
      supplierName: 'Schneider Electric Lanka (Pvt) Ltd',
      receivedDate: '2026-11-24',
      receivedById: 'usr-107',
      grnProducts: [
        {
          id: 'gp-1',
          grnId: 'grn-existing-001',
          productId: 'prod-001',
          productName: 'Schneider Acti9 32A Double Pole MCB',
          sku: 'DNS-MCB-32A-2P',
          receivedQuantity: 5,
          damagedQuantity: 0,
          acceptedQuantity: 5,
          cableSpecs: {
            units: [
              { id: 'u-1', barcode: '1000012506DNSMCB0001', isDamaged: false },
            ],
          },
        },
      ],
    });

    const createSpy = vi.spyOn(grnsApi, 'create').mockResolvedValue({
      id: 'grn-existing-001',
      grnNumber: 'GRN-2026-0001',
      status: 'DRAFT',
      supplierId: 'sup-001',
      supplierName: 'Schneider Electric Lanka (Pvt) Ltd',
      receivedDate: '2026-11-24',
      receivedById: 'usr-107',
      grnProducts: [
        {
          id: 'gp-1',
          grnId: 'grn-existing-001',
          productId: 'prod-001',
          productName: 'Schneider Acti9 32A Double Pole MCB',
          sku: 'DNS-MCB-32A-2P',
          receivedQuantity: 5,
          damagedQuantity: 0,
          acceptedQuantity: 5,
          cableSpecs: {
            units: [
              { id: 'u-1', barcode: '1000012506DNSMCB0001', isDamaged: false },
            ],
          },
        },
      ],
    });

    render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter>
          <GRNCreateEditPage />
        </MemoryRouter>
      </QueryClientProvider>
    );

    // 1. Select PO in Step 1
    fireEvent.click(screen.getByRole('button', { name: 'PO-2025-001' }));

    await waitFor(() => {
      expect(screen.getByText(/Purchase Order items and unit barcodes populated into the line items list/i)).toBeInTheDocument();
    });

    // 2. Move to Step 2
    const nextBtn = screen.getByRole('button', { name: /Next Step.*Products/i });
    fireEvent.click(nextBtn);
    expect(await screen.findByText(/Step 2: 1 Product\(s\)/)).toBeInTheDocument();

    // Received Qty starts empty by default and blocks continuing without a value
    const receivedQtyInput = screen.getByLabelText(/Received quantity for Schneider Acti9 32A Double Pole MCB/i) as HTMLInputElement;
    expect(receivedQtyInput.value).toBe('');

    const continueToSerialsBtn = await screen.findByRole('button', { name: /Next Step.*Serials/i });
    expect(continueToSerialsBtn).toBeEnabled();
    fireEvent.click(continueToSerialsBtn);
    expect(await screen.findByText('Quantity is required.')).toBeInTheDocument();

    // Enter valid received quantity, then advance to Step 3
    fireEvent.change(receivedQtyInput, { target: { value: '5' } });
    fireEvent.click(continueToSerialsBtn);
    expect(await screen.findByText(/Step 3: Serial Numbers/)).toBeInTheDocument();

    // 4. In Step 3, click "Generate Barcodes & Proceed"
    const generateBtn = await screen.findByRole('button', { name: /Next Step.*Generate Barcodes/i });
    expect(generateBtn).toBeEnabled();
    fireEvent.click(generateBtn);

    // Initial creation includes poId & supplierId
    await waitFor(() => {
      expect(createSpy).toHaveBeenCalledTimes(1);
      const createPayload = createSpy.mock.calls[0][0];
      expect(createPayload).toHaveProperty('poId', 'po-2025-001');
      expect(createPayload).toHaveProperty('products');
    });

    // Move back to Step 3 and click proceed again to trigger intakeUnits
    const backBtn = await screen.findByRole('button', { name: /^Back$/i });
    await waitFor(() => expect(backBtn).toBeEnabled());
    fireEvent.click(backBtn);
    expect(await screen.findByText(/Step 3: Serial Numbers/)).toBeInTheDocument();

    const retryGenerateBtn = await screen.findByRole('button', { name: /Next Step.*Generate Barcodes/i });
    expect(retryGenerateBtn).toBeEnabled();
    fireEvent.click(retryGenerateBtn);

    // Now intakeUnits is called because activeGrnId is set!
    await waitFor(() => {
      expect(intakeUnitsSpy).toHaveBeenCalledTimes(1);
      const [calledId, calledPayload] = intakeUnitsSpy.mock.calls[0];
      expect(calledId).toBe('grn-existing-001');

      // CRITICAL: poId and supplierId must NOT be present in intakeUnits payload
      expect(calledPayload).not.toHaveProperty('poId');
      expect(calledPayload).not.toHaveProperty('supplierId');
      expect(calledPayload).toHaveProperty('products');
      expect(Array.isArray(calledPayload.products)).toBe(true);
    });
  });

  it('enforces confirmation before enabling Submit for Manager Approval on Step 5', async () => {
    vi.spyOn(grnsApi, 'create').mockResolvedValue({
      id: 'grn-new-001',
      grnNumber: 'GRN-2026-0002',
      status: 'DRAFT',
      supplierId: 'sup-001',
      supplierName: 'Schneider Electric Lanka (Pvt) Ltd',
      receivedDate: '2026-11-24',
      receivedById: 'usr-107',
      grnProducts: [
        {
          id: 'gp-1',
          grnId: 'grn-new-001',
          productId: 'prod-001',
          productName: 'Schneider Acti9 32A Double Pole MCB',
          sku: 'DNS-MCB-32A-2P',
          receivedQuantity: 5,
          damagedQuantity: 0,
          acceptedQuantity: 5,
          cableSpecs: {
            units: [
              { id: 'u-1', barcode: '1000012506DNSMCB0001', isDamaged: false },
            ],
          },
        },
      ],
    });

    render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter>
          <GRNCreateEditPage />
        </MemoryRouter>
      </QueryClientProvider>
    );

    // Step 1: Select PO
    fireEvent.click(screen.getByRole('button', { name: 'PO-2025-001' }));

    await waitFor(() => {
      expect(screen.getAllByText(/Schneider Electric Lanka/i).length).toBeGreaterThan(0);
    });

    // On Steps 1-4, "Submit for Manager Approval" is NOT shown
    expect(screen.queryByRole('button', { name: /Submit for Manager Approval/i })).not.toBeInTheDocument();

    // Step 1 -> Step 2
    fireEvent.click(screen.getByRole('button', { name: /Next Step.*Products/i }));

    // Enter explicit received quantity in Step 2 before moving to Step 3
    const receivedInput = await screen.findByLabelText(/Received quantity for Schneider Acti9 32A Double Pole MCB/i);
    fireEvent.change(receivedInput, { target: { value: '5' } });

    // Step 2 -> Step 3
    await waitFor(() => {
      fireEvent.click(screen.getByRole('button', { name: /Next Step.*Serials/i }));
    });

    // Step 3 -> Step 4
    await waitFor(() => {
      fireEvent.click(screen.getByRole('button', { name: /Next Step.*Generate Barcodes/i }));
    });

    // Step 4 -> Step 5
    await waitFor(() => {
      const step4Next = screen.getByRole('button', { name: /Next Step.*Final Review/i });
      fireEvent.click(step4Next);
    });

    // In Step 5: "Submit for Manager Approval" is visible but DISABLED
    await waitFor(() => {
      const submitBtn = screen.getByRole('button', { name: /Submit for Manager Approval/i });
      expect(submitBtn).toBeInTheDocument();
      expect(submitBtn).toBeDisabled();
    });

    // Check the confirmation checkbox
    const confirmCheckbox = screen.getByRole('checkbox');
    expect(confirmCheckbox).not.toBeChecked();
    fireEvent.click(confirmCheckbox);
    expect(confirmCheckbox).toBeChecked();

    // Now the Submit button is ENABLED
    const submitBtn = screen.getByRole('button', { name: /Submit for Manager Approval/i });
    expect(submitBtn).toBeEnabled();

    // Clicking Submit opens the ConfirmDialog
    fireEvent.click(submitBtn);

    await waitFor(() => {
      expect(screen.getByText(/Submit GRN for Stock Manager Approval/i)).toBeInTheDocument();
      expect(screen.getByRole('button', { name: /Yes, Submit for Approval/i })).toBeInTheDocument();
    });
  });
});
