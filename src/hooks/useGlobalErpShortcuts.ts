import { useEffect, useMemo, useRef } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from './useAuth';
import { useKeyboardShortcuts, type ShortcutItem } from './useKeyboardShortcuts';
import { canAccessRoute } from '../rules/permissions';
import type { Permission, UserRole } from '../types/auth';

export interface GlobalShortcutDefinition extends ShortcutItem {
  id: string;
  kind: 'quick-create' | 'navigate' | 'utility';
  path?: string;
  key?: string;
  alt?: boolean;
  shift?: boolean;
  ctrlOrMeta?: boolean;
  chordKey?: string;
}

function isEditableElement(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  return (
    tag === 'INPUT' ||
    tag === 'TEXTAREA' ||
    tag === 'SELECT' ||
    target.isContentEditable
  );
}

function resolveApprovalsPath(role: UserRole): string | null {
  if (role === 'FINANCE_MANAGER' || role === 'FINANCE_OFFICER') {
    return canAccessRoute(role, '/finance/my-approvals') ? '/finance/my-approvals' : null;
  }
  if (canAccessRoute(role, '/approvals/my-approvals')) {
    return '/approvals/my-approvals';
  }
  if (canAccessRoute(role, '/inventory/approvals')) {
    return '/inventory/approvals';
  }
  return null;
}

function resolveReportsPath(role: UserRole): string | null {
  if (role === 'DIRECTOR' || role === 'MANAGER') {
    return canAccessRoute(role, '/reports/sales') ? '/reports/sales' : null;
  }
  if (role === 'FINANCE_MANAGER') {
    return canAccessRoute(role, '/reports/finance') ? '/reports/finance' : null;
  }
  if (role === 'PURCHASING_MANAGER') {
    return canAccessRoute(role, '/reports/purchasing') ? '/reports/purchasing' : null;
  }
  if (role === 'STOCK_MANAGER') {
    return canAccessRoute(role, '/reports/inventory') ? '/reports/inventory' : null;
  }
  if (role === 'SALES_MANAGER') {
    return canAccessRoute(role, '/reports/sales') ? '/reports/sales' : null;
  }
  if (role === 'SHOWROOM_MANAGER') {
    return canAccessRoute(role, '/reports/sales/pos-day-end') ? '/reports/sales/pos-day-end' : null;
  }
  if (role === 'AREA_MANAGER' || role === 'SALES_REP' || role === 'FINANCE_OFFICER') {
    return canAccessRoute(role, '/reports/sales/collections') ? '/reports/sales/collections' : null;
  }
  return canAccessRoute(role, '/reports') ? '/reports' : null;
}

function resolveReceiptPath(role: UserRole): string | null {
  if (['FINANCE_MANAGER', 'FINANCE_OFFICER', 'DIRECTOR', 'MANAGER'].includes(role)) {
    return canAccessRoute(role, '/finance/receipts/new') ? '/finance/receipts/new' : null;
  }
  return canAccessRoute(role, '/payments/collect') ? '/payments/collect' : null;
}

function resolveFinancePath(role: UserRole): string | null {
  if (role === 'DIRECTOR' || role === 'MANAGER') {
    return canAccessRoute(role, '/finance/income') ? '/finance/income' : null;
  }
  return canAccessRoute(role, '/finance') ? '/finance' : null;
}

