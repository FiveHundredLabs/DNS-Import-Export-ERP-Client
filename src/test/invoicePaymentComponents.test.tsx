import { afterEach, describe, it, expect, vi } from 'vitest';
import React from 'react';
import '@testing-library/jest-dom';
import { render, screen, fireEvent, within } from '@testing-library/react';
import { Routes, Route, useLocation } from 'react-router-dom';
import { InvoiceStatusBadge } from '../features/invoices/InvoiceStatusBadge';
import { InvoiceListPage } from '../features/invoices/InvoiceListPage';
import { InvoiceDetailPage } from '../features/invoices/InvoiceDetailPage';
import { PaymentStatusBadge } from '../features/payments/PaymentStatusBadge';
import { PaymentListPage } from '../features/payments/PaymentListPage';
import { PaymentCollectionPage } from '../features/payments/PaymentCollectionPage';
import { PaymentDetailPage } from '../features/payments/PaymentDetailPage';
import { ThermalReceiptModal } from '../features/payments/ThermalReceiptModal';
import { MOCK_PAYMENTS } from '../mock/mockPayments';
import { invoicesApi } from '../api/invoices/invoices.api';
import { invoicePaymentsApi } from '../api/invoice-payments/invoice-payments.api';
import type { HandoverCollectionItem } from '../api/invoice-payments/invoice-payments.types';
import { invoiceFixture, paymentFixture, paginated } from './invoicePaymentFixtures';
import { renderFinance } from './financeUiFixtures';

const actor = vi.hoisted(() => ({ id: 'collector-1', role: 'SALES_REP' as string }));
vi.mock('../hooks/useAuth', () => ({
  useAuth: () => ({ rawUser: actor, currentUser: actor, role: actor.role, hasPermission: () => false }),
}));

function Destination() {
  const location = useLocation();
  return <output aria-label="Destination">{location.pathname}{location.search}</output>;
}

afterEach(() => {
  actor.role = 'SALES_REP';
  vi.restoreAllMocks();
});

