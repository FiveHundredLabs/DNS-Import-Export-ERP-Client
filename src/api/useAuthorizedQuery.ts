import {
  useQuery,
  type QueryKey,
  type UseQueryOptions,
  type UseQueryResult,
} from '@tanstack/react-query';
import { useAuth } from '../hooks/useAuth';
import { hasAnyRole, hasPermission } from '../rules/permissions';
import type { Permission, UserRole } from '../types/auth';

export interface AuthorizedQueryOptions<
  TQueryFnData = unknown,
  TError = Error,
  TData = TQueryFnData,
  TQueryKey extends QueryKey = QueryKey,
> extends UseQueryOptions<TQueryFnData, TError, TData, TQueryKey> {
  allowedRoles?: readonly UserRole[];
  requiredPermission?: Permission;
}

/**
 * Centralized React Query wrapper that enforces authentication, role, and permission
 * checks before firing a request, preventing unauthorized 403 calls on shared pages.
 */
export function useAuthorizedQuery<
  TQueryFnData = unknown,
  TError = Error,
  TData = TQueryFnData,
  TQueryKey extends QueryKey = QueryKey,
>(
  options: AuthorizedQueryOptions<TQueryFnData, TError, TData, TQueryKey>,
): UseQueryResult<TData, TError> {
  const { currentUser, isAuthenticated } = useAuth();
  const { allowedRoles, requiredPermission, enabled = true, ...queryOptions } = options;

  const isRoleAllowed =
    !allowedRoles || (Boolean(currentUser) && hasAnyRole(currentUser?.role, allowedRoles));
  const isPermissionAllowed =
    !requiredPermission ||
    (Boolean(currentUser) && hasPermission(currentUser!.role, requiredPermission));

  return useQuery({
    ...queryOptions,
    enabled: Boolean(enabled) && isAuthenticated && isRoleAllowed && isPermissionAllowed,
  });
}
