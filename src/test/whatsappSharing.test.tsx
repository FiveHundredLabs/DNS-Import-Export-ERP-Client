import { describe, expect, it, vi, beforeEach } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import {
  buildWhatsAppChatUrl,
  buildWhatsAppDocumentMessage,
  normalizeWhatsAppNumber,
  openWhatsAppChat,
} from '../services/whatsappShare';
import { SendWhatsAppButton } from '../components/common/SendWhatsAppButton';
import { PublicDocumentPage } from '../features/public-documents/PublicDocumentPage';
import { publicDocumentsApi } from '../api/public-documents/public-documents.api';

vi.mock('../api/public-documents/public-documents.api', () => ({
  publicDocumentsApi: {
    createShare: vi.fn(),
    revokeShare: vi.fn(),
    getPublicDocument: vi.fn(),
  },
}));

vi.mock('sonner', () => ({
  toast: {
    success: vi.fn(),
    error: vi.fn(),
    info: vi.fn(),
  },
}));

const mockUseAuth = vi.fn();
vi.mock('../hooks/useAuth', () => ({
  useAuth: () => mockUseAuth(),
}));

const mockUseInvoice = vi.fn();
vi.mock('../api/invoices/invoices.hooks', () => ({
  useInvoice: (...args: unknown[]) => mockUseInvoice(...args),
  useUpdateInvoiceDraft: () => ({ mutateAsync: vi.fn(), isPending: false }),
  useIssueInvoice: () => ({ mutateAsync: vi.fn(), isPending: false }),
  useInvoiceApprovalAction: () => ({ mutateAsync: vi.fn(), isPending: false }),
  useInvoicePdfData: () => ({ mutateAsync: vi.fn(), isPending: false }),
}));

const mockUsePurchaseOrder = vi.fn();
vi.mock('../hooks/usePurchaseOrders', () => ({
  usePurchaseOrder: (...args: unknown[]) => mockUsePurchaseOrder(...args),
  usePurchaseOrderActivity: () => ({ data: [], refetch: vi.fn() }),
  usePurchaseOrderActions: () => ({
    submitPO: vi.fn(),
    verifyPO: vi.fn(),
    approvePO: vi.fn(),
    rejectPO: vi.fn(),
    issuePO: vi.fn(),
  }),
}));

