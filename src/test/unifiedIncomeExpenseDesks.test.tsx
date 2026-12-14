import { describe, it, expect, afterEach, beforeEach, vi } from 'vitest';
import React from 'react';
import { render as renderWithTestingLibrary, screen, fireEvent, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import { IncomeDeskPage } from '../features/finance/pages/IncomeDeskPage';
import { ExpenseDeskPage } from '../features/finance/pages/ExpenseDeskPage';
import { PaymentCollectionPage } from '../features/payments/PaymentCollectionPage';
import { Sidebar } from '../components/common/Sidebar';
import { arService } from '../features/finance/services/arService';
import { apService } from '../features/finance/services/apService';
import { invoicePaymentsApi } from '../api/invoice-payments';
import type { InvoicePaymentRecord } from '../api/invoice-payments';
import { financeRepository } from '../features/finance/api';

function render(ui: React.ReactElement) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return renderWithTestingLibrary(<QueryClientProvider client={client}>{ui}</QueryClientProvider>);
}

// Mock Auth Context
let mockCurrentUser = {
  id: 'usr-fin-mgr',
  username: 'fin_mgr',
  role: 'FINANCE_MANAGER',
  name: 'Frank Finance Manager',
};

vi.mock('../hooks/useAuth', () => ({
  useAuth: () => ({
    currentUser: mockCurrentUser,
    user: mockCurrentUser,
    isAuthenticated: true,
    role: mockCurrentUser.role,
    hasPermission: () => true,
    canAccessRoute: () => true,
  }),
}));

