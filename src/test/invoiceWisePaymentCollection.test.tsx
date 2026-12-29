import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { Route, Routes } from 'react-router-dom';
import { CustomerPaymentDetailPage } from '../features/payments/CustomerPaymentDetailPage';
import { InvoiceReceiptForm } from '../features/finance/pages/ar/FinanceInvoiceReceiptPage';
import { VoucherForm } from '../features/finance/pages/CashBookPage';
import { IncomeDeskPage } from '../features/finance/pages/IncomeDeskPage';
import { invoicesApi } from '../api/invoices/invoices.api';
import { invoicePaymentsApi } from '../api/invoice-payments/invoice-payments.api';
import { invoiceDate, invoiceFixture, paginated, paymentFixture } from './invoicePaymentFixtures';
import { financeAccounts, renderFinance, stubFinanceReads } from './financeUiFixtures';

const actor = vi.hoisted(() => ({ id: 'collector-1', role: 'SALES_REP' as string, fullName: 'Kasun Wickramasinghe' }));
vi.mock('../hooks/useAuth', () => ({
  useAuth: () => ({ currentUser: actor, role: actor.role }),
}));

const customer = {
  id: invoiceFixture.customerId,
  companyName: invoiceFixture.customerName,
  displayName: invoiceFixture.customerName,
  customerCode: 'CUST-001',
  primaryContactNumber: '',
  whatsappNumber: null,
};

vi.mock('../api/customers/customers.hooks', async (importOriginal) => ({
  ...await importOriginal<typeof import('../api/customers/customers.hooks')>(),
  useCustomer: () => ({ data: customer }),
  useCustomers: () => ({ data: { data: [customer] } }),
  useCustomerFinancials: () => ({ data: { totalOutstanding: 43000, uncollectedBalance: 40000 } }),
}));

const secondInvoice = {
  ...invoiceFixture,
  id: 'invoice-2',
  invoiceNumber: 'INV-2026-0102',
  balanceAmount: '23000',
  pendingPaymentAmount: '3000',
  uncollectedAmount: '20000',
  dueDate: '2027-01-11',
};

function renderCustomerCollection(query = '') {
  renderFinance(
    <Routes><Route path="/payments/collect/:customerId" element={<CustomerPaymentDetailPage />} /></Routes>,
    `/payments/collect/${customer.id}${query}`,
  );
}

function submitButton() {
  return screen.getByRole('button', { name: 'Submit Collection' });
}