describe('WhatsApp Sharing Service', () => {
  it('normalizes Sri Lankan and international phone numbers properly', () => {
    expect(normalizeWhatsAppNumber('0771234567')).toBe('94771234567');
    expect(normalizeWhatsAppNumber('77 123 4567')).toBe('94771234567');
    expect(normalizeWhatsAppNumber('+94 77 123 4567')).toBe('94771234567');
    expect(normalizeWhatsAppNumber('0094712345678')).toBe('94712345678');
    expect(normalizeWhatsAppNumber('+44 7911 123456')).toBe('447911123456');

    expect(normalizeWhatsAppNumber('')).toBeNull();
    expect(normalizeWhatsAppNumber('12345')).toBeNull();
    expect(normalizeWhatsAppNumber('+9477123')).toBeNull();
    expect(normalizeWhatsAppNumber('not-a-phone')).toBeNull();
  });

  it('generates distinct, personalized DNS Import & Export templates for all 4 document types', () => {
    const publicUrl = 'https://erp.dns.lk/public/documents/secureToken1234567890';

    const invoiceMsg = buildWhatsAppDocumentMessage({
      documentType: 'SALES_INVOICE',
      recipientName: 'Nipun',
      documentNumber: 'INV-2026-0042',
      totalAmount: '45250.00',
      publicUrl,
      dueDate: '2027-01-15T00:00:00.000Z',
    });
    expect(invoiceMsg).toContain('Dear Nipun,');
    expect(invoiceMsg).toContain('DNS Import & Export (Pvt) Ltd');
    expect(invoiceMsg).toContain('*Invoice No:* INV-2026-0042');
    expect(invoiceMsg).toContain('*Total Amount:* LKR 45,250.00');
    expect(invoiceMsg).toContain(publicUrl);

    const proformaMsg = buildWhatsAppDocumentMessage({
      documentType: 'PROFORMA_INVOICE',
      recipientName: 'Saman',
      documentNumber: 'ORD-2026-0088',
      totalAmount: '128900.50',
      publicUrl,
    });
    expect(proformaMsg).toContain('Dear Saman,');
    expect(proformaMsg).toContain('Proforma Invoice');
    expect(proformaMsg).toContain('*Proforma Ref:* ORD-2026-0088');
    expect(proformaMsg).toContain('*Estimated Total:* LKR 128,900.50');
    expect(proformaMsg).toContain(publicUrl);

    const poMsg = buildWhatsAppDocumentMessage({
      documentType: 'PURCHASE_ORDER',
      recipientName: 'Kamal',
      documentNumber: 'PO-2026-0019',
      totalAmount: '640000.00',
      publicUrl,
      expectedDeliveryDate: '2026-12-28T00:00:00.000Z',
    });
    expect(poMsg).toContain('Dear Kamal,');
    expect(poMsg).toContain('approved Purchase Order');
    expect(poMsg).toContain('*Purchase Order No:* PO-2026-0019');
    expect(poMsg).toContain('*Order Total:* LKR 640,000.00');
    expect(poMsg).toContain(publicUrl);

    const receiptMsg = buildWhatsAppDocumentMessage({
      documentType: 'PAYMENT_RECEIPT',
      recipientName: 'Aadhya',
      documentNumber: 'PAY-2026-0007',
      totalAmount: '1746.00',
      publicUrl,
      paymentMethod: 'CASH',
    });
    expect(receiptMsg).toContain('Dear Aadhya,');
    expect(receiptMsg).toContain('*Receipt No:* PAY-2026-0007');
    expect(receiptMsg).toContain('*Amount Received:* LKR 1,746.00');
    expect(receiptMsg).toContain(publicUrl);

    const uniqueTemplates = new Set([invoiceMsg, proformaMsg, poMsg, receiptMsg]);
    expect(uniqueTemplates.size).toBe(4);
  });

  it('constructs properly encoded wa.me chat URLs', () => {
    const url = buildWhatsAppChatUrl('94771234567', 'Hello Nipun\nTotal: LKR 1,000.00');
    expect(url).toBe('https://wa.me/94771234567?text=Hello%20Nipun%0ATotal%3A%20LKR%201%2C000.00');
  });
});

