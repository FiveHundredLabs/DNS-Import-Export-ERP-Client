import { UserRole, Permission } from '../types/auth';

/**
 * Centralized role groups for restricted API capabilities.
 * Keeps frontend query gating aligned with backend @Roles(...) guards in one place.
 */
export const ROLE_ACCESS = {
  creditTermsConfig: ['DIRECTOR', 'MANAGER'] as readonly UserRole[],
  approvalEngine: ['DIRECTOR', 'MANAGER'] as readonly UserRole[],
  productPriceAdmin: ['DIRECTOR', 'MANAGER'] as readonly UserRole[],
  financeLedger: ['DIRECTOR', 'MANAGER', 'FINANCE_MANAGER', 'FINANCE_OFFICER'] as readonly UserRole[],
  auditLogs: ['DIRECTOR', 'MANAGER'] as readonly UserRole[],
} as const;

/**
 * Exact report route allowlists aligned with backend @Roles(...) & @RequirePermissions(...) guards.
 * Keeps frontend route gating in lockstep with SalesReportsController, InventoryReportsController,
 * PurchasingReportsController, and Finance LedgerController.
 */
const FIELD_SALES_REPORT_PATHS = new Set<string>([
  '/reports/sales/orders',
  '/reports/sales/customer-payments',
  '/reports/sales/collections',
]);

const FINANCE_OFFICER_REPORT_PATHS = new Set<string>([
  '/reports/sales/collections',
  '/reports/sales/customer-payments',
]);

const FINANCE_MANAGER_CROSS_MODULE_REPORT_PATHS = new Set<string>([
  '/reports/inventory/valuation',
  '/reports/sales/targets',
  '/reports/sales/collection-targets',
  '/reports/sales/customer-payments',
  '/reports/sales/collections',
]);

const SHOWROOM_MANAGER_REPORT_PATHS = new Set<string>([
  '/reports',
  '/reports/sales/showroom',
  '/reports/sales/pos-day-end',
]);

export function canReviewFinanceCommissions(role: UserRole | null | undefined): boolean {
  return role === 'DIRECTOR' || role === 'MANAGER' || role === 'FINANCE_MANAGER';
}

export function hasAnyRole(role: UserRole | null | undefined, allowedRoles: readonly UserRole[]): boolean {
  return Boolean(role && allowedRoles.includes(role));
}

