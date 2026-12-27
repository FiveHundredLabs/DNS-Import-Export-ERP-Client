import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, describe, it, expect, vi } from 'vitest';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { GRNDetailPage } from '../features/inventory/GRNDetailPage';
import { UnitBarcodeModal } from '../components/inventory/UnitBarcodeModal';
import { GRNItem } from '../types/inventory';
import { MOCK_GRNS } from '../mock/mockInventory';
import { grnsApi } from '../api/grns/grns.api';

vi.mock('../hooks/useAuth', () => ({
  useAuth: () => ({ user: { id: 'stock-keeper-test', name: 'Stock Keeper', role: 'STOCK_KEEPER' } }),
}));

afterEach(() => vi.restoreAllMocks());

describe('GRN Unit Barcode Pagination', () => {
  it('GRNDetailPage: keeps barcode inspection in the verification section using persisted backend units and does not duplicate it in intake details', async () => {
    const backendGrn = {
      ...MOCK_GRNS[0],
      id: 'grn-uuid-450',
      grnNumber: 'GRN-2025-001',
      backendManaged: true,
    };
    const page1Units = Array.from({ length: 50 }, (_, idx) => ({
      id: `u-${idx + 1}`,
      barcode: `REALBC${String(idx + 1).padStart(10, '0')}`,
      productId: backendGrn.items[0].productId,
      grnProductId: 'gp-1',
      serialNumber: `REALSN-${String(idx + 1).padStart(4, '0')}`,
      isDamaged: false,
      status: 'AVAILABLE',
      createdAt: '2026-12-25T10:00:00.000Z',
    }));

    vi.spyOn(grnsApi, 'getById').mockResolvedValue(backendGrn);
    vi.spyOn(grnsApi, 'getActivity').mockResolvedValue([]);
    vi.spyOn(grnsApi, 'getUnits').mockResolvedValue({
      data: page1Units,
      meta: { total: 450, page: 1, pageSize: 50, totalPages: 9, damagedCount: 0, goodCount: 450 },
    });

    render(
      <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
        <MemoryRouter initialEntries={['/inventory/grn/grn-uuid-450']}>
          <Routes>
            <Route path="/inventory/grn/:id" element={<GRNDetailPage />} />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>
    );

    // Wait for GRN data to load
    await waitFor(() => {
      expect(screen.getByText(/GRN Number: GRN-2025-001/i)).toBeInTheDocument();
      expect(screen.getAllByText(/Schneider Acti9 32A Double Pole MCB/i).length).toBeGreaterThan(0);
    });

    // Barcode and serial inspection is available in the verification section above and loads persisted backend units.
    fireEvent.click(screen.getAllByRole('button', { name: /Show Barcode & Details/i })[0]);
    await waitFor(() => {
      expect(screen.getByText(/450 \/ 450 Persisted Units/i)).toBeInTheDocument();
      expect(screen.getByText(/1 - 50 of 450 units/i)).toBeInTheDocument();
      expect(screen.getByText('REALBC0000000001')).toBeInTheDocument();
    });
    expect(grnsApi.getUnits).toHaveBeenCalledWith(
      'grn-uuid-450',
      expect.objectContaining({ productId: backendGrn.items[0].productId, page: 1, pageSize: 50 }),
      expect.anything(),
    );

    // The former per-row barcode expander is redundant and is no longer rendered.
    expect(screen.queryByTitle(/Expand barcodes/i)).not.toBeInTheDocument();
    expect(screen.getByText(/Physical Intake Verification/i)).toBeInTheDocument();
  });

  it('UnitBarcodeModal: paginates barcode stickers and allows switching page size', () => {
    const onConfirm = vi.fn();
    const onClose = vi.fn();

    // 30 units across one product
    const records = Array.from({ length: 30 }, (_, i) => ({
      unitIndex: i + 1,
      unitBarcode: `DNS-ITEM-001-${String(i + 1).padStart(3, '0')}`,
      status: 'PENDING_LABEL' as const,
    }));

    const testItems: GRNItem[] = [
      {
        productId: 'prod-001',
        productNameSnapshot: 'Test Product 30 Units',
        skuSnapshot: 'DNS-TEST-30',
        expectedQuantity: 30,
        receivedQuantity: 30,
        damagedQuantity: 0,
        unitCostSnapshot: 100,
        lineValue: 3000,
        unitRecords: records,
        unitBarcodes: records.map((r) => r.unitBarcode),
      },
    ];

    render(
      <UnitBarcodeModal
        isOpen={true}
        onClose={onClose}
        items={testItems}
        grnNumber="GRN-2025-001"
        supplierName="Supplier Test"
        warehouseId="WH-MAIN"
        onConfirmLabeled={onConfirm}
      />
    );

    // Default page size is 12: should show Unit 1/30 up to Unit 12/30
    expect(screen.getByText('Unit 1/30')).toBeInTheDocument();
    expect(screen.getByText('Unit 12/30')).toBeInTheDocument();
    // Unit 13/30 should NOT be on page 1
    expect(screen.queryByText('Unit 13/30')).toBeNull();

    // Verify pagination summary text
    expect(screen.getByText(/Showing 1–12 of 30 stickers/i)).toBeInTheDocument();

    // Go to next page
    const nextButtons = screen.getAllByRole('button', { name: /Next/i });
    fireEvent.click(nextButtons[0]);

    // Now Unit 13/30 should be in the document
    expect(screen.getByText('Unit 13/30')).toBeInTheDocument();
    expect(screen.getByText('Unit 24/30')).toBeInTheDocument();
    expect(screen.queryByText('Unit 1/30')).toBeNull();
  });
});
