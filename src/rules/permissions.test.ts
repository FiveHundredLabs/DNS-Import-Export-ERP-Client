import { describe, expect, it } from 'vitest';
import { canAccessRoute, hasPermission } from './permissions';

describe('executive route access', () => {
  const executiveRoutes = [
    '/finance',
    '/finance/ap/bills',
    '/finance/ar/pdc-vault',
    '/finance/reconciliation',
    '/finance/reports/general-ledger',
    '/inventory/grn/new',
    '/inventory/grn/example/edit',
    '/payments/collect',
    '/settings/barcode-printer',
    '/reports/inventory',
  ];

  it.each(['DIRECTOR', 'MANAGER'] as const)(
    '%s can navigate to all approved executive sections',
    (role) => {
      for (const path of executiveRoutes) {
        expect(canAccessRoute(role, path), `${role} should access ${path}`).toBe(true);
      }
    },
  );

  it('keeps the Sales Manager GRN route restriction intact', () => {
    expect(canAccessRoute('SALES_MANAGER', '/inventory/grn')).toBe(false);
    expect(canAccessRoute('SALES_MANAGER', '/purchasing/grn')).toBe(false);
  });

  it('limits printer configuration to the approved executive and stock roles', () => {
    for (const role of ['DIRECTOR', 'MANAGER'] as const) {
      expect(canAccessRoute(role, '/settings/barcode-printer')).toBe(true);
    }
    for (const role of ['STOCK_KEEPER', 'STOCK_MANAGER'] as const) {
      expect(canAccessRoute(role, '/settings/barcode-printer')).toBe(true);
    }
    expect(canAccessRoute('SALES_MANAGER', '/settings/barcode-printer')).toBe(false);
  });
});

describe('executive payment collection permissions', () => {
  it.each(['DIRECTOR', 'MANAGER'] as const)(
    '%s can record and approve customer collections',
    (role) => {
      expect(hasPermission(role, 'payments:view')).toBe(true);
      expect(hasPermission(role, 'payments:create')).toBe(true);
      expect(hasPermission(role, 'payments:approve')).toBe(true);
    },
  );

  it('does not grant collection approval to Sales Representatives', () => {
    expect(hasPermission('SALES_REP', 'payments:create')).toBe(true);
    expect(hasPermission('SALES_REP', 'payments:approve')).toBe(false);
  });
});
