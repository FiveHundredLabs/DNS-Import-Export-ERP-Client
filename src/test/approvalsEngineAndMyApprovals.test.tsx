import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ApprovalEnginePage } from '../features/approvals/ApprovalEnginePage';
import { MyApprovalsPage } from '../features/approvals/MyApprovalsPage';
import { getApprovalDocumentLink } from '../features/approvals/approvalHelpers';
import { approvalsApi } from '../api/approvals/approvals.api';
import { canAccessRoute } from '../rules/permissions';
import type { ApprovalItem } from '../api/approvals/approvals.types';
import type { UserRole } from '../types/auth';

let mockAuthRole: UserRole = 'DIRECTOR';

vi.mock('../hooks/useAuth', () => ({
  useAuth: () => ({
    currentUser: { id: 'u-1', name: 'Test User', role: mockAuthRole },
    role: mockAuthRole,
    isAuthenticated: true,
    hasPermission: () => true,
    canAccessRoute: (path: string) => canAccessRoute(mockAuthRole, path),
    logout: vi.fn(),
  }),
}));

function renderWithQuery(ui: React.ReactElement, initialEntries: string[]) {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
      mutations: { retry: false },
    },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={initialEntries}>{ui}</MemoryRouter>
    </QueryClientProvider>,
  );
}

