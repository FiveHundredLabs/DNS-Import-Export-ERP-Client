import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { apiGet } from '../api/client';
import { StockAgingReportPage, FastMovingStockReportPage } from '../features/reports/inventory/InventoryLiveReports';
import { InventoryAnalyticsTab } from '../features/reports/InventoryAnalyticsTab';

vi.mock('../api/client', () => ({
  apiGet: vi.fn(),
  extractErrorMessage: (error: Error) => error.message,
}));
vi.mock('../services/documentExport', async importOriginal => {
  const actual = await importOriginal<typeof import('../services/documentExport')>();
  return {
    ...actual,
    exportDocument: vi.fn(async (load: () => Promise<unknown>) => load()),
  };
});

function renderReport(page: ReactNode) {
  return render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MemoryRouter>{page}</MemoryRouter>
    </QueryClientProvider>,
  );
}

const emptyInventoryReport = {
  rows: [], total: 0, pageSize: 25, summary: {},
};

describe('Inventory report frontend integration', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(apiGet).mockResolvedValue(emptyInventoryReport);
  });

  it('applies aging filters and sends the same selection to the Excel export endpoint', async () => {
    vi.mocked(apiGet).mockResolvedValue({
      rows: [{ id: 'batch:one', sku: 'SKU-01', product: 'Sample unit', batchNumber: 'BAT-01', ageBucket: '181+ days', inHouseQuantity: 4 }],
      total: 1,
      pageSize: 25,
      summary: { age181Plus: 4, unassignedLegacyQuantity: 0 },
      note: 'Legacy stock has no reliable receipt date.',
    });

    renderReport(<StockAgingReportPage />);

    expect(await screen.findByText('BAT-01')).toBeInTheDocument();
    expect(screen.getByText(/Legacy stock has no reliable receipt date/)).toBeInTheDocument();
    expect(apiGet).toHaveBeenCalledWith(
      '/reports/inventory/aging?page=1',
      expect.objectContaining({ signal: expect.anything() }),
    );

    fireEvent.change(screen.getByLabelText('Receipt age'), { target: { value: '181+ days' } });
    fireEvent.click(screen.getByRole('button', { name: 'Apply filters' }));
    await waitFor(() => expect(vi.mocked(apiGet).mock.calls.some(([url]) => {
      const parsed = new URL(url, 'http://localhost');
      return parsed.pathname === '/reports/inventory/aging' && parsed.searchParams.get('ageBucket') === '181+ days';
    })).toBe(true));
    const listingCall = [...vi.mocked(apiGet).mock.calls].reverse().find(([url]) => {
      const parsed = new URL(url, 'http://localhost');
      return parsed.pathname === '/reports/inventory/aging' && parsed.searchParams.has('ageBucket');
    });
    const listingUrl = new URL(listingCall?.[0] ?? '', 'http://localhost');
    expect(listingUrl.searchParams.get('ageBucket')).toBe('181+ days');

    await waitFor(() => expect(screen.getByRole('button', { name: 'Export Excel' })).toBeEnabled());
    fireEvent.click(screen.getByRole('button', { name: 'Export Excel' }));
    await waitFor(() => expect(vi.mocked(apiGet).mock.calls.some(([url]) =>
      new URL(url, 'http://localhost').pathname === '/reports/inventory/aging/export')).toBe(true));
    const exportCall = [...vi.mocked(apiGet).mock.calls].reverse().find(([url]) =>
      new URL(url, 'http://localhost').pathname === '/reports/inventory/aging/export');
    const exportUrl = new URL(exportCall?.[0] ?? '', 'http://localhost');
    expect(exportUrl.searchParams.get('ageBucket')).toBe(listingUrl.searchParams.get('ageBucket'));
  });

  it('uses the fast-moving inventory endpoint and surfaces the UOM filter', async () => {
    renderReport(<FastMovingStockReportPage />);
    expect(await screen.findByText(/Ranks products with positive recorded net unit sales/)).toBeInTheDocument();
    expect(screen.getByLabelText('Unit of measure')).toBeInTheDocument();
    expect(apiGet).toHaveBeenCalledWith(
      expect.stringMatching(/^\/reports\/inventory\/fast-moving\?from=.*&to=.*&page=1$/),
      expect.objectContaining({ signal: expect.anything() }),
    );
  });

  it('shows current StockBalance totals in the executive Inventory tab', async () => {
    vi.mocked(apiGet).mockResolvedValue({
      rows: [], total: 0, pageSize: 25, asOf: '2026-12-14T08:00:00.000Z',
      summary: { productCount: 2, available: 5, reserved: 1, dispatch: 0, delivered: 0, sold: 3, damaged: 1, scrapOff: 0, lowStockCount: 1, outOfStockCount: 0 },
    });

    renderReport(<InventoryAnalyticsTab />);
    expect(await screen.findByText('Inventory Overview')).toBeInTheDocument();
    await waitFor(() => expect(apiGet).toHaveBeenCalledWith(
      '/reports/inventory/stock-summary?page=1', expect.objectContaining({ signal: expect.anything() }),
    ));
    expect(await screen.findByText('Available')).toBeInTheDocument();
    expect(screen.getByText('5')).toBeInTheDocument();
    expect(apiGet).toHaveBeenCalledWith('/reports/inventory/stock-summary?page=1', expect.objectContaining({ signal: expect.anything() }));
  });
});
