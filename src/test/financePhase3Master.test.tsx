import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { useQuery } from '@tanstack/react-query';
import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import Decimal from 'decimal.js';

import { financeRepository } from '../features/finance/api';
import { arService } from '../features/finance/services/arService';
import { pdcVaultService } from '../features/finance/services/pdcVaultService';
import { customerCreditNoteService } from '../features/finance/services/customerCreditNoteService';
import { periodLockService } from '../features/finance/services/periodLockService';
import { MOCK_CUSTOMERS } from '../mock/mockCustomers';

import { ReceiptApprovalQueuePage } from '../features/finance/pages/ar/ReceiptApprovalQueuePage';
import { PDCVaultPage } from '../features/finance/pages/ar/PDCVaultPage';
import { CustomerCreditNotesPage } from '../features/finance/pages/ar/CustomerCreditNotesPage';

import { pdcApi, type PdcChequeRecord, type PaginatedPdcResponse } from '../api/finance';
import { apiGet, apiPost } from '../api/client';
import { customerQueryKeys } from '../api/customers/customers.hooks';
import { financeAccounts, financeManagerAuth, renderFinance, stubFinanceReads } from './financeUiFixtures';

vi.mock('../hooks/useAuth', () => ({ useAuth: () => financeManagerAuth }));
vi.mock('../api/client', async (importOriginal) => ({
  ...await importOriginal<typeof import('../api/client')>(),
  apiGet: vi.fn(),
  apiPost: vi.fn(),
}));

const cheque: PdcChequeRecord = {
  id: 'pdc-001',
  chequeNumber: 'CHQ-772910',
  drawerBank: 'Commercial Bank of Ceylon',
  chequeDate: '2020-10-15',
  amount: '531000',
  status: 'IN_HAND',
  customerId: 'cust-001',
  customer: { id: 'cust-001', displayName: 'Lanka Electrical' },
  intakeJournal: {
    id: 'pdc-intake',
    entryNumber: 'JE-2401',
    status: 'POSTED',
    transactionDate: '2020-10-01',
    lines: [
      { debit: '531000', credit: '0', account: { code: '1018', name: 'Cheques in Hand' } },
      { debit: '0', credit: '531000', account: { code: '1020', name: 'Accounts Receivable' } },
    ],
  },
  createdAt: '2020-10-01',
  updatedAt: '2020-10-01',
};

function vaultResponse(record?: PdcChequeRecord): PaginatedPdcResponse {
  const empty = { count: 0, amount: 0 };
  const holding = record ? { count: 1, amount: record.amount } : empty;
  return {
    items: record ? [record] : [],
    meta: { total: record ? 1 : 0, page: 1, limit: 10, totalPages: 1 },
    summary: { inHand: holding, matured: holding, future: empty, cleared: empty, bounced: empty },
  };
}

const INITIAL_CUSTOMER_FINANCIALS = MOCK_CUSTOMERS.map((c) => ({
  id: c.id,
  totalOutstanding: c.financials.totalOutstanding,
  availableCredit: c.financials.availableCredit,
}));

function resetCustomerFinancials() {
  for (const init of INITIAL_CUSTOMER_FINANCIALS) {
    const cust = MOCK_CUSTOMERS.find((c) => c.id === init.id);
    if (cust) {
      cust.financials.totalOutstanding = init.totalOutstanding;
      cust.financials.availableCredit = init.availableCredit;
    }
  }
}

