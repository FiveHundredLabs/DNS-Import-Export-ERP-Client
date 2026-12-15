import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { InvoiceCreatePage } from '../features/invoices/InvoiceCreatePage';

const mockNavigate = vi.fn();
const mockMutateAsync = vi.fn();
const mockUseAuth = vi.fn();
const mockUseOrdersQuery = vi.fn();
const mockUseEligibleInvoiceDeliveryNotes = vi.fn();

vi.mock('react-router-dom', async () => {
  const actual = await vi.importActual<typeof import('react-router-dom')>('react-router-dom');
  return {
    ...actual,
    useNavigate: () => mockNavigate,
  };
});

vi.mock('../hooks/useAuth', () => ({
  useAuth: () => mockUseAuth(),
}));

vi.mock('../api/orders/orders.hooks', () => ({
  useOrdersQuery: (params: unknown) => mockUseOrdersQuery(params),
}));

vi.mock('../api/invoices/invoices.hooks', () => ({
  useEligibleInvoiceDeliveryNotes: (orderId?: string, page?: number, limit?: number) =>
    mockUseEligibleInvoiceDeliveryNotes(orderId, page, limit),
  useCreateInvoiceDraft: () => ({
    mutateAsync: mockMutateAsync,
    isPending: false,
  }),
}));

vi.mock('sonner', () => ({
  toast: {
    success: vi.fn(),
    error: vi.fn(),
  },
}));

describe('InvoiceCreatePage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockUseAuth.mockReturnValue({
      rawUser: { id: 'user-1', role: 'SALES_MANAGER' },
    });
    mockUseOrdersQuery.mockReturnValue({
      data: {
        data: [
          {
            id: 'order-1',
            orderNumber: 'ORD-20261204-00001',
            status: 'DELIVERED',
            customerNameSnapshot: 'Aadhya Ele',
            customerCodeSnapshot: 'CUST-001',
            requestedCreditDays: 30,
            totalAmount: 6063,
            items: [
              {
                id: 'item-1',
                productNameSnapshot: 'test',
                orderedQuantity: 1,
                unitPriceSnapshot: 4100,
                discountPercentage: 0,
              },
              {
                id: 'item-2',
                productNameSnapshot: 'test one',
                orderedQuantity: 1,
                unitPriceSnapshot: 1963,
                discountPercentage: 5,
              },
            ],
          },
        ],
        meta: { total: 1, page: 1, totalPages: 1 },
      },
      isPending: false,
      isError: false,
      isPlaceholderData: false,
      refetch: vi.fn(),
    });
    mockUseEligibleInvoiceDeliveryNotes.mockImplementation((orderId?: string) => ({
      data: orderId
        ? {
            data: [
              {
                id: 'dn-1',
                deliveryNoteNumber: 'DN-20261204-00001',
                status: 'DELIVERED',
                dispatchedAt: '2026-12-04T10:00:00.000Z',
                eligibleUnitCount: 2,
              },
            ],
            meta: { total: 1, page: 1, totalPages: 1 },
          }
        : undefined,
      isPending: false,
      isError: false,
      isPlaceholderData: false,
      refetch: vi.fn(),
    }));
  });

  it('renders Sales Orders and Delivery Notes cleanly without UTF-8 mojibake and creates a draft invoice', async () => {
    mockMutateAsync.mockResolvedValue({ id: 'inv-1', invoiceNumber: 'INV-20261215-00001' });

    const { container } = render(
      <MemoryRouter>
        <InvoiceCreatePage />
      </MemoryRouter>,
    );

    expect(screen.getByText('ORD-20261204-00001')).toBeTruthy();
    expect(screen.getByText('Aadhya Ele')).toBeTruthy();
    expect(container.textContent).not.toContain('Â·');
    expect(container.textContent).not.toContain('â€');

    // Step 1: Select Sales Order
    fireEvent.click(screen.getByText('ORD-20261204-00001'));

    expect(screen.getByText('DN-20261204-00001')).toBeTruthy();
    expect(screen.getByText(/2 uninvoiced units/i)).toBeTruthy();
    expect(container.textContent).not.toContain('Â·');

    // Step 2: Select Delivery Note
    const checkbox = screen.getByRole('checkbox');
    fireEvent.click(checkbox);

    // Step 3: Add notes and submit
    fireEvent.change(screen.getByLabelText(/Invoice notes/i), {
      target: { value: 'Billing note' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Save Draft Invoice/i }));

    await waitFor(() => {
      expect(mockMutateAsync).toHaveBeenCalledWith({
        orderId: 'order-1',
        deliveryNoteIds: ['dn-1'],
        vatEnabled: false,
        notes: 'Billing note',
      });
    });
    expect(mockNavigate).toHaveBeenCalledWith('/invoices/inv-1');
  });

  it('blocks unauthorized roles from creating invoice drafts', () => {
    mockUseAuth.mockReturnValue({ rawUser: { id: 'user-2', role: 'SALES_REP' } });

    render(
      <MemoryRouter>
        <InvoiceCreatePage />
      </MemoryRouter>,
    );

    expect(screen.getByText('Your role cannot create invoice drafts.')).toBeTruthy();
  });
});
