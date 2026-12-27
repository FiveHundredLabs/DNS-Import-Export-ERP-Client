import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { CustomerOnboardingPage } from '../features/customers/CustomerOnboardingPage';
import type { UserRole } from '../types/auth';

let mockRole: UserRole = 'DIRECTOR';

const mockUsersByRole: Record<string, { id: string; name: string; email: string; role: UserRole; phone: string; isActive: boolean; areaId?: string }> = {
  DIRECTOR: {
    id: 'dir-1',
    name: 'Director User',
    email: 'director@dns.lk',
    role: 'DIRECTOR',
    phone: '+94771234567',
    isActive: true,
  },
  AREA_MANAGER: {
    id: 'am-1',
    name: 'Area Mgr One',
    email: 'am@dns.lk',
    role: 'AREA_MANAGER',
    phone: '+94771234568',
    isActive: true,
    areaId: 'area-1',
  },
  SALES_MANAGER: {
    id: 'sm-1',
    name: 'Sales Mgr One',
    email: 'sm@dns.lk',
    role: 'SALES_MANAGER',
    phone: '+94771234569',
    isActive: true,
  },
};

vi.mock('sonner', () => ({
  toast: {
    success: vi.fn(),
    error: vi.fn(),
    info: vi.fn(),
  },
}));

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

const mockAreas = [
  {
    id: 'area-1',
    name: 'Colombo North',
    code: 'CN',
    areaManagerId: 'am-1',
    areaManagerName: 'Area Mgr One',
  },
];

vi.mock('../hooks/useAreas', () => ({
  useAreas: () => ({
    areas: mockAreas,
    loading: false,
  }),
}));

const mockUsers = [
  {
    id: 'am-1',
    name: 'Area Mgr One',
    role: 'AREA_MANAGER',
    areaId: 'area-1',
  },
  {
    id: 'rep-1',
    name: 'Kasun Perera',
    role: 'SALES_REP',
    areaId: 'area-1',
  },
];

vi.mock('../hooks/useUsers', () => ({
  useUsers: () => ({
    users: mockUsers,
    loading: false,
  }),
}));

vi.mock('../api/credit-terms/credit-terms.hooks', () => ({
  useCreditTermsConfig: () => ({
    data: { defaultCreditDays: 30, defaultCreditLimit: 500000 },
  }),
}));

vi.mock('../components/ui/select', () => ({
  Select: ({
    children,
    value,
    onChange,
    disabled,
    ...rest
  }: React.SelectHTMLAttributes<HTMLSelectElement>) => (
    <select value={value} onChange={onChange} disabled={disabled} {...rest}>
      {children}
    </select>
  ),
}));

const listCustomersMock = vi.fn();
const createCustomerStep1Mock = vi.fn();
const completeCustomerStep2Mock = vi.fn();
const rejectCustomerMock = vi.fn();

vi.mock('../api/customers/customers.api', () => ({
  customersApi: {
    listCustomers: (...args: unknown[]) => listCustomersMock(...args),
    getCustomerById: vi.fn(),
    createCustomerStep1: (...args: unknown[]) => createCustomerStep1Mock(...args),
    completeCustomerStep2: (...args: unknown[]) => completeCustomerStep2Mock(...args),
    rejectCustomer: (...args: unknown[]) => rejectCustomerMock(...args),
  },
}));

