import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { screen, fireEvent, within, waitFor } from '@testing-library/react';
import { purchaseOrderService } from '../services/PurchaseOrderService';
import { approvalService } from '../services/ApprovalService';
import { apService } from '../features/finance/services/apService';
import { mockPurchaseOrderRepository } from '../repositories/mock/MockPurchaseOrderRepository';
import { MockApprovalRepository } from '../repositories/mock/MockApprovalRepository';
import { canAccessRoute, hasPermission } from '../rules/permissions';
import { User } from '../types/auth';
import { SupplierPaymentReportPage } from '../features/reports/purchasing/SupplierPaymentReportPage';
import { PurchaseOrderApprovalQueue } from '../features/purchasing/PurchaseOrderApprovalQueue';
import { PurchaseOrderDetailPage } from '../features/purchasing/PurchaseOrderDetailPage';
import { purchaseOrdersApi } from '../api/purchase-orders/purchase-orders.api';
import { mapPurchaseOrder, type PurchaseOrderApiRecord } from '../api/purchase-orders/purchase-orders.types';
import * as apiClient from '../api/client';
import { renderFinance } from './financeUiFixtures';
import { PurchaseOrderApprovalPage } from '../features/purchasing/PurchaseOrderApprovalPage';
import { authService } from '../services/AuthService';
import { Routes, Route } from 'react-router-dom';

// Mock users
const mockPurchasingOfficer: User = {
  id: 'usr-po-01',
  name: 'Ruwan Wickramasinghe',
  email: 'purchasing.officer@dnserp.com',
  role: 'PURCHASING_OFFICER',
  phone: '+94 77 987 6543',
  isActive: true,
};

const mockPurchasingManager: User = {
  id: 'usr-pm-01',
  name: 'Malik Samarasekera',
  email: 'purchasing.manager@dnserp.com',
  role: 'PURCHASING_MANAGER',
  phone: '+94 77 987 1122',
  isActive: true,
};

const mockGeneralManager: User = {
  id: 'usr-gm-01',
  name: 'Ruwan Wijesinghe',
  email: 'manager@dnserp.com',
  role: 'MANAGER',
  phone: '+94 77 234 5678',
  isActive: true,
};

const mockDirector: User = {
  id: 'usr-dir-01',
  name: 'Saman Jayasuriya',
  email: 'director@dnserp.com',
  role: 'DIRECTOR',
  phone: '+94 77 123 4567',
  isActive: true,
};