export const ROLE_PERMISSIONS: Record<UserRole, Permission[]> = {
  DIRECTOR: [
    'view:director_dashboard',
    'products:view',
    'products:create',
    'products:edit',
    'products:delete',
    'products:price_approval',
    'customers:view',
    'customers:create',
    'customers:edit',
    'customers:commercial_approval',
    'customers:director_approval',
    'quotations:view',
    'quotations:create',
    'quotations:approve',
    'orders:view',
    'orders:create',
    'orders:approve_standard',
    'orders:approve_special',
    'orders:escalate',
    'orders:close',
    'inventory:view',
    'inventory:grn_create',
    'inventory:grn_approve',
    'inventory:pick_issue',
    'inventory:damaged_recover',
    'invoices:view',
    'invoices:create',
    'invoices:update',
    'invoices:issue',
    'payments:view',
    'payments:create',
    'payments:approve',
    'pos:operate',
    'pos:override_discount',
    'finance:expenses',
    'finance:petty_cash',
    'finance:reports',
    'finance:cashbook_view',
    'finance:voucher_create',
    'finance:voucher_approve',
    'warranty:view',
    'commissions:view',
    'commissions:manage',
    'reports:all',
    'reports:area_only',
    'audit:view',
    'view:purchasing_dashboard',
    'purchasing:suppliers_view',
    'purchasing:suppliers_manage',
    'purchasing:po_view',
    'purchasing:po_create',
    'purchasing:po_edit',
    'purchasing:po_approve',
    'purchasing:grn_view',
    'purchasing:reports',
    'purchasing:returns_view',
    'purchasing:returns_create',
    'purchasing:payments_view',
    'purchasing:returns_approve',
  ],
  MANAGER: [
    'view:manager_dashboard',
    'products:view',
    'products:create',
    'products:edit',
    'products:delete',
    'products:price_approval',
    'customers:view',
    'customers:create',
    'customers:edit',
    'customers:commercial_approval',
    'customers:director_approval',
    'quotations:view',
    'quotations:create',
    'quotations:approve',
    'orders:view',
    'orders:create',
    'orders:approve_standard',
    'orders:approve_special',
    'orders:escalate',
    'orders:close',
    'inventory:view',
    'inventory:grn_create',
    'inventory:grn_approve',
    'inventory:pick_issue',
    'inventory:damaged_recover',
    'invoices:view',
    'invoices:create',
    'invoices:update',
    'invoices:issue',
    'payments:view',
    'payments:create',
    'payments:approve',
    'pos:operate',
    'pos:override_discount',
    'finance:expenses',
    'finance:petty_cash',
    'finance:reports',
    'finance:cashbook_view',
    'finance:voucher_create',
    'finance:voucher_approve',
    'warranty:view',
    'commissions:view',
    'commissions:manage',
    'reports:all',
    'reports:area_only',
    'audit:view',
    'view:purchasing_dashboard',
    'purchasing:suppliers_view',
    'purchasing:suppliers_manage',
    'purchasing:po_view',
    'purchasing:po_create',
    'purchasing:po_edit',
    'purchasing:po_approve',
    'purchasing:grn_view',
    'purchasing:reports',
    'purchasing:returns_view',
    'purchasing:returns_create',
    'purchasing:payments_view',
    'purchasing:returns_approve',
  ],
  SALES_MANAGER: [
    'view:sales_manager_dashboard',
    'products:view',
    'customers:view',
    'customers:create',
    'customers:edit',
    'customers:commercial_approval',
    'quotations:view',
    'quotations:create',
    'quotations:approve',
    'orders:view',
    'orders:create',
    'orders:approve_standard',
    'orders:escalate',
    'orders:close',
    'inventory:view',
    'invoices:view',
    'invoices:create',
    'invoices:update',
    'invoices:issue',
    'payments:view',
    'warranty:view',
    'commissions:view',
    'commissions:manage',
    'reports:all',
    'reports:area_only',
  ],
  FINANCE_MANAGER: [
    'view:finance_dashboard',
    'purchasing:suppliers_view',
    'purchasing:suppliers_manage',
    'customers:view',
    'invoices:view',
    'payments:view',
    'payments:create',
    'payments:approve',
    'finance:expenses',
    'finance:petty_cash',
    'finance:reports',
    'finance:cashbook_view',
    'finance:voucher_create',
    'finance:voucher_approve',
    'commissions:view',
    'commissions:manage',
    'reports:all',
  ],
  FINANCE_OFFICER: [
    'purchasing:suppliers_view',
    'view:finance_dashboard',
    'customers:view',
    'invoices:view',
    'payments:view',
    'payments:create',
    'finance:expenses',
    'finance:petty_cash',
    'finance:cashbook_view',
    'finance:voucher_create',
  ],
  AREA_MANAGER: [
    'view:area_manager_dashboard',
    'products:view',
    'customers:view',
    'customers:create',
    'customers:edit',
    'quotations:view',
    'quotations:create',
    'orders:view',
    'orders:create',
    'payments:view',
    'warranty:view',
    'reports:area_only',
  ],
  SALES_REP: [
    'view:sales_rep_dashboard',
    'customers:view',
    'quotations:view',
    'quotations:create',
    'orders:view',
    'orders:create',
    'payments:view',
    'payments:create',
    'warranty:view',
  ],
  STOCK_KEEPER: [
    'view:stock_keeper_dashboard',
    'products:view',
    'inventory:view',
    'inventory:grn_create',
    'inventory:pick_issue',
  ],
  STOCK_MANAGER: [
    'view:stock_keeper_dashboard',
    'view:stock_manager_dashboard',
    'products:view',
    'inventory:view',
    'inventory:grn_create',
    'inventory:grn_approve',
    'inventory:pick_issue',
    'inventory:damaged_recover',
  ],
  CASHIER: [
    'view:cashier_dashboard',
    'products:view',
    'pos:operate',
  ],
  SHOWROOM_CASHIER: [
    'view:cashier_dashboard',
    'products:view',
    'pos:operate',
  ],
  SHOWROOM_MANAGER: [
    'view:showroom_manager_dashboard',
    'products:view',
    'pos:operate',
    'pos:override_discount',
    'reports:all',
  ],
  PURCHASING_OFFICER: [
    'view:purchasing_dashboard',
    'products:view',
    'purchasing:suppliers_view',
    'purchasing:po_view',
    'purchasing:po_create',
    'purchasing:po_edit',
    'purchasing:grn_view',
    'purchasing:returns_view',
    'purchasing:returns_create',
  ],
  PURCHASING_MANAGER: [
    'view:purchasing_dashboard',
    'products:view',
    'purchasing:suppliers_view',
    'purchasing:suppliers_manage',
    'purchasing:po_view',
    'purchasing:po_create',
    'purchasing:po_edit',
    'purchasing:po_approve',
    'purchasing:grn_view',
    'purchasing:reports',
    'purchasing:returns_view',
    'purchasing:returns_create',
    'purchasing:payments_view',
    'purchasing:returns_approve',
  ],
};

