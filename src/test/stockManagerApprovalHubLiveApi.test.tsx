import { describe, it, expect, vi, beforeEach } from 'vitest';
import '@testing-library/jest-dom';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { StockManagerApprovalHub } from '../features/inventory/components/StockManagerApprovalHub';
import { DayEndPOSReportPage } from '../features/pos/DayEndPOSReport';
import { posDayEndDocument } from '../features/pos/posExportDocuments';
import { grnsApi } from '../api/grns/grns.api';
import { deliveryNotesApi } from '../api/delivery-notes/delivery-notes.api';
import * as apiClient from '../api/client';
import { ROLE_ACCESS, ROLE_PERMISSIONS, canAccessRoute } from '../rules/permissions';
import type { GRN } from '../types/inventory';
import type { DeliveryNoteApi } from '../api/delivery-notes/delivery-notes.types';

vi.mock('../hooks/useAuth', () => ({
  useAuth: () => ({
    role: 'DIRECTOR',
    user: { id: 'usr-dir-1', name: 'Executive Director', role: 'DIRECTOR' },
    currentUser: { id: 'usr-dir-1', name: 'Executive Director', role: 'DIRECTOR' },
    hasPermission: () => true,
    canAccessRoute: () => true,
  }),
}));

function renderWithQuery(ui: React.ReactElement, initialEntries: string[] = ['/inventory/approvals']) {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
    },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={initialEntries}>{ui}</MemoryRouter>
    </QueryClientProvider>
  );
}

