import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { apiGet, apiPost } from '../api/client';
import { BankReconciliationPage } from '../features/finance/pages/reconciliation/BankReconciliationPage';

const fixtures = vi.hoisted(() => ({
  bank: { id: 'bank-id', code: '1010', name: 'Operating Bank', accountClass: 'ASSET', accountSubType: 'Bank', isActive: true, currentBalance: 100 },
  refresh: vi.fn(),
}));

vi.mock('../api/client', () => ({
  apiGet: vi.fn(),
  apiPost: vi.fn(),
  extractErrorMessage: (error: Error) => error.message,
}));

vi.mock('../features/finance/hooks/useFinanceLedger', () => ({
  useFinanceLedger: () => ({ accounts: [fixtures.bank], fetchAccounts: fixtures.refresh }),
}));

const session = {
  id: 'session-id',
  financeAccountId: fixtures.bank.id,
  statementEndingDate: '2026-12-08',
  statementEndingBalance: '100',
  status: 'IN_PROGRESS',
};

function workspace(isCleared: boolean) {
  return {
    session,
    metrics: {
      beginningBalance: '0', statementEndingBalance: '100', glBookBalance: '100',
      clearedBalance: isCleared ? '100' : '0', difference: isCleared ? '0' : '100',
      clearedDeposits: isCleared ? '100' : '0', clearedPayments: '0',
      unrealizedDepositsCount: isCleared ? 0 : 1, unrealizedDepositsTotal: isCleared ? '0' : '100',
      unpresentedChequesCount: 0, unpresentedChequesTotal: '0', isBalanced: isCleared,
    },
    transactions: [{
      journalLineId: 'line-id', entryNumber: 'JV-42', transactionDate: session.statementEndingDate,
      description: 'Bank deposit', debit: '100', credit: '0', isCleared,
    }],
  };
}

function renderPage() {
  return render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MemoryRouter><BankReconciliationPage /></MemoryRouter>
    </QueryClientProvider>,
  );
}

describe('manual bank reconciliation API workflow', () => {
  beforeEach(() => {
    vi.resetAllMocks();
  });

  it('starts with a server session and rereads the saved clearance on resume', async () => {
    let opened = false;
    let cleared = false;
    vi.mocked(apiGet).mockImplementation(async (url) => {
      if (url.endsWith('/history')) return opened ? [session] : [];
      return workspace(cleared);
    });
    vi.mocked(apiPost).mockImplementation(async (url) => {
      if (url.endsWith('/session')) {
        opened = true;
        return { session, isResumed: false };
      }
      cleared = true;
      return workspace(cleared);
    });

    renderPage();
    fireEvent.change(screen.getByLabelText('Statement ending date'), { target: { value: session.statementEndingDate } });
    fireEvent.change(screen.getByLabelText('Statement ending balance'), { target: { value: '100' } });
    fireEvent.click(screen.getByRole('button', { name: 'Start Reconciliation' }));
    const checkbox = await screen.findByRole('checkbox', { name: 'Clear JV-42' });
    expect(checkbox).not.toBeChecked();
    expect(screen.getByRole('button', { name: 'Reconcile Account' })).toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: 'Clear All Visible' }));
    await waitFor(() => expect(checkbox).toBeChecked());
    expect(apiPost).toHaveBeenCalledWith(
      '/finance/reconciliation/session/session-id/clear',
      { journalLineIds: ['line-id'], action: 'CLEAR' },
      expect.anything(),
    );
    expect(screen.getByRole('button', { name: 'Reconcile Account' })).toBeEnabled();

    fireEvent.click(screen.getByRole('button', { name: 'Back to setup' }));
    fireEvent.click(await screen.findByRole('button', { name: /^Resume / }));
    expect(await screen.findByRole('checkbox', { name: 'Clear JV-42' })).toBeChecked();
  });

  it('keeps clearance unchanged if saving fails', async () => {
    vi.mocked(apiGet).mockImplementation(async (url) => url.endsWith('/history') ? [session] : workspace(false));
    vi.mocked(apiPost).mockRejectedValue(new Error('Unable to save clearance'));
    renderPage();
    fireEvent.click(await screen.findByRole('button', { name: /^Resume / }));
    const checkbox = await screen.findByRole('checkbox', { name: 'Clear JV-42' });
    fireEvent.click(checkbox);
    await waitFor(() => expect(apiPost).toHaveBeenCalled());
    expect(checkbox).not.toBeChecked();
    expect(screen.getByRole('button', { name: 'Reconcile Account' })).toBeDisabled();
  });

  it('shows the signed difference separately from the statement and cash-book balances', async () => {
    const data = workspace(true);
    vi.mocked(apiGet).mockImplementation(async (url) => url.endsWith('/history') ? [session] : {
      ...data,
      metrics: {
        ...data.metrics,
        statementEndingBalance: '100',
        clearedBalance: '125',
        difference: '-25',
        glBookBalance: '150',
        isBalanced: false,
      },
    });
    renderPage();
    fireEvent.click(await screen.findByRole('button', { name: /^Resume / }));

    expect(await screen.findByText('ERP cash-book balance at cut-off')).toBeVisible();
    expect(await screen.findByText('LKR 150.00')).toBeVisible();
    expect(screen.getByText('-LKR 25.00')).toBeVisible();
    expect(screen.getByText('Cleared ERP balance is above the statement')).toBeVisible();
    expect(screen.getByText('Statement balance adjusted for outstanding items')).toBeVisible();
    expect(screen.getByRole('button', { name: 'Reconcile Account' })).toBeDisabled();
  });
});
