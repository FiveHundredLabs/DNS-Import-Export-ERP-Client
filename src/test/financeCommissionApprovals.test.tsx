import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { commissionsApi } from '../api/commissions/commissions.api';
import type { CommissionPeriodRecord } from '../api/commissions/commissions.types';
import { FinanceCommissionsPage } from '../features/finance/pages/FinanceCommissionsPage';
import { canAccessRoute } from '../rules/permissions';
import type { UserRole } from '../types/auth';

const auth = vi.hoisted(() => ({ role: 'FINANCE_MANAGER' as UserRole }));

vi.mock('../hooks/useAuth', () => ({
  useAuth: () => ({
    role: auth.role,
    currentUser: { role: auth.role },
    isAuthenticated: true,
  }),
}));
vi.mock('../api/commissions/commissions.api', () => ({
  commissionsApi: {
    listPeriods: vi.fn(),
    getPeriodReport: vi.fn(),
    submitPeriod: vi.fn(),
    approvePeriod: vi.fn(),
    listTargets: vi.fn(),
    updatePeriod: vi.fn(),
  },
}));
vi.mock('../hooks/useUsers', () => ({ useUsers: () => ({ users: [] }) }));
vi.mock('../hooks/useAreas', () => ({ useAreas: () => ({ areas: [] }) }));

let period: CommissionPeriodRecord;

function renderPage(path = '/finance/commissions') {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[path]}>
        <FinanceCommissionsPage />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

async function confirm(label: string) {
  const dialog = await screen.findByRole('alertdialog');
  fireEvent.click(within(dialog).getByRole('button', { name: label }));
}

describe('Finance commission workflow', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    auth.role = 'FINANCE_MANAGER';
    period = {
      id: 'period-1',
      label: 'November',
      startDate: '2020-11-01',
      endDate: '2020-12-01',
      status: 'OPEN',
      totalSalesVolume: 0,
      totalCollectionsVolume: 0,
      totalCommissionAmount: 0,
      beneficiariesCount: 0,
      createdById: 'manager',
      createdAt: '2020-11-01',
      updatedAt: '2020-11-01',
    };
    vi.mocked(commissionsApi.listPeriods).mockImplementation(async () => [
      period,
    ]);
    vi.mocked(commissionsApi.listTargets).mockImplementation(async () => ({
      period,
      items: [],
    }));
    vi.mocked(commissionsApi.getPeriodReport).mockImplementation(async () => ({
      period,
      isSnapshot: period.status !== 'OPEN',
      items: [],
      meta: { page: 1, limit: 25, total: 0, totalPages: 0 },
      summary: {
        totalSalesVolume: 0,
        totalCollectionsVolume: 0,
        totalCommissionAmount: 0,
        beneficiariesCount: 0,
        eligibleUsersCount: 0,
        topEarner: null,
      },
    }));
  });

  it('submits, approves and refreshes a period with the existing commission API', async () => {
    const otherPending = { ...period, id: 'period-2', label: 'October', status: 'PENDING_APPROVAL' as const };
    vi.mocked(commissionsApi.listPeriods).mockImplementation(async () => period.status === 'OPEN' ? [period] : [otherPending, period]);
    vi.mocked(commissionsApi.submitPeriod).mockImplementation(async () => {
      period = { ...period, status: 'PENDING_APPROVAL' };
      return period;
    });
    vi.mocked(commissionsApi.approvePeriod).mockImplementation(async () => {
      period = { ...period, status: 'APPROVED' };
      return period;
    });

    renderPage();
    const submit = await screen.findByRole('button', {
      name: 'Submit for Approval',
    });
    await waitFor(() => expect(submit).toBeEnabled());
    fireEvent.click(submit);
    await confirm('Submit for Approval');
    expect(commissionsApi.submitPeriod).toHaveBeenCalledWith('period-1');

    const approve = await screen.findByRole('button', {
      name: 'Approve Commissions',
    });
    await waitFor(() => expect(approve).toBeEnabled());
    fireEvent.click(approve);
    await confirm('Approve & Finalize');
    await screen.findByText('Approved · Frozen snapshot');
    expect(commissionsApi.approvePeriod).toHaveBeenCalledWith('period-1');
    expect(screen.getByRole('combobox', { name: 'Commission period' })).toHaveTextContent('November');
    expect(
      screen.queryByRole('button', { name: 'Approve Commissions' }),
    ).toBeNull();
    expect(screen.queryByRole('button', { name: /edit periods/i })).toBeNull();
  });

  it('does not silently substitute another period when an approval link is stale', async () => {
    renderPage('/finance/commissions?periodId=closed-link');
    expect(await screen.findByText('Commission period unavailable')).toBeInTheDocument();
    expect(commissionsApi.getPeriodReport).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Open available periods' }));
    expect(await screen.findByRole('button', { name: 'Submit for Approval' })).toBeInTheDocument();
  });

  it('keeps submission disabled until the period ends', async () => {
    period.endDate = '2099-01-01';
    renderPage();
    expect(
      await screen.findByRole('button', { name: 'Submit for Approval' }),
    ).toBeDisabled();
    expect(
      screen.getByText('Available for submission on 2099-01-01.'),
    ).toBeInTheDocument();
  });

  it('lets a Manager edit an open period through the existing update API', async () => {
    auth.role = 'MANAGER';
    vi.mocked(commissionsApi.updatePeriod).mockImplementation(
      async (_id, payload) => {
        period = { ...period, ...payload };
        return period;
      },
    );
    renderPage('/finance/commissions?tab=edit');
    fireEvent.click(await screen.findByTitle('Edit Open Period'));
    fireEvent.change(screen.getByDisplayValue('November'), {
      target: { value: 'November revised' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Save Period' }));
    await waitFor(() =>
      expect(commissionsApi.updatePeriod).toHaveBeenCalledWith('period-1', {
        label: 'November revised',
        startDate: '2020-11-01',
        endDate: '2020-12-01',
      }),
    );
  });

  it('limits Finance access to roles allowed by the approval API', () => {
    expect(canAccessRoute('FINANCE_OFFICER', '/finance/commissions')).toBe(
      false,
    );
    expect(canAccessRoute('SALES_MANAGER', '/finance/commissions')).toBe(false);
    expect(canAccessRoute('FINANCE_MANAGER', '/finance/commissions')).toBe(
      true,
    );
    expect(canAccessRoute('MANAGER', '/finance/commissions')).toBe(true);
    expect(canAccessRoute('DIRECTOR', '/finance/commissions')).toBe(true);

    auth.role = 'FINANCE_OFFICER';
    renderPage();
    expect(screen.getByRole('alert')).toHaveTextContent(
      'You do not have access',
    );
    expect(commissionsApi.listPeriods).not.toHaveBeenCalled();
  });
});
