import { fireEvent, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Route, Routes } from 'react-router-dom';
import { invoicesApi } from '../api/invoices/invoices.api';
import { InvoiceCreatePage } from '../features/invoices/InvoiceCreatePage';
import { InvoiceListPage } from '../features/invoices/InvoiceListPage';
import { InvoiceDetailPage } from '../features/invoices/InvoiceDetailPage';
import { InvoiceDraftEditPage } from '../features/invoices/InvoiceDraftEditPage';
import { renderFinance } from './financeUiFixtures';
import { invoiceFixture, paginated } from './invoicePaymentFixtures';

const orders = vi.hoisted(() => ({ pending: false }));
const actor = vi.hoisted(() => ({ id: 'manager-1', role: 'SALES_MANAGER' }));

vi.mock('../hooks/useAuth', () => ({ useAuth: () => ({ rawUser: actor }) }));
vi.mock('../api/orders/orders.hooks', async (importOriginal) => ({
  ...await importOriginal<typeof import('../api/orders/orders.hooks')>(),
  useOrdersQuery: () => ({
    data: paginated([{
      id: 'order-1',
      orderNumber: 'SO-2026-0101',
      status: orders.pending ? 'PENDING_APPROVAL' : 'DELIVERED',
      customerNameSnapshot: 'Lanka Electrical',
      items: [],
    }]),
  }),
}));

const draft = { ...invoiceFixture, status: 'DRAFT' as const };

function renderDetail(edit = false) {
  renderFinance(
    <Routes>
      <Route path="/invoices/:id" element={<InvoiceDetailPage />} />
      <Route path="/invoices/:id/edit" element={<InvoiceDraftEditPage />} />
    </Routes>,
    `/invoices/${invoiceFixture.id}${edit ? '/edit' : ''}`,
  );
}

describe('Delivered-order invoice workflow', () => {
  beforeEach(() => {
    actor.id = 'manager-1';
    orders.pending = false;
    vi.spyOn(invoicesApi, 'list').mockResolvedValue(paginated([invoiceFixture]));
    vi.spyOn(invoicesApi, 'getById').mockResolvedValue(draft);
    vi.spyOn(invoicesApi, 'eligibleDeliveryNotes').mockResolvedValue(paginated([]));
  });
  afterEach(() => vi.restoreAllMocks());

  it('opens the draft creation page from the invoice register', async () => {
    renderFinance(<Routes>
      <Route path="/invoices" element={<InvoiceListPage />} />
      <Route path="/invoices/new" element={<InvoiceCreatePage />} />
    </Routes>, '/invoices');
    fireEvent.click(screen.getByRole('button', { name: 'Create Draft Invoice' }));
    expect(await screen.findByText('SO-2026-0101')).toBeInTheDocument();
  });

  it('excludes an order that is still awaiting approval', () => {
    orders.pending = true;
    renderFinance(<InvoiceCreatePage />);
    expect(screen.queryByText('SO-2026-0101')).not.toBeInTheDocument();
    expect(invoicesApi.eligibleDeliveryNotes).not.toHaveBeenCalled();
  });

  it('saves draft terms and keeps the approved line discount read-only', async () => {
    const update = vi.spyOn(invoicesApi, 'updateDraft').mockResolvedValue({ ...draft, creditDays: 14 });
    renderDetail(true);
    const creditDays = await screen.findByLabelText('Credit days');
    expect(screen.getByText('4.76%')).toBeInTheDocument();
    expect(screen.queryByRole('spinbutton', { name: /discount/i })).not.toBeInTheDocument();
    fireEvent.change(creditDays, { target: { value: '14' } });
    fireEvent.change(screen.getByRole('textbox', { name: 'Notes' }), { target: { value: 'Agreed terms' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save Draft Changes' }));
    await waitFor(() => expect(update).toHaveBeenCalledWith(draft.id, {
      creditDays: 14, notes: 'Agreed terms', vatEnabled: false, vatRate: 0,
    }));
  });

  it('shows delivered lines, delivery note links and invoice activity on the current detail page', async () => {
    vi.mocked(invoicesApi.getById).mockResolvedValue({
      ...invoiceFixture,
      records: [{ id: 'record-1', actionType: 'INVOICE_ISSUED', createdAt: invoiceFixture.createdAt }],
    });
    renderDetail();
    expect(await screen.findByRole('link', { name: 'DN-2026-0101' })).toHaveAttribute('href', '/inventory/delivery-notes/note-1');
    expect(screen.getByText('Circuit breaker')).toBeInTheDocument();
    expect(screen.getByText('INVOICE ISSUED')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Print / Save PDF' })).toBeInTheDocument();
  });

  it('requires eligible delivered units before allowing a draft to be created', async () => {
    renderFinance(<InvoiceCreatePage />);
    fireEvent.click(screen.getByText('SO-2026-0101'));
    await waitFor(() => expect(invoicesApi.eligibleDeliveryNotes).toHaveBeenCalled());
    expect(screen.queryByRole('checkbox')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Save Draft Invoice' })).toBeDisabled();
  });

  it('keeps delivered quantities fixed and hides draft mutation actions from another user', async () => {
    actor.id = 'different-manager';
    renderDetail(true);
    expect(await screen.findByRole('cell', { name: '2', exact: true })).toBeInTheDocument();
    expect(screen.queryByRole('spinbutton')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Save Draft Changes' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Submit and Issue' })).not.toBeInTheDocument();
  });
});
