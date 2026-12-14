import { fireEvent, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { useLocation } from 'react-router-dom';
import { ExpenseDeskPage } from '../features/finance/pages/ExpenseDeskPage';
import { coaApi, vouchersApi } from '../api/finance';
import { financeAccounts, financeManagerAuth, renderFinance } from './financeUiFixtures';

vi.mock('../hooks/useAuth', () => ({ useAuth: () => financeManagerAuth }));
vi.mock('../api/suppliers/suppliers.hooks', () => ({
  useSuppliers: () => ({ data: { data: [] } }),
  useSupplier: () => ({ data: undefined }),
}));
vi.mock('../api/customers/customers.hooks', () => ({
  useCustomers: () => ({ data: { data: [] } }),
  useCustomer: () => ({ data: undefined }),
}));

function Location() {
  const { search } = useLocation();
  return <output aria-label="Current query">{search}</output>;
}

describe('Finance Expenses & Payables', () => {
  it('returns a directly opened expense form to the original voucher tab and search', async () => {
    vi.spyOn(coaApi, 'getAccounts').mockResolvedValue(financeAccounts);
    vi.spyOn(vouchersApi, 'listPage').mockResolvedValue({ items: [], meta: { page: 1, limit: 20, total: 0 } });
    renderFinance(<><ExpenseDeskPage /><Location /></>, '/finance/expense?tab=vouchers&search=invoice&view=new');

    fireEvent.click(screen.getByRole('button', { name: 'Back to Expenses & Payables' }));
    expect(screen.getByLabelText('Current query')).toHaveTextContent('?tab=vouchers&search=invoice');
    expect(await screen.findByRole('textbox', { name: 'Search vouchers' })).toHaveValue('invoice');
  });

  it('shows cash and bank accounts only on the cash side of an expense', async () => {
    vi.spyOn(coaApi, 'getAccounts').mockResolvedValue(financeAccounts);
    renderFinance(<ExpenseDeskPage />, '/finance/expense?tab=vouchers&view=new');

    const cash = await screen.findByRole('combobox', { name: 'Cash or bank account' });
    await waitFor(() => expect(cash).toBeEnabled());
    fireEvent.keyDown(cash, { key: 'Enter' });
    expect(await screen.findByRole('option', { name: /1010.*Bank Account/ })).toBeInTheDocument();
    expect(screen.queryByRole('option', { name: /1020|1510|2010/ })).not.toBeInTheDocument();
  });
});
