import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, within } from '@testing-library/react';
import React from 'react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { GRNService } from '../services/GRNService';
import { PrintableGRN } from '../features/inventory/PrintableGRN';
import { GRNDetailPage } from '../features/inventory/GRNDetailPage';
import { PurchasingGRNDetailPage } from '../features/purchasing/PurchasingGRNDetailPage';
import { GRN } from '../types/inventory';
import { grnsApi } from '../api/grns/grns.api';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { pdfService } from '../services/PdfService';

const renderWithQueryClient = (node: React.ReactNode) => render(
  <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
    {node}
  </QueryClientProvider>,
);

vi.mock('../hooks/useAuth', () => ({
  useAuth: () => ({
    user: { id: 'usr-stock-01', name: 'Nimal Perera', role: 'STOCK_KEEPER' },
    currentUser: { id: 'usr-stock-01', name: 'Nimal Perera', role: 'STOCK_KEEPER' },
    role: 'STOCK_KEEPER',
    hasPermission: () => true,
  }),
}));

const mockGRNRecord: GRN = {
  id: 'GRN-2026-TEST01',
  grnNumber: 'GRN-2026-TEST01',
  sourceType: 'PO',
  purchaseOrderId: 'PO-2026-001',
  purchaseOrderNumber: 'PO-2026-001',
  supplierId: 'sup-01',
  supplierName: 'Schneider Electric Lanka (Pvt) Ltd',
  warehouseId: 'WH-MAIN',
  status: 'APPROVED',
  totalValue: 75000,
  receivedById: 'Nimal Perera',
  notes: JSON.stringify({
    remarks: 'Intake checked',
    expensesBreakdown: {
      freightAmount: 1200,
      portDutyAmount: 500,
      localTransportAmount: 250,
      otherChargesAmount: 300,
      customExpenses: [{ category: 'Cargo Insurance', description: 'Transit cover', amount: 300 }],
    },
  }),
  costing: { freightCharges: 1200, otherLandingCosts: 1050 },
    approvedById: 'usr-stock-manager',
    approvedByName: 'Sunil Weerasinghe',
    approvedAt: '2026-12-10T10:00:00.000Z',
  items: [
    {
      productId: 'prod-01',
      productNameSnapshot: 'Schneider Acti9 32A MCB',
      skuSnapshot: 'DNS-MCB-32A-2P',
      expectedQuantity: 20,
      receivedQuantity: 20,
      damagedQuantity: 0,
      unitCostSnapshot: 3750,
      lineValue: 75000,
      uom: 'PCS',
    },
  ],
};

const mockGRNRepo: any = {
  getById: vi.fn(async (id: string) => mockGRNRecord),
  save: vi.fn(async (grn: GRN) => grn),
  getAll: vi.fn(async () => [mockGRNRecord]),
};

const mockInvRepo: any = {
  getBalance: vi.fn(async () => null),
  saveBalance: vi.fn(async () => {}),
  addMovement: vi.fn(async () => {}),
};

const mockGrnServiceInstance = {
  getGRNById: vi.fn(async (id: string) => mockGRNRecord),
  submitGRN: vi.fn(async (grn: any) => grn),
  createGRN: vi.fn(async (grn: any) => grn),
  approveGRN: vi.fn(async () => {}),
  rejectGRN: vi.fn(async () => {}),
};

vi.mock('../hooks/useGRN', () => ({
  useGRN: () => ({
    grnService: mockGrnServiceInstance,
  }),
}));

beforeEach(() => {
  vi.spyOn(grnsApi, 'getById').mockResolvedValue(mockGRNRecord);
});

