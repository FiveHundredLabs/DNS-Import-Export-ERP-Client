import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { coaApi } from '../api/finance';
import { ManualJournalPage, type JournalTemplate } from '../features/finance/pages/journal/ManualJournalPage';
import { financeAccounts, financeManagerAuth, renderFinance, stubFinanceReads } from './financeUiFixtures';

vi.mock('../hooks/useAuth', () => ({ useAuth: () => financeManagerAuth }));
vi.mock('../hooks/useCustomers', () => ({ useCustomers: () => ({ customers: [] }) }));

const expense = { ...financeAccounts[4], id: 'expense', code: '5020', name: 'Operating Expenses - General' };
const protectedAccount = { ...financeAccounts[3], protectedPostingWorkflow: 'Supplier Payments and Bills' };
const savedTemplate: JournalTemplate = {
  id: 'custom-template',
  isCustom: true,
  name: 'Saved supplier accrual',
  memo: 'Legacy supplier accrual',
  description: 'Saved before manual account protection',
  lines: [
    { accountCode: '5020', accountName: expense.name, description: 'Expense', isDebit: true },
    { accountCode: protectedAccount.code, accountName: protectedAccount.name, description: 'Supplier payable', isDebit: false },
  ],
};

function openLibrary() {
  fireEvent.click(screen.getByRole('button', { name: 'Journal Templates' }));
  return within(screen.getByRole('dialog'));
}

