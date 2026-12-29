import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import {
  getAuthorizedGlobalShortcuts,
  useGlobalErpShortcuts,
} from '../hooks/useGlobalErpShortcuts';
import { GlobalShortcutsHeaderButton } from '../components/common/ShortcutHints';
import { Button } from '../components/ui/button';
import { usePageShortcuts, type ShortcutItem } from '../hooks/useKeyboardShortcuts';
import { ROLE_PERMISSIONS } from '../rules/permissions';
import type { Permission, UserRole } from '../types/auth';

const mockNavigate = vi.fn();
let mockRole: UserRole = 'DIRECTOR';

vi.mock('react-router-dom', async () => {
  const actual = await vi.importActual<typeof import('react-router-dom')>('react-router-dom');
  return { ...actual, useNavigate: () => mockNavigate };
});

vi.mock('../hooks/useAuth', () => ({
  useAuth: () => ({
    role: mockRole,
    isAuthenticated: true,
    hasPermission: (perm: Permission) => ROLE_PERMISSIONS[mockRole]?.includes(perm) ?? false,
  }),
}));

const SAMPLE_PAGE_SHORTCUTS: ShortcutItem[] = [
  { keys: ['Alt', 'A'], description: 'Open New Supplier dialog' },
  { keys: ['Ctrl', 'Enter'], description: 'Submit supplier form when dialog is open' },
];

function GlobalShortcutHarness({
  withPageShortcuts = false,
}: {
  withPageShortcuts?: boolean;
}) {
  useGlobalErpShortcuts();
  usePageShortcuts(SAMPLE_PAGE_SHORTCUTS, 'Suppliers', withPageShortcuts);
  return (
    <div>
      <GlobalShortcutsHeaderButton />
      <main>
        <input aria-label="Search items" placeholder="Search orders..." />
        <Button type="button" shortcut={['Alt', 'A']} shortcutLabel="New supplier">
          New supplier
        </Button>
        <button type="button" onClick={vi.fn()}>
          Refresh
        </button>
      </main>
    </div>
  );
}