const sampleItems: ApprovalItem[] = [
  {
    id: 'cust-1',
    entityType: 'CUSTOMER',
    referenceNumber: 'CUST-001',
    title: 'Customer Credit Onboarding: Lanka Electro Hardware',
    summary: 'Credit Limit: 750,000 LKR (45 Days)',
    department: 'Sales & Commercial',
    currentStage: 'Manager Escalated Credit Review',
    stageNumber: 2,
    totalStages: 2,
    assignedRole: 'MANAGER',
    isFinanceRestricted: false,
    urgency: 'HIGH',
    requestedBy: { id: 'am-1', name: 'Kasun Silva', role: 'AREA_MANAGER' },
    requestedAt: '2026-12-25T08:00:00.000Z',
    amount: 750000,
    currency: 'LKR',
    allowedActions: ['APPROVE', 'REJECT', 'VIEW_DETAILS'],
    metadata: { companyName: 'Lanka Electro Hardware', primaryContactNumber: '+94771234567' },
  },
  {
    id: 'ord-1',
    entityType: 'ORDER',
    referenceNumber: 'ORD-20261225-0001',
    title: 'Sales Order: ORD-20261225-0001 (Lanka Electro)',
    summary: 'Total Amount: LKR 120,000',
    department: 'Sales & Distribution',
    currentStage: 'Stage 2: Final Order Approval',
    stageNumber: 2,
    totalStages: 3,
    assignedRole: 'SALES_MANAGER',
    isFinanceRestricted: false,
    urgency: 'NORMAL',
    requestedBy: { id: 'rep-1', name: 'Rep One', role: 'SALES_REP' },
    requestedAt: '2026-12-25T09:00:00.000Z',
    amount: 120000,
    currency: 'LKR',
    allowedActions: ['APPROVE', 'REJECT', 'VIEW_DETAILS'],
    metadata: {},
  },
  {
    id: 'inv-1',
    entityType: 'INVOICE',
    referenceNumber: 'INV-20261225-0001',
    title: 'Invoice INV-20261225-0001 for Lanka Electro',
    summary: 'Invoice requires Manager or Director approval.',
    department: 'Sales & Invoicing',
    currentStage: 'Manager or Director Review',
    stageNumber: 1,
    totalStages: 1,
    assignedRole: 'MANAGER',
    isFinanceRestricted: false,
    urgency: 'NORMAL',
    requestedBy: { id: 'sm-1', name: 'Sales Mgr', role: 'SALES_MANAGER' },
    requestedAt: '2026-12-25T09:30:00.000Z',
    amount: 95000,
    currency: 'LKR',
    allowedActions: ['APPROVE', 'REJECT', 'VIEW_DETAILS'],
    metadata: {},
  },
  {
    id: 'po-1',
    entityType: 'PURCHASE_ORDER',
    referenceNumber: 'PO-20261225-0001',
    title: 'Purchase Order: PO-20261225-0001 (Apex Imports)',
    summary: 'Total Amount: 500,000 LKR',
    department: 'Procurement & Purchasing',
    currentStage: 'Stage 2 Final Sign-Off',
    stageNumber: 2,
    totalStages: 2,
    assignedRole: 'MANAGER',
    isFinanceRestricted: false,
    urgency: 'NORMAL',
    requestedBy: { id: 'poff-1', name: 'Officer One', role: 'PURCHASING_OFFICER' },
    requestedAt: '2026-12-25T10:00:00.000Z',
    amount: 500000,
    currency: 'LKR',
    allowedActions: ['APPROVE', 'REJECT', 'VIEW_DETAILS'],
    metadata: {},
  },
  {
    id: 'grn-1',
    entityType: 'GRN',
    referenceNumber: 'GRN-20261225-0001',
    title: 'Goods Received Note: GRN-20261225-0001',
    summary: 'Stage 2 Finance Commercial Approval',
    department: 'Finance & Accounts',
    currentStage: 'Stage 2 Finance Commercial Approval & Inventory Posting',
    stageNumber: 2,
    totalStages: 2,
    assignedRole: 'FINANCE_MANAGER',
    isFinanceRestricted: false,
    urgency: 'NORMAL',
    requestedBy: { id: 'sk-1', name: 'Stock Keeper', role: 'STOCK_KEEPER' },
    requestedAt: '2026-12-25T10:15:00.000Z',
    allowedActions: ['VIEW_DETAILS'],
    metadata: { status: 'SUBMITTED', requiresWorkflowCompletion: true },
  },
  {
    id: 'pos-1',
    entityType: 'POS_VARIANCE',
    referenceNumber: 'POS-20261225-001',
    title: 'POS Day Close Shortage: POS-20261225-001 (POS-01)',
    summary: 'Cash shortage of LKR 6000.00 requires review.',
    department: 'Showroom POS',
    currentStage: 'Sales Manager Variance Approval',
    stageNumber: 1,
    totalStages: 1,
    assignedRole: 'SALES_MANAGER',
    isFinanceRestricted: false,
    urgency: 'HIGH',
    requestedBy: { id: 'shm-1', name: 'Showroom Mgr', role: 'SHOWROOM_MANAGER' },
    requestedAt: '2026-12-25T11:00:00.000Z',
    amount: -6000,
    currency: 'LKR',
    allowedActions: ['APPROVE', 'REJECT', 'VIEW_DETAILS'],
    metadata: {},
  },
  {
    id: 'comm-1',
    entityType: 'COMMISSION_PERIOD',
    referenceNumber: '25 Nov 2026 - 25 Dec 2026',
    title: 'Commission Approval: 25 Nov 2026 - 25 Dec 2026',
    summary: '4 beneficiaries · Total commission LKR 28,500.00',
    department: 'Finance & Commissions',
    currentStage: 'Finance & Management Commission Approval',
    stageNumber: 1,
    totalStages: 1,
    assignedRole: 'FINANCE_MANAGER',
    isFinanceRestricted: false,
    urgency: 'NORMAL',
    requestedBy: { id: 'sys', name: 'Automated Commission Scheduler', role: 'SYSTEM' },
    requestedAt: '2026-12-25T04:00:00.000Z',
    amount: 28500,
    currency: 'LKR',
    allowedActions: ['APPROVE', 'VIEW_DETAILS'],
    metadata: {},
  },
];

