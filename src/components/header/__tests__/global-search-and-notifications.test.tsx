import { describe, expect, it, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import {
  GlobalSearchBar,
  getSearchPlaceholderForRole,
  resolveSupplierRouteForRole,
} from '../GlobalSearchBar';
import { NotificationsPopover } from '../NotificationsPopover';
import { canAccessRoute, hasPermission } from '../../../rules/permissions';
import type { UserRole } from '../../../types/auth';

const mockNavigate = vi.fn();
let mockRole: UserRole = 'DIRECTOR';

vi.mock('react-router-dom', async () => {
  const actual = await vi.importActual<typeof import('react-router-dom')>('react-router-dom');
  return {
    ...actual,
    useNavigate: () => mockNavigate,
  };
});

vi.mock('../../../hooks/useAuth', () => ({
  useAuth: () => ({
    role: mockRole,
    currentUser: { id: 'u-1', role: mockRole, fullName: 'Test User' },
  }),
}));

const mockGlobalSearch = vi.fn();
vi.mock('../../../api/search/search.api', () => ({
  searchApi: {
    globalSearch: (...args: unknown[]) => mockGlobalSearch(...args),
  },
}));

const mockGetUnreadCount = vi.fn();
const mockListNotifications = vi.fn();
const mockMarkAsRead = vi.fn();
const mockMarkAllAsRead = vi.fn();

vi.mock('../../../api/notifications/notifications.api', () => ({
  notificationsApi: {
    getUnreadCount: (...args: unknown[]) => mockGetUnreadCount(...args),
    list: (...args: unknown[]) => mockListNotifications(...args),
    markAsRead: (...args: unknown[]) => mockMarkAsRead(...args),
    markAllAsRead: (...args: unknown[]) => mockMarkAllAsRead(...args),
  },
}));

function renderWithProviders(ui: React.ReactElement) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter>{ui}</MemoryRouter>
    </QueryClientProvider>,
  );
}

