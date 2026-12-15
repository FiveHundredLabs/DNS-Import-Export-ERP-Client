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
    expect(preview.getByText('Received and recorded by')).toBeTruthy();
    expect(preview.getByText('Stock Manager approval')).toBeTruthy();
    expect(preview.getByText('Landed Cost Expenses')).toBeTruthy();
    expect(preview.getByText('Cargo Insurance — Transit cover')).toBeTruthy();
    expect(preview.getByText('Freight / Shipping')).toBeTruthy();
    expect(preview.getByText('Port & Duty')).toBeTruthy();
    expect(preview.getByText('Local Transport')).toBeTruthy();
    expect(preview.getByText(/Stock Manager approved ·/i)).toBeTruthy();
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
