import { useAuthorizedQuery } from '../useAuthorizedQuery';
import { dashboardsApi } from './dashboards.api';
import type { DashboardRange } from './dashboards.types';

export const dashboardQueryKeys = {
  all: ['dashboards'] as const,
  director: (range: DashboardRange, areaId: string) =>
    [...dashboardQueryKeys.all, 'director', range, areaId] as const,
  manager: (range: DashboardRange) =>
    [...dashboardQueryKeys.all, 'manager', range] as const,
  salesManager: (range: DashboardRange) =>
    [...dashboardQueryKeys.all, 'sales-manager', range] as const,
  areaManager: () => [...dashboardQueryKeys.all, 'area-manager'] as const,
  salesRep: () => [...dashboardQueryKeys.all, 'sales-rep'] as const,
  purchasing: () => [...dashboardQueryKeys.all, 'purchasing'] as const,
  showroomManager: () => [...dashboardQueryKeys.all, 'showroom-manager'] as const,
  inventory: () => [...dashboardQueryKeys.all, 'inventory'] as const,
};

export function useDirectorDashboard(range: DashboardRange = '30d', areaId: string = 'ALL') {
  return useAuthorizedQuery({
    queryKey: dashboardQueryKeys.director(range, areaId),
    queryFn: ({ signal }) => dashboardsApi.getDirector({ range, areaId }, signal),
    allowedRoles: ['DIRECTOR'],
    staleTime: 30_000,
    refetchOnWindowFocus: true,
  });
}

export function useManagerDashboard(range: DashboardRange = '30d') {
  return useAuthorizedQuery({
    queryKey: dashboardQueryKeys.manager(range),
    queryFn: ({ signal }) => dashboardsApi.getManager({ range }, signal),
    allowedRoles: ['MANAGER'],
    staleTime: 30_000,
    refetchOnWindowFocus: true,
  });
}

export function useSalesManagerDashboardLive(range: DashboardRange = '30d') {
  return useAuthorizedQuery({
    queryKey: dashboardQueryKeys.salesManager(range),
    queryFn: ({ signal }) => dashboardsApi.getSalesManager({ range }, signal),
    allowedRoles: ['SALES_MANAGER'],
    staleTime: 30_000,
    refetchOnWindowFocus: true,
  });
}

export function useAreaManagerDashboard() {
  return useAuthorizedQuery({
    queryKey: dashboardQueryKeys.areaManager(),
    queryFn: ({ signal }) => dashboardsApi.getAreaManager({}, signal),
    allowedRoles: ['AREA_MANAGER'],
    staleTime: 25_000,
    refetchOnWindowFocus: true,
  });
}

export function useSalesRepDashboard() {
  return useAuthorizedQuery({
    queryKey: dashboardQueryKeys.salesRep(),
    queryFn: ({ signal }) => dashboardsApi.getSalesRep({}, signal),
    allowedRoles: ['SALES_REP'],
    staleTime: 25_000,
    refetchOnWindowFocus: true,
  });
}

export function usePurchasingDashboard() {
  return useAuthorizedQuery({
    queryKey: dashboardQueryKeys.purchasing(),
    queryFn: ({ signal }) => dashboardsApi.getPurchasing({}, signal),
    allowedRoles: ['PURCHASING_OFFICER', 'PURCHASING_MANAGER'],
    staleTime: 25_000,
    refetchOnWindowFocus: true,
  });
}

export function useShowroomManagerDashboard() {
  return useAuthorizedQuery({
    queryKey: dashboardQueryKeys.showroomManager(),
    queryFn: ({ signal }) => dashboardsApi.getShowroomManager({}, signal),
    allowedRoles: ['SHOWROOM_MANAGER'],
    staleTime: 15_000,
    refetchOnWindowFocus: true,
  });
}

export function useInventoryDashboard() {
  return useAuthorizedQuery({
    queryKey: dashboardQueryKeys.inventory(),
    queryFn: ({ signal }) => dashboardsApi.getInventory({}, signal),
    allowedRoles: ['STOCK_KEEPER', 'STOCK_MANAGER'],
    staleTime: 25_000,
    refetchOnWindowFocus: true,
  });
}