describe('Phase 5: Global Search, Finance Officer Read-Only Suppliers & Notifications', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockRole = 'DIRECTOR';
  });

  describe('Role-based search placeholders & destination routing', () => {
    it('computes accurate search placeholders per role', () => {
      expect(getSearchPlaceholderForRole('SALES_REP')).toBe('Search customers...');
      expect(getSearchPlaceholderForRole('FINANCE_OFFICER')).toBe(
        'Search customers, suppliers...',
      );
      expect(getSearchPlaceholderForRole('STOCK_MANAGER')).toBe('Search products...');
      expect(getSearchPlaceholderForRole('DIRECTOR')).toBe(
        'Search customers, suppliers, products...',
      );
    });

    it('routes supplier search hits to /finance/suppliers for finance roles and /purchasing/suppliers otherwise', () => {
      expect(resolveSupplierRouteForRole('FINANCE_OFFICER', 'sup-1')).toBe(
        '/finance/suppliers?supplierId=sup-1',
      );
      expect(resolveSupplierRouteForRole('FINANCE_MANAGER', 'sup-1')).toBe(
        '/finance/suppliers?supplierId=sup-1',
      );
      expect(resolveSupplierRouteForRole('PURCHASING_OFFICER', 'sup-1')).toBe(
        '/purchasing/suppliers?supplierId=sup-1',
      );
    });
  });

  describe('FINANCE_OFFICER read-only Suppliers RBAC', () => {
    it('grants strictly read-only /finance/suppliers access without manage or /finance/expense permissions', () => {
      expect(canAccessRoute('FINANCE_OFFICER', '/finance/suppliers')).toBe(true);
      expect(hasPermission('FINANCE_OFFICER', 'purchasing:suppliers_view')).toBe(true);
      expect(hasPermission('FINANCE_OFFICER', 'purchasing:suppliers_manage')).toBe(false);
      expect(canAccessRoute('FINANCE_OFFICER', '/finance/expense')).toBe(false);
    });
  });

  describe('GlobalSearchBar interactive behavior', () => {
    it('waits for >= 2 chars, fetches results after debounce, and navigates on Enter', async () => {
      mockRole = 'SALES_REP';
      mockGlobalSearch.mockResolvedValue({
        query: 'dev',
        allowedScopes: ['CUSTOMER'],
        results: {
          customers: [
            {
              id: 'cust-1',
              code: 'MA-DE-0001',
              name: 'Devmini Hardware',
              secondary: 'Maharagama · 0771234567',
              status: 'ACTIVE',
            },
          ],
          suppliers: [],
          products: [],
        },
        hasMore: { customers: false, suppliers: false, products: false },
      });

      renderWithProviders(<GlobalSearchBar />);

      const input = screen.getByPlaceholderText('Search customers...');
      fireEvent.change(input, { target: { value: 'd' } });
      expect(mockGlobalSearch).not.toHaveBeenCalled();

      fireEvent.change(input, { target: { value: 'dev' } });

      await waitFor(() => {
        expect(screen.getByText('Devmini Hardware')).toBeTruthy();
      });

      fireEvent.keyDown(input, { key: 'Enter' });
      expect(mockNavigate).toHaveBeenCalledWith('/customers/cust-1');
    });
  });

  describe('NotificationsPopover', () => {
    it('renders nothing and performs zero API calls for SALES_REP', () => {
      mockRole = 'SALES_REP';
      const { container } = renderWithProviders(<NotificationsPopover />);

      expect(container.firstChild).toBeNull();
      expect(mockGetUnreadCount).not.toHaveBeenCalled();
      expect(mockListNotifications).not.toHaveBeenCalled();
    });

    it('shows unread count badge, automatically marks unread as read on open, and omits All/Unread tabs and Mark all read button', async () => {
      mockRole = 'FINANCE_MANAGER';
      mockGetUnreadCount.mockResolvedValue({ unreadCount: 2 });
      mockListNotifications.mockResolvedValue({
        items: [
          {
            id: 'notif-1',
            category: 'COMMISSION',
            eventType: 'COMMISSION_PERIOD_PENDING_APPROVAL',
            severity: 'ACTION_REQUIRED',
            title: 'Commission Period Pending Approval',
            message: '25 Nov 2026 - 25 Dec 2026 ready for Finance approval.',
            entityType: 'COMMISSION_PERIOD',
            entityId: 'period-1',
            referenceNumber: '25 Nov 2026 - 25 Dec 2026',
            actionUrl: '/finance/commissions?periodId=period-1',
            readAt: null,
            createdAt: new Date().toISOString(),
          },
        ],
        nextCursor: null,
        unreadCount: 2,
      });
      mockMarkAllAsRead.mockResolvedValue({ updated: 2, unreadCount: 0 });

      renderWithProviders(<NotificationsPopover />);

      await waitFor(() => {
        expect(screen.getByText('2')).toBeTruthy();
      });
      expect(mockListNotifications).not.toHaveBeenCalled();

      fireEvent.click(screen.getByRole('button', { name: /Notifications/i }));

      await waitFor(() => {
        expect(screen.getByText('Commission Period Pending Approval')).toBeTruthy();
      });

      // Badge beside heading, no All/Unread tabs, no Mark all read button
      expect(screen.getByText('2 new')).toBeTruthy();
      expect(screen.queryByRole('button', { name: /^All$/i })).toBeNull();
      expect(screen.queryByRole('button', { name: /^Unread$/i })).toBeNull();
      expect(screen.queryByRole('button', { name: /Mark all read/i })).toBeNull();

      // Automatically marks unread notifications as read upon opening
      await waitFor(() => {
        expect(mockMarkAllAsRead).toHaveBeenCalledTimes(1);
      });
    });

    it('allows SALES_MANAGER to open Delivery Note notifications including legacy /delivery-notes/:id actionUrls', async () => {
      mockRole = 'SALES_MANAGER';
      mockGetUnreadCount.mockResolvedValue({ unreadCount: 1 });
      mockListNotifications.mockResolvedValue({
        items: [
          {
            id: 'notif-dn-1',
            category: 'INVENTORY',
            eventType: 'DELIVERY_REJECTION_PENDING',
            severity: 'ACTION_REQUIRED',
            title: 'Delivery Rejection Pending: DN-20261222-00004',
            message: '3 returned unit(s) on DN-20261222-00004 require Sales Manager review.',
            entityType: 'DELIVERY_NOTE',
            entityId: 'dn-004',
            referenceNumber: 'DN-20261222-00004',
            actionUrl: '/delivery-notes/dn-004',
            readAt: null,
            createdAt: new Date().toISOString(),
          },
        ],
        nextCursor: null,
        unreadCount: 1,
      });
      mockMarkAllAsRead.mockResolvedValue({ updated: 1, unreadCount: 0 });

      renderWithProviders(<NotificationsPopover />);

      fireEvent.click(screen.getByRole('button', { name: /Notifications/i }));

      const notifTitle = await screen.findByText('Delivery Rejection Pending: DN-20261222-00004');
      fireEvent.click(notifTitle);

      expect(mockNavigate).toHaveBeenCalledWith('/inventory/delivery-notes/dn-004');
    });
  });
});
