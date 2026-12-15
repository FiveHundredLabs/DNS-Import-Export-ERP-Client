import { render, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { canAccessRoute } from '../rules/permissions';
import { CollectionReceiptModal } from '../features/payments/components/CollectionReceiptModal';
import { PurchasingReportTable } from '../features/reports/purchasing/PurchasingReportTable';
import { SalesReportTable } from '../features/reports/sales/SalesReportTable';

vi.mock('../api/client', () => ({
  apiGet: vi.fn().mockResolvedValue({ rows: [], total: 0, pageSize: 20 }),
}));

describe('UI and Access Control Fixes', () => {
  it('enforces GRN creation route access strictly for roles with inventory:grn_create', () => {
    expect(canAccessRoute('STOCK_KEEPER', '/inventory/grn/new')).toBe(true);
    expect(canAccessRoute('STOCK_MANAGER', '/inventory/grn/new')).toBe(true);
    expect(canAccessRoute('MANAGER', '/inventory/grn/new')).toBe(true);

    expect(canAccessRoute('DIRECTOR', '/inventory/grn/new')).toBe(false);
    expect(canAccessRoute('SALES_MANAGER', '/inventory/grn/new')).toBe(false);
    expect(canAccessRoute('FINANCE_MANAGER', '/inventory/grn/new')).toBe(false);
    expect(canAccessRoute('PURCHASING_MANAGER', '/inventory/grn/new')).toBe(false);
    expect(canAccessRoute('PURCHASING_OFFICER', '/inventory/grn/new')).toBe(false);

    expect(canAccessRoute('DIRECTOR', '/inventory/grn/grn-1/edit')).toBe(false);
    expect(canAccessRoute('STOCK_KEEPER', '/inventory/grn/grn-1/edit')).toBe(true);
  });

  it('portals CollectionReceiptModal directly into document.body with full-viewport fixed inset-0 overlay', () => {
    const { container } = render(
      <div className="space-y-6">
        <CollectionReceiptModal
          open
          onClose={vi.fn()}
          receipt={{
            receiptNumber: 'PAY-20261216-00001',
            collectionDate: '2026-12-16T00:00:00Z',
            customerName: 'Aadhya Ele',
            collectorName: 'Aruna',
            totalAmount: 1746,
            remainingBalance: 0,
            lines: [
              {
                invoiceNumber: 'INV-1',
                amount: 1746,
                paymentMethod: 'CASH',
                reference: 'PAY-20261216-00001',
              },
            ],
          }}
        />
      </div>,
    );

    // Must not render inside the space-y-6 wrapper
    expect(container.querySelector('.fixed.inset-0')).toBeNull();
    // Must be portaled directly under document.body
    expect(document.body.querySelector(':scope > .fixed.inset-0')).not.toBeNull();
    expect(screen.getByText('Collection Receipt')).toBeTruthy();
  });

  it('renders Back links with left-arrow icons on Purchasing and Sales/Inventory report detail pages', () => {
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });

    const { unmount } = render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter>
          <PurchasingReportTable
            title="Purchase by Item Summary"
            subtitle="Summary"
            endpoint="/reports/purchasing/by-item"
            columns={[{ label: 'SKU', value: () => 'SKU-1' }]}
            rowKey={() => '1'}
            searchLabel="Product"
            dateLabel="Receipt date"
            countLabel="rows"
          />
        </MemoryRouter>
      </QueryClientProvider>,
    );

    const purchasingBack = screen.getByRole('link', { name: /Back to Purchasing Reports/i });
    expect(purchasingBack.querySelector('svg')).not.toBeNull();
    unmount();

    render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter>
          <SalesReportTable
            title="Sales Summary"
            subtitle="Summary"
            endpoint="/reports/sales/summary"
            backPath="/reports/sales"
            columns={[{ label: 'Order', value: () => 'ORD-1' }]}
          />
        </MemoryRouter>
      </QueryClientProvider>,
    );

    const salesBack = screen.getByRole('link', { name: /Back to Reports/i });
    expect(salesBack.querySelector('svg')).not.toBeNull();
  });
});