describe('Approvals Engine, My Approvals & RBAC Improvements (FEAT-011, FEAT-012, FEAT-013)', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    mockAuthRole = 'DIRECTOR';
  });

  describe('Document Navigation Links (Zero "#" Placeholders)', () => {
    it('maps all 7 official approval entity types to valid module routes', () => {
      expect(getApprovalDocumentLink({ id: 'cust-1', entityType: 'CUSTOMER' })).toBe('/customers/cust-1');
      expect(getApprovalDocumentLink({ id: 'ord-1', entityType: 'ORDER' })).toBe('/orders/ord-1');
      expect(getApprovalDocumentLink({ id: 'inv-1', entityType: 'INVOICE' })).toBe('/invoices/inv-1');
      expect(getApprovalDocumentLink({ id: 'po-1', entityType: 'PURCHASE_ORDER' })).toBe('/purchasing/orders/po-1');
      expect(getApprovalDocumentLink({ id: 'grn-1', entityType: 'GRN' })).toBe('/inventory/grn/grn-1');
      expect(
        getApprovalDocumentLink({
          id: 'grn-2',
          entityType: 'GRN',
          stageNumber: 2,
          metadata: { status: 'SUBMITTED' },
        }),
      ).toBe('/finance/ap/bills?queue=COSTING&grnId=grn-2&view=detail');
      expect(
        getApprovalDocumentLink({
          id: 'cust-step1',
          entityType: 'CUSTOMER',
          metadata: { requiresOnboardingStep2: true },
        }),
      ).toBe('/customers/onboarding/cust-step1');
      expect(getApprovalDocumentLink({ id: 'pos-1', entityType: 'POS_VARIANCE' })).toBe(
        '/pos?tab=RECONCILIATION&sessionId=pos-1',
      );
      expect(getApprovalDocumentLink({ id: 'comm-1', entityType: 'COMMISSION_PERIOD' })).toBe(
        '/finance/commissions?periodId=comm-1',
      );
    });
  });

  describe('Role-Based Route Access (canAccessRoute)', () => {
    it('allows AREA_MANAGER, PURCHASING_OFFICER, MANAGER, and DIRECTOR on /approvals/my-approvals', () => {
      for (const r of [
        'DIRECTOR',
        'MANAGER',
        'SALES_MANAGER',
        'FINANCE_MANAGER',
        'STOCK_MANAGER',
        'PURCHASING_MANAGER',
        'PURCHASING_OFFICER',
        'AREA_MANAGER',
      ] as UserRole[]) {
        expect(canAccessRoute(r, '/approvals/my-approvals')).toBe(true);
        expect(canAccessRoute(r, '/my-approvals')).toBe(true);
      }

      // Unauthorized roles remain denied
      expect(canAccessRoute('SALES_REP', '/approvals/my-approvals')).toBe(false);
      expect(canAccessRoute('STOCK_KEEPER', '/approvals/my-approvals')).toBe(false);

      // Global Approval Engine remains strictly Director & Manager only
      expect(canAccessRoute('DIRECTOR', '/admin/approval-engine')).toBe(true);
      expect(canAccessRoute('MANAGER', '/admin/approval-engine')).toBe(true);
      expect(canAccessRoute('AREA_MANAGER', '/approvals')).toBe(false);
      expect(canAccessRoute('PURCHASING_OFFICER', '/approvals')).toBe(false);

      // Sales Manager can open /pos reconciliation from POS_VARIANCE links
      expect(canAccessRoute('SALES_MANAGER', '/pos?tab=RECONCILIATION&sessionId=pos-1')).toBe(true);
    });
  });

  describe('Global Approval Engine (FEAT-011)', () => {
    it('renders all 7 filter tabs, removes Finance Exclusive locks for Directors/Managers, and enforces explicit confirmation before calling API', async () => {
      vi.spyOn(approvalsApi, 'getEngineOverview').mockResolvedValue({
        totalActivePipeline: 8,
        customerCreditQueue: 1,
        purchaseOrderQueue: 1,
        stockIntakeQueue: 1,
        financeSignOffQueue: 1,
        salesOrderQueue: 1,
        invoiceQueue: 1,
        posVarianceQueue: 1,
        commissionQueue: 1,
        byModule: {
          CUSTOMER: 1,
          PURCHASE_ORDER: 1,
          GRN: 2,
          ORDER: 1,
          INVOICE: 1,
          POS_VARIANCE: 1,
          COMMISSION_PERIOD: 1,
        },
        overdueCount: 2,
      });

      const reqSpy = vi.spyOn(approvalsApi, 'getEngineRequests').mockResolvedValue({
        data: sampleItems,
        meta: { total: sampleItems.length, page: 1, pageSize: 15 },
      });

      const execAdminSpy = vi.spyOn(approvalsApi, 'executeAdminAction').mockResolvedValue({
        success: true,
        message: 'Administrative APPROVE executed successfully',
      });

      const pipelineSpy = vi.spyOn(approvalsApi, 'getEnginePipeline').mockResolvedValue({
        entityType: 'GRN',
        entityId: 'grn-1',
        referenceNumber: 'GRN-20261225-0001',
        currentStageNumber: 2,
        totalStages: 2,
        isFinanceRestricted: false,
        stages: [
          { sequence: 1, stageName: 'GRN Created', status: 'COMPLETED', decision: 'CREATED' },
          {
            sequence: 2,
            stageName: 'Stage 2: Finance Commercial Approval',
            status: 'CURRENT',
            decision: 'PENDING',
            assignedRole: 'FINANCE_MANAGER / MANAGER / DIRECTOR',
            isFinanceRestricted: false,
          },
        ],
      });

      renderWithQuery(
        <Routes>
          <Route path="/admin/approval-engine" element={<ApprovalEnginePage />} />
        </Routes>,
        ['/admin/approval-engine'],
      );

      // All 7 adapter filter tabs exist
      await waitFor(() => {
        expect(screen.getByRole('button', { name: /All Pipelines/i })).toBeInTheDocument();
        expect(screen.getByRole('button', { name: /Customer/i })).toBeInTheDocument();
        expect(screen.getByRole('button', { name: /Sales Order/i })).toBeInTheDocument();
        expect(screen.getByRole('button', { name: /Invoice/i })).toBeInTheDocument();
        expect(screen.getByRole('button', { name: /Purchase Order/i })).toBeInTheDocument();
        expect(screen.getByRole('button', { name: /^GRN/i })).toBeInTheDocument();
        expect(screen.getByRole('button', { name: /POS Variance/i })).toBeInTheDocument();
        expect(screen.getByRole('button', { name: /Commissions/i })).toBeInTheDocument();
      });

      // Overview cards cover all 7 adapters
      expect(screen.getByText('Sales Orders')).toBeInTheDocument();
      expect(screen.getByText('Invoices')).toBeInTheDocument();
      expect(screen.getByText('POS Variances')).toBeInTheDocument();
      expect(screen.getByText('Customer Credit')).toBeInTheDocument();
      expect(screen.getByText('Purchase Orders')).toBeInTheDocument();
      expect(screen.getByText('Stock Intake (GRN)')).toBeInTheDocument();
      expect(screen.getByText('Finance Sign-Off')).toBeInTheDocument();

      // Document links for ORDER, INVOICE, and POS_VARIANCE are real routes (not "#")
      const orderLinks = await screen.findAllByRole('link', { name: /ORD-20261225-0001/i });
      expect(orderLinks[0]).toHaveAttribute('href', '/orders/ord-1');

      const invoiceLinks = screen.getAllByRole('link', { name: /INV-20261225-0001/i });
      expect(invoiceLinks[0]).toHaveAttribute('href', '/invoices/inv-1');

      const posLinks = screen.getAllByRole('link', { name: /POS-20261225-001/i });
      expect(posLinks[0]).toHaveAttribute('href', '/pos?tab=RECONCILIATION&sessionId=pos-1');

      // Finance Exclusive lock must be completely removed for Director & Manager
      expect(screen.queryByText(/Finance Exclusive|Finance Manager Exclusive/i)).not.toBeInTheDocument();

      // Stage 2 GRN shows View action linking directly to Finance Costing & Pricing (no inline Approve/Reject)
      const grnViewLinks = screen.getAllByRole('link', { name: /^View$/i });
      expect(grnViewLinks.length).toBeGreaterThan(0);
      expect(grnViewLinks[0]).toHaveAttribute(
        'href',
        '/finance/ap/bills?queue=COSTING&grnId=grn-1&view=detail',
      );

      // Clicking Approve on direct-approval Purchase Order opens confirmation modal and does NOT call API immediately
      const rowApproveButtons = screen.getAllByRole('button', { name: /^Approve$/i });
      fireEvent.click(rowApproveButtons[3]); // index 3 corresponds to po-1 (grn-1 has View only)

      expect(execAdminSpy).not.toHaveBeenCalled();
      expect(await screen.findByRole('heading', { name: 'Confirm Final Approval' })).toBeInTheDocument();

      const confirmBtn = screen.getByTestId('approval-final-confirm-btn');
      expect(confirmBtn).toBeDisabled();

      fireEvent.change(screen.getByPlaceholderText(/Enter approval remarks/i), {
        target: { value: 'Director PO approval verified' },
      });
      expect(confirmBtn).not.toBeDisabled();
      fireEvent.click(confirmBtn);

      await waitFor(() => {
        expect(execAdminSpy).toHaveBeenCalledWith('PURCHASE_ORDER', 'po-1', {
          action: 'APPROVE',
          comment: 'Director PO approval verified',
          rejectionReason: undefined,
        });
      });

      // Clicking a newly added tab queries with that entityType
      fireEvent.click(screen.getByRole('button', { name: /POS Variance/i }));
      await waitFor(() => {
        expect(reqSpy).toHaveBeenCalledWith(
          expect.objectContaining({ entityType: 'POS_VARIANCE' }),
          expect.anything(),
        );
      });

      // Expanding a pipeline timeline still fetches getEnginePipeline
      const pipelineButtons = screen.getAllByRole('button', { name: /^(View )?Pipeline$/i });
      fireEvent.click(pipelineButtons[0]);
      await waitFor(() => {
        expect(pipelineSpy).toHaveBeenCalled();
      });
    });
  });

  describe('My Approvals Queue & Inline Action Integration (FEAT-012)', () => {
    it('renders all 7 filter tabs and submits inline approval via POST /my-approvals/:type/:id/action', async () => {
      mockAuthRole = 'MANAGER';

      vi.spyOn(approvalsApi, 'getMyApprovalCounts').mockResolvedValue({
        total: 2,
        byModule: { COMMISSION_PERIOD: 1, POS_VARIANCE: 1 },
      });

      vi.spyOn(approvalsApi, 'getMyPendingApprovals').mockResolvedValue({
        data: [sampleItems[6], sampleItems[5]], // COMMISSION_PERIOD (Approve only) + POS_VARIANCE
        meta: { total: 2, page: 1, pageSize: 15 },
      });

      const execSpy = vi.spyOn(approvalsApi, 'executeRoleAction').mockResolvedValue({
        success: true,
        message: 'Approval APPROVE action executed successfully',
      });

      renderWithQuery(
        <Routes>
          <Route path="/approvals/my-approvals" element={<MyApprovalsPage />} />
        </Routes>,
        ['/approvals/my-approvals'],
      );

      // All 7 filter tabs exist
      await waitFor(() => {
        expect(screen.getByRole('button', { name: /Sales Order/i })).toBeInTheDocument();
        expect(screen.getByRole('button', { name: /Invoice/i })).toBeInTheDocument();
        expect(screen.getByRole('button', { name: /POS Variance/i })).toBeInTheDocument();
        expect(screen.getByRole('button', { name: /Commissions/i })).toBeInTheDocument();
      });

      // Open inline Approve dialog for COMMISSION_PERIOD (wait for async data to render)
      const approveButtons = await screen.findAllByRole('button', { name: /^Approve$/i });
      fireEvent.click(approveButtons[0]);

      const commentBox = await screen.findByPlaceholderText(/Enter approval remarks/i);
      expect(screen.getByText(/Permanent Commission Snapshot Lock/i)).toBeInTheDocument();
      expect(execSpy).not.toHaveBeenCalled();
      fireEvent.change(commentBox, { target: { value: 'Verified monthly commission statement' } });

      fireEvent.click(screen.getByRole('button', { name: /Confirm Final Approval/i }));

      await waitFor(() => {
        expect(execSpy).toHaveBeenCalledWith('COMMISSION_PERIOD', 'comm-1', {
          action: 'APPROVE',
          comment: 'Verified monthly commission statement',
          rejectionReason: undefined,
        });
      });
    });

    it('hides inline Approve/Reject buttons for read-only PURCHASING_OFFICER items', async () => {
      mockAuthRole = 'PURCHASING_OFFICER';

      vi.spyOn(approvalsApi, 'getMyApprovalCounts').mockResolvedValue({
        total: 1,
        byModule: { PURCHASE_ORDER: 1 },
      });
      vi.spyOn(approvalsApi, 'getMyPendingApprovals').mockResolvedValue({
        data: [{ ...sampleItems[3], allowedActions: ['VIEW_DETAILS'] }],
        meta: { total: 1, page: 1, pageSize: 15 },
      });

      renderWithQuery(
        <Routes>
          <Route path="/approvals/my-approvals" element={<MyApprovalsPage />} />
        </Routes>,
        ['/approvals/my-approvals'],
      );

      await waitFor(() => {
        expect(screen.getAllByText('PO-20261225-0001').length).toBeGreaterThan(0);
      });

      expect(screen.queryByRole('button', { name: /^Approve$/i })).not.toBeInTheDocument();
      expect(screen.queryByRole('button', { name: /^Reject$/i })).not.toBeInTheDocument();
      expect(screen.getAllByRole('button', { name: /^View$/i }).length).toBeGreaterThan(0);
    });

    it('replaces inline Approve/Reject with View for GRN Stage 2, Step-1-incomplete Customer Onboarding, and Price-Confirmation Orders', async () => {
      mockAuthRole = 'DIRECTOR';

      const workflowStepItems: ApprovalItem[] = [
        sampleItems[4], // GRN Stage 2 (SUBMITTED)
        {
          ...sampleItems[0],
          id: 'cust-step1',
          referenceNumber: 'CUST-NEW',
          currentStage: 'Sales Manager Onboarding Review',
          stageNumber: 1,
          allowedActions: ['VIEW_DETAILS'],
          metadata: { requiresOnboardingStep2: true, requiresWorkflowCompletion: true },
        },
        {
          ...sampleItems[1],
          id: 'ord-price-confirm',
          referenceNumber: 'ORD-PRICE-01',
          allowedActions: ['VIEW_DETAILS'],
          metadata: { requiresPriceConfirmation: true, requiresWorkflowCompletion: true },
        },
      ];

      vi.spyOn(approvalsApi, 'getEngineOverview').mockResolvedValue({
        totalActivePipeline: 3,
        customerCreditQueue: 1,
        purchaseOrderQueue: 0,
        stockIntakeQueue: 0,
        financeSignOffQueue: 1,
        salesOrderQueue: 1,
        invoiceQueue: 0,
        posVarianceQueue: 0,
        commissionQueue: 0,
        byModule: { CUSTOMER: 1, GRN: 1, ORDER: 1 },
        overdueCount: 0,
      });
      vi.spyOn(approvalsApi, 'getEngineRequests').mockResolvedValue({
        data: workflowStepItems,
        meta: { total: 3, page: 1, pageSize: 15 },
      });

      renderWithQuery(
        <Routes>
          <Route path="/admin/approval-engine" element={<ApprovalEnginePage />} />
        </Routes>,
        ['/admin/approval-engine'],
      );

      await waitFor(() => {
        expect(screen.getAllByText('GRN-20261225-0001').length).toBeGreaterThan(0);
        expect(screen.getAllByText('CUST-NEW').length).toBeGreaterThan(0);
        expect(screen.getAllByText('ORD-PRICE-01').length).toBeGreaterThan(0);
      });

      expect(screen.queryByRole('button', { name: /^Approve$/i })).not.toBeInTheDocument();
      expect(screen.queryByRole('button', { name: /^Admin Approve$/i })).not.toBeInTheDocument();
      expect(screen.queryByRole('button', { name: /^Reject$/i })).not.toBeInTheDocument();

      const viewLinks = screen.getAllByRole('link', { name: /^View$/i });
      const hrefs = viewLinks.map((el) => el.getAttribute('href'));
      expect(hrefs).toContain('/finance/ap/bills?queue=COSTING&grnId=grn-1&view=detail');
      expect(hrefs).toContain('/customers/onboarding/cust-step1');
      expect(hrefs).toContain('/orders/ord-price-confirm');
    });

    it('hides inline Approve/Reject and shows View in My Approvals for GRN Stage 2 Finance items even if backend metadata omits allowedActions override', async () => {
      mockAuthRole = 'FINANCE_MANAGER';

      vi.spyOn(approvalsApi, 'getMyApprovalCounts').mockResolvedValue({
        total: 1,
        byModule: { GRN: 1 },
      });
      vi.spyOn(approvalsApi, 'getMyPendingApprovals').mockResolvedValue({
        data: [sampleItems[4]],
        meta: { total: 1, page: 1, pageSize: 15 },
      });

      renderWithQuery(
        <Routes>
          <Route path="/approvals/my-approvals" element={<MyApprovalsPage />} />
          <Route path="/finance/ap/bills" element={<div>Finance Costing Page</div>} />
        </Routes>,
        ['/approvals/my-approvals'],
      );

      await waitFor(() => {
        expect(screen.getAllByText('GRN-20261225-0001').length).toBeGreaterThan(0);
      });

      expect(screen.queryByRole('button', { name: /^Approve$/i })).not.toBeInTheDocument();
      expect(screen.queryByRole('button', { name: /^Reject$/i })).not.toBeInTheDocument();

      const viewButtons = screen.getAllByRole('button', { name: /^View$/i });
      expect(viewButtons.length).toBeGreaterThan(0);
      fireEvent.click(viewButtons[0]);

      expect(await screen.findByText('Finance Costing Page')).toBeInTheDocument();
    });
  });
});
