import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { InvoiceDetailPage } from '../features/invoices/InvoiceDetailPage';

const mockUseInvoice = vi.fn();
const mockUpdateDraft = vi.fn();
const mockIssueInvoice = vi.fn();
const mockApprovalAction = vi.fn();
const mockLoadPdfData = vi.fn();
const mockUseAuth = vi.fn();

vi.mock('../hooks/useAuth', () => ({
  useAuth: () => mockUseAuth(),
}));

vi.mock('../api/invoices/invoices.hooks', () => ({
  useInvoice: (id?: string) => mockUseInvoice(id),
  useUpdateInvoiceDraft: () => ({
    mutateAsync: mockUpdateDraft,
    isPending: false,
  }),
  useIssueInvoice: () => ({
    mutateAsync: mockIssueInvoice,
    isPending: false,
  }),
  useInvoiceApprovalAction: () => ({
    mutateAsync: mockApprovalAction,
    isPending: false,
  }),
  useInvoicePdfData: () => ({
    mutateAsync: mockLoadPdfData,
    isPending: false,
  }),
}));

vi.mock('sonner', () => ({
  toast: {
    success: vi.fn(),
    warning: vi.fn(),
    error: vi.fn(),
  },
}));

const sampleDraftInvoice = {
  id: 'inv-7',
  invoiceNumber: 'INV-000007',
  orderId: 'order-5',
  customerId: 'cust-3',
  customerName: 'Devmini Test',
  billingAddress: '279, Bokundara, Maharagama',
  salesRepId: 'user-1',
  vatEnabled: false,
  vatRate: 0,
  status: 'DRAFT',
  invoiceDate: '2026-12-18T00:00:00.000Z',
  creditDays: 90,
  dueDate: '2027-03-18T00:00:00.000Z',
  subTotal: 12800,
  discountTotal: 0,
  taxableAmount: 12800,
  taxAmount: 0,
  totalAmount: 12800,
  notes: '',
  createdBy: 'user-1',
  createdAt: '2026-12-18T00:00:00.000Z',
  updatedAt: '2026-12-18T00:00:00.000Z',
  customer: {
    id: 'cust-3',
    companyName: 'Devmini Test',
    customerCode: 'MA-DE-00003',
  },
  order: {
    id: 'order-5',
    orderNumber: 'ORD-20261216-00005',
    status: 'PARTIALLY_DELIVERED',
  },
  creator: {
    id: 'user-1',
    fullName: 'DNS System Director',
    email: 'director@dns.local',
  },
  deliveryNotes: [],
  items: [
    {
      id: 'item-1',
      productId: 'prod-1',
      productName: 'power bbbbbb',
      productCode: 'DNS-WEL-PB-000001',
      uom: 'PCS',
      qty: 4,
      unitPrice: 3200,
      discountPercentage: 0,
      discountAmount: 0,
      lineSubTotal: 12800,
      lineTotal: 12800,
    },
  ],
  records: [],
};

describe('InvoiceDetailPage – Read-Only Credit Days & Credit Limit Issuance Check', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockUseAuth.mockReturnValue({
      rawUser: { id: 'user-1', role: 'DIRECTOR' },
    });
    mockUseInvoice.mockReturnValue({
      data: sampleDraftInvoice,
      isPending: false,
      isError: false,
      refetch: vi.fn(),
    });
  });

  it('displays Credit days as read-only and omits creditDays when saving draft notes', async () => {
    mockUpdateDraft.mockResolvedValue(sampleDraftInvoice);

    render(
      <MemoryRouter initialEntries={['/invoices/inv-7']}>
        <Routes>
          <Route path="/invoices/:id" element={<InvoiceDetailPage />} />
        </Routes>
      </MemoryRouter>,
    );

    const creditInput = screen.getByLabelText(/Credit days/i) as HTMLInputElement;
    expect(creditInput.value).toBe('90 days');
    expect(creditInput.readOnly).toBe(true);
    expect(creditInput.disabled).toBe(true);

    fireEvent.change(screen.getByLabelText(/^Notes$/i), {
      target: { value: 'Updated billing note' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Save Draft Changes/i }));

    await waitFor(() => {
      expect(mockUpdateDraft).toHaveBeenCalledWith({
        vatEnabled: false,
        vatRate: 0,
        notes: 'Updated billing note',
      });
    });
  });

  it('shows Credit Limit Exceeded popup with Proceed and Cancel, and authorizes override on Proceed', async () => {
    const creditExceededError = {
      response: {
        status: 409,
        data: {
          code: 'CREDIT_LIMIT_EXCEEDED',
          message: "Issuing this invoice will exceed Devmini Test's approved credit limit by 7800.00.",
          details: {
            exceedsCreditLimit: true,
            customerName: 'Devmini Test',
            creditLimit: 50000,
            currentOutstanding: 45000,
            invoiceAmount: 12800,
            projectedExposure: 57800,
            availableCredit: 5000,
            exceededBy: 7800,
          },
        },
      },
    };
    mockIssueInvoice
      .mockRejectedValueOnce(creditExceededError)
      .mockRejectedValueOnce(creditExceededError)
      .mockResolvedValueOnce({
        ...sampleDraftInvoice,
        status: 'ISSUED',
      });

    render(
      <MemoryRouter initialEntries={['/invoices/inv-7']}>
        <Routes>
          <Route path="/invoices/:id" element={<InvoiceDetailPage />} />
        </Routes>
      </MemoryRouter>,
    );

    // 1. Click Submit and Issue -> triggers backend live credit limit check
    fireEvent.click(screen.getByRole('button', { name: /Submit and Issue/i }));

    await waitFor(() => {
      expect(mockIssueInvoice).toHaveBeenCalledWith({ confirmCreditLimitOverride: false });
      expect(screen.getByText('Customer Credit Limit Exceeded')).toBeTruthy();
    });

    // 2. Click Cancel -> closes dialog without issuing
    fireEvent.click(screen.getByRole('button', { name: /^Cancel$/i }));
    await waitFor(() => {
      expect(screen.queryByText('Customer Credit Limit Exceeded')).toBeNull();
    });
    expect(mockIssueInvoice).toHaveBeenCalledTimes(1);

    // 3. Click Submit and Issue again -> click Proceed -> submits confirmCreditLimitOverride: true
    fireEvent.click(screen.getByRole('button', { name: /Submit and Issue/i }));
    await waitFor(() => {
      expect(screen.getByText('Customer Credit Limit Exceeded')).toBeTruthy();
    });

    fireEvent.click(screen.getByRole('button', { name: /^Proceed$/i }));
    await waitFor(() => {
      expect(mockIssueInvoice).toHaveBeenLastCalledWith({ confirmCreditLimitOverride: true });
    });
  });
});
