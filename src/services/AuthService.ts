import { ApiSuccessResponse, apiClient, clearAccessToken, refreshAccessToken, setAccessToken } from '../api/axios';
import { clearAppCache, queryClient } from '../api/queryClient';
import { User, UserRole } from '../types/auth';

const BackendRoleCodes: UserRole[] = [
  'DIRECTOR',
  'MANAGER',
  'SALES_MANAGER',
  'AREA_MANAGER',
  'SALES_REP',
  'FINANCE_MANAGER',
  'FINANCE_OFFICER',
  'PURCHASING_MANAGER',
  'PURCHASING_OFFICER',
  'SHOWROOM_MANAGER',
  'SHOWROOM_CASHIER',
  'STOCK_KEEPER',
  'STOCK_MANAGER',
];

interface BackendRole {
  id: string;
  code: string;
  name: string;
}

interface BackendUser {
  id: string;
  fullName: string;
  displayName: string;
  email: string;
  role: string | BackendRole;
  phone?: string | null;
  nationalId?: string | null;
  address?: string | null;
  areaId?: string | null;
  areaName?: string | null;
  area?: { id: string; areaName: string } | null;
  profileImage?: string | null;
  status: string;
  birthday?: string | null;
}

interface LoginResponse {
  accessToken: string;
  user: BackendUser;
}

export interface DirectorPasswordUser {
  id: string;
  fullName: string;
  displayName: string;
  email: string;
  status: string;
  role: {
    code: string;
    name: string;
  };
}

type AuthListener = (user: User | null) => void;

function mapRole(role: BackendUser['role']): UserRole {
  const roleCode = typeof role === 'string' ? role : role.code;

  if (!BackendRoleCodes.includes(roleCode as UserRole)) {
    throw new Error(`Unsupported backend role: ${roleCode}`);
  }

  return roleCode as UserRole;
}

function normalizeDateOnly(value?: string | null): string | undefined {
  if (!value) return undefined;
  const trimmed = String(value).trim();
  const match = trimmed.match(/^(\d{4}-\d{2}-\d{2})/);
  return match ? match[1] : undefined;
}

function mapUser(user: BackendUser): User {
  const avatar = user.profileImage || undefined;
  return {
    id: user.id,
    name: user.displayName || user.fullName,
    fullName: user.fullName,
    displayName: user.displayName || user.fullName,
    email: user.email,
    role: mapRole(user.role),
    phone: user.phone || '',
    nationalId: user.nationalId || '',
    address: user.address || '',
    areaId: user.areaId || undefined,
    areaName: user.areaName || user.area?.areaName || undefined,
    avatarUrl: avatar,
    avatar,
    isActive: user.status === 'ACTIVE',
    birthDate: normalizeDateOnly(user.birthday),
  };
}

function invalidateUserRepresentationCaches(): void {
  void queryClient.invalidateQueries({ queryKey: ['users'] });
  void queryClient.invalidateQueries({ queryKey: ['areas'] });
  void queryClient.invalidateQueries({ queryKey: ['audit-logs'] });
  void queryClient.invalidateQueries({ queryKey: ['invoice-payments'] });
}

const SESSION_HINT_KEY = 'dns_erp_session_hint';

function setSessionHint(active: boolean): void {
  if (typeof window === 'undefined') return;
  try {
    if (active) {
      window.localStorage.setItem(SESSION_HINT_KEY, '1');
    } else {
      window.localStorage.removeItem(SESSION_HINT_KEY);
    }
  } catch {
    // Ignore storage errors in restricted contexts
  }
}

function hasSessionHint(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.localStorage.getItem(SESSION_HINT_KEY) === '1';
  } catch {
    return false;
  }
}

export class AuthService {
  private currentUser: User | null = null;
  private listeners: Set<AuthListener> = new Set();
  private restorePromise: Promise<User | null> | null = null;
  private initialized = false;

  isInitialized(): boolean {
    return this.initialized;
  }

  getCurrentUser(): User | null {
    return this.currentUser;
  }

  isAuthenticated(): boolean {
    return this.currentUser !== null;
  }

