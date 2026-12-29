import { apiClient, type ApiSuccessResponse } from '../client';

export interface AuditLogActor {
  id: string;
  fullName: string;
  displayName?: string | null;
  email: string;
  profileImage?: string | null;
  role?: {
    code: string;
    name: string;
  } | null;
}

export interface AuditLogEntry {
  id: string;
  actorUserId?: string | null;
  action: string;
  entityType: string;
  entityId?: string | null;
  before?: Record<string, unknown> | null;
  after?: Record<string, unknown> | null;
  requestId?: string | null;
  ip?: string | null;
  createdAt: string;
  title?: string;
  description?: string;
  category?: string;
  entityLabel?: string;
  actor?: AuditLogActor | null;
}

export interface AuditLogQueryParams {
  page?: number;
  limit?: number;
  action?: string;
  entityType?: string;
  actorUserId?: string;
  category?: string;
  search?: string;
}

export interface AuditLogListResponse {
  data: AuditLogEntry[];
  meta: {
    total: number;
    page: number;
    limit: number;
    totalPages: number;
    fromDate?: string;
    toDate?: string;
  };
}

export const auditApi = {
  list: async (
    params: AuditLogQueryParams = {},
    signal?: AbortSignal,
  ): Promise<AuditLogListResponse> => {
    const response = await apiClient.get<ApiSuccessResponse<AuditLogEntry[]>>('/audit-logs', {
      params,
      signal,
    });
    const rows = Array.isArray(response.data.data) ? response.data.data : [];
    const rawMeta = (response.data.meta ?? {}) as Partial<AuditLogListResponse['meta']>;
    return {
      data: rows,
      meta: {
        total: rawMeta.total ?? rows.length,
        page: rawMeta.page ?? 1,
        limit: rawMeta.limit ?? 25,
        totalPages: rawMeta.totalPages ?? 1,
        fromDate: rawMeta.fromDate,
        toDate: rawMeta.toDate,
      },
    };
  },
};
