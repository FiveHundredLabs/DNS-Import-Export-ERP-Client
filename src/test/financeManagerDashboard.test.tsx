import { pdcKeys } from '../api/finance/pdc/pdc.hooks';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { journalKeys, reportsKeys } from '../api/finance';
import { grnKeys } from '../api/grns/grns.hooks';
import { invoicePaymentKeys } from '../api/invoice-payments';
import { FinanceManagerDashboard } from '../features/dashboard/FinanceManagerDashboard';
import { FinanceDashboardPage } from '../features/finance/pages/FinanceDashboardPage';
import { financeReportPeriods } from '../features/finance/components/FinanceOperatingTrend';
import type { DashboardRange } from '../api/dashboards/dashboards.types';
import { formatCurrency } from '../utils/formatters';

const auth = vi.hoisted(() => ({ role: 'FINANCE_MANAGER' }));
vi.mock('../hooks/useAuth', () => ({ useAuth: () => auth }));

const handoverKey = [...invoicePaymentKeys.all, 'finance-handovers', 1, 'PENDING', undefined];
function seedPeriod(range: DashboardRange, netProfit: string) {
  const periods = financeReportPeriods(range);
  const report = {
    revenue: { total: '10000' }, grossProfit: '1000', costOfGoodsSold: { total: '9000' },
    operatingExpenses: { total: '2500' }, netProfit,
  };
  for (const { startDate, endDate } of periods) {
    client.setQueryData(reportsKeys.profitLoss({ startDate, endDate }), {
      ...report, startDate, endDate,
    });
  }
  const startDate = periods[0].startDate;
  const endDate = periods[periods.length - 1].endDate;
  client.setQueryData(reportsKeys.profitLoss({ startDate, endDate }), { ...report, startDate, endDate });
}
const journalKey = [...journalKeys.lists(), 'paginated', { page: 1, limit: 4, status: 'DRAFT', sourceType: 'MANUAL' }];

let client: QueryClient;

beforeEach(() => {
  auth.role = 'FINANCE_MANAGER';
  client = new QueryClient({ defaultOptions: { queries: { retry: false, retryOnMount: false, refetchOnMount: false } } });
  seedPeriod('30d', '-1500');
  const today = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Colombo' }).format(new Date());
  client.setQueryData(pdcKeys.list({ view: 'IN_HAND', startDate: today, page: 1, limit: 5 }), {
    items: [{ id: 'pdc1', chequeNumber: 'A/123', chequeDate: today, amount: '750', drawerBank: 'Bank' }],
  });
  client.setQueryData(reportsKeys.balanceSheet(), {
    asAtDate: '2026-12-12',
    assets: { accounts: [
      { accountCode: '1010', netAmount: '60000' },
      { accountCode: '1020', netAmount: '40000' },
    ] },
    liabilities: { accounts: [{ accountCode: '2110', netAmount: '20000' }] },
    summary: { totalAssets: '100000', totalLiabilities: '20000', totalEquity: '80000', totalLiabilitiesAndEquity: '100000', isBalanced: true },
  });
  client.setQueryData(handoverKey, {
    groups: [{
      handoverNumber: 'HO-17',
      items: [
        { status: 'PENDING', handoverStatus: 'HANDOVER_REQUESTED', paymentMethod: 'CASH', amount: '3500' },
        { status: 'APPROVED', handoverStatus: 'HANDED_OVER', paymentMethod: 'CASH', amount: '2000' },
      ],
    }],
    hasNextPage: true,
  });
  client.setQueryData(grnKeys.list({ page: 1, limit: 4, statuses: 'SUBMITTED,APPROVED' }), {
    data: [{ id: 'grn-12', grnNumber: 'GRN-12', supplierName: 'Test Supplier' }], meta: { total: 7 },
  });
  client.setQueryData(grnKeys.list({ page: 1, limit: 4, status: 'COSTED' }), {
    data: [], meta: { total: 0 },
  });
  client.setQueryData(journalKey, {
    data: [{ id: 'draft-42', entryNumber: 'JV-42', description: 'Month-end accrual' }], meta: { total: 5 },
  });
});

afterEach(() => client.clear());