export function getAuthorizedGlobalShortcuts(
  role: UserRole | null | undefined,
  hasPermission: (perm: Permission) => boolean,
): GlobalShortcutDefinition[] {
  if (!role) return [];

  const list: GlobalShortcutDefinition[] = [];

  // ── Quick-Create Shortcuts (Alt + Shift + <Key>) ──────────────────────────
  if (hasPermission('orders:create') && canAccessRoute(role, '/orders/new')) {
    list.push({
      id: 'quick-new-order',
      kind: 'quick-create',
      category: 'Quick Create',
      keys: ['Alt', 'Shift', 'O'],
      key: 'o',
      alt: true,
      shift: true,
      path: '/orders/new',
      description: 'Create new Sales Order',
    });
  }

  if (hasPermission('quotations:create') && canAccessRoute(role, '/quotations/new')) {
    list.push({
      id: 'quick-new-quotation',
      kind: 'quick-create',
      category: 'Quick Create',
      keys: ['Alt', 'Shift', 'Q'],
      key: 'q',
      alt: true,
      shift: true,
      path: '/quotations/new',
      description: 'Create new Quotation',
    });
  }

  if (
    ['DIRECTOR', 'MANAGER', 'SALES_MANAGER', 'FINANCE_MANAGER', 'FINANCE_OFFICER'].includes(role) &&
    canAccessRoute(role, '/invoices/new')
  ) {
    list.push({
      id: 'quick-new-invoice',
      kind: 'quick-create',
      category: 'Quick Create',
      keys: ['Alt', 'Shift', 'I'],
      key: 'i',
      alt: true,
      shift: true,
      path: '/invoices/new',
      description: 'Create new Draft Invoice',
    });
  }

  if (
    ['PURCHASING_OFFICER', 'PURCHASING_MANAGER', 'MANAGER', 'DIRECTOR'].includes(role) &&
    canAccessRoute(role, '/purchasing/orders/new')
  ) {
    list.push({
      id: 'quick-new-po',
      kind: 'quick-create',
      category: 'Quick Create',
      keys: ['Alt', 'Shift', 'P'],
      key: 'p',
      alt: true,
      shift: true,
      path: '/purchasing/orders/new',
      description: 'Create new Purchase Order',
    });
  }

  if (hasPermission('inventory:grn_create') && canAccessRoute(role, '/inventory/grn/new')) {
    list.push({
      id: 'quick-new-grn',
      kind: 'quick-create',
      category: 'Quick Create',
      keys: ['Alt', 'Shift', 'G'],
      key: 'g',
      alt: true,
      shift: true,
      path: '/inventory/grn/new',
      description: 'Create new GRN',
    });
  }

  if (
    ['STOCK_KEEPER', 'STOCK_MANAGER', 'MANAGER', 'DIRECTOR'].includes(role) &&
    canAccessRoute(role, '/inventory/delivery-notes/new')
  ) {
    list.push({
      id: 'quick-new-dn',
      kind: 'quick-create',
      category: 'Quick Create',
      keys: ['Alt', 'Shift', 'D'],
      key: 'd',
      alt: true,
      shift: true,
      path: '/inventory/delivery-notes/new',
      description: 'Create new Delivery Note',
    });
  }

  if (hasPermission('customers:create') && canAccessRoute(role, '/customers/onboarding')) {
    list.push({
      id: 'quick-new-customer',
      kind: 'quick-create',
      category: 'Quick Create',
      keys: ['Alt', 'Shift', 'C'],
      key: 'c',
      alt: true,
      shift: true,
      path: '/customers/onboarding',
      description: 'Create new Customer',
    });
  }

  if (
    hasPermission('purchasing:suppliers_manage') &&
    canAccessRoute(role, '/purchasing/suppliers')
  ) {
    list.push({
      id: 'quick-new-supplier',
      kind: 'quick-create',
      category: 'Quick Create',
      keys: ['Alt', 'Shift', 'S'],
      key: 's',
      alt: true,
      shift: true,
      path: '/purchasing/suppliers?action=new',
      description: 'Create new Supplier',
    });
  }

  if (
    (role === 'DIRECTOR' || role === 'MANAGER') &&
    hasPermission('products:create') &&
    canAccessRoute(role, '/products')
  ) {
    list.push({
      id: 'quick-new-product',
      kind: 'quick-create',
      category: 'Quick Create',
      keys: ['Alt', 'Shift', 'M'],
      key: 'm',
      alt: true,
      shift: true,
      path: '/products?action=new',
      description: 'Create new Product',
    });
  }

  const receiptPath = resolveReceiptPath(role);
  if (receiptPath) {
    list.push({
      id: 'quick-new-receipt',
      kind: 'quick-create',
      category: 'Quick Create',
      keys: ['Alt', 'Shift', 'R'],
      key: 'r',
      alt: true,
      shift: true,
      path: receiptPath,
      description: 'Record Payment / Receipt',
    });
  }

  // ── Navigation Chords (G then <Key>, outside inputs) ──────────────────────
  const navCandidates: Array<{
    id: string;
    chordKey: string;
    path: string | null;
    description: string;
  }> = [
    { id: 'nav-home', chordKey: 'h', path: '/', description: 'Go to Dashboard' },
    { id: 'nav-inventory', chordKey: 'i', path: '/inventory', description: 'Go to Inventory Hub' },
    {
      id: 'nav-delivery-notes',
      chordKey: 'd',
      path: '/inventory/delivery-notes',
      description: 'Go to Delivery Notes',
    },
    { id: 'nav-grn', chordKey: 'g', path: '/inventory/grn', description: 'Go to GRN Registry' },
    { id: 'nav-orders', chordKey: 'o', path: '/orders', description: 'Go to Sales Orders' },
    { id: 'nav-quotations', chordKey: 'q', path: '/quotations', description: 'Go to Quotations' },
    { id: 'nav-invoices', chordKey: 'v', path: '/invoices', description: 'Go to Invoices' },
    {
      id: 'nav-po',
      chordKey: 'p',
      path: '/purchasing/orders',
      description: 'Go to Purchase Orders',
    },
    { id: 'nav-customers', chordKey: 'c', path: '/customers', description: 'Go to Customer Master' },
    {
      id: 'nav-suppliers',
      chordKey: 's',
      path: '/purchasing/suppliers',
      description: 'Go to Supplier Management',
    },
    { id: 'nav-products', chordKey: 'm', path: '/products', description: 'Go to Product Master' },
    {
      id: 'nav-approvals',
      chordKey: 'a',
      path: resolveApprovalsPath(role),
      description: 'Go to My Approvals',
    },
    {
      id: 'nav-finance',
      chordKey: 'f',
      path: resolveFinancePath(role),
      description: 'Go to Finance',
    },
    {
      id: 'nav-journal',
      chordKey: 'j',
      path: '/finance/journal/new',
      description: 'Go to Journal Entry Voucher',
    },
    {
      id: 'nav-cashbook',
      chordKey: 'b',
      path: '/finance/cash-book',
      description: 'Go to Cash Book & Vouchers',
    },
    {
      id: 'nav-expense',
      chordKey: 'e',
      path: '/finance/expense',
      description: 'Go to Expenses & Payables',
    },
    {
      id: 'nav-reports',
      chordKey: 'r',
      path: resolveReportsPath(role),
      description: 'Go to Reports',
    },
  ];

  for (const item of navCandidates) {
    if (!item.path) continue;
    const basePath = item.path.split('?')[0];
    if (!canAccessRoute(role, basePath)) continue;
    list.push({
      id: item.id,
      kind: 'navigate',
      category: 'Navigation (G then Key)',
      keys: ['G', 'then', item.chordKey.toUpperCase()],
      chordKey: item.chordKey,
      path: item.path,
      description: item.description,
    });
  }

  // ── Global Utilities ──────────────────────────────────────────────────────
  list.push(
    {
      id: 'util-global-search',
      kind: 'utility',
      category: 'Utilities',
      keys: ['Ctrl', 'K'],
      description: 'Open Global Search',
    },
    {
      id: 'util-focus-search',
      kind: 'utility',
      category: 'Utilities',
      keys: ['/'],
      description: 'Focus page search or filter box',
    },
    {
      id: 'util-refresh-page',
      kind: 'utility',
      category: 'Utilities',
      keys: ['Alt', 'R'],
      description: 'Refresh current list or view',
    },
  );

  return list;
}

