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
  id: 'supplier-1',
  supplierCode: 'SUP-TEST',
  name: 'Example Components',
  contactPerson: 'Original Contact',
  phone: '+94 11 222 3333',
  whatsappNumber: '+94 77 222 3333',
  email: null,
  address: 'No. 15 Industrial Road',
  city: 'Colombo',
  country: 'Sri Lanka',
  taxNumber: null,
  vatNumber: null,
  paymentTerms: 'Net 30',
  bankName: null,
  bankBranch: null,
  bankAccountNo: null,
  bankSwiftCode: null,
  status: 'ACTIVE',
  createdAt: '2026-01-01',
  updatedAt: '2026-01-01',
  deletedAt: null,
};

describe('Shared Supplier Accounts create & edit workflow', () => {
  let supplier: Supplier;
  beforeEach(() => {
    vi.restoreAllMocks();
    supplier = { ...example };
    vi.spyOn(suppliersApi, 'list').mockImplementation(async () => ({
      data: [supplier],
      meta: { page: 1, pageSize: 24, total: 1, totalPages: 1 },
    }));
    vi.spyOn(suppliersApi, 'getById').mockImplementation(async () => supplier);
    vi.spyOn(suppliersApi, 'create').mockImplementation(async (payload) => {
      const created: Supplier = {
        ...example,
        id: 'supplier-created',
        name: payload.name,
        supplierCode: payload.supplierCode ?? null,
        contactPerson: payload.contactPerson,
        phone: payload.phone,
        whatsappNumber: payload.whatsappNumber ?? null,
        address: payload.address,
        city: payload.city,
        country: payload.country,
        email: payload.email ?? null,
      };
      supplier = created;
      return created;
    });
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
    fireEvent.change(screen.getByLabelText(/^Contact person/i), { target: { value: 'Updated Contact' } });
    fireEvent.change(screen.getByLabelText(/^Primary phone/i), { target: { value: '+44 20 7946 0958' } });
    fireEvent.change(screen.getByLabelText(/^WhatsApp number/i), { target: { value: '+44 7911 123456' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save changes' }));

    expect(await screen.findByText('Updated Contact')).toBeInTheDocument();
    expect(screen.getByText('+44 20 7946 0958')).toBeInTheDocument();
    expect(suppliersApi.update).toHaveBeenCalledWith(example.id, expect.objectContaining({
      contactPerson: 'Updated Contact',
      phone: '+44 20 7946 0958',
      whatsappNumber: '+44 7911 123456',
      address: 'No. 15 Industrial Road',
      city: 'Colombo',
      country: 'Sri Lanka',
    }));
    expect(screen.queryByRole('heading', { name: 'Edit supplier' })).not.toBeInTheDocument();
  });

  it('enforces all required fields and international phone validation on Create Supplier', async () => {
    auth.currentUser.role = 'PURCHASING_MANAGER';
    renderFinance(<PurchasingSuppliersPage />, '/purchasing/suppliers');

    fireEvent.click(await screen.findByRole('button', { name: /New supplier/i }));
    expect(await screen.findByRole('heading', { name: 'Create supplier' })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Create supplier' }));

    expect(await screen.findByText('Supplier name is required.')).toBeInTheDocument();
    expect(screen.getByText('Contact person name is required.')).toBeInTheDocument();
    expect(screen.getByText('Primary phone number is required.')).toBeInTheDocument();
    expect(screen.getByText('Address is required.')).toBeInTheDocument();
    expect(screen.getByText('City is required.')).toBeInTheDocument();
    expect(screen.getByText('Country is required.')).toBeInTheDocument();
    expect(suppliersApi.create).not.toHaveBeenCalled();

    // Fill with invalid phone numbers first
    fireEvent.change(screen.getByLabelText(/^Supplier name/i), { target: { value: 'Shenzhen Optics Ltd' } });
    fireEvent.change(screen.getByLabelText(/^Contact person/i), { target: { value: 'Wei Chen' } });
    fireEvent.change(screen.getByLabelText(/^Primary phone/i), { target: { value: 'not-valid' } });
    fireEvent.change(screen.getByLabelText(/^WhatsApp number/i), { target: { value: '123' } });
    fireEvent.change(screen.getByLabelText(/^Address/i, { selector: 'textarea' }), {
      target: { value: '88 Tech Park Ave' },
    });
    fireEvent.change(screen.getByLabelText(/^City/i), { target: { value: 'Shenzhen' } });
    fireEvent.change(screen.getByLabelText(/^Country/i), { target: { value: 'China' } });
    fireEvent.click(screen.getByRole('button', { name: 'Create supplier' }));

    expect(await screen.findByText(/valid international phone number/i)).toBeInTheDocument();
    expect(screen.getByText(/valid international WhatsApp number/i)).toBeInTheDocument();
    expect(suppliersApi.create).not.toHaveBeenCalled();

    // Provide valid international numbers (non-Sri Lankan)
    fireEvent.change(screen.getByLabelText(/^Primary phone/i), { target: { value: '+86 755 8601 3388' } });
    fireEvent.change(screen.getByLabelText(/^WhatsApp number/i), { target: { value: '+86 138 0013 8000' } });
    fireEvent.click(screen.getByRole('button', { name: 'Create supplier' }));

    await waitFor(() => {
      expect(suppliersApi.create).toHaveBeenCalledWith(expect.objectContaining({
        name: 'Shenzhen Optics Ltd',
        contactPerson: 'Wei Chen',
        phone: '+86 755 8601 3388',
        whatsappNumber: '+86 138 0013 8000',
        address: '88 Tech Park Ave',
        city: 'Shenzhen',
        country: 'China',
      }));
    });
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
