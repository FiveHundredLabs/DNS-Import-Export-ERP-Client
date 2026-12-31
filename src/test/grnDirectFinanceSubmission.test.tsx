import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { GRNDetailPage } from '../features/inventory/GRNDetailPage';
import { grnsApi } from '../api/grns/grns.api';
import { MOCK_GRNS } from '../mock/mockInventory';
import type { UserRole } from '../types/auth';

let mockUser = { id: 'dir-1', name: 'Director User', role: 'DIRECTOR' as UserRole };

vi.mock('../hooks/useAuth', () => ({
  useAuth: () => ({
    user: mockUser,
    currentUser: mockUser,
    role: mockUser.role,
  }),
}));

afterEach(() => {
  vi.restoreAllMocks();
});

function renderGrnDetail(grnId: string) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={[`/inventory/grn/${grnId}`]}>
        <Routes>
          <Route path="/inventory/grn/:id" element={<GRNDetailPage />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe('GRN direct Finance submission for Director, Manager, and Stock Manager', () => {
  it('omits Approve & Forward to Finance and intermediate Stock Manager verification steps for a directly submitted GRN', async () => {
    mockUser = { id: 'dir-1', name: 'Director User', role: 'DIRECTOR' };

    vi.spyOn(grnsApi, 'getById').mockResolvedValue({
      ...MOCK_GRNS[0],
      id: 'grn-direct-1',
      grnNumber: 'GRN-20261231-00001',
      status: 'SUBMITTED',
      receivedById: 'dir-1',
      receivedByName: 'director@example.com',
      verifiedById: 'dir-1',
      verifiedByName: 'director@example.com',
      stockManagerApproval: {
        status: 'APPROVED',
        approvedById: 'dir-1',
        approvedByName: 'director@example.com',
      },
      backendManaged: true,
    });
    vi.spyOn(grnsApi, 'getActivity').mockResolvedValue([]);
    vi.spyOn(grnsApi, 'getUnits').mockResolvedValue({
      data: [],
      meta: { total: 0, page: 1, pageSize: 50, totalPages: 1, damagedCount: 0, goodCount: 0 },
    });

    renderGrnDetail('grn-direct-1');

    await waitFor(() => {
      expect(screen.getByText(/GRN Number: GRN-20261231-00001/i)).toBeInTheDocument();
    });

    // No intermediate Approve & Forward to Finance button or Stock Manager verification step
    expect(screen.queryByRole('button', { name: /Approve & Forward to Finance/i })).not.toBeInTheDocument();
    expect(screen.queryByText(/3\. Stock Manager Physical Verification/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/AWAITING VERIFICATION/i)).not.toBeInTheDocument();

    // Direct Finance flow shown cleanly
    expect(screen.getByText(/Physical Intake & Unit Records/i)).toBeInTheDocument();
    expect(screen.getByText(/SUBMITTED TO FINANCE/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Cost in Finance \(AP\)/i })).toBeInTheDocument();
  });

  it('preserves Stock Manager verification step and Approve & Forward to Finance button for Stock Keeper-created GRNs', async () => {
    mockUser = { id: 'sm-1', name: 'Stock Manager', role: 'STOCK_MANAGER' };

    vi.spyOn(grnsApi, 'getById').mockResolvedValue({
      ...MOCK_GRNS[0],
      id: 'grn-sk-1',
      grnNumber: 'GRN-20261231-00002',
      status: 'PENDING_STOCK_MANAGER_APPROVAL',
      receivedById: 'sk-1',
      receivedByName: 'keeper@example.com',
      verifiedById: undefined,
      verifiedByName: undefined,
      stockManagerApproval: { status: 'PENDING' },
      backendManaged: true,
    });
    vi.spyOn(grnsApi, 'getActivity').mockResolvedValue([]);
    vi.spyOn(grnsApi, 'getUnits').mockResolvedValue({
      data: [],
      meta: { total: 0, page: 1, pageSize: 50, totalPages: 1, damagedCount: 0, goodCount: 0 },
    });

    renderGrnDetail('grn-sk-1');

    await waitFor(() => {
      expect(screen.getByText(/GRN Number: GRN-20261231-00002/i)).toBeInTheDocument();
    });

    expect(screen.getByText(/3\. Stock Manager Physical Verification/i)).toBeInTheDocument();
    expect(screen.getByText(/AWAITING VERIFICATION/i)).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: /Approve & Forward to Finance/i }).length).toBeGreaterThan(0);
  });
});
