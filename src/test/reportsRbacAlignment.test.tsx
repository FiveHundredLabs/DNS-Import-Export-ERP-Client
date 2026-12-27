import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { FileText } from 'lucide-react';
import { canAccessRoute, hasPermission } from '../rules/permissions';
import type { UserRole } from '../types/auth';
import { FinanceReportsHubPage } from '../features/finance/pages/reports/FinanceReportsHubPage';
import { ReportHubLayout, type ReportCardDef } from '../features/reports/shared/ReportSharedUI';
import { SalesReportTable, salesText } from '../features/reports/sales/SalesReportTable';

const mockUseAuth = vi.fn();
vi.mock('../hooks/useAuth', () => ({
  useAuth: () => mockUseAuth(),
}));

const PURCHASING_REPORT_ROUTES = [
  '/purchasing/reports',
  '/reports/purchasing',
  '/reports/purchasing/by-item',
  '/reports/purchasing/open-orders',
  '/reports/purchasing/orders',
  '/reports/purchasing/summary',
  '/reports/purchasing/suppliers',
  '/reports/purchasing/grn',
  '/reports/purchasing/returns',
  '/reports/purchasing/cost-analysis',
  '/reports/purchasing/payments',
  '/reports/purchasing/outstanding',
] as const;

const INVENTORY_REPORT_ROUTES = [
  '/reports/inventory',
  '/reports/inventory/stock-summary',
  '/reports/inventory/summary',
  '/reports/inventory/movements',
  '/reports/inventory/valuation',
  '/reports/inventory/low-stock',
  '/reports/inventory/reorder',
  '/reports/inventory/aging',
  '/reports/inventory/fast-moving',
  '/reports/inventory/slow-moving',
  '/reports/inventory/activity',
] as const;

const SALES_REPORT_ROUTES = [
  '/reports/sales',
  '/reports/sales/summary',
  '/reports/sales/orders',
  '/reports/sales/rep-performance',
  '/reports/sales/reps',
  '/reports/sales/area',
  '/reports/sales/areas',
  '/reports/sales/targets',
  '/reports/sales/customers',
  '/reports/sales/products',
  '/reports/sales/collections',
  '/reports/sales/customer-payments',
  '/reports/sales/collection-targets',
  '/reports/sales/outstanding',
  '/reports/sales/profitability',
  '/reports/sales/showroom',
  '/reports/sales/pos-day-end',
] as const;

const FINANCE_REPORT_ROUTES = [
  '/reports/finance',
  '/finance/reports',
  '/finance/reports/monthly-audit',
  '/finance/reports/pnl',
  '/finance/reports/balance-sheet',
  '/finance/reports/trial-balance',
  '/finance/reports/general-ledger',
  '/finance/reports/vat',
] as const;

const ALL_REPORT_ROUTES = [
  '/reports',
  ...PURCHASING_REPORT_ROUTES,
  ...INVENTORY_REPORT_ROUTES,
  ...SALES_REPORT_ROUTES,
  ...FINANCE_REPORT_ROUTES,
] as const;

function mockAuthAs(role: UserRole) {
  const user = {
    id: `user-${role.toLowerCase()}`,
    name: `Test ${role}`,
    email: `${role.toLowerCase()}@dns.lk`,
    role,
    phone: '+94 77 000 0000',
    isActive: true,
  };
  mockUseAuth.mockReturnValue({
    currentUser: user,
    user,
    rawUser: user,
    role,
    isAuthenticated: true,
    isInitializing: false,
    hasPermission: (p: Parameters<typeof hasPermission>[1]) => hasPermission(role, p),
    canAccessRoute: (path: string) => canAccessRoute(role, path),
  });
}

