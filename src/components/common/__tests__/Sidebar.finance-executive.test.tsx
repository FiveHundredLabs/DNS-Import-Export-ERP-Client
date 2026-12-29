import { describe, expect, it, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { Sidebar } from '../Sidebar';
import { canAccessRoute } from '../../../rules/permissions';
import type { UserRole } from '../../../types/auth';

let mockRole: UserRole = 'DIRECTOR';
const mockCanAccessRoute = (path: string) => canAccessRoute(mockRole, path);

vi.mock('../../../hooks/useAuth', () => ({
  useAuth: () => ({
    role: mockRole,
    currentUser: { id: 'u-1', name: 'Exec User', role: mockRole },
    canAccessRoute: mockCanAccessRoute,
  }),
}));

vi.mock('../../../hooks/useFavorites', () => ({
  useFavorites: () => ({
    isFavorite: () => false,
    toggleFavorite: vi.fn(),
  }),
}));

describe('Sidebar Finance tab visibility for Director and Manager', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it.each<UserRole>(['DIRECTOR', 'MANAGER'])(
    'shows the Finance rail tab and Finance navigation items without Finance Dashboard for %s',
    (role) => {
      mockRole = role;
      render(
        <MemoryRouter initialEntries={['/']}>
          <Sidebar isOpen={true} onClose={vi.fn()} />
        </MemoryRouter>,
      );

      const financeRailBtn = screen.getByTitle('Finance');
      expect(financeRailBtn).toBeTruthy();

      fireEvent.click(financeRailBtn);

      expect(screen.queryByText('Finance Dashboard')).toBeNull();
      expect(screen.getByText('Chart of Accounts')).toBeTruthy();
      expect(screen.getByText('Income & Collections')).toBeTruthy();
      expect(screen.getByText('Expenses & Payables')).toBeTruthy();
      expect(screen.getByText('Finance Approvals')).toBeTruthy();
      expect(screen.getByText('Finance Reports')).toBeTruthy();
    },
  );

  it('activates the Finance rail when navigating directly to /finance for Director and Manager while keeping Finance Dashboard hidden from the menu', () => {
    mockRole = 'MANAGER';
    render(
      <MemoryRouter initialEntries={['/finance']}>
        <Sidebar isOpen={true} onClose={vi.fn()} />
      </MemoryRouter>,
    );

    expect(screen.queryByText('Finance Dashboard')).toBeNull();
    expect(screen.getByText('Chart of Accounts')).toBeTruthy();
  });

  it.each<UserRole>(['DIRECTOR', 'MANAGER'])(
    'omits GRN from Purchasing & Procurement and displays GRN and Delivery Notes without Read Only under Inventory Hub for %s',
    (role) => {
      mockRole = role;
      render(
        <MemoryRouter initialEntries={['/']}>
          <Sidebar isOpen={true} onClose={vi.fn()} />
        </MemoryRouter>,
      );

      fireEvent.click(screen.getByTitle('Purchasing & Procurement'));
      expect(screen.queryByText(/Goods Received Notes/i)).toBeNull();

      fireEvent.click(screen.getByTitle('Inventory Hub'));
      expect(screen.getByText('GRN')).toBeTruthy();
      expect(screen.queryByText(/GRN \(Read Only\)/i)).toBeNull();
      expect(screen.getByText('Delivery Notes')).toBeTruthy();
      expect(screen.queryByText(/Delivery Notes \(Read Only\)/i)).toBeNull();
    },
  );
});