function renderDashboard(workspace = false) {
  render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[workspace ? '/finance/dashboard' : '/']} future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
        <Routes>
          <Route path="/" element={<FinanceManagerDashboard />} />
          <Route path="/finance/dashboard" element={<FinanceDashboardPage />} />
          <Route path="/finance/income" element={<h1>Income Desk</h1>} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe('Finance Overview', () => {
  it.each([{ route: 'home', workspace: false }, { route: 'finance workspace', workspace: true }])(
    'shows signed ledger figures and pending work on the $route',
    ({ workspace }) => {
      renderDashboard(workspace);
      expect(screen.getByRole('link', { name: /Due today.*A\/123/ })).toHaveAttribute(
        'href', '/finance/ar/pdc-vault?search=A%2F123',
      );

      expect(screen.getByRole('heading', { name: 'Finance Overview' })).toBeInTheDocument();
      const operating = screen.getByRole('region', { name: 'Operating performance' });
      expect(within(operating).getAllByText(formatCurrency(-1500)).length).toBeGreaterThan(0);
      expect(within(operating).getByText('Net profit / loss by period')).toBeInTheDocument();
      const costMix = screen.getByRole('region', { name: 'Cost breakdown' });
      expect(within(costMix).getByText('78.3%')).toBeInTheDocument();
      expect(within(costMix).getByText('21.7%')).toBeInTheDocument();
      expect(screen.getByText('Balance sheet reconciles')).toBeInTheDocument();

      const handovers = screen.getByRole('region', { name: 'Payment handovers awaiting review' });
      expect(within(handovers).getByRole('link', { name: /HO-17/ })).toHaveAttribute('href', '/finance/income?tab=handovers&handover=HO-17&handoverPage=1');
      expect(within(handovers).getByText(formatCurrency(3500))).toBeInTheDocument();
      expect(within(handovers).queryByText('1 pending')).not.toBeInTheDocument();

      const costing = screen.getByRole('region', { name: 'GRNs awaiting costing' });
      expect(within(costing).getByText('7 pending')).toBeInTheDocument();
      expect(within(costing).getByRole('link', { name: /GRN-12/ })).toHaveAttribute('href', '/finance/ap/bills?grnId=grn-12&view=detail');
      expect(screen.queryByRole('region', { name: 'GRNs awaiting pricing and posting' })).not.toBeInTheDocument();
      expect(screen.getByRole('link', { name: /JV-42/ })).toHaveAttribute('href', '/finance/journal/new?id=draft-42');
      expect(screen.getByRole('link', { name: 'More journals' })).toHaveAttribute('href', `${workspace ? '/finance/dashboard' : '/'}?journalPage=2#finance-pending-heading`);
      expect(screen.queryByRole('button', { name: /post manual journal|reconcile bank|pay suppliers/i })).not.toBeInTheDocument();
      expect(screen.queryByRole('link', { name: /post manual journal|reconcile bank|pay suppliers/i })).not.toBeInTheDocument();
    },
  );

  it('replaces the empty cards with one confirmation when all queues are clear', () => {
    client.setQueryData(handoverKey, { groups: [], hasNextPage: false });
    client.setQueryData(grnKeys.list({ page: 1, limit: 4, statuses: 'SUBMITTED,APPROVED' }), {
      data: [], meta: { total: 0 },
    });
    client.setQueryData(journalKey, { data: [], meta: { total: 0 } });
    renderDashboard();

    const work = screen.getByRole('region', { name: 'Finance queues' });
    expect(within(work).getByRole('status')).toHaveTextContent('All caught up');
    expect(within(work).queryAllByRole('region')).toHaveLength(0);
  });

  it('keeps retry and pending work visible when a queue cannot be checked', () => {
    const costingKey = grnKeys.list({ page: 1, limit: 4, statuses: 'SUBMITTED,APPROVED' });
    client.setQueryData(handoverKey, { groups: [], hasNextPage: false });
    client.getQueryCache().find({ queryKey: costingKey, exact: true })?.setState({
      status: 'error', data: undefined, error: new Error('Costing queue unavailable'),
    });
    renderDashboard();

    const work = screen.getByRole('region', { name: 'Needs attention' });
    const costing = within(work).getByRole('region', { name: 'GRNs awaiting costing' });
    expect(within(costing).getByRole('alert')).toHaveTextContent('Could not load this data.');
    expect(within(costing).getByRole('button', { name: 'Retry' })).toBeInTheDocument();
    expect(within(work).getByRole('link', { name: /JV-42/ })).toBeInTheDocument();
    expect(within(work).queryByText('All caught up')).not.toBeInTheDocument();
    expect(within(work).queryByRole('region', { name: 'Pending handover amounts' })).not.toBeInTheDocument();
  });

  it('changes the live report window and chart series without filtering current queues', () => {
    seedPeriod('7d', '2400');
    renderDashboard();

    const dates = screen.getByRole('group', { name: 'Dashboard date range' });
    expect(within(dates).getByRole('button', { name: '30D' })).toHaveAttribute('aria-pressed', 'true');
    fireEvent.click(within(dates).getByRole('button', { name: '7D' }));
    expect(within(dates).getByRole('button', { name: '7D' })).toHaveAttribute('aria-pressed', 'true');

    const chart = screen.getByRole('region', { name: 'Operating performance' });
    fireEvent.click(within(chart).getByRole('button', { name: 'Net profit' }));
    expect(within(chart).getByRole('button', { name: 'Net profit' })).toHaveAttribute('aria-pressed', 'true');
    expect(within(chart).queryByText('Net profit / loss by period')).not.toBeInTheDocument();
    expect(within(chart).getAllByText(formatCurrency(2400)).length).toBeGreaterThan(0);
    expect(within(chart).queryByRole('columnheader', { name: 'Revenue' })).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: /HO-17/ })).toBeInTheDocument();
    expect(screen.getByText('Balance sheet reconciles')).toBeInTheDocument();
  });

  it('shows signed costs without inventing donut shares for a credit', () => {
    const periods = financeReportPeriods('30d');
    const key = reportsKeys.profitLoss({ startDate: periods[0].startDate, endDate: periods.at(-1)!.endDate });
    client.setQueryData<Record<string, unknown>>(key, (report) => ({
      ...report, operatingExpenses: { total: '-2500' },
    }));
    renderDashboard();
    const mix = screen.getByRole('region', { name: 'Cost breakdown' });
    expect(within(mix).getByText(formatCurrency(-2500))).toBeInTheDocument();
    expect(within(mix).getByText('Share percentages are unavailable for negative amounts.')).toBeInTheDocument();
    expect(within(mix).queryByText(/%$/)).not.toBeInTheDocument();
  });

  it('shows additional pending journals without leaving the dashboard', () => {
    client.setQueryData(
      [...journalKeys.lists(), 'paginated', { page: 2, limit: 4, status: 'DRAFT', sourceType: 'MANUAL' }],
      { data: [{ id: 'draft-43', entryNumber: 'JV-43' }], meta: { total: 5 } },
    );
    renderDashboard();
    fireEvent.click(screen.getByRole('link', { name: 'More journals' }));

    expect(screen.getByRole('link', { name: /JV-43/ })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Previous journals' })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'More journals' })).not.toBeInTheDocument();
  });

  it('shows officers the payment breakdown and their authorized queues', () => {
    auth.role = 'FINANCE_OFFICER';
    renderDashboard();

    const amounts = screen.getByRole('region', { name: 'Pending handover amounts' });
    expect(within(amounts).getByText(formatCurrency(3500))).toBeInTheDocument();
    expect(within(amounts).getByText(/on the first page/)).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'GRNs awaiting costing' })).toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'Operating performance' })).not.toBeInTheDocument();
    expect(screen.queryByRole('region', { name: /manual journals|GRNs awaiting pricing/i })).not.toBeInTheDocument();
  });

  it('keeps the Finance workspace redirect for officers', () => {
    auth.role = 'FINANCE_OFFICER';
    renderDashboard(true);
    expect(screen.getByRole('heading', { name: 'Income Desk' })).toBeInTheDocument();
  });

  it('keeps pending records visible when a financial report fails', () => {
    const [{ startDate, endDate }] = financeReportPeriods('30d');
    client.getQueryCache().find({ queryKey: reportsKeys.profitLoss({ startDate, endDate }), exact: true })?.setState({
      status: 'error',
      data: undefined,
      error: new Error('Report unavailable'),
    });
    renderDashboard();

    expect(within(screen.getByRole('region', { name: 'Operating performance' })).getByRole('alert')).toHaveTextContent('Could not load the operating trend.');
    expect(screen.getByRole('link', { name: /HO-17/ })).toBeInTheDocument();
    expect(screen.getByText('Balance sheet reconciles')).toBeInTheDocument();
  });
});
