import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { OrderActivityLogPage } from '../features/orders/OrderActivityLogPage';
import { canAccessRoute } from '../rules/permissions';
import type { SalesOrder } from '../types/order';
import type { UserRole } from '../types/auth';

const mockState = vi.hoisted(() => ({
  role: 'AREA_MANAGER' as UserRole,
  orders: [] as SalesOrder[],
  activityRecords: [] as Array<{
    id: string;
    orderId: string;
    actionType: string;
    actorId: string;
    actorName: string;
    actorRole: string;
    remark: string;
    createdAt: string;
  }>,
}));

vi.mock('../hooks/useAuth', () => ({
  useAuth: () => ({
    role: mockState.role,
    currentUser: {
      id: 'usr-am-1',
      name: 'Chandu',
      email: 'chandu@gmail.com',
      role: mockState.role,
    },
  }),
}));

vi.mock('../hooks/useSmartBack', () => ({
  useNavigationContext: () => ({
    goBack: vi.fn(),
    goBackToParent: vi.fn(),
    getParentReturnState: () => undefined,
  }),
}));

vi.mock('../hooks/useOrders', () => ({
  useOrders: () => ({
    orders: mockState.orders,
    loading: false,
    error: null,
  }),
}));

vi.mock('../api/orders/orders.api', () => ({
  ordersApi: {
    getById: vi.fn(async (id: string) => mockState.orders.find((o) => o.id === id) ?? mockState.orders[0]),
    getActivity: vi.fn(async () => mockState.activityRecords),
  },
}));

const pendingOrder: SalesOrder = {
  id: 'ord-pending-1',
  orderNumber: 'ORD-20261231-00001',
  customerId: 'cust-1',
  customerNameSnapshot: 'Test Hardware',
  customerCodeSnapshot: 'BO-TE-00001',
  salesRepId: 'rep-1',
  salesRepNameSnapshot: 'Sales Rep',
  status: 'PENDING_APPROVAL',
  isSpecialApproval: false,
  currentApproverRole: 'SALES_MANAGER',
  currentApprovalOwnerName: 'Kamal Perera (Sales Manager)',
  items: [],
  subtotal: 18400,
  discountTotal: 0,
  taxTotal: 0,
  totalAmount: 18400,
  creditDaysRequested: 30,
  createdAt: '2026-12-31T06:50:00.000Z',
  updatedAt: '2026-12-31T06:53:00.000Z',
} as unknown as SalesOrder;

const partialOrder: SalesOrder = {
  ...pendingOrder,
  id: 'ord-partial-1',
  orderNumber: 'ORD-20261222-00001',
  customerNameSnapshot: 'Devmini Test',
  customerCodeSnapshot: 'MA-DE-00003',
  status: 'PARTIALLY_DELIVERED',
  totalAmount: 80000,
  approvedByName: 'DNS Director',
  approvedAt: '2026-12-22T07:14:00.000Z',
} as unknown as SalesOrder;

const draftOrder: SalesOrder = {
  ...pendingOrder,
  id: 'ord-draft-1',
  orderNumber: 'ORD-20261231-00002',
  status: 'DRAFT',
} as unknown as SalesOrder;