describe('Phase 7 — Invoice & Payment UI Components', () => {
  it('renders InvoiceStatusBadge with all expected status badges', () => {
    const { rerender } = render(<InvoiceStatusBadge status="ISSUED" />);
    expect(screen.getByText('Issued')).toBeInTheDocument();

    rerender(<InvoiceStatusBadge status="PARTIALLY_PAID" />);
    expect(screen.getByText('Partially Paid')).toBeInTheDocument();

    rerender(<InvoiceStatusBadge status="PAID" />);
    expect(screen.getByText('Paid')).toBeInTheDocument();

    rerender(<InvoiceStatusBadge status="OVERDUE" />);
    expect(screen.getByText('Overdue')).toBeInTheDocument();

    rerender(<InvoiceStatusBadge status="DRAFT" />);
    expect(screen.getByText('Draft')).toBeInTheDocument();

    rerender(<InvoiceStatusBadge status="COLLECTED" />);
    expect(screen.getByText('Collected')).toBeInTheDocument();

    rerender(<InvoiceStatusBadge status="PARTIALLY_COLLECTED" />);
    expect(screen.getByText('Partially Collected')).toBeInTheDocument();

    rerender(<InvoiceStatusBadge status="CANCELLED" />);
    expect(screen.getByText('Cancelled')).toBeInTheDocument();
  });

  it('renders PaymentStatusBadge with all expected payment status variants', () => {
    const { rerender } = render(<PaymentStatusBadge status="PENDING_APPROVAL" />);
    expect(screen.getByText('Pending Finance Approval')).toBeInTheDocument();

    rerender(<PaymentStatusBadge status="APPROVED" />);
    expect(screen.getByText('Approved by Finance')).toBeInTheDocument();

    rerender(<PaymentStatusBadge status="REJECTED" />);
    expect(screen.getByText('Rejected')).toBeInTheDocument();
  });

  it('renders the live invoice register with collection and accounting filters', async () => {
    vi.spyOn(invoicesApi, 'list').mockResolvedValue(paginated([invoiceFixture]));
    renderFinance(<InvoiceListPage />, '/invoices');

    expect(await screen.findByText(invoiceFixture.invoiceNumber)).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Invoices' })).toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: 'Search invoices' })).toBeInTheDocument();
    expect(screen.getByLabelText('Filter invoice status')).toBeInTheDocument();
    expect(screen.getByLabelText('Filter collection status')).toBeInTheDocument();
  });

  it('shows invoice details and offers the live print action', async () => {
    vi.spyOn(invoicesApi, 'getById').mockResolvedValue(invoiceFixture);
    renderFinance(<Routes><Route path="/invoices/:id" element={<InvoiceDetailPage />} /></Routes>,
      `/invoices/${invoiceFixture.id}`);

    expect(await screen.findByRole('heading', { name: invoiceFixture.invoiceNumber })).toBeInTheDocument();
    expect(screen.getByText('Invoice and Customer')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'SO-2026-0101' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Print / Save PDF' })).toBeInTheDocument();
  });

  it('shows the live wallet and pending handover actions', async () => {
    const totals = { cash: 8000, cheque: 0, bankTransfer: 0, total: 8000, count: 1 };
    const item: HandoverCollectionItem = {
      ...paymentFixture,
      amount: 8000,
      collectionDay: '2026-12-10',
      isHandoverOverdue: false,
      daysPendingHandover: 0,
      paymentNumber: 'PAY-2026-0101',
      handoverStatus: 'NOT_HANDED_OVER',
      collector: { id: 'collector-1', fullName: 'Kasun Wickramasinghe', displayName: 'Kasun Wickramasinghe' },
      invoice: { id: invoiceFixture.id, invoiceNumber: invoiceFixture.invoiceNumber,
        customerId: invoiceFixture.customerId, customerName: invoiceFixture.customerName },
    };
    vi.spyOn(invoicePaymentsApi, 'getMyHandoverCollections').mockResolvedValue({
      summary: {
        notHandedOverTotals: { ...totals, overdueCount: 0, overdueTotal: 0 },
        handoverRequestedTotals: { cash: 0, cheque: 0, bankTransfer: 0, total: 0, count: 0 },
      },
      items: [item],
      groupedByDate: [{ date: item.collectionDay, totalAmount: item.amount, overdueCount: 0, items: [item] }],
    });
    renderFinance(<PaymentListPage />, '/payments');

    expect(screen.getByRole('heading', { name: 'Cash in Hand (Wallet)' })).toBeInTheDocument();
    expect(await screen.findByRole('button', { name: 'Request to Handover' })).toBeInTheDocument();
    expect(screen.getByText('Not Handed Over Total')).toBeInTheDocument();
    expect(screen.getAllByText(paymentFixture.paymentNumber!).length).toBeGreaterThan(0);
  });

  it('preserves the customer, invoice and amount when opening an old sales collection link', async () => {
    renderFinance(<Routes>
      <Route path="/payments/new" element={<PaymentCollectionPage />} />
      <Route path="/payments/collect/:customerId" element={<Destination />} />
    </Routes>, '/payments/new?customerId=customer-1&invoiceId=invoice-1&amount=8000');
    expect(await screen.findByLabelText('Destination')).toHaveTextContent(
      '/payments/collect/customer-1?invoiceId=invoice-1&amount=8000',
    );
  });

  it('sends old other-receipt links to the live Finance receipt entry point', async () => {
    actor.role = 'FINANCE_MANAGER';
    renderFinance(<Routes>
      <Route path="/payments/new" element={<PaymentCollectionPage />} />
      <Route path="/finance/receipts/new" element={<Destination />} />
    </Routes>, '/payments/new?type=other&from=finance');
    expect(await screen.findByLabelText('Destination')).toHaveTextContent('/finance/receipts/new?type=other');
  });

  it('prints a single allocation using its own payment reference, with the batch separately identified', async () => {
    vi.spyOn(invoicePaymentsApi, 'getById').mockResolvedValue(paymentFixture);
    renderFinance(<Routes><Route path="/payments/:id" element={<PaymentDetailPage />} /></Routes>,
      `/payments/${paymentFixture.id}`);

    expect(await screen.findByRole('link', { name: invoiceFixture.invoiceNumber })).toHaveAttribute('href', `/invoices/${invoiceFixture.id}`);
    expect(screen.getByText(paymentFixture.batchReceiptNumber!)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Save PDF' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Thermal Receipt' }));
    const receiptNumber = await screen.findByText('Rcpt No:');
    expect(within(receiptNumber.parentElement!).getByText(paymentFixture.paymentNumber!)).toBeInTheDocument();
    expect(within(receiptNumber.parentElement!).queryByText(paymentFixture.batchReceiptNumber!)).not.toBeInTheDocument();
  });

  it('renders ThermalReceiptModal with realistic 80mm ESC/POS layout', () => {
    render(
      <ThermalReceiptModal
        isOpen={true}
        onClose={() => {}}
        payment={MOCK_PAYMENTS[0]}
        customerBalance={450000}
      />
    );

    expect(screen.getByText(/Thermal Receipt Preview/i)).toBeInTheDocument();
    expect(screen.getAllByText('DNS IMPORT & EXPORT (PVT) LTD').length).toBeGreaterThan(0);
    expect(screen.getByText(MOCK_PAYMENTS[0].receiptNumber)).toBeInTheDocument();
    expect(screen.getByText('Print & Handover')).toBeInTheDocument();
  });
});