describe('Batch 1 — BR-01 & BR-02 GRN PO Enforcement and Official Printing', () => {
  it('enforces BR-01: rejects GRN creation when no Purchase Order is linked', async () => {
    const service = new GRNService(mockGRNRepo, mockInvRepo);

    const unlinkedGRN: any = {
      id: 'GRN-INVALID',
      grnNumber: 'GRN-INVALID',
      items: [
        {
          productId: 'prod-01',
          receivedQuantity: 10,
          damagedQuantity: 0,
        },
      ],
    };

    await expect(service.createGRN(unlinkedGRN)).rejects.toThrow(
      /BR-01 Violation: GRN must originate from an approved Purchase Order/
    );

    await expect(service.submitGRN(unlinkedGRN)).rejects.toThrow(
      /BR-01 Violation: GRN must originate from an approved Purchase Order/
    );
  });

  it('allows GRN creation and submission when an approved Purchase Order is linked', async () => {
    const service = new GRNService(mockGRNRepo, mockInvRepo);

    const linkedGRN: any = {
      id: 'GRN-VALID-01',
      grnNumber: 'GRN-VALID-01',
      purchaseOrderId: 'PO-2026-001',
      purchaseOrderNumber: 'PO-2026-001',
      items: [
        {
          productId: 'prod-01',
          receivedQuantity: 10,
          damagedQuantity: 0,
        },
      ],
    };

    const created = await service.createGRN(linkedGRN);
    expect(created.status).toBe('DRAFT');

    await service.submitGRN(linkedGRN);
    expect(linkedGRN.status).toBe('SUBMITTED');
  });

  it('renders PrintableGRN component with certified document metadata and line items (BR-02)', () => {
    const { container } = render(
      <PrintableGRN
        grn={mockGRNRecord}
        open={true}
        onOpenChange={() => {}}
      />
    );

    expect(screen.getByText('GRN document preview')).toBeTruthy();
    expect(screen.getAllByText('DNS IMPORT & EXPORT (PVT) LTD.').length).toBeGreaterThan(0);
    const preview = within(document.querySelector('[aria-label="GRN print preview"]')!);
    expect(preview.getAllByText('GRN-2026-TEST01').length).toBeGreaterThan(0);
    expect(preview.getByText('PO-2026-001')).toBeTruthy();
    expect(preview.getByText('Schneider Electric Lanka (Pvt) Ltd')).toBeTruthy();
    expect(preview.getByText('Schneider Acti9 32A MCB')).toBeTruthy();
    expect(preview.queryByText('Received and recorded by')).toBeNull();
    expect(preview.queryByText('Stock Manager approval')).toBeNull();
    expect(preview.queryByText('Sunil Weerasinghe')).toBeNull();
    expect(preview.getByText('Landed Cost Expenses')).toBeTruthy();
    expect(preview.getByText('Cargo Insurance — Transit cover')).toBeTruthy();
    expect(preview.getByText('Freight / Shipping')).toBeTruthy();
    expect(preview.getByText('Port & Duty')).toBeTruthy();
    expect(preview.getByText('Local Transport')).toBeTruthy();
    expect(preview.queryByText(/Stock Manager approved ·/i)).toBeNull();
  });

  it('includes each persisted costing expense in the GRN PDF HTML', () => {
    const html = pdfService.generateGrnHtml(mockGRNRecord);

    expect(html).toContain('Landed Cost Expenses');
    expect(html).toContain('Freight / Shipping');
    expect(html).toContain('Port &amp; Duty');
    expect(html).toContain('Local Transport');
    expect(html).toContain('Cargo Insurance');
    expect(html).toContain('Transit cover');
    expect(html).toContain('LKR 1,200.00');
    expect(html).toContain('LKR 500.00');
    expect(html).toContain('LKR 250.00');
    expect(html).toContain('LKR 300.00');
  });

  it('renders Print GRN (A4) action button in GRNDetailPage', async () => {
    renderWithQueryClient(
      <MemoryRouter initialEntries={['/inventory/grn/GRN-2026-TEST01']}>
        <Routes>
          <Route path="/inventory/grn/:id" element={<GRNDetailPage />} />
        </Routes>
      </MemoryRouter>
    );

    const printButton = await screen.findByRole('button', { name: /Print (?:Approved )?GRN \(A4\)/i });
    expect(printButton).toBeTruthy();
    expect(await screen.findByText('Landed Cost Expenses')).toBeTruthy();
    expect(screen.getByText('Cargo Insurance — Transit cover')).toBeTruthy();
  });

  it('shows backend landed cost and saved minimum floor price on the responsive product card', async () => {
    const grnProductId = 'grn-product-priced-01';
    const pricedGrn: GRN = {
      ...mockGRNRecord,
      id: 'GRN-2026-PRICED01',
      grnNumber: 'GRN-2026-PRICED01',
      status: 'PRICED',
      backendManaged: true,
      items: Array.from({ length: 25 }, (_, index) => ({
        ...mockGRNRecord.items[0],
        id: index === 0 ? grnProductId : `grn-product-priced-${String(index + 1).padStart(2, '0')}`,
        productId: `prod-${String(index + 1).padStart(2, '0')}`,
        productNameSnapshot: index === 0 ? 'Priced GRN Product' : `GRN Product ${index + 1}`,
        skuSnapshot: `SKU-${String(index + 1).padStart(3, '0')}`,
        ...(index === 0 ? {
          landedUnitCost: 2345.67,
          minFloorPricePercentage: 12.5,
          minimumSellingPrice: 2640.01,
        } : {}),
      })),
    };
    vi.spyOn(grnsApi, 'getById').mockResolvedValue(pricedGrn);
    vi.spyOn(grnsApi, 'getCosting').mockResolvedValue({
      grnId: pricedGrn.id,
      grnNumber: pricedGrn.grnNumber,
      status: pricedGrn.status,
      costing: null,
      calculation: { totalGoodStockValue: 46913.4, totalDamagedStockValue: 0 },
      breakdown: [{
        grnProductId,
        productId: 'prod-01',
        acceptedQuantity: 20,
        damagedQuantity: 0,
        totalReceivedQuantity: 20,
        baseUnitCost: 2000,
        baseSubtotal: 40000,
        apportionedAdditionalCost: 691.34,
        landedUnitCost: 2345.67,
        goodLandedTotalCost: 46913.4,
        damagedLandedTotalCost: 0,
        landedTotalCost: 46913.4,
      }],
    });

    renderWithQueryClient(
      <MemoryRouter initialEntries={[`/inventory/grn/${pricedGrn.id}`]}>
        <Routes>
          <Route path="/inventory/grn/:id" element={<GRNDetailPage />} />
        </Routes>
      </MemoryRouter>
    );

    expect(await screen.findAllByText(/Final landed cost \/ unit/i)).toHaveLength(25);
    expect(screen.getByText(/2,345\.67/)).toBeTruthy();
    expect(screen.getByText('12.5%')).toBeTruthy();
    // The persisted backend amount is displayed as received; the page does not recalculate it.
    expect(screen.getByText(/2,640\.01/)).toBeTruthy();
    expect(screen.getAllByRole('button', { name: /View receipt details/i })).toHaveLength(25);
    expect(screen.queryByRole('table', { name: /Physical Intake Verification/i })).toBeNull();
  });

  it('renders Print GRN (A4) action button in PurchasingGRNDetailPage', async () => {
    renderWithQueryClient(
      <MemoryRouter initialEntries={['/purchasing/grn/GRN-2026-TEST01']}>
        <Routes>
          <Route path="/purchasing/grn/:id" element={<PurchasingGRNDetailPage />} />
        </Routes>
      </MemoryRouter>
    );

    const printButton = await screen.findByRole('button', { name: /Print (?:Approved )?GRN \(A4\)/i });
    expect(printButton).toBeTruthy();
  });

  it('redirects back to /purchasing/grn from PurchasingGRNDetailPage back button', async () => {
    let currentPath = '';
    function LocationWatcher() {
      const location = useLocation();
      currentPath = location.pathname;
      return null;
    }

    renderWithQueryClient(
      <MemoryRouter initialEntries={['/purchasing/grn/GRN-2026-TEST01']}>
        <LocationWatcher />
        <Routes>
          <Route path="/purchasing/grn/:id" element={<PurchasingGRNDetailPage />} />
          <Route path="/purchasing/grn" element={<div>Purchasing GRN Registry</div>} />
          <Route path="/inventory/grn" element={<div>Inventory GRN Registry</div>} />
        </Routes>
      </MemoryRouter>
    );

    const backButton = await screen.findByRole('button', { name: /Back to Goods Received Notes/i });
    expect(backButton).toBeTruthy();
    fireEvent.click(backButton);
    expect(currentPath).toBe('/purchasing/grn');
  });

  it('redirects back to /inventory/grn from GRNDetailPage back button when under /inventory/grn', async () => {
    let currentPath = '';
    function LocationWatcher() {
      const location = useLocation();
      currentPath = location.pathname;
      return null;
    }

    renderWithQueryClient(
      <MemoryRouter initialEntries={['/inventory/grn/GRN-2026-TEST01']}>
        <LocationWatcher />
        <Routes>
          <Route path="/inventory/grn/:id" element={<GRNDetailPage />} />
          <Route path="/purchasing/grn" element={<div>Purchasing GRN Registry</div>} />
          <Route path="/inventory/grn" element={<div>Inventory GRN Registry</div>} />
        </Routes>
      </MemoryRouter>
    );

    const backButton = await screen.findByRole('button', { name: /Back to Inward GRN Registry/i });
    expect(backButton).toBeTruthy();
    fireEvent.click(backButton);
    expect(currentPath).toBe('/inventory/grn');
  });
});
