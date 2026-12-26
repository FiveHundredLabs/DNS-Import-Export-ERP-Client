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
    'finance:reports',
    'finance:cashbook_view',
    'finance:voucher_create',
    'reports:all',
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
    'purchasing:reports',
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
  if (path.toLowerCase().replace(/\/+$/, '') === '/settings/barcode-printer') return role === 'STOCK_KEEPER' || role === 'STOCK_MANAGER';
  if (role === 'SALES_MANAGER' && (path.startsWith('/inventory/grn') || path.startsWith('/purchasing/grn'))) {
    return false;
  }
  // /my-performance is strictly for Sales Rep, Area Manager, Sales Manager, and Showroom Manager (not Cashier)
  if (path.startsWith('/my-performance')) {
    return (
      role === 'SALES_REP' ||
      role === 'AREA_MANAGER' ||
      role === 'SALES_MANAGER' ||
      role === 'SHOWROOM_MANAGER'
    );
  }

  // GRN creation and draft editing require explicit inventory:grn_create permission (Director is read-only for GRNs)
  if (path === '/inventory/grn/new' || path === '/purchasing/grn/new' || /^\/inventory\/grn\/[^/]+\/edit(\/|$)/.test(path)) {
    return hasPermission(role, 'inventory:grn_create');
  }

  if (
    path === '/' ||
    path.startsWith('/dashboard') ||
    path === '/profile' ||
    path.startsWith('/profile')
  ) {
    return true;
  }
  if (path.startsWith('/products')) {
    return hasPermission(role, 'products:view');
  }
  if (path.startsWith('/customers/onboarding')) {
    if (role === 'SALES_REP') {
      return false;
    }
    return hasPermission(role, 'customers:view');
  }
  if (path.startsWith('/customers')) {
    return hasPermission(role, 'customers:view');
  }
  if (path.startsWith('/approvals/audit-logs') || path.startsWith('/audit')) {
    return hasAnyRole(role, ROLE_ACCESS.auditLogs);
  }
  if (path.startsWith('/approvals/my-approvals') || path.startsWith('/my-approvals')) {
    return (
      role === 'SALES_MANAGER' ||
      role === 'FINANCE_MANAGER' ||
      role === 'STOCK_MANAGER' ||
      role === 'PURCHASING_MANAGER' ||
      role === 'PURCHASING_OFFICER' ||
      role === 'AREA_MANAGER'
    );
  }
  if (path.startsWith('/approvals/orders')) {
    return (
      role === 'SALES_MANAGER' ||
      role === 'AREA_MANAGER'
    );
  }
  if (path.startsWith('/approvals')) {
    return hasAnyRole(role, ROLE_ACCESS.approvalEngine);
  }
  if (path.startsWith('/quotations')) {
    return hasPermission(role, 'quotations:view');
  }
  if (path.startsWith('/orders')) {
    return hasPermission(role, 'orders:view');
  }
  if (path.startsWith('/inventory')) {
    if (path === '/inventory/grn/new' || /^\/inventory\/grn\/[^/]+\/edit(\/|$)/.test(path)) {
      return hasPermission(role, 'inventory:grn_create');
    }
    if (path.startsWith('/inventory/damaged')) {
      return role === 'STOCK_MANAGER';
    }
    return hasPermission(role, 'inventory:view');
  }
  if (path.startsWith('/pos')) {
    if (role === 'SALES_MANAGER' && (path === '/pos' || path === '/pos/manager' || path.startsWith('/pos?'))) {
      return true;
    }
    return hasPermission(role, 'pos:operate');
  }
  if (path.startsWith('/invoices')) {
    return hasPermission(role, 'invoices:view');
  }
  if (path.startsWith('/payments')) {
    return (
      hasPermission(role, 'payments:view') ||
      hasPermission(role, 'payments:create') ||
      hasPermission(role, 'payments:approve')
    );
  }
  if (path === '/finance/my-approvals') {
    return role === 'FINANCE_OFFICER' || role === 'FINANCE_MANAGER';
  }
  if (path === '/finance/collections' || path.startsWith('/finance/collections/')) {
    return role === 'FINANCE_OFFICER' || role === 'FINANCE_MANAGER';
  }
  if (path === '/finance/commissions' || path.startsWith('/finance/commissions/')) {
    return canReviewFinanceCommissions(role);
  }
  if (role === 'FINANCE_OFFICER' && (path === '/finance' || path.startsWith('/finance/'))) {
    return [
      '/finance', '/finance/dashboard', '/finance/income', '/finance/receipts/new',
      '/finance/income/receipts/new', '/finance/income/new-receipt', '/finance/ar/approvals',
      '/finance/payment-approvals', '/finance/ap/bills', '/finance/suppliers',
    ].includes(path);
  }
  if (path.startsWith('/finance')) {
    return (
      hasPermission(role, 'finance:expenses') ||
      hasPermission(role, 'finance:petty_cash') ||
      hasPermission(role, 'finance:reports')
    );
  }
  if (path === '/warranty/verification' || path.startsWith('/warranty/verification/')) {
    return role === 'SALES_REP' || role === 'AREA_MANAGER';
  }
  if (path.startsWith('/warranty')) {
    return hasPermission(role, 'warranty:view');
  }
  if (path.startsWith('/commissions')) {
    return (
      role === 'SALES_MANAGER' ||
      role === 'FINANCE_MANAGER'
    );
  }
  if (path === '/reports/sales/pos-day-end') {
    return ['DIRECTOR', 'MANAGER', 'SALES_MANAGER', 'SHOWROOM_MANAGER'].includes(role);
  }
  // Sales Collection Tracking Report is accessible to Sales Reps, Area Managers, Sales Managers, Managers, Directors, Finance Officers & Finance Managers
  if (path === '/reports/sales/collections') {
    return [
      'SALES_REP',
      'AREA_MANAGER',
      'SALES_MANAGER',
      'MANAGER',
      'DIRECTOR',
      'FINANCE_OFFICER',
      'FINANCE_MANAGER',
    ].includes(role);
  }
  if (path.startsWith('/reports')) {
    // Area Manager: NO access to reports
    if (role === 'AREA_MANAGER') {
      return false;
    }
    // Showroom Manager: ONLY the showroom sales report and day-end POS report
    if (role === 'SHOWROOM_MANAGER') {
      return path === '/reports/sales/showroom' || path === '/reports/sales/pos-day-end';
    }
    // Finance Manager: ONLY finance reports
    if (role === 'FINANCE_MANAGER') {
      return path === '/reports' || path.startsWith('/reports/finance');
    }
    // Purchasing Manager: ONLY purchasing reports
    if (role === 'PURCHASING_MANAGER') {
      return path === '/reports' || path.startsWith('/reports/purchasing');
    }
    // Sales Manager: ONLY sales reports
    if (role === 'SALES_MANAGER') {
      return path === '/reports' || path.startsWith('/reports/sales');
    }
    // Stock Manager: ONLY inventory reports
    if (role === 'STOCK_MANAGER') {
      return path === '/reports' || path.startsWith('/reports/inventory');
    }
    // Other roles with reports:all permission
    return hasPermission(role, 'reports:all');
  }
  if (path.startsWith('/teams') || path.startsWith('/users')) {
    return false;
  }
  if (path.startsWith('/areas')) {
    return role === 'SALES_MANAGER';
  }
  if (path.startsWith('/settings')) {
    return false;
  }
  if (path.startsWith('/purchasing')) {
    if (role === 'PURCHASING_OFFICER' || role === 'PURCHASING_MANAGER') {
      if (path === '/purchasing' || path.startsWith('/purchasing/dashboard')) {
        return hasPermission(role, 'view:purchasing_dashboard');
      }
      if (path.startsWith('/purchasing/suppliers')) {
        return hasPermission(role, 'purchasing:suppliers_view');
      }
      if (path.startsWith('/purchasing/approvals') || /^\/purchasing\/orders\/[^/]+\/approval(\/|$)/.test(path)) {
        return hasPermission(role, 'purchasing:po_approve');
      }
      if (path.startsWith('/purchasing/orders')) {
        return hasPermission(role, 'purchasing:po_view');
      }
      if (path.startsWith('/purchasing/grn')) {
        return hasPermission(role, 'purchasing:grn_view');
      }
      if (path.startsWith('/purchasing/reports')) {
        return hasPermission(role, 'purchasing:reports');
      }
      if (path.startsWith('/purchasing/payments')) {
        return hasPermission(role, 'purchasing:payments_view');
      }
      if (path.startsWith('/purchasing/returns')) {
        return true;
      }
      return true;
    }
    return false;
  }

  // Strict default deny for unrecognized routes
  return false;
}
