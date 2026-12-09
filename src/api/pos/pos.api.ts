import { apiGet, apiGetPaginated, apiPost } from '../client';
import type {
  CashDenominationInput,
  PosCashMovementItem,
  PosCashMovementStatus,
  PosCurrentSessionResponse,
  PosDailyTokenCurrentResponse,
  PosDailyTokenIssuedResponse,
  PosReconciliationSummary,
  PosSessionItem,
  PosSessionStatus,
  PosTerminal,
} from './pos.types';

function createIdempotencyHeaders() {
  const key =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID()
      : `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
  return { headers: { 'Idempotency-Key': key } };
}

export const posApi = {
  getTerminals: () => apiGet<PosTerminal[]>('/pos/terminals'),

  getCurrentSession: (terminalCode?: string) =>
    apiGet<PosCurrentSessionResponse>('/pos/sessions/current', {
      params: terminalCode ? { terminalCode } : undefined,
    }),

  listSessions: (params?: {
    status?: PosSessionStatus;
    businessDate?: string;
    page?: number;
    limit?: number;
  }) => apiGetPaginated<PosSessionItem>('/pos/sessions', { params }),

  approveDayStart: (
    sessionId: string,
    payload: {
      denominations: CashDenominationInput;
      clientCalculatedTotal?: string;
      confirmZeroFloat?: boolean;
      approvalNotes?: string;
    },
  ) =>
    apiPost<Record<string, unknown>>(
      `/pos/sessions/${sessionId}/approve-day-start`,
      payload,
      createIdempotencyHeaders(),
    ),

  rejectDayStart: (sessionId: string, rejectionReason: string) =>
    apiPost<Record<string, unknown>>(`/pos/sessions/${sessionId}/reject-day-start`, {
      rejectionReason,
    }),

  getCurrentDailyToken: () => apiGet<PosDailyTokenCurrentResponse>('/pos/tokens/daily/current'),

  generateDailyToken: (reason?: string) =>
    apiPost<PosDailyTokenIssuedResponse>(
      '/pos/tokens/daily',
      reason ? { reason } : {},
      createIdempotencyHeaders(),
    ),

  revokeDailyToken: (reason: string) =>
    apiPost<Record<string, unknown>>('/pos/tokens/daily/revoke', { reason }),

  listCashMovements: (params?: { sessionId?: string; status?: PosCashMovementStatus }) =>
    apiGet<PosCashMovementItem[]>('/pos/cash-movements', { params }),

  approveCashMovement: (
    movementId: string,
    payload: {
      denominations: CashDenominationInput;
      clientCalculatedTotal?: string;
      approvalNotes?: string;
    },
  ) =>
    apiPost<Record<string, unknown>>(
      `/pos/cash-movements/${movementId}/approve`,
      payload,
      createIdempotencyHeaders(),
    ),

  rejectCashMovement: (movementId: string, rejectionReason: string) =>
    apiPost<Record<string, unknown>>(`/pos/cash-movements/${movementId}/reject`, {
      rejectionReason,
    }),

  getReconciliationSummary: (sessionId: string) =>
    apiGet<PosReconciliationSummary>(`/pos/sessions/${sessionId}/reconciliation`),

  reconcileSession: (
    sessionId: string,
    payload: {
      denominations: CashDenominationInput;
      clientCalculatedTotal?: string;
      varianceReason?: string;
    },
  ) =>
    apiPost<Record<string, unknown>>(
      `/pos/sessions/${sessionId}/reconcile`,
      payload,
      createIdempotencyHeaders(),
    ),

  decideVariance: (
    sessionId: string,
    payload: { decision: 'APPROVE' | 'REJECT_RECOUNT'; decisionNotes: string },
  ) =>
    apiPost<Record<string, unknown>>(
      `/pos/sessions/${sessionId}/variance-decision`,
      payload,
      createIdempotencyHeaders(),
    ),
};