  subscribe(listener: AuthListener): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  async restoreSession(): Promise<User | null> {
    // If a valid session is already in memory (e.g. fresh login), do NOT rotate token!
    if (this.currentUser) {
      this.initialized = true;
      return this.currentUser;
    }

    // If session bootstrap already ran and determined there is no session, don't re-run.
    if (this.initialized) {
      return this.currentUser;
    }

    if (this.restorePromise) {
      return this.restorePromise;
    }

    // Avoid firing an unnecessary /auth/refresh (guaranteed 401) on fresh /login visits with no session hint
    if (
      typeof window !== 'undefined' &&
      window.location.pathname === '/login' &&
      !hasSessionHint()
    ) {
      this.initialized = true;
      return null;
    }

    this.restorePromise = (async () => {
      try {
        await refreshAccessToken();
        const response = await apiClient.get<ApiSuccessResponse<BackendUser>>('/auth/me', {
          suppressErrorToast: true,
          suppressErrorRedirect: true,
        });
        this.setCurrentUser(mapUser(response.data.data));
        return this.currentUser;
      } catch {
        this.clearSession();
        return null;
      } finally {
        this.initialized = true;
        this.restorePromise = null;
      }
    })();

    return this.restorePromise;
  }

  async loginWithEmail(email: string, password: string): Promise<User> {
    clearAppCache(); // Flush prior cached data before new session
    const response = await apiClient.post<ApiSuccessResponse<LoginResponse>>(
      '/auth/login',
      { email, password },
      { skipAuthRefresh: true },
    );

    setAccessToken(response.data.data.accessToken);
    const user = mapUser(response.data.data.user);
    this.initialized = true;
    this.setCurrentUser(user);
    return user;
  }

  async refreshCurrentUser(): Promise<User | null> {
    if (!this.currentUser) return null;
    try {
      const response = await apiClient.get<ApiSuccessResponse<BackendUser>>('/auth/me', {
        suppressErrorToast: true,
        suppressErrorRedirect: true,
      });
      const fresh = mapUser(response.data.data);
      this.setCurrentUser(fresh);
      return fresh;
    } catch {
      return this.currentUser;
    }
  }

  async logout(): Promise<void> {
    try {
      if (this.currentUser) {
        // Best-effort server revocation using the current in-memory access token.
        // The apiClient interceptor will attempt one automatic refresh if the token
        // is expired. Do NOT pre-refresh here — if the refresh cookie is already
        // invalid, a pre-refresh call would throw without ever hitting /auth/logout,
        // leaving the backend session open for its full 7-day TTL.
        await apiClient.post('/auth/logout', undefined, {
          suppressErrorToast: true,
          suppressErrorRedirect: true,
        });
      }
    } finally {
      this.clearSession();
    }
  }

  async logoutAll(): Promise<void> {
    try {
      if (this.currentUser) {
        // Same rationale as logout() — skip the pre-refresh; let the interceptor handle
        // token expiry automatically on the actual /auth/logout-all call.
        await apiClient.post('/auth/logout-all', undefined, {
          suppressErrorToast: true,
          suppressErrorRedirect: true,
        });
      }
    } finally {
      this.clearSession();
    }
  }

  async changePassword(currentPassword: string, newPassword: string): Promise<void> {
    await apiClient.post(
      '/auth/change-password',
      { currentPassword, newPassword },
      { suppressErrorToast: true },
    );
    this.clearSession();
  }

  async listUsersForPasswordManagement(signal?: AbortSignal): Promise<DirectorPasswordUser[]> {
    const response = await apiClient.get<ApiSuccessResponse<DirectorPasswordUser[]>>(
      '/auth/director/users',
      { signal, suppressErrorToast: true },
    );
    return Array.isArray(response.data.data) ? response.data.data : [];
  }

  async adminChangeUserPassword(
    userId: string,
    newPassword: string,
  ): Promise<{ id: string; email: string; emailSent: boolean; message: string }> {
    const response = await apiClient.patch<
      ApiSuccessResponse<{ id: string; email: string; emailSent: boolean; message: string }>
    >(`/auth/users/${userId}/password`, { newPassword }, { suppressErrorToast: true });
    return response.data.data;
  }

