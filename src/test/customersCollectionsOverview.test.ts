import { describe, it, expect, vi, beforeEach } from 'vitest';
import { customersApi } from '../api/customers/customers.api';
import { apiClient } from '../api/client';

describe('customersApi.getCollectionsOverview', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('unwraps SuccessResponseInterceptor paginated shape { data: [...], meta } and computes KPI totals', async () => {
    vi.spyOn(apiClient, 'get').mockResolvedValueOnce({
      data: {
        success: true,
        statusCode: 200,
        data: [
          {
            id: 'f9f6f954-5600-4d93-bdc6-1c49c1c480ef',
            customerCode: 'SO-LH-00002',
            companyName: 'Liyanage Hardweare and Enterprises Pvt Ltd',
            displayName: 'Liyange Hardware',
            contactPerson: 'Liyange Hardware',
            whatsappNumber: '+94713044381',
            primaryContactNumber: '+94713044381',
            creditLimit: 1000000,
            creditPeriod: 45,
            area: { id: 'area-1', areaName: 'SOUTH' },
            salesRep: { id: 'rep-1', fullName: 'DNS Colombo Sales Representative', displayName: 'Colombo' },
            outstandingInvoiceCount: 3,
            totalInvoiced: 31565.5,
            totalCollected: 0,
            pendingApprovalAmount: 0,
            approvedPaidAmount: 0,
            totalOutstanding: 31565.5,
            uncollectedBalance: 31565.5,
            overdue: 0,
            nearDue: 0,
            partiallyCollectedBalance: 0,
          },
        ],
        meta: { total: 1, page: 1, limit: 20, totalPages: 1 },
      },
    } as any);

    const res = await customersApi.getCollectionsOverview({ page: 1, limit: 20, onlyWithOutstanding: true });

    expect(res.data).toHaveLength(1);
    expect(res.data[0].displayName).toBe('Liyange Hardware');
    expect(res.data[0].totalOutstanding).toBe(31565.5);
    expect(res.data[0].uncollectedBalance).toBe(31565.5);
    expect(res.meta).toEqual({ total: 1, page: 1, limit: 20, totalPages: 1 });
    expect(res.kpi.totalOutstanding).toBe(31565.5);
    expect(res.kpi.uncollectedBalance).toBe(31565.5);
    expect(res.kpi.totalInvoiced).toBe(31565.5);
    expect(res.permissions.canCollect).toBe(true);
  });

  it('preserves nested { data: { data, meta, kpi, permissions } } shape when present', async () => {
    vi.spyOn(apiClient, 'get').mockResolvedValueOnce({
      data: {
        success: true,
        statusCode: 200,
        data: {
          data: [],
          meta: { total: 0, page: 1, limit: 20, totalPages: 1 },
          kpi: {
            totalInvoiced: 100,
            totalCollected: 50,
            pendingApprovalAmount: 10,
            approvedPaidAmount: 40,
            totalOutstanding: 60,
            uncollectedBalance: 50,
            overdue: 20,
            nearDue: 10,
          },
          permissions: { canCollect: false },
        },
      },
    } as any);

    const res = await customersApi.getCollectionsOverview();

    expect(res.data).toEqual([]);
    expect(res.kpi.totalOutstanding).toBe(60);
    expect(res.permissions.canCollect).toBe(false);
  });
});
