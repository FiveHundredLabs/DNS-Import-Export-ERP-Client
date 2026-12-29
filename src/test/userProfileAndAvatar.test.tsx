import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { ProfilePage } from '../features/profile/ProfilePage';
import { UserProfileMenu } from '../components/header/UserProfileMenu';
import { TeamListPage } from '../features/administration/TeamListPage';
import { authService } from '../services/AuthService';
import { apiClient } from '../api/axios';
import { usersApi } from '../api/users/users.api';
import { areasApi } from '../api/areas/areas.api';
import { rolesApi } from '../api/roles/roles.api';
import { clearAvatarCache } from '../utils/avatarCache';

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

function createFakeFile(name: string, type: string, bytes: Uint8Array, overrideSize?: number): File {
  const file = new File([bytes], name, { type });
  if (overrideSize !== undefined) {
    Object.defineProperty(file, 'size', { value: overrideSize });
  }
  return file;
}

describe('User Profile Updates, JPG Upload Validation & Consistent Avatar Display', () => {
  const originalCreateObjectURL = URL.createObjectURL;
  const originalRevokeObjectURL = URL.revokeObjectURL;

  beforeEach(() => {
    vi.restoreAllMocks();
    URL.createObjectURL = vi.fn().mockReturnValue('blob:http://localhost/avatar-default');
    URL.revokeObjectURL = vi.fn();
    clearAvatarCache();
    vi.spyOn(authService, 'refreshCurrentUser').mockResolvedValue(authService.getCurrentUser());
    vi.spyOn(authService, 'getMyActivity').mockResolvedValue({
      data: [],
      meta: {
        total: 0,
        page: 1,
        limit: 10,
        totalPages: 1,
        fromDate: '2026-11-29',
        toDate: '2026-12-29',
      },
    });
  });

  afterEach(() => {
    clearAvatarCache();
    URL.createObjectURL = originalCreateObjectURL;
    URL.revokeObjectURL = originalRevokeObjectURL;
  });

  it('rejects non-JPG files, fake JPEG bytes, and files >= 5 MB without calling uploadAvatar', async () => {
    authService.switchRole('DIRECTOR');
    const uploadSpy = vi.spyOn(authService, 'uploadAvatar').mockResolvedValue(authService.getCurrentUser()!);

    renderWithProviders(<ProfilePage />);

    fireEvent.click(screen.getByRole('button', { name: 'Change Profile Photo' }));
    const fileInput = screen.getByLabelText('Upload JPG or JPEG profile photo') as HTMLInputElement;

    // 1. PNG file rejected
    const pngFile = createFakeFile('avatar.png', 'image/png', new Uint8Array([0x89, 0x50, 0x4e, 0x47]));
    fireEvent.change(fileInput, { target: { files: [pngFile] } });

    // 2. Fake .jpg with PNG magic bytes rejected
    const fakeJpg = createFakeFile('avatar.jpg', 'image/jpeg', new Uint8Array([0x89, 0x50, 0x4e, 0x47]));
    fireEvent.change(fileInput, { target: { files: [fakeJpg] } });

    // 3. >= 5 MB JPG rejected
    const hugeJpg = createFakeFile(
      'huge.jpg',
      'image/jpeg',
      new Uint8Array([0xff, 0xd8, 0xff, 0xe0]),
      5 * 1024 * 1024,
    );
    fireEvent.change(fileInput, { target: { files: [hugeJpg] } });

    await waitFor(() => {
      expect(uploadSpy).not.toHaveBeenCalled();
    });
  });

  it('uploads a valid JPG < 5 MB and reflects the same avatar across ProfilePage and Header UserProfileMenu', async () => {
    const userId = '11111111-1111-4111-8111-111111111111';
    const avatarPath = `/users/${userId}/avatar?v=a1b2c3d4e5f60708`;
    authService.switchRole('DIRECTOR');

    const jpegBytes = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10]);
    const validJpg = createFakeFile('director.jpg', 'image/jpeg', jpegBytes);

    const createObjUrlSpy = vi
      .mocked(URL.createObjectURL)
      .mockReturnValue('blob:http://localhost/avatar-mock-1');

    const getSpy = vi.spyOn(apiClient, 'get').mockResolvedValue({
      data: new Blob([jpegBytes], { type: 'image/jpeg' }),
    } as any);

    const uploadSpy = vi.spyOn(authService, 'uploadAvatar').mockImplementation(async () => {
      const next = {
        ...authService.getCurrentUser()!,
        id: userId,
        name: 'DNS Director',
        avatarUrl: avatarPath,
        avatar: avatarPath,
      };
      (authService as any).setCurrentUser(next);
      return next;
    });

    renderWithProviders(
      <>
        <UserProfileMenu />
        <ProfilePage />
      </>,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Change Profile Photo' }));
    const fileInput = screen.getByLabelText('Upload JPG or JPEG profile photo') as HTMLInputElement;
    fireEvent.change(fileInput, { target: { files: [validJpg] } });

    await waitFor(() => {
      expect(uploadSpy).toHaveBeenCalledWith(validJpg);
    });

    // Both Header UserProfileMenu and ProfilePage should render the fetched blob image using ONE deduplicated GET
    await waitFor(() => {
      const imgs = screen.getAllByRole('img');
      const avatarImgs = imgs.filter((img) => img.getAttribute('src') === 'blob:http://localhost/avatar-mock-1');
      expect(avatarImgs.length).toBeGreaterThanOrEqual(2);
    });

    expect(getSpy).toHaveBeenCalledTimes(1);
    expect(getSpy).toHaveBeenCalledWith(
      avatarPath,
      expect.objectContaining({ responseType: 'blob', suppressErrorToast: true }),
    );
    expect(createObjUrlSpy).toHaveBeenCalled();
  });

  it('updates all supported profile details cleanly, keeps Email/Area read-only, and never injects hardcoded Kelaniya or fake reset data', async () => {
    authService.switchRole('DIRECTOR');
    const updateSpy = vi.spyOn(authService, 'updateProfile').mockImplementation(async (payload) => {
      const next = {
        ...authService.getCurrentUser()!,
        name: payload.fullName || 'DNS Director',
        fullName: payload.fullName || 'DNS Director',
        displayName: payload.displayName || 'DNS Director',
        phone: payload.phone || '',
        birthDate: payload.birthday || undefined,
        nationalId: payload.nationalId || '',
        address: payload.address || '',
      };
      (authService as any).setCurrentUser(next);
      return next;
    });

    renderWithProviders(<ProfilePage />);

    // Director without assigned area must NOT show hardcoded 'Kelaniya'
    const areaInput = screen.getByLabelText('Assigned Territory / Area') as HTMLInputElement;
    expect(areaInput.readOnly).toBe(true);
    expect(areaInput.value).not.toContain('Kelaniya');

    // Email is read-only
    const emailInput = screen.getByLabelText('Email Address') as HTMLInputElement;
    expect(emailInput.readOnly).toBe(true);

    // Fill all supported profile fields
    fireEvent.change(screen.getByLabelText('Full Name *'), { target: { value: 'Nimal Perera' } });
    fireEvent.change(screen.getByLabelText('Phone Number'), { target: { value: '+94 77 111 2233' } });
    fireEvent.change(screen.getByLabelText(/Birthday \/ Date of Birth/i), { target: { value: '1990-05-15' } });
    fireEvent.change(screen.getByLabelText('National ID / NIC'), { target: { value: '199012345678' } });
    fireEvent.change(screen.getByLabelText('Residential / Field Address'), { target: { value: '10 Galle Road, Colombo' } });

    fireEvent.click(screen.getByRole('button', { name: /Save \/ Update Profile/i }));

    await waitFor(() => {
      expect(updateSpy).toHaveBeenCalledWith({
        fullName: 'Nimal Perera',
        displayName: 'Nimal Perera',
        birthday: '1990-05-15',
        phone: '+94 77 111 2233',
        nationalId: '199012345678',
        address: '10 Galle Road, Colombo',
      });
    });

    // Reset must restore actual saved values rather than hardcoded fake data
    fireEvent.change(screen.getByLabelText('National ID / NIC'), { target: { value: 'TEMP999' } });
    fireEvent.click(screen.getByRole('button', { name: /Reset/i }));
    expect((screen.getByLabelText('National ID / NIC') as HTMLInputElement).value).toBe('199012345678');
  });

  it('displays user avatars in TeamListPage using the same deduplicated avatar cache', async () => {
    const userId = '22222222-2222-4222-8222-222222222222';
    const avatarPath = `/users/${userId}/avatar?v=fedcba9876543210`;
    authService.switchRole('DIRECTOR');

    vi.mocked(URL.createObjectURL).mockReturnValue('blob:http://localhost/team-avatar-1');
    const getSpy = vi.spyOn(apiClient, 'get').mockResolvedValue({
      data: new Blob([new Uint8Array([0xff, 0xd8, 0xff])], { type: 'image/jpeg' }),
    } as any);
    vi.spyOn(areasApi, 'listAreas').mockResolvedValue({ data: [], total: 0, page: 1, pageSize: 100 });
    vi.spyOn(rolesApi, 'getAssignableRoles').mockResolvedValue([]);
    vi.spyOn(usersApi, 'listUsers').mockResolvedValue({
      data: [
        {
          id: userId,
          fullName: 'Colombo Rep',
          displayName: 'Colombo Rep',
          email: 'rep@dnserp.com',
          role: { id: 'r-rep', code: 'SALES_REP', name: 'Sales Rep' },
          status: 'ACTIVE',
          profileImage: avatarPath,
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

    await waitFor(() => {
      const img = screen.getByAltText('Colombo Rep') as HTMLImageElement;
      expect(img.getAttribute('src')).toBe('blob:http://localhost/team-avatar-1');
    });
    expect(getSpy).toHaveBeenCalledTimes(1);
  });
});