describe('Cross-Report Frontend vs Backend RBAC Alignment (QA-005 & QA-015)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('1. PURCHASING_OFFICER — zero 403s on Purchasing Reports', () => {
    it('denies PURCHASING_OFFICER purchasing:reports and all 10 Purchasing Report routes + hubs', () => {
      expect(hasPermission('PURCHASING_OFFICER', 'purchasing:reports')).toBe(false);
      expect(canAccessRoute('PURCHASING_OFFICER', '/purchasing/payments')).toBe(false);
      for (const route of ALL_REPORT_ROUTES) {
        expect(canAccessRoute('PURCHASING_OFFICER', route), `PURCHASING_OFFICER on ${route}`).toBe(false);
      }
      // Trailing slash and query-string normalization
      expect(canAccessRoute('PURCHASING_OFFICER', '/purchasing/reports/')).toBe(false);
      expect(canAccessRoute('PURCHASING_OFFICER', '/reports/purchasing/orders?page=1')).toBe(false);
    });

    it('preserves full Purchasing Reports access for PURCHASING_MANAGER while blocking other report suites', () => {
      expect(hasPermission('PURCHASING_MANAGER', 'purchasing:reports')).toBe(true);
      expect(canAccessRoute('PURCHASING_MANAGER', '/reports')).toBe(true);
      expect(canAccessRoute('PURCHASING_MANAGER', '/purchasing/payments')).toBe(true);
      for (const route of PURCHASING_REPORT_ROUTES) {
        expect(canAccessRoute('PURCHASING_MANAGER', route), `PURCHASING_MANAGER on ${route}`).toBe(true);
      }
      for (const route of [...INVENTORY_REPORT_ROUTES, ...SALES_REPORT_ROUTES, ...FINANCE_REPORT_ROUTES]) {
        expect(canAccessRoute('PURCHASING_MANAGER', route), `PURCHASING_MANAGER blocked on ${route}`).toBe(false);
      }
    });
  });

  describe('2. FINANCE_OFFICER — removes broad reports:all and restricts strictly to Collections & Customer Payments', () => {
    const allowed = new Set(['/reports/sales/collections', '/reports/sales/customer-payments']);

    it('revokes broad reports:all and finance:reports permissions from FINANCE_OFFICER', () => {
      expect(hasPermission('FINANCE_OFFICER', 'reports:all')).toBe(false);
      expect(hasPermission('FINANCE_OFFICER', 'finance:reports')).toBe(false);
    });

    it('allows ONLY Collections & Customer Payment History and blocks all other 35+ report routes', () => {
      for (const route of ALL_REPORT_ROUTES) {
        expect(canAccessRoute('FINANCE_OFFICER', route), `FINANCE_OFFICER on ${route}`).toBe(allowed.has(route));
      }
      expect(canAccessRoute('FINANCE_OFFICER', '/finance/collections')).toBe(true);
      expect(canAccessRoute('FINANCE_OFFICER', '/reports/sales/customer-payments?paymentMethod=CASH')).toBe(true);
      expect(canAccessRoute('FINANCE_OFFICER', '/reports/sales/collections/')).toBe(true);
      expect(canAccessRoute('FINANCE_OFFICER', '/finance/reports/')).toBe(false);
    });
  });

  describe('3. AREA_MANAGER & SALES_REP — allows BE-permitted Orders, Customer Payments & Collections reports', () => {
    const allowed = new Set([
      '/reports/sales/orders',
      '/reports/sales/customer-payments',
      '/reports/sales/collections',
    ]);

    it.each(['AREA_MANAGER', 'SALES_REP'] as const)(
      '%s can access ONLY Orders, Customer Payments, and Collections reports',
      (role) => {
        for (const route of ALL_REPORT_ROUTES) {
          expect(canAccessRoute(role, route), `${role} on ${route}`).toBe(allowed.has(route));
        }
        // Query string & trailing slash normalization
        expect(canAccessRoute(role, '/reports/sales/orders?status=APPROVED')).toBe(true);
        expect(canAccessRoute(role, '/reports/sales/customer-payments/')).toBe(true);
        expect(canAccessRoute(role, '/reports/sales/summary?from=2026-01-01')).toBe(false);
      },
    );
  });

  describe('4. FINANCE_MANAGER — allows Finance Reports + Inventory Valuation, Targets & Customer Payments', () => {
    const allowed = new Set<string>([
      '/reports',
      ...FINANCE_REPORT_ROUTES,
      '/reports/inventory/valuation',
      '/reports/sales/targets',
      '/reports/sales/collection-targets',
      '/reports/sales/customer-payments',
      '/reports/sales/collections',
    ]);

    it('grants exact backend-aligned report access to FINANCE_MANAGER', () => {
      for (const route of ALL_REPORT_ROUTES) {
        expect(canAccessRoute('FINANCE_MANAGER', route), `FINANCE_MANAGER on ${route}`).toBe(allowed.has(route));
      }
      expect(canAccessRoute('FINANCE_MANAGER', '/reports/inventory/valuation?page=2')).toBe(true);
      expect(canAccessRoute('FINANCE_MANAGER', '/reports/sales/targets/')).toBe(true);
      expect(canAccessRoute('FINANCE_MANAGER', '/reports/inventory/stock-summary')).toBe(false);
      expect(canAccessRoute('FINANCE_MANAGER', '/reports/purchasing/orders')).toBe(false);
    });
  });

  describe('5. Executive & Remaining Role Parity Verification', () => {
    it.each(['DIRECTOR', 'MANAGER'] as const)('%s retains unrestricted access across all report routes', (role) => {
      for (const route of ALL_REPORT_ROUTES) {
        expect(canAccessRoute(role, route), `${role} on ${route}`).toBe(true);
      }
    });

    it('SALES_MANAGER accesses Sales reports only', () => {
      const allowed = new Set<string>(['/reports', ...SALES_REPORT_ROUTES]);
      for (const route of ALL_REPORT_ROUTES) {
        expect(canAccessRoute('SALES_MANAGER', route), `SALES_MANAGER on ${route}`).toBe(allowed.has(route));
      }
    });

    it('STOCK_MANAGER accesses Inventory reports only', () => {
      const allowed = new Set<string>(['/reports', ...INVENTORY_REPORT_ROUTES]);
      for (const route of ALL_REPORT_ROUTES) {
        expect(canAccessRoute('STOCK_MANAGER', route), `STOCK_MANAGER on ${route}`).toBe(allowed.has(route));
      }
    });

    it('SHOWROOM_MANAGER accesses only /reports dispatcher, Showroom Sales & Day-End POS', () => {
      const allowed = new Set<string>(['/reports', '/reports/sales/showroom', '/reports/sales/pos-day-end']);
      for (const route of ALL_REPORT_ROUTES) {
        expect(canAccessRoute('SHOWROOM_MANAGER', route), `SHOWROOM_MANAGER on ${route}`).toBe(allowed.has(route));
      }
    });

    it.each(['STOCK_KEEPER', 'CASHIER', 'SHOWROOM_CASHIER'] as const)(
      '%s has zero access to report routes',
      (role) => {
        for (const route of ALL_REPORT_ROUTES) {
          expect(canAccessRoute(role, route), `${role} on ${route}`).toBe(false);
        }
      },
    );
  });

  describe('6. UI Hub Filtering & Safe Back Navigation', () => {
    it('FinanceReportsHubPage surfaces Valuation, Sales Targets, Collection Targets & Payment History for FINANCE_MANAGER', () => {
      mockAuthAs('FINANCE_MANAGER');
      render(
        <MemoryRouter initialEntries={['/finance/reports']}>
          <FinanceReportsHubPage />
        </MemoryRouter>,
      );

      expect(screen.getByText('Profit & Loss Statement (P&L)')).toBeInTheDocument();
      expect(screen.getByText('Operational Stock Valuation')).toBeInTheDocument();
      expect(screen.getByText('Sales Target Achievement')).toBeInTheDocument();
      expect(screen.getByText('Collection Targets vs Actual')).toBeInTheDocument();
      expect(screen.getByText('Customer Payment History')).toBeInTheDocument();
      expect(screen.getByRole('link', { name: /Operational Stock Valuation/i })).toHaveAttribute(
        'href',
        '/reports/inventory/valuation',
      );
      expect(screen.getByRole('link', { name: /Sales Target Achievement/i })).toHaveAttribute(
        'href',
        '/reports/sales/targets',
      );
      expect(screen.getByRole('link', { name: /Collection Targets vs Actual/i })).toHaveAttribute(
        'href',
        '/reports/sales/collection-targets',
      );
    });

    it('ReportHubLayout filters out cards the active role cannot access', () => {
      mockAuthAs('AREA_MANAGER');
      const cards: ReportCardDef[] = [
        {
          id: 'orders',
          title: 'Sales Order Report',
          category: 'Orders',
          description: 'Allowed for Area Manager',
          path: '/reports/sales/orders',
          icon: FileText,
          badge: 'Orders',
          badgeColor: '',
          features: [],
        },
        {
          id: 'profitability',
          title: 'Sales Profitability Report',
          category: 'Profitability',
          description: 'Forbidden for Area Manager',
          path: '/reports/sales/profitability',
          icon: FileText,
          badge: 'Margin',
          badgeColor: '',
          features: [],
        },
      ];

      render(
        <MemoryRouter>
          <ReportHubLayout title="Sales Reports" subtitle="Test hub" badgeLabel="2 Reports" cards={cards} />
        </MemoryRouter>,
      );

      expect(screen.getByText('Sales Order Report')).toBeInTheDocument();
      expect(screen.queryByText('Sales Profitability Report')).not.toBeInTheDocument();
    });

    it('SalesReportTable falls back to an authorized Back destination for cross-module roles', () => {
      const queryClient = new QueryClient({
        defaultOptions: { queries: { retry: false } },
      });

      mockAuthAs('FINANCE_MANAGER');
      const { unmount } = render(
        <QueryClientProvider client={queryClient}>
          <MemoryRouter>
            <SalesReportTable
              title="Operational Stock Valuation"
              subtitle="Test"
              endpoint="/reports/inventory/valuation"
              backPath="/reports/inventory"
              columns={[salesText('SKU', 'sku')]}
            />
          </MemoryRouter>
        </QueryClientProvider>,
      );

      expect(screen.getByRole('link', { name: /Back to Financial Reports/i })).toHaveAttribute(
        'href',
        '/finance/reports',
      );
      unmount();

      mockAuthAs('SALES_REP');
      render(
        <QueryClientProvider client={queryClient}>
          <MemoryRouter>
            <SalesReportTable
              title="Sales Order Report"
              subtitle="Test"
              endpoint="/reports/sales/orders"
              backPath="/reports/sales"
              columns={[salesText('Order', 'orderNumber')]}
            />
          </MemoryRouter>
        </QueryClientProvider>,
      );

      expect(screen.getByRole('link', { name: /Back to Collection Tracking/i })).toHaveAttribute(
        'href',
        '/payments/collection-tracking',
      );
    });
  });
});