describe('SendWhatsAppButton Component', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('opens recipient WhatsApp chat with pre-filled public document link when valid number exists', async () => {
    const openSpy = vi.spyOn(window, 'open').mockImplementation(() => null);
    vi.mocked(publicDocumentsApi.createShare).mockResolvedValueOnce({
      shareId: 'share-1',
      token: 'tok_secure_123456789012345678901234567890',
      publicPath: '/public/documents/tok_secure_123456789012345678901234567890',
      documentType: 'SALES_INVOICE',
      documentNumber: 'INV-2026-0001',
      recipientName: 'Nipun',
      recipientCompanyName: 'Nipun Traders',
      recipientPhone: '0771234567',
      totalAmount: '55000.00',
      currency: 'LKR',
      documentDate: '2026-12-15T00:00:00.000Z',
      dueDate: '2027-01-14T00:00:00.000Z',
      expectedDeliveryDate: null,
      paymentMethod: null,
      expiresAt: '2027-03-15T00:00:00.000Z',
    });

    render(<SendWhatsAppButton documentType="SALES_INVOICE" documentId="inv-uuid-1" />);

    const btn = screen.getByRole('button', { name: /send whatsapp/i });
    expect(btn).toBeInTheDocument();
    fireEvent.click(btn);

    await waitFor(() => {
      expect(publicDocumentsApi.createShare).toHaveBeenCalledWith({
        documentType: 'SALES_INVOICE',
        documentId: 'inv-uuid-1',
      });
      expect(openSpy).toHaveBeenCalledTimes(1);
    });

    const openedUrl = openSpy.mock.calls[0][0] as string;
    expect(openedUrl).toContain('https://wa.me/94771234567?text=');
    expect(decodeURIComponent(openedUrl)).toContain('Dear Nipun,');
    expect(decodeURIComponent(openedUrl)).toContain('/public/documents/tok_secure_123456789012345678901234567890');
    openSpy.mockRestore();
  });

  it('prompts user to enter a valid WhatsApp number instead of navigating to an invalid chat', async () => {
    const openSpy = vi.spyOn(window, 'open').mockImplementation(() => null);
    vi.mocked(publicDocumentsApi.createShare).mockResolvedValueOnce({
      shareId: 'share-2',
      token: 'tok_secure_999999999999999999999999999999',
      publicPath: '/public/documents/tok_secure_999999999999999999999999999999',
      documentType: 'PURCHASE_ORDER',
      documentNumber: 'PO-2026-0010',
      recipientName: 'Kamal',
      recipientCompanyName: 'Lanka Electro',
      recipientPhone: null,
      totalAmount: '120000.00',
      currency: 'LKR',
      documentDate: '2026-12-15T00:00:00.000Z',
      dueDate: null,
      expectedDeliveryDate: null,
      paymentMethod: null,
      expiresAt: null,
    });

    render(<SendWhatsAppButton documentType="PURCHASE_ORDER" documentId="po-uuid-1" />);
    fireEvent.click(screen.getByRole('button', { name: /send whatsapp/i }));

    await waitFor(() => {
      expect(screen.getByText(/Enter Recipient WhatsApp Number/i)).toBeInTheDocument();
    });
    expect(openSpy).not.toHaveBeenCalled();

    const phoneInput = screen.getByPlaceholderText(/077 123 4567/i);
    fireEvent.change(phoneInput, { target: { value: '0719876543' } });
    fireEvent.click(screen.getByRole('button', { name: /Open WhatsApp Chat/i }));

    expect(openSpy).toHaveBeenCalledTimes(1);
    expect(openSpy.mock.calls[0][0]).toContain('https://wa.me/94719876543?text=');
    openSpy.mockRestore();
  });
});

describe('PublicDocumentPage Viewer', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders an issued Sales Invoice publicly with Download PDF button and without requiring auth', async () => {
    vi.mocked(publicDocumentsApi.getPublicDocument).mockResolvedValueOnce({
      documentType: 'SALES_INVOICE',
      documentNumber: 'INV-2026-0055',
      expiresAt: '2027-03-15T00:00:00.000Z',
      company: {
        name: 'DNS IMPORT & EXPORT (PVT) LTD',
        address: 'Colombo 11, Sri Lanka',
        phone: '+94 11 234 5678',
        email: 'sales@dns.lk',
      },
      document: {
        invoiceNumber: 'INV-2026-0055',
        status: 'ISSUED',
        invoiceDate: '2026-12-15T00:00:00.000Z',
        dueDate: '2027-01-14T00:00:00.000Z',
        creditDays: 30,
        customerName: 'Nipun Traders',
        customerPhone: '+94771234567',
        customerCode: 'CUST-001',
        billingAddress: 'Kandy Road, Colombo',
        orderNumber: 'ORD-2026-0011',
        poNumber: null,
        terms: '30 Days Credit',
        representative: 'Aruna',
        shipDate: null,
        shippingAddress: null,
        deliveryNoteNumber: null,
        notes: null,
        financials: {
          subTotal: '50000.00',
          discountTotal: '0.00',
          totalAmount: '50000.00',
          paidAmount: '0.00',
          balanceAmount: '50000.00',
        },
        items: [
          {
            lineNo: 1,
            productName: 'Power Grill',
            productCode: 'PG-001',
            uom: 'PCS',
            qty: 5,
            unitPrice: '10000.00',
            discountPercentage: '0.00',
            discountAmount: '0.00',
            lineTotal: '50000.00',
          },
        ],
      },
    });

    render(
      <MemoryRouter initialEntries={['/public/documents/secureToken12345678901234567890']}>
        <Routes>
          <Route path="/public/documents/:token" element={<PublicDocumentPage />} />
        </Routes>
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(screen.getAllByText('INV-2026-0055').length).toBeGreaterThan(0);
    });
    expect(screen.getByText('Power Grill')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Download PDF/i })).toBeInTheDocument();
  });

  it('displays a clean unavailable state when a shared link is expired or revoked', async () => {
    vi.mocked(publicDocumentsApi.getPublicDocument).mockRejectedValueOnce({
      isAxiosError: true,
      response: { status: 410, data: { message: 'This shared document link has expired.' } },
    });

    render(
      <MemoryRouter initialEntries={['/public/documents/expiredToken12345678901234567890']}>
        <Routes>
          <Route path="/public/documents/:token" element={<PublicDocumentPage />} />
        </Routes>
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(screen.getByText(/Document Unavailable/i)).toBeInTheDocument();
    });
  });
});

