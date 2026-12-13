import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor } from '@testing-library/react';
import { PurchasingSuppliersPage } from '../features/purchasing/PurchasingSuppliersPage';
import { SuppliersPage } from '../features/finance/pages/SuppliersPage';
import { suppliersApi } from '../api/suppliers/suppliers.api';
import type { Supplier } from '../api/suppliers/suppliers.types';
import { renderFinance } from './financeUiFixtures';

const auth = vi.hoisted(() => ({
  currentUser: { role: 'PURCHASING_OFFICER' },
  isAuthenticated: true,
}));
vi.mock('../hooks/useAuth', () => ({ useAuth: () => auth }));

const example: Supplier = {
  id: 'supplier-1', supplierCode: 'SUP-TEST', name: 'Example Components',
  contactPerson: 'Original Contact', phone: '011 222 3333', email: null, address: null,
  taxNumber: null, vatNumber: null, paymentTerms: 'Net 30', bankName: null, bankBranch: null,
  bankAccountNo: null, bankSwiftCode: null, status: 'ACTIVE', createdAt: '2026-01-01',
  updatedAt: '2026-01-01', deletedAt: null,
};

describe('Shared Supplier Accounts edit workflow', () => {
  let supplier: Supplier;
  beforeEach(() => {
    vi.restoreAllMocks();
    supplier = { ...example };
    vi.spyOn(suppliersApi, 'list').mockImplementation(async () => ({
      data: [supplier], meta: { page: 1, pageSize: 24, total: 1, totalPages: 1 },
    }));
    vi.spyOn(suppliersApi, 'getById').mockImplementation(async () => supplier);
    vi.spyOn(suppliersApi, 'update').mockImplementation(async (_id, changes) => {
      supplier = { ...supplier, ...changes };
      return supplier;
    });
  });

  it('keeps supplier details view-only for Purchasing Officers', async () => {
    auth.currentUser.role = 'PURCHASING_OFFICER';
    renderFinance(<PurchasingSuppliersPage />, '/purchasing/suppliers');

    fireEvent.click(await screen.findByRole('button', { name: 'View Example Components' }));
    expect(await screen.findByText(/Supplier identity, commercial details/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /New Supplier/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Edit/i })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Close' })).toBeInTheDocument();
  });

  it.each(['PURCHASING_MANAGER', 'FINANCE_MANAGER'])('allows %s to save supplier contact changes', async (role) => {
    auth.currentUser.role = role;
    if (role === 'FINANCE_MANAGER') renderFinance(<SuppliersPage />, '/finance/suppliers');
    else renderFinance(<PurchasingSuppliersPage />, '/purchasing/suppliers');

    fireEvent.click(await screen.findByRole('button', { name: 'Edit Example Components' }));
    expect(await screen.findByRole('heading', { name: 'Edit supplier' })).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Contact person'), { target: { value: 'Updated Contact' } });
    fireEvent.change(screen.getByLabelText('Primary phone'), { target: { value: '077 111 2233' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save changes' }));

    expect(await screen.findByText('Updated Contact')).toBeInTheDocument();
    expect(screen.getByText('077 111 2233')).toBeInTheDocument();
    expect(suppliersApi.update).toHaveBeenCalledWith(example.id, expect.objectContaining({
      contactPerson: 'Updated Contact', phone: '077 111 2233',
    }));
    expect(screen.queryByRole('heading', { name: 'Edit supplier' })).not.toBeInTheDocument();
  });

  it('opens the Finance edit dialog from supplier details without layering dialogs', async () => {
    auth.currentUser.role = 'FINANCE_MANAGER';
    renderFinance(<SuppliersPage />, '/finance/suppliers');

    fireEvent.click(await screen.findByRole('button', { name: 'View Example Components' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Edit supplier' }));
    await waitFor(() => {
      expect(screen.getAllByRole('button', { name: 'Close dialog' })).toHaveLength(1);
      expect(screen.getByRole('heading', { name: 'Edit supplier' })).toBeInTheDocument();
      expect(screen.queryByText(/Supplier identity, commercial details/)).not.toBeInTheDocument();
    });
  });
});
