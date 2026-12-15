import { beforeEach, describe, expect, it, vi } from 'vitest';
import { apiGet, apiGetPaginated, apiPost } from '../api/client';
import { supplierReturnService } from '../services/SupplierReturnService';

vi.mock('../api/client', () => ({
  apiGet: vi.fn(),
  apiGetPaginated: vi.fn(),
  apiPost: vi.fn(),
}));

const apiGetMock = vi.mocked(apiGet);
const apiGetPaginatedMock = vi.mocked(apiGetPaginated);
const apiPostMock = vi.mocked(apiPost);

describe('Purchasing Supplier Returns API integration', () => {
  beforeEach(() => vi.clearAllMocks());

  it('loads persisted supplier returns with server-side search, status, and pagination', async () => {
    const page = { data: [], meta: { total: 0, page: 2, pageSize: 20 } };
    apiGetPaginatedMock.mockResolvedValue(page);

    await expect(supplierReturnService.getReturns({
      page: 2,
      limit: 20,
      search: 'PSR-2026-000012',
      status: 'PENDING_APPROVAL',
    })).resolves.toEqual(page);

    expect(apiGetPaginatedMock).toHaveBeenCalledWith(
      '/purchasing/supplier-returns?page=2&limit=20&search=PSR-2026-000012&status=PENDING_APPROVAL',
    );
  });

  it('loads a persisted return detail by its ID', async () => {
    const detail = { id: 'return-id' };
    apiGetMock.mockResolvedValue(detail);

    await expect(supplierReturnService.getReturnById('return-id')).resolves.toEqual(detail);
    expect(apiGetMock).toHaveBeenCalledWith('/purchasing/supplier-returns/return-id');
  });

  it('creates a return using only the selected GRN, actual unit barcodes, and reason', async () => {
    const payload = {
      grnId: 'grn-id',
      reasonCategory: 'DEFECTIVE_DAMAGED' as const,
      reasonDescription: 'Damage confirmed during intake inspection',
      items: [{ productId: 'product-id', selectedBarcodes: ['DNS-UNIT-0001'] }],
    };
    const created = { id: 'return-id', status: 'PENDING_APPROVAL' };
    apiPostMock.mockResolvedValue(created);

    await expect(supplierReturnService.createReturn(payload)).resolves.toEqual(created);
    expect(apiPostMock).toHaveBeenCalledWith('/purchasing/supplier-returns', payload, {
      suppressErrorToast: true,
    });
  });

  it('uses the dedicated approval and rejection actions without calling Finance APIs', async () => {
    apiPostMock.mockResolvedValue({ id: 'return-id', status: 'APPROVED' });
    await supplierReturnService.approveReturn('return-id');
    expect(apiPostMock).toHaveBeenNthCalledWith(
      1,
      '/purchasing/supplier-returns/return-id/approve',
      {},
      { suppressErrorToast: true },
    );

    apiPostMock.mockResolvedValue({ id: 'return-id', status: 'REJECTED' });
    await supplierReturnService.rejectReturn('return-id', 'Supplier confirmed the return is not accepted.');
    expect(apiPostMock).toHaveBeenNthCalledWith(
      2,
      '/purchasing/supplier-returns/return-id/reject',
      { rejectionReason: 'Supplier confirmed the return is not accepted.' },
      { suppressErrorToast: true },
    );
  });
});
