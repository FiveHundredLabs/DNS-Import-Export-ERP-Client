import React from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { MemoryRouter } from 'react-router-dom';

const mocks = vi.hoisted(() => ({
  listUsers: vi.fn(),
  createUser: vi.fn(),
  toastError: vi.fn(),
  toastSuccess: vi.fn(),
  toastWarning: vi.fn(),
}));

vi.mock('../hooks/useAuth', () => ({
  useAuth: () => ({ currentUser: { id: 'manager-1', role: 'MANAGER' } }),
}));

vi.mock('../hooks/useUsers', () => ({
  useUsers: () => ({
    users: [],
    rawUsers: [],
    loading: false,
    error: null,
    refetch: vi.fn(),
    createUser: mocks.createUser,
    updateUser: vi.fn(),
    deleteUser: vi.fn(),
    changeStatus: vi.fn(),
    changeRole: vi.fn(),
  }),
}));

vi.mock('../hooks/useAreas', () => ({ useAreas: () => ({ areas: [] }) }));

vi.mock('../api/roles/roles.api', () => ({
  rolesApi: {
    getAssignableRoles: vi.fn(async () => [
      { id: 'sales-rep-role', code: 'SALES_REP', name: 'Sales Representative' },
      { id: 'cashier-role', code: 'SHOWROOM_CASHIER', name: 'Showroom Cashier' },
    ]),
    listRoles: vi.fn(async () => []),
  },
}));

vi.mock('../api/users/users.api', () => ({
  usersApi: { listUsers: mocks.listUsers },
}));

vi.mock('sonner', () => ({
  toast: {
    error: mocks.toastError,
    success: mocks.toastSuccess,
    warning: mocks.toastWarning,
  },
}));

import { TeamListPage } from '../features/administration/TeamListPage';

function renderTeamList() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  const renderResult = render(
    <QueryClientProvider client={client}>
      <MemoryRouter>
        <TeamListPage />
      </MemoryRouter>
    </QueryClientProvider>,
  );
  return { ...renderResult, client };
}

describe('Cashier account Showroom Manager prerequisite', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('keeps Cashier unselected and shows a toast when no Showroom Manager exists', async () => {
    mocks.listUsers.mockResolvedValue({
      data: [],
      meta: { total: 0, page: 1, pageSize: 1 },
    });

    const { client } = renderTeamList();
    await waitFor(() => expect(client.getQueryData(['roles', 'assignable', 'MANAGER'])).toBeDefined());
    fireEvent.click(screen.getByRole('button', { name: 'Add Team Member' }));

    const roleSelect = screen.getByRole('combobox', { name: 'System Role' });
    fireEvent.click(roleSelect);
    fireEvent.click(await screen.findByRole('option', { name: 'Showroom Cashier' }));

    await waitFor(() => {
      expect(mocks.listUsers).toHaveBeenCalledWith({
        roleCode: 'SHOWROOM_MANAGER',
        page: 1,
        pageSize: 1,
      });
      expect(mocks.toastError).toHaveBeenCalledWith(
        'Create a Showroom Manager account before creating a Cashier account.',
      );
    });
    expect(roleSelect).not.toHaveTextContent('Showroom Cashier');
    expect(mocks.createUser).not.toHaveBeenCalled();
  });

  it('allows selecting Cashier after confirming a Showroom Manager exists', async () => {
    mocks.listUsers.mockResolvedValue({
      data: [{ id: 'showroom-manager-1' }],
      meta: { total: 1, page: 1, pageSize: 1 },
    });

    const { client } = renderTeamList();
    await waitFor(() => expect(client.getQueryData(['roles', 'assignable', 'MANAGER'])).toBeDefined());
    fireEvent.click(screen.getByRole('button', { name: 'Add Team Member' }));

    const roleSelect = screen.getByRole('combobox', { name: 'System Role' });
    fireEvent.click(roleSelect);
    fireEvent.click(await screen.findByRole('option', { name: 'Showroom Cashier' }));

    await waitFor(() => expect(roleSelect).toHaveTextContent('Showroom Cashier'));
    expect(mocks.toastError).not.toHaveBeenCalled();
  });
});