describe('Purchasing Approval System & Supplier Payment Visibility', () => {
  afterEach(() => vi.restoreAllMocks());

  beforeEach(() => {
    mockPurchaseOrderRepository.reset();
    MockApprovalRepository.getInstance().resetToDefaults();
  });

  // =========================================================================
  // 1. PO Approval Workflow: Scenario A (Purchasing Officer Initiates)
  // =========================================================================
  describe('Workflow 1: Scenario A – Purchasing Officer creates a PO', () => {
    it('routes PO to Purchasing Manager first, then to higher-level Manager upon PM approval', async () => {
      // Step 1: Purchasing Officer creates and submits a PO
      const po = await purchaseOrderService.createPurchaseOrder(
        {
          supplierId: 'sup-1',
          supplierName: 'DNS Global Logistics & Electronics Ltd',
          supplierCode: 'SUP-001',
          orderDate: '2026-11-01',
          expectedDeliveryDate: '2026-11-10',
          paymentTerms: 'Net 30',
          items: [
            {
              productId: 'prod-001',
              productCode: 'SWG-MCB-16A',
              productName: 'Schneider 16A MCB',
              quantity: 20,
              unitPrice: 2000,
              taxRate: 18,
            },
          ],
          submitForApproval: true,
        },
        mockPurchasingOfficer
      );

      expect(po.status).toBe('PENDING_APPROVAL');
      expect(po.createdByRole).toBe('PURCHASING_OFFICER');
      expect(po.approvalRequestId).toBeDefined();

      // Verify approval request was routed to PURCHASING_MANAGER
      const approvalReq = await approvalService.getApproval(po.approvalRequestId!);
      expect(approvalReq).not.toBeNull();
      expect(approvalReq?.currentApproverRole).toBe('PURCHASING_MANAGER');
      expect(approvalReq?.targetApproverRole).toBe('MANAGER');
      expect(approvalReq?.status).toBe('PENDING');

      // Step 2: Purchasing Manager inspects and approves
      const pmApproval = await approvalService.processAction(
        po.approvalRequestId!,
        'APPROVE',
        mockPurchasingManager.id,
        mockPurchasingManager.name,
        mockPurchasingManager.role,
        'Physical specifications and vendor rates verified. Forwarding to General Manager.'
      );

      // Approval request should remain PENDING but advance to MANAGER
      expect(pmApproval.status).toBe('PENDING');
      expect(pmApproval.currentApproverRole).toBe('MANAGER');
      expect(pmApproval.history.length).toBe(2);
      expect(pmApproval.history[1].actorRole).toBe('PURCHASING_MANAGER');
      expect(pmApproval.history[1].action).toBe('APPROVE');

      // PO should record Purchasing Manager verification and stay PENDING_APPROVAL
      const poAfterPM = await purchaseOrderService.getById(po.id);
      expect(poAfterPM?.status).toBe('PENDING_APPROVAL');
      expect(poAfterPM?.purchasingManagerApproval?.approvedById).toBe(mockPurchasingManager.id);
      expect(poAfterPM?.purchasingManagerApproval?.remarks).toContain('Forwarding to General Manager');

      // Step 3: Higher-level General Manager grants final authorization
      const gmApproval = await approvalService.processAction(
        po.approvalRequestId!,
        'APPROVE',
        mockGeneralManager.id,
        mockGeneralManager.name,
        mockGeneralManager.role,
        'Executive financial budget approved for inventory replenishment.'
      );

      expect(gmApproval.status).toBe('APPROVED');
      expect(gmApproval.history.length).toBe(3);
      expect(gmApproval.history[2].actorRole).toBe('MANAGER');

      // PO should now be fully APPROVED
      const poFinal = await purchaseOrderService.getById(po.id);
      expect(poFinal?.status).toBe('APPROVED');
      expect(poFinal?.approvedByName).toContain('Ruwan Wijesinghe');

      // PO can now be dispatched to supplier
      const dispatched = await purchaseOrderService.markAsSentToSupplier(po.id, mockPurchasingOfficer);
      expect(dispatched.status).toBe('SENT_TO_SUPPLIER');
      expect(dispatched.sentAt).toBeDefined();
    });

    it('Scenario A: Purchasing Manager rejection terminates workflow and prevents reaching Manager', async () => {
      const po = await purchaseOrderService.createPurchaseOrder(
        {
          supplierId: 'sup-1',
          supplierName: 'DNS Global Logistics',
          supplierCode: 'SUP-001',
          orderDate: '2026-11-01',
          expectedDeliveryDate: '2026-11-10',
          paymentTerms: 'Net 30',
          items: [
            {
              productId: 'prod-001',
              productCode: 'SWG-MCB-16A',
              productName: 'Schneider 16A MCB',
              quantity: 10,
              unitPrice: 3500, // inflated price
              taxRate: 18,
            },
          ],
          submitForApproval: true,
        },
        mockPurchasingOfficer
      );

      // Purchasing Manager rejects
      await approvalService.processAction(
        po.approvalRequestId!,
        'REJECT',
        mockPurchasingManager.id,
        mockPurchasingManager.name,
        mockPurchasingManager.role,
        'UnitPrice of LKR 3,500 exceeds standard catalog baseline. Renegotiate with supplier.'
      );

      const rejectedPO = await purchaseOrderService.getById(po.id);
      expect(rejectedPO?.status).toBe('REJECTED');
      expect(rejectedPO?.rejectionReason).toContain('exceeds standard catalog baseline');

      const approvalReq = await approvalService.getApproval(po.approvalRequestId!);
      expect(approvalReq?.status).toBe('REJECTED');
    });

    it('Scenario A: Higher-level Manager can reject after Purchasing Manager approval', async () => {
      const po = await purchaseOrderService.createPurchaseOrder(
        {
          supplierId: 'sup-1',
          supplierName: 'DNS Global Logistics',
          supplierCode: 'SUP-001',
          orderDate: '2026-11-01',
          expectedDeliveryDate: '2026-11-10',
          paymentTerms: 'Net 30',
          items: [
            {
              productId: 'prod-001',
              productCode: 'SWG-MCB-16A',
              productName: 'Schneider 16A MCB',
              quantity: 50,
              unitPrice: 2000,
              taxRate: 18,
            },
          ],
          submitForApproval: true,
        },
        mockPurchasingOfficer
      );

      // PM approves
      await approvalService.processAction(
        po.approvalRequestId!,
        'APPROVE',
        mockPurchasingManager.id,
        mockPurchasingManager.name,
        mockPurchasingManager.role,
        'Verified and endorsed.'
      );

      // General Manager rejects
      await approvalService.processAction(
        po.approvalRequestId!,
        'REJECT',
        mockGeneralManager.id,
        mockGeneralManager.name,
        mockGeneralManager.role,
        'Current quarterly cash flow constraints prevent new commitments.'
      );

      const rejectedPO = await purchaseOrderService.getById(po.id);
      expect(rejectedPO?.status).toBe('REJECTED');
      expect(rejectedPO?.rejectionReason).toContain('cash flow constraints');
    });
  });

  // =========================================================================
  // 2. PO Approval Workflow: Scenario B (Purchasing Manager Initiates)
  // =========================================================================
  describe('Workflow 1: Scenario B – Purchasing Manager creates a PO', () => {
    it('bypasses PM self-approval and routes directly to higher-level Manager', async () => {
      const po = await purchaseOrderService.createPurchaseOrder(
        {
          supplierId: 'sup-2',
          supplierName: 'Apex International Importers',
          supplierCode: 'SUP-002',
          orderDate: '2026-11-01',
          expectedDeliveryDate: '2026-11-15',
          paymentTerms: 'Net 15',
          items: [
            {
              productId: 'prod-003',
              productCode: 'CBL-CU-4MM',
              productName: 'Kelani 4.0mm Copper Cable',
              quantity: 15,
              unitPrice: 18000,
              taxRate: 18,
            },
          ],
          submitForApproval: true,
        },
        mockPurchasingManager
      );

      expect(po.status).toBe('PENDING_APPROVAL');
      expect(po.createdByRole).toBe('PURCHASING_MANAGER');

      // Check approval request: MUST go directly to MANAGER (no PM self-approval)
      const approvalReq = await approvalService.getApproval(po.approvalRequestId!);
      expect(approvalReq?.currentApproverRole).toBe('MANAGER');
      expect(approvalReq?.initiatorRole).toBe('PURCHASING_MANAGER');
      expect(approvalReq?.status).toBe('PENDING');

      // Higher-level Manager approves directly
      await approvalService.processAction(
        po.approvalRequestId!,
        'APPROVE',
        mockGeneralManager.id,
        mockGeneralManager.name,
        mockGeneralManager.role,
        'Direct manager submission authorized.'
      );

      const approvedPO = await purchaseOrderService.getById(po.id);
      expect(approvedPO?.status).toBe('APPROVED');
      expect(approvedPO?.approvedByName).toContain('Ruwan Wijesinghe');
    });

    it('Scenario B: Strictly prevents Purchasing Manager self-approval on their own PO', async () => {
      const po = await purchaseOrderService.createPurchaseOrder(
        {
          supplierId: 'sup-2',
          supplierName: 'Apex International Importers',
          supplierCode: 'SUP-002',
          orderDate: '2026-11-01',
          expectedDeliveryDate: '2026-11-15',
          paymentTerms: 'Net 15',
          items: [
            {
              productId: 'prod-003',
              productCode: 'CBL-CU-4MM',
              productName: 'Kelani 4.0mm Copper Cable',
              quantity: 5,
              unitPrice: 18000,
              taxRate: 18,
            },
          ],
          submitForApproval: true,
        },
        mockPurchasingManager
      );

      // Purchasing Manager attempts to approve their own PO
      await expect(
        approvalService.processAction(
          po.approvalRequestId!,
          'APPROVE',
          mockPurchasingManager.id,
          mockPurchasingManager.name,
          mockPurchasingManager.role,
          'Self approving my order.'
        )
      ).rejects.toThrow(/Self-approval is strictly prohibited/i);

      // Status must remain unapproved
      const poCheck = await purchaseOrderService.getById(po.id);
      expect(poCheck?.status).toBe('PENDING_APPROVAL');
    });
  });

  // =========================================================================
  // 3. Security, Authorization & Concurrency Guards
  // =========================================================================
  describe('Security, Authorization & Concurrency Guards', () => {
    it('prevents Purchasing Officer from approving any PO', async () => {
      const po = await purchaseOrderService.createPurchaseOrder(
        {
          supplierId: 'sup-1',
          supplierName: 'DNS Global Logistics',
          supplierCode: 'SUP-001',
          orderDate: '2026-11-01',
          expectedDeliveryDate: '2026-11-10',
          paymentTerms: 'Net 30',
          items: [
            {
              productId: 'prod-001',
              productCode: 'SWG-MCB-16A',
              productName: 'Schneider 16A MCB',
              quantity: 5,
              unitPrice: 2000,
              taxRate: 18,
            },
          ],
          submitForApproval: true,
        },
        mockPurchasingOfficer
      );

      await expect(
        approvalService.processAction(
          po.approvalRequestId!,
          'APPROVE',
          mockPurchasingOfficer.id,
          mockPurchasingOfficer.name,
          mockPurchasingOfficer.role,
          'Unauthorized attempt.'
        )
      ).rejects.toThrow(/not authorized/i);
    });

    it('prevents duplicate approval action by the same approver', async () => {
      const po = await purchaseOrderService.createPurchaseOrder(
        {
          supplierId: 'sup-1',
          supplierName: 'DNS Global Logistics',
          supplierCode: 'SUP-001',
          orderDate: '2026-11-01',
          expectedDeliveryDate: '2026-11-10',
          paymentTerms: 'Net 30',
          items: [
            {
              productId: 'prod-001',
              productCode: 'SWG-MCB-16A',
              productName: 'Schneider 16A MCB',
              quantity: 5,
              unitPrice: 2000,
              taxRate: 18,
            },
          ],
          submitForApproval: true,
        },
        mockPurchasingOfficer
      );

      // PM approves once
      await approvalService.processAction(
        po.approvalRequestId!,
        'APPROVE',
        mockPurchasingManager.id,
        mockPurchasingManager.name,
        mockPurchasingManager.role,
        'First verification.'
      );

      // PM attempts to approve again
      await expect(
        approvalService.processAction(
          po.approvalRequestId!,
          'APPROVE',
          mockPurchasingManager.id,
          mockPurchasingManager.name,
          mockPurchasingManager.role,
          'Duplicate attempt.'
        )
      ).rejects.toThrow(/already approved/i);
    });

    it('routes high-value PO (> 500,000 LKR) to DIRECTOR for executive approval', async () => {
      const po = await purchaseOrderService.createPurchaseOrder(
        {
          supplierId: 'sup-1',
          supplierName: 'DNS Global Logistics',
          supplierCode: 'SUP-001',
          orderDate: '2026-11-01',
          expectedDeliveryDate: '2026-11-20',
          paymentTerms: 'Net 30',
          items: [
            {
              productId: 'prod-002',
              productCode: 'SWG-MCCB-100A',
              productName: 'ABB MCCB 100A',
              quantity: 100,
              unitPrice: 5800, // 580,000 > 500,000 threshold
              taxRate: 18,
            },
          ],
          submitForApproval: true,
        },
        mockPurchasingOfficer
      );

      expect(po.grandTotal).toBeGreaterThan(500000);
      const approvalReq = await approvalService.getApproval(po.approvalRequestId!);
      expect(approvalReq?.currentApproverRole).toBe('DIRECTOR');
      expect(approvalReq?.isSpecialScenario).toBe(true);
    });
  });

  // =========================================================================
  // 4. Supplier Payment Visibility (View-Only & RBAC)
  // =========================================================================
  describe('Supplier Payment Visibility & Backend Role Authorization', () => {
    it('verifies route permissions for /purchasing/payments', () => {
      expect(canAccessRoute('PURCHASING_OFFICER', '/purchasing/payments')).toBe(false);
      expect(canAccessRoute('PURCHASING_MANAGER', '/purchasing/payments')).toBe(true);
      expect(canAccessRoute('MANAGER', '/purchasing/payments')).toBe(true);
      expect(canAccessRoute('DIRECTOR', '/purchasing/payments')).toBe(true);

      // Blocked non-procurement roles
      expect(canAccessRoute('SALES_REP', '/purchasing/payments')).toBe(false);
      expect(canAccessRoute('CASHIER', '/purchasing/payments')).toBe(false);
      expect(canAccessRoute('STOCK_KEEPER', '/purchasing/payments')).toBe(false);
    });

    it('allows Purchasing Officer and Purchasing Manager to view supplier payments and advances', () => {
      const payments = apService.getSupplierPayments();
      expect(payments.length).toBeGreaterThan(0);
      expect(payments[0].paymentNumber).toBeDefined();
      expect(payments[0].totalPaymentAmount).toBeGreaterThan(0);

      const advances = apService.getSupplierAdvances();
      expect(advances.length).toBeGreaterThan(0);
      expect(advances[0].advanceNumber).toBeDefined();
      expect(advances[0].amount).toBeGreaterThan(0);
    });

    it('strictly forbids Purchasing Officer and Purchasing Manager from creating supplier payments (backend check)', async () => {
      // Purchasing Officer attempt
      await expect(
        apService.postBatchSupplierPayment({
          supplierId: 'sup-1',
          supplierName: 'DNS Global Logistics',
          paymentDate: '2026-11-01',
          bankAccountId: 'acc-1010',
          bankAccountCode: '1010',
          paymentReference: 'UNAUTHORIZED-PAY',
          totalPaymentAmount: 100000,
          allocations: [{ billId: 'bill-101', amountToApply: 100000 }],
          userRole: 'PURCHASING_OFFICER',
        })
      ).rejects.toThrow(/view-only access to supplier payments/i);

      // Purchasing Manager attempt
      await expect(
        apService.postSupplierAdvance({
          supplierId: 'sup-1',
          paymentDate: '2026-11-01',
          bankAccountId: 'acc-1010',
          bankAccountCode: '1010',
          reference: 'UNAUTHORIZED-ADV',
          amount: 50000,
          userRole: 'PURCHASING_MANAGER',
        })
      ).rejects.toThrow(/view-only access to supplier payments/i);
    });

    it('renders recorded settlements and advances without payment creation controls', async () => {
      const report = vi.spyOn(apiClient, 'apiGet').mockResolvedValue({
        rows: [
          { id: 'payment-1', paymentNumber: 'SP-LIVE-101', supplier: 'Lanka Electrical', type: 'SETTLEMENT', amount: 25000 },
          { id: 'advance-1', paymentNumber: 'SP-LIVE-102', supplier: 'Lanka Electrical', type: 'ADVANCE', amount: 6000 },
        ],
        total: 2,
        pageSize: 10,
      });
      renderFinance(<SupplierPaymentReportPage />, '/purchasing/payments');
      const settlement = await screen.findByRole('row', { name: /SP-LIVE-101/ });
      const advance = await screen.findByRole('row', { name: /SP-LIVE-102/ });
      expect(within(settlement).getByText('SETTLEMENT')).toBeInTheDocument();
      expect(within(advance).getByText('ADVANCE')).toBeInTheDocument();
      expect(report).toHaveBeenCalledWith(expect.stringMatching(/^\/reports\/purchasing\/payments\?/), expect.anything());
      expect(screen.queryByRole('button', { name: /post payment|record payment|edit payment/i })).toBeNull();
    });
  });

  describe('Purchase order approval queue and detail', () => {
    const orderId = '19d17416-e576-4e33-9bcb-d81007b782f6';
    const apiOrder = (status: PurchaseOrderApiRecord['status']): PurchaseOrderApiRecord => ({
      id: orderId,
      poNumber: 'PO-LIVE-100',
      supplierId: 'supplier-1',
      supplier: { id: 'supplier-1', name: 'Lanka Electrical', supplierCode: 'SUP-001' },
      status,
      orderDate: '2026-12-16',
      createdAt: '2026-12-16',
      updatedAt: '2026-12-16',
      createdById: 'different-purchasing-officer',
      totalDiscount: '0',
      subtotal: '25000',
      totalAmount: '25000',
      stage1Bypassed: false,
      items: [],
    });

    function mockOrderDetails(status: PurchaseOrderApiRecord['status']) {
      vi.spyOn(purchaseOrdersApi, 'getById').mockResolvedValue(mapPurchaseOrder(apiOrder(status)));
      vi.spyOn(purchaseOrdersApi, 'activity').mockResolvedValue([]);
      return (
        <Routes>
          <Route path="/purchasing/approvals/:id" element={<PurchaseOrderApprovalPage />} />
          <Route path="/purchasing/orders/:id" element={<PurchaseOrderDetailPage />} />
        </Routes>
      );
    }

    it('allows Purchasing Manager to use the PO queue and keeps the general approval engine restricted', () => {
      expect(canAccessRoute('PURCHASING_OFFICER', '/purchasing/approvals')).toBe(false);
      expect(canAccessRoute('PURCHASING_MANAGER', '/purchasing/approvals')).toBe(true);
      expect(canAccessRoute('PURCHASING_MANAGER', '/purchasing/orders/order-id/approval')).toBe(true);
      expect(canAccessRoute('PURCHASING_MANAGER', '/approvals')).toBe(false);
    });

    it('loads orders waiting for Purchasing Manager verification from the API', async () => {
      authService.switchRole('PURCHASING_MANAGER');
      const list = vi.spyOn(purchaseOrdersApi, 'list').mockResolvedValue({
        data: [mapPurchaseOrder(apiOrder('PENDING_VERIFICATION'))],
        meta: { page: 1, pageSize: 20, total: 1, totalPages: 1 },
      });
      renderFinance(<PurchaseOrderApprovalQueue />, '/purchasing/approvals');
      expect(await screen.findByRole('row', { name: /PO-LIVE-100/ })).toBeInTheDocument();
      expect(list).toHaveBeenCalledWith(expect.objectContaining({ status: 'PENDING_VERIFICATION' }), expect.anything());
    });

    it('loads orders waiting for final authorization in the Manager queue', async () => {
      authService.switchRole('MANAGER');
      const list = vi.spyOn(purchaseOrdersApi, 'list').mockResolvedValue({
        data: [mapPurchaseOrder(apiOrder('PENDING_APPROVAL'))],
        meta: { page: 1, pageSize: 20, total: 1, totalPages: 1 },
      });
      renderFinance(<PurchaseOrderApprovalQueue />, '/purchasing/approvals');
      expect(await screen.findByRole('row', { name: /PO-LIVE-100/ })).toBeInTheDocument();
      expect(list).toHaveBeenCalledWith(expect.objectContaining({ status: 'PENDING_APPROVAL' }), expect.anything());
    });

    it('keeps a Purchasing Manager’s access read-only when a PO awaits final authorization', async () => {
      authService.switchRole('PURCHASING_MANAGER');
      renderFinance(mockOrderDetails('PENDING_APPROVAL'), `/purchasing/approvals/${orderId}`);
      expect(await screen.findByRole('heading', { name: /PO-LIVE-100/ })).toBeInTheDocument();
      expect(screen.queryByRole('button', { name: /approve|verify|reject/i })).toBeNull();
    });

    it('opens the current PO detail and sends stage-one verification to the API', async () => {
      authService.switchRole('PURCHASING_MANAGER');
      const routes = mockOrderDetails('PENDING_VERIFICATION');
      const verify = vi.spyOn(purchaseOrdersApi, 'verify').mockResolvedValue(apiOrder('PENDING_APPROVAL'));
      renderFinance(routes, `/purchasing/approvals/${orderId}`);
      expect(await screen.findByRole('heading', { name: /PO-LIVE-100/ })).toBeInTheDocument();
      fireEvent.click(screen.getByRole('button', { name: /^verify and forward$/i }));
      await waitFor(() => expect(verify).toHaveBeenCalledWith(orderId, { remark: '' }));
    });
  });
});
