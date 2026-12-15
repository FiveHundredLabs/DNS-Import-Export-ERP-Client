import { beforeEach, describe, expect, it, vi } from 'vitest';
import { apiGetPaginated, apiPost } from '../api/client';
import {
  listSupplierReturnDebitNotes,
  postSupplierReturnDebitNote,
} from '../api/finance/supplier-return-debit-notes/supplier-return-debit-notes.api';
import { inventoryApi } from '../api/inventory/inventory.api';

vi.mock('../api/client', () => ({
  apiGet: vi.fn(),
  apiGetPaginated: vi.fn(),
  apiPost: vi.fn(),
}));

const apiGetPaginatedMock = vi.mocked(apiGetPaginated);
const apiPostMock = vi.mocked(apiPost);

describe('Damaged Stock Supplier Returns & Debit Notes API integration', () => {
  beforeEach(() => vi.clearAllMocks());

  it('lists damaged-stock supplier returns via the existing debit-note register endpoint', async () => {
    const page = { data: [], meta: { total: 0, page: 2, pageSize: 20 } };
    apiGetPaginatedMock.mockResolvedValue(page);

    await expect(
      listSupplierReturnDebitNotes(2, 'PENDING_FINANCE_REVIEW'),
    ).resolves.toEqual(page);

    expect(apiGetPaginatedMock).toHaveBeenCalledWith(
      '/finance/supplier-return-debit-notes/register?page=2&pageSize=20&status=PENDING_FINANCE_REVIEW',
      { signal: undefined },
    );
  });

  it('lists pending damaged-stock supplier returns from the inventory endpoint', async () => {
    apiGetPaginatedMock.mockResolvedValue({ data: [], meta: { total: 0, page: 1, pageSize: 20 } });

    await inventoryApi.getPendingSupplierReturns({ page: 1, pageSize: 20 });

    expect(apiGetPaginatedMock).toHaveBeenCalledWith(
      '/inventory/damaged/supplier-returns?page=1&pageSize=20',
      { signal: undefined },
    );
  });

  it('posts a supplier return debit note with the selected settlement option', async () => {
    const posted = { id: 'dn-1', noteNumber: 'DN-2026-0001' };
    apiPostMock.mockResolvedValue(posted);

    await expect(
      postSupplierReturnDebitNote('return-id', 'PAYABLE_CREDIT'),
    ).resolves.toEqual(posted);

    expect(apiPostMock).toHaveBeenCalledWith(
      '/finance/supplier-return-debit-notes/return-id/post',
      { settlement: 'PAYABLE_CREDIT' },
      { suppressErrorToast: true },
    );
  });
});
