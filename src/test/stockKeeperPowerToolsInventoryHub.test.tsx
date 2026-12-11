import { describe, it, expect, vi, beforeEach } from 'vitest';
import '@testing-library/jest-dom';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { InventoryDashboardPage } from '../features/inventory/InventoryDashboardPage';
import { serialNumberService } from '../services/SerialNumberService';
import { canAccessRoute } from '../rules/permissions';
import { UserRole } from '../types/auth';

const mockUseAuth = vi.fn();
const inventoryHookMocks = vi.hoisted(() => ({
  useStockBalances: vi.fn(),
  useProductInventoryDetails: vi.fn(),
  useAvailableInventoryUnits: vi.fn(),
  useStockMovements: vi.fn(),
}));

vi.mock('../hooks/useAuth', () => ({
  useAuth: () => mockUseAuth(),
}));
vi.mock('../hooks/useGRN', () => ({ useGRN: () => ({ grns: [], loading: false }) }));
vi.mock('../hooks/useProducts', () => ({ useProducts: () => ({ products: [] }) }));
vi.mock('../api/inventory/inventory.hooks', () => inventoryHookMocks);

const stockProducts = [{
  id: 'balance-1',
  productId: 'product-1',
  sku: 'DNS-ANGLE-01',
  name: 'Angle Grinder',
  costPrice: 1200,
  sellingPrice: 1850,
  brand: 'DNS',
  category: 'Power Tools',
  reorderLevel: 2,
  stages: { available: 12, reserved: 3, dispatch: 1, delivered: 2, sold: 10, damaged: 1, scrapOff: 0 },
  totalActiveStock: 18,
  updatedAt: '2026-01-01T00:00:00.000Z',
}];

const productDetails = {
  product: {
    id: 'product-1',
    name: 'Angle Grinder',
    sku: 'DNS-ANGLE-01',
    hasSerialNumber: true,
    discountLevel1: 5,
    discountLevel2: 10,
    discountLevel3: 15,
  },
  batches: [{
    id: 'batch-1',
    batchNumber: 'BATCH-001',
    grnNumber: 'GRN-001',
    availableQuantity: 12,
    landedUnitCost: 1200,
    sellingPrice: 1850,
    status: 'ACTIVE',
    receivedDate: '2026-01-01T00:00:00.000Z',
  }],
};

const availableUnits = {
  data: [{ id: 'unit-1', barcode: 'BC-ANGLE-001', serialNumber: 'SN-ANGLE-001', status: 'AVAILABLE' }],
  meta: { total: 1, page: 1, pageSize: 25, totalPages: 1 },
};

const productActivity = {
  data: [{
    id: 'movement-1',
    productId: 'product-1',
    movementType: 'ADJUSTMENT',
    quantity: 5,
    quantityDelta: 5,
    availableAfter: 17,
    reservedAfter: 3,
    dispatchAfter: 1,
    deliveredAfter: 2,
    soldAfter: 10,
    damagedAfter: 1,
    scrapOffAfter: 0,
    referenceDocumentType: 'STOCK_ADJUSTMENT',
    referenceDocumentId: 'ADJ-2026-000001',
    performedByName: 'Devin Director',
    reason: 'Approved physical count surplus',
    createdAt: '2026-06-15T10:30:00.000Z',
    actor: { id: 'director-1', fullName: 'Devin Director', email: 'director@example.test' },
  }],
  meta: { total: 1, page: 1, pageSize: 20, totalPages: 1 },
};