describe('Invoice-wise collection using the live API contract', () => {
  beforeEach(() => {
    actor.role = 'SALES_REP';
    vi.spyOn(invoicesApi, 'list').mockResolvedValue(paginated([invoiceFixture, secondInvoice]));
    vi.spyOn(invoicePaymentsApi, 'list').mockResolvedValue({ ...paginated([]), items: [] });
    vi.spyOn(invoicePaymentsApi, 'recordBulk').mockImplementation(async ({ items }) => ({
      customer,
      collectionDate: invoiceDate,
      batchReceiptNumber: 'REC-2026-0101',
      totalCollected: items.reduce((total, item) => total + item.amount, 0),
      payments: items.map((item) => ({ ...paymentFixture, amount: item.amount, invoiceId: item.invoiceId })),
    }));
    vi.spyOn(invoicePaymentsApi, 'recordFinancePayment').mockImplementation((payload) =>
      invoicePaymentsApi.recordBulk(payload));
  });
  afterEach(() => vi.restoreAllMocks());

  it('shows Finance invoice balances separately and fills only the chosen invoice', async () => {
    actor.role = 'FINANCE_MANAGER';
    renderFinance(<InvoiceReceiptForm initialCustomerId={customer.id} embedded />, '/finance/income?tab=receipts&view=new');

    const row = within(await screen.findByRole('article', { name: secondInvoice.invoiceNumber }));
    expect(row.getByText('Outstanding')).toBeInTheDocument();
    expect(row.getByText('Pending approval')).toBeInTheDocument();
    expect(row.getByText('Available to collect')).toBeInTheDocument();
    expect(row.getByText(/LKR\s*23,000\.00/)).toBeInTheDocument();
    expect(row.getByText(/LKR\s*3,000\.00/)).toBeInTheDocument();
    expect(row.getByText(/LKR\s*20,000\.00/)).toBeInTheDocument();
    const save = screen.getByRole('button', { name: 'Record customer payment' });
    const amount = row.getByLabelText(`Allocation for ${secondInvoice.invoiceNumber}`);
    fireEvent.change(amount, { target: { value: '23000' } });
    expect(row.getByRole('alert')).toHaveTextContent('Enter an amount between zero');
    expect(save).toBeDisabled();
    fireEvent.click(row.getByRole('button', { name: /Use available balance/ }));
    expect(amount).toHaveValue(20000);
    expect(screen.getByLabelText(`Allocation for ${invoiceFixture.invoiceNumber}`)).toHaveValue(null);
    expect(within(screen.getByRole('list', { name: 'Selected invoice allocations' })).getByText(secondInvoice.invoiceNumber)).toBeInTheDocument();
    fireEvent.click(save);

    await waitFor(() => expect(invoicePaymentsApi.recordFinancePayment).toHaveBeenCalledWith(expect.objectContaining({
      customerId: customer.id,
      items: [expect.objectContaining({ invoiceId: secondInvoice.id, amount: 20000, paymentMethod: 'CASH' })],
    })));
    expect(await screen.findByText('Approved and posted. Invoice balances have been updated.')).toBeInTheDocument();
  });

  it('shows record payment and bad debt in the header without an apply-receipt shortcut', () => {
    actor.role = 'FINANCE_MANAGER';
    renderFinance(<IncomeDeskPage />, '/finance/income?tab=receipts');
    const actions = within(screen.getByRole('banner'));
    expect(actions.getByRole('link', { name: /Record customer invoice payment/ }))
      .toHaveAttribute('href', '/finance/income?tab=receipts&view=new');
    expect(screen.queryByRole('link', { name: /Apply recorded receipt to invoices/ })).not.toBeInTheDocument();
    expect(actions.getByRole('link', { name: /Bad Debt Write-Offs/ }))
      .toHaveAttribute('href', '/finance/ar/bad-debt-write-offs');
  });

  it('shows only the record-payment action for Finance Officers', () => {
    actor.role = 'FINANCE_OFFICER';
    renderFinance(<IncomeDeskPage />, '/finance/income?tab=receipts');
    const actions = within(screen.getByRole('banner'));
    expect(actions.getByRole('link', { name: /Record customer invoice payment/ })).toBeInTheDocument();
    expect(actions.queryByRole('link', { name: /Bad Debt Write-Offs|Apply recorded receipt/ })).not.toBeInTheDocument();
  });

  it('excludes Accounts Receivable from the Other Receipt account picker', async () => {
    stubFinanceReads([
      ...financeAccounts,
      { ...financeAccounts[0], id: 'other-income', code: '4100', name: 'Other Income', normalBalance: 'CREDIT' },
    ]);
    renderFinance(<VoucherForm type="RECEIPT" />, '/finance/income?tab=other-receipts&view=new');
    const offset = screen.getByRole('combobox', { name: 'Offset account' });
    await waitFor(() => expect(offset).toBeEnabled());
    fireEvent.keyDown(offset, { key: 'Enter' });
    expect(await screen.findByRole('option', { name: /4100.*Other Income/ })).toBeInTheDocument();
    expect(screen.queryByRole('option', { name: /1020|Accounts Receivable/ })).not.toBeInTheDocument();
  });

  it('scopes the request to the customer and excludes another customer from the table', async () => {
    vi.mocked(invoicesApi.list).mockResolvedValue(paginated([
      invoiceFixture,
      { ...secondInvoice, customerId: 'another-customer' },
    ]));
    renderCustomerCollection();
    expect(await screen.findByText(invoiceFixture.invoiceNumber)).toBeInTheDocument();
    expect(screen.queryByText(secondInvoice.invoiceNumber)).not.toBeInTheDocument();
    expect(invoicesApi.list).toHaveBeenCalledWith(expect.objectContaining({ customerId: customer.id }), expect.any(AbortSignal));
  });

  it.each([20000, 8000])('submits %i against the linked invoice only', async (amount) => {
    renderCustomerCollection(`?invoiceId=${invoiceFixture.id}&amount=${amount}`);
    expect(await screen.findByRole('checkbox', { name: `Select ${invoiceFixture.invoiceNumber}` })).toBeChecked();
    expect(screen.getByRole('checkbox', { name: `Select ${secondInvoice.invoiceNumber}` })).not.toBeChecked();
    expect(screen.getByLabelText('Collected Amount (LKR) *')).toHaveValue(amount);
    fireEvent.click(submitButton());

    await waitFor(() => expect(invoicePaymentsApi.recordBulk).toHaveBeenCalledWith({
      customerId: customer.id,
      items: [expect.objectContaining({ invoiceId: invoiceFixture.id, amount, paymentMethod: 'CASH' })],
    }));
  });

  it('leaves every invoice unselected when the linked invoice is unavailable', async () => {
    renderCustomerCollection('?invoiceId=missing-invoice&amount=8000');
    expect(await screen.findByRole('alert')).toHaveTextContent('The linked invoice is unavailable for collection');
    expect(screen.getAllByRole('checkbox').every((checkbox) => !(checkbox as HTMLInputElement).checked)).toBe(true);
    expect(submitButton()).toBeDisabled();
  });

  it('loads a linked invoice outside the first page without selecting the other invoices', async () => {
    const target = { ...invoiceFixture, id: 'c7eea468-bc12-4d63-ab18-e054658b430d', invoiceNumber: 'INV-2026-0201' };
    vi.spyOn(invoicesApi, 'getById').mockResolvedValue(target);
    renderCustomerCollection(`?invoiceId=${target.id}`);
    expect(await screen.findByRole('checkbox', { name: `Select ${target.invoiceNumber}` })).toBeChecked();
    expect(screen.getByRole('checkbox', { name: `Select ${invoiceFixture.invoiceNumber}` })).not.toBeChecked();
    expect(screen.getByLabelText('Collected Amount (LKR) *')).toHaveValue(20000);
  });

  it('allocates FIFO, blocks a short allocation, and recalculates when the amount changes', async () => {
    renderCustomerCollection('?amount=25000');
    const first = await screen.findByLabelText(`Allocation for ${invoiceFixture.invoiceNumber}`);
    const second = screen.getByLabelText(`Allocation for ${secondInvoice.invoiceNumber}`);
    const amount = screen.getByLabelText('Collected Amount (LKR) *');
    expect(first).toHaveValue(20000);
    expect(second).toHaveValue(5000);

    fireEvent.change(second, { target: { value: '2000' } });
    expect(submitButton()).toBeDisabled();
    expect(screen.getAllByText(/Unallocated:.*3,000/).length).toBeGreaterThan(0);
    expect(invoicePaymentsApi.recordBulk).not.toHaveBeenCalled();

    fireEvent.change(amount, { target: { value: '22000' } });
    expect(first).toHaveValue(20000);
    expect(second).toHaveValue(2000);
    expect(submitButton()).toBeEnabled();
    fireEvent.change(amount, { target: { value: '' } });
    expect(submitButton()).toBeDisabled();
  });

  it('shows the pending amount separately from the invoice balance', async () => {
    renderCustomerCollection(`?invoiceId=${secondInvoice.id}`);
    expect(await screen.findByText(/Pending Finance:.*3,000/)).toBeInTheDocument();
    expect(screen.getByLabelText('Collected Amount (LKR) *')).toHaveValue(20000);
  });
});
