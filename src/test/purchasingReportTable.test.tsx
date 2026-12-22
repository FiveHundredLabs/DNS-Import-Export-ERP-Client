import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { apiGet } from '../api/client';
import { GRNReportPage } from '../features/reports/purchasing/LivePurchasingReports';

vi.mock('../api/client', () => ({
  apiGet: vi.fn(),
  extractErrorMessage: (error: Error) => error.message,
}));

function renderReport() {
  return render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MemoryRouter><GRNReportPage /></MemoryRouter>
    </QueryClientProvider>,
  );
}

describe('Purchasing report shared frontend integration', () => {
  beforeEach(() => vi.resetAllMocks());

  it('loads and renders the GRN report from its backend endpoint', async () => {
    vi.mocked(apiGet).mockResolvedValue({
      rows: [{ id: 'grn-1', grnNumber: 'GRN-2026-0001', poNumber: 'PO-2026-0001', supplier: 'Sample Supplier', date: '2026-12-14T00:00:00.000Z', status: 'APPROVED', received: 5, accepted: 4, damaged: 1, value: 1000 }],
      total: 1,
      pageSize: 25,
    });

    renderReport();

    expect(await screen.findByText('GRN-2026-0001')).toBeInTheDocument();
    expect(screen.getAllByText('Approved')).toHaveLength(2);
    expect(apiGet).toHaveBeenCalledWith('/reports/purchasing/grns?page=1', expect.objectContaining({ signal: expect.anything() }));
  });

  it('sends date, search, status, sort, and page state to the list API', async () => {
    vi.mocked(apiGet).mockResolvedValue({ rows: [], total: 26, pageSize: 25 });
    renderReport();
    await waitFor(() => expect(apiGet).toHaveBeenCalledWith('/reports/purchasing/grns?page=1', expect.anything()));

    fireEvent.change(screen.getByLabelText('Search'), { target: { value: 'GRN-2026' } });
    fireEvent.change(screen.getByLabelText('Report date from'), { target: { value: '2026-12-01' } });
    fireEvent.change(screen.getByLabelText('Through'), { target: { value: '2026-12-14' } });
    fireEvent.change(screen.getByLabelText('Receipt status'), { target: { value: 'APPROVED' } });
    fireEvent.click(screen.getByRole('button', { name: 'Apply filters' }));

    await waitFor(() => expect(apiGet).toHaveBeenLastCalledWith(
      expect.stringContaining('search=GRN-2026'),
      expect.anything(),
    ));
    expect(apiGet).toHaveBeenLastCalledWith(
      expect.stringContaining('status=APPROVED'),
      expect.anything(),
    );
    fireEvent.click(screen.getByRole('button', { name: 'GRN' }));
    await waitFor(() => expect(apiGet).toHaveBeenLastCalledWith(
      expect.stringContaining('sortBy=grnNumber'),
      expect.anything(),
    ));
    fireEvent.click(await screen.findByRole('button', { name: 'Received date' }));
    await waitFor(() => expect(apiGet).toHaveBeenLastCalledWith(
      expect.stringContaining('sortBy=date&sortOrder=desc'),
      expect.anything(),
    ));
    fireEvent.click(await screen.findByRole('button', { name: /Received date/ }));
    await waitFor(() => expect(apiGet).toHaveBeenLastCalledWith(
      expect.stringContaining('sortBy=date&sortOrder=asc'),
      expect.anything(),
    ));
    fireEvent.click(await screen.findByRole('button', { name: 'Next' }));
    await waitFor(() => expect(apiGet).toHaveBeenLastCalledWith(
      expect.stringContaining('page=2'),
      expect.anything(),
    ));
  });
});