function renderOnboarding() {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
      mutations: { retry: false },
    },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={['/customers/onboarding']}>
        <CustomerOnboardingPage />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe('Customer Two-Step Onboarding Fixes', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockRole = 'DIRECTOR';
    window.scrollTo = vi.fn();
    listCustomersMock.mockResolvedValue({
      data: [],
      meta: { total: 0, page: 1, pageSize: 100, totalPages: 1 },
    });
  });

  it('validates Sri Lankan landline format and placeholder without weakening mobile validation', async () => {
    renderOnboarding();

    const landlineInput = screen.getByPlaceholderText('e.g. 011 234 5678 or +94 11 234 5678');
    expect(landlineInput).toBeInTheDocument();

    const displayNameInput = screen.getByPlaceholderText('e.g. Lanka Electrical & Hardware Superstore');
    const primaryPhoneInput = screen.getByPlaceholderText('e.g. +94 77 123 4567 or 0771234567');
    const whatsappInput = screen.getByPlaceholderText('e.g. +94 77 123 4567');
    const addressInput = screen.getByPlaceholderText('e.g. 120 High Level Road, Kottawa');
    const areaSelect = screen.getByDisplayValue('Select Operational Area');

    fireEvent.change(areaSelect, { target: { value: 'area-1' } });
    fireEvent.change(displayNameInput, { target: { value: 'Colombo Hardware Mart' } });
    fireEvent.change(addressInput, { target: { value: '120 High Level Road, Kottawa' } });

    // Enter a landline in Primary Phone (must fail mobile check) and invalid area code in Secondary Phone
    fireEvent.change(primaryPhoneInput, { target: { value: '011 234 5678' } });
    fireEvent.change(whatsappInput, { target: { value: '011 278 1122' } });
    fireEvent.change(landlineInput, { target: { value: '012 234 5678' } });

    fireEvent.click(screen.getByRole('button', { name: /continue to assignment & commercial setup/i }));

    expect(
      await screen.findByText(/Enter a valid Sri Lankan mobile number/i),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/Enter a valid Sri Lankan WhatsApp mobile number/i),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/Enter a valid Sri Lankan landline/i),
    ).toBeInTheDocument();

    // Now enter valid Sri Lankan mobile numbers + valid Sri Lankan landline (011 234 5678)
    fireEvent.change(primaryPhoneInput, { target: { value: '077 123 4567' } });
    fireEvent.change(whatsappInput, { target: { value: '+94 71 234 5678' } });
    fireEvent.change(landlineInput, { target: { value: '011 234 5678' } });

    fireEvent.click(screen.getByRole('button', { name: /continue to assignment & commercial setup/i }));

    // Should advance cleanly to Step 2
    expect(await screen.findByText(/1\. Loyalty Tier & Staff Assignment/i)).toBeInTheDocument();
  });

  it('includes paymentTermNotes in Step 2 submission payload alongside Sri Lankan landline from Step 1', async () => {
    createCustomerStep1Mock.mockResolvedValueOnce({
      id: 'cust-new-1',
      displayName: 'Colombo Hardware Mart',
      status: 'DRAFT',
      approvalStage: 'PENDING_SALES_REVIEW',
    });

    completeCustomerStep2Mock.mockResolvedValueOnce({
      id: 'cust-new-1',
      customerCode: 'CN-CH-00001',
      displayName: 'Colombo Hardware Mart',
      paymentTermNotes: 'Net 30 days. PDC cheque within 7 days.',
      status: 'ACTIVE',
      approvalStage: 'APPROVED',
    });

    renderOnboarding();

    // Fill Step 1
    fireEvent.change(screen.getByDisplayValue('Select Operational Area'), {
      target: { value: 'area-1' },
    });
    fireEvent.change(
      screen.getByPlaceholderText('e.g. Lanka Electrical & Hardware Superstore'),
      { target: { value: 'Colombo Hardware Mart' } },
    );
    fireEvent.change(
      screen.getByPlaceholderText('e.g. +94 77 123 4567 or 0771234567'),
      { target: { value: '077 123 4567' } },
    );
    fireEvent.change(
      screen.getByPlaceholderText('e.g. 011 234 5678 or +94 11 234 5678'),
      { target: { value: '+94 11 234 5678' } },
    );
    fireEvent.change(
      screen.getByPlaceholderText('e.g. 120 High Level Road, Kottawa'),
      { target: { value: '120 High Level Road, Kottawa' } },
    );

    fireEvent.click(
      screen.getByRole('button', { name: /continue to assignment & commercial setup/i }),
    );

    // Fill Payment Term Notes in Step 2
    const paymentNotesInput = await screen.findByPlaceholderText(
      /Net 30 days\. Cheque realization within 7 days\./i,
    );
    fireEvent.change(paymentNotesInput, {
      target: { value: '  Net 30 days. PDC cheque within 7 days.  ' },
    });

    // Submit Step 2
    fireEvent.click(screen.getByRole('button', { name: /approve customer/i }));

    await waitFor(() => {
      expect(createCustomerStep1Mock).toHaveBeenCalledWith(
        expect.objectContaining({
          displayName: 'Colombo Hardware Mart',
          primaryContactNumber: '077 123 4567',
          secondaryContactNumber: '+94 11 234 5678',
          areaId: 'area-1',
        }),
      );
    });

    await waitFor(() => {
      expect(completeCustomerStep2Mock).toHaveBeenCalledWith(
        'cust-new-1',
        expect.objectContaining({
          areaId: 'area-1',
          areaManagerId: 'am-1',
          loyaltyLevel: 'NEW',
          creditPeriod: 30,
          creditLimit: 500000,
          paymentTermNotes: 'Net 30 days. PDC cheque within 7 days.',
          status: 'ACTIVE',
        }),
      );
    });
  });
});
