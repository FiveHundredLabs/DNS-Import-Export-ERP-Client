import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { ProfitLossPage } from '../features/finance/pages/reports/ProfitLossPage';
import { BalanceSheetPage } from '../features/finance/pages/reports/BalanceSheetPage';
import { TrialBalancePage } from '../features/finance/pages/reports/TrialBalancePage';
import { GeneralLedgerPage } from '../features/finance/pages/reports/GeneralLedgerPage';
import { VatSummaryPage } from '../features/finance/pages/reports/VatSummaryPage';
import { financeRepository } from '../features/finance/api';

const reports = vi.hoisted(() => ({
  accounts: [] as Awaited<ReturnType<typeof financeRepository.getAccounts>>,
  getProfitLoss: (params: Parameters<typeof financeRepository.getProfitLossReport>[0]) => financeRepository.getProfitLossReport(params),
  getBalanceSheet: (date: string) => financeRepository.getBalanceSheetReport(date),
  getTrialBalance: (date: string) => financeRepository.getTrialBalanceReport(date),
  getGeneralLedger: (id: string, params: Parameters<typeof financeRepository.getGeneralLedgerReport>[1]) => financeRepository.getGeneralLedgerReport(id, params),
  getVatSummary: (params: Parameters<typeof financeRepository.getVatSummaryReport>[0]) => financeRepository.getVatSummaryReport(params),
}));
vi.mock('../features/finance/hooks/useFinanceLedger', () => ({ useFinanceLedger: () => reports }));

describe('Phase F-4: Core Financial Reporting Suite UI & Math Auditing', () => {
  beforeEach(async () => {
    await financeRepository.resetToDefaults();
    reports.accounts = await financeRepository.getAccounts();
  });

  const renderWithRouter = (ui: React.ReactElement) => {
    return render(<MemoryRouter initialEntries={['/finance/reports?startDate=2026-10-01&endDate=2026-10-31&asOf=2026-10-31']}>{ui}</MemoryRouter>);
  };

  it('renders Profit & Loss statement and computes Gross & Net Profit', async () => {
    renderWithRouter(<ProfitLossPage />);

    expect(screen.getByText('Profit & Loss (P&L) Statement')).toBeDefined();

    await waitFor(() => {
      expect(screen.getByText('1. Operating Revenue')).toBeDefined();
      expect(screen.getByText('2. Direct Cost of Goods Sold (COGS)')).toBeDefined();
      expect(screen.getByText('3. Operating Expenses & Overheads')).toBeDefined();
      expect(screen.getByText(/Gross Operating Profit/i)).toBeDefined();
      expect(screen.getByText(/Net Operating Profit \(Bottom Line\)/i)).toBeDefined();
    });
  });

  it('renders Balance Sheet and validates equation Assets = Liabilities + Equity', async () => {
    renderWithRouter(<BalanceSheetPage />);

    expect(screen.getByText('Balance Sheet Statement')).toBeDefined();

    await waitFor(() => {
      expect(screen.getByText(/Balance Sheet Reconciled/i)).toBeDefined();
      expect(screen.getByText('Balanced')).toBeDefined();
      expect(screen.getAllByText(/Current Assets/i).length).toBeGreaterThan(0);
      expect(screen.getAllByText(/Current Liabilities/i).length).toBeGreaterThan(0);
    });
  });

  it('renders Trial Balance and verifies zero net variance', async () => {
    renderWithRouter(<TrialBalancePage />);

    expect(screen.getByRole('heading', { name: 'Trial Balance Statement' })).toBeDefined();
    expect(screen.getByLabelText('As of date')).toBeDefined();
    expect(screen.queryByLabelText('Start date')).toBeNull();

    await waitFor(() => {
      expect(screen.getByText(/Debit and credit totals match/i)).toBeDefined();
      expect(screen.getByText('Total Trial Balance')).toBeDefined();
    });
  });

  it('renders General Ledger Explorer with account statement', async () => {
    renderWithRouter(<GeneralLedgerPage />);

    expect(screen.getByText('General Ledger Explorer')).toBeDefined();

    await waitFor(() => {
      expect(screen.getByText('Opening Balance')).toBeDefined();
      expect(screen.getByText('Closing Balance')).toBeDefined();
    });
  });

  it('renders the VAT ledger summary with document exports', async () => {
    renderWithRouter(<VatSummaryPage />);

    expect(screen.getByRole('heading', { name: 'VAT Summary' })).toBeDefined();

    await waitFor(() => {
      expect(screen.getByText('Net input VAT')).toBeDefined();
      expect(screen.getByText('Net output VAT')).toBeDefined();
      expect(screen.getByText('Net VAT position')).toBeDefined();
      expect(screen.getByRole('button', { name: 'Export Excel' })).toBeEnabled();
    });
  });
});
