import { fireEvent, screen, waitFor } from '@testing-library/react';
import { beforeEach, expect, it, vi } from 'vitest';
import { apiGet, apiPost } from '../api/client';
import { customersApi } from '../api/customers/customers.api';
import type { Customer } from '../api/customers/customers.types';
import { CustomerBadDebtWriteOffsPage } from '../features/finance/pages/ar/CustomerBadDebtWriteOffsPage';
import { InvoiceStatusBadge } from '../features/invoices/InvoiceStatusBadge';
import { renderFinance } from './financeUiFixtures';

vi.mock('../api/client', async (importOriginal) => ({
  ...await importOriginal<typeof import('../api/client')>(),
  apiGet: vi.fn(),
  apiPost: vi.fn(),
}));

const customer = { id: 'customer-1', displayName: 'Example customer', customerCode: 'CUS-001' } as Customer;
const secondCustomer = { id: 'customer-2', displayName: 'Other customer', customerCode: 'CUS-002' } as Customer;
const invoice = {
  id: 'invoice-1',
  invoiceNumber: 'INV-001',
  customerId: customer.id,
  customerName: customer.displayName,
  balanceAmount: '118',
  availableAdjustmentAmount: '18',
};
const anotherInvoice = {
  ...invoice,
  id: 'invoice-2',
  invoiceNumber: 'INV-002',
  customerId: secondCustomer.id,
  customerName: secondCustomer.displayName,
  availableAdjustmentAmount: '0',
};

beforeEach(() => {
  vi.clearAllMocks();
  vi.spyOn(customersApi, 'listCustomers').mockResolvedValue({
    data: [customer, secondCustomer],
    meta: { total: 2, page: 1, pageSize: 20, totalPages: 1 },
  });
  vi.spyOn(customersApi, 'getCustomerById').mockImplementation(async (id) =>
    id === secondCustomer.id ? secondCustomer : customer);
  vi.mocked(apiGet).mockImplementation(async (url, config) => {
    if (!url.endsWith('/invoices')) return [];
    return [invoice, anotherInvoice].filter((item) =>
      (!config?.params?.invoiceId || item.id === config.params.invoiceId)
      && (!config?.params?.customerId || item.customerId === config.params.customerId));
  });
});

it('uses the balance available after pending collections and posts to the invoice write-off workflow', async () => {
  vi.mocked(apiPost).mockResolvedValue({});
  renderFinance(<CustomerBadDebtWriteOffsPage />, '/finance/ar/bad-debt-write-offs?invoiceId=invoice-1');

  const maximum = await screen.findByRole('button', { name: 'Use maximum available' });
  expect(apiGet).toHaveBeenCalledWith('/finance/receivables/invoices', expect.objectContaining({
    params: { invoiceId: invoice.id },
  }));
  const amount = screen.getByLabelText('Amount to write off');
  fireEvent.change(screen.getByLabelText('Reason'), { target: { value: 'Uncollectible portion' } });
  fireEvent.change(amount, { target: { value: '118' } });
  const submit = screen.getByRole('button', { name: 'Post write-off' });
  expect(submit).toBeDisabled();
  fireEvent.click(maximum);
  expect(amount).toHaveValue('18');
  fireEvent.click(submit);
  await waitFor(() => expect(apiPost).toHaveBeenCalledWith('/finance/receivables/bad-debt-write-offs', {
    invoiceId: 'invoice-1',
    amount: '18',
    reason: 'Uncollectible portion',
    date: expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/),
    requestId: expect.any(String),
  }));
});

it('requires a customer before showing invoices and explains a balance held by pending collections', async () => {
  renderFinance(<CustomerBadDebtWriteOffsPage />, '/finance/ar/bad-debt-write-offs');

  expect(screen.getByLabelText('Invoice')).toBeDisabled();
  expect(screen.getByRole('button', { name: 'Post write-off' })).toBeDisabled();
  const customerPicker = screen.getByRole('combobox', { name: 'Customer' });
  fireEvent.focus(customerPicker);
  fireEvent.click(await screen.findByRole('option', { name: /Other customer/ }));
  const invoicePicker = screen.getByRole('combobox', { name: 'Invoice' });
  fireEvent.focus(invoicePicker);
  fireEvent.click(await screen.findByRole('option', { name: /INV-002/ }));
  expect(screen.queryByRole('option', { name: /INV-001/ })).not.toBeInTheDocument();
  expect(apiGet).toHaveBeenCalledWith('/finance/receivables/invoices', expect.objectContaining({
    params: { search: '', customerId: secondCustomer.id },
  }));
  expect(screen.getByText('Held for pending collections')).toBeInTheDocument();
  expect(screen.getByText(/Pending collections cover the full outstanding balance/)).toBeInTheDocument();
  expect(screen.getByLabelText('Amount to write off')).toBeDisabled();
  expect(screen.getByRole('button', { name: 'Post write-off' })).toBeDisabled();

  fireEvent.focus(customerPicker);
  fireEvent.click(await screen.findByRole('option', { name: /Example customer/ }));
  expect(screen.queryByText(/Pending collections cover the full outstanding balance/)).not.toBeInTheDocument();
  expect(screen.getByRole('combobox', { name: 'Invoice' })).toHaveValue('');
});

it('displays an unavailable write-off limit separately from a zero balance', async () => {
  vi.mocked(apiGet).mockImplementation(async (url) =>
    url.endsWith('/invoices') ? [{ ...invoice, availableAdjustmentAmount: undefined }] : []);
  renderFinance(<CustomerBadDebtWriteOffsPage />, '/finance/ar/bad-debt-write-offs?invoiceId=invoice-1');
  expect(await screen.findByText('Unavailable')).toBeInTheDocument();
  expect(screen.getByText(/did not provide a write-off limit/)).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Post write-off' })).toBeDisabled();
});

it('labels settlement with a write-off separately from a payment', () => {
  renderFinance(<InvoiceStatusBadge status="PAID" writtenOffAmount={18} />);
  expect(screen.getByText('Settled with write-off')).toBeInTheDocument();
});
