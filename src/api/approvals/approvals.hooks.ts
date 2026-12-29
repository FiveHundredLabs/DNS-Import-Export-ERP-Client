import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuthorizedQuery } from '../useAuthorizedQuery';
import { ROLE_ACCESS } from '../../rules/permissions';
import { approvalsApi } from './approvals.api';
import type { ApprovalActionPayload, ApprovalQueryParams } from './approvals.types';

export const approvalQueryKeys = {
  all: ['approvals'] as const,
  engine: () => [...approvalQueryKeys.all, 'engine'] as const,
  engineOverview: () => [...approvalQueryKeys.engine(), 'overview'] as const,
  engineRequests: (params?: ApprovalQueryParams) =>
    [...approvalQueryKeys.engine(), 'requests', params] as const,
  enginePipeline: (entityType: string, entityId: string) =>
    [...approvalQueryKeys.engine(), 'pipeline', entityType, entityId] as const,
  myApprovals: () => [...approvalQueryKeys.all, 'my-approvals'] as const,
  myCounts: () => [...approvalQueryKeys.myApprovals(), 'counts'] as const,
  myPending: (params?: ApprovalQueryParams) =>
    [...approvalQueryKeys.myApprovals(), 'pending', params] as const,
};

export function useApprovalEngineOverview(enabled = true) {
  return useAuthorizedQuery({
    queryKey: approvalQueryKeys.engineOverview(),
    queryFn: ({ signal }) => approvalsApi.getEngineOverview(signal),
    allowedRoles: ROLE_ACCESS.approvalEngine,
    enabled,
    staleTime: 30_000,
  });
}

export function useApprovalEngineRequests(params?: ApprovalQueryParams, enabled = true) {
  return useAuthorizedQuery({
    queryKey: approvalQueryKeys.engineRequests(params),
    queryFn: ({ signal }) => approvalsApi.getEngineRequests(params, signal),
    allowedRoles: ROLE_ACCESS.approvalEngine,
    enabled,
    placeholderData: keepPreviousData,
    staleTime: 15_000,
  });
}

function invalidateRelatedDomainQueries(
  queryClient: ReturnType<typeof useQueryClient>,
  entityType: string,
  entityId: string,
) {
  queryClient.invalidateQueries({ queryKey: approvalQueryKeys.all });
  queryClient.removeQueries({
    queryKey: approvalQueryKeys.enginePipeline(entityType, entityId),
  });

  switch (entityType.toUpperCase()) {
    case 'GRN':
      queryClient.invalidateQueries({ queryKey: ['grns'] });
      queryClient.invalidateQueries({ queryKey: ['purchase-orders'] });
      queryClient.invalidateQueries({ queryKey: ['inventory'] });
      break;
    case 'PURCHASE_ORDER':
      queryClient.invalidateQueries({ queryKey: ['purchase-orders'] });
      break;
    case 'ORDER':
      queryClient.invalidateQueries({ queryKey: ['orders'] });
      queryClient.invalidateQueries({ queryKey: ['inventory'] });
      break;
    case 'INVOICE':
      queryClient.invalidateQueries({ queryKey: ['invoices'] });
      queryClient.invalidateQueries({ queryKey: ['orders'] });
      queryClient.invalidateQueries({ queryKey: ['inventory'] });
      queryClient.invalidateQueries({ queryKey: ['finance'] });
      break;
    case 'CUSTOMER':
      queryClient.invalidateQueries({ queryKey: ['customers'] });
      break;
    case 'POS_VARIANCE':
      queryClient.invalidateQueries({ queryKey: ['pos'] });
      queryClient.invalidateQueries({ queryKey: ['finance'] });
      break;
    case 'COMMISSION_PERIOD':
      queryClient.invalidateQueries({ queryKey: ['commissions'] });
      break;
    default:
      break;
  }
}

export function useExecuteAdminApprovalAction() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      entityType,
      entityId,
      payload,
    }: {
      entityType: string;
      entityId: string;
      payload: ApprovalActionPayload;
    }) => approvalsApi.executeAdminAction(entityType, entityId, payload),
    onSuccess: (_data, { entityType, entityId }) => {
      invalidateRelatedDomainQueries(queryClient, entityType, entityId);
    },
  });
}

export function useMyApprovalCounts(enabled = true) {
  return useQuery({
    queryKey: approvalQueryKeys.myCounts(),
    queryFn: ({ signal }) => approvalsApi.getMyApprovalCounts(signal),
    enabled,
    staleTime: 60_000,
  });
}

export function useMyPendingApprovals(params?: ApprovalQueryParams, enabled = true) {
  return useQuery({
    queryKey: approvalQueryKeys.myPending(params),
    queryFn: ({ signal }) => approvalsApi.getMyPendingApprovals(params, signal),
    enabled,
    placeholderData: keepPreviousData,
    staleTime: 15_000,
  });
}

export function useExecuteRoleApprovalAction() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      entityType,
      entityId,
      payload,
    }: {
      entityType: string;
      entityId: string;
      payload: ApprovalActionPayload;
    }) => approvalsApi.executeRoleAction(entityType, entityId, payload),
    onSuccess: (_data, { entityType, entityId }) => {
      invalidateRelatedDomainQueries(queryClient, entityType, entityId);
    },
  });
}