export function hasPermission(role: UserRole, permission: Permission): boolean {
  const permissions = ROLE_PERMISSIONS[role] || [];
  return permissions.includes(permission);
}

export function canAccessRoute(role: UserRole, path: string): boolean {
  if (role === 'DIRECTOR' || role === 'MANAGER') return true;
  const normalizedPath = path.split('?')[0].replace(/\/+$/, '') || '/';
  if (normalizedPath.toLowerCase() === '/settings/barcode-printer') return role === 'STOCK_KEEPER' || role === 'STOCK_MANAGER';
  if (role === 'SALES_MANAGER' && (normalizedPath.startsWith('/inventory/grn') || normalizedPath.startsWith('/purchasing/grn'))) {
    return false;
  }
  // /my-performance is strictly for Sales Rep, Area Manager, Sales Manager, and Showroom Manager (not Cashier)
  if (normalizedPath.startsWith('/my-performance')) {
    return (
      role === 'SALES_REP' ||
      role === 'AREA_MANAGER' ||
      role === 'SALES_MANAGER' ||
      role === 'SHOWROOM_MANAGER'
    );
  }

  // GRN creation and draft editing require explicit inventory:grn_create permission
  if (
    normalizedPath === '/inventory/grn/new' ||
    normalizedPath === '/purchasing/grn/new' ||
    /^\/inventory\/grn\/[^/]+\/edit(\/|$)/.test(normalizedPath)
  ) {
    return hasPermission(role, 'inventory:grn_create');
  }

  if (
    normalizedPath === '/' ||
    normalizedPath.startsWith('/dashboard') ||
    normalizedPath === '/profile' ||
    normalizedPath.startsWith('/profile/')
  ) {
    return true;
  }
  if (normalizedPath.startsWith('/products')) {
    return hasPermission(role, 'products:view');
  }
  if (normalizedPath.startsWith('/customers/onboarding')) {
    if (role === 'SALES_REP') {
      return false;
    }
    return hasPermission(role, 'customers:view');
  }
  if (normalizedPath.startsWith('/customers')) {
    return hasPermission(role, 'customers:view');
  }
  if (normalizedPath.startsWith('/approvals/audit-logs') || normalizedPath.startsWith('/audit')) {
    return hasAnyRole(role, ROLE_ACCESS.auditLogs);
  }
  if (normalizedPath.startsWith('/approvals/my-approvals') || normalizedPath.startsWith('/my-approvals')) {
    return (
      role === 'SALES_MANAGER' ||
      role === 'FINANCE_MANAGER' ||
      role === 'STOCK_MANAGER' ||
      role === 'PURCHASING_MANAGER' ||
      role === 'PURCHASING_OFFICER' ||
      role === 'AREA_MANAGER'
    );
  }
  if (normalizedPath.startsWith('/approvals/orders')) {
    return (
      role === 'SALES_MANAGER' ||
      role === 'AREA_MANAGER'
    );
  }
  if (normalizedPath.startsWith('/approvals')) {
    return hasAnyRole(role, ROLE_ACCESS.approvalEngine);
  }
  if (normalizedPath.startsWith('/quotations')) {
    return hasPermission(role, 'quotations:view');
  }
  if (normalizedPath.startsWith('/orders')) {
    return hasPermission(role, 'orders:view');
  }
  if (normalizedPath.startsWith('/inventory')) {
    if (normalizedPath === '/inventory/grn/new' || /^\/inventory\/grn\/[^/]+\/edit(\/|$)/.test(normalizedPath)) {
      return hasPermission(role, 'inventory:grn_create');
    }
    if (normalizedPath.startsWith('/inventory/damaged')) {
      return role === 'STOCK_MANAGER';
    }
    return hasPermission(role, 'inventory:view');
  }
  if (normalizedPath.startsWith('/pos')) {
    if (role === 'SALES_MANAGER' && (normalizedPath === '/pos' || normalizedPath === '/pos/manager')) {
      return true;
    }
    return hasPermission(role, 'pos:operate');
  }
  if (normalizedPath.startsWith('/invoices')) {
    return hasPermission(role, 'invoices:view');
  }
  if (normalizedPath.startsWith('/payments')) {
    return (
      hasPermission(role, 'payments:view') ||
      hasPermission(role, 'payments:create') ||
      hasPermission(role, 'payments:approve')
    );
  }
  if (normalizedPath === '/finance/my-approvals') {
    return role === 'FINANCE_OFFICER' || role === 'FINANCE_MANAGER';
  }
  if (normalizedPath === '/finance/collections' || normalizedPath.startsWith('/finance/collections/')) {
    return role === 'FINANCE_OFFICER' || role === 'FINANCE_MANAGER';
  }
  if (normalizedPath === '/finance/commissions' || normalizedPath.startsWith('/finance/commissions/')) {
    return canReviewFinanceCommissions(role);
  }
  if (role === 'FINANCE_OFFICER' && (normalizedPath === '/finance' || normalizedPath.startsWith('/finance/'))) {
    return [
      '/finance', '/finance/dashboard', '/finance/income', '/finance/receipts/new',
      '/finance/income/receipts/new', '/finance/income/new-receipt', '/finance/ar/approvals',
      '/finance/payment-approvals', '/finance/ap/bills', '/finance/suppliers',
    ].includes(normalizedPath);
  }
  if (normalizedPath.startsWith('/finance')) {
    return (
      hasPermission(role, 'finance:expenses') ||
      hasPermission(role, 'finance:petty_cash') ||
      hasPermission(role, 'finance:reports')
    );
  }
  if (normalizedPath === '/warranty/verification' || normalizedPath.startsWith('/warranty/verification/')) {
    return role === 'SALES_REP' || role === 'AREA_MANAGER';
  }
  if (normalizedPath.startsWith('/warranty')) {
    return hasPermission(role, 'warranty:view');
  }
  if (normalizedPath.startsWith('/commissions')) {
    return (
      role === 'SALES_MANAGER' ||
      role === 'FINANCE_MANAGER'
    );
  }
  if (normalizedPath === '/reports' || normalizedPath.startsWith('/reports/')) {
    // Field sales (Area Manager & Sales Rep): only backend-permitted Orders, Customer Payments & Collections reports
    if (role === 'AREA_MANAGER' || role === 'SALES_REP') {
      return FIELD_SALES_REPORT_PATHS.has(normalizedPath);
    }
    // Finance Officer: only backend-permitted Collections & Customer Payments reports (no GL, Sales analytics, Inventory, or Purchasing)
    if (role === 'FINANCE_OFFICER') {
      return FINANCE_OFFICER_REPORT_PATHS.has(normalizedPath);
    }
    // Showroom Manager: showroom sales report and day-end POS report (plus /reports dispatcher redirect)
    if (role === 'SHOWROOM_MANAGER') {
      return SHOWROOM_MANAGER_REPORT_PATHS.has(normalizedPath);
    }
    // Finance Manager: Finance reports + backend-permitted Inventory Valuation, Commission/Collection Targets, Customer Payments & Collections
    if (role === 'FINANCE_MANAGER') {
      return (
        normalizedPath === '/reports' ||
        normalizedPath === '/reports/finance' ||
        normalizedPath.startsWith('/reports/finance/') ||
        FINANCE_MANAGER_CROSS_MODULE_REPORT_PATHS.has(normalizedPath)
      );
    }
    // Purchasing Manager: ONLY purchasing reports (backend @Roles restricts all 10 Purchasing reports to DIRECTOR/MANAGER/PURCHASING_MANAGER)
    if (role === 'PURCHASING_MANAGER') {
      return (
        normalizedPath === '/reports' ||
        normalizedPath === '/reports/purchasing' ||
        normalizedPath.startsWith('/reports/purchasing/')
      );
    }
    // Purchasing Officer: NO report access (backend forbids PURCHASING_OFFICER on all 10 Purchasing reports)
    if (role === 'PURCHASING_OFFICER') {
      return false;
    }
    // Sales Manager: ONLY sales reports (including POS day-end & showroom sales)
    if (role === 'SALES_MANAGER') {
      return (
        normalizedPath === '/reports' ||
        normalizedPath === '/reports/sales' ||
        normalizedPath.startsWith('/reports/sales/')
      );
    }
    // Stock Manager: ONLY inventory reports
    if (role === 'STOCK_MANAGER') {
      return (
        normalizedPath === '/reports' ||
        normalizedPath === '/reports/inventory' ||
        normalizedPath.startsWith('/reports/inventory/')
      );
    }
    // Strict default deny for all other non-executive roles (STOCK_KEEPER, CASHIER, SHOWROOM_CASHIER)
    return false;
  }
  if (normalizedPath.startsWith('/teams') || normalizedPath.startsWith('/users')) {
    return false;
  }
  if (normalizedPath.startsWith('/areas')) {
    return role === 'SALES_MANAGER';
  }
  if (normalizedPath.startsWith('/settings')) {
    return false;
  }
  if (normalizedPath.startsWith('/purchasing')) {
    if (role === 'PURCHASING_OFFICER' || role === 'PURCHASING_MANAGER') {
      if (normalizedPath === '/purchasing' || normalizedPath.startsWith('/purchasing/dashboard')) {
        return hasPermission(role, 'view:purchasing_dashboard');
      }
      if (normalizedPath.startsWith('/purchasing/suppliers')) {
        return hasPermission(role, 'purchasing:suppliers_view');
      }
      if (normalizedPath.startsWith('/purchasing/approvals') || /^\/purchasing\/orders\/[^/]+\/approval(\/|$)/.test(normalizedPath)) {
        return hasPermission(role, 'purchasing:po_approve');
      }
      if (normalizedPath.startsWith('/purchasing/orders')) {
        return hasPermission(role, 'purchasing:po_view');
      }
      if (normalizedPath.startsWith('/purchasing/grn')) {
        return hasPermission(role, 'purchasing:grn_view');
      }
      if (normalizedPath.startsWith('/purchasing/reports')) {
        return hasPermission(role, 'purchasing:reports');
      }
      if (normalizedPath.startsWith('/purchasing/payments')) {
        return hasPermission(role, 'purchasing:payments_view');
      }
      if (normalizedPath.startsWith('/purchasing/returns')) {
        return true;
      }
      return true;
    }
    return false;
  }

  // Strict default deny for unrecognized routes
  return false;
}