describe('Journal Templates', () => {
  beforeEach(() => {
    localStorage.clear();
    stubFinanceReads([...financeAccounts.filter((account) => account.id !== protectedAccount.id), expense, protectedAccount]);
  });

  it('opens one searchable library without taking space from the journal', async () => {
    renderFinance(<ManualJournalPage />);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.queryByText('Quick Journal Presets:')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'New Template' })).toBeVisible();
    expect(screen.getByRole('button', { name: 'Save as Template' })).toBeDisabled();
    const library = openLibrary();
    expect(library.queryByRole('button', { name: 'New Template' })).not.toBeInTheDocument();
    expect(library.queryByRole('button', { name: 'Save as Template' })).not.toBeInTheDocument();
    expect(library.getByText('Operating Expense Payment')).toBeInTheDocument();
    expect(library.getByText('Fixed Asset Purchase')).toBeInTheDocument();
    expect(library.queryByText('Office Utilities Accrual')).not.toBeInTheDocument();
    expect(library.queryByText('Payroll & Statutory Accrual')).not.toBeInTheDocument();

    fireEvent.change(library.getByLabelText('Search journal templates'), { target: { value: '5020' } });
    expect(library.getByText('Operating Expense Payment')).toBeInTheDocument();
    expect(library.queryByText('Fixed Asset Purchase')).not.toBeInTheDocument();
    fireEvent.click(library.getByRole('button', { name: 'Clear template search' }));
    expect(library.getByText('Fixed Asset Purchase')).toBeInTheDocument();
    fireEvent.click(library.getByRole('button', { name: 'Close drawer' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('applies active accounts from the chart and leaves amounts for Finance to enter', async () => {
    renderFinance(<ManualJournalPage />);
    const library = openLibrary();
    const apply = library.getByRole('button', { name: 'Apply Operating Expense Payment' });
    await waitFor(() => expect(apply).toBeEnabled());
    fireEvent.click(apply);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.getByDisplayValue('Operating expense payment')).toBeInTheDocument();
    expect(screen.getByDisplayValue('Cash or bank payment')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Post Journal' })).toBeDisabled();
  });

  it('leaves the fixed asset account unselected for the user to choose', async () => {
    renderFinance(<ManualJournalPage />);
    const apply = openLibrary().getByRole('button', { name: 'Apply Fixed Asset Purchase' });
    await waitFor(() => expect(apply).toBeEnabled());
    fireEvent.click(apply);
    expect(screen.getByDisplayValue('Fixed asset acquisition')).toBeInTheDocument();
    expect(screen.getByText('Select GL Account...')).toBeInTheDocument();
    expect(screen.queryByText(/1510 - Fixed Asset/)).not.toBeInTheDocument();
  });

  it('preserves an existing custom template but blocks it until its protected account is replaced', async () => {
    localStorage.setItem('dns_finance_journal_templates', JSON.stringify([savedTemplate]));
    renderFinance(<ManualJournalPage />);
    const library = openLibrary();
    const apply = library.getByRole('button', { name: 'Apply Saved supplier accrual' });
    await library.findByText(/protected.*Supplier Payments and Bills/i);
    expect(apply).toBeDisabled();
    expect(JSON.parse(localStorage.getItem('dns_finance_journal_templates')!)).toEqual([savedTemplate]);

    fireEvent.click(library.getByRole('button', { name: 'Edit Saved supplier accrual' }));
    expect(screen.getByText('Edit Journal Entry Template')).toBeInTheDocument();
    const accounts = screen.getAllByTestId('template-line-account-select');
    fireEvent.keyDown(accounts[1], { key: 'Enter' });
    fireEvent.click(await screen.findByRole('option', { name: /^1010 - / }));
    fireEvent.click(screen.getByTestId('save-template-submit-button'));

    expect(await screen.findByRole('button', { name: 'Apply Saved supplier accrual' })).toBeEnabled();
    const [updated] = JSON.parse(localStorage.getItem('dns_finance_journal_templates')!);
    expect(updated.id).toBe(savedTemplate.id);
    expect(updated.lines.map((line: { accountCode: string }) => line.accountCode)).toEqual(['5020', '1010']);
  });

  it('disables a default template when an account is missing from the current chart', async () => {
    stubFinanceReads();
    renderFinance(<ManualJournalPage />);
    const library = openLibrary();
    expect(await library.findByText('Account 5020 is missing or inactive.')).toBeInTheDocument();
    expect(library.getByRole('button', { name: 'Apply Operating Expense Payment' })).toBeDisabled();
  });

  it('uses current account metadata even when a default account is on a later chart page', async () => {
    const bank = financeAccounts[0];
    const firstPage = [bank, ...Array.from({ length: 99 }, (_, index) => ({
      ...bank, id: `page-one-${index}`, code: `4${String(index).padStart(3, '0')}`,
    }))];
    vi.mocked(coaApi.getAccounts).mockImplementation(async (params) =>
      params?.page === 2 ? [expense] : firstPage);
    renderFinance(<ManualJournalPage />);
    const apply = openLibrary().getByRole('button', { name: 'Apply Operating Expense Payment' });
    await waitFor(() => expect(apply).toBeEnabled());
    expect(coaApi.getAccounts).toHaveBeenCalledWith({ page: 2, limit: 100 });
  });

  it('opens a blank template directly and keeps delete in the library', () => {
    localStorage.setItem('dns_finance_journal_templates', JSON.stringify([savedTemplate]));
    renderFinance(<ManualJournalPage />);
    const library = openLibrary();
    fireEvent.click(library.getByRole('button', { name: 'Delete Saved supplier accrual' }));
    fireEvent.click(screen.getByTestId('confirm-dialog-submit-btn'));
    expect(library.queryByText(savedTemplate.name)).not.toBeInTheDocument();
    expect(JSON.parse(localStorage.getItem('dns_finance_journal_templates')!)).toEqual([]);

    fireEvent.click(library.getByRole('button', { name: 'Close drawer' }));
    fireEvent.click(screen.getByRole('button', { name: 'New Template' }));
    expect(screen.getByText('Create Journal Entry Template')).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('save-template-submit-button'));
    expect(screen.getByText('Create Journal Entry Template')).toBeInTheDocument();
  });

  it('saves current journal lines directly and returns to the journal', async () => {
    renderFinance(<ManualJournalPage />);
    const apply = openLibrary().getByRole('button', { name: 'Apply Operating Expense Payment' });
    await waitFor(() => expect(apply).toBeEnabled());
    fireEvent.click(apply);

    fireEvent.click(screen.getByRole('button', { name: 'Save as Template' }));
    const editorTitle = screen.getByRole('heading', { name: 'Create Journal Entry Template' });
    expect(screen.getByDisplayValue('Operating expense payment Template')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Save Template', exact: true }));
    expect(editorTitle).not.toBeInTheDocument();
    expect(screen.queryByRole('dialog', { name: 'Journal Templates' })).not.toBeInTheDocument();

    const [template] = JSON.parse(localStorage.getItem('dns_finance_journal_templates')!);
    expect(template.lines.map((line: { accountCode: string }) => line.accountCode)).toEqual(['5020', '1010']);
  });
});
