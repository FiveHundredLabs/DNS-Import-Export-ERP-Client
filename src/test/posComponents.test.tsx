import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import React from 'react';
import '@testing-library/jest-dom';
import { render, screen, fireEvent } from '@testing-library/react';
import { authService } from '../services/AuthService';
import { apiClient } from '../api/client';
import { renderFinance } from './financeUiFixtures';
import { ShowroomPOSTerminal } from '../features/pos/ShowroomPOSTerminal';
import { POSTransactionHistoryPage } from '../features/pos/POSTransactionHistoryPage';
import { POSSessionsPage } from '../features/pos/POSSessionsPage';
import { ThermalReceiptModal } from '../features/pos/ThermalReceiptModal';
import { CashMovementModal } from '../features/pos/CashMovementModal';
import { CloseShiftModal } from '../features/pos/CloseShiftModal';
import { OpenShiftModal } from '../features/pos/OpenShiftModal';
import { POSPaymentModal } from '../features/pos/POSPaymentModal';
import { MOCK_POS_TRANSACTIONS, MOCK_POS_SESSIONS } from '../mock/mockPOS';

describe('POS components and finance register history', () => {
  beforeEach(() => {
    authService.switchRole('SHOWROOM_CASHIER');
  });

  afterEach(() => vi.restoreAllMocks());
  it('renders the legacy terminal scanner, catalog and empty cart', () => {
    renderFinance(<ShowroomPOSTerminal />);
    expect(screen.getByText('POWER TOOLS POS')).toBeInTheDocument();
    expect(screen.getByPlaceholderText(/Scan barcode or enter SKU/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'All Catalog' })).toBeInTheDocument();
    expect(screen.getByText('Cart is empty')).toBeInTheDocument();
  });

  it('renders ThermalReceiptModal with 80mm ESC/POS layout, totals, and print action', () => {
    const tx = MOCK_POS_TRANSACTIONS[0];
    render(
      <ThermalReceiptModal
        isOpen={true}
        transaction={tx}
        onClose={() => {}}
      />
    );

    expect(screen.getAllByText('DNS IMPORT & EXPORT (PVT) LTD').length).toBeGreaterThan(0);
    expect(screen.getByText('Showroom Sales Outlet')).toBeInTheDocument();
    expect(screen.getByText(tx.receiptNumber)).toBeInTheDocument();
    expect(screen.getByText(tx.cashierName)).toBeInTheDocument();
    expect(screen.getByText('Print Receipt')).toBeInTheDocument();
  });

  it('renders CashMovementModal with Cash In / Cash Out toggle and required fields', () => {
    render(
      <CashMovementModal
        isOpen={true}
        onClose={() => {}}
        onRecord={async () => {}}
        currentFloat={15000}
      />
    );

    expect(screen.getByText('Float Cash Management')).toBeInTheDocument();
    expect(screen.getByText(/Cash In \(Add Float\)/)).toBeInTheDocument();
    expect(screen.getByText(/Cash Out \(Safe Drop\)/)).toBeInTheDocument();
    expect(screen.getByText(/Reason \/ Justification/)).toBeInTheDocument();
  });

  it('renders CloseShiftModal with mathematical reconciliation and counted cash input', () => {
    const session = MOCK_POS_SESSIONS[0];
    render(
      <CloseShiftModal
        isOpen={true}
        session={session}
        cashSalesTotal={33250}
        onClose={() => {}}
        onConfirmClose={async () => {}}
      />
    );

    expect(screen.getByText('Close Cashier Shift')).toBeInTheDocument();
    expect(screen.getByText('Shift Cash Reconciliation')).toBeInTheDocument();
    expect(screen.getByText('Opening Float:')).toBeInTheDocument();
    expect(screen.getByText(/Counted Physical Cash in Drawer/)).toBeInTheDocument();
    expect(screen.getByText('Reconcile & Close Shift')).toBeInTheDocument();
  });

  it('renders OpenShiftModal with opening float input', () => {
    render(
      <OpenShiftModal
        isOpen={true}
        cashierName="Chathura Alwis"
        onClose={() => {}}
        onOpenShift={async () => {}}
      />
    );

    expect(screen.getByText('Open Cashier Shift')).toBeInTheDocument();
    expect(screen.getByText(/Opening Float Cash/)).toBeInTheDocument();
    expect(screen.getByText('Start Active Shift')).toBeInTheDocument();
  });

  it('renders POSPaymentModal with Cash, Card, Cheque tender options and change calculator', () => {
    render(
      <POSPaymentModal
        isOpen={true}
        totalAmount={7670}
        customerName="Walk-in Retail Customer"
        onClose={() => {}}
        onConfirmPayment={async () => {}}
      />
    );

    expect(screen.getByText('Showroom Checkout Tender')).toBeInTheDocument();
    expect(screen.getByText('Cash')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Card' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Bank Transfer' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Split (Cash+Card)' })).toBeInTheDocument();
    expect(screen.getByText('Cheque')).toBeInTheDocument();
    expect(screen.getByText('Exact')).toBeInTheDocument();
    expect(screen.getByText('Complete Sale & Print Receipt')).toBeInTheDocument();
  });

  it('loads persisted receipts and refund status and filters by SKU', async () => {
    const list = vi.spyOn(apiClient, 'get').mockResolvedValue({ data: { success: true, data: [{
      id: 'receipt-id', receiptNumber: 'POS-LIVE-101', status: 'REFUNDED', paymentMethod: 'CASH',
      cashierName: 'Test Cashier', createdAt: '2026-12-16T06:00:00Z', totalAmount: '1000.00',
      refunds: [],
      items: [{ id: 'item-id', productName: 'Test Socket', sku: 'SKU-TEST', barcode: 'BC-01', quantity: 1 }],
    }] } });
    renderFinance(<POSTransactionHistoryPage />, '/pos/transactions');
    expect(await screen.findByText('POS-LIVE-101')).toBeInTheDocument();

    const search = screen.getByPlaceholderText(/Search receipt #, customer, cashier/);
    fireEvent.change(search, { target: { value: 'not-a-match' } });
    expect(screen.queryByText('POS-LIVE-101')).toBeNull();
    fireEvent.change(search, { target: { value: 'SKU-TEST' } });
    expect(screen.getByText('POS-LIVE-101')).toBeInTheDocument();

    expect(screen.getByRole('row', { name: /POS-LIVE-101.*Refunded/ })).toBeInTheDocument();
    expect(list).toHaveBeenCalledWith('/pos/transactions', { params: undefined });
    expect(screen.queryByRole('button', { name: 'Refund', exact: true })).toBeNull();
  });

  it('loads persisted shifts and opens the saved reconciliation summary', async () => {
    const session = {
      id: 'session-id', sessionNumber: 'SHIFT-LIVE-101', cashierName: 'Test Cashier', status: 'CLOSED',
      openedAt: '2026-12-16T06:00:00Z', closedAt: '2026-12-16T08:00:00Z',
      openingBalance: '1000', totalSales: '120', expectedCash: '1120', actualCash: '1100',
      cashDifference: '-20', cashInTotal: '0', cashOutTotal: '0', cashRefundsTotal: '0', cashHandoverTotal: '0',
    };
    const request = vi.spyOn(apiClient, 'get')
      .mockResolvedValueOnce({ data: { success: true, data: [session] } })
      .mockResolvedValueOnce({
        data: { success: true, data: { ...session, transactions: [], cashMovements: [], refunds: [] } },
      });
    renderFinance(<POSSessionsPage />, '/pos/sessions');
    expect(await screen.findByText('SHIFT-LIVE-101')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'View Summary' }));
    expect(await screen.findByText(/Shift #SHIFT-LIVE-101/)).toBeInTheDocument();
    expect(request).toHaveBeenNthCalledWith(2, '/pos/finance-register/sessions/session-id', undefined);
    expect(screen.getByText(/\(SHORT\)/)).toBeInTheDocument();
  });

  it('lets the legacy terminal switch catalog filters', () => {
    renderFinance(<ShowroomPOSTerminal />);
    const electrical = screen.getByRole('button', { name: 'Switchgear & Breakers' });
    fireEvent.click(electrical);
    expect(electrical).toHaveClass('bg-slate-900');
    expect(screen.getByRole('button', { name: 'All Catalog' })).not.toHaveClass('bg-slate-900');
  });

  it('reports an unknown barcode without adding a cart item in the legacy terminal', () => {
    renderFinance(<ShowroomPOSTerminal />);
    const scanner = screen.getByPlaceholderText(/Scan barcode or enter SKU/);
    fireEvent.change(scanner, { target: { value: 'UNKNOWN-BARCODE' } });
    fireEvent.click(screen.getByRole('button', { name: 'Add Item' }));
    expect(screen.getByText(/Product not found for "UNKNOWN-BARCODE"/)).toBeInTheDocument();
    expect(screen.getByText('Cart is empty')).toBeInTheDocument();
  });
});
