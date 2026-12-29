import React from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import '@testing-library/jest-dom';
import { render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { OrderDetailPage } from '../features/orders/OrderDetailPage';
import { MOCK_ORDERS } from '../mock/mockOrders';
import { useOrderQuery } from '../api/orders/orders.hooks';
import { customerService } from '../services/CustomerService';
import { invoiceService } from '../services/InvoiceService';

vi.mock('../hooks/useAuth', () => ({
  useAuth: () => ({
    currentUser: {
      id: 'usr-106',
      name: 'Sales Representative',
      email: 'rep@example.test',
      role: 'SALES_REP',
      areaId: 'area-01',
    },
  }),
}));

vi.mock('../hooks/useSmartBack', () => ({
  useNavigationContext: () => ({ goBack: vi.fn(), getChildState: () => ({}) }),
}));

vi.mock('../api/orders/orders.hooks', () => {
  const mutation = () => ({ mutateAsync: vi.fn() });
  return {
    useOrderQuery: vi.fn(),
    useSubmitOrder: mutation,
    useConfirmCustomerPrice: mutation,
    useVerifyOrder: mutation,
    useApproveOrder: mutation,
    useRejectOrder: mutation,
    useEscalateOrder: mutation,
    useCancelOrder: mutation,
    useCloseOrder: mutation,
  };
});

vi.mock('../services/CustomerService', () => ({
  customerService: { getCustomer: vi.fn() },
}));

vi.mock('../services/InvoiceService', () => ({
  invoiceService: { getOrderInvoicingProgress: vi.fn() },
}));

vi.mock('../components/approval/ApprovalTimeline', () => ({
  ApprovalTimeline: () => null,
}));

vi.mock('../features/orders/OrderActivityTimeline', () => ({
  OrderActivityTimeline: () => null,
}));

vi.mock('../features/orders/PrintableSalesOrder', () => ({
  PrintableSalesOrder: () => null,
}));

const authorizedOrder = MOCK_ORDERS[0];

function renderOrderDetail() {
  return render(
    <MemoryRouter initialEntries={[`/orders/${authorizedOrder.id}`]}>
      <Routes>
        <Route path="/orders/:id" element={<OrderDetailPage />} />
      </Routes>
    </MemoryRouter>,
  );
}

describe('Sales Order detail authorization feedback', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(useOrderQuery).mockReturnValue({
      data: authorizedOrder,
      isLoading: false,
      isFetching: false,
      isFetchedAfterMount: true,
      error: null,
      refetch: vi.fn(),
    } as any);
    vi.mocked(customerService.getCustomer).mockResolvedValue({
      id: authorizedOrder.customerId,
      name: 'Stale customer assignment',
      assignedRepId: 'different-rep',
      areaId: 'different-area',
    } as any);
    vi.mocked(invoiceService.getOrderInvoicingProgress).mockResolvedValue({
      existingInvoices: [],
    } as any);
  });

  it('does not deny a server-authorized order based on a mismatched customer lookup', async () => {
    renderOrderDetail();

    expect(await screen.findByText(authorizedOrder.orderNumber)).toBeInTheDocument();
    await waitFor(() => expect(customerService.getCustomer).toHaveBeenCalledWith(authorizedOrder.customerId));
    expect(screen.queryByText('Access Denied')).not.toBeInTheDocument();
  });

  it('waits for backend revalidation before displaying cached order details', () => {
    vi.mocked(useOrderQuery).mockReturnValue({
      data: authorizedOrder,
      isLoading: false,
      isFetching: true,
      isFetchedAfterMount: false,
      error: null,
      refetch: vi.fn(),
    } as any);

    renderOrderDetail();

    expect(screen.getByText('Loading order document...')).toBeInTheDocument();
    expect(screen.queryByText(authorizedOrder.orderNumber)).not.toBeInTheDocument();
  });

  it('shows Access Denied only when the order API returns 403', () => {
    const forbiddenError = Object.assign(new Error('You do not have access to view this order.'), {
      response: { status: 403 },
    });
    vi.mocked(useOrderQuery).mockReturnValue({
      data: null,
      isLoading: false,
      isFetching: false,
      isFetchedAfterMount: true,
      error: forbiddenError,
      refetch: vi.fn(),
    } as any);

    renderOrderDetail();

    expect(screen.getByText('Access Denied')).toBeInTheDocument();
  });
});
