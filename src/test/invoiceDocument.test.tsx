import { cleanup, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { InvoicePrintDocument } from '../features/invoices/InvoicePrintDocument';
import type { InvoiceDocumentData } from '../api/invoices/invoices.types';

afterEach(cleanup);
const data: InvoiceDocumentData = {
  company: {
    name: 'DNS IMPORT & EXPORT (PVT) LTD.',
    address: 'No. 1441, Hokandara Road, Pannipitiya, Pannipitiya, Sri Lanka, 10230',
    phone: '+94 70 301 0160', email: 'dnsimportnexport@gmail.com', logoUrl: '/logo.png',
  },
  invoice: {
    invoiceNumber: 'INV-000001', invoiceDate: '2026-12-12',
    orderNumber: 'ORD-20261212-00001', customerName: 'Aadhya Electrical',
    customerCode: 'CUS-001', customerPhone: '+94771234567',
    billingAddress: '12 Bokundara, Piliyandala', shippingAddress: '15 Delivery Road',
    poNumber: 'PO-1024', terms: '30 Days Credit', representative: 'Nimal',
    shipDate: '2026-12-11', deliveryNoteNumber: 'DN-00001',
    financials: { subTotal: '1800', discountTotal: '54', totalAmount: '1746' },
    items: [{
      id: 'line-1', productName: 'Welding Electrode', productCode: 'DNS-WELD-01',
      uom: 'PCS', qty: 1, unitPrice: '1800', discountPercentage: '3', lineTotal: '1746',
    }],
  },
};

describe('Shared invoice document', () => {
  it.each(['invoice', 'proforma'] as const)('renders complete %s branding and customer details', (variant) => {
    render(<InvoicePrintDocument data={data} variant={variant} />);
    expect(screen.getByRole('img')).toHaveAttribute('src', '/logo.png');
    expect(screen.getByText(data.company.address)).toBeInTheDocument();
    expect(screen.getByText(/dnsimportnexport@gmail.com/)).toHaveTextContent('+94 70 301 0160');
    for (const value of ['CUS-001', '+94771234567', 'PO-1024', '30 Days Credit', '15 Delivery Road']) {
      expect(screen.getByText(value)).toBeInTheDocument();
    }
    expect(screen.queryByText('Nimal')).not.toBeInTheDocument();
    expect(screen.queryByText('Rep')).not.toBeInTheDocument();
    expect(screen.getByText(/Order · ORD/)).toBeInTheDocument();
    expect(screen.getByText('This is a computer-generated invoice and does not require a signature.')).toBeInTheDocument();
    expect(screen.getByText('Page 1 of 1')).toBeInTheDocument();
  });

  it('preserves all lines and shows the total only on the last page', () => {
    const items = Array.from({ length: 26 }, (_, i) => ({ ...data.invoice.items[0], id: String(i) }));
    render(<InvoicePrintDocument data={{ ...data, invoice: { ...data.invoice, items } }} />);
    const pages = document.querySelectorAll<HTMLElement>('.invoice-print-page');
    expect(pages).toHaveLength(3);
    expect(pages[0].querySelectorAll('tbody tr')).toHaveLength(10);
    expect(pages[1].querySelectorAll('tbody tr')).toHaveLength(15);
    expect(pages[2].querySelectorAll('tbody tr')).toHaveLength(1);
    expect(within(pages[0]).queryByText('Total')).not.toBeInTheDocument();
    expect(within(pages[2]).getByText('Total')).toBeInTheDocument();
  });
});
