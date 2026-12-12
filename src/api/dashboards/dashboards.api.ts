import { apiGet } from '../client';
import type {
  AreaManagerDashboardResponse,
  DashboardRange,
  DirectorDashboardResponse,
  InventoryDashboardResponse,
  ManagerDashboardResponse,
  PurchasingDashboardResponse,
  SalesManagerDashboardResponse,
  SalesRepDashboardResponse,
  ShowroomManagerDashboardResponse,
} from './dashboards.types';

export const dashboardsApi = {
  getDirector: (
    params: { range?: DashboardRange; areaId?: string; refresh?: boolean } = {},
    signal?: AbortSignal,
  ) =>
    apiGet<DirectorDashboardResponse>('/dashboards/director', {
      params: {
        range: params.range ?? '30d',
        ...(params.areaId && params.areaId !== 'ALL' ? { areaId: params.areaId } : {}),
        ...(params.refresh ? { refresh: 'true' } : {}),
      },
      signal,
    }),

  getManager: (
    params: { range?: DashboardRange; refresh?: boolean } = {},
    signal?: AbortSignal,
  ) =>
    apiGet<ManagerDashboardResponse>('/dashboards/manager', {
      params: {
        range: params.range ?? '30d',
        ...(params.refresh ? { refresh: 'true' } : {}),
      },
      signal,
    }),

  getSalesManager: (
    params: { range?: DashboardRange; refresh?: boolean } = {},
    signal?: AbortSignal,
  ) =>
    apiGet<SalesManagerDashboardResponse>('/dashboards/sales-manager', {
      params: {
        range: params.range ?? '30d',
        ...(params.refresh ? { refresh: 'true' } : {}),
      },
      signal,
    }),

  getAreaManager: (params: { refresh?: boolean } = {}, signal?: AbortSignal) =>
    apiGet<AreaManagerDashboardResponse>('/dashboards/area-manager', {
      params: params.refresh ? { refresh: 'true' } : undefined,
      signal,
    }),

  getSalesRep: (params: { refresh?: boolean } = {}, signal?: AbortSignal) =>
    apiGet<SalesRepDashboardResponse>('/dashboards/sales-rep', {
      params: params.refresh ? { refresh: 'true' } : undefined,
      signal,
    }),

  getPurchasing: (params: { refresh?: boolean } = {}, signal?: AbortSignal) =>
    apiGet<PurchasingDashboardResponse>('/dashboards/purchasing', {
      params: params.refresh ? { refresh: 'true' } : undefined,
      signal,
    }),

  getShowroomManager: (params: { refresh?: boolean } = {}, signal?: AbortSignal) =>
    apiGet<ShowroomManagerDashboardResponse>('/dashboards/showroom-manager', {
      params: params.refresh ? { refresh: 'true' } : undefined,
      signal,
    }),

  getInventory: (params: { refresh?: boolean } = {}, signal?: AbortSignal) =>
    apiGet<InventoryDashboardResponse>('/dashboards/inventory', {
      params: params.refresh ? { refresh: 'true' } : undefined,
      signal,
    }),
};
