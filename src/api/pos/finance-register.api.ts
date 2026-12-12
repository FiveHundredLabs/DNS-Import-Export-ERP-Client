import { apiClient } from '../axios';

export type PosSessionStatus = 'OPEN' | 'CLOSED';
export type PosPaymentMethod = 'CASH' | 'CARD' | 'BANK_TRANSFER' | 'CHEQUE' | 'SPLIT';
export type PosCashMovementType = 'CASH_IN' | 'CASH_OUT' | 'HANDOVER';
export type PosRefundCondition = 'RESTOCKABLE' | 'DAMAGED';

export interface PosCheckoutItemPayload {
  productId: string;
  barcode: string;
  unitPrice: number;
  discountPercentage?: number;
  taxPercentage?: number;
}

export interface PosCheckoutPayload {
  requestId?: string;
  sessionId: string;
  customerId?: string;
  customerName?: string;
  items: PosCheckoutItemPayload[];
  paymentMethod: PosPaymentMethod;
  cashTendered?: number;
  cashAmount?: number;
  cardAmount?: number;
  bankTransferAmount?: number;
  chequeAmount?: number;
  chequeNumber?: string;
  chequeBankName?: string;
  chequeDate?: string;
}

export const financePosApi = {
  openSession: async (payload: { terminalCode?: string; openingBalance: number; notes?: string }) => {
    const { data } = await apiClient.post('/pos/sessions/open', payload);
    return data;
  },

  listSessions: async (status?: PosSessionStatus) => {
    const { data } = await apiClient.get('/pos/finance-register/sessions', {
      params: status ? { status } : undefined,
    });
    return data;
  },

  getSession: async (id: string) => {
    const { data } = await apiClient.get(`/pos/finance-register/sessions/${id}`);
    return data;
  },

  recordCashMovement: async (
    sessionId: string,
    payload: { type: PosCashMovementType; amount: number; reason: string; referenceNumber?: string },
  ) => {
    const { data } = await apiClient.post(`/pos/finance-register/sessions/${sessionId}/cash-movements`, payload);
    return data;
  },

  closeSession: async (sessionId: string, payload: { actualCash: number; notes?: string }) => {
    const { data } = await apiClient.post(`/pos/sessions/${sessionId}/close`, payload);
    return data;
  },

  checkout: async (payload: PosCheckoutPayload) => {
    const { data } = await apiClient.post('/pos/transactions/checkout', payload);
    return data;
  },

  listTransactions: async (sessionId?: string) => {
    const { data } = await apiClient.get('/pos/transactions', {
      params: sessionId ? { sessionId } : undefined,
    });
    return data;
  },

  getTransaction: async (id: string) => {
    const { data } = await apiClient.get(`/pos/transactions/${id}`);
    return data;
  },

  voidTransaction: async (id: string, reason: string) => {
    const { data } = await apiClient.post(`/pos/transactions/${id}/void`, { reason });
    return data;
  },

  refundTransaction: async (
    id: string,
    payload: {
      reason: string;
      items: Array<{ transactionItemId: string; condition: PosRefundCondition; quantity?: number }>;
    },
  ) => {
    const { data } = await apiClient.post(`/pos/transactions/${id}/refund`, payload);
    return data;
  },
};
