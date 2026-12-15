import { describe, it, expect, afterEach, beforeEach, vi } from 'vitest';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { periodLockService } from '../features/finance/services/periodLockService';
import { FinancialPeriodLockPage } from '../features/finance/pages/settings/FinancialPeriodLockPage';
import { fiscalPeriodsApi, type FiscalMonth, type FiscalPeriod } from '../api/finance';

vi.mock('../hooks/useAuth', () => ({
  useAuth: () => ({ hasPermission: (permission: string) => permission === 'finance:voucher_approve' }),
}));

describe('Financial Period Closing & Financial Year Locking (/finance/settings/closing)', () => {
  beforeEach(() => {
    periodLockService.reset();
  });
  afterEach(() => vi.restoreAllMocks());

  describe('1. Monthly Period Closing Configuration & Edit/Void Prevention', () => {
    it('configures monthly closing date and prevents editing and voiding of past transactions on or before that date', () => {
      // Configure monthly closing date to 2026-10-31
      periodLockService.setMonthlyClosing(true, '2026-10-31', '2026-10-15');

      const config = periodLockService.getConfig();
      expect(config.enabled).toBe(true);
      expect(config.standardLockDate).toBe('2026-10-31');
      expect(config.adminLockDate).toBe('2026-10-15');

      // Date on or before standard closing date (2026-10-20) for standard clerks:
      // Cannot post, cannot edit, cannot void
      expect(periodLockService.isDateLocked('2026-10-20')).toBe(true);
      expect(() => {
        periodLockService.assertCanEditOrVoid('2026-10-20', 'CLERK');
      }).toThrow(/Cannot edit or void past transactions on or before the closing date/i);

      // Date on or before admin hard cut-off (2026-10-10) for Finance Managers:
      // Blocked from editing or voiding
      expect(periodLockService.isDateLocked('2026-10-10', 'FINANCE_MANAGER')).toBe(true);
      expect(() => {
        periodLockService.assertCanEditOrVoid('2026-10-10', 'FINANCE_MANAGER');
      }).toThrow(/closed financial period/i);

      // Transaction date after closing date (2026-11-05):
      // Open period - Allowed to post, edit, void
      expect(periodLockService.isDateLocked('2026-11-05')).toBe(false);
      expect(() => {
        periodLockService.assertCanEditOrVoid('2026-11-05', 'CLERK');
      }).not.toThrow();
      expect(() => {
        periodLockService.assertCanEditOrVoid('2026-11-05', 'FINANCE_MANAGER');
      }).not.toThrow();
    });

    it('canEditOrVoid helper returns structured status and reason', () => {
      periodLockService.setMonthlyClosing(true, '2026-09-30', '2026-09-30');

      const pastResult = periodLockService.canEditOrVoid('2026-09-15');
      expect(pastResult.allowed).toBe(false);
      expect(pastResult.reason).toContain('Cannot edit or void');

      const futureResult = periodLockService.canEditOrVoid('2026-10-01');
      expect(futureResult.allowed).toBe(true);
      expect(futureResult.reason).toBeUndefined();
    });
  });

  describe('2. Financial Year Locking Architecture', () => {
    it('locks an entire fiscal year and freezes all past transactions in that year', () => {
      // Explicitly lock Fiscal Year 2025
      periodLockService.lockFiscalYear(2025, '2025-12-31');

      const config = periodLockService.getConfig();
      expect(config.financialYearLockEnabled).toBe(true);
      expect(config.lockedFiscalYears).toContain(2025);
      expect(periodLockService.isFiscalYearLocked(2025)).toBe(true);
      expect(periodLockService.isFiscalYearLocked('2025-06-15')).toBe(true);

      // Any transaction in 2025 is strictly blocked against posting, editing, or voiding
      expect(() => {
        periodLockService.assertNotLocked('2025-03-20', 'FINANCE_MANAGER');
      }).toThrow(/locked financial year/i);

      expect(() => {
        periodLockService.assertCanEditOrVoid('2025-03-20', 'FINANCE_MANAGER');
      }).toThrow(/locked financial year/i);

      // FY 2026 remains open
      expect(periodLockService.isFiscalYearLocked(2026)).toBe(false);
    });

    it('allows unlocking a fiscal year when authorized', () => {
      periodLockService.lockFiscalYear(2024);
      expect(periodLockService.isFiscalYearLocked(2024)).toBe(true);

      periodLockService.unlockFiscalYear(2024);
      expect(periodLockService.isFiscalYearLocked(2024)).toBe(false);
    });
  });

  describe('3. Financial Period Lock Page UI Integration', () => {
    it('locks and reopens a month using only the monthly endpoints', async () => {
      const fiscalPeriod: FiscalPeriod = {
        id: 'fy-2026', name: 'FY 2026', startDate: '2026-01-01', endDate: '2026-12-31',
        status: 'OPEN', isYearEnd: true, createdAt: '2026-01-01', updatedAt: '2026-01-01',
      };
      const month: FiscalMonth = {
        month: '2026-01', startDate: '2026-01-01', endDate: '2026-01-31',
        status: 'OPEN', lockedByMonth: false, lockReason: null,
      };
      let current = month;
      vi.spyOn(fiscalPeriodsApi, 'getMonthAutoLock').mockResolvedValue({ enabled: false, dayOfMonth: 5 });
      vi.spyOn(fiscalPeriodsApi, 'listPage').mockResolvedValue({
        data: [fiscalPeriod], meta: { page: 1, pageSize: 20, total: 1 },
      });
      vi.spyOn(fiscalPeriodsApi, 'listMonths').mockImplementation(async () => [current]);
      const lock = vi.spyOn(fiscalPeriodsApi, 'lockMonth').mockImplementation(async () => {
        current = { ...month, status: 'HARD_LOCKED', lockedByMonth: true };
        return current;
      });
      const reopen = vi.spyOn(fiscalPeriodsApi, 'reopenMonth').mockImplementation(async () => {
        current = month;
        return current;
      });
      const close = vi.spyOn(fiscalPeriodsApi, 'executeYearEndClose');

      render(
        <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
          <MemoryRouter><FinancialPeriodLockPage /></MemoryRouter>
        </QueryClientProvider>
      );
      fireEvent.click(await screen.findByRole('button', { name: 'Monthly locks' }));
      fireEvent.click(await screen.findByRole('button', { name: 'Lock January 2026' }));
      fireEvent.click(screen.getByRole('button', { name: 'Save status' }));
      expect(lock).not.toHaveBeenCalled();
      fireEvent.click(screen.getByRole('button', { name: 'Confirm', exact: true }));
      expect(await screen.findByRole('button', { name: 'Reopen January 2026' })).toBeInTheDocument();
      expect(lock).toHaveBeenCalledWith(fiscalPeriod.id, month.month, undefined);

      fireEvent.click(screen.getByRole('button', { name: 'Reopen January 2026' }));
      expect(screen.getByRole('button', { name: 'Save status' })).toBeDisabled();
      fireEvent.change(screen.getByLabelText(/Reason \(required/), { target: { value: 'Approved correction' } });
      fireEvent.click(screen.getByRole('button', { name: 'Save status' }));
      fireEvent.click(screen.getByRole('button', { name: 'Approve & Proceed' }));
      expect(await screen.findByRole('button', { name: 'Lock January 2026' })).toBeInTheDocument();
      expect(reopen).toHaveBeenCalledWith(fiscalPeriod.id, month.month, 'Approved correction');
      expect(close).not.toHaveBeenCalled();
    });

    it('saves a previous-month lock schedule through the Finance API', async () => {
      vi.spyOn(fiscalPeriodsApi, 'listPage').mockResolvedValue({
        data: [], meta: { page: 1, pageSize: 20, total: 0 },
      });
      vi.spyOn(fiscalPeriodsApi, 'getMonthAutoLock').mockResolvedValue({ enabled: false, dayOfMonth: 5 });
      const save = vi.spyOn(fiscalPeriodsApi, 'setMonthAutoLock').mockImplementation(async (settings) => settings);
      render(
        <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
          <MemoryRouter><FinancialPeriodLockPage /></MemoryRouter>
        </QueryClientProvider>
      );
      const toggle = await screen.findByRole('checkbox', { name: 'Automatically lock the previous month' });
      expect(toggle).not.toBeChecked();
      fireEvent.click(toggle);
      fireEvent.change(screen.getByRole('spinbutton', { name: 'Day of the month' }), { target: { value: '8' } });
      fireEvent.click(screen.getByRole('button', { name: 'Save schedule' }));
      await waitFor(() => expect(save.mock.calls[0]?.[0]).toEqual({ enabled: true, dayOfMonth: 8 }));
      await waitFor(() => expect(screen.getByRole('button', { name: 'Save schedule' })).toBeDisabled());
    });

    it('previews the API closing journal, waits for confirmation and refreshes the closed period', async () => {
      const fiscalPeriod: FiscalPeriod = {
        id: 'fy-2026',
        name: 'FY 2026',
        startDate: '2026-01-01',
        endDate: '2026-12-31',
        status: 'OPEN',
        isYearEnd: true,
        createdAt: '2026-01-01',
        updatedAt: '2026-01-01',
      };
      const closed: FiscalPeriod = { ...fiscalPeriod, status: 'CLOSED' };
      vi.spyOn(fiscalPeriodsApi, 'getMonthAutoLock').mockResolvedValue({ enabled: false, dayOfMonth: 5 });
      const meta = { page: 1, pageSize: 20, total: 1, totalPages: 1 };
      let current = fiscalPeriod;
      const list = vi.spyOn(fiscalPeriodsApi, 'listPage').mockImplementation(async () => ({
        data: [current],
        meta,
      }));
      const preview = vi.spyOn(fiscalPeriodsApi, 'previewYearEndClose').mockResolvedValue({
        fiscalPeriod,
        accounts: [{ id: 'income', code: '4000', name: 'Sales Revenue', debit: '2500', credit: '0' }],
        netProfit: '2500',
      });
      const close = vi.spyOn(fiscalPeriodsApi, 'executeYearEndClose').mockImplementation(async () => {
        current = closed;
        return {
          fiscalPeriod: closed,
          closingJournal: { id: 'journal-1', entryNumber: 'JE-CLOSE-2026' },
          netProfit: '2500',
          accountsCleared: 1,
        };
      });

      render(
        <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
          <MemoryRouter><FinancialPeriodLockPage /></MemoryRouter>
        </QueryClientProvider>
      );

      expect(screen.getByRole('heading', { name: 'Fiscal Periods & Year-End Close' })).toBeInTheDocument();
      fireEvent.click(await screen.findByRole('button', { name: 'Preview year-end close' }));
      expect(await screen.findByText('4000 · Sales Revenue')).toBeInTheDocument();
      expect(preview).toHaveBeenCalledWith(fiscalPeriod.id, expect.any(AbortSignal));

      fireEvent.click(screen.getByRole('button', { name: 'Finalize year-end close' }));
      expect(close).not.toHaveBeenCalled();
      fireEvent.click(screen.getByRole('button', { name: 'Confirm', exact: true }));

      expect(await screen.findByText('FY 2026 closed with journal JE-CLOSE-2026.')).toBeInTheDocument();
      expect(close).toHaveBeenCalledTimes(1);
      expect(close).toHaveBeenCalledWith(fiscalPeriod.id);
      await waitFor(() => {
        expect(list).toHaveBeenCalledTimes(2);
        expect(screen.getByText('CLOSED', { exact: true })).toBeInTheDocument();
      });
      expect(screen.queryByRole('button', { name: 'Preview year-end close' })).not.toBeInTheDocument();
    });
  });
});