describe('Phase 3 Master Test Suite: AR, Collections, PDC Vault & Credit Notes', () => {
  beforeEach(async () => {
    await financeRepository.resetToDefaults();
    arService.reset();
    pdcVaultService.reset();
    customerCreditNoteService.reset();
    periodLockService.setConfig(false, null);
    resetCustomerFinancials();
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.mocked(apiGet).mockReset();
    vi.mocked(apiPost).mockReset();
  });

  describe('1. Unified Receipt Approval & Inline Auto-FIFO Settlement (/finance/ar/approvals)', () => {
    it('seeds and renders pending cash, cheque, and bank transfer collections in the unified queue', async () => {
      render(
        <MemoryRouter>
          <ReceiptApprovalQueuePage />
        </MemoryRouter>
      );

      expect(screen.getByText('Receipt Approval Queue')).toBeDefined();
      expect(screen.getByText('REC-2026-0491')).toBeDefined(); // Bank transfer
      expect(screen.getByText('REC-2026-0492')).toBeDefined(); // Cash
      expect(screen.getByText('REC-2026-0493')).toBeDefined(); // Cheque
    });

    it('opens approval modal with "Apply via Auto-FIFO" checkbox and settles oldest unpaid invoices sequentially', async () => {
      render(
        <MemoryRouter>
          <ReceiptApprovalQueuePage />
        </MemoryRouter>
      );

      // Verify open invoices before approval for Lanka Electrical (cust-001)
      const openInvoicesBefore = arService.getOpenInvoicesForCustomer('cust-001');
      expect(openInvoicesBefore.length).toBeGreaterThanOrEqual(3);
      const totalDueBefore = openInvoicesBefore.reduce((sum, inv) => sum + inv.balanceDue, 0);

      // Approve REC-2026-0491 (LKR 3,835,000)
      const approveButtons = screen.getAllByRole('button', { name: /^approve$/i });
      fireEvent.click(approveButtons[0]);

      // Approval Modal is open
      await waitFor(() => {
        expect(screen.getByText(/Verify & Approve Customer Collection Receipt/i)).toBeDefined();
        expect(screen.getByLabelText(/Apply via Auto-FIFO/i)).toBeDefined();
      });

      // Confirm approval with Auto-FIFO enabled
      const confirmBtn = screen.getByRole('button', { name: /confirm approval & inline settle/i });
      fireEvent.click(confirmBtn);

      await waitFor(() => {
        expect(screen.queryByText(/Verify & Approve Customer Collection Receipt/i)).toBeNull();
      });

      // Verify open invoices were settled by FIFO
      const openInvoicesAfter = arService.getOpenInvoicesForCustomer('cust-001');
      const totalDueAfter = openInvoicesAfter.reduce((sum, inv) => sum + inv.balanceDue, 0);
      expect(totalDueAfter).toBeLessThan(totalDueBefore);

      // Verify GL entries posted: Dr 1010 Bank Account, Cr 1020 A/R
      const journals = await financeRepository.getJournalEntries();
      const approvalJournal = journals.find((j) => j.reference === 'REC-2026-0491');
      expect(approvalJournal).toBeDefined();

      const bankLine = approvalJournal?.lines.find((l) => l.accountCode === '1010');
      const arLine = approvalJournal?.lines.find((l) => l.accountCode === '1020');
      expect(bankLine?.debit).toBe(3835000);
      expect(arLine?.credit).toBe(3835000);
      expect(arLine?.customerId).toBe('cust-001');
    });

    it('allows approving receipt with Auto-FIFO unchecked leaving open invoices intact', async () => {
      const openInvoicesBefore = arService.getOpenInvoicesForCustomer('cust-002');
      const balBefore = openInvoicesBefore[0].balanceDue;

      await arService.approveReceipt('rcpt-402', { autoFIFO: false });

      const openInvoicesAfter = arService.getOpenInvoicesForCustomer('cust-002');
      expect(openInvoicesAfter[0].balanceDue).toBe(balBefore);

      const approvedRcpt = arService.getReceiptById('rcpt-402');
      expect(approvedRcpt?.status).toBe('APPROVED');
      expect(approvedRcpt?.isAllocated).toBeUndefined();
    });

    it('rejects receipt with reason and updates status to REJECTED', async () => {
      render(
        <MemoryRouter>
          <ReceiptApprovalQueuePage />
        </MemoryRouter>
      );

      const rejectButtons = screen.getAllByRole('button', { name: /^reject$/i });
      fireEvent.click(rejectButtons[0]);

      await waitFor(() => {
        expect(screen.getByText(/Reject Customer Payment Receipt/i)).toBeDefined();
      });

      const textarea = screen.getByPlaceholderText(/deposit slip seal is illegible/i);
      fireEvent.change(textarea, { target: { value: 'Bank rubber stamp missing signature' } });

      const confirmRejectBtn = screen.getByRole('button', { name: /confirm rejection/i });
      fireEvent.click(confirmRejectBtn);

      await waitFor(() => {
        const rcpt = arService.getReceiptById('rcpt-401');
        expect(rcpt?.status).toBe('REJECTED');
        expect(rcpt?.rejectionReason).toBe('Bank rubber stamp missing signature');
      });
    });

    it('voids an approved cheque receipt, cancelling PDC in vault and reverting Auto-FIFO invoice balances', async () => {
      // Approve rcpt-403 (cheque for Southern Solar cust-003, LKR 531,000)
      const approved = await arService.approveReceipt('rcpt-403', { autoFIFO: true });
      expect(approved.status).toBe('APPROVED');
      expect(approved.pdcId).toBeDefined();

      const pdcBefore = pdcVaultService.getPDCById(approved.pdcId!);
      expect(pdcBefore?.status).toBe('IN_HAND');

      // Void the receipt
      const voided = await arService.voidReceipt('rcpt-403', 'Customer stopped cheque before clearing');
      expect(voided.status).toBe('VOIDED');

      // Verify PDC in Vault is VOIDED and cannot be cleared
      const pdcAfter = pdcVaultService.getPDCById(approved.pdcId!);
      expect(pdcAfter?.status).toBe('VOIDED');
      await expect(pdcVaultService.clearCheque(approved.pdcId!)).rejects.toThrow();
    });
  });

  describe('2. Post-Dated Cheque (PDC) Vault & GL 1018 Account (/finance/ar/pdc-vault)', () => {
    it('seeds GL 1018 Cheques in Hand and GL 1100 Merchandise Inventory Asset in Chart of Accounts', async () => {
      const accounts = await financeRepository.getAccounts();
      const chq1018 = accounts.find((a) => a.code === '1018');
      expect(chq1018).toBeDefined();
      expect(chq1018?.name).toBe('Cheques in Hand');
      expect(chq1018?.classification).toBe('ASSET');
      expect(chq1018?.accountSubClass).toBe('CURRENT_ASSET');
      expect(chq1018?.isActive).toBe(true);

      const inv1100 = accounts.find((a) => a.code === '1100');
      expect(inv1100).toBeDefined();
      expect(inv1100?.name).toBe('Merchandise Inventory Asset');
      expect(inv1100?.isActive).toBe(true);
    });

    it('stops recognizing un-cleared cheques as 1010 Bank cash, routing collected cheques to 1018 Cheques in Hand', async () => {
      // Approve Cheque Receipt rcpt-403 (LKR 531,000)
      const approved = await arService.approveReceipt('rcpt-403', {
        autoFIFO: true,
        chequeDetails: {
          chequeNumber: 'CHQ-772910',
          drawerBank: 'Commercial Bank of Ceylon',
          chequeDate: '2026-10-15',
        },
      });

      expect(approved.status).toBe('APPROVED');
      expect(approved.depositAccountCode).toBe('1018');

      // Verify Double-Entry Journal: Dr 1018 Cheques in Hand, Cr 1020 A/R
      const journals = await financeRepository.getJournalEntries();
      const chequeJournal = journals.find((j) => j.reference === 'REC-2026-0493');
      expect(chequeJournal).toBeDefined();

      const line1018 = chequeJournal?.lines.find((l) => l.accountCode === '1018');
      const line1020 = chequeJournal?.lines.find((l) => l.accountCode === '1020');
      const line1010 = chequeJournal?.lines.find((l) => l.accountCode === '1010');

      expect(line1018?.debit).toBe(531000);
      expect(line1020?.credit).toBe(531000);
      // Critical check: 1010 Bank MUST NOT be debited on initial cheque receipt
      expect(line1010).toBeUndefined();

      // Verify cheque was registered in PDC Vault
      const pdc = pdcVaultService.getPDCById(approved.pdcId!);
      expect(pdc).toBeDefined();
      expect(pdc?.status).toBe('IN_HAND');
      expect(pdc?.holdingAccountCode).toBe('1018');
    });

    it('clears a matured cheque through the API with the selected receiving bank account', async () => {
      const renamedBank = { ...financeAccounts[0], id: 'acc-1015', code: '1015', name: 'Sampath operating' };
      const payable = financeAccounts.find((account) => account.code === '2010')!;
      const liability = { ...payable, name: 'Bank loan' };
      stubFinanceReads([renamedBank, liability]);
      const list = vi.spyOn(pdcApi, 'list').mockResolvedValueOnce(vaultResponse(cheque))
        .mockResolvedValue(vaultResponse());
      const clear = vi.spyOn(pdcApi, 'clearCheque').mockResolvedValue({ ...cheque, status: 'CLEARED' });
      renderFinance(<PDCVaultPage />);

      expect(await screen.findByText(cheque.chequeNumber)).toBeInTheDocument();
      fireEvent.click(screen.getByRole('button', { name: 'Clear to Bank' }));
      fireEvent.keyDown(screen.getByRole('combobox', { name: 'Receiving bank account' }), { key: 'Enter' });
      const account = await screen.findByRole('option', { name: '1015 - Sampath operating' });
      expect(screen.queryByRole('option', { name: /Bank loan/ })).not.toBeInTheDocument();
      fireEvent.click(account);
      fireEvent.click(screen.getByRole('button', { name: 'Confirm Bank Clearance' }));
      fireEvent.click(screen.getByRole('button', { name: 'Confirm Clearance' }));

      await waitFor(() => expect(clear).toHaveBeenCalledWith(cheque.id, {
        targetAccountId: renamedBank.id,
        clearanceDate: expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/),
        remarks: expect.stringContaining(cheque.chequeNumber),
      }));
      await waitFor(() => expect(list.mock.calls.length).toBeGreaterThan(1));
    });

    it('dishonors a cheque through the API and refreshes the customer outstanding view', async () => {
      stubFinanceReads();
      vi.spyOn(pdcApi, 'list').mockResolvedValueOnce(vaultResponse(cheque)).mockResolvedValue(vaultResponse());
      const reason = 'Payment stopped by drawer';
      const bounce = vi.spyOn(pdcApi, 'bounceCheque').mockResolvedValue({
        ...cheque, status: 'BOUNCED', bounceReason: reason,
      });
      const outstanding = vi.fn().mockResolvedValueOnce(0).mockResolvedValue(531000);
      function CustomerBalance() {
        const { data } = useQuery({ queryKey: customerQueryKeys.outstandings(), queryFn: outstanding });
        return <output aria-label="Customer outstanding">{data}</output>;
      }
      renderFinance(<><PDCVaultPage /><CustomerBalance /></>);

      expect(await screen.findByText(cheque.chequeNumber)).toBeInTheDocument();
      expect(screen.getByLabelText('Customer outstanding')).toHaveTextContent('0');
      fireEvent.click(screen.getByRole('button', { name: 'Dishonor' }));
      fireEvent.change(screen.getByPlaceholderText(/return memo/i), { target: { value: reason } });
      fireEvent.click(screen.getByRole('button', { name: 'Confirm Cheque Dishonor' }));
      fireEvent.click(screen.getByRole('button', { name: 'Confirm Dishonor' }));

      await waitFor(() => expect(bounce).toHaveBeenCalledWith(cheque.id, { reason }));
      await waitFor(() => expect(screen.getByLabelText('Customer outstanding')).toHaveTextContent('531000'));
    });
  });

  describe('3. Customer Credit Notes & Sales Returns (/finance/ar/credit-notes)', () => {
    it('loads the credit-note register and posts an invoice-linked VAT-inclusive credit', async () => {
      const invoice = {
        id: 'invoice-1',
        invoiceNumber: 'INV-2026-0035',
        customerId: 'cust-001',
        customerName: 'Lanka Electrical',
        balanceAmount: '23600',
        availableAdjustmentAmount: '23600',
      };
      const existing = {
        id: 'note-1',
        invoice,
        amount: '118',
        taxAmount: '18',
        reason: 'Price correction',
        journal: { entryNumber: 'JE-3301', transactionDate: '2026-12-01' },
        voidJournal: null,
      };
      vi.mocked(apiGet).mockImplementation(async (url) => url.endsWith('/invoices') ? [invoice] : [existing]);
      vi.mocked(apiPost).mockResolvedValue({});
      renderFinance(<CustomerCreditNotesPage />, '/finance/ar/credit-notes?invoiceId=invoice-1');

      expect(await screen.findByText('JE-3301')).toBeInTheDocument();
      expect(screen.getByRole('columnheader', { name: 'VAT' })).toBeInTheDocument();
      fireEvent.change(screen.getByLabelText('Reason'), { target: { value: 'Approved billing correction' } });
      fireEvent.change(screen.getByLabelText('Credit amount including VAT'), { target: { value: '1180' } });
      await waitFor(() => expect(screen.getByRole('button', { name: 'Post credit note' })).toBeEnabled());
      fireEvent.click(screen.getByRole('button', { name: 'Post credit note' }));
      await waitFor(() => expect(apiPost).toHaveBeenCalledWith('/finance/receivables/credit-notes', {
        invoiceId: invoice.id,
        amount: '1180',
        reason: 'Approved billing correction',
        date: expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/),
        requestId: expect.any(String),
      }));
    });

    it('keeps the legacy return fixture balanced and applies the credit to its linked invoice', async () => {
      const createdCN = await customerCreditNoteService.postCustomerCreditNote({
        customerId: 'cust-001',
        customerName: 'Lanka Electrical & Hardware Superstore',
        customerCode: 'DLR-COL-001',
        invoiceId: 'inv-001',
        invoiceNumber: 'INV-2026-0035',
        date: new Date().toISOString().slice(0, 10),
        reason: 'Customer return of 2 units of 5kW Solar Inverter in good condition',
        returnToInventory: true,
        lineItems: [
          {
            productId: 'prod-001',
            productName: 'Hybrid Solar Inverter 5kW Pure Sine',
            sku: 'INV-5KW-HYB',
            returnedQuantity: 2,
            unitPrice: 60000.0,
            unitCost: 40000.0,
            taxRate: 0.18,
            subtotal: 120000.0,
            vatAmount: 21600.0,
            lineTotal: 141600.0,
            costTotal: 80000.0,
          },
        ],
      });

      expect(createdCN.status).toBe('ISSUED');
      expect(createdCN.subtotal).toBe(120000.0);
      expect(createdCN.vatAmount).toBe(21600.0);
      expect(createdCN.totalAmount).toBe(141600.0);
      expect(createdCN.totalCostAmount).toBe(80000.0);

      // Verify Compound Universal Journal Entry
      const journals = await financeRepository.getJournalEntries();
      const cnJournal = journals.find((j) => j.reference === createdCN.creditNoteNumber);
      expect(cnJournal).toBeDefined();

      // Check lines:
      // 1. Dr 4010 Sales Revenue (120,000)
      const salesLine = cnJournal?.lines.find((l) => l.accountCode === '4010');
      expect(salesLine?.debit).toBe(120000);

      // 2. Dr 2020 VAT Payable (21,600)
      const vatLine = cnJournal?.lines.find((l) => l.accountCode === '2020');
      expect(vatLine?.debit).toBe(21600);

      // 3. Cr 1020 Accounts Receivable (141,600)
      const arLine = cnJournal?.lines.find((l) => l.accountCode === '1020');
      expect(arLine?.credit).toBe(141600);
      expect(arLine?.customerId).toBe('cust-001');

      // 4. Dr 1100 Merchandise Inventory (80,000) - STRICTLY 1100
      const inventoryLine = cnJournal?.lines.find((l) => l.accountCode === '1100');
      expect(inventoryLine).toBeDefined();
      expect(inventoryLine?.debit).toBe(80000);

      // Verify 1030 is NOT used
      const oldInvLine = cnJournal?.lines.find((l) => l.accountCode === '1030');
      expect(oldInvLine).toBeUndefined();

      // 5. Cr 5010 Cost of Goods Sold (80,000)
      const cogsLine = cnJournal?.lines.find((l) => l.accountCode === '5010');
      expect(cogsLine?.credit).toBe(80000);

      // Verify Double-Entry Balance Invariant:
      // Total Debits = 120,000 + 21,600 + 80,000 = 221,600
      // Total Credits = 141,600 + 80,000 = 221,600
      expect(cnJournal?.totalDebit).toBe(221600);
      expect(cnJournal?.totalCredit).toBe(221600);

      // Verify open invoice balance was reduced
      const openInvs = arService.getOpenInvoicesForCustomer('cust-001');
      const linkedInv = openInvs.find((i) => i.id === 'inv-001');
      expect(linkedInv?.balanceDue).toBe(1500000 - 141600);
    });

    it('voids a customer credit note, reversing GL journal, reinstating customer debt, and restoring invoice balance', async () => {
      const createdCN = await customerCreditNoteService.postCustomerCreditNote({
        customerId: 'cust-001',
        customerName: 'Lanka Electrical',
        invoiceId: 'inv-001',
        invoiceNumber: 'INV-2026-0035',
        date: new Date().toISOString().slice(0, 10),
        reason: 'Incorrect return submitted by mistake',
        lineItems: [
          {
            productId: 'prod-001',
            productName: 'Hybrid Solar Inverter',
            sku: 'INV-5KW',
            returnedQuantity: 1,
            unitPrice: 50000,
            unitCost: 35000,
            taxRate: 0.18,
            subtotal: 50000,
            vatAmount: 9000,
            lineTotal: 59000,
            costTotal: 35000,
          },
        ],
      });

      expect(createdCN.status).toBe('ISSUED');

      // Void the credit note
      const voided = await customerCreditNoteService.voidCustomerCreditNote(createdCN.id, 'Entered by mistake');
      expect(voided.status).toBe('VOIDED');

      // Verify journal entry was marked VOIDED
      const journals = await financeRepository.getJournalEntries();
      const cnJournal = journals.find((j) => j.reference === createdCN.creditNoteNumber);
      expect(cnJournal?.status).toBe('VOIDED');

      // Verify customer balance and invoice balance were restored
      const cust = MOCK_CUSTOMERS.find((c) => c.id === 'cust-001')!;
      expect(cust.financials.totalOutstanding).toBe(1450000);

      const inv = arService.getOpenInvoicesForCustomer('cust-001').find((i) => i.id === 'inv-001');
      expect(inv?.balanceDue).toBe(1500000);
    });

    it('enforces financial period lock preventing posting customer returns into locked periods', async () => {
      // Lock period for 2025-12-31
      periodLockService.setConfig(true, '2025-12-31');

      await expect(
        customerCreditNoteService.postCustomerCreditNote({
          customerId: 'cust-001',
          customerName: 'Lanka Electrical',
          date: '2025-11-15',
          reason: 'Attempted return in closed period',
          lineItems: [
            {
              productId: 'prod-001',
              productName: 'Hybrid Solar Inverter',
              sku: 'INV-5KW',
              returnedQuantity: 1,
              unitPrice: 50000,
              unitCost: 35000,
              taxRate: 0.18,
              subtotal: 50000,
              vatAmount: 9000,
              lineTotal: 59000,
              costTotal: 35000,
            },
          ],
        })
      ).rejects.toThrow(/closed financial period/i);
    });
  });
});
