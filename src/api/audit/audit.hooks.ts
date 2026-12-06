import { keepPreviousData } from '@tanstack/react-query';
import { useAuthorizedQuery } from '../useAuthorizedQuery';
import { ROLE_ACCESS } from '../../rules/permissions';
import { auditApi, type AuditLogQueryParams } from './audit.api';

export const auditQueryKeys = {
  all: ['audit-logs'] as const,
  list: (params: AuditLogQueryParams) => [...auditQueryKeys.all, 'list', params] as const,
};

export function useAuditLogs(params: AuditLogQueryParams = {}) {
  return useAuthorizedQuery({
    queryKey: auditQueryKeys.list(params),
    queryFn: ({ signal }) => auditApi.list(params, signal),
    allowedRoles: ROLE_ACCESS.auditLogs,
    requiredPermission: 'audit:view',
    placeholderData: keepPreviousData,
    staleTime: 30_000,
  });
}
