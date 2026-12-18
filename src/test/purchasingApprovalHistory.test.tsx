import { fireEvent, screen, within } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { PurchasingApprovalHub } from '../features/purchasing/components/PurchasingApprovalHub';
import { renderFinance } from './financeUiFixtures';

const approval = vi.hoisted(() => ({
  id: 'approval-1',
  documentId: 'order-1',
  documentType: 'PURCHASE_ORDER',
  documentReferenceNumber: 'PO-2026-0101',
  title: 'Switchgear replenishment',
  description: 'Purchase order for Lanka Electrical',
  initiatorId: 'purchasing-officer',
  initiatorName: 'Amal Perera',
  status: 'APPROVED',
  history: [],
}));

vi.mock('../hooks/useAuth', () => ({
  useAuth: () => ({ role: 'PURCHASING_MANAGER', currentUser: { id: 'purchasing-manager' } }),
}));
vi.mock('../hooks/useApprovals', () => ({
  useApprovals: () => ({ approvals: [approval], loading: false, refetch: vi.fn() }),
}));
vi.mock('../hooks/usePurchaseOrders', () => ({
  usePurchaseOrders: () => ({ purchaseOrders: [], loading: false, refetch: vi.fn() }),
}));

it('shows approved purchase orders in the approval history table', () => {
  renderFinance(<PurchasingApprovalHub />, '/purchasing/approvals');
  fireEvent.click(screen.getByRole('button', { name: 'Authorized / Approved' }));

  const history = screen.getByRole('table');
  expect(within(history).getByRole('cell', { name: approval.documentReferenceNumber })).toBeInTheDocument();
  expect(within(history).getByRole('cell', { name: 'APPROVED' })).toBeInTheDocument();
});
