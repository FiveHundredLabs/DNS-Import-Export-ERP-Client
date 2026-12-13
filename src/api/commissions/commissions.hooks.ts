import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useAuthorizedQuery } from '../useAuthorizedQuery';
import { commissionsApi } from './commissions.api';
import type {
  CommissionRoleCode,
  CommissionScopeType,
  TargetScopeType,
  UpdateCommissionPeriodSchedulePayload,
  UpsertCommissionConfigPayload,
  UpsertSalesTargetPayload,
} from './commissions.types';

export const commissionKeys = {
  all: ['commissions'] as const,
  periods: () => [...commissionKeys.all, 'periods'] as const,
  periodSchedule: () => [...commissionKeys.all, 'period-schedule'] as const,
  configs: (params?: { roleCode?: CommissionRoleCode; scopeType?: CommissionScopeType; periodId?: string }) =>
    [...commissionKeys.all, 'configs', params ?? {}] as const,
  targets: (params?: { periodId?: string; roleCode?: CommissionRoleCode; scopeType?: TargetScopeType }) =>
    [...commissionKeys.all, 'targets', params ?? {}] as const,
  reports: (params?: Record<string, unknown>) =>
    [...commissionKeys.all, 'reports', params ?? {}] as const,
  myPerformance: (params?: Record<string, unknown>) =>
    ['performance', 'me', params ?? {}] as const,
  territoryPerformance: (params?: Record<string, unknown>) =>
    ['performance', 'territory', params ?? {}] as const,
  repAudit: (repId: string, params?: Record<string, unknown>) =>
    ['performance', 'rep', repId, params ?? {}] as const,
};

export function useCommissionPeriods(enabled = true) {
  return useAuthorizedQuery({
    queryKey: commissionKeys.periods(),
    queryFn: ({ signal }) => commissionsApi.listPeriods(signal),
    staleTime: 60_000,
    enabled,
  });
}

export function useCommissionPeriodSchedule(enabled = true) {
  return useAuthorizedQuery({
    queryKey: commissionKeys.periodSchedule(),
    queryFn: ({ signal }) => commissionsApi.getPeriodSchedule(signal),
    staleTime: 60_000,
    enabled,
  });
}

export function useUpdateCommissionPeriodSchedule() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (payload: UpdateCommissionPeriodSchedulePayload) =>
      commissionsApi.updatePeriodSchedule(payload),
    onSuccess: async () => {
      await Promise.all([
        qc.invalidateQueries({ queryKey: commissionKeys.periodSchedule() }),
        qc.invalidateQueries({ queryKey: commissionKeys.periods() }),
        qc.invalidateQueries({ queryKey: commissionKeys.targets() }),
        qc.invalidateQueries({ queryKey: commissionKeys.reports() }),
      ]);
    },
  });
}

export function useCommissionConfigs(
  params?: { roleCode?: CommissionRoleCode; scopeType?: CommissionScopeType; periodId?: string },
  enabled = true,
) {
  return useAuthorizedQuery({
    queryKey: commissionKeys.configs(params),
    queryFn: ({ signal }) => commissionsApi.listConfigs(params, signal),
    staleTime: 60_000,
    enabled,
  });
}

export function useUpsertCommissionConfig() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (payload: UpsertCommissionConfigPayload) => commissionsApi.upsertConfig(payload),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: commissionKeys.all });
      void qc.invalidateQueries({ queryKey: ['performance'] });
    },
  });
}

export function useDeactivateCommissionConfig() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => commissionsApi.deactivateConfig(id),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: commissionKeys.all });
      void qc.invalidateQueries({ queryKey: ['performance'] });
    },
  });
}

export function useSalesTargets(
  params?: { periodId?: string; roleCode?: CommissionRoleCode; scopeType?: TargetScopeType },
  enabled = true,
) {
  return useAuthorizedQuery({
    queryKey: commissionKeys.targets(params),
    queryFn: ({ signal }) => commissionsApi.listTargets(params, signal),
    staleTime: 30_000,
    enabled,
  });
}

export function useUpsertSalesTarget() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (payload: UpsertSalesTargetPayload) => commissionsApi.upsertTarget(payload),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: commissionKeys.all });
      void qc.invalidateQueries({ queryKey: ['performance'] });
    },
  });
}

export function useCommissionReport(
  params?: {
    periodId?: string;
    roleCode?: CommissionRoleCode;
    search?: string;
    page?: number;
    limit?: number;
  },
  enabled = true,
) {
  return useAuthorizedQuery({
    queryKey: commissionKeys.reports(params),
    queryFn: ({ signal }) => commissionsApi.getPeriodReport(params, signal),
    staleTime: 30_000,
    enabled,
  });
}

export function useSubmitCommissionPeriod() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (periodId: string) => commissionsApi.submitPeriod(periodId),
    onSuccess: async () => {
      await Promise.all([
        qc.invalidateQueries({ queryKey: commissionKeys.all }),
        qc.invalidateQueries({ queryKey: ['performance'] }),
      ]);
    },
  });
}

export function useApproveCommissionPeriod() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (periodId: string) => commissionsApi.approvePeriod(periodId),
    onSuccess: async () => {
      await Promise.all([
        qc.invalidateQueries({ queryKey: commissionKeys.all }),
        qc.invalidateQueries({ queryKey: ['performance'] }),
      ]);
    },
  });
}

export function useMyPerformance(
  params?: { periodId?: string; page?: number; limit?: number; search?: string; status?: string },
  enabled = true,
) {
  return useAuthorizedQuery({
    queryKey: commissionKeys.myPerformance(params),
    queryFn: ({ signal }) => commissionsApi.getMyPerformance(params, signal),
    staleTime: 30_000,
    enabled,
  });
}

export function useTerritoryPerformance(
  params?: { periodId?: string; areaId?: string },
  enabled = true,
) {
  return useAuthorizedQuery({
    queryKey: commissionKeys.territoryPerformance(params),
    queryFn: ({ signal }) => commissionsApi.getTerritoryPerformance(params, signal),
    staleTime: 30_000,
    enabled,
  });
}

export function useRepAuditLedger(
  repId: string | null,
  params?: { periodId?: string; page?: number; limit?: number; search?: string },
  enabled = true,
) {
  return useAuthorizedQuery({
    queryKey: commissionKeys.repAudit(repId ?? '', params),
    queryFn: ({ signal }) => commissionsApi.getRepAuditLedger(repId!, params, signal),
    staleTime: 30_000,
    enabled: Boolean(repId) && enabled,
  });
}