describe('Global ERP Keyboard Shortcuts & RBAC', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockRole = 'DIRECTOR';
  });

  it('filters global shortcuts strictly by role permissions', () => {
    const repShortcuts = getAuthorizedGlobalShortcuts(
      'SALES_REP',
      (p) => ROLE_PERMISSIONS.SALES_REP.includes(p),
    );
    const repIds = repShortcuts.map((s) => s.id);
    expect(repIds).toContain('quick-new-order');
    expect(repIds).toContain('quick-new-quotation');
    expect(repIds).not.toContain('quick-new-customer');
    expect(repIds).not.toContain('quick-new-po');
    expect(repIds).not.toContain('quick-new-grn');
    expect(repIds).not.toContain('quick-new-product');
    expect(repIds).not.toContain('quick-new-supplier');
    expect(repIds).not.toContain('nav-finance');

    const areaManagerShortcuts = getAuthorizedGlobalShortcuts(
      'AREA_MANAGER',
      (p) => ROLE_PERMISSIONS.AREA_MANAGER.includes(p),
    );
    expect(areaManagerShortcuts.map((s) => s.id)).toContain('quick-new-customer');

    const keeperShortcuts = getAuthorizedGlobalShortcuts(
      'STOCK_KEEPER',
      (p) => ROLE_PERMISSIONS.STOCK_KEEPER.includes(p),
    );
    const keeperIds = keeperShortcuts.map((s) => s.id);
    expect(keeperIds).toContain('quick-new-grn');
    expect(keeperIds).toContain('quick-new-dn');
    expect(keeperIds).toContain('nav-inventory');
    expect(keeperIds).toContain('nav-delivery-notes');
    expect(keeperIds).not.toContain('quick-new-order');
    expect(keeperIds).not.toContain('quick-new-invoice');
    expect(keeperIds).not.toContain('nav-finance');

    const financeShortcuts = getAuthorizedGlobalShortcuts(
      'FINANCE_OFFICER',
      (p) => ROLE_PERMISSIONS.FINANCE_OFFICER.includes(p),
    );
    const financeIds = financeShortcuts.map((s) => s.id);
    expect(financeIds).toContain('quick-new-invoice');
    expect(financeIds).toContain('quick-new-receipt');
    expect(financeIds).toContain('nav-finance');
    expect(financeIds).not.toContain('quick-new-grn');
    expect(financeIds).not.toContain('quick-new-po');
  });

  it('triggers Alt+Shift+<Key> Quick-Create only when authorized', () => {
    mockRole = 'SALES_REP';
    render(
      <MemoryRouter initialEntries={['/']}>
        <GlobalShortcutHarness />
      </MemoryRouter>,
    );

    // Authorized for SALES_REP
    fireEvent.keyDown(document.body, { key: 'O', altKey: true, shiftKey: true });
    expect(mockNavigate).toHaveBeenCalledWith('/orders/new');

    mockNavigate.mockClear();
    // Unauthorized for SALES_REP (PO creation) -> must do nothing
    fireEvent.keyDown(document.body, { key: 'P', altKey: true, shiftKey: true });
    expect(mockNavigate).not.toHaveBeenCalled();
  });

  it('allows DIRECTOR to trigger Alt+Shift+G for New GRN Intake', () => {
    mockRole = 'DIRECTOR';
    render(
      <MemoryRouter initialEntries={['/']}>
        <GlobalShortcutHarness />
      </MemoryRouter>,
    );

    fireEvent.keyDown(document.body, { key: 'G', altKey: true, shiftKey: true });
    expect(mockNavigate).toHaveBeenCalledWith('/inventory/grn/new');
  });

  it('supports G then <Key> navigation chords outside inputs and ignores them inside inputs', () => {
    mockRole = 'STOCK_MANAGER';
    render(
      <MemoryRouter initialEntries={['/']}>
        <GlobalShortcutHarness />
      </MemoryRouter>,
    );

    // Inside input: G then I must NOT navigate
    const input = screen.getByLabelText('Search items');
    fireEvent.keyDown(input, { key: 'g' });
    fireEvent.keyDown(input, { key: 'i' });
    expect(mockNavigate).not.toHaveBeenCalled();

    // Outside input: G then I -> Inventory Hub
    fireEvent.keyDown(document.body, { key: 'g' });
    fireEvent.keyDown(document.body, { key: 'i' });
    expect(mockNavigate).toHaveBeenCalledWith('/inventory');

    // G then D -> Delivery Notes
    fireEvent.keyDown(document.body, { key: 'g' });
    fireEvent.keyDown(document.body, { key: 'd' });
    expect(mockNavigate).toHaveBeenCalledWith('/inventory/delivery-notes');
  });

  it('does not register global shortcuts on Standalone POS (/pos)', () => {
    mockRole = 'CASHIER';
    render(
      <MemoryRouter initialEntries={['/pos']}>
        <GlobalShortcutHarness />
      </MemoryRouter>,
    );

    fireEvent.keyDown(document.body, { key: 'g' });
    fireEvent.keyDown(document.body, { key: 'h' });
    expect(mockNavigate).not.toHaveBeenCalled();
  });

  it('opens the role-filtered Shortcuts Help modal on Alt+/ and clicking the ? icon, organized by module with active page shortcuts', async () => {
    mockRole = 'PURCHASING_OFFICER';
    render(
      <MemoryRouter initialEntries={['/']}>
        <GlobalShortcutHarness withPageShortcuts />
      </MemoryRouter>,
    );

    // Click the centralized "?" help icon
    const helpBtn = screen.getByRole('button', { name: 'Keyboard shortcuts' });
    fireEvent.click(helpBtn);

    expect(await screen.findByText('ERP Keyboard Shortcuts')).toBeTruthy();
    expect(screen.getByText('Current Page — Suppliers')).toBeTruthy();
    expect(screen.getByText('Open New Supplier dialog')).toBeTruthy();
    expect(screen.getByText('Procurement & Suppliers')).toBeTruthy();
    expect(screen.getByText('Create new Purchase Order')).toBeTruthy();
    expect(screen.queryByText('Create new Sales Order')).toBeNull();

    // Filter shortcuts inside the modal
    const filterInput = screen.getByLabelText('Filter keyboard shortcuts');
    fireEvent.change(filterInput, { target: { value: 'Purchase Order' } });
    expect(screen.getByText('Create new Purchase Order')).toBeTruthy();
    expect(screen.queryByText('Open Global Search')).toBeNull();

    // Toggle closed via Alt+/
    fireEvent.keyDown(document.body, { key: '/', altKey: true });
    expect(screen.queryByText('ERP Keyboard Shortcuts')).toBeNull();
  });

  it('keeps buttons free of inline shortcut badges and displays the shortcut in a hover tooltip', () => {
    mockRole = 'DIRECTOR';
    render(
      <MemoryRouter initialEntries={['/']}>
        <GlobalShortcutHarness />
      </MemoryRouter>,
    );

    const supplierBtn = screen.getByRole('button', { name: 'New supplier' });
    // No inline <kbd> inside button text
    expect(supplierBtn.querySelector('kbd')).toBeNull();
    expect(supplierBtn.textContent).toBe('New supplier');
    expect(supplierBtn.getAttribute('aria-keyshortcuts')).toBe('Alt+A');

    // No tooltip rendered until hovered
    expect(screen.queryByRole('tooltip')).toBeNull();

    // Hover shows tooltip with shortcut keys
    fireEvent.mouseEnter(supplierBtn);
    const tooltip = screen.getByRole('tooltip');
    expect(tooltip.textContent).toContain('New supplier');
    expect(tooltip.textContent).toContain('A');

    // Mouse leave removes tooltip from DOM
    fireEvent.mouseLeave(supplierBtn);
    expect(screen.queryByRole('tooltip')).toBeNull();
  });

  it('does not trigger global quick-create shortcuts while typing in an input field', () => {
    mockRole = 'DIRECTOR';
    render(
      <MemoryRouter initialEntries={['/']}>
        <GlobalShortcutHarness />
      </MemoryRouter>,
    );

    const input = screen.getByLabelText('Search items');
    fireEvent.keyDown(input, { key: 'O', altKey: true, shiftKey: true });
    fireEvent.keyDown(input, { key: '?' });
    expect(mockNavigate).not.toHaveBeenCalled();
    expect(screen.queryByText('ERP Keyboard Shortcuts')).toBeNull();
  });
});
