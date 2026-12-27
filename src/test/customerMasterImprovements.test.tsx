import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { CustomerListPage } from '../features/customers/CustomerListPage';
import { CustomerHubView } from '../features/customers/CustomerHubView';
import type { Customer } from '../types/customer';
import type { UserRole } from '../types/auth';

const mockNavigate = vi.fn();
let mockRole: UserRole = 'DIRECTOR';

vi.mock('react-router-dom', async () => {
  const actual = await vi.importActual<typeof import('react-router-dom')>('react-router-dom');
  return {
    ...actual,
    useNavigate: () => mockNavigate,
  };
});

vi.mock('sonner', () => ({
  toast: {
    success: vi.fn(),
    error: vi.fn(),
    info: vi.fn(),
  },
}));

const mockUsersByRole: Record<string, { id: string; name: string; email: string; role: UserRole; phone: string; isActive: boolean }> = {
  DIRECTOR: {
    id: 'user-dir-1',
    name: 'Director User',
    email: 'director@dns.lk',
    role: 'DIRECTOR',
    phone: '+94771234567',
    isActive: true,
  },
  SALES_MANAGER: {
    id: 'user-sm-1',
    name: 'Sales Manager User',
    email: 'sm@dns.lk',
    role: 'SALES_MANAGER',
    phone: '+94771234568',
    isActive: true,
  },
};

vi.mock('../hooks/useAuth', () => ({
  useAuth: () => {
    const user = mockUsersByRole[mockRole] ?? mockUsersByRole.DIRECTOR;
    return {
      role: mockRole,
      currentUser: user,
      rawUser: user,
      isAuthenticated: true,
      isInitializing: false,
      hasPermission: () => true,
      canAccessRoute: () => true,
    };
  },
}));

vi.mock('../hooks/useAreas', () => ({
  useAreas: () => ({
    areas: [
      {
        id: 'area-1',
        name: 'Colombo North',
        areaManagerId: 'am-1',
        areaManagerName: 'Area Mgr One',
      },
    ],
    loading: false,
  }),
}));

vi.mock('../hooks/useUsers', () => ({
  useUsers: () => ({
    users: [
      {
        id: 'rep-1',
        name: 'Kasun Perera',
        role: 'SALES_REP',
        areaId: 'area-1',
      },
    ],
    loading: false,
  }),
}));

vi.mock('../api/credit-terms/credit-terms.hooks', () => ({
  useCreditTermsConfig: () => ({
    data: { defaultCreditDays: 30, defaultCreditLimit: 500000 },
  }),
}));

const listCustomersMock = vi.fn();
const getOutstandingsGroupedMock = vi.fn();
const updateCustomerStatusMock = vi.fn();
const getCustomerActivitiesMock = vi.fn();
const approveCustomerMock = vi.fn();
const updateCustomerMock = vi.fn();
const rejectCustomerMock = vi.fn();
const deleteCustomerMock = vi.fn();

vi.mock('../api/customers/customers.api', () => ({
  customersApi: {
    listCustomers: (...args: unknown[]) => listCustomersMock(...args),
    getOutstandingsGrouped: (...args: unknown[]) => getOutstandingsGroupedMock(...args),
    updateCustomerStatus: (...args: unknown[]) => updateCustomerStatusMock(...args),
    getCustomerActivities: (...args: unknown[]) => getCustomerActivitiesMock(...args),
    approveCustomer: (...args: unknown[]) => approveCustomerMock(...args),
    updateCustomer: (...args: unknown[]) => updateCustomerMock(...args),
    rejectCustomer: (...args: unknown[]) => rejectCustomerMock(...args),
    deleteCustomer: (...args: unknown[]) => deleteCustomerMock(...args),
  },
}));

const listInvoicePaymentsMock = vi.fn();
vi.mock('../api/invoice-payments', async () => {
  const actual = await vi.importActual<typeof import('../api/invoice-payments')>('../api/invoice-payments');
  return {
    ...actual,
    invoicePaymentsApi: {
      ...actual.invoicePaymentsApi,
      list: (...args: unknown[]) => listInvoicePaymentsMock(...args),
    },
  };
});