describe('Inventory dashboard product stock view', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    serialNumberService.resetToDefaults();
    mockUseAuth.mockReturnValue({
      role: 'STOCK_KEEPER' as UserRole,
      user: { id: 'usr-stock-01', name: 'Amal Perera', role: 'STOCK_KEEPER' as UserRole },
      currentUser: { id: 'usr-stock-01', name: 'Amal Perera', role: 'STOCK_KEEPER' as UserRole },
      canAccessRoute: (path: string) => canAccessRoute('STOCK_KEEPER', path),
      hasPermission: () => true,
      isAuthenticated: true,
    });
    inventoryHookMocks.useStockBalances.mockImplementation((params: { page?: number; pageSize?: number }) => ({
      data: {
        data: stockProducts,
        meta: { total: 1, page: params.page ?? 1, pageSize: params.pageSize ?? 10, totalPages: 1 },
      },
      isPending: false,
      isError: false,
      error: null,
      refetch: vi.fn(),
    }));
    inventoryHookMocks.useProductInventoryDetails.mockImplementation((_productId: string, enabled: boolean) => ({
      data: enabled ? productDetails : undefined,
      isPending: false,
      isError: false,
      error: null,
      refetch: vi.fn(),
    }));
    inventoryHookMocks.useAvailableInventoryUnits.mockImplementation((_productId: string, _params: unknown, enabled: boolean) => ({
      data: enabled ? availableUnits : undefined,
      isPending: false,
      isError: false,
      error: null,
      refetch: vi.fn(),
    }));
    inventoryHookMocks.useStockMovements.mockImplementation((params: { productId?: string }, options: { enabled?: boolean }) => ({
      data: options.enabled ? productActivity : undefined,
      isPending: false,
      isError: false,
      error: null,
      refetch: vi.fn(),
      requestedParams: params,
    }));
  });

  it('renders a concise inventory header and warehouse location', async () => {
    render(<MemoryRouter><InventoryDashboardPage /></MemoryRouter>);

    expect(await screen.findByText(/^Inventory$/i)).toBeInTheDocument();
    expect(screen.getByText(/Main warehouse/i)).toBeInTheDocument();
  });

  it('keeps the product table focused on stock-stage quantities', async () => {
    render(<MemoryRouter><InventoryDashboardPage /></MemoryRouter>);

    expect(await screen.findByText('Angle Grinder')).toBeInTheDocument();
    expect(screen.getByRole('columnheader', { name: 'Available' })).toBeInTheDocument();
    expect(screen.getByRole('columnheader', { name: 'Reserved' })).toBeInTheDocument();
    expect(screen.getAllByText('12').length).toBeGreaterThan(0);
    expect(screen.getAllByText('3').length).toBeGreaterThan(0);
    expect(screen.queryByRole('columnheader', { name: /Unit Cost|Line Value|Barcodes|Serials/i })).toBeNull();
  });

  it('opens batches, discount levels, barcodes, and serials from the product row', async () => {
    render(<MemoryRouter><InventoryDashboardPage /></MemoryRouter>);

    fireEvent.click(await screen.findByRole('button', { name: /View details for Angle Grinder/i }));
    expect(await screen.findByText('Available batches')).toBeInTheDocument();
    expect(screen.getByText('BATCH-001')).toBeInTheDocument();
    expect(screen.getByText('Landed unit cost')).toBeInTheDocument();
    expect(screen.getByText('Pricing & discounts')).toBeInTheDocument();
    expect(screen.getByText('5%')).toBeInTheDocument();
    expect(screen.getByText('BC-ANGLE-001')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('tab', { name: /Serial numbers/i }));
    expect(await screen.findByText('SN-ANGLE-001')).toBeInTheDocument();
  });

  it('shows approved stock adjustment activity with resulting stage balances and performer', async () => {
    render(<MemoryRouter><InventoryDashboardPage /></MemoryRouter>);

    fireEvent.click(await screen.findByRole('button', { name: /View details for Angle Grinder/i }));
    fireEvent.click(await screen.findByRole('tab', { name: 'Activity history' }));

    expect(await screen.findByText('Approved physical count surplus')).toBeInTheDocument();
    expect(screen.getByText(/ADJ-2026-000001/)).toBeInTheDocument();
    expect(screen.getByText('+5')).toBeInTheDocument();
    expect(screen.getByText('Available 17')).toBeInTheDocument();
    expect(screen.getAllByText('Devin Director').length).toBeGreaterThan(0);
    expect(inventoryHookMocks.useStockMovements).toHaveBeenLastCalledWith(
      { page: 1, pageSize: 20, productId: 'product-1' },
      { enabled: true },
    );
  });

  it('retains the quarantine and serial registry navigation tabs', async () => {
    render(<MemoryRouter><InventoryDashboardPage /></MemoryRouter>);

    expect(await screen.findByRole('button', { name: /Quarantine Bay/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Serial Registry/i })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Quarantine Bay/i }));
    await waitFor(() => expect(screen.getByText(/Physical Quarantine Bay/i)).toBeInTheDocument());
    fireEvent.click(screen.getByRole('button', { name: /Serial Registry/i }));
    expect(screen.getByText(/Physical Unit Serial Numbers Registry/i)).toBeInTheDocument();
  });
});
