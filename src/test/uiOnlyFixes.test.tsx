import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { InvoiceListPage } from '../features/invoices/InvoiceListPage';
import { CustomerListPage } from '../features/customers/CustomerListPage';
import { CommissionConfigPage } from '../features/commissions/CommissionConfigPage';
import { Sidebar } from '../components/common/Sidebar';
import { ReportHeaderNav } from '../features/finance/pages/reports/ReportHeaderNav';
import type { UserRole } from '../types/auth';

let mockRole: UserRole = 'DIRECTOR';

vi.mock('../hooks/useAuth', () => ({
  useAuth: () => ({
    role: mockRole,
    currentUser: { id: 'u-1', name: 'Test User', email: 'test@dns.lk', role: mockRole, phone: '', isActive: true },
    rawUser: { id: 'u-1', name: 'Test User', email: 'test@dns.lk', role: mockRole, phone: '', isActive: true },
    isAuthenticated: true,
    isInitializing: false,
    hasPermission: () => true,
    canAccessRoute: () => true,
  }),
}));

vi.mock('../hooks/useFavorites', () => ({
  useFavorites: () => ({
    isFavorite: () => false,
    toggleFavorite: vi.fn(),
  }),
}));

vi.mock('../api/invoices/invoices.hooks', () => ({
  useInvoices: () => ({
    data: { data: [], meta: { total: 0, page: 1, totalPages: 1 } },
    isPending: false,
    isError: false,
    isPlaceholderData: false,
    refetch: vi.fn(),
  }),
}));

vi.mock('../hooks/useCustomers', () => ({
  useCustomers: () => ({
    customers: [],
    loading: false,
    error: null,
    refetch: vi.fn(),
    createCustomer: vi.fn(),
    updateCustomer: vi.fn(),
    deleteCustomer: vi.fn(),
    setFilters: vi.fn(),
  }),
}));

vi.mock('../api/commissions/commissions.hooks', () => ({
  useCommissionConfigs: () => ({ data: [], isLoading: false, isError: false }),
  useCommissionPeriodSchedule: () => ({ data: { recurringDayOfMonth: 1 }, isLoading: false, isError: false, refetch: vi.fn() }),
  useCommissionPeriods: () => ({ data: [], isLoading: false, isError: false }),
  useDeactivateCommissionConfig: () => ({ mutateAsync: vi.fn(), isPending: false }),
  useUpdateCommissionPeriodSchedule: () => ({ mutateAsync: vi.fn(), isPending: false }),
  useUpsertCommissionConfig: () => ({ mutateAsync: vi.fn(), isPending: false }),
  useCommissionTargets: () => ({ data: [], isLoading: false, isError: false }),
  useUpsertCommissionTarget: () => ({ mutateAsync: vi.fn(), isPending: false }),
  useCommissionReport: () => ({ data: null, isLoading: false, isError: false }),
}));

vi.mock('../features/commissions/CommissionSalesTargetsPanel', () => ({
  CommissionSalesTargetsPanel: () => <div data-testid="targets-panel" />,
}));

vi.mock('../features/commissions/CommissionReportTab', () => ({
  CommissionReportTab: () => <div data-testid="commission-report-tab" />,
}));

vi.mock('../features/customers/CustomerCreateModal', () => ({
  CustomerCreateModal: () => null,
}));

describe('UI-Only Fixes Verification', () => {
  beforeEach(() => {
    mockRole = 'DIRECTOR';
  });

  describe('1. Invoice Page Responsiveness', () => {
    it('renders responsive From Date and To Date filters without fixed overflowing 160px grid tracks', () => {
      const { container } = render(
        <MemoryRouter initialEntries={['/invoices']}>
          <InvoiceListPage />
        </MemoryRouter>,
      );

      const startInput = screen.getByLabelText('Start date');
      const endInput = screen.getByLabelText('End date');
      expect(startInput).toHaveClass('w-full', 'min-w-0');
      expect(endInput).toHaveClass('w-full', 'min-w-0');
      expect(screen.getByText('From Date')).toBeInTheDocument();
      expect(screen.getByText('To Date')).toBeInTheDocument();
      expect(container.innerHTML).not.toContain('160px_160px');
    });
  });

  describe('2. Finance Reports UI Navigation for Director and Manager', () => {
    it.each<UserRole>(['DIRECTOR', 'MANAGER'])(
      'keeps Finance Reports highlighted in Sidebar and returns Back to Reports Hub to /reports/finance for %s',
      (role) => {
        mockRole = role;
        render(
          <MemoryRouter initialEntries={['/finance/reports/pnl']}>
            <Sidebar isOpen={true} onClose={vi.fn()} />
            <ReportHeaderNav />
          </MemoryRouter>,
        );

        const financeReportsLink = screen.getByRole('link', { name: 'Finance Reports' });
        expect(financeReportsLink).toHaveAttribute('href', '/reports/finance');
        expect(financeReportsLink.parentElement?.className).toContain('bg-slate-100');

        const backToHubLink = screen.getByRole('link', { name: /Back to Reports Hub/i });
        expect(backToHubLink).toHaveAttribute('href', '/reports/finance');
      },
    );

    it('keeps Back to Reports Hub pointing to /finance/reports for FINANCE_MANAGER', () => {
      mockRole = 'FINANCE_MANAGER';
      render(
        <MemoryRouter initialEntries={['/finance/reports/pnl']}>
          <ReportHeaderNav />
        </MemoryRouter>,
      );

      const backToHubLink = screen.getByRole('link', { name: /Back to Reports Hub/i });
      expect(backToHubLink).toHaveAttribute('href', '/finance/reports');
    });
  });

  describe('3. Commission Configuration Finance Approval Link', () => {
    it.each<UserRole>(['DIRECTOR', 'MANAGER'])(
      'does not render Open Finance commission approvals link for %s',
      (role) => {
        mockRole = role;
        render(
          <MemoryRouter initialEntries={['/commissions']}>
            <CommissionConfigPage />
          </MemoryRouter>,
        );

        expect(screen.queryByRole('link', { name: /Open Finance commission approvals/i })).not.toBeInTheDocument();
      },
    );

    it('retains Open Finance commission approvals link for FINANCE_MANAGER', () => {
      mockRole = 'FINANCE_MANAGER';
      render(
        <MemoryRouter initialEntries={['/commissions']}>
          <CommissionConfigPage />
        </MemoryRouter>,
      );

      expect(screen.getByRole('link', { name: /Open Finance commission approvals/i })).toHaveAttribute(
        'href',
        '/finance/commissions',
      );
    });
  });

  describe('4. Customer Master Breadcrumb for Finance Users', () => {
    it.each<UserRole>(['FINANCE_MANAGER', 'FINANCE_OFFICER'])(
      'removes Sales & Orders breadcrumb for %s and displays only Customer Master',
      (role) => {
        mockRole = role;
        render(
          <MemoryRouter initialEntries={['/customers']}>
            <CustomerListPage />
          </MemoryRouter>,
        );

        expect(screen.queryByText('Sales & Orders')).not.toBeInTheDocument();
        expect(screen.getByRole('heading', { name: 'Customer Master' })).toBeInTheDocument();
      },
    );

    it('keeps Sales & Orders breadcrumb for non-Finance roles', () => {
      mockRole = 'SALES_MANAGER';
      render(
        <MemoryRouter initialEntries={['/customers']}>
          <CustomerListPage />
        </MemoryRouter>,
      );

      expect(screen.getByRole('link', { name: 'Sales & Orders' })).toHaveAttribute('href', '/orders');
    });
  });
});