vi.mock('../services/QuotationService', () => ({
  quotationService: {
    listQuotations: vi.fn().mockResolvedValue({ data: [] }),
  },
}));

vi.mock('../services/OrderService', () => ({
  orderService: {
    listOrders: vi.fn().mockResolvedValue({ data: [] }),
  },
}));

vi.mock('../api/invoices/invoices.api', () => ({
  invoicesApi: {
    list: vi.fn().mockResolvedValue({ data: [], meta: { total: 0, page: 1, limit: 50, totalPages: 1 } }),
  },
}));

vi.mock('../api/warranty/warranty.api', () => ({
  warrantyApi: {
    getOverview: vi.fn().mockResolvedValue({
      registeredNotesCount: 0,
      pendingRegistrationsCount: 0,
      expectedWarrantyUnitsCount: 0,
      claimsCount: 0,
    }),
    listNotes: vi.fn().mockResolvedValue({ data: [] }),
    listClaims: vi.fn().mockResolvedValue({ data: [] }),
    listPendingUnits: vi.fn().mockResolvedValue([]),
  },
}));

vi.mock('../components/common/SendWhatsAppButton', () => ({
  SendWhatsAppButton: () => null,
}));

function makeBackendCustomer(overrides: Record<string, unknown> = {}) {
  return {
    id: 'cust-1',
    customerCode: 'CUST-0001',
    displayName: 'Lanka Hardware',
    companyName: 'Lanka Hardware (Pvt) Ltd',
    contactPerson: 'Nimal Silva',
    email: 'nimal@lankahardware.lk',
    primaryContactNumber: '+94771234567',
    whatsappNumber: '+94771234567',
    secondaryContactNumber: null,
    registrationAddress: '123 Galle Road, Colombo 03',
    areaId: 'area-1',
    area: { id: 'area-1', areaName: 'Colombo North' },
    areaManagerId: 'am-1',
    salesRepId: 'rep-1',
    salesRep: { id: 'rep-1', fullName: 'Kasun Perera' },
    customerType: 'DEALER',
    loyaltyLevel: 'REGULAR',
    tinNumber: 'TIN-12345',
    vatNumber: null,
    creditPeriod: 30,
    creditLimit: '500000',
    paymentTermNotes: null,
    status: 'ACTIVE',
    approvalStage: 'APPROVED',
    createdAt: '2026-12-01T08:00:00.000Z',
    updatedAt: '2026-12-01T08:00:00.000Z',
    ...overrides,
  };
}

function makeUiCustomer(overrides: Partial<Customer> = {}): Customer {
  return {
    id: 'cust-1',
    code: 'CUST-0001',
    name: 'Lanka Hardware',
    displayName: 'Lanka Hardware',
    companyName: 'Lanka Hardware (Pvt) Ltd',
    type: 'DEALER',
    customerType: 'DEALER',
    loyaltyLevel: 'REGULAR',
    areaId: 'area-1',
    areaName: 'Colombo North',
    areaManagerId: 'am-1',
    assignedRepId: 'rep-1',
    salesRepId: 'rep-1',
    assignedRepName: 'Kasun Perera',
    contactPerson: 'Nimal Silva',
    phone: '+94771234567',
    primaryContactNumber: '+94771234567',
    whatsappNumber: '+94771234567',
    email: 'nimal@lankahardware.lk',
    address: '123 Galle Road, Colombo 03',
    registrationAddress: '123 Galle Road, Colombo 03',
    tinNumber: 'TIN-12345',
    creditPeriod: 30,
    creditLimit: 500000,
    commercialTerms: {
      creditLimit: 500000,
      creditDays: 30,
    },
    financials: {
      totalOutstanding: 0,
      currentDue: 0,
      nearDue: 0,
      overdue: 0,
      availableCredit: 500000,
    },
    approvalStage: 'APPROVED',
    status: 'ACTIVE',
    createdAt: '2026-12-01T08:00:00.000Z',
    updatedAt: '2026-12-01T08:00:00.000Z',
    ...overrides,
  };
}

function renderWithProviders(ui: React.ReactElement, initialRoute = '/customers') {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
      mutations: { retry: false },
    },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={[initialRoute]}>{ui}</MemoryRouter>
    </QueryClientProvider>,
  );
}

