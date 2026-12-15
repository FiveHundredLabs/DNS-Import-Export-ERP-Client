import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { coaApi, journalsApi } from '../api/finance';
import type { JournalEntry } from '../api/finance/journals/journals.types';
import { suppliersApi } from '../api/suppliers/suppliers.api';
import { ManualJournalPage } from '../features/finance/pages/journal/ManualJournalPage';

vi.mock('../hooks/useAuth', () => ({ useAuth: () => ({ isAuthenticated: true, currentUser: { role: 'FINANCE_MANAGER' } }) }));
vi.mock('../hooks/useCustomers', () => ({ useCustomers: () => ({ customers: [] }) }));

const draft: JournalEntry = {
  id: 'draft-1', entryNumber: 'JE-001', sourceType: 'MANUAL', status: 'DRAFT',
  transactionDate: '2026-12-12', description: 'Original draft', idempotencyKey: 'MANUAL-REF',
  totalDebit: '125.00', totalCredit: '125.00', isOpeningBalance: false,
  createdAt: '2026-12-12', updatedAt: '2026-12-12',
  lines: [
    { id: 'line-1', journalEntryId: 'draft-1', accountId: 'expense', account: { id: 'expense', code: '5020', name: 'Expenses' }, debit: '125', credit: '0', description: null },
    { id: 'line-2', journalEntryId: 'draft-1', accountId: 'bank', account: { id: 'bank', code: '1010', name: 'Bank' }, debit: '0', credit: '125', description: null },
  ],
};

function openJournal(path = '/finance/journal/new?id=draft-1') {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={[path]}>
        <ManualJournalPage />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe('Finance journal draft review', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    vi.spyOn(coaApi, 'getAccounts').mockResolvedValue([]);
    vi.spyOn(suppliersApi, 'list').mockResolvedValue({
      data: [], meta: { page: 1, pageSize: 100, total: 0, totalPages: 0 },
    });
    vi.spyOn(journalsApi, 'list').mockResolvedValue([]);
  });

  it('shows manual vouchers even when newer automated entries fill the first unfiltered page', async () => {
    const automated = Array.from({ length: 100 }, (_, index): JournalEntry => ({
      ...draft,
      id: `automated-${index}`,
      entryNumber: `AUTO-${index}`,
      sourceType: 'SALES_INVOICE',
      status: 'POSTED',
      transactionDate: '2026-12-13',
    }));
    const journalRows = [...automated, draft];
    vi.mocked(journalsApi.list).mockImplementation(async ({ sourceType, limit } = {}) =>
      journalRows.filter((journal) => !sourceType || journal.sourceType === sourceType).slice(0, limit),
    );

    openJournal('/finance/journal/new');

    expect(await screen.findByRole('button', { name: draft.entryNumber })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'AUTO-0' })).not.toBeInTheDocument();
  });

  it('updates and posts the same reopened draft', async () => {
    vi.spyOn(journalsApi, 'getById').mockResolvedValue(draft);
    const update = vi.spyOn(journalsApi, 'updateDraft').mockResolvedValue(draft);
    const post = vi.spyOn(journalsApi, 'postDraft').mockResolvedValue({ ...draft, status: 'POSTED' });
    const direct = vi.spyOn(journalsApi, 'postDirect');
    openJournal();

    fireEvent.change(await screen.findByDisplayValue(draft.description), { target: { value: 'Updated draft memo' } });
    expect(screen.getByDisplayValue('MANUAL-REF')).toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: 'Post Journal', exact: true }));
    const confirmation = await screen.findByRole('alertdialog');
    fireEvent.click(within(confirmation).getByRole('button', { name: 'Post Journal', exact: true }));

    await waitFor(() => expect(post).toHaveBeenCalledWith(draft.id));
    expect(update).toHaveBeenCalledWith(draft.id, expect.objectContaining({ description: 'Updated draft memo' }));
    expect(update.mock.invocationCallOrder[0]).toBeLessThan(post.mock.invocationCallOrder[0]);
    expect(direct).not.toHaveBeenCalled();
  });

  it('opens an already reversed journal as read-only', async () => {
    vi.spyOn(journalsApi, 'getById').mockResolvedValue({ ...draft, status: 'REVERSED' });
    openJournal();

    expect(await screen.findByDisplayValue(draft.description)).toBeDisabled();
    expect(screen.queryByRole('button', { name: 'Post Journal', exact: true })).not.toBeInTheDocument();
  });
});
