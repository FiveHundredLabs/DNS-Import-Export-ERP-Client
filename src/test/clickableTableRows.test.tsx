import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { CLICKABLE_ROW_CLASS, getClickableRowProps } from '../utils/clickableRow';
import { CustomerTable } from '../features/customers/CustomerTable';
import { PurchaseOrderListPage } from '../features/purchasing/PurchaseOrderListPage';
import { PurchaseOrderApprovalQueue } from '../features/purchasing/PurchaseOrderApprovalQueue';
import { hasPermission } from '../rules/permissions';
import type { Customer } from '../types/customer';
import type { UserRole } from '../types/auth';

let mockRole: UserRole = 'DIRECTOR';

vi.mock('../hooks/useAuth', () => ({
  useAuth: () => ({
    currentUser: { id: 'u-1', name: 'Director User', role: mockRole },
    role: mockRole,
    isAuthenticated: true,
    hasPermission: (perm: any) => hasPermission(mockRole, perm),
  }),
}));

const mockPurchaseOrders = [
  {
    id: 'po-1',
    poNumber: 'PO-20261230-00001',
    supplierId: 'sup-1',
    supplierName: 'Pristine Components Group',
    supplierCode: 'SUP-003',
    orderDate: '2026-12-30T00:00:00Z',
    expectedDeliveryDate: '2027-01-09T00:00:00Z',
    itemCount: 2,
    items: [],
    grandTotal: 90000,
    status: 'PENDING_APPROVAL',
    createdBy: 'u-2',
    createdByName: 'Officer One',
    sentAt: null,
  },
];

vi.mock('../hooks/usePurchaseOrders', () => ({
  usePurchaseOrders: () => ({
    purchaseOrders: mockPurchaseOrders,
    pagination: { page: 1, limit: 10, total: 1, totalPages: 1 },
    loading: false,
    actionLoading: false,
    error: null,
    refetch: vi.fn(),
    submitPO: vi.fn(),
    deletePO: vi.fn(),
    verifyPO: vi.fn(),
    approvePO: vi.fn(),
    rejectPO: vi.fn(),
  }),
}));

vi.mock('../api/suppliers/suppliers.hooks', () => ({
  useSuppliers: () => ({ data: { data: [] } }),
}));

const sampleCustomer: Customer = {
  id: 'cust-1',
  code: 'CUST-0001',
  name: 'Colombo Electricals',
  companyName: 'Colombo Electricals (Pvt) Ltd',
  type: 'DEALER',
  contactPerson: 'Nimal Perera',
  phone: '0771234567',
  email: 'nimal@colomboelec.lk',
  areaId: 'area-1',
  areaName: 'Colombo',
  assignedRepId: 'rep-1',
  assignedRepName: 'Kasun Silva',
  status: 'ACTIVE',
  approvalStage: 'APPROVED',
  commercialTerms: {
    creditLimit: 500000,
    creditDays: 30,
  },
  financials: {
    totalOutstanding: 120000,
    overdue: 0,
  },
} as unknown as Customer;

function renderWithProviders(ui: React.ReactElement, initialEntries = ['/']) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={initialEntries}>{ui}</MemoryRouter>
    </QueryClientProvider>,
  );
}