  async updateProfile(updates: {
    fullName?: string;
    displayName?: string;
    birthday?: string | null;
    phone?: string | null;
    nationalId?: string | null;
    address?: string | null;
    profileImage?: string | null;
  }): Promise<User> {
    if (!this.currentUser) {
      throw new Error('Not authenticated');
    }

    const response = await apiClient.patch<ApiSuccessResponse<BackendUser>>(
      '/auth/me',
      updates,
      { suppressErrorToast: true },
    );
    const mapped = mapUser(response.data.data);
    this.setCurrentUser(mapped);
    invalidateUserRepresentationCaches();
    return mapped;
  }

  async uploadAvatar(file: File): Promise<User> {
    if (!this.currentUser) {
      throw new Error('Not authenticated');
    }

    const formData = new FormData();
    formData.append('file', file);

    const response = await apiClient.post<ApiSuccessResponse<BackendUser>>(
      '/auth/me/avatar',
      formData,
      {
        headers: { 'Content-Type': 'multipart/form-data' },
        suppressErrorToast: true,
      },
    );
    const mapped = mapUser(response.data.data);
    this.setCurrentUser(mapped);
    invalidateUserRepresentationCaches();
    return mapped;
  }

  async removeAvatar(): Promise<User> {
    if (!this.currentUser) {
      throw new Error('Not authenticated');
    }

    const response = await apiClient.delete<ApiSuccessResponse<BackendUser>>(
      '/auth/me/avatar',
      { suppressErrorToast: true },
    );
    const mapped = mapUser(response.data.data);
    this.setCurrentUser(mapped);
    invalidateUserRepresentationCaches();
    return mapped;
  }

  async getMyActivity(
    params: { page?: number; limit?: number; category?: string; search?: string } = {},
    signal?: AbortSignal,
  ): Promise<{
    data: Array<{
      id: string;
      action: string;
      entityType: string;
      entityId: string | null;
      createdAt: string;
      title: string;
      description: string;
      category: 'ORDER' | 'PAYMENT' | 'QUOTATION' | 'ACCOUNT';
      entityLabel: string;
    }>;
    meta: {
      total: number;
      page: number;
      limit: number;
      totalPages: number;
      fromDate: string;
      toDate: string;
    };
  }> {
    const response = await apiClient.get<
      ApiSuccessResponse<
        Array<{
          id: string;
          action: string;
          entityType: string;
          entityId: string | null;
          createdAt: string;
          title: string;
          description: string;
          category: 'ORDER' | 'PAYMENT' | 'QUOTATION' | 'ACCOUNT';
          entityLabel: string;
        }>
      >
    >('/auth/me/activity', { params, signal });
    const rows = Array.isArray(response.data.data) ? response.data.data : [];
    const rawMeta = (response.data.meta ?? {}) as {
      total?: number;
      page?: number;
      limit?: number;
      totalPages?: number;
      fromDate?: string;
      toDate?: string;
    };
    return {
      data: rows,
      meta: {
        total: rawMeta.total ?? rows.length,
        page: rawMeta.page ?? 1,
        limit: rawMeta.limit ?? 10,
        totalPages: rawMeta.totalPages ?? 1,
        fromDate: rawMeta.fromDate ?? '',
        toDate: rawMeta.toDate ?? '',
      },
    };
  }

  switchRole(role: UserRole): User {
    if (import.meta.env.MODE === 'test' || process.env.NODE_ENV === 'test') {
      const updatedUser: User = {
        id: this.currentUser?.id || `usr-${role.toLowerCase()}-01`,
        name: this.currentUser?.name || `Test ${role}`,
        email: this.currentUser?.email || `${role.toLowerCase()}@dnserp.com`,
        role,
        status: 'ACTIVE',
        isActive: true,
        phone: this.currentUser?.phone ?? '',
        createdAt: this.currentUser?.createdAt || '2026-01-01',
        updatedAt: '2026-01-01',
      };
      this.setCurrentUser(updatedUser);
      return updatedUser;
    }
    throw new Error('Role switching is not available with backend authentication.');
  }

  loginAs(_userId: string): User {
    throw new Error('Demo login is not available with backend authentication.');
  }

  private setCurrentUser(user: User): void {
    setSessionHint(true);
    this.currentUser = user;
    this.notify();
  }

  private clearSession(): void {
    setSessionHint(false);
    clearAccessToken();
    clearAppCache();
    this.currentUser = null;
    this.initialized = true;
    this.notify();
  }

  private notify(): void {
    this.listeners.forEach((listener) => listener(this.currentUser));
  }
}

export const authService = new AuthService();
