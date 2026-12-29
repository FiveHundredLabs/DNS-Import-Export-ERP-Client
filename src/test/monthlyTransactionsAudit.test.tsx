import { beforeEach, describe, it, expect, vi } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useNavigate } from 'react-router-dom';
import { MonthlyTransactionsAuditPage } from '../features/finance/pages/reports/MonthlyTransactionsAuditPage';
import { financeRepository } from '../features/finance/api';

const reports = vi.hoisted(() => ({
  getAuditJournals: vi.fn((startDate: string, endDate: string) => financeRepository.getJournalEntries({ startDate, endDate })),
}));
vi.mock('../features/finance/hooks/useFinanceLedger', () => ({ useFinanceLedger: () => reports }));

function VoucherView() {
  const navigate = useNavigate();
  return <button type="button" onClick={() => navigate(-1)}>Return from voucher</button>;
}

function openAudit(query = '') {
  return render(
    <MemoryRouter initialEntries={[`/finance/reports/monthly-audit?month=2026-10${query}`]}>
      <Routes>
        <Route path="/finance/reports/monthly-audit" element={<MonthlyTransactionsAuditPage />} />
        <Route path="/finance/journal/new" element={<VoucherView />} />
      </Routes>
    </MemoryRouter>,
  );
}

describe('Monthly Transactions Audit', () => {
  beforeEach(async () => {
    await financeRepository.resetToDefaults();
    reports.getAuditJournals.mockClear();
  });

  it('defaults to all origins and shows newest vouchers first, including same-day postings', async () => {
    reports.getAuditJournals.mockImplementationOnce(async (startDate, endDate) => {
      const journals = await financeRepository.getJournalEntries({ startDate, endDate });
      const manual = journals.find((entry) => entry.entryNumber === 'JE-1008')!;
      const automated = journals.find((entry) => entry.entryNumber === 'JE-1006')!;
      return [
        { ...manual, date: '2026-10-02', createdAt: '2026-10-02T10:00:00Z' },
        { ...automated, date: '2026-10-03', createdAt: '2026-10-03T10:00:00Z' },
        { ...manual, id: 'newest', entryNumber: 'JE-1009', date: '2026-10-03', createdAt: '2026-10-03T12:00:00Z' },
      ];
    });
    openAudit();
    await screen.findByRole('button', { name: 'JE-1008' });
    expect(screen.getByRole('combobox', { name: 'Journal origin' })).toHaveTextContent('All origins');
    expect(screen.getAllByRole('button', { name: /^JE-/ }).map((button) => button.textContent)).toEqual([
      'JE-1009', 'JE-1006', 'JE-1008',
    ]);

    fireEvent.click(screen.getByRole('combobox', { name: 'Journal origin' }));
    fireEvent.click(screen.getByRole('option', { name: 'Manual' }));
    expect(screen.queryByRole('button', { name: 'JE-1006' })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Clear filters' }));
    expect(screen.getByRole('button', { name: 'JE-1006' })).toBeInTheDocument();
  });

  it('loads the requested month, filters its journals and clears the search without losing the month', async () => {
    openAudit('&origin=AUTOMATED&q=0105');
    expect((await screen.findByRole('button', { name: 'JE-1006' }))).toBeDefined();
    expect(reports.getAuditJournals).toHaveBeenCalledWith('2026-10-01', '2026-10-31T23:59:59.999Z');
    expect(screen.queryByRole('button', { name: 'JE-1008' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Clear filters' }));
    expect(await screen.findByRole('button', { name: 'JE-1008' })).toBeDefined();
    expect(screen.getByLabelText('Month')).toHaveValue('2026-10');
    expect(reports.getAuditJournals).toHaveBeenCalledTimes(1);
  });

  it('finds related parties by search and shows them only when expanded', async () => {
    const internalReference = 'e35ba854-f389-4ff3-9dda-064d625a358b';
    reports.getAuditJournals.mockImplementationOnce(async (startDate, endDate) => {
      const journals = await financeRepository.getJournalEntries({ startDate, endDate });
      return journals.map((journal) => journal.entryNumber === 'JE-1006' ? {
        ...journal,
        reference: internalReference,
        sourceDetails: [
          { label: 'Customer', value: 'Ceylon Hardware' },
          { label: 'Invoice', value: 'INVOICE-105' },
        ],
      } : journal);
    });
    openAudit('&origin=ALL&q=Ceylon%20Hardware');
    const voucher = await screen.findByRole('button', { name: 'JE-1006' });
    expect(voucher).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByText('Ceylon Hardware')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'JE-1008' })).not.toBeInTheDocument();

    fireEvent.click(voucher);
    const details = within(screen.getByRole('region', { name: 'Related parties and documents' }));
    expect(details.getByText('Ceylon Hardware')).toBeVisible();
    expect(details.getByText('INVOICE-105')).toBeVisible();
    expect(screen.queryByText(internalReference)).not.toBeInTheDocument();

    fireEvent.click(voucher);
    expect(screen.queryByRole('region', { name: 'Related parties and documents' })).not.toBeInTheDocument();
  });

  it('restores the expanded journal and active filters after opening its voucher', async () => {
    openAudit('&origin=AUTOMATED');
    const voucher = await screen.findByRole('button', { name: 'JE-1006' });
    fireEvent.click(voucher);
    expect(screen.getByRole('heading', { name: 'Journal lines' })).toBeDefined();
    fireEvent.click(screen.getByRole('link', { name: 'Open journal voucher' }));
    fireEvent.click(screen.getByRole('button', { name: 'Return from voucher' }));
    expect(await screen.findByRole('heading', { name: 'Journal lines' })).toBeDefined();
    expect(screen.getByRole('combobox', { name: 'Journal origin' })).toHaveTextContent('Automated');
  });

  it('filters reversed journals separately and exports the filtered set', async () => {
    await financeRepository.voidJournalEntry('je-1006', 'Reversed in audit test');
    openAudit('&origin=AUTOMATED&status=VOIDED');
    expect(await screen.findByRole('button', { name: 'JE-1006' })).toBeDefined();
    expect(screen.queryByRole('button', { name: 'JE-1008' })).toBeNull();
    expect(screen.getByText('Reversed', { selector: 'span' })).toBeDefined();
    expect(screen.getByRole('button', { name: 'Export PDF' })).toBeEnabled();
  });
});
