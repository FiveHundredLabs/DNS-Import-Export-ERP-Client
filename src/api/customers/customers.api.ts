import { apiClient, apiGetPaginated, apiGet, apiPost, apiPatch, apiDelete } from '../client';
import type {
  Customer,
  CreateCustomerStep1Payload,
  CompleteCustomerStep2Payload,
  EvaluateOnboardingTermsParams,
  OnboardingTermsEvaluationResponse,
  UpdateCustomerPayload,
  UpdateCommercialTermsPayload,
  CustomerApprovalActionPayload,
  UpdateCustomerStatusPayload,
  CustomerFinancialsResponse,
  CustomerActivitiesResponse,
  CustomerOutstandingItem,
  CustomerCollectionsOverviewItem,
  CustomerCollectionsOverviewQuery,
  CustomerCollectionsOverviewResponse,
  ListCustomersParams,
  PaginatedCustomersResponse,
} from './customers.types';

export const customersApi = {
  listCustomers: async (
    params?: ListCustomersParams,
    signal?: AbortSignal,
  ): Promise<PaginatedCustomersResponse> => {
    const query = new URLSearchParams();
    if (params?.page) query.set('page', String(params.page));
    // Enforce backend @Max(100) limit
    if (params?.pageSize) query.set('pageSize', String(Math.min(params.pageSize, 100)));
    if (params?.search) query.set('search', params.search);
    if (params?.status) query.set('status', params.status);
    if (params?.customerType) query.set('customerType', params.customerType);
    if (params?.areaId) query.set('areaId', params.areaId);
    if (params?.salesRepId) query.set('salesRepId', params.salesRepId);
    if (params?.areaManagerId) query.set('areaManagerId', params.areaManagerId);
    if (params?.approvalStage) query.set('approvalStage', params.approvalStage);
    if (params?.approvalStages?.length) query.set('approvalStages', params.approvalStages.join(','));
    if (params?.loyaltyLevel) query.set('loyaltyLevel', params.loyaltyLevel);
    if (params?.sortBy) query.set('sortBy', params.sortBy);
    if (params?.sortOrder) query.set('sortOrder', params.sortOrder);

    const qs = query.toString();
    const url = `/customers${qs ? `?${qs}` : ''}`;
    const result = await apiGetPaginated<Customer>(url, { signal });
    return {
      data: result.data,
      meta: {
        ...result.meta,
        totalPages: Math.max(1, Math.ceil(result.meta.total / (result.meta.pageSize || 20))),
      },
    };
  },

  getCustomerById: async (id: string, signal?: AbortSignal): Promise<Customer> => {
    return apiGet<Customer>(`/customers/${id}`, { signal, suppressErrorToast: true });
  },

  getCustomerFinancials: async (
    id: string,
    signal?: AbortSignal,
  ): Promise<CustomerFinancialsResponse> => {
    return apiGet<CustomerFinancialsResponse>(`/customers/${id}/financials`, {
      signal,
      suppressErrorToast: true,
    });
  },

  getCustomerActivities: async (
    id: string,
    limit = 50,
    signal?: AbortSignal,
  ): Promise<CustomerActivitiesResponse> => {
    const response = await apiClient.get(`/customers/${id}/activities`, {
      params: { limit },
      signal,
      suppressErrorToast: true,
    });
    const raw = response.data as Record<string, any>;
    const payload =
      raw?.data && !Array.isArray(raw.data) && Array.isArray(raw.data.data)
        ? raw.data
        : raw;
    const items = Array.isArray(payload?.data)
      ? payload.data
      : Array.isArray(raw?.data)
        ? raw.data
        : [];
    const rawMeta = payload?.meta ?? raw?.meta ?? {};
    return {
      data: items,
      meta: {
        total: Number(rawMeta.total ?? items.length) || 0,
        limit: Number(rawMeta.limit ?? limit) || limit,
      },
    };
  },

  getOutstandingsGrouped: async (
    signal?: AbortSignal,
  ): Promise<Record<string, CustomerOutstandingItem>> => {
    return apiGet<Record<string, CustomerOutstandingItem>>('/customers/outstandings/grouped', {
      signal,
      suppressErrorToast: true,
    });
  },

  getCollectionsOverview: async (
    params: CustomerCollectionsOverviewQuery = {},
    signal?: AbortSignal,
  ): Promise<CustomerCollectionsOverviewResponse> => {
    const response = await apiClient.get('/customers/collections-overview', {
      params,
      signal,
      suppressErrorToast: true,
    });
    const raw = response.data as Record<string, any>;
    const payload =
      raw?.data && !Array.isArray(raw.data) && Array.isArray(raw.data.data)
        ? raw.data
        : raw;
    const items: CustomerCollectionsOverviewItem[] = Array.isArray(payload?.data)
      ? payload.data
      : Array.isArray(raw?.data)
        ? raw.data
        : [];
    const rawMeta = payload?.meta ?? raw?.meta ?? {};
    const limit = Number(rawMeta.limit ?? params.limit ?? 20) || 20;
    const total = Number(rawMeta.total ?? items.length) || 0;
    const page = Number(rawMeta.page ?? params.page ?? 1) || 1;
    const totalPages = Number(rawMeta.totalPages ?? Math.max(1, Math.ceil(total / limit))) || 1;

    const computedKpi = items.reduce(
      (acc, item) => ({
        totalInvoiced: acc.totalInvoiced + (Number(item.totalInvoiced) || 0),
        totalCollected: acc.totalCollected + (Number(item.totalCollected) || 0),
        pendingApprovalAmount:
          acc.pendingApprovalAmount + (Number(item.pendingApprovalAmount) || 0),
        approvedPaidAmount: acc.approvedPaidAmount + (Number(item.approvedPaidAmount) || 0),
        totalOutstanding: acc.totalOutstanding + (Number(item.totalOutstanding) || 0),
        uncollectedBalance: acc.uncollectedBalance + (Number(item.uncollectedBalance) || 0),
        overdue: acc.overdue + (Number(item.overdue) || 0),
        nearDue: acc.nearDue + (Number(item.nearDue) || 0),
        pendingDue: acc.pendingDue + (Number(item.pendingDue) || 0),
      }),
      {
        totalInvoiced: 0,
        totalCollected: 0,
        pendingApprovalAmount: 0,
        approvedPaidAmount: 0,
        totalOutstanding: 0,
        uncollectedBalance: 0,
        overdue: 0,
        nearDue: 0,
        pendingDue: 0,
      },
    );

    const statusCounts = rawMeta.statusCounts ??
      payload?.statusCounts ?? {
        all: total,
        overdue: items.filter((i) => i.overdue > 0).length,
        nearDue: items.filter((i) => i.nearDue > 0).length,
        pending: items.filter((i) => (i.pendingDue ?? 0) > 0).length,
        partiallyPaid: items.filter((i) => i.collectionStatuses?.includes('PARTIALLY_PAID')).length,
        fullyPaid: items.filter((i) => i.collectionStatuses?.includes('FULLY_PAID')).length,
      };

    return {
      data: items,
      meta: { total, page, limit, totalPages },
      kpi: rawMeta.kpi ?? payload?.kpi ?? computedKpi,
      statusCounts,
      permissions: rawMeta.permissions ?? payload?.permissions ?? { canCollect: true },
    };
  },

  updateCustomer: async (
    id: string,
    payload: UpdateCustomerPayload,
    signal?: AbortSignal,
  ): Promise<Customer> => {
    return apiPatch<Customer>(`/customers/${id}`, payload, {
      signal,
      successMessage: 'Customer updated successfully',
    });
  },

  createCustomerStep1: async (
    payload: CreateCustomerStep1Payload,
    signal?: AbortSignal,
  ): Promise<Customer> => {
    return apiPost<Customer>('/customers/onboarding/step-1', payload, {
      signal,
      successMessage: 'Customer draft created successfully',
    });
  },

  evaluateOnboardingTerms: async (
    params: EvaluateOnboardingTermsParams,
    signal?: AbortSignal,
  ): Promise<OnboardingTermsEvaluationResponse> => {
    const query = new URLSearchParams();
    if (params.creditPeriod !== undefined && Number.isFinite(params.creditPeriod)) {
      query.set('creditPeriod', String(Math.max(0, Math.floor(params.creditPeriod))));
    }
    if (params.creditLimit !== undefined && Number.isFinite(params.creditLimit)) {
      query.set('creditLimit', String(Math.max(0, params.creditLimit)));
    }
    if (params.loyaltyLevel) {
      query.set('loyaltyLevel', params.loyaltyLevel);
    }
    const qs = query.toString();
    return apiGet<OnboardingTermsEvaluationResponse>(
      `/customers/onboarding/evaluate-terms${qs ? `?${qs}` : ''}`,
      { signal, suppressErrorToast: true },
    );
  },

  completeCustomerStep2: async (
    id: string,
    payload: CompleteCustomerStep2Payload,
    signal?: AbortSignal,
  ): Promise<Customer> => {
    const cleanPayload = {
      ...payload,
      salesRepId: payload.salesRepId?.trim() ? payload.salesRepId.trim() : undefined,
    };
    return apiPatch<Customer>(`/customers/${id}/onboarding/step-2`, cleanPayload, {
      signal,
    });
  },

  updateCommercialTerms: async (
    id: string,
    payload: UpdateCommercialTermsPayload,
    signal?: AbortSignal,
  ): Promise<Customer> => {
    return apiPatch<Customer>(`/customers/${id}/commercial-terms`, payload, {
      signal,
      successMessage: 'Commercial terms updated successfully',
    });
  },

  approveCustomer: async (
    id: string,
    payload?: CustomerApprovalActionPayload,
    signal?: AbortSignal,
  ): Promise<Customer> => {
    const reason = payload?.reason ?? payload?.comments;
    const body: Record<string, unknown> = {};
    if (reason !== undefined) body.reason = reason;
    if (payload?.updates && Object.keys(payload.updates).length > 0) {
      body.updates = payload.updates;
    }
    return apiPost<Customer>(`/customers/${id}/approve`, body, {
      signal,
      successMessage: 'Customer approved successfully',
    });
  },

  rejectCustomer: async (
    id: string,
    payload?: CustomerApprovalActionPayload,
    signal?: AbortSignal,
  ): Promise<Customer> => {
    const reason = payload?.reason ?? payload?.comments;
    const body = reason !== undefined ? { reason } : {};
    return apiPost<Customer>(`/customers/${id}/reject`, body, {
      signal,
      successMessage: 'Customer rejected',
    });
  },

  updateCustomerStatus: async (
    id: string,
    payload: UpdateCustomerStatusPayload,
    signal?: AbortSignal,
  ): Promise<Customer> => {
    return apiPatch<Customer>(`/customers/${id}/status`, payload, {
      signal,
      suppressErrorToast: true,
      successMessage: `Customer status updated to ${payload.status}`,
    });
  },

  deleteCustomer: async (id: string, signal?: AbortSignal): Promise<void> => {
    return apiDelete<void>(`/customers/${id}`, {
      signal,
      successMessage: 'Customer deleted successfully',
    });
  },
};