describe('Unified Income & Expense Desks & Navigation Grouping Overhaul', () => {
  beforeEach(async () => {
    mockCurrentUser = {
      id: 'usr-fin-mgr',
      username: 'fin_mgr',
      role: 'FINANCE_MANAGER',
      name: 'Frank Finance Manager',
    };
    await financeRepository.resetToDefaults();
    arService.reset();
    apService.reset();
  });

  describe('1. Unified Income Desk (/finance/income)', () => {
    const handoverNumber = 'HND-20261209-ABCDE';
    const payments: InvoicePaymentRecord[] = ['1', '2'].map((number) => ({
      id: `payment-${number}`,
      invoiceId: `invoice-${number}`,
      invoice: { id: `invoice-${number}`, invoiceNumber: `INV-900${number}`, customerName: 'Test Customer' },
      paymentNumber: `REC-900${number}`,
      paymentMethod: 'CASH',
      amount: 5000,
      status: 'PENDING',
      handoverNumber,
      handoverStatus: 'HANDOVER_REQUESTED',
      handoverRequestedAt: '2026-12-09T09:00:00Z',
      collectedBy: 'collector',
      collector: { id: 'collector', fullName: 'Nimal Perera', displayName: 'Nimal' },
      collectionDate: '2026-12-09T08:00:00Z',
      createdAt: '2026-12-09T08:00:00Z',
      updatedAt: '2026-12-09T09:00:00Z',
    }));

    afterEach(() => {
      vi.restoreAllMocks();
    });

    async function openHandover(items = payments, path = '/finance/income?tab=handovers') {
      vi.spyOn(invoicePaymentsApi, 'listFinanceHandoverCollectors').mockResolvedValue([
        { id: 'collector', fullName: 'Nimal Perera' },
        { id: 'manager', fullName: 'Sanduni Silva' },
      ]);
      const list = vi.spyOn(invoicePaymentsApi, 'listFinanceHandovers').mockResolvedValue({
        groups: [{ handoverNumber, items }],
        hasNextPage: false,
      });
      render(
        <MemoryRouter initialEntries={[path]}>
          <Routes>
            <Route path="/finance/income" element={<IncomeDeskPage />} />
          </Routes>
        </MemoryRouter>
      );
      await screen.findByText(handoverNumber);
      return list;
    }

    it('groups real queue results by handover and shows the invoice allocations when expanded', async () => {
      const list = await openHandover();
      expect(list).toHaveBeenCalledWith(1, 'PENDING', expect.any(AbortSignal), undefined, undefined);
      expect(screen.getByRole('button', { name: 'Finance handovers' })).toBeInTheDocument();
      expect(screen.getByText('Handed over by Nimal Perera')).toBeVisible();
      expect(screen.getByText('INV-9001')).toBeVisible();
      expect(screen.getByText('INV-9002')).toBeVisible();
      expect(screen.getByText('2 pending')).toBeInTheDocument();
      list.mockRestore();
    });

    it('filters handovers by user and resets to page one', async () => {
      const list = await openHandover(payments, '/finance/income?tab=handovers&handoverPage=2');
      expect(list).toHaveBeenLastCalledWith(2, 'PENDING', expect.any(AbortSignal), undefined, undefined);
      const filter = await screen.findByRole('combobox', { name: 'Filter by user' });
      fireEvent.keyDown(filter, { key: 'Enter' });
      expect(await screen.findByRole('option', { name: 'Nimal Perera' })).toBeVisible();
      fireEvent.click(screen.getByRole('option', { name: 'Sanduni Silva' }));
      await waitFor(() =>
        expect(list).toHaveBeenLastCalledWith(1, 'PENDING', expect.any(AbortSignal), undefined, 'manager'),
      );
      fireEvent.keyDown(filter, { key: 'Enter' });
      fireEvent.click(await screen.findByRole('option', { name: 'All users' }));
      await waitFor(() =>
        expect(list).toHaveBeenLastCalledWith(1, 'PENDING', expect.any(AbortSignal), undefined, undefined),
      );
    });

    it('approves only the chosen invoice allocation', async () => {
      const approve = vi.spyOn(invoicePaymentsApi, 'approve').mockResolvedValue({ ...payments[1], status: 'APPROVED' });
      const list = await openHandover();
      fireEvent.click(screen.getByRole('button', { name: 'Approve INV-9002' }));
      fireEvent.click(screen.getByRole('button', { name: 'Confirm approval' }));
      await waitFor(() => expect(approve).toHaveBeenCalledWith('payment-2', { handoverNumber }));
      expect(approve).toHaveBeenCalledTimes(1);
      list.mockRestore();
      approve.mockRestore();
    });

    it('requires a reason and rejects only the chosen invoice allocation', async () => {
      const reject = vi.spyOn(invoicePaymentsApi, 'reject').mockResolvedValue({ ...payments[0], status: 'REJECTED' });
      const list = await openHandover();
      fireEvent.click(screen.getByRole('button', { name: 'Reject INV-9001' }));
      const confirm = screen.getByRole('button', { name: 'Confirm rejection' });
      expect(confirm).toBeDisabled();
      fireEvent.change(screen.getByLabelText('Rejection reason'), { target: { value: 'Cash was short' } });
      expect(confirm).toBeDisabled();
      fireEvent.click(screen.getByRole('radio', { name: /Reject payment/ }));
      fireEvent.click(confirm);
      await waitFor(() => expect(reject).toHaveBeenCalledWith('payment-1', { rejectionReason: 'Cash was short', disposition: 'REJECT_PAYMENT', handoverNumber }));
      expect(reject).toHaveBeenCalledTimes(1);
      list.mockRestore();
      reject.mockRestore();
    });

    it('returns payment for correction without rejecting the collection', async () => {
      const reject = vi.spyOn(invoicePaymentsApi, 'reject').mockResolvedValue({
        ...payments[0],
        status: 'PENDING',
        handoverStatus: 'NOT_HANDED_OVER',
      });
      const list = await openHandover();
      fireEvent.click(screen.getByRole('button', { name: 'Reject INV-9001' }));
      fireEvent.click(screen.getByRole('radio', { name: /Return for correction/ }));
      fireEvent.change(screen.getByLabelText('Rejection reason'), { target: { value: 'Fix the cash count' } });
      fireEvent.click(screen.getByRole('button', { name: 'Confirm rejection' }));
      await waitFor(() => expect(reject).toHaveBeenCalledWith('payment-1', {
        disposition: 'RETURN_FOR_CORRECTION',
        rejectionReason: 'Fix the cash count',
        handoverNumber,
      }));
      expect(reject).toHaveBeenCalledTimes(1);
      list.mockRestore();
      reject.mockRestore();
    });

    it('shows both invoices under one physical cheque decision', async () => {
      const items = payments.map((payment): InvoicePaymentRecord => ({
        ...payment,
        paymentMethod: 'CHEQUE',
        batchReceiptNumber: 'RCP-9000',
        chequeNumber: 'CHQ-1234',
        chequeDate: '2026-12-10',
      }));
      const approve = vi.spyOn(invoicePaymentsApi, 'approve').mockResolvedValue({ ...items[0], status: 'APPROVED' });
      const list = await openHandover(items);
      expect(screen.getAllByRole('button', { name: 'Receive cheque CHQ-1234' })).toHaveLength(1);
      fireEvent.click(screen.getByRole('button', { name: 'Receive cheque CHQ-1234' }));
      expect(screen.getByRole('list', { name: 'Linked invoices' })).toHaveTextContent('INV-9001');
      expect(screen.getByRole('list', { name: 'Linked invoices' })).toHaveTextContent('INV-9002');
      fireEvent.click(screen.getByRole('button', { name: 'Confirm approval' }));
      await waitFor(() => expect(approve).toHaveBeenCalledWith('payment-1', { handoverNumber }));
      expect(approve).toHaveBeenCalledTimes(1);
      list.mockRestore();
      approve.mockRestore();
    });

    it('switches to Customer Payment Receipts tab and redirects to the new receipt page when + New Receipt is clicked', async () => {
      render(
        <MemoryRouter initialEntries={['/finance/income']}>
          <Routes>
            <Route path="/finance/income" element={<IncomeDeskPage />} />
            <Route path="/finance/receipts/new" element={<PaymentCollectionPage />} />
          </Routes>
        </MemoryRouter>
      );

      // Click Customer Payment Receipts tab
      const receiptsTabBtn = screen.getByRole('button', { name: /Customer Payment Receipts/i });
      fireEvent.click(receiptsTabBtn);

      // Verify + New Receipt button appears
      const newReceiptBtn = screen.getByRole('button', { name: /\+ New Receipt/i });
      expect(newReceiptBtn).toBeInTheDocument();

      // Click + New Receipt -> should redirect to new page (not a popup)
      fireEvent.click(newReceiptBtn);

      await waitFor(() => {
        expect(screen.getByText(/Record Payment Collection/i)).toBeInTheDocument();
        expect(screen.getByText('Sales Receipt')).toBeInTheDocument();
        expect(screen.getByText('Other Receipt')).toBeInTheDocument();
      });
    });

    it('filters and displays only cleared customer receipts in Tab 2 registry', async () => {
      render(
        <MemoryRouter initialEntries={['/finance/income?tab=receipts']}>
          <Routes>
            <Route path="/finance/income" element={<IncomeDeskPage />} />
          </Routes>
        </MemoryRouter>
      );

      // Verify header says Cleared Receipts Registry
      expect(screen.getByText(/Customer Cleared Receipts Registry/i)).toBeInTheDocument();

      // REC-2026-0480 is APPROVED in initial data, REC-2026-0491 is PENDING_APPROVAL
      expect(screen.getByText('REC-2026-0480')).toBeInTheDocument();
      expect(screen.queryByText('REC-2026-0491')).not.toBeInTheDocument();
    });

    it('redirects to /finance/receipts/new with Sales Receipt and Other Receipt options and supports double-entry balancing', async () => {
      render(
        <MemoryRouter initialEntries={['/finance/receipts/new']}>
          <Routes>
            <Route path="/finance/receipts/new" element={<PaymentCollectionPage />} />
          </Routes>
        </MemoryRouter>
      );

      // Verify receipt type switcher has Sales Receipt and Other Receipt
      const salesBtn = screen.getByRole('button', { name: /Sales Receipt/i });
      const otherBtn = screen.getByRole('button', { name: /Other Receipt/i });
      expect(salesBtn).toBeInTheDocument();
      expect(otherBtn).toBeInTheDocument();

      // Switch to Other Receipt
      fireEvent.click(otherBtn);

      await waitFor(() => {
        expect(screen.getByText(/Selecting Journal Entries/i)).toBeInTheDocument();
        expect(screen.getByText(/Double-Entry Voucher Balancing/i)).toBeInTheDocument();
      });
    });
  });

  describe('2. Unified Expense Desk (/finance/expense)', () => {
    it('renders the Expense Desk with streamlined payment voucher switcher without redundant top tabs', async () => {
      render(
        <MemoryRouter initialEntries={['/finance/expense']}>
          <Routes>
            <Route path="/finance/expense" element={<ExpenseDeskPage />} />
          </Routes>
        </MemoryRouter>
      );

      // Verify streamlined voucher mode switcher buttons
      expect(
        screen.getByRole('button', { name: /Settle Inbound GRN \/ Bill/i })
      ).toBeInTheDocument();
      expect(
        screen.getByRole('button', { name: /Supplier Advance Prepayment/i })
      ).toBeInTheDocument();
      expect(
        screen.getByRole('button', { name: /Other payments/i })
      ).toBeInTheDocument();
      expect(
        screen.getByRole('button', { name: /All Vouchers History/i })
      ).toBeInTheDocument();
    });

    it('detects PO reference on bills and applies PO-linked advance deduction', async () => {
      render(
        <MemoryRouter initialEntries={['/finance/expense']}>
          <Routes>
            <Route path="/finance/expense" element={<ExpenseDeskPage />} />
          </Routes>
        </MemoryRouter>
      );

      // Verify PO Ref column is present
      expect(screen.getByText('PO Ref')).toBeInTheDocument();

      // Verify advance notice banner appears when supplier has unapplied advances
      const advNotice = await screen.findByText(/Supplier Advance Prepayment Detected/i);
      expect(advNotice).toBeInTheDocument();

      // Verify 1-click apply advance button
      const applyBtn = screen.getByRole('button', { name: /1-Click Apply Advance Deduction/i });
      expect(applyBtn).toBeInTheDocument();

      fireEvent.click(applyBtn);

      await waitFor(() => {
        const adv = apService.getSupplierAdvances().find((a) => a.id === 'adv-2026-001');
        expect(adv?.unappliedBalance).toBeLessThan(250000);
      });
    });

    it('switches to Other Payments mode and supports journal entry auto-settlement', async () => {
      render(
        <MemoryRouter initialEntries={['/finance/expense']}>
          <Routes>
            <Route path="/finance/expense" element={<ExpenseDeskPage />} />
          </Routes>
        </MemoryRouter>
      );

      const otherPayBtn = screen.getByRole('button', { name: /Other payments/i });
      fireEvent.click(otherPayBtn);

      await waitFor(() => {
        expect(screen.getByText(/DIRECT EXPENSE SPECIFICATIONS/i)).toBeInTheDocument();
        expect(screen.getByText(/Select from Open Journal Entries/i)).toBeInTheDocument();
      });
    });

    it('loads directly into Landed Costs tab when URL has ?tab=costing', async () => {
      render(
        <MemoryRouter initialEntries={['/finance/expense?tab=costing']}>
          <Routes>
            <Route path="/finance/expense" element={<ExpenseDeskPage />} />
          </Routes>
        </MemoryRouter>
      );

      expect(screen.getByText(/Vendor Bill Processing/i)).toBeInTheDocument();
    });
  });

  describe('3. Sidebar Navigation Grouping Overhaul', () => {
    it('shows Finance links and keeps collection tracking in the Finance layout', async () => {
      render(
        <MemoryRouter initialEntries={['/finance/income']}>
          <Sidebar isOpen={true} onClose={() => {}} />
        </MemoryRouter>
      );

      const expectedItems = [
        'Chart of Accounts',
        'Income & Collections',
        'Expense & Payables',
        'Credit & Debit Notes',
        'Vendor Bill Costing (AP)',
        'Journal Entry Voucher',
        'PDC Vault (1018)',
        'Bank Reconciliation',
        'Period Closing Lock',
        'Financial Reports Hub',
      ];

      for (const itemName of expectedItems) {
        expect(screen.getByText(itemName)).toBeInTheDocument();
      }

      // Verify direct paths
      const incomeLink = screen.getByRole('link', { name: /Income & Collections/i });
      expect(incomeLink.getAttribute('href')).toBe('/finance/income');
      const collectionsLink = screen.getByRole('link', { name: 'Sales Collection Tracking' });
      expect(collectionsLink).toHaveAttribute('href', '/finance/collections');


      const expenseLink = screen.getByRole('link', { name: /Expense & Payables/i });
      expect(expenseLink.getAttribute('href')).toBe('/finance/expense');
    });
  });
});
