import { apiDelete, apiGet, apiPatch, apiPost, apiPut } from '../client';
import type {
  CommissionConfigListResponse,
  CommissionPeriodRecord,
  CommissionReportResponse,
  CommissionRoleCode,
  CommissionSchemeRecord,
  CommissionScopeType,
  CreateCommissionPeriodPayload,
  MyPerformanceResponse,
  SalesTargetRecord,
  SalesTargetsListResponse,
  TargetScopeType,
  TerritoryPerformanceResponse,
  UpdateCommissionPeriodPayload,
  UpsertCommissionConfigPayload,
  UpsertSalesTargetPayload,
} from './commissions.types';

export const commissionsApi = {
  listPeriods: (signal?: AbortSignal) =>
    apiGet<CommissionPeriodRecord[]>('/commissions/periods', { signal }),

  createPeriod: (payload: CreateCommissionPeriodPayload) =>
    apiPost<CommissionPeriodRecord>('/commissions/periods', payload, {
      successMessage: 'Commission period created',
    }),

  updatePeriod: (id: string, payload: UpdateCommissionPeriodPayload) =>
    apiPatch<CommissionPeriodRecord>(`/commissions/periods/${encodeURIComponent(id)}`, payload, {
      successMessage: 'Commission period updated',
    }),

  listConfigs: (
    params?: { roleCode?: CommissionRoleCode; scopeType?: CommissionScopeType; periodId?: string },
    signal?: AbortSignal,
  ) =>
    apiGet<CommissionConfigListResponse>('/commissions/config', { params, signal }),

  upsertConfig: (payload: UpsertCommissionConfigPayload) =>
    apiPut<CommissionSchemeRecord>('/commissions/config', payload, {
      successMessage: 'Commission scheme scheduled from next period start',
    }),

  deactivateConfig: (id: string) =>
    apiDelete<{ id: string; mode: string; effectiveTo: string | null }>(
      `/commissions/config/${encodeURIComponent(id)}`,
      { successMessage: 'Commission scheme deactivation scheduled' },
    ),

  listTargets: (
    params?: { periodId?: string; roleCode?: CommissionRoleCode; scopeType?: TargetScopeType },
    signal?: AbortSignal,
  ) =>
    apiGet<SalesTargetsListResponse>('/commissions/targets', { params, signal }),

  upsertTarget: (payload: UpsertSalesTargetPayload) =>
    apiPut<SalesTargetRecord>('/commissions/targets', payload, {
      successMessage: 'Sales target saved',
    }),

  getPeriodReport: (
    params?: {
      periodId?: string;
      roleCode?: CommissionRoleCode;
      search?: string;
      page?: number;
      limit?: number;
    },
    signal?: AbortSignal,
  ) =>
    apiGet<CommissionReportResponse>('/commissions/reports', { params, signal }),

  submitPeriod: (periodId: string) =>
    apiPost<CommissionPeriodRecord>(
      `/commissions/periods/${encodeURIComponent(periodId)}/submit`,
      {},
      { successMessage: 'Commission period submitted for approval' },
    ),

  approvePeriod: (periodId: string) =>
    apiPost<CommissionPeriodRecord>(
      `/commissions/periods/${encodeURIComponent(periodId)}/approve`,
      {},
      { successMessage: 'Commission period approved and finalized' },
    ),

  getMyPerformance: (
    params?: { periodId?: string; page?: number; limit?: number; search?: string; status?: string },
    signal?: AbortSignal,
  ) =>
    apiGet<MyPerformanceResponse>('/performance/me', { params, signal }),

  getTerritoryPerformance: (
    params?: { periodId?: string; areaId?: string },
    signal?: AbortSignal,
  ) =>
    apiGet<TerritoryPerformanceResponse>('/performance/territory', { params, signal }),

  getRepAuditLedger: (
    repId: string,
    params?: { periodId?: string; page?: number; limit?: number; search?: string },
    signal?: AbortSignal,
  ) =>
    apiGet<MyPerformanceResponse>(`/performance/reps/${encodeURIComponent(repId)}`, {
      params,
      signal,
    }),
};
