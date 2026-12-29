import { apiGet, apiPost } from '../../client';
import type { FreightBalance, FinanceVoucher, CreateVoucherPayload, VoucherQueryParams } from './vouchers.types';

type VoucherResponse = Omit<FinanceVoucher, 'narration'> & { description: string };
type VoucherPage = { items: VoucherResponse[]; meta: { total: number; page: number; limit: number } };

function fromApi({ description, ...voucher }: VoucherResponse): FinanceVoucher {
  return { ...voucher, narration: description };
}

export const vouchersApi = {
  freight(signal?: AbortSignal) {
    return apiGet<FreightBalance[]>('/finance/vouchers/freight', { signal });
  },

  async listPage(params?: VoucherQueryParams, signal?: AbortSignal) {
    const page = await apiGet<VoucherPage>('/finance/vouchers', { params, signal });
    return { items: page.items.map(fromApi), meta: page.meta };
  },

  async list(params?: VoucherQueryParams, signal?: AbortSignal): Promise<FinanceVoucher[]> {
    return (await vouchersApi.listPage(params, signal)).items;
  },

  async getById(id: string, signal?: AbortSignal): Promise<FinanceVoucher> {
    return fromApi(await apiGet<VoucherResponse>(`/finance/vouchers/${id}`, { signal, suppressErrorRedirect: true, suppressErrorToast: true }));
  },

  async create(payload: CreateVoucherPayload, signal?: AbortSignal): Promise<FinanceVoucher> {
    const { narration, ...fields } = payload;
    const voucher = await apiPost<VoucherResponse>('/finance/vouchers', { ...fields, description: narration }, {
      signal,
      successMessage: 'Voucher posted successfully',
    });
    return fromApi(voucher);
  },
};