describe('Customer Master Improvements', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockRole = 'DIRECTOR';
    window.scrollTo = vi.fn();
    getOutstandingsGroupedMock.mockResolvedValue({});
    getCustomerActivitiesMock.mockResolvedValue({ data: [], meta: { total: 0, limit: 50 } });
    listInvoicePaymentsMock.mockResolvedValue({
      data: [],
      meta: { total: 0, page: 1, limit: 20, totalPages: 1 },
    });
  });

  describe('1. Customer List – Server-side Pagination', () => {
    it('fetches paginated customers with page/pageSize and requests next page from backend', async () => {
      listCustomersMock.mockImplementation(async (params: { page?: number; pageSize?: number }) => {
        const page = params?.page ?? 1;
        const pageSize = params?.pageSize ?? 20;
        return {
          data: [
            makeBackendCustomer({
              id: `cust-page-${page}`,
              customerCode: `CUST-00${page}1`,
              displayName: `Dealer Page ${page}`,
            }),
          ],
          meta: {
            total: 45,
            page,
            pageSize,
            totalPages: Math.ceil(45 / pageSize),
          },
        };
      });

      renderWithProviders(<CustomerListPage />);

      await waitFor(() => {
        expect(screen.getAllByText('Dealer Page 1').length).toBeGreaterThan(0);
      });

      expect(listCustomersMock).toHaveBeenCalledWith(
        expect.objectContaining({
          page: 1,
          pageSize: 20,
          approvalStage: 'APPROVED',
        }),
        expect.anything(),
      );

      // Click Next page button in PaginationControls
      const nextBtn = screen.getByRole('button', { name: /next page/i });
      fireEvent.click(nextBtn);

      await waitFor(() => {
        expect(listCustomersMock).toHaveBeenCalledWith(
          expect.objectContaining({
            page: 2,
            pageSize: 20,
            approvalStage: 'APPROVED',
          }),
          expect.anything(),
        );
      });

      await waitFor(() => {
        expect(screen.getAllByText('Dealer Page 2').length).toBeGreaterThan(0);
      });
    });
  });

  describe('2. Customer Status Toggle & Deactivation Guard Error Display', () => {
    it('shows clear backend validation reason when deactivating a customer with active invoices/orders in CustomerListPage', async () => {
      listCustomersMock.mockResolvedValue({
        data: [makeBackendCustomer()],
        meta: { total: 1, page: 1, pageSize: 20, totalPages: 1 },
      });

      const guardMessage =
        'Cannot change customer status to INACTIVE while 1 active invoice and 2 active sales orders exist. Settle or close all active invoices and sales orders before deactivating this customer.';
      updateCustomerStatusMock.mockRejectedValueOnce({
        response: { data: { message: guardMessage } },
      });

      renderWithProviders(<CustomerListPage />);

      await waitFor(() => {
        expect(screen.getAllByText('Lanka Hardware').length).toBeGreaterThan(0);
      });

      const deactivateBtn = screen.getByRole('button', { name: 'Deactivate Lanka Hardware' });
      fireEvent.click(deactivateBtn);

      const confirmBtn = await screen.findByTestId('confirm-dialog-submit-btn');
      fireEvent.click(confirmBtn);

      await waitFor(() => {
        expect(updateCustomerStatusMock).toHaveBeenCalledWith('cust-1', { status: 'INACTIVE' });
      });

      const alertBanner = await screen.findByRole('alert');
      expect(alertBanner).toHaveTextContent(guardMessage);
    });

    it('shows clear backend validation reason when deactivating from CustomerHubView', async () => {
      const guardMessage =
        'Cannot change customer status to INACTIVE while 2 active invoices exist. Settle or close all active invoices and sales orders before deactivating this customer.';
      updateCustomerStatusMock.mockRejectedValueOnce({
        response: { data: { message: guardMessage } },
      });

      renderWithProviders(<CustomerHubView customer={makeUiCustomer()} />, '/customers/cust-1');

      const deactivateBtn = screen.getByRole('button', { name: /deactivate/i });
      fireEvent.click(deactivateBtn);

      const confirmBtn = await screen.findByTestId('confirm-dialog-submit-btn');
      fireEvent.click(confirmBtn);

      await waitFor(() => {
        expect(updateCustomerStatusMock).toHaveBeenCalledWith('cust-1', { status: 'INACTIVE' });
      });

      const alertBanner = await screen.findByRole('alert');
      expect(alertBanner).toHaveTextContent(guardMessage);
    });
  });

  describe('3. Field Activity Tab – Real Backend Customer Activities', () => {
    it('loads and renders customer-specific backend activity entries instead of empty mock data', async () => {
      getCustomerActivitiesMock.mockResolvedValue({
        data: [
          {
            id: 'order-1',
            category: 'ORDER',
            action: 'ORDER_CREATED',
            title: 'Sales Order ORD-20261227-00001',
            summary: 'Status: APPROVED · Total LKR 125,000.00',
            date: '2026-12-27T09:15:00.000Z',
            author: 'Kasun Perera',
            authorRole: 'SALES_REP',
            entityType: 'Order',
            entityId: 'ord-1',
            entityPath: '/orders/ord-1',
          },
          {
            id: 'payment-1',
            category: 'PAYMENT',
            action: 'PAYMENT_RECORDED',
            title: 'Payment Receipt PAY-20261227-00002',
            summary: 'LKR 50,000.00 via BANK_TRANSFER for Invoice INV-20261227-00001 (APPROVED)',
            date: '2026-12-27T10:30:00.000Z',
            author: 'Finance Officer',
            authorRole: 'FINANCE_OFFICER',
            entityType: 'InvoicePayment',
            entityId: 'pay-1',
            entityPath: '/payments/pay-1',
          },
        ],
        meta: { total: 2, limit: 50 },
      });

      renderWithProviders(<CustomerHubView customer={makeUiCustomer()} />, '/customers/cust-1');

      await waitFor(() => {
        expect(getCustomerActivitiesMock).toHaveBeenCalledWith('cust-1', 50, expect.anything());
      });

      const activityTab = screen.getByRole('tab', { name: /field activity \(2\)/i });
      fireEvent.click(activityTab);

      expect(await screen.findByText('Sales Order ORD-20261227-00001')).toBeInTheDocument();
      expect(screen.getByText('Payment Receipt PAY-20261227-00002')).toBeInTheDocument();
      expect(screen.getByText(/Recorded by Kasun Perera/i)).toBeInTheDocument();

      const viewLinks = screen.getAllByRole('button', { name: /view record/i });
      fireEvent.click(viewLinks[0]);
      expect(mockNavigate).toHaveBeenCalledWith('/orders/ord-1');
    });
  });

  describe('4. Customer 360° Hub – Payments Tab Customer-Specific Query', () => {
    it('queries invoicePaymentsApi.list with customerId and renders customer payment records', async () => {
      listInvoicePaymentsMock.mockResolvedValue({
        data: [
          {
            id: 'pay-101',
            paymentNumber: 'PAY-20261227-00101',
            invoiceId: 'inv-101',
            amount: '45000.00',
            method: 'BANK_TRANSFER',
            paymentDate: '2026-12-26T00:00:00.000Z',
            status: 'APPROVED',
            chequeNumber: null,
            referenceNumber: 'REF-8899',
            invoice: {
              id: 'inv-101',
              invoiceNumber: 'INV-20261220-00015',
              customerId: 'cust-1',
              customer: {
                id: 'cust-1',
                displayName: 'Lanka Hardware',
                companyName: 'Lanka Hardware (Pvt) Ltd',
              },
            },
          },
        ],
        meta: { total: 1, page: 1, limit: 20, totalPages: 1 },
      });

      renderWithProviders(<CustomerHubView customer={makeUiCustomer()} />, '/customers/cust-1');

      await waitFor(() => {
        expect(listInvoicePaymentsMock).toHaveBeenCalledWith(
          {
            customerId: 'cust-1',
            page: 1,
            limit: 20,
          },
          expect.anything(),
        );
      });

      const paymentsTab = screen.getByRole('tab', { name: /payments \(1\)/i });
      fireEvent.click(paymentsTab);

      const paymentCells = await screen.findAllByText('PAY-20261227-00101');
      expect(paymentCells.length).toBeGreaterThan(0);
      expect(screen.getAllByText('INV-20261220-00015').length).toBeGreaterThan(0);
    });
  });

  describe('5. Approve Mode – Preserve Edits', () => {
    it('submits user edits atomically with approval in mode="approve" instead of discarding them', async () => {
      const pendingCustomer = makeUiCustomer({
        status: 'DRAFT',
        approvalStage: 'PENDING_MANAGER_APPROVAL',
        displayName: 'Original Dealer Name',
        name: 'Original Dealer Name',
        contactPerson: 'Old Contact',
        creditPeriod: 30,
        creditLimit: 500000,
        commercialTerms: { creditDays: 30, creditLimit: 500000 },
      });

      approveCustomerMock.mockResolvedValueOnce(
        makeBackendCustomer({
          displayName: 'Updated Dealer Name',
          contactPerson: 'New Contact Person',
          creditPeriod: 45,
          creditLimit: '750000',
          status: 'ACTIVE',
          approvalStage: 'APPROVED',
        }),
      );

      renderWithProviders(<CustomerHubView customer={pendingCustomer} />, '/customers/cust-1');

      // Open drawer in approve mode
      fireEvent.click(screen.getByRole('button', { name: 'Review & Approve Customer' }));

      // Edit fields inside approve drawer
      const displayNameInput = await screen.findByDisplayValue('Original Dealer Name');
      fireEvent.change(displayNameInput, { target: { value: 'Updated Dealer Name' } });

      const contactInput = screen.getByDisplayValue('Old Contact');
      fireEvent.change(contactInput, { target: { value: 'New Contact Person' } });

      const creditDaysInput = screen.getByDisplayValue('30');
      fireEvent.change(creditDaysInput, { target: { value: '45' } });

      const creditLimitInput = screen.getByDisplayValue('500000');
      fireEvent.change(creditLimitInput, { target: { value: '750000' } });

      // Click Save & Approve Customer -> confirm dialog
      fireEvent.click(screen.getByRole('button', { name: /save & approve customer/i }));
      const confirmApproveBtn = await screen.findByTestId('confirm-dialog-submit-btn');
      fireEvent.click(confirmApproveBtn);

      await waitFor(() => {
        expect(approveCustomerMock).toHaveBeenCalledTimes(1);
      });

      const [calledId, calledPayload] = approveCustomerMock.mock.calls[0];
      expect(calledId).toBe('cust-1');
      expect(calledPayload).toEqual({
        updates: expect.objectContaining({
          displayName: 'Updated Dealer Name',
          contactPerson: 'New Contact Person',
          creditPeriod: 45,
          creditLimit: 750000,
        }),
      });
    });

    it('keeps the approve drawer open and surfaces backend error when approval with edits fails', async () => {
      mockRole = 'SALES_MANAGER';
      const pendingCustomer = makeUiCustomer({
        status: 'DRAFT',
        approvalStage: 'PENDING_MANAGER_APPROVAL',
        displayName: 'Escalation Dealer',
        name: 'Escalation Dealer',
        creditPeriod: 30,
        creditLimit: 500000,
        commercialTerms: { creditDays: 30, creditLimit: 500000 },
      });

      const escalationError =
        'Credit terms exceed configured defaults and require Manager or Director approval.';
      approveCustomerMock.mockRejectedValueOnce({
        response: { data: { message: escalationError } },
      });

      renderWithProviders(<CustomerHubView customer={pendingCustomer} />, '/customers/cust-1');

      fireEvent.click(screen.getByRole('button', { name: 'Review & Approve Customer' }));

      const creditDaysInput = await screen.findByDisplayValue('30');
      fireEvent.change(creditDaysInput, { target: { value: '60' } });

      fireEvent.click(screen.getByRole('button', { name: /save & approve customer/i }));
      const confirmApproveBtn = await screen.findByTestId('confirm-dialog-submit-btn');
      fireEvent.click(confirmApproveBtn);

      expect(await screen.findByText(escalationError)).toBeInTheDocument();
      // Drawer remains open so user can adjust terms without losing edits
      expect(screen.getByDisplayValue('60')).toBeInTheDocument();
    });
  });
});