export function useGlobalErpShortcuts() {
  const navigate = useNavigate();
  const location = useLocation();
  const { role, hasPermission, isAuthenticated } = useAuth();
  const gPrefixArmedRef = useRef<number | null>(null);

  // Standalone POS must remain completely untouched
  const isStandalonePos = location.pathname.startsWith('/pos');
  const enabled = Boolean(isAuthenticated && role && !isStandalonePos);

  const authorizedShortcuts = useMemo(
    () => (enabled ? getAuthorizedGlobalShortcuts(role, hasPermission) : []),
    [enabled, role, hasPermission],
  );

  const quickCreateBindings = useMemo(
    () =>
      authorizedShortcuts
        .filter((s) => s.kind === 'quick-create' && s.key && s.path)
        .map((s) => ({
          key: s.key!,
          alt: Boolean(s.alt),
          shift: Boolean(s.shift),
          ctrlOrMeta: Boolean(s.ctrlOrMeta),
          allowInInput: true,
          handler: () => {
            gPrefixArmedRef.current = null;
            navigate(s.path!);
          },
        })),
    [authorizedShortcuts, navigate],
  );

  useKeyboardShortcuts(
    [
      ...quickCreateBindings,
      {
        key: 'r',
        alt: true,
        allowInInput: true,
        handler: () => {
          const refreshBtn = Array.from(
            document.querySelectorAll<HTMLButtonElement>('main button'),
          ).find(
            (btn) =>
              !btn.disabled &&
              (/^\s*refresh\s*$/i.test(btn.textContent || '') ||
                /refresh/i.test(btn.getAttribute('aria-label') || '')),
          );
          refreshBtn?.click();
        },
      },
      {
        key: '/',
        allowInInput: false,
        handler: () => {
          if (document.querySelector('[role="dialog"], [role="alertdialog"]')) return;
          const searchInput = document.querySelector<HTMLInputElement>(
            'main input[type="search"], main input[placeholder*="Search" i]',
          );
          if (searchInput && !searchInput.disabled) {
            searchInput.focus();
            searchInput.select();
          }
        },
      },
    ],
    enabled,
  );

  // Two-key navigation chord: G then <Key> (outside editable inputs)
  useEffect(() => {
    if (!enabled) return;

    const chordMap = new Map<string, string>();
    for (const item of authorizedShortcuts) {
      if (item.kind === 'navigate' && item.chordKey && item.path) {
        chordMap.set(item.chordKey.toLowerCase(), item.path);
      }
    }
    if (chordMap.size === 0) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.repeat || event.isComposing) return;
      if (event.ctrlKey || event.metaKey || event.altKey) {
        gPrefixArmedRef.current = null;
        return;
      }
      if (isEditableElement(event.target)) {
        gPrefixArmedRef.current = null;
        return;
      }
      if (document.querySelector('[role="dialog"], [role="alertdialog"]')) {
        gPrefixArmedRef.current = null;
        return;
      }

      const key = event.key.toLowerCase();
      const now = Date.now();

      if (gPrefixArmedRef.current && now - gPrefixArmedRef.current <= 1000) {
        const destination = chordMap.get(key);
        gPrefixArmedRef.current = null;
        if (destination) {
          event.preventDefault();
          navigate(destination);
          return;
        }
      }

      if (key === 'g' && !event.shiftKey) {
        gPrefixArmedRef.current = now;
      } else {
        gPrefixArmedRef.current = null;
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [enabled, authorizedShortcuts, navigate]);

  return authorizedShortcuts;
}