describe('Document Workflow Eligibility Gating', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockUseAuth.mockReturnValue({
      rawUser: { id: 'user-1', role: 'MANAGER' },
      currentUser: { id: 'user-1', role: 'MANAGER' },
      hasPermission: () => true,
    });
  });

  it('hides Send WhatsApp on DRAFT invoices and shows it on ISSUED invoices', async () => {
    const { InvoiceDetailPage } = await import('../features/invoices/InvoiceDetailPage');
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });

    mockUseInvoice.mockReturnValue({
      isPending: false,
      isError: false,
      refetch: vi.fn(),
      data: {
        id: 'inv-draft-1',
        invoiceNumber: 'INV-DRAFT-001',
        orderId: 'ord-1',
        customerId: 'cust-1',
        customerName: 'Nipun Traders',
        status: 'DRAFT',
        vatEnabled: false,
        vatRate: 0,
        invoiceDate: '2026-12-15T00:00:00.000Z',
        dueDate: '2027-01-14T00:00:00.000Z',
        creditDays: 30,
        subTotal: 10000,
        discountTotal: 0,
        totalAmount: 10000,
        createdBy: 'user-1',
        items: [],
        records: [],
      },
    });

    const { unmount } = render(
      <QueryClientProvider client={qc}>
        <MemoryRouter initialEntries={['/invoices/inv-draft-1']}>
          <Routes>
            <Route path="/invoices/:id" element={<InvoiceDetailPage />} />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>,
    );

    expect(screen.queryByRole('button', { name: /send whatsapp/i })).not.toBeInTheDocument();
    unmount();

    mockUseInvoice.mockReturnValue({
      isPending: false,
      isError: false,
      refetch: vi.fn(),
      data: {
        id: 'inv-issued-1',
        invoiceNumber: 'INV-ISSUED-001',
        orderId: 'ord-1',
        customerId: 'cust-1',
        customerName: 'Nipun Traders',
        status: 'ISSUED',
        vatEnabled: false,
        vatRate: 0,
        invoiceDate: '2026-12-15T00:00:00.000Z',
        dueDate: '2027-01-14T00:00:00.000Z',
        creditDays: 30,
        subTotal: 10000,
        discountTotal: 0,
        totalAmount: 10000,
        createdBy: 'user-1',
        items: [],
        records: [],
      },
    });

    render(
      <QueryClientProvider client={qc}>
        <MemoryRouter initialEntries={['/invoices/inv-issued-1']}>
          <Routes>
            <Route path="/invoices/:id" element={<InvoiceDetailPage />} />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>,
    );

    expect(screen.getByRole('button', { name: /send whatsapp/i })).toBeInTheDocument();
  });

  it('replaces Issue to Supplier with Send WhatsApp + Print ONLY for approved Purchase Orders', async () => {
    const { PurchaseOrderDetailPage } = await import('../features/purchasing/PurchaseOrderDetailPage');

    mockUsePurchaseOrder.mockReturnValue({
      loading: false,
      error: null,
      refetch: vi.fn(),
      purchaseOrder: {
        id: 'po-pending-1',
        poNumber: 'PO-2026-0001',
        status: 'PENDING_APPROVAL',
        supplierId: 'sup-1',
        supplierName: 'Lanka Electro',
        supplierCode: 'SUP-01',
        supplierPhone: '0712345678',
        orderDate: '2026-12-15T00:00:00.000Z',
        expectedDeliveryDate: '2026-12-25T00:00:00.000Z',
        paymentTerms: '30 Days',
        currency: 'LKR',
        items: [],
        subtotal: 50000,
        totalDiscount: 0,
        taxTotal: 0,
        shippingCharges: 0,
        otherCharges: 0,
        grandTotal: 50000,
        createdBy: 'other-user',
        createdByName: 'Officer',
      },
    });

    const { unmount } = render(
      <MemoryRouter initialEntries={['/purchasing/orders/po-pending-1']}>
        <Routes>
          <Route path="/purchasing/orders/:id" element={<PurchaseOrderDetailPage />} />
        </Routes>
      </MemoryRouter>,
    );

    expect(screen.queryByRole('button', { name: /send whatsapp/i })).not.toBeInTheDocument();
    expect(screen.queryByText(/issue to supplier/i)).not.toBeInTheDocument();
    unmount();

    mockUsePurchaseOrder.mockReturnValue({
      loading: false,
      error: null,
      refetch: vi.fn(),
      purchaseOrder: {
        id: 'po-approved-1',
        poNumber: 'PO-2026-0002',
        status: 'APPROVED',
        supplierId: 'sup-1',
        supplierName: 'Lanka Electro',
        supplierCode: 'SUP-01',
        supplierPhone: '0712345678',
        orderDate: '2026-12-15T00:00:00.000Z',
        expectedDeliveryDate: '2026-12-25T00:00:00.000Z',
        paymentTerms: '30 Days',
        currency: 'LKR',
        items: [],
        subtotal: 50000,
        totalDiscount: 0,
        taxTotal: 0,
        shippingCharges: 0,
        otherCharges: 0,
        grandTotal: 50000,
        createdBy: 'other-user',
        createdByName: 'Officer',
      },
    });

    render(
      <MemoryRouter initialEntries={['/purchasing/orders/po-approved-1']}>
        <Routes>
          <Route path="/purchasing/orders/:id" element={<PurchaseOrderDetailPage />} />
        </Routes>
      </MemoryRouter>,
    );

    expect(screen.getByRole('button', { name: /send whatsapp/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^print$/i })).toBeInTheDocument();
    expect(screen.queryByText(/issue to supplier/i)).not.toBeInTheDocument();
  });
});

