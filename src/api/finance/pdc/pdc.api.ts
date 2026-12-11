import { apiGet, apiPost } from '../../client';
import type {
  BouncePdcPayload,
  ClearPdcPayload,
  PaginatedPdcResponse,
  PdcChequeRecord,
  PdcQueryParams,
} from './pdc.types';

export const pdcApi = {
  list: async (params?: PdcQueryParams, signal?: AbortSignal): Promise<PaginatedPdcResponse> => {
    return apiGet<PaginatedPdcResponse>('/finance/pdc', { params, signal });
  },

  getById: async (id: string, signal?: AbortSignal): Promise<PdcChequeRecord> => {
    return apiGet<PdcChequeRecord>(`/finance/pdc/${encodeURIComponent(id)}`, { signal });
  },

  clearCheque: async (
    id: string,
    payload: ClearPdcPayload,
    signal?: AbortSignal,
  ): Promise<PdcChequeRecord> => {
    return apiPost<PdcChequeRecord>(`/finance/pdc/${encodeURIComponent(id)}/clear`, payload, {
      signal,
      successMessage: 'Cheque cleared and posted to GL',
    });
  },

  bounceCheque: async (
    id: string,
    payload: BouncePdcPayload,
    signal?: AbortSignal,
  ): Promise<PdcChequeRecord> => {
    return apiPost<PdcChequeRecord>(`/finance/pdc/${encodeURIComponent(id)}/bounce`, payload, {
      signal,
      successMessage: 'Cheque marked as bounced and customer balance reopened',
    });
  },
};
