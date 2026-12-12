import { apiGetPaginated, apiPost } from '../../client';
import type {
  PendingSupplierReturn,
  SupplierReturnDebitNote,
  SupplierReturnSettlement,
} from '../../inventory/inventory.types';

const path = '/finance/supplier-return-debit-notes';

export function listSupplierReturnDebitNotes(
  page: number,
  status: PendingSupplierReturn['financeStatus'] | 'ALL',
  signal?: AbortSignal,
) {
  const query = new URLSearchParams({ page: String(page), pageSize: '20' });
  if (status !== 'ALL') query.set('status', status);
  return apiGetPaginated<PendingSupplierReturn>(`${path}/register?${query}`, { signal });
}

export function postSupplierReturnDebitNote(returnId: string, settlement: SupplierReturnSettlement) {
  return apiPost<SupplierReturnDebitNote>(`${path}/${returnId}/post`, { settlement }, {
    suppressErrorToast: true,
  });
}
