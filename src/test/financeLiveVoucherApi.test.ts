import { beforeEach, describe, expect, it, vi } from 'vitest';
import { apiGet, apiPost } from '../api/client';
import { vouchersApi } from '../api/finance/vouchers/vouchers.api';

vi.mock('../api/client', () => ({ apiGet: vi.fn(), apiPost: vi.fn() }));

describe('live Finance voucher contract', () => {
  beforeEach(() => vi.resetAllMocks());

  it('reads the server voucher registry and keeps its pagination', async () => {
    const params = { type: 'RECEIPT' as const, page: 2, limit: 20 };
    vi.mocked(apiGet).mockResolvedValue({
      items: [{ id: 'voucher-id', voucherNumber: 'RV-2026-0002', description: 'Customer receipt' }],
      meta: { total: 21, page: 2, limit: 20 },
    });

    await expect(vouchersApi.listPage(params)).resolves.toEqual({
      items: [{ id: 'voucher-id', voucherNumber: 'RV-2026-0002', narration: 'Customer receipt' }],
      meta: { total: 21, page: 2, limit: 20 },
    });
    expect(apiGet).toHaveBeenCalledWith('/finance/vouchers', { params, signal: undefined });
  });

  it('sends the backend description and cheque fields and reads the posted journal', async () => {
    vi.mocked(apiPost).mockResolvedValue({
      voucherNumber: 'RV-2026-0003',
      description: 'Cheque receipt',
      journalEntry: { entryNumber: 'JE-20261209-00001' },
    });

    const posted = await vouchersApi.create({
      type: 'RECEIPT',
      transactionDate: '2026-12-09',
      amount: 250,
      liquidAccountId: 'cheque-in-hand',
      offsetAccountId: 'income',
      narration: 'Cheque receipt',
      paymentMethod: 'CHEQUE',
      chequeNumber: 'CHQ-58',
      chequeDate: '2026-12-16',
      bankName: 'Drawer bank',
    });

    expect(apiPost).toHaveBeenCalledWith(
      '/finance/vouchers',
      {
        type: 'RECEIPT',
        transactionDate: '2026-12-09',
        amount: 250,
        liquidAccountId: 'cheque-in-hand',
        offsetAccountId: 'income',
        description: 'Cheque receipt',
        paymentMethod: 'CHEQUE',
        chequeNumber: 'CHQ-58',
        chequeDate: '2026-12-16',
        bankName: 'Drawer bank',
      },
      expect.any(Object),
    );
    expect(posted).toMatchObject({
      voucherNumber: 'RV-2026-0003',
      narration: 'Cheque receipt',
      journalEntry: { entryNumber: 'JE-20261209-00001' },
    });
  });
});