function renderPage(initialEntry = '/orders/activity-log') {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[initialEntry]}>
        <Routes>
          <Route path="/orders/activity-log" element={<OrderActivityLogPage />} />
          <Route path="/orders/:id/activity-log" element={<OrderActivityLogPage />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe('OrderActivityLogPage (Read-Only Order Activity Log)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockState.role = 'AREA_MANAGER';
    mockState.orders = [pendingOrder, partialOrder, draftOrder];
    mockState.activityRecords = [
      {
        id: 'rec-1',
        orderId: pendingOrder.id,
        actionType: 'AREA_MANAGER_VERIFIED',
        actorId: 'usr-am-1',
        actorName: 'chandu@gmail.com',
        actorRole: 'AREA_MANAGER',
        remark: 'Verified territory order',
        createdAt: '2026-12-31T06:53:00.000Z',
      },
      {
        id: 'rec-2',
        orderId: pendingOrder.id,
        actionType: 'ORDER_CREATED',
        actorId: 'rep-1',
        actorName: 'rep@gmail.com',
        actorRole: 'SALES_REP',
        remark: 'Initial order creation',
        createdAt: '2026-12-31T06:50:00.000Z',
      },
    ];
  });

  it('renders as Order Activity Log (never User Activity Log) with timeline history and zero workflow action buttons', async () => {
    renderPage('/orders/ord-pending-1/activity-log');

    expect(screen.getByRole('heading', { name: 'Order Activity Log' })).toBeTruthy();
    expect(screen.getByText('Read-Only')).toBeTruthy();
    expect(screen.queryByText(/User Activity Log/i)).toBeNull();
    expect(screen.queryByText(/My Activity \(Last Month\)/i)).toBeNull();
    expect(screen.queryByText(/Order Inspector/i)).toBeNull();

    // Timeline events load and display
    expect(await screen.findByText(/AREA MANAGER VERIFIED/i)).toBeTruthy();
    expect(screen.getByText(/ORDER CREATED/i)).toBeTruthy();

    // All workflow action buttons must be absent on PENDING_APPROVAL order
    expect(screen.queryByRole('button', { name: /Approve Order/i })).toBeNull();
    expect(screen.queryByRole('button', { name: /Dispatch Order/i })).toBeNull();
    expect(screen.queryByRole('button', { name: /Modify Qty/i })).toBeNull();
    expect(screen.queryByRole('button', { name: /Send for Approval/i })).toBeNull();
    expect(screen.queryByRole('button', { name: /Record Return/i })).toBeNull();
    expect(screen.queryByRole('button', { name: /Dispatch Replacement/i })).toBeNull();

    // Switch to PARTIALLY_DELIVERED order and verify Dispatch Order & other actions stay absent
    fireEvent.click(screen.getByRole('button', { name: /ORD-20261222-00001/i }));
    expect(await screen.findByText(/Approval Completed by DNS Director/i)).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Dispatch Order/i })).toBeNull();
    expect(screen.queryByRole('button', { name: /Approve Order/i })).toBeNull();
    expect(screen.queryByRole('button', { name: /Record Return/i })).toBeNull();
    expect(screen.queryByRole('button', { name: /Dispatch Replacement/i })).toBeNull();

    // Switch to DRAFT order and verify Send for Approval stays absent
    fireEvent.click(screen.getByRole('button', { name: /ORD-20261231-00002/i }));
    expect(await screen.findByText(/Draft Order — Not Yet Submitted for Approval/i)).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Send for Approval/i })).toBeNull();
  });

  it('keeps workflow action buttons absent for DIRECTOR role as well', async () => {
    mockState.role = 'DIRECTOR';
    renderPage('/orders/ord-pending-1/activity-log');

    expect(await screen.findByText(/AREA MANAGER VERIFIED/i)).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Approve Order/i })).toBeNull();
    expect(screen.queryByRole('button', { name: /Modify Qty/i })).toBeNull();
    expect(screen.queryByRole('button', { name: /Dispatch Order/i })).toBeNull();
  });

  it('grants route access to Order Activity Log for all roles authorized to access Sales Orders', () => {
    const orderAuthorizedRoles: UserRole[] = [
      'DIRECTOR',
      'MANAGER',
      'SALES_MANAGER',
      'AREA_MANAGER',
      'SALES_REP',
    ];
    for (const r of orderAuthorizedRoles) {
      expect(canAccessRoute(r, '/orders')).toBe(true);
      expect(canAccessRoute(r, '/orders/activity-log')).toBe(true);
      expect(canAccessRoute(r, '/orders/ord-123/activity-log')).toBe(true);
    }
  });
});
