import { beforeEach, describe, it, expect, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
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
    openAudit('&status=VOIDED');
    expect(await screen.findByRole('button', { name: 'JE-1006' })).toBeDefined();
    expect(screen.queryByRole('button', { name: 'JE-1008' })).toBeNull();
    expect(screen.getByText('Reversed', { selector: 'span' })).toBeDefined();
    expect(screen.getByRole('button', { name: 'Export PDF' })).toBeEnabled();
  });
});
