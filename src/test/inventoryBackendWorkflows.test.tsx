import { beforeEach, describe, expect, it, vi } from 'vitest';
import '@testing-library/jest-dom';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { StockAdjustmentsPage } from '../features/inventory/StockAdjustmentsPage';

const mocks = vi.hoisted(() => ({
  useAuth: vi.fn(),
  useStockBalances: vi.fn(),
  useStockAdjustments: vi.fn(),
  useCreateStockAdjustment: vi.fn(),
  useApproveStockAdjustment: vi.fn(),
  useRejectStockAdjustment: vi.fn(),
  createMutation: { mutateAsync: vi.fn(), isPending: false },
  approveMutation: { mutateAsync: vi.fn(), isPending: false },
  rejectMutation: { mutateAsync: vi.fn(), isPending: false },
}));

vi.mock('../hooks/useAuth', () => ({ useAuth: () => mocks.useAuth() }));
vi.mock('../api/inventory/inventory.hooks', () => ({
  useStockBalances: (...args: unknown[]) => mocks.useStockBalances(...args),
  useStockAdjustments: (...args: unknown[]) => mocks.useStockAdjustments(...args),
  useCreateStockAdjustment: () => mocks.useCreateStockAdjustment(),
  useApproveStockAdjustment: () => mocks.useApproveStockAdjustment(),
  useRejectStockAdjustment: () => mocks.useRejectStockAdjustment(),
}));

const balance = {
  id: 'balance-1',
  productId: 'product-1',
  sku: 'DNS-ANGLE-01',
  name: 'Angle Grinder',
  stages: { available: 12, reserved: 0, dispatch: 0, delivered: 0, sold: 0, damaged: 0, scrapOff: 0 },
};

const pendingAdjustment = {
  id: 'adjustment-1',
  adjustmentNumber: 'ADJ-2026-000001',
  productId: 'product-1',
  quantityDiff: -2,
  reason: 'Physical count shortage',
  status: 'PENDING_APPROVAL' as const,
  initiatedById: 'stock-manager-1',
  approvedById: null,
  rejectionReason: null,
  approvedAt: null,
  createdAt: '2026-06-15T10:30:00.000Z',
  updatedAt: '2026-06-15T10:30:00.000Z',
  product: { id: 'product-1', sku: 'DNS-ANGLE-01', name: 'Angle Grinder' },
  initiatedBy: { id: 'stock-manager-1', fullName: 'Amal Perera', email: 'amal@example.test' },
};

describe('Backend stock adjustment workflow UI', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.useAuth.mockReturnValue({ role: 'STOCK_MANAGER' });
    mocks.useStockBalances.mockReturnValue({
      data: { data: [balance] },
      isPending: false,
      refetch: vi.fn(),
    });
    mocks.useStockAdjustments.mockReturnValue({
      data: { data: [], meta: { total: 0, page: 1, pageSize: 100, totalPages: 0 } },
      isPending: false,
      isError: false,
      error: null,
      refetch: vi.fn(),
    });
    mocks.createMutation.mutateAsync = vi.fn().mockResolvedValue({});
    mocks.approveMutation.mutateAsync = vi.fn().mockResolvedValue({});
    mocks.rejectMutation.mutateAsync = vi.fn().mockResolvedValue({});
    mocks.useCreateStockAdjustment.mockReturnValue(mocks.createMutation);
    mocks.useApproveStockAdjustment.mockReturnValue(mocks.approveMutation);
    mocks.useRejectStockAdjustment.mockReturnValue(mocks.rejectMutation);
  });

  it('submits a stock decrease through the backend adjustment mutation without directly changing the balance', async () => {
    render(<MemoryRouter><StockAdjustmentsPage /></MemoryRouter>);

    fireEvent.change(screen.getByRole('combobox'), { target: { value: 'balance-1' } });
    fireEvent.click(screen.getByRole('button', { name: /Decrease Stock/i }));
    fireEvent.change(screen.getByPlaceholderText('e.g. 5'), { target: { value: '3' } });
    fireEvent.change(
      screen.getByPlaceholderText(/Explain why this count discrepancy occurred/i),
      { target: { value: 'Physical audit confirmed shortage' } },
    );
    fireEvent.click(screen.getByRole('button', { name: 'Submit for Approval' }));

    await waitFor(() => {
      expect(mocks.createMutation.mutateAsync).toHaveBeenCalledWith({
        productId: 'product-1',
        quantityDiff: -3,
        reason: 'Physical audit confirmed shortage',
      });
    });
  });

  it('sends Manager approval remarks through the backend approval mutation', async () => {
    mocks.useAuth.mockReturnValue({ role: 'MANAGER' });
    mocks.useStockAdjustments.mockReturnValue({
      data: { data: [pendingAdjustment], meta: { total: 1, page: 1, pageSize: 100, totalPages: 1 } },
      isPending: false,
      isError: false,
      error: null,
      refetch: vi.fn(),
    });

    render(<MemoryRouter><StockAdjustmentsPage /></MemoryRouter>);
    fireEvent.click(screen.getByRole('button', { name: /Review/i }));
    fireEvent.change(
      screen.getByPlaceholderText('Add approval or rejection remarks...'),
      { target: { value: 'Count verified against the physical shelf' } },
    );
    fireEvent.click(screen.getByRole('button', { name: 'Confirm Approval' }));

    await waitFor(() => {
      expect(mocks.approveMutation.mutateAsync).toHaveBeenCalledWith({
        id: 'adjustment-1',
        payload: { reason: 'Count verified against the physical shelf' },
      });
    });
  });
});