describe('Clickable table rows utility and ERP integration', () => {
  beforeEach(() => {
    mockRole = 'DIRECTOR';
    vi.clearAllMocks();
  });

  it('getClickableRowProps activates on row click & Enter/Space, but ignores interactive children and text selection', () => {
    const onActivate = vi.fn();
    const onButtonClick = vi.fn();

    render(
      <table>
        <tbody>
          <tr className={CLICKABLE_ROW_CLASS} {...getClickableRowProps(onActivate)}>
            <td>PO-001</td>
            <td>
              <button type="button" onClick={onButtonClick}>
                Action
              </button>
              <input type="checkbox" aria-label="Select row" />
              <a href="#details" onClick={(e) => e.preventDefault()}>
                Link
              </a>
            </td>
          </tr>
        </tbody>
      </table>,
    );

    const row = screen.getByRole('row');

    // Clicking plain cell activates row
    fireEvent.click(screen.getByText('PO-001'));
    expect(onActivate).toHaveBeenCalledTimes(1);

    // Clicking nested button runs button handler only, not row navigation
    fireEvent.click(screen.getByRole('button', { name: 'Action' }));
    expect(onButtonClick).toHaveBeenCalledTimes(1);
    expect(onActivate).toHaveBeenCalledTimes(1);

    // Clicking checkbox does not activate row
    fireEvent.click(screen.getByRole('checkbox', { name: 'Select row' }));
    expect(onActivate).toHaveBeenCalledTimes(1);

    // Clicking anchor link does not activate row
    fireEvent.click(screen.getByRole('link', { name: 'Link' }));
    expect(onActivate).toHaveBeenCalledTimes(1);

    // Keyboard Enter on row activates; Enter on inner button does not
    fireEvent.keyDown(row, { key: 'Enter' });
    expect(onActivate).toHaveBeenCalledTimes(2);
    fireEvent.keyDown(screen.getByRole('button', { name: 'Action' }), { key: 'Enter' });
    expect(onActivate).toHaveBeenCalledTimes(2);

    // Modifier click is ignored
    fireEvent.click(screen.getByText('PO-001'), { ctrlKey: true });
    expect(onActivate).toHaveBeenCalledTimes(2);
  });

  it('PurchaseOrderListPage opens PO details on row click, removes Eye icon, and keeps Print button independent', () => {
    renderWithProviders(
      <Routes>
        <Route path="/purchasing/orders" element={<PurchaseOrderListPage />} />
        <Route path="/purchasing/orders/:id" element={<div>PO Detail View</div>} />
        <Route path="/purchasing/orders/:id/print" element={<div>PO Print View</div>} />
      </Routes>,
      ['/purchasing/orders'],
    );

    expect(screen.queryByTitle('View details')).not.toBeInTheDocument();

    // Clicking Print navigates to print page, NOT detail page
    fireEvent.click(screen.getByTitle('Print purchase order'));
    expect(screen.getByText('PO Print View')).toBeInTheDocument();
  });

  it('PurchaseOrderListPage navigates to PO Detail View when clicking anywhere on the row', () => {
    renderWithProviders(
      <Routes>
        <Route path="/purchasing/orders" element={<PurchaseOrderListPage />} />
        <Route path="/purchasing/orders/:id" element={<div>PO Detail View</div>} />
      </Routes>,
      ['/purchasing/orders'],
    );

    fireEvent.click(screen.getByText('Pristine Components Group'));
    expect(screen.getByText('PO Detail View')).toBeInTheDocument();
  });

  it('PurchaseOrderApprovalQueue navigates to PO Detail View on row click and removes the separate Review/Eye column', () => {
    renderWithProviders(
      <Routes>
        <Route path="/purchasing/approvals" element={<PurchaseOrderApprovalQueue />} />
        <Route path="/purchasing/orders/:id" element={<div>PO Approval Detail</div>} />
      </Routes>,
      ['/purchasing/approvals'],
    );

    expect(screen.queryByRole('button', { name: /Review/i })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('row', { name: /PO-20261230-00001/i }));
    expect(screen.getByText('PO Approval Detail')).toBeInTheDocument();
  });

  it('CustomerTable removes the Eye icon, triggers onView on row click, isolates Edit button, and hides empty Actions column for read-only roles', () => {
    const onView = vi.fn();
    const onEdit = vi.fn();

    const { rerender } = render(
      <CustomerTable customers={[sampleCustomer]} onView={onView} onEdit={onEdit} />,
    );

    expect(screen.queryByTitle(/View Customer Details/i)).not.toBeInTheDocument();

    // Clicking Edit triggers only onEdit
    fireEvent.click(screen.getByTitle('Edit Customer Profile'));
    expect(onEdit).toHaveBeenCalledTimes(1);
    expect(onView).not.toHaveBeenCalled();

    // Clicking desktop table row triggers onView
    fireEvent.click(screen.getByRole('row', { name: /Colombo Electricals/i }));
    expect(onView).toHaveBeenCalledWith(sampleCustomer);

    // For a read-only role with no edit/status/delete permissions, Actions column is omitted
    mockRole = 'SALES_REP';
    rerender(<CustomerTable customers={[sampleCustomer]} onView={onView} onEdit={onEdit} />);
    expect(screen.queryByText('Actions')).not.toBeInTheDocument();
  });
});
