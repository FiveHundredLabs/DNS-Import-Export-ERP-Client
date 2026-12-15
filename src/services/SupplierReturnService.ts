import { apiGet, apiGetPaginated, apiPost } from '../api/client';
import type { SupplierReturn, CreateSupplierReturnDTO, SupplierReturnStatus } from '../types/purchasing';

export interface SupplierReturnListQuery {
  page?: number;
  limit?: number;
  search?: string;
  status?: SupplierReturnStatus;
}

export interface SupplierReturnPage {
  data: SupplierReturn[];
  meta: { total: number; page: number; pageSize: number };
}

class SupplierReturnService {
  async getReturns(query: SupplierReturnListQuery = {}): Promise<SupplierReturnPage> {
    const params = new URLSearchParams();
    params.set('page', String(query.page ?? 1));
    params.set('limit', String(query.limit ?? 20));
    if (query.search?.trim()) params.set('search', query.search.trim());
    if (query.status) params.set('status', query.status);
    return apiGetPaginated<SupplierReturn>(`/purchasing/supplier-returns?${params.toString()}`);
  }

  getReturnById(id: string): Promise<SupplierReturn> {
    return apiGet<SupplierReturn>(`/purchasing/supplier-returns/${encodeURIComponent(id)}`);
  }

  createReturn(payload: CreateSupplierReturnDTO): Promise<SupplierReturn> {
    return apiPost<SupplierReturn>('/purchasing/supplier-returns', payload, { suppressErrorToast: true });
  }

  approveReturn(id: string): Promise<SupplierReturn> {
    return apiPost<SupplierReturn>(`/purchasing/supplier-returns/${encodeURIComponent(id)}/approve`, {}, {
      suppressErrorToast: true,
    });
  }

  rejectReturn(id: string, rejectionReason: string): Promise<SupplierReturn> {
    return apiPost<SupplierReturn>(`/purchasing/supplier-returns/${encodeURIComponent(id)}/reject`, {
      rejectionReason,
    }, { suppressErrorToast: true });
  }
}

export const supplierReturnService = new SupplierReturnService();
