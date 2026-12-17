import { apiGet, apiPost } from '../client';

export type PosSessionStatus = 'OPEN' | 'CLOSED';
export type PosPaymentMethod = 'CASH' | 'CARD' | 'BANK_TRANSFER' | 'CHEQUE' | 'SPLIT';
export type PosCashMovementType = 'CASH_IN' | 'CASH_OUT' | 'HANDOVER';
export type PosRefundTender = 'CASH' | 'CARD';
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
  openSession: (payload: { terminalCode?: string; openingBalance: number; notes?: string }) =>
    apiPost('/pos/sessions/open', payload),

  listSessions: <T = unknown>(status?: PosSessionStatus) =>
    apiGet<T>('/pos/finance-register/sessions', { params: status ? { status } : undefined }),

  getSession: <T = unknown>(id: string) =>
    apiGet<T>(`/pos/finance-register/sessions/${id}`),

  recordCashMovement: (
    sessionId: string,
    payload: { type: PosCashMovementType; amount: number; reason: string; referenceNumber?: string },
  ) => apiPost(`/pos/finance-register/sessions/${sessionId}/cash-movements`, payload),

  closeSession: (sessionId: string, payload: { actualCash: number; notes?: string }) =>
    apiPost(`/pos/sessions/${sessionId}/close`, payload),

  checkout: (payload: PosCheckoutPayload) =>
    apiPost('/pos/transactions/checkout', payload),

  listTransactions: <T = unknown>(sessionId?: string) =>
    apiGet<T>('/pos/transactions', { params: sessionId ? { sessionId } : undefined }),

  getTransaction: (id: string) =>
    apiGet(`/pos/transactions/${id}`),

  voidTransaction: (id: string, reason: string) =>
    apiPost(`/pos/transactions/${id}/void`, { reason }),

  refundTransaction: (
    id: string,
    payload: {
      reason: string;
      tender: PosRefundTender;
      items: Array<{ transactionItemId: string; condition: PosRefundCondition; quantity?: number }>;
    },
  ) => apiPost(`/pos/transactions/${id}/refund`, payload),
};
