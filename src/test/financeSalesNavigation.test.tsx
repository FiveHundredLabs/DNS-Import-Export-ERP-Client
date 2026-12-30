import { fireEvent, screen } from '@testing-library/react';
import { Route, Routes, useLocation } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { FinanceInvoiceReceiptPage } from '../features/finance/pages/ar/FinanceInvoiceReceiptPage';
import { FinanceLink } from '../features/finance/components/FinanceLink';
import { PaymentDetailPage } from '../features/payments/PaymentDetailPage';
import { SalesCollectionReportPage } from '../features/reports/sales/SalesCollectionReportPage';
import { financeManagerAuth, renderFinance } from './financeUiFixtures';

const payment = {
  id: 'receipt-1', invoiceId: 'invoice-1', paymentNumber: 'PAY-001', amount: 100,
  collectionDate: '2026-12-13', status: 'PENDING', paymentMethod: 'CASH',
  invoice: { invoiceNumber: 'INV-001', customerName: 'Example customer', balanceAmount: 1000 },
  handoverStatus: 'NOT_HANDED_OVER',
  collector: { id: 'finance-officer', role: { code: 'FINANCE_OFFICER' }, fullName: 'Example collector', roleCode: 'SALES_REP' },
};
vi.mock('../hooks/useAuth', () => ({ useAuth: () => financeManagerAuth }));
vi.mock('../hooks/useUsers', () => ({ useUsers: () => ({ users: [] }) }));
vi.mock('../api/areas/areas.hooks', () => ({ useAreas: () => ({ data: { data: [] } }) }));
vi.mock('../api/customers/customers.hooks', () => ({
  useCustomers: () => ({ data: { data: [] } }),
  useCustomer: () => ({ data: undefined }),
}));
vi.mock('../api/invoice-payments/invoice-payments.hooks', () => ({
  useCollectionSummary: () => ({
    data: {
      detailedPayments: { data: [payment], meta: { total: 1, page: 1, totalPages: 1, pageSize: 25 } },
      scopedCollectors: [], allowedFilterRoles: [], perCollectorSummary: [], dateWiseSummary: [],
    },
  }),
  useInvoicePayment: () => ({ data: payment }),
  useApproveInvoicePayment: () => ({ isPending: false }),
}));
vi.mock('../api/invoice-payments', () => ({
  useRecordBulkInvoicePayment: () => ({ isPending: false, reset: () => {} }),
}));

function CurrentQuery() {
  return <output aria-label="Current query">{useLocation().search}</output>;
}

describe('Sales navigation for Finance', () => {
  it('offers direct approval for a payment recorded by a different Finance user', () => {
    renderFinance(<PaymentDetailPage backPath="/finance/collections" />);
    expect(screen.getByText('Awaiting Finance approval')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Approve payment' })).toBeInTheDocument();
  });

  it('restores the search and status after opening a tracking receipt', async () => {
    renderFinance(
      <Routes>
        <Route path="/finance/collections" element={<><SalesCollectionReportPage receiptBasePath="/finance/collections" /><CurrentQuery /></>} />
        <Route path="/finance/collections/:id" element={<PaymentDetailPage backPath="/finance/collections" />} />
      </Routes>,
      '/finance/collections',
    );

    fireEvent.change(screen.getByPlaceholderText('Receipt #, Invoice #, Customer...'), { target: { value: 'PAY-001' } });
    fireEvent.change(screen.getByLabelText('Status'), { target: { value: 'PENDING' } });
    fireEvent.click(screen.getByRole('row', { name: /PAY-001/i }));
    fireEvent.click(screen.getByRole('button', { name: 'Back' }));

    expect(screen.getByPlaceholderText('Receipt #, Invoice #, Customer...')).toHaveValue('PAY-001');
    expect(screen.getByLabelText('Status')).toHaveValue('PENDING');
    expect(screen.getByLabelText('Current query')).toHaveTextContent('status=PENDING');
  });

  it('keeps the filtered PDC Vault as the cheque collection breadcrumb destination', () => {
    renderFinance(
      <Routes>
        <Route path="/finance/ar/pdc-vault" element={
          <FinanceLink fromLabel="PDC Vault" to="/finance/receipts/new?method=cheque">Record cheque collection</FinanceLink>
        } />
        <Route path="/finance/receipts/new" element={<FinanceInvoiceReceiptPage />} />
      </Routes>,
      '/finance/ar/pdc-vault?status=MATURED',
    );

    fireEvent.click(screen.getByRole('link', { name: 'Record cheque collection' }));
    expect(screen.getByLabelText('Cheque number')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'PDC Vault' })).toHaveAttribute('href', '/finance/ar/pdc-vault?status=MATURED');
  });
});
