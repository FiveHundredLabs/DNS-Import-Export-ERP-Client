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
  MANAGER: {
    id: 'mgr-1',
    name: 'Manager User',
    email: 'manager@dns.lk',
    role: 'MANAGER',
    phone: '+94771234560',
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

let mockCreditTermsConfig = { defaultCreditDays: 30, defaultCreditLimit: 500000 };

vi.mock('../api/credit-terms/credit-terms.hooks', () => ({
  useCreditTermsConfig: (options?: { enabled?: boolean }) => ({
    data: options?.enabled === false ? undefined : mockCreditTermsConfig,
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
const evaluateOnboardingTermsMock = vi.fn();
const rejectCustomerMock = vi.fn();

vi.mock('../api/customers/customers.api', () => ({
  customersApi: {
    listCustomers: (...args: unknown[]) => listCustomersMock(...args),
    getCustomerById: vi.fn(),
    createCustomerStep1: (...args: unknown[]) => createCustomerStep1Mock(...args),
    completeCustomerStep2: (...args: unknown[]) => completeCustomerStep2Mock(...args),
    evaluateOnboardingTerms: (...args: unknown[]) => evaluateOnboardingTermsMock(...args),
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
    mockCreditTermsConfig = { defaultCreditDays: 30, defaultCreditLimit: 500000 };
    window.scrollTo = vi.fn();
    listCustomersMock.mockResolvedValue({
      data: [],
      meta: { total: 0, page: 1, pageSize: 100, totalPages: 1 },
    });
    evaluateOnboardingTermsMock.mockImplementation(
      async (params: { creditPeriod?: number; creditLimit?: number; loyaltyLevel?: string }) => {
        const creditPeriod = Number(params.creditPeriod ?? 0);
        const creditLimit = Number(params.creditLimit ?? 0);
        const exceedsCreditDays = creditPeriod > mockCreditTermsConfig.defaultCreditDays;
        const exceedsCreditLimit = creditLimit > mockCreditTermsConfig.defaultCreditLimit;
        const isElevatedLoyalty = Boolean(params.loyaltyLevel && params.loyaltyLevel !== 'NEW');
        const requires = exceedsCreditDays || exceedsCreditLimit || isElevatedLoyalty;
        const isMgmt = mockRole === 'DIRECTOR' || mockRole === 'MANAGER';
        return {
          exceedsCreditDays,
          exceedsCreditLimit,
          isElevatedLoyalty,
          exceedsStandardConfig: requires,
          requiresManagementApproval: !isMgmt && requires,
          targetApprovalStage: isMgmt
            ? 'APPROVED'
            : requires
            ? creditLimit > mockCreditTermsConfig.defaultCreditLimit * 2 ||
              params.loyaltyLevel === 'PLATINUM'
              ? 'PENDING_DIRECTOR_APPROVAL'
              : 'PENDING_MANAGER_APPROVAL'
            : 'APPROVED',
          reasons: [],
        };
      },
    );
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

    // Submit Step 2 (single-step Approve & Create for Director/Manager)
    fireEvent.click(screen.getByRole('button', { name: /approve & create/i }));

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

  it('shows only a small informational note for Director/Manager when exceeding configured defaults and completes Approve & Create in one operation', async () => {
    mockRole = 'MANAGER';
    mockCreditTermsConfig = { defaultCreditDays: 20, defaultCreditLimit: 300000 };

    createCustomerStep1Mock.mockResolvedValueOnce({
      id: 'cust-mgr-1',
      displayName: 'Kandy Electro Hub',
      status: 'DRAFT',
      approvalStage: 'PENDING_SALES_REVIEW',
    });
    completeCustomerStep2Mock.mockResolvedValueOnce({
      id: 'cust-mgr-1',
      customerCode: 'CN-KE-00002',
      displayName: 'Kandy Electro Hub',
      status: 'ACTIVE',
      approvalStage: 'APPROVED',
    });

    renderOnboarding();

    // Fill Step 1
    fireEvent.change(screen.getByDisplayValue('Select Operational Area'), {
      target: { value: 'area-1' },
    });
    fireEvent.change(screen.getByPlaceholderText('e.g. Lanka Electrical & Hardware Superstore'), {
      target: { value: 'Kandy Electro Hub' },
    });
    fireEvent.change(screen.getByPlaceholderText('e.g. +94 77 123 4567 or 0771234567'), {
      target: { value: '077 222 3333' },
    });
    fireEvent.change(screen.getByPlaceholderText('e.g. 120 High Level Road, Kottawa'), {
      target: { value: '55 Peradeniya Road, Kandy' },
    });
    fireEvent.click(screen.getByRole('button', { name: /continue to assignment & commercial setup/i }));

    // Initially at configured defaults (20d / 300k / NEW) -> no informational note
    await screen.findByText(/1\. Loyalty Tier & Staff Assignment/i);
    expect(screen.queryByTestId('management-standard-config-note')).not.toBeInTheDocument();

    // Exceed dynamic defaults and select PLATINUM
    fireEvent.change(screen.getByDisplayValue('20'), { target: { value: '45' } });
    fireEvent.change(screen.getByDisplayValue('300000'), { target: { value: '800000' } });
    fireEvent.change(screen.getByTestId('loyalty-tier-select'), { target: { value: 'PLATINUM' } });

    const infoNote = screen.getByTestId('management-standard-config-note');
    expect(infoNote).toBeInTheDocument();
    expect(infoNote).toHaveTextContent(/exceed the standard configuration/i);
    expect(infoNote).toHaveTextContent(/45d vs 20d default/i);
    expect(infoNote).toHaveTextContent(/Platinum/i);

    // Button is enabled and labeled "Approve & Create"
    const approveAndCreateBtn = screen.getByRole('button', { name: /approve & create/i });
    expect(approveAndCreateBtn).toBeEnabled();
    fireEvent.click(approveAndCreateBtn);

    await waitFor(() => {
      expect(createCustomerStep1Mock).toHaveBeenCalledTimes(1);
      expect(completeCustomerStep2Mock).toHaveBeenCalledWith(
        'cust-mgr-1',
        expect.objectContaining({
          loyaltyLevel: 'PLATINUM',
          creditPeriod: 45,
          creditLimit: 800000,
          status: 'ACTIVE',
        }),
      );
    });
  });

  it('routes Sales Manager non-NEW loyalty submission for approval and prevents duplicate Step 1 creation on retry', async () => {
    mockRole = 'SALES_MANAGER';
    const { toast } = await import('sonner');

    createCustomerStep1Mock.mockResolvedValueOnce({
      id: 'cust-sm-draft',
      displayName: 'Galle Hardware Ltd',
      status: 'DRAFT',
      approvalStage: 'PENDING_SALES_REVIEW',
    });
    // Simulate a transient failure on first Step 2 attempt, then escalation success on retry
    completeCustomerStep2Mock
      .mockRejectedValueOnce(new Error('Temporary network error'))
      .mockResolvedValueOnce({
        id: 'cust-sm-draft',
        customerCode: null,
        displayName: 'Galle Hardware Ltd',
        loyaltyLevel: 'PREMIUM',
        status: 'DRAFT',
        approvalStage: 'PENDING_MANAGER_APPROVAL',
      });

    renderOnboarding();

    fireEvent.change(screen.getByDisplayValue('Select Operational Area'), {
      target: { value: 'area-1' },
    });
    fireEvent.change(screen.getByPlaceholderText('e.g. Lanka Electrical & Hardware Superstore'), {
      target: { value: 'Galle Hardware Ltd' },
    });
    fireEvent.change(screen.getByPlaceholderText('e.g. +94 77 123 4567 or 0771234567'), {
      target: { value: '077 555 6666' },
    });
    fireEvent.change(screen.getByPlaceholderText('e.g. 120 High Level Road, Kottawa'), {
      target: { value: '12 Fort Road, Galle' },
    });
    fireEvent.click(screen.getByRole('button', { name: /continue to assignment & commercial setup/i }));

    await screen.findByText(/1\. Loyalty Tier & Staff Assignment/i);

    // Select PREMIUM loyalty -> shows approval notice and Submit for Approval button
    fireEvent.change(screen.getByTestId('loyalty-tier-select'), { target: { value: 'PREMIUM' } });
    expect(screen.getByTestId('sales-manager-approval-notice')).toBeInTheDocument();
    const submitForApprovalBtn = screen.getByRole('button', { name: /submit for approval/i });
    fireEvent.click(submitForApprovalBtn);

    await waitFor(() => {
      expect(toast.error).toHaveBeenCalledWith('Temporary network error');
    });

    // Retry submission -> must reuse existing draft ID without calling createStep1 a second time
    fireEvent.click(screen.getByRole('button', { name: /submit for approval/i }));

    await waitFor(() => {
      expect(createCustomerStep1Mock).toHaveBeenCalledTimes(1);
      expect(completeCustomerStep2Mock).toHaveBeenCalledTimes(2);
      expect(completeCustomerStep2Mock).toHaveBeenLastCalledWith(
        'cust-sm-draft',
        expect.objectContaining({ loyaltyLevel: 'PREMIUM' }),
      );
      expect(toast.success).toHaveBeenCalledWith(
        expect.stringMatching(/submitted for Manager\/Director approval/i),
      );
    });
  });

  it('lists PENDING_MANAGER_APPROVAL items in the Special queue and lets Director Approve & Create in one click without recreating Step 1', async () => {
    mockRole = 'DIRECTOR';
    listCustomersMock.mockResolvedValue({
      data: [
        {
          id: 'cust-escalated-1',
          customerCode: null,
          displayName: 'Escalated Dealer Co',
          companyName: 'Escalated Dealer (Pvt) Ltd',
          primaryContactNumber: '+94771234567',
          registrationAddress: '10 Main St, Colombo',
          areaId: 'area-1',
          areaManagerId: 'am-1',
          salesRepId: 'rep-1',
          loyaltyLevel: 'PREMIUM',
          creditPeriod: 45,
          creditLimit: 750000,
          status: 'DRAFT',
          approvalStage: 'PENDING_MANAGER_APPROVAL',
          area: { id: 'area-1', areaName: 'Colombo North' },
        },
      ],
      meta: { total: 1, page: 1, pageSize: 100, totalPages: 1 },
    });
    completeCustomerStep2Mock.mockResolvedValueOnce({
      id: 'cust-escalated-1',
      customerCode: 'CN-ED-00009',
      displayName: 'Escalated Dealer Co',
      status: 'ACTIVE',
      approvalStage: 'APPROVED',
    });

    renderOnboarding();

    // Switch to Special tab and click the escalated customer
    const specialTab = await screen.findByRole('button', { name: /special/i });
    fireEvent.click(specialTab);

    const cardTitle = await screen.findByText('Escalated Dealer Co');
    fireEvent.click(cardTitle);

    // Step 2 opens automatically with informational note and Approve & Create button
    expect(await screen.findByTestId('management-standard-config-note')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /approve & create/i }));

    await waitFor(() => {
      expect(createCustomerStep1Mock).not.toHaveBeenCalled();
      expect(completeCustomerStep2Mock).toHaveBeenCalledWith(
        'cust-escalated-1',
        expect.objectContaining({
          areaManagerId: 'am-1',
          loyaltyLevel: 'PREMIUM',
          creditPeriod: 45,
          creditLimit: 750000,
          status: 'ACTIVE',
        }),
      );
    });
  });

  it('triggers Director/Manager approval UI and routing for Sales Manager when credit days OR credit limit independently exceed configured defaults (with NEW loyalty)', async () => {
    mockRole = 'SALES_MANAGER';
    mockCreditTermsConfig = { defaultCreditDays: 45, defaultCreditLimit: 1000000 };
    const { toast } = await import('sonner');

    listCustomersMock.mockResolvedValue({
      data: [
        {
          id: 'cust-pending-sm',
          customerCode: null,
          displayName: 'Matara Hardware',
          companyName: 'Matara Hardware (Pvt) Ltd',
          primaryContactNumber: '+94771234567',
          registrationAddress: '20 Beach Rd, Matara',
          areaId: 'area-1',
          areaManagerId: 'am-1',
          loyaltyLevel: 'NEW',
          status: 'DRAFT',
          approvalStage: 'PENDING_SALES_REVIEW',
          area: { id: 'area-1', areaName: 'Colombo North' },
        },
      ],
      meta: { total: 1, page: 1, pageSize: 100, totalPages: 1 },
    });

    completeCustomerStep2Mock.mockResolvedValueOnce({
      id: 'cust-pending-sm',
      customerCode: null,
      displayName: 'Matara Hardware',
      loyaltyLevel: 'NEW',
      creditPeriod: 30,
      creditLimit: 2000000000,
      status: 'DRAFT',
      approvalStage: 'PENDING_DIRECTOR_APPROVAL',
    });

    renderOnboarding();

    const pendingCard = await screen.findByText('Matara Hardware');
    fireEvent.click(pendingCard);

    await screen.findByText(/1\. Loyalty Tier & Staff Assignment/i);

    // Initially 30d / 500k / NEW (within configured 45d / 1M) -> no approval banner, green Submit Commercial Terms
    await waitFor(() => {
      expect(evaluateOnboardingTermsMock).toHaveBeenCalled();
    });
    expect(screen.queryByTestId('sales-manager-approval-notice')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Submit Commercial Terms' })).toBeInTheDocument();

    // Case 1: Exceed ONLY credit days (60 > 45), keep credit limit within default (500k <= 1M) and loyalty NEW
    fireEvent.change(screen.getByDisplayValue('30'), { target: { value: '60' } });

    const daysNotice = await screen.findByTestId('sales-manager-approval-notice');
    expect(daysNotice).toHaveTextContent(/requested credit days exceed the configured default limit/i);
    expect(screen.getByRole('button', { name: /submit for approval/i })).toBeInTheDocument();

    // Reset credit days back to 30 (within 45d) -> banner clears
    fireEvent.change(screen.getByDisplayValue('60'), { target: { value: '30' } });
    await waitFor(() => {
      expect(screen.queryByTestId('sales-manager-approval-notice')).not.toBeInTheDocument();
    });

    // Case 2: Exceed ONLY credit limit (2,000,000,000 > 1,000,000), keep credit days 30 <= 45 and loyalty NEW
    fireEvent.change(screen.getByDisplayValue('500000'), { target: { value: '2000000000' } });

    const limitNotice = await screen.findByTestId('sales-manager-approval-notice');
    expect(limitNotice).toHaveTextContent(/requested credit limit exceeds the configured default limit/i);
    const submitForApprovalBtn = screen.getByRole('button', { name: /submit for approval/i });
    fireEvent.click(submitForApprovalBtn);

    await waitFor(() => {
      expect(completeCustomerStep2Mock).toHaveBeenCalledWith(
        'cust-pending-sm',
        expect.objectContaining({
          loyaltyLevel: 'NEW',
          creditPeriod: 30,
          creditLimit: 2000000000,
        }),
      );
      expect(toast.success).toHaveBeenCalledWith(
        expect.stringMatching(/submitted for Manager\/Director approval/i),
      );
    });
  });
});
