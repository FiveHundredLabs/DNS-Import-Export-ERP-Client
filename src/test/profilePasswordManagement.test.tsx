import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { ProfilePage } from '../features/profile/ProfilePage';
import { TeamListPage } from '../features/administration/TeamListPage';
import { authService } from '../services/AuthService';
import { usersApi } from '../api/users/users.api';
import { areasApi } from '../api/areas/areas.api';
import { rolesApi } from '../api/roles/roles.api';

function renderWithProviders(ui: React.ReactElement) {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
    },
  });

  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter>{ui}</MemoryRouter>
    </QueryClientProvider>,
  );
}

describe('ProfilePage & TeamListPage Password Management', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    vi.spyOn(authService, 'getMyActivity').mockResolvedValue({
      data: [],
      meta: {
        total: 0,
        page: 1,
        limit: 10,
        totalPages: 1,
        fromDate: '2026-11-16',
        toDate: '2026-12-16',
      },
    });
  });

  it('allows users to change their own password on ProfilePage and keeps Director user management off ProfilePage', async () => {
    authService.switchRole('SALES_REP');
    const changeSpy = vi.spyOn(authService, 'changePassword').mockResolvedValue(undefined);

    renderWithProviders(<ProfilePage />);

    expect(screen.getByText('Change My Password')).toBeTruthy();
    expect(screen.queryByText('Manage User Passwords (Director)')).toBeNull();

    fireEvent.change(screen.getByLabelText('Current Password *'), {
      target: { value: 'OldPass123!' },
    });
    fireEvent.change(screen.getByLabelText('New Password *'), {
      target: { value: 'NewPass123!' },
    });
    fireEvent.change(screen.getByLabelText('Confirm New Password *'), {
      target: { value: 'NewPass123!' },
    });

    fireEvent.click(screen.getByRole('button', { name: 'Change Password' }));

    await waitFor(() => {
      expect(changeSpy).toHaveBeenCalledWith('OldPass123!', 'NewPass123!');
    });

    authService.switchRole('DIRECTOR');
    renderWithProviders(<ProfilePage />);
    expect(screen.queryByText('Manage User Passwords (Director)')).toBeNull();
  });

  it('allows Director to change non-Director user password from TeamListPage Actions column', async () => {
    authService.switchRole('DIRECTOR');
    vi.spyOn(areasApi, 'listAreas').mockResolvedValue({
      data: [],
      total: 0,
      page: 1,
      pageSize: 100,
    });
    vi.spyOn(rolesApi, 'getAssignableRoles').mockResolvedValue([
      { id: 'r-rep', name: 'Sales Rep', code: 'SALES_REP' },
    ]);
    vi.spyOn(usersApi, 'listUsers').mockResolvedValue({
      data: [
        {
          id: 'usr-director-01',
          fullName: 'DNS System Director',
          displayName: 'Director',
          email: 'admin@example.com',
          role: { id: 'r-dir', code: 'DIRECTOR', name: 'Director' },
          status: 'ACTIVE',
          joinedDate: '2026-01-01',
          areaId: null,
          area: null,
          createdAt: '2026-01-01',
          updatedAt: '2026-01-01',
        },
        {
          id: 'user-rep-1',
          fullName: 'DNS Colombo Sales Representative',
          displayName: 'Colombo Rep',
          email: 'rep.colombo@dnserp.com',
          role: { id: 'r-rep', code: 'SALES_REP', name: 'Sales Rep' },
          status: 'ACTIVE',
          emailDeliveryStatus: 'DELIVERED',
          joinedDate: '2026-01-01',
          areaId: null,
          area: null,
          createdAt: '2026-01-01',
          updatedAt: '2026-01-01',
        },
        {
          id: 'user-bounced-1',
          fullName: 'Fake User',
          displayName: 'Fake User',
          email: 'fake@nonexistent.example',
          role: { id: 'r-rep', code: 'SALES_REP', name: 'Sales Rep' },
          status: 'ACTIVE',
          emailDeliveryStatus: 'BOUNCED',
          lastEmailError: '550 5.1.1 User unknown',
          joinedDate: '2026-01-01',
          areaId: null,
          area: null,
          createdAt: '2026-01-01',
          updatedAt: '2026-01-01',
        },
      ],
      meta: { total: 3, page: 1, pageSize: 20, totalPages: 1 },
    });

    const syncSpy = vi.spyOn(usersApi, 'syncAllEmailStatuses').mockResolvedValue({
      checked: 3,
      updated: 1,
    });

    const adminChangeSpy = vi.spyOn(authService, 'adminChangeUserPassword').mockResolvedValue({
      id: 'user-rep-1',
      email: 'rep.colombo@dnserp.com',
      emailSent: true,
      message: 'User password updated successfully',
    });

    renderWithProviders(<TeamListPage />);

    const repPasswordBtn = await screen.findByRole('button', {
      name: 'Change password for Colombo Rep',
    });
    expect(screen.queryByRole('button', { name: 'Change password for Director' })).toBeNull();

    // Red warning banner & Email Delivery table column are removed from main listing
    expect(screen.queryByText('Email Delivery')).toBeNull();
    expect(screen.queryByText(/could not receive their email/i)).toBeNull();

    // Search bar starts empty and stays empty
    const searchInput = screen.getByPlaceholderText(
      'Search team by name, email, or area...',
    ) as HTMLInputElement;
    expect(searchInput.value).toBe('');

    // Opening Create User auto-generates an 8-14 char random password
    fireEvent.click(screen.getByRole('button', { name: 'Add Team Member' }));
    const tempPwdInput = (await screen.findByPlaceholderText(
      'Initial secure password',
    )) as HTMLInputElement;
    expect(tempPwdInput.value.length).toBeGreaterThanOrEqual(8);
    expect(tempPwdInput.value.length).toBeLessThanOrEqual(14);
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(searchInput.value).toBe('');

    // Clicking Sync Email Status opens the Email Sync Status modal with results & Refresh button
    fireEvent.click(screen.getByRole('button', { name: /Sync Email Status/i }));
    await waitFor(() => {
      expect(syncSpy).toHaveBeenCalledTimes(1);
      expect(screen.getByText('Email Sync Status')).toBeTruthy();
      expect(screen.getByText(/Checked 3 accounts · Updated 1/i)).toBeTruthy();
      expect(screen.getByText('Invalid or unreachable email address')).toBeTruthy();
    });

    // Clicking Refresh inside the modal triggers manual sync refresh
    const refreshButtons = screen.getAllByRole('button', { name: /^Refresh$/i });
    fireEvent.click(refreshButtons[refreshButtons.length - 1]);
    await waitFor(() => {
      expect(syncSpy).toHaveBeenCalledTimes(2);
    });
    fireEvent.click(screen.getByRole('button', { name: /^Close$/i }));

    fireEvent.click(repPasswordBtn);

    expect(await screen.findByText(/Change Password: Colombo Rep/i)).toBeTruthy();

    fireEvent.change(screen.getByLabelText('New Password (min 8 characters) *'), {
      target: { value: 'DirectorReset123!' },
    });
    fireEvent.change(screen.getByLabelText('Confirm New Password *'), {
      target: { value: 'DirectorReset123!' },
    });

    fireEvent.click(screen.getByRole('button', { name: 'Update Password' }));

    await waitFor(() => {
      expect(adminChangeSpy).toHaveBeenCalledWith('user-rep-1', 'DirectorReset123!');
    });
  });

  it('hides Change Password action button on TeamListPage for non-Director users', async () => {
    authService.switchRole('MANAGER');
    vi.spyOn(areasApi, 'listAreas').mockResolvedValue({
      data: [],
      total: 0,
      page: 1,
      pageSize: 100,
    });
    vi.spyOn(rolesApi, 'getAssignableRoles').mockResolvedValue([
      { id: 'r-rep', name: 'Sales Rep', code: 'SALES_REP' },
    ]);
    vi.spyOn(usersApi, 'listUsers').mockResolvedValue({
      data: [
        {
          id: 'user-rep-1',
          fullName: 'DNS Colombo Sales Representative',
          displayName: 'Colombo Rep',
          email: 'rep.colombo@dnserp.com',
          role: { id: 'r-rep', code: 'SALES_REP', name: 'Sales Rep' },
          status: 'ACTIVE',
          joinedDate: '2026-01-01',
          areaId: null,
          area: null,
          createdAt: '2026-01-01',
          updatedAt: '2026-01-01',
        },
      ],
      meta: { total: 1, page: 1, pageSize: 20, totalPages: 1 },
    });

    renderWithProviders(<TeamListPage />);

    await screen.findByText('Colombo Rep');
    expect(screen.queryByRole('button', { name: 'Change password for Colombo Rep' })).toBeNull();
    expect(screen.queryByText('Email Delivery')).toBeNull();
    expect(screen.queryByRole('button', { name: /Sync Email Status/i })).toBeNull();
  });
});
