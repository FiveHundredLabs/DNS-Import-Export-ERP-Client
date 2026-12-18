import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { apiGet } from '../api/client';
import { SalesReportTable, salesAmount, salesText } from '../features/reports/sales/SalesReportTable';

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

function renderReport(periodSelector = false) {
  return render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MemoryRouter>
        <SalesReportTable
          title="Sales Summary Report"
          subtitle="Read-only Sales report"
          endpoint="/reports/sales/summary"
          periodSelector={periodSelector}
          columns={[{ ...salesText('Period', 'period'), sortKey: 'period' }, salesAmount('Net revenue', 'netRevenue')]}
        />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe('Sales report shared frontend integration', () => {
  beforeEach(() => vi.clearAllMocks());

  it('loads actual report rows and sends date, search, sort, and page filters to the API', async () => {
    vi.mocked(apiGet).mockResolvedValue({
      rows: [{ id: 'period-1', period: '2026-12', netRevenue: 12000 }],
      total: 26,
      pageSize: 25,
      summary: { netRevenue: 12000 },
    });

    renderReport();
    expect(await screen.findByText('2026-12')).toBeInTheDocument();
    expect(apiGet).toHaveBeenCalledWith(
      expect.stringMatching(/^\/reports\/sales\/summary\?from=\d{4}-\d{2}-\d{2}&to=\d{4}-\d{2}-\d{2}&page=1$/),
      expect.objectContaining({ signal: expect.anything() }),
    );

    fireEvent.change(screen.getByLabelText('Search'), { target: { value: '2026-12' } });
    fireEvent.change(screen.getByLabelText('From'), { target: { value: '2026-12-01' } });
    fireEvent.change(screen.getByLabelText('To'), { target: { value: '2026-12-14' } });
    fireEvent.click(screen.getByRole('button', { name: 'Apply filters' }));
    await waitFor(() => expect(apiGet).toHaveBeenLastCalledWith(
      expect.stringContaining('search=2026-12'),
      expect.objectContaining({ signal: expect.anything() }),
    ));
    expect(await screen.findByText('2026-12')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Period' }));
    await waitFor(() => expect(apiGet).toHaveBeenLastCalledWith(
      expect.stringContaining('sortBy=period&sortOrder=desc'),
      expect.anything(),
    ));
    expect(await screen.findByText('2026-12')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Net revenue' }));
    await waitFor(() => expect(apiGet).toHaveBeenLastCalledWith(
      expect.stringContaining('sortBy=netRevenue'),
      expect.objectContaining({ signal: expect.anything() }),
    ));
    expect(await screen.findByText('2026-12')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Export PDF' }));
    await waitFor(() => expect(apiGet).toHaveBeenLastCalledWith(
      expect.stringMatching(/\/reports\/sales\/summary\/export\?.*from=2026-12-01.*to=2026-12-14.*search=2026-12/),
    ));

    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    await waitFor(() => expect(apiGet).toHaveBeenLastCalledWith(
      expect.stringContaining('page=2'),
      expect.objectContaining({ signal: expect.anything() }),
    ));
  });

  it('shows a clear message when no commission periods are available', async () => {
    vi.mocked(apiGet).mockResolvedValue([]);

    renderReport(true);

    expect(await screen.findByText(/No commission periods are configured yet/i)).toBeInTheDocument();
    expect(apiGet).toHaveBeenCalledWith('/reports/sales/commission-periods', expect.objectContaining({ signal: expect.anything() }));
  });
});
