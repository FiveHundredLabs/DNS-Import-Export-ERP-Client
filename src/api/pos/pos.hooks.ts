import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { posApi } from './pos.api';
import type {
  CashDenominationInput,
  PosCashMovementStatus,
  PosSessionStatus,
} from './pos.types';

export const posKeys = {
  all: ['pos'] as const,
  terminals: () => [...posKeys.all, 'terminals'] as const,
  currentSession: (terminalCode?: string) =>
    [...posKeys.all, 'currentSession', terminalCode ?? 'DEFAULT'] as const,
  sessions: (params?: Record<string, unknown>) => [...posKeys.all, 'sessions', params] as const,
  dailyToken: () => [...posKeys.all, 'dailyToken'] as const,
  cashMovements: (params?: Record<string, unknown>) =>
    [...posKeys.all, 'cashMovements', params] as const,
  reconciliation: (sessionId: string) => [...posKeys.all, 'reconciliation', sessionId] as const,
};

export function usePosTerminals() {
  return useQuery({
    queryKey: posKeys.terminals(),
    queryFn: () => posApi.getTerminals(),
  });
}

export function useCurrentPosSession(terminalCode?: string) {
  return useQuery({
    queryKey: posKeys.currentSession(terminalCode),
    queryFn: () => posApi.getCurrentSession(terminalCode),
    refetchInterval: 15_000,
  });
}

export function usePosSessions(params?: {
  status?: PosSessionStatus;
  businessDate?: string;
  page?: number;
  limit?: number;
}) {
  return useQuery({
    queryKey: posKeys.sessions(params),
    queryFn: () => posApi.listSessions(params),
    refetchInterval: 15_000,
  });
}

export function useCurrentDailyToken(enabled = true) {
  return useQuery({
    queryKey: posKeys.dailyToken(),
    queryFn: () => posApi.getCurrentDailyToken(),
    enabled,
  });
}

export function usePosCashMovements(params?: {
  sessionId?: string;
  status?: PosCashMovementStatus;
}) {
  return useQuery({
    queryKey: posKeys.cashMovements(params),
    queryFn: () => posApi.listCashMovements(params),
    refetchInterval: 15_000,
  });
}

export function usePosReconciliation(sessionId: string | null) {
  return useQuery({
    queryKey: posKeys.reconciliation(sessionId ?? ''),
    queryFn: () => posApi.getReconciliationSummary(sessionId!),
    enabled: Boolean(sessionId),
  });
}

export function useApproveDayStart() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (vars: {
      sessionId: string;
      denominations: CashDenominationInput;
      clientCalculatedTotal?: string;
      confirmZeroFloat?: boolean;
      approvalNotes?: string;
    }) => {
      const { sessionId, ...body } = vars;
      return posApi.approveDayStart(sessionId, body);
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: posKeys.all });
    },
  });
}

export function useRejectDayStart() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (vars: { sessionId: string; rejectionReason: string }) =>
      posApi.rejectDayStart(vars.sessionId, vars.rejectionReason),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: posKeys.all });
    },
  });
}

export function useGenerateDailyToken() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (reason?: string) => posApi.generateDailyToken(reason),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: posKeys.dailyToken() });
    },
  });
}

export function useRevokeDailyToken() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (reason: string) => posApi.revokeDailyToken(reason),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: posKeys.dailyToken() });
    },
  });
}

export function useApproveCashMovement() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (vars: {
      movementId: string;
      denominations: CashDenominationInput;
      clientCalculatedTotal?: string;
      approvalNotes?: string;
    }) => {
      const { movementId, ...body } = vars;
      return posApi.approveCashMovement(movementId, body);
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: posKeys.all });
    },
  });
}

export function useRejectCashMovement() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (vars: { movementId: string; rejectionReason: string }) =>
      posApi.rejectCashMovement(vars.movementId, vars.rejectionReason),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: posKeys.all });
    },
  });
}

export function useReconcilePosSession() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (vars: {
      sessionId: string;
      denominations: CashDenominationInput;
      clientCalculatedTotal?: string;
      varianceReason?: string;
    }) => {
      const { sessionId, ...body } = vars;
      return posApi.reconcileSession(sessionId, body);
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: posKeys.all });
      void qc.invalidateQueries({ queryKey: ['approvals'] });
    },
  });
}

export function useDecidePosVariance() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (vars: {
      sessionId: string;
      decision: 'APPROVE' | 'REJECT_RECOUNT';
      decisionNotes: string;
    }) => {
      const { sessionId, ...body } = vars;
      return posApi.decideVariance(sessionId, body);
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: posKeys.all });
      void qc.invalidateQueries({ queryKey: ['approvals'] });
    },
  });
}
