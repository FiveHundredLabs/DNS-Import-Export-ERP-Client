import { describe, it, expect } from 'vitest';
import React from 'react';
import { render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { PurchaseOrder, PurchaseOrderItem } from '../types/purchasing';
import { paginatePurchaseOrder } from '../features/purchasing/utils/purchaseOrderPaginator';
import { StandardPurchaseOrderTemplate } from '../features/purchasing/components/StandardPurchaseOrderTemplate';
import { A4PurchaseOrderViewer } from '../features/purchasing/components/A4PurchaseOrderViewer';
import { pdfService } from '../services/PdfService';

// Helper to generate mock PO with N items
function generateMockPO(
  itemCount: number,
  options?: {
    status?: PurchaseOrder['status'];
    approvedByName?: string;
    approvedAt?: string;
    longDescriptions?: boolean;
    longNotes?: boolean;
  }
): PurchaseOrder {
  const items: PurchaseOrderItem[] = [];
  let subtotal = 0;

  for (let i = 1; i <= itemCount; i++) {
    const qty = 10 + (i % 5);
    const unitPrice = 1000 + i * 50;
    const total = qty * unitPrice;
    subtotal += total;

    items.push({
      id: `item-${i}`,
      productId: `prod-${i}`,
      productCode: `EL-SKU-${String(i).padStart(4, '0')}`,
      productName: options?.longDescriptions
        ? `Schneider Electric Acti9 iC60N Miniature Circuit Breaker ${i}P 10kA C-Curve DIN-Rail Mount High Voltage Specification Unit #${i}`
        : `Product Model ${i} - High Performance Industrial Component`,
      quantity: qty,
      unitPrice,
      discountPercent: i % 4 === 0 ? 5 : 0,
      taxRate: 18,
      total,
      notes: options?.longDescriptions
        ? `Batch QA inspection certificate required. Serial batch #${202600 + i}. Ensure moisture barrier bag.`
        : undefined,
    });
  }

  const taxTotal = Math.round(subtotal * 0.18);
  const grandTotal = subtotal + taxTotal;

  return {
    id: `po-test-${itemCount}`,
    poNumber: `PO-2026-TEST-${itemCount}`,
    supplierId: 'sup-001',
    supplierName: 'Siemens Lanka Industrial Automation Ltd',
    supplierCode: 'SUP-SIE-001',
    supplierContactPerson: 'Dhammika Perera',
    supplierEmail: 'orders@siemens.lk',
    supplierPhone: '+94 11 267 8900',
    supplierAddress: '15 Foster Lane, Colombo 10, Sri Lanka',
    supplierVatNumber: '109847291-7000',
    status: options?.status || 'PENDING_APPROVAL',
    orderDate: '2026-10-25T10:00:00Z',
    expectedDeliveryDate: '2026-11-05T10:00:00Z',
    currency: 'LKR',
    paymentTerms: 'Net 30 Days',
    items,
    subtotal,
    totalDiscount: 0,
    taxTotal,
    shippingCharges: 5000,
    otherCharges: 0,
    grandTotal: grandTotal + 5000,
    notes: options?.longNotes
      ? 'Comprehensive procurement order for Western Province infrastructure deployment phase 2. Delivery must be cleared before 16:30 PM with original commercial invoice in triplicate.'
      : 'Standard procurement delivery.',
    deliveryInstructions: 'Deliver to Central Warehouse Loading Dock 3. Forklift assistance on site.',
    createdById: 'usr-110',
    createdByName: 'Ruwan Wickramasinghe',
    createdAt: '2026-10-25T10:00:00Z',
    updatedAt: '2026-10-25T10:00:00Z',
    approvedById: options?.approvedByName ? 'usr-102' : undefined,
    approvedByName: options?.approvedByName,
    approvedAt: options?.approvedAt,
  };
}

describe('Purchase Order Multi-Page A4 Printing & Document Architecture', () => {
  describe('Purchase order document information', () => {
    it('shows the actual PO state and supplier details in the document', () => {
      const pendingPO = generateMockPO(3, { status: 'PENDING_APPROVAL' });
      render(
        <MemoryRouter>
          <StandardPurchaseOrderTemplate purchaseOrder={pendingPO} />
        </MemoryRouter>
      );

      const preview = within(document.querySelector('[aria-label="Purchase order preview"]')!);
      expect(preview.getByText('PENDING APPROVAL')).toBeInTheDocument();
      expect(preview.getAllByText(pendingPO.poNumber).length).toBeGreaterThan(0);
      expect(preview.getAllByText('Siemens Lanka Industrial Automation Ltd').length).toBeGreaterThan(0);
    });

    it('shows the company branding from the shared document configuration', () => {
      const draftPO = generateMockPO(3, { status: 'DRAFT' });
      render(
        <MemoryRouter>
          <StandardPurchaseOrderTemplate purchaseOrder={draftPO} />
        </MemoryRouter>
      );

      const preview = within(document.querySelector('[aria-label="Purchase order preview"]')!);
      expect(preview.getAllByText(/DNS IMPORT & EXPORT \(PVT\) LTD\./i).length).toBeGreaterThan(0);
      expect(preview.getByText(/dnsimportnexport@gmail\.com/i)).toBeInTheDocument();
      expect(preview.getAllByText(draftPO.poNumber).length).toBeGreaterThan(0);
    });
  });

  // 2. Requirement 2, 3, 4: Multi-page Pagination Engine
  describe('2. Multi-Page Pagination Engine (paginatePurchaseOrder)', () => {
    it('paginates a 3-item PO onto exactly 1 page with summary and signatures', () => {
      const po = generateMockPO(3);
      const pages = paginatePurchaseOrder(po);

      expect(pages.length).toBe(1);
      expect(pages[0].pageNumber).toBe(1);
      expect(pages[0].totalPages).toBe(1);
      expect(pages[0].isFirstPage).toBe(true);
      expect(pages[0].isLastPage).toBe(true);
      expect(pages[0].items.length).toBe(3);
      expect(pages[0].showVendorMeta).toBe(true);
      expect(pages[0].showSummaryAndTerms).toBe(true);
      expect(pages[0].showSignatures).toBe(true);
    });

    it('paginates a 20-item PO onto multiple pages with continuous item numbering', () => {
      const po = generateMockPO(20);
      const pages = paginatePurchaseOrder(po);

      expect(pages.length).toBeGreaterThanOrEqual(2);
      expect(pages[0].pageNumber).toBe(1);
      expect(pages[0].totalPages).toBe(pages.length);
      expect(pages[0].showVendorMeta).toBe(true);
      expect(pages[0].showSummaryAndTerms).toBe(false); // only on closing page

      // Check all 20 items are accounted for across all pages
      const allPaginatedItems = pages.flatMap((p) => p.items);
      expect(allPaginatedItems.length).toBe(20);

      // Verify item numbers flow 1 to 20 without resetting
      allPaginatedItems.forEach((pi, idx) => {
        expect(pi.itemNumber).toBe(idx + 1);
      });

      // Verify final page contains summary and signatures
      const lastPage = pages[pages.length - 1];
      expect(lastPage.showSummaryAndTerms).toBe(true);
      expect(lastPage.showSignatures).toBe(true);
    });

    it('paginates a 50-item PO ensuring no items are missing or duplicated', () => {
      const po = generateMockPO(50);
      const pages = paginatePurchaseOrder(po);

      expect(pages.length).toBeGreaterThanOrEqual(3);

      const allItems = pages.flatMap((p) => p.items);
      expect(allItems.length).toBe(50);

      // Verify consecutive 1 to 50 numbering
      for (let i = 0; i < 50; i++) {
        expect(allItems[i].itemNumber).toBe(i + 1);
        expect(allItems[i].item.id).toBe(`item-${i + 1}`);
      }

      // Check first page has vendor details, continuation pages do not repeat vendor panel
      expect(pages[0].showVendorMeta).toBe(true);
      for (let p = 1; p < pages.length; p++) {
        expect(pages[p].showVendorMeta).toBe(false);
      }
    });

    it('paginates a 100-item PO reliably without layout errors', () => {
      const po = generateMockPO(100);
      const pages = paginatePurchaseOrder(po);

      expect(pages.length).toBeGreaterThanOrEqual(5);

      const allItems = pages.flatMap((p) => p.items);
      expect(allItems.length).toBe(100);

      // Verify first and last item
      expect(allItems[0].itemNumber).toBe(1);
      expect(allItems[99].itemNumber).toBe(100);

      // Verify totalPages is consistent across all pages
      pages.forEach((p) => {
        expect(p.totalPages).toBe(pages.length);
      });
    });

    it('adapts row height when products have long descriptions and notes', () => {
      const po = generateMockPO(25, { longDescriptions: true });
      const pages = paginatePurchaseOrder(po);

      // Longer descriptions consume more height and naturally result in more pages
      expect(pages.length).toBeGreaterThanOrEqual(2);
      const allItems = pages.flatMap((p) => p.items);
      expect(allItems.length).toBe(25);
    });
  });

  // 3. Document Template Component Rendering
  describe('3. StandardPurchaseOrderTemplate Rendering', () => {
    it('renders column headers on every continuation page that has products', () => {
      const po = generateMockPO(25);
      const { container } = render(
        <MemoryRouter>
          <StandardPurchaseOrderTemplate purchaseOrder={po} />
        </MemoryRouter>
      );

      // Table column headings repeat on the first page and continuation pages.
      const preview = within(container.querySelector('[aria-label="Purchase order preview"]')!);
      const tableHeaders = preview.getAllByRole('columnheader', { name: 'Description' });
      expect(tableHeaders.length).toBeGreaterThanOrEqual(2);

      // Check page badges
      expect(preview.getAllByText(/Page 1 of/i).length).toBeGreaterThanOrEqual(1);
      expect(preview.getAllByText(/Page 2 of/i).length).toBeGreaterThanOrEqual(1);
    });

    it('displays the financial summary and grand total only once at the end', () => {
      const po = generateMockPO(30);
      render(
        <MemoryRouter>
          <StandardPurchaseOrderTemplate purchaseOrder={po} />
        </MemoryRouter>
      );

      // Grand total should only appear once
      const preview = within(document.querySelector('[aria-label="Purchase order preview"]')!);
      const grandTotalLabels = preview.getAllByText(/^Total$/i);
      expect(grandTotalLabels.length).toBe(1);

      // Order Notes should only appear once
      const orderNotesLabels = preview.getAllByText(/^Notes$/i);
      expect(orderNotesLabels.length).toBe(1);
    });

    it('omits Prepared by, Approval sections, and creator/approver names on generated purchase orders', () => {
      // 1. Unapproved PO
      const unapprovedPO = generateMockPO(5, { status: 'PENDING_APPROVAL' });
      const { unmount, container } = render(
        <MemoryRouter>
          <StandardPurchaseOrderTemplate purchaseOrder={unapprovedPO} />
        </MemoryRouter>
      );

      const pendingPreview = within(container.querySelector('[aria-label="Purchase order preview"]')!);
      expect(pendingPreview.queryByText(/Prepared by/i)).not.toBeInTheDocument();
      expect(pendingPreview.queryByText(/^Approval$/i)).not.toBeInTheDocument();
      expect(pendingPreview.queryByText('Pending approval')).not.toBeInTheDocument();
      expect(pendingPreview.queryByText(/Digitally approved/i)).not.toBeInTheDocument();
      expect(pendingPreview.queryByText('Ruwan Wickramasinghe')).not.toBeInTheDocument();
      unmount();

      // 2. Approved PO
      const approvedPO = generateMockPO(5, {
        status: 'APPROVED',
        approvedByName: 'Ruwan Wijesinghe (Operations Manager)',
        approvedAt: '2026-10-26T14:30:00Z',
      });
      const { container: approvedContainer } = render(
        <MemoryRouter>
          <StandardPurchaseOrderTemplate purchaseOrder={approvedPO} />
        </MemoryRouter>
      );

      const approvedPreview = within(approvedContainer.querySelector('[aria-label="Purchase order preview"]')!);
      expect(approvedPreview.queryByText(/Prepared by/i)).not.toBeInTheDocument();
      expect(approvedPreview.queryByText(/^Approval$/i)).not.toBeInTheDocument();
      expect(approvedPreview.queryByText(/^APPROVED$/i)).not.toBeInTheDocument();
      expect(approvedPreview.queryByText('Ruwan Wickramasinghe')).not.toBeInTheDocument();
      expect(approvedPreview.queryByText('Ruwan Wijesinghe (Operations Manager)')).not.toBeInTheDocument();
      expect(approvedPreview.queryByText(/Digitally approved/i)).not.toBeInTheDocument();
    });
  });

  // 4. A4 Purchase Order Viewer Controls & Responsiveness
  describe('4. A4PurchaseOrderViewer Toolbar and Multi-Page View', () => {
    it('displays the total page count badge in the viewer toolbar', () => {
      const po = generateMockPO(25);
      render(
        <MemoryRouter>
          <A4PurchaseOrderViewer purchaseOrder={po} />
        </MemoryRouter>
      );

      // Toolbar indicates multi-page A4
      expect(screen.getByText(/Pages \(A4\)/i)).toBeInTheDocument();
      expect(screen.getByRole('button', { name: /Print \/ Save PDF/i })).toBeInTheDocument();
    });
  });

  // 5. Standalone PDF Service HTML Generation
  describe('5. PdfService HTML Generation', () => {
    it('generates clean standalone multi-page HTML matching A4 print requirements', () => {
      const po = generateMockPO(15);
      const html = pdfService.generatePurchaseOrderHtml(po);

      expect(html).toContain('DNS IMPORT & EXPORT (PVT) LTD');
      expect(html).toContain(po.poNumber);
      expect(html).toContain('PURCHASE ORDER');
      expect(html).toContain('@page {');
      expect(html).toContain('size: A4 portrait');
      // Status badge and Prepared By / Approval sections should NOT be in HTML
      expect(html).not.toContain('PENDING_APPROVAL');
      expect(html).not.toContain('Prepared By');
      expect(html).not.toContain('Manager / Director Authorization');
      expect(html).not.toContain('Ruwan Wickramasinghe');
      expect(html).toContain('Page 1 of');
    });
  });
});
