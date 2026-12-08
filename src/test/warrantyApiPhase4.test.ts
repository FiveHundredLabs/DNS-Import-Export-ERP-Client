import { describe, it, expect, vi, beforeEach } from 'vitest';
import { warrantyApi } from '../api/warranty/warranty.api';
import { apiClient } from '../api/client';

describe('warrantyApi (Phase 4)', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('unwraps SuccessResponseInterceptor paginated overview response cleanly', async () => {
    vi.spyOn(apiClient, 'get').mockResolvedValueOnce({
      data: {
        success: true,
        statusCode: 200,
        data: [
          {
            customerId: 'c-1',
            productId: 'p-1',
            customer: {
              id: 'c-1',
              customerCode: 'C-001',
              companyName: 'Liyanage Hardware',
              displayName: 'Liyanage Hardware',
              primaryContactNumber: '+94711111111',
              areaName: 'SOUTH',
              salesRepName: 'Rep One',
            },
            product: { id: 'p-1', name: 'Welder 200A', sku: 'SKU-1', warrantyPeriodMonths: 12 },
            invoices: [{ invoiceId: 'inv-1', invoiceNumber: 'INV-1', invoiceDate: '2026-12-01' }],
            unitsSoldCount: 10,
            registeredCount: 6,
            pendingCount: 4,
            summaryText: '10 units purchased, 6 warranty notes registered, 4 warranty registrations pending.',
            units: [],
          },
        ],
        meta: { total: 1, page: 1, limit: 20, totalPages: 1 },
      },
    } as any);

    const res = await warrantyApi.getOverview({ page: 1, limit: 20, onlyPending: true });
    expect(res.data).toHaveLength(1);
    expect(res.data[0].pendingCount).toBe(4);
    expect(res.summary.totalUnitsSold).toBe(10);
    expect(res.summary.totalRegistered).toBe(6);
    expect(res.summary.totalPending).toBe(4);
  });
});
