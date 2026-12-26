import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import '@testing-library/jest-dom';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { GRNStockManagerVerificationPanel } from '../features/inventory/components/GRNStockManagerVerificationPanel';
import { GRNDetailPage } from '../features/inventory/GRNDetailPage';
import { InventoryDashboardPage } from '../features/inventory/InventoryDashboardPage';
import { StockBalancePage } from '../features/inventory/StockBalancePage';
import { grnsApi } from '../api/grns/grns.api';
import { inventoryApi } from '../api/inventory/inventory.api';
import { categoriesApi } from '../api/categories/categories.api';
import * as exportUtils from '../utils/exportUtils';
import type { GRN } from '../types/inventory';

const mockUseAuth = vi.fn();
vi.mock('../hooks/useAuth', () => ({
  useAuth: () => mockUseAuth(),
}));

const mockUseGRN = vi.fn();
vi.mock('../hooks/useGRN', () => ({
  useGRN: () => mockUseGRN(),
}));

vi.mock('../hooks/useProducts', () => ({
  useProducts: () => ({ products: [], loading: false }),
}));

function makeQueryClient() {
  return new QueryClient({
    defaultOptions: {
      queries: { retry: false },
      mutations: { retry: false },
    },
  });
}

function buildBackendGrn(overrides: Partial<GRN> = {}): GRN {
  return {
    id: 'grn-uuid-1001',
    grnNumber: 'GRN-2026-0042',
    poId: 'po-uuid-1',
    poNumber: 'PO-2026-0010',
    purchaseOrderId: 'po-uuid-1',
    purchaseOrderNumber: 'PO-2026-0010',
    supplierId: 'sup-1',
    supplierName: 'Kelani Cables PLC',
    receivedDate: '2026-12-24T08:00:00.000Z',
    createdAt: '2026-12-24T08:00:00.000Z',
    warehouseId: 'WH-MAIN',
    status: 'PENDING_STOCK_MANAGER_APPROVAL',
    backendManaged: true,
    items: [
      {
        id: 'gp-1',
        productId: 'prod-mcb-32a',
        productNameSnapshot: 'Schneider 32A MCB',
        skuSnapshot: 'DNS-MCB-32A',
        expectedQuantity: 10,
        receivedQuantity: 10,
        damagedQuantity: 1,
        acceptedQuantity: 9,
        unitCostSnapshot: 1500,
        lineValue: 13500,
        persistedUnitsCount: 10,
      },
    ],
    totalValue: 13500,
    ...overrides,
  };
}