describe('Legacy WhatsAppService Replacement — Quotation & Customer Statement Public Links', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('builds QUOTATION and CUSTOMER_STATEMENT WhatsApp templates with real public URLs and no dead portal.dnserp.com URLs', () => {
    const publicUrl = 'https://erp.dns.lk/public/documents/liveToken1234567890';

    const quotationMsg = buildWhatsAppDocumentMessage({
      documentType: 'QUOTATION',
      recipientName: 'Saman',
      documentNumber: 'QT-2026-0044',
      totalAmount: '82500.00',
      publicUrl,
      dueDate: '2027-01-25T00:00:00.000Z',
    });
    expect(quotationMsg).toContain('Dear Saman,');
    expect(quotationMsg).toContain('*Quotation No:* QT-2026-0044');
    expect(quotationMsg).toContain('*Estimated Total:* LKR 82,500.00');
    expect(quotationMsg).toContain(publicUrl);
    expect(quotationMsg).not.toContain('portal.dnserp.com');

    const statementMsg = buildWhatsAppDocumentMessage({
      documentType: 'CUSTOMER_STATEMENT',
      recipientName: 'Kelani Valley Mart',
      documentNumber: 'STMT-CUST-009',
      totalAmount: '50000.50',
      publicUrl,
      documentDate: '2026-12-27T00:00:00.000Z',
    });
    expect(statementMsg).toContain('Dear Kelani Valley Mart,');
    expect(statementMsg).toContain('*Statement Ref:* STMT-CUST-009');
    expect(statementMsg).toContain('*Total Outstanding:* LKR 50,000.50');
    expect(statementMsg).toContain(publicUrl);
    expect(statementMsg).not.toContain('portal.dnserp.com');
  });

  it('openWhatsAppChat normalizes Sri Lankan numbers and rejects invalid phones without opening broken links', () => {
    const openSpy = vi.spyOn(window, 'open').mockImplementation(() => null);

    expect(openWhatsAppChat('0771234567', 'Hello')).toEqual({
      opened: true,
      normalizedPhone: '94771234567',
    });
    expect(openSpy).toHaveBeenCalledWith(
      'https://wa.me/94771234567?text=Hello',
      '_blank',
      'noopener,noreferrer',
    );

    openSpy.mockClear();
    expect(openWhatsAppChat('', 'Hello')).toEqual({ opened: false, normalizedPhone: null });
    expect(openWhatsAppChat('123', 'Hello')).toEqual({ opened: false, normalizedPhone: null });
    expect(openSpy).not.toHaveBeenCalled();

    openSpy.mockRestore();
  });

  it('SendWhatsAppButton supports stopPropagation, iconOnly, and customMessageBuilder for Sales Rep reminders & list rows', async () => {
    const openSpy = vi.spyOn(window, 'open').mockImplementation(() => null);
    const parentClick = vi.fn();
    vi.mocked(publicDocumentsApi.createShare).mockResolvedValueOnce({
      shareId: 'share-q-1',
      token: 'tok_quotation_123456789012345678901234567890',
      publicPath: '/public/documents/tok_quotation_123456789012345678901234567890',
      documentType: 'QUOTATION',
      documentNumber: 'QT-2026-0099',
      recipientName: 'Nimal',
      recipientCompanyName: 'Nimal Hardware',
      recipientPhone: '0775551234',
      totalAmount: '24000.00',
      currency: 'LKR',
      documentDate: '2026-12-27T00:00:00.000Z',
      dueDate: '2027-01-26T00:00:00.000Z',
      expectedDeliveryDate: null,
      paymentMethod: null,
      expiresAt: '2027-03-27T00:00:00.000Z',
    });

    render(
      <div onClick={parentClick}>
        <SendWhatsAppButton
          documentType="QUOTATION"
          documentId="quot-uuid-1"
          iconOnly
          stopPropagation
          title="Send Quotation via WhatsApp"
          customMessageBuilder={(share, url) => `Custom ${share.documentNumber}: ${url}`}
        />
      </div>,
    );

    fireEvent.click(screen.getByRole('button', { name: /send quotation via whatsapp/i }));

    await waitFor(() => {
      expect(publicDocumentsApi.createShare).toHaveBeenCalledWith({
        documentType: 'QUOTATION',
        documentId: 'quot-uuid-1',
      });
      expect(openSpy).toHaveBeenCalledTimes(1);
    });
    expect(parentClick).not.toHaveBeenCalled();
    expect(decodeURIComponent(openSpy.mock.calls[0][0] as string)).toContain(
      'Custom QT-2026-0099:',
    );
    expect(decodeURIComponent(openSpy.mock.calls[0][0] as string)).toContain(
      '/public/documents/tok_quotation_123456789012345678901234567890',
    );
    openSpy.mockRestore();
  });

  it('PublicDocumentPage renders QUOTATION and CUSTOMER_STATEMENT payloads cleanly without auth', async () => {
    vi.mocked(publicDocumentsApi.getPublicDocument).mockResolvedValueOnce({
      documentType: 'QUOTATION',
      documentNumber: 'QT-2026-0044',
      expiresAt: '2027-03-27T00:00:00.000Z',
      company: {
        name: 'DNS IMPORT & EXPORT (PVT) LTD',
        address: 'Colombo 11, Sri Lanka',
        phone: '+94 11 234 5678',
        email: 'sales@dns.lk',
        logoUrl: '/logo.png',
      },
      document: {
        quotationNumber: 'QT-2026-0044',
        status: 'APPROVED',
        quotationDate: '2026-12-27T00:00:00.000Z',
        validUntil: '2027-01-26T00:00:00.000Z',
        creditDays: 30,
        customerName: 'Nipun Traders',
        customerCode: 'CUST-001',
        customerPhone: '+94771234567',
        customerAddress: 'Kandy Road, Colombo',
        representative: 'Nuwan',
        notes: 'Valid for 30 days',
        termsAndConditions: null,
        financials: {
          subTotal: '85000.00',
          discountTotal: '2500.00',
          taxAmount: '0.00',
          totalAmount: '82500.00',
        },
        items: [
          {
            lineNo: 1,
            productName: 'Power Grill',
            productCode: 'SKU-PG-01',
            uom: 'PCS',
            qty: 5,
            unitPrice: '17000.00',
            discountPercentage: '2.94',
            discountAmount: '2500.00',
            lineTotal: '82500.00',
          },
        ],
      },
    });

    const { unmount } = render(
      <MemoryRouter initialEntries={['/public/documents/tok_quot_123']}>
        <Routes>
          <Route path="/public/documents/:token" element={<PublicDocumentPage />} />
        </Routes>
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(screen.getAllByText('QT-2026-0044').length).toBeGreaterThanOrEqual(1);
    });
    expect(screen.getByText('Power Grill')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /download pdf/i })).toBeInTheDocument();
    unmount();

    vi.mocked(publicDocumentsApi.getPublicDocument).mockResolvedValueOnce({
      documentType: 'CUSTOMER_STATEMENT',
      documentNumber: 'STMT-CUST-009',
      expiresAt: '2027-03-27T00:00:00.000Z',
      company: {
        name: 'DNS IMPORT & EXPORT (PVT) LTD',
        address: 'Colombo 11, Sri Lanka',
        phone: '+94 11 234 5678',
        email: 'sales@dns.lk',
        logoUrl: '/logo.png',
      },
      document: {
        statementNumber: 'STMT-CUST-009',
        generatedAt: '2026-12-27T00:00:00.000Z',
        customerName: 'Kelani Valley Lighting Mart',
        contactPerson: 'Suresh',
        customerCode: 'CUST-009',
        customerPhone: '0778889999',
        billingAddress: 'Colombo 10',
        creditLimit: '500000.00',
        creditDays: 30,
        summary: {
          totalInvoiced: '60000.50',
          totalPaid: '10000.00',
          totalOutstanding: '50000.50',
          overdueAmount: '35000.00',
          openInvoiceCount: 1,
        },
        openInvoices: [
          {
            lineNo: 1,
            invoiceNumber: 'INV-2026-0101',
            invoiceDate: '2026-11-01T00:00:00.000Z',
            dueDate: '2026-12-01T00:00:00.000Z',
            status: 'OVERDUE',
            totalAmount: '35000.00',
            paidAmount: '0.00',
            balanceAmount: '35000.00',
            isOverdue: true,
          },
        ],
      },
    });

    render(
      <MemoryRouter initialEntries={['/public/documents/tok_stmt_123']}>
        <Routes>
          <Route path="/public/documents/:token" element={<PublicDocumentPage />} />
        </Routes>
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(screen.getAllByText('STMT-CUST-009').length).toBeGreaterThanOrEqual(1);
    });
    expect(screen.getByText('Kelani Valley Lighting Mart')).toBeInTheDocument();
    expect(screen.getByText('INV-2026-0101')).toBeInTheDocument();
    expect(screen.getByText('OVERDUE')).toBeInTheDocument();
  });
});