describe('Live Backend Integration: StockManagerApprovalHub, DayEndPOSReport & Executive RBAC', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  const sampleGrns: GRN[] = [
    {
      id: 'grn-live-1',
      grnNumber: 'GRN-20261226-00010',
      supplierId: 'sup-1',
      supplierName: 'Live Electrical Suppliers Ltd',
      purchaseOrderId: 'po-1',
      purchaseOrderNumber: 'PO-20261220-00001',
      warehouseId: 'WH-MAIN',
      status: 'PENDING_STOCK_MANAGER_APPROVAL',
      totalValue: 450000,
      receivedDate: '2026-12-26T08:00:00.000Z',
      receivedById: 'usr-sk-1',
      receivedByName: 'Amal Keeper',
      items: [
        {
          productId: 'p-1',
          productNameSnapshot: 'MCB 32A',
          skuSnapshot: 'DNS-MCB-32',
          expectedQuantity: 10,
          receivedQuantity: 10,
          damagedQuantity: 1,
          unitCostSnapshot: 45000,
          lineValue: 405000,
        },
      ],
    },
    {
      id: 'grn-live-2',
      grnNumber: 'GRN-20261226-00011',
      supplierId: 'sup-2',
      supplierName: 'Ceylon Cables Corp',
      purchaseOrderId: 'po-2',
      purchaseOrderNumber: 'PO-20261220-00002',
      warehouseId: 'WH-MAIN',
      status: 'SUBMITTED',
      totalValue: 300000,
      receivedDate: '2026-12-25T08:00:00.000Z',
      updatedAt: '2026-12-26T09:00:00.000Z',
      receivedById: 'usr-sk-1',
      receivedByName: 'Amal Keeper',
      verifiedById: 'usr-sm-1',
      verifiedByName: 'Bandara StockMgr',
      items: [
        {
          productId: 'p-2',
          productNameSnapshot: 'Armoured Cable',
          skuSnapshot: 'DNS-CAB-01',
          expectedQuantity: 5,
          receivedQuantity: 5,
          damagedQuantity: 0,
          unitCostSnapshot: 60000,
          lineValue: 300000,
        },
      ],
    },
  ];

  const sampleRejectionDns: DeliveryNoteApi[] = [
    {
      id: 'dn-live-1',
      deliveryNoteNumber: 'DN-20261226-00044',
      orderId: 'ord-1',
      status: 'REJECTION_PENDING_APPROVAL',
      deliveryPerson: 'Ruwan Driver',
      vehicleNumber: 'WP-CAB-7788',
      deliveryAddress: 'Colombo 07',
      createdBy: 'usr-sk-1',
      createdAt: '2026-12-26T07:00:00.000Z',
      updatedAt: '2026-12-26T09:30:00.000Z',
      order: {
        id: 'ord-1',
        orderNumber: 'ORD-20261225-00012',
        status: 'DISPATCHED',
        customer: {
          id: 'cust-1',
          customerCode: 'CUST-044',
          companyName: 'Lanka Hardware Distributors',
        },
      },
      unitCounts: { total: 10, dispatched: 0, delivered: 8, rejected: 2 },
    },
    {
      id: 'dn-live-2',
      deliveryNoteNumber: 'DN-20261225-00039',
      orderId: 'ord-2',
      status: 'REJECTION_APPROVED',
      deliveryPerson: 'Sunil Driver',
      vehicleNumber: 'WP-KH-1122',
      deliveryAddress: 'Kandy',
      createdBy: 'usr-sk-1',
      createdAt: '2026-12-25T07:00:00.000Z',
      updatedAt: '2026-12-25T15:00:00.000Z',
      rejectionReviewedBy: 'usr-sm-sales',
      rejectionReviewedAt: '2026-12-25T15:00:00.000Z',
      rejectionReviewRemarks: 'Verified damaged cartons on return',
      rejectionReviewer: { id: 'usr-sm-sales', fullName: 'Pradeep SalesMgr', email: 'sales@dns.lk' },
      order: {
        id: 'ord-2',
        orderNumber: 'ORD-20261224-00009',
        status: 'PARTIALLY_DELIVERED',
        customer: {
          id: 'cust-2',
          customerCode: 'CUST-039',
          companyName: 'Kandy Power Mart',
        },
      },
      unitCounts: { total: 6, dispatched: 0, delivered: 4, rejected: 2 },
    },
  ];

  it('fetches real GRNs and Delivery Notes via backend APIs on all tabs without mock repositories', async () => {
    const grnSpy = vi.spyOn(grnsApi, 'list').mockResolvedValue({
      data: sampleGrns,
      meta: { total: 2, page: 1, pageSize: 100, totalPages: 1 },
    });
    const dnSpy = vi.spyOn(deliveryNotesApi, 'list').mockResolvedValue({
      data: sampleRejectionDns,
      meta: { total: 2, page: 1, limit: 100, totalPages: 1 },
    });

    renderWithQuery(<StockManagerApprovalHub />);

    await waitFor(() => {
      expect(screen.getByText('GRN-20261226-00010')).toBeInTheDocument();
      expect(screen.getByText('GRN-20261226-00011')).toBeInTheDocument();
    });

    expect(grnSpy).toHaveBeenCalledWith({ limit: 100 }, expect.anything());
    expect(dnSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        statuses: expect.stringContaining('REJECTION_PENDING_APPROVAL'),
        limit: 100,
      }),
      expect.anything(),
    );

    // Switch to Delivery Note Customer Rejections tab
    fireEvent.click(screen.getByRole('button', { name: /Delivery Note Customer Rejections/i }));

    await waitFor(() => {
      expect(screen.getByText('DN-20261226-00044')).toBeInTheDocument();
      expect(screen.getByText('Lanka Hardware Distributors')).toBeInTheDocument();
      expect(screen.getByText('Ruwan Driver (WP-CAB-7788)')).toBeInTheDocument();
    });
    // Ensure old hardcoded mock fallback driver is completely gone
    expect(screen.queryByText(/Samantha Perera/i)).not.toBeInTheDocument();

    // Switch to Verification Audit Log & History tab
    fireEvent.click(screen.getByRole('button', { name: /Verification Audit Log & History/i }));

    await waitFor(() => {
      expect(screen.getByText('GRN GRN-20261226-00011')).toBeInTheDocument();
      expect(screen.getByText(/Bandara StockMgr/)).toBeInTheDocument();
      expect(screen.getByText('Delivery Note DN-20261225-00039')).toBeInTheDocument();
      expect(screen.getByText(/Pradeep SalesMgr/)).toBeInTheDocument();
      expect(screen.getByText(/Verified damaged cartons on return/)).toBeInTheDocument();
    });
  });

  it('displays an error and retry action when backend GRN query fails instead of falling back to mock data', async () => {
    vi.spyOn(grnsApi, 'list').mockRejectedValue(new Error('Database unavailable'));
    vi.spyOn(deliveryNotesApi, 'list').mockResolvedValue({
      data: [],
      meta: { total: 0, page: 1, limit: 100, totalPages: 1 },
    });

    renderWithQuery(<StockManagerApprovalHub />);

    await waitFor(() => {
      expect(screen.getByText('Unable to load GRN approval queues')).toBeInTheDocument();
      expect(screen.getByRole('button', { name: /Retry/i })).toBeInTheDocument();
    });
    // Mock GRN IDs must never appear
    expect(screen.queryByText('GRN-2025-007')).not.toBeInTheDocument();
  });

  it('loads DayEndPOSReportPage from live backend API and removes POS demo data label from PDF export', async () => {
    const liveSummary = {
      date: '2026-12-26',
      totalTransactions: 3,
      grossSales: 75000,
      totalDiscounts: 5000,
      netSales: 70000,
      cashSales: 50000,
      cardSales: 20000,
      bankTransferSales: 0,
      chequeSales: 0,
      refundTotals: 0,
      voidTotals: 0,
      openingCashTotal: 10000,
      cashInTotal: 0,
      cashOutTotal: 0,
      cashRefundsTotal: 0,
      cashHandoversTotal: 0,
      expectedClosingCash: 60000,
      actualClosingCash: 60000,
      cashDiscrepancy: 0,
      terminalSummaries: [
        {
          terminalId: 't-1',
          terminalCode: 'SHW-T1',
          terminalName: 'Showroom Counter 1',
          transactionCount: 3,
          totalSales: 70000,
          cashSales: 50000,
          expectedCash: 60000,
          actualCash: 60000,
          difference: 0,
        },
      ],
      cashierSummaries: [
        {
          cashierId: 'c-1',
          cashierName: 'Nimal Cashier',
          shiftsCount: 1,
          transactionsCount: 3,
          totalSales: 70000,
          cashDifference: 0,
        },
      ],
    };
    const apiSpy = vi.spyOn(apiClient, 'apiGet').mockResolvedValue(liveSummary);

    renderWithQuery(<DayEndPOSReportPage />, ['/reports/sales/pos-day-end']);

    await waitFor(() => {
      expect(screen.getByText('SHW-T1')).toBeInTheDocument();
      expect(screen.getByText('Showroom Counter 1')).toBeInTheDocument();
      expect(screen.getByText('Nimal Cashier')).toBeInTheDocument();
    });
    expect(apiSpy).toHaveBeenCalledWith(
      expect.stringMatching(/^\/reports\/sales\/pos-day-end\?date=\d{4}-\d{2}-\d{2}$/),
      expect.anything(),
    );

    const exportDoc = posDayEndDocument(liveSummary);
    expect(JSON.stringify(exportDoc.details)).toContain('Live PostgreSQL POS Ledger');
    expect(JSON.stringify(exportDoc.details)).not.toContain('POS demo data');
  });

  it('grants DIRECTOR and MANAGER full executive permissions parity across Finance, Inventory, Purchasing, and Audit', () => {
    expect(ROLE_ACCESS.auditLogs).toEqual(expect.arrayContaining(['DIRECTOR', 'MANAGER']));
    for (const role of ['DIRECTOR', 'MANAGER'] as const) {
      expect(canAccessRoute(role, '/finance/receipts/new')).toBe(true);
      expect(canAccessRoute(role, '/inventory/approvals')).toBe(true);
      expect(canAccessRoute(role, '/approvals/audit-logs')).toBe(true);
      expect(ROLE_PERMISSIONS[role]).toEqual(
        expect.arrayContaining([
          'invoices:create',
          'invoices:update',
          'invoices:issue',
          'inventory:grn_create',
          'inventory:grn_approve',
          'inventory:damaged_recover',
          'finance:reports',
          'finance:voucher_approve',
          'purchasing:po_approve',
          'audit:view',
        ]),
      );
    }
  });
});