describe('Warehouse & Inventory — Persisted GRN Units, Dashboard GRN ID, Activity Timeline & 7-Stage Stock Balance', () => {
  beforeEach(() => {
    mockUseAuth.mockReturnValue({
      user: {
        id: 'usr-sm-1',
        name: 'Nimal Stock Manager',
        role: 'STOCK_MANAGER',
        email: 'sm@dns.lk',
      },
      role: 'STOCK_MANAGER',
      hasPermission: () => true,
      canAccessRoute: () => true,
      isAuthenticated: true,
    });
    mockUseGRN.mockReturnValue({
      grns: [],
      loading: false,
      error: null,
      refetch: vi.fn(),
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  describe('1. GRN Verification — Real Persisted Unit Records (No Fake Generation)', () => {
    it('fetches real persisted Unit rows via GET /grns/:id/units when expanding a product and renders real barcodes & serials', async () => {
      const grn = buildBackendGrn();
      const getUnitsSpy = vi.spyOn(grnsApi, 'getUnits').mockResolvedValue({
        data: [
          {
            id: 'unit-db-1',
            barcode: '3K9M2P0000000001',
            productId: 'prod-mcb-32a',
            grnProductId: 'gp-1',
            serialNumber: 'SN-SCH-9901',
            isDamaged: false,
            status: 'PENDING',
            createdAt: '2026-12-24T08:01:00.000Z',
          },
          {
            id: 'unit-db-2',
            barcode: '3K9M2P0000000002',
            productId: 'prod-mcb-32a',
            grnProductId: 'gp-1',
            serialNumber: null,
            isDamaged: true,
            status: 'DAMAGED',
            createdAt: '2026-12-24T08:01:01.000Z',
          },
        ],
        meta: { total: 2, page: 1, pageSize: 50, totalPages: 1, damagedCount: 1, goodCount: 1 },
      });

      render(
        <QueryClientProvider client={makeQueryClient()}>
          <MemoryRouter>
            <GRNStockManagerVerificationPanel
              grn={grn}
              grnId={grn.id}
              currentUser={{ id: 'usr-sm-1', name: 'Nimal', role: 'STOCK_MANAGER' }}
              onApprove={vi.fn()}
              onReject={vi.fn()}
            />
          </MemoryRouter>
        </QueryClientProvider>,
      );

      expect(screen.getByText(/10 persisted unit records/i)).toBeInTheDocument();
      fireEvent.click(screen.getByRole('button', { name: /Show Barcode & Details/i }));

      await waitFor(() => {
        expect(screen.getByText('3K9M2P0000000001')).toBeInTheDocument();
        expect(screen.getByText('SN-SCH-9901')).toBeInTheDocument();
        expect(screen.getByText('3K9M2P0000000002')).toBeInTheDocument();
      });

      expect(getUnitsSpy).toHaveBeenCalledWith(
        'grn-uuid-1001',
        expect.objectContaining({ productId: 'prod-mcb-32a', page: 1, pageSize: 50 }),
        expect.anything(),
      );
      expect(screen.queryByText(/SN-RHD-2025-/)).not.toBeInTheDocument();
      expect(screen.queryByText(/DNS-DNSMCB32A-/)).not.toBeInTheDocument();
    });

    it('shows an explicit empty state without fabricating barcodes or serials when no persisted units exist', async () => {
      const grn = buildBackendGrn({
        items: [
          {
            id: 'gp-empty',
            productId: 'prod-empty',
            productNameSnapshot: 'Unserialized Conduit',
            skuSnapshot: 'DNS-CND-20',
            expectedQuantity: 25,
            receivedQuantity: 25,
            damagedQuantity: 0,
            acceptedQuantity: 25,
            unitCostSnapshot: 400,
            lineValue: 10000,
            persistedUnitsCount: 0,
          },
        ],
      });

      vi.spyOn(grnsApi, 'getUnits').mockResolvedValue({
        data: [],
        meta: { total: 0, page: 1, pageSize: 50, totalPages: 0, damagedCount: 0, goodCount: 0 },
      });

      render(
        <QueryClientProvider client={makeQueryClient()}>
          <MemoryRouter>
            <GRNStockManagerVerificationPanel
              grn={grn}
              grnId={grn.id}
              currentUser={{ id: 'usr-sm-1', name: 'Nimal', role: 'STOCK_MANAGER' }}
              onApprove={vi.fn()}
              onReject={vi.fn()}
            />
          </MemoryRouter>
        </QueryClientProvider>,
      );

      expect(screen.getByText(/No persisted unit records/i)).toBeInTheDocument();
      fireEvent.click(screen.getByRole('button', { name: /Show Barcode & Details/i }));

      await waitFor(() => {
        expect(screen.getByText(/No persisted unit records available/i)).toBeInTheDocument();
      });
      expect(screen.queryByText(/SN-RHD-2025-/)).not.toBeInTheDocument();
      expect(screen.queryByText(/DNS-DNSCND20-/)).not.toBeInTheDocument();
    });

    it('renders an error alert with Retry when loading persisted units fails', async () => {
      const grn = buildBackendGrn();
      const getUnitsSpy = vi
        .spyOn(grnsApi, 'getUnits')
        .mockRejectedValueOnce(new Error('Database timeout'))
        .mockResolvedValueOnce({
          data: [
            {
              id: 'unit-retry-1',
              barcode: 'RETRYBC000000001',
              productId: 'prod-mcb-32a',
              grnProductId: 'gp-1',
              serialNumber: null,
              isDamaged: false,
              status: 'AVAILABLE',
              createdAt: '2026-12-24T08:05:00.000Z',
            },
          ],
          meta: { total: 1, page: 1, pageSize: 50, totalPages: 1, damagedCount: 0, goodCount: 1 },
        });

      render(
        <QueryClientProvider client={makeQueryClient()}>
          <MemoryRouter>
            <GRNStockManagerVerificationPanel
              grn={grn}
              grnId={grn.id}
              currentUser={{ id: 'usr-sm-1', name: 'Nimal', role: 'STOCK_MANAGER' }}
              onApprove={vi.fn()}
              onReject={vi.fn()}
            />
          </MemoryRouter>
        </QueryClientProvider>,
      );

      fireEvent.click(screen.getByRole('button', { name: /Show Barcode & Details/i }));

      await waitFor(() => {
        expect(screen.getByRole('alert')).toBeInTheDocument();
      });

      fireEvent.click(screen.getByRole('button', { name: /Retry/i }));

      await waitFor(() => {
        expect(screen.getByText('RETRYBC000000001')).toBeInTheDocument();
      });
      expect(getUnitsSpy).toHaveBeenCalledTimes(2);
    });
  });

  describe('2. Inventory Dashboard — Correct GRN ID Passed to UnitBarcodeModal', () => {
    it('passes the selected GRN id to UnitBarcodeModal so persisted backend units are fetched', async () => {
      const grn = buildBackendGrn({
        id: 'grn-dash-uuid-99',
        grnNumber: 'GRN-2026-0099',
        status: 'PRICED',
      });
      mockUseGRN.mockReturnValue({
        grns: [grn],
        loading: false,
        error: null,
        refetch: vi.fn(),
      });

      vi.spyOn(inventoryApi, 'getStockBalances').mockResolvedValue({
        data: [],
        meta: { total: 0, page: 1, pageSize: 10, totalPages: 0 },
      });
      vi.spyOn(inventoryApi, 'getStockBalanceSummary').mockResolvedValue({
        totalProducts: 0,
        outOfStockCount: 0,
        lowStockCount: 0,
        stages: {
          available: 0,
          reserved: 0,
          dispatch: 0,
          delivered: 0,
          sold: 0,
          damaged: 0,
          scrapOff: 0,
        },
        totalActiveStock: 0,
        totalValuation: 0,
      });

      const getUnitsSpy = vi.spyOn(grnsApi, 'getUnits').mockResolvedValue({
        data: [
          {
            id: 'dash-u-1',
            barcode: 'DASHREALBC000001',
            productId: 'prod-mcb-32a',
            grnProductId: 'gp-1',
            serialNumber: 'DASH-SN-01',
            isDamaged: false,
            status: 'AVAILABLE',
            createdAt: '2026-12-24T09:00:00.000Z',
          },
        ],
        meta: { total: 1, page: 1, pageSize: 12, totalPages: 1, damagedCount: 0, goodCount: 1 },
      });

      render(
        <QueryClientProvider client={makeQueryClient()}>
          <MemoryRouter>
            <InventoryDashboardPage />
          </MemoryRouter>
        </QueryClientProvider>,
      );

      // Switch to Inward GRN Shipments tab
      fireEvent.click(screen.getByRole('button', { name: /Inward GRN Shipments/i }));

      await waitFor(() => {
        expect(screen.getByText('GRN-2026-0099')).toBeInTheDocument();
      });

      fireEvent.click(screen.getByRole('button', { name: /Barcodes/i }));

      await waitFor(() => {
        expect(getUnitsSpy).toHaveBeenCalledWith(
          'grn-dash-uuid-99',
          expect.objectContaining({ page: 1, pageSize: 12, productId: 'ALL' }),
          expect.anything(),
        );
        expect(screen.getByText('DASHREALBC000001')).toBeInTheDocument();
      });
    });
  });

  describe('3. GRN Activity Timeline — Integration with GET /grns/:id/activity', () => {
    it('loads real activity history from GET /grns/:id/activity and renders chronological events with actors and transitions', async () => {
      const grn = buildBackendGrn({ id: 'grn-act-1', grnNumber: 'GRN-2026-0101', status: 'SUBMITTED' });
      vi.spyOn(grnsApi, 'getById').mockResolvedValue(grn);
      const getActivitySpy = vi.spyOn(grnsApi, 'getActivity').mockResolvedValue([
        {
          id: 'act-2',
          grnId: 'grn-act-1',
          actionType: 'GRN_VERIFIED_BY_STOCK_MANAGER',
          actorId: 'usr-sm-1',
          actorName: 'Nimal Perera',
          actorRole: 'STOCK_MANAGER',
          entityType: 'GRN',
          entityId: 'grn-act-1',
          oldValue: { status: 'PENDING_STOCK_MANAGER_APPROVAL' },
          newValue: { status: 'SUBMITTED' },
          remark: 'All 10 boxes verified physically.',
          createdAt: '2026-12-24T11:30:00.000Z',
          actor: {
            id: 'usr-sm-1',
            fullName: 'Nimal Perera',
            displayName: 'Nimal SM',
            email: 'nimal@dns.lk',
          },
        },
        {
          id: 'act-1',
          grnId: 'grn-act-1',
          actionType: 'GRN_CREATED',
          actorId: 'usr-sk-1',
          actorName: 'Amal Silva',
          actorRole: 'STOCK_KEEPER',
          entityType: 'GRN',
          entityId: 'grn-act-1',
          oldValue: null,
          newValue: { status: 'PENDING_STOCK_MANAGER_APPROVAL', poNumber: 'PO-2026-0010' },
          remark: 'Initial intake created from PO.',
          createdAt: '2026-12-24T09:00:00.000Z',
          actor: {
            id: 'usr-sk-1',
            fullName: 'Amal Silva',
            displayName: 'Amal SK',
            email: 'amal@dns.lk',
          },
        },
      ]);

      render(
        <QueryClientProvider client={makeQueryClient()}>
          <MemoryRouter initialEntries={['/inventory/grn/grn-act-1']}>
            <Routes>
              <Route path="/inventory/grn/:id" element={<GRNDetailPage />} />
            </Routes>
          </MemoryRouter>
        </QueryClientProvider>,
      );

      await waitFor(() => {
        expect(screen.getByText(/GRN Number: GRN-2026-0101/i)).toBeInTheDocument();
      });

      const activityTab = screen.getByRole('button', { name: /Activity Timeline/i });
      fireEvent.click(activityTab);

      await waitFor(() => {
        expect(getActivitySpy).toHaveBeenCalledWith('grn-act-1', expect.anything());
        expect(screen.getByText('GRN Activity Timeline')).toBeInTheDocument();
        expect(screen.getByText('GRN Created')).toBeInTheDocument();
        expect(screen.getByText('Verified by Stock Manager')).toBeInTheDocument();
        expect(screen.getByText('Amal SK')).toBeInTheDocument();
        expect(screen.getByText('Nimal SM')).toBeInTheDocument();
        expect(screen.getByText('All 10 boxes verified physically.')).toBeInTheDocument();
        expect(screen.getAllByText('PO: PO-2026-0010').length).toBeGreaterThan(0);
      });

      // Verify chronological order (GRN Created appears before Verified by Stock Manager)
      const listItems = screen.getAllByRole('listitem');
      expect(listItems).toHaveLength(2);
      expect(listItems[0]).toHaveTextContent('GRN Created');
      expect(listItems[1]).toHaveTextContent('Verified by Stock Manager');
    });

    it('renders empty state when no activity events exist and error+retry state on failure', async () => {
      const grn = buildBackendGrn({ id: 'grn-act-err', grnNumber: 'GRN-2026-0102' });
      vi.spyOn(grnsApi, 'getById').mockResolvedValue(grn);
      const getActivitySpy = vi
        .spyOn(grnsApi, 'getActivity')
        .mockRejectedValueOnce(new Error('Activity endpoint unavailable'))
        .mockResolvedValueOnce([]);

      render(
        <QueryClientProvider client={makeQueryClient()}>
          <MemoryRouter initialEntries={['/inventory/grn/grn-act-err']}>
            <Routes>
              <Route path="/inventory/grn/:id" element={<GRNDetailPage />} />
            </Routes>
          </MemoryRouter>
        </QueryClientProvider>,
      );

      await waitFor(() => {
        expect(screen.getByText(/GRN Number: GRN-2026-0102/i)).toBeInTheDocument();
      });

      fireEvent.click(screen.getByRole('button', { name: /Activity Timeline/i }));

      await waitFor(() => {
        expect(screen.getByRole('alert')).toBeInTheDocument();
      });

      fireEvent.click(screen.getByRole('button', { name: /^Retry$/i }));

      await waitFor(() => {
        expect(screen.getByText(/No activity recorded yet/i)).toBeInTheDocument();
      });
      expect(getActivitySpy).toHaveBeenCalledTimes(2);
    });
  });

  describe('4. Stock Balance Page — All 7 Official Stock Stages (including Sold & Scrap Off)', () => {
    it('renders Sold and Scrap Off columns from backend StockBalance data and exports all 7 stages to CSV', async () => {
      vi.spyOn(categoriesApi, 'listCategories').mockResolvedValue([]);
      vi.spyOn(inventoryApi, 'getStockBalances').mockResolvedValue({
        data: [
          {
            id: 'sb-1',
            productId: 'prod-1',
            sku: 'DNS-SW-001',
            name: 'Industrial Isolator 63A',
            uom: 'PCS',
            costPrice: 4500,
            sellingPrice: 6500,
            brand: 'Schneider',
            category: 'Switchgear',
            categoryId: 'cat-1',
            reorderLevel: 10,
            stages: {
              available: 42,
              reserved: 7,
              dispatch: 5,
              delivered: 9,
              sold: 318,
              damaged: 4,
              scrapOff: 3,
            },
            totalActiveStock: 63,
            updatedAt: '2026-12-25T10:00:00.000Z',
          },
        ],
        meta: { total: 1, page: 1, pageSize: 20, totalPages: 1 },
      });
      vi.spyOn(inventoryApi, 'getStockBalanceSummary').mockResolvedValue({
        totalProducts: 1,
        outOfStockCount: 0,
        lowStockCount: 0,
        stages: {
          available: 42,
          reserved: 7,
          dispatch: 5,
          delivered: 9,
          sold: 318,
          damaged: 4,
          scrapOff: 3,
        },
        totalActiveStock: 63,
        totalValuation: 189000,
      });
      const exportSpy = vi.spyOn(exportUtils, 'exportToCSV').mockImplementation(() => {});

      render(
        <QueryClientProvider client={makeQueryClient()}>
          <MemoryRouter>
            <StockBalancePage />
          </MemoryRouter>
        </QueryClientProvider>,
      );

      await waitFor(() => {
        expect(screen.getAllByText('Industrial Isolator 63A').length).toBeGreaterThan(0);
      });

      // Verify all 7 stage column headers exist in desktop table
      const headers = screen.getAllByRole('columnheader').map((el) => el.textContent?.trim());
      expect(headers).toEqual(
        expect.arrayContaining([
          'Available',
          'Reserved',
          'Dispatched',
          'Delivered',
          'Sold',
          'Damaged',
          'Scrap Off',
        ]),
      );

      // Verify Sold (318) and Scrap Off (3) values render accurately
      expect(screen.getAllByText('318').length).toBeGreaterThan(0);
      expect(screen.getAllByText('3').length).toBeGreaterThan(0);

      // Verify CSV export includes Sold and Scrap Off
      fireEvent.click(screen.getByRole('button', { name: /Export CSV/i }));
      expect(exportSpy).toHaveBeenCalledWith(
        'stock-balance-current-page-export',
        ['SKU', 'Product Name', 'Category', 'Available', 'Reserved', 'Dispatched', 'Delivered', 'Sold', 'Damaged', 'Scrap Off'],
        [['DNS-SW-001', 'Industrial Isolator 63A', 'Switchgear', 42, 7, 5, 9, 318, 4, 3]],
      );
    });
  });
});
