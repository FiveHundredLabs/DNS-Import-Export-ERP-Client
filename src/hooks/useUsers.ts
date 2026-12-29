import { useMemo, useCallback } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { User, UserRole } from '../types/auth';
import { usersApi } from '../api/users/users.api';
import { userQueryKeys } from '../api/users/users.hooks';
import { areaQueryKeys } from '../api/areas/areas.hooks';
import { customerQueryKeys } from '../api/customers/customers.hooks';
import { authService } from '../services/AuthService';
import {
  UserSummary,
  UserStatus,
  ListUsersParams,
  CreateUserPayload,
  UpdateUserPayload,
} from '../api/users/users.types';

function mapUserSummaryToUser(u: UserSummary): User {
  const roleCode = (typeof u.role === 'string'
    ? u.role
    : u.role?.code || u.roleCode || 'SALES_REP') as UserRole;
  const roleId = typeof u.role === 'object' && u.role ? u.role.id : u.roleId;
  const areaName = typeof u.area === 'object' && u.area ? u.area.areaName : undefined;

  return {
    id: u.id,
    name: u.displayName || u.fullName,
    fullName: u.fullName,
    displayName: u.displayName || u.fullName,
    email: u.email,
    role: roleCode,
    roleId,
    phone: u.phone || '',
    nationalId: u.nationalId || '',
    address: u.address || '',
    areaId: u.areaId || undefined,
    areaName,
    status: u.status,
    isActive: u.status === 'ACTIVE',
    emailDeliveryStatus: u.emailDeliveryStatus,
    lastEmailSentAt: u.lastEmailSentAt,
    lastEmailEventAt: u.lastEmailEventAt,
    lastEmailError: u.lastEmailError,
    joinedDate: u.joinedDate,
    updatedAt: u.updatedAt,
    avatarUrl: u.profileImage || undefined,
    avatar: u.profileImage || undefined,
  };
}

export function useUsers(initialParams?: ListUsersParams) {
  const queryClient = useQueryClient();

  const mergedParams = useMemo<ListUsersParams>(
    () => ({ pageSize: 100, ...initialParams }),
    [initialParams],
  );

  const {
    data: response,
    isLoading: loading,
    error: queryError,
    refetch,
  } = useQuery({
    queryKey: userQueryKeys.list(mergedParams),
    queryFn: ({ signal }) => usersApi.listUsers(mergedParams, signal),
    staleTime: 300_000,
    retry: 1,
  });

  const rawUsers = useMemo<UserSummary[]>(
    () => response?.data ?? [],
    [response],
  );

  const users = useMemo<User[]>(
    () => (response?.data ? response.data.map(mapUserSummaryToUser) : []),
    [response],
  );

  const error = queryError instanceof Error ? queryError.message : queryError ? 'Failed to fetch users' : null;

  const fetchUsers = useCallback(async (params?: ListUsersParams) => {
    if (params) {
      await queryClient.invalidateQueries({ queryKey: userQueryKeys.list({ pageSize: 100, ...params }) });
    } else {
      await refetch();
    }
  }, [queryClient, refetch]);

  const invalidateUserAndAreaCaches = useCallback(async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: userQueryKeys.lists() }),
      queryClient.invalidateQueries({ queryKey: areaQueryKeys.lists() }),
      queryClient.invalidateQueries({ queryKey: customerQueryKeys.all }),
    ]);
  }, [queryClient]);

  const createUser = useCallback(
    async (payload: CreateUserPayload): Promise<UserSummary> => {
      const created = await usersApi.createUser(payload);
      await invalidateUserAndAreaCaches();
      return created;
    },
    [invalidateUserAndAreaCaches],
  );

  const updateUser = useCallback(
    async (id: string, payload: UpdateUserPayload): Promise<UserSummary> => {
      const updated = await usersApi.updateUser(id, payload);
      if (authService.getCurrentUser()?.id === updated.id) {
        await authService.refreshCurrentUser();
      }
      await invalidateUserAndAreaCaches();
      return updated;
    },
    [invalidateUserAndAreaCaches],
  );

  const changeRole = useCallback(
    async (id: string, roleId: string, updatedAt: string): Promise<UserSummary> => {
      const updated = await usersApi.changeUserRole(id, { roleId, updatedAt });
      await invalidateUserAndAreaCaches();
      return updated;
    },
    [invalidateUserAndAreaCaches],
  );

  const changeStatus = useCallback(
    async (id: string, status: UserStatus, updatedAt: string): Promise<UserSummary> => {
      const updated = await usersApi.changeUserStatus(id, { status, updatedAt });
      await invalidateUserAndAreaCaches();
      return updated;
    },
    [invalidateUserAndAreaCaches],
  );

  const deleteUser = useCallback(
    async (id: string): Promise<void> => {
      await usersApi.deleteUser(id);
      await invalidateUserAndAreaCaches();
    },
    [invalidateUserAndAreaCaches],
  );

  return {
    users,
    rawUsers,
    loading,
    error,
    refetch: fetchUsers,
    createUser,
    updateUser,
    changeRole,
    changeStatus,
    deleteUser,
  };
}
