import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowDownRight,
  ArrowUpRight,
  Ban,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  FileText,
  Key,
  Monitor,
  RefreshCw,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import { toast } from 'sonner';
import { extractErrorMessage } from '../../api/client';
import {
  useApproveCashMovement,
  useApproveDayStart,
  useCurrentDailyToken,
  useCurrentPosSession,
  useDecidePosVariance,
  useGenerateDailyToken,
  usePosCashMovements,
  usePosReconciliation,
  usePosSessions,
  usePosTerminals,
  useReconcilePosSession,
  useRejectCashMovement,
  useRejectDayStart,
  useRevokeDailyToken,
} from '../../api/pos/pos.hooks';
import type {
  CashDenominationInput,
  PosCashMovementItem,
  PosDailyTokenIssuedResponse,
  PosSessionItem,
  PosSessionStatus,
} from '../../api/pos/pos.types';
import { Badge } from '../../components/ui/badge';
import { Button } from '../../components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '../../components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '../../components/ui/dialog';
import { Input } from '../../components/ui/input';
import { useAuth } from '../../hooks/useAuth';
import { cn } from '../../utils/cn';
import { formatCurrency, formatDateTime } from '../../utils/formatters';
import {
  CashDenominationCounter,
  EMPTY_DENOMINATIONS,
  computeDenominationTotals,
} from './components/CashDenominationCounter';

type ManagerTab = 'TERMINALS' | 'TOKENS' | 'RECONCILIATION' | 'REPORTS';

function getSessionStatusBadge(status: PosSessionStatus) {
  switch (status) {
    case 'OPEN':
      return <Badge className="bg-emerald-100 text-emerald-800">OPEN</Badge>;
    case 'PENDING_DAY_START_APPROVAL':
      return <Badge className="bg-amber-100 text-amber-800">PENDING DAY START</Badge>;
    case 'PENDING_RECONCILIATION':
      return <Badge className="bg-blue-100 text-blue-800">PENDING RECONCILIATION</Badge>;
    case 'PENDING_VARIANCE_APPROVAL':
      return <Badge className="bg-rose-100 text-rose-800">VARIANCE APPROVAL</Badge>;
    case 'CLOSED':
      return <Badge className="bg-slate-100 text-slate-700">CLOSED</Badge>;
    case 'DAY_START_REJECTED':
      return <Badge className="bg-rose-100 text-rose-700">REJECTED</Badge>;
    default:
      return <Badge variant="secondary">{status}</Badge>;
  }
}

export function ShowroomManagerHub() {
  const { role } = useAuth();
  const [searchParams] = useSearchParams();
  const isShowroomManager = role === 'SHOWROOM_MANAGER' || role === 'MANAGER';
  const canApproveVariance = role === 'SALES_MANAGER' || role === 'MANAGER' || role === 'DIRECTOR';
  const requestedTab = searchParams.get('tab');
  const requestedSessionId = searchParams.get('sessionId');

  const resolveInitialTab = (): ManagerTab => {
    if (
      requestedTab === 'RECONCILIATION' ||
      (requestedSessionId && canApproveVariance)
    ) {
      return 'RECONCILIATION';
    }
    if (requestedTab === 'TERMINALS' && isShowroomManager) return 'TERMINALS';
    if (requestedTab === 'TOKENS' && isShowroomManager) return 'TOKENS';
    if (requestedTab === 'REPORTS') return 'REPORTS';
    return isShowroomManager ? 'TERMINALS' : canApproveVariance ? 'RECONCILIATION' : 'REPORTS';
  };

  const [activeTab, setActiveTab] = useState<ManagerTab>(resolveInitialTab);

  useEffect(() => {
    if (requestedTab === 'RECONCILIATION' || (requestedSessionId && canApproveVariance)) {
      setActiveTab('RECONCILIATION');
    }
  }, [requestedTab, requestedSessionId, canApproveVariance]);

  // Live Queries
  const { data: terminals = [], isLoading: loadingTerminals, refetch: refetchTerminals } =
    usePosTerminals();
  const { data: currentSessionRes, refetch: refetchCurrent } = useCurrentPosSession();
  const { data: sessionsPage, isLoading: loadingSessions, refetch: refetchSessions } =
    usePosSessions({ page: 1, limit: 30 });
  const { data: dailyTokenRes, refetch: refetchToken } = useCurrentDailyToken(isShowroomManager);
  const { data: cashMovements = [], refetch: refetchMovements } = usePosCashMovements();

  const sessions = sessionsPage?.data ?? [];
  const pendingDayStarts = sessions.filter((s) => s.status === 'PENDING_DAY_START_APPROVAL');
  const pendingCashMovements = cashMovements.filter((m) => m.status === 'PENDING_APPROVAL');
  const reconciliationQueue = sessions.filter(
    (s) =>
      s.status === 'PENDING_RECONCILIATION' ||
      s.status === 'PENDING_VARIANCE_APPROVAL' ||
      (isShowroomManager && s.status === 'OPEN'),
  );

  // Mutations
  const approveDayStart = useApproveDayStart();
  const rejectDayStart = useRejectDayStart();
  const generateToken = useGenerateDailyToken();
  const revokeToken = useRevokeDailyToken();
  const approveMovement = useApproveCashMovement();
  const rejectMovement = useRejectCashMovement();
  const reconcileSession = useReconcilePosSession();
  const decideVariance = useDecidePosVariance();

  // Day Start Modal State
  const [dayStartModalSession, setDayStartModalSession] = useState<PosSessionItem | null>(null);
  const [dayStartDenoms, setDayStartDenoms] = useState<CashDenominationInput>({
    ...EMPTY_DENOMINATIONS,
  });
  const [dayStartNotes, setDayStartNotes] = useState('');
  const [confirmZeroFloat, setConfirmZeroFloat] = useState(false);

  const [rejectDayStartSession, setRejectDayStartSession] = useState<PosSessionItem | null>(null);
  const [rejectReason, setRejectReason] = useState('');

  // Token Desk State
  const [tokenReason, setTokenReason] = useState('');
  const [issuedTokenOnce, setIssuedTokenOnce] = useState<PosDailyTokenIssuedResponse | null>(null);
  const [copiedToken, setCopiedToken] = useState(false);
  const [isRevokeModalOpen, setIsRevokeModalOpen] = useState(false);
  const [revokeReason, setRevokeReason] = useState('');

  // Cash Movement Modal State
  const [movementModalItem, setMovementModalItem] = useState<PosCashMovementItem | null>(null);
  const [movementDenoms, setMovementDenoms] = useState<CashDenominationInput>({
    ...EMPTY_DENOMINATIONS,
  });
  const [movementNotes, setMovementNotes] = useState('');
  const [rejectMovementItem, setRejectMovementItem] = useState<PosCashMovementItem | null>(null);
  const [rejectMovementReason, setRejectMovementReason] = useState('');

  // Day Close Reconciliation Modal State
  const [reconcileSessionId, setReconcileSessionId] = useState<string | null>(null);
  const { data: reconciliationDetail, isLoading: loadingReconciliation } =
    usePosReconciliation(reconcileSessionId);
  const [closingDenoms, setClosingDenoms] = useState<CashDenominationInput>({
    ...EMPTY_DENOMINATIONS,
  });
  const [varianceReason, setVarianceReason] = useState('');
  const [varianceDecisionNotes, setVarianceDecisionNotes] = useState('');

  const handleRefreshAll = () => {
    void refetchTerminals();
    void refetchCurrent();
    void refetchSessions();
    if (isShowroomManager) void refetchToken();
    void refetchMovements();
    toast.success('POS dashboard refreshed');
  };

  const handleApproveDayStart = async () => {
    if (!dayStartModalSession) return;
    const { totalAmount } = computeDenominationTotals(dayStartDenoms);
    if (totalAmount === 0 && !confirmZeroFloat) {
      toast.error('Opening float is LKR 0.00. Check "Confirm zero float" to proceed.');
      return;
    }
    try {
      await approveDayStart.mutateAsync({
        sessionId: dayStartModalSession.id,
        denominations: dayStartDenoms,
        clientCalculatedTotal: totalAmount.toFixed(4),
        confirmZeroFloat,
        approvalNotes: dayStartNotes.trim() || undefined,
      });
      toast.success(`Day Start approved (${formatCurrency(totalAmount)})`);
      setDayStartModalSession(null);
      setDayStartDenoms({ ...EMPTY_DENOMINATIONS });
      setDayStartNotes('');
      setConfirmZeroFloat(false);
    } catch (err) {
      toast.error(extractErrorMessage(err));
    }
  };

  const handleRejectDayStart = async () => {
    if (!rejectDayStartSession || rejectReason.trim().length < 5) {
      toast.error('Please enter a rejection reason (min 5 characters).');
      return;
    }
    try {
      await rejectDayStart.mutateAsync({
        sessionId: rejectDayStartSession.id,
        rejectionReason: rejectReason.trim(),
      });
      toast.success('Day Start request rejected');
      setRejectDayStartSession(null);
      setRejectReason('');
    } catch (err) {
      toast.error(extractErrorMessage(err));
    }
  };

  const handleGenerateToken = async () => {
    try {
      const res = await generateToken.mutateAsync(tokenReason.trim() || undefined);
      setIssuedTokenOnce(res);
      setTokenReason('');
      setCopiedToken(false);
      toast.success('New Daily Authorization Token issued. Previous active token invalidated.');
    } catch (err) {
      toast.error(extractErrorMessage(err));
    }
  };

  const handleRevokeToken = async () => {
    if (revokeReason.trim().length < 5) {
      toast.error('Please enter a revocation reason (min 5 characters).');
      return;
    }
    try {
      await revokeToken.mutateAsync(revokeReason.trim());
      setIssuedTokenOnce(null);
      setIsRevokeModalOpen(false);
      setRevokeReason('');
      toast.success('Daily Authorization Token revoked immediately.');
    } catch (err) {
      toast.error(extractErrorMessage(err));
    }
  };

  const handleApproveMovement = async () => {
    if (!movementModalItem) return;
    const { totalAmount } = computeDenominationTotals(movementDenoms);
    if (totalAmount <= 0) {
      toast.error('Counted cash amount must be greater than LKR 0.00.');
      return;
    }
    try {
      await approveMovement.mutateAsync({
        movementId: movementModalItem.id,
        denominations: movementDenoms,
        clientCalculatedTotal: totalAmount.toFixed(4),
        approvalNotes: movementNotes.trim() || undefined,
      });
      toast.success(`${movementModalItem.type} approved (${formatCurrency(totalAmount)})`);
      setMovementModalItem(null);
      setMovementDenoms({ ...EMPTY_DENOMINATIONS });
      setMovementNotes('');
    } catch (err) {
      toast.error(extractErrorMessage(err));
    }
  };

  const handleRejectMovement = async () => {
    if (!rejectMovementItem || rejectMovementReason.trim().length < 5) {
      toast.error('Please enter a rejection reason (min 5 characters).');
      return;
    }
    try {
      await rejectMovement.mutateAsync({
        movementId: rejectMovementItem.id,
        rejectionReason: rejectMovementReason.trim(),
      });
      toast.success('Cash movement request rejected');
      setRejectMovementItem(null);
      setRejectMovementReason('');
    } catch (err) {
      toast.error(extractErrorMessage(err));
    }
  };

  const handleSubmitReconciliation = async () => {
    if (!reconcileSessionId || !reconciliationDetail) return;
    const { totalAmount } = computeDenominationTotals(closingDenoms);
    const expected = Number(reconciliationDetail.ledgerSummary.expectedDrawerCash);
    const variance = totalAmount - expected;

    if (variance !== 0 && varianceReason.trim().length < 10) {
      toast.error('Variance reason (min 10 characters) is mandatory whenever there is a cash surplus or shortage.');
      return;
    }

    try {
      const res = await reconcileSession.mutateAsync({
        sessionId: reconcileSessionId,
        denominations: closingDenoms,
        clientCalculatedTotal: totalAmount.toFixed(4),
        varianceReason: variance !== 0 ? varianceReason.trim() : undefined,
      });
      if ((res as { escalatedToSalesManager?: boolean }).escalatedToSalesManager) {
        toast.warning('Day Close submitted with variance and escalated to Sales Manager for approval.');
      } else {
        toast.success(
          reconciliationDetail.status === 'OPEN'
            ? 'Cashier session counted and closed by the Showroom Manager.'
            : 'Day Close balanced and completed.',
        );
      }
      setReconcileSessionId(null);
      setClosingDenoms({ ...EMPTY_DENOMINATIONS });
      setVarianceReason('');
    } catch (err) {
      toast.error(extractErrorMessage(err));
    }
  };

  const handleDecideVariance = async (decision: 'APPROVE' | 'REJECT_RECOUNT') => {
    if (!reconcileSessionId) return;
    const minLen = decision === 'REJECT_RECOUNT' ? 10 : 3;
    if (varianceDecisionNotes.trim().length < minLen) {
      toast.error(`Please enter decision notes (min ${minLen} characters).`);
      return;
    }
    try {
      await decideVariance.mutateAsync({
        sessionId: reconcileSessionId,
        decision,
        decisionNotes: varianceDecisionNotes.trim(),
      });
      toast.success(
        decision === 'APPROVE'
          ? 'Cash variance approved and POS session closed.'
          : 'Recount requested from Showroom Manager.',
      );
      setReconcileSessionId(null);
      setVarianceDecisionNotes('');
    } catch (err) {
      toast.error(extractErrorMessage(err));
    }
  };

  const liveSession = currentSessionRes?.session ?? null;

  return (
    <div className="space-y-6 p-4 md:p-6">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Showroom POS Management Hub
          </h1>
          <p className="text-sm text-slate-500">
            Day Start 11-denomination float approval, Daily Auth Tokens, Cash In/Out, and Day Close Reconciliation.
          </p>
        </div>
        <Button variant="outline" size="sm" onClick={handleRefreshAll}>
          <RefreshCw className="mr-2 h-4 w-4" />
          Refresh
        </Button>
      </div>

      {/* Navigation Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-3">
        {(
          [
            {
              id: 'TERMINALS',
              label: 'Terminal & Shift Desk',
              icon: Monitor,
              badge: pendingDayStarts.length + pendingCashMovements.length,
            },
            ...(isShowroomManager
              ? [{ id: 'TOKENS' as const, label: 'Manager Auth Token', icon: Key, badge: 0 }]
              : []),
            {
              id: 'RECONCILIATION' as const,
              label: 'Day Close & Reconciliation',
              icon: ShieldCheck,
              badge: reconciliationQueue.length,
            },
            { id: 'REPORTS' as const, label: 'Shift History', icon: FileText, badge: 0 },
          ] as const
        ).map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={cn(
                'inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-sm font-medium transition-colors',
                active
                  ? 'bg-slate-900 text-white'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200',
              )}
            >
              <Icon className="h-4 w-4" />
              {tab.label}
              {tab.badge > 0 && (
                <span className="ml-1 rounded-full bg-amber-500 px-1.5 py-0.5 text-xs font-bold text-white">
                  {tab.badge}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* TAB 1: TERMINAL & SHIFT DESK */}
      {activeTab === 'TERMINALS' && (
        <div className="space-y-6">
          {/* Active Terminal & Session Summary */}
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-sm font-medium text-slate-500">
                  Registered POS Terminal
                </CardTitle>
              </CardHeader>
              <CardContent>
                {loadingTerminals ? (
                  <p className="text-sm text-slate-400">Loading terminals...</p>
                ) : terminals.length === 0 ? (
                  <p className="text-sm text-slate-500">No active POS terminals configured.</p>
                ) : (
                  terminals.map((t) => (
                    <div key={t.id} className="flex items-center justify-between">
                      <div>
                        <p className="font-semibold text-slate-900">{t.name}</p>
                        <p className="text-xs font-mono text-slate-500">{t.terminalCode}</p>
                      </div>
                      <Badge className="bg-emerald-100 text-emerald-800">{t.status}</Badge>
                    </div>
                  ))
                )}
              </CardContent>
            </Card>

            <Card className="lg:col-span-2">
              <CardHeader className="pb-2">
                <CardTitle className="flex items-center justify-between text-sm font-medium text-slate-500">
                  <span>Current Active / Pending Shift</span>
                  {liveSession && getSessionStatusBadge(liveSession.status)}
                </CardTitle>
              </CardHeader>
              <CardContent>
                {!liveSession ? (
                  <p className="text-sm text-slate-500">
                    No active or pending POS shift right now. Waiting for Cashier Day Start request.
                  </p>
                ) : (
                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                    <div>
                      <p className="text-xs text-slate-500">Session / Cashier</p>
                      <p className="font-mono text-sm font-semibold">{liveSession.sessionNumber}</p>
                      <p className="text-xs text-slate-600">{liveSession.cashier.fullName}</p>
                    </div>
                    <div>
                      <p className="text-xs text-slate-500">Opening Float</p>
                      <p className="font-mono text-sm font-semibold">
                        {formatCurrency(Number(liveSession.openingFloat))}
                      </p>
                    </div>
                    <div>
                      <p className="text-xs text-slate-500">Cash Sales / Refunds</p>
                      <p className="font-mono text-sm font-semibold text-emerald-700">
                        +{formatCurrency(Number(liveSession.cashSalesTotal))}
                      </p>
                      <p className="font-mono text-xs text-rose-600">
                        -{formatCurrency(Number(liveSession.cashRefundsTotal))}
                      </p>
                    </div>
                    <div>
                      <p className="text-xs text-slate-500">Expected Drawer Cash</p>
                      <p className="font-mono text-base font-bold text-slate-900">
                        {formatCurrency(Number(liveSession.expectedDrawerCash))}
                      </p>
                      <p className="text-[11px] text-slate-500">
                        Card: {formatCurrency(Number(liveSession.cardSalesTotal))} • Warranty:{' '}
                        {liveSession.warrantyIssuedCount}
                      </p>
                    </div>
                  </div>
                )}
              </CardContent>
            </Card>
          </div>

          {/* Pending Day Start Requests */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <Clock className="h-4 w-4 text-amber-600" />
                Pending Day Start Requests ({pendingDayStarts.length})
              </CardTitle>
            </CardHeader>
            <CardContent>
              {pendingDayStarts.length === 0 ? (
                <p className="text-sm text-slate-500">No pending Day Start requests.</p>
              ) : (
                <div className="space-y-3">
                  {pendingDayStarts.map((s) => (
                    <div
                      key={s.id}
                      className="flex flex-col justify-between gap-3 rounded-lg border border-amber-200 bg-amber-50/60 p-4 sm:flex-row sm:items-center"
                    >
                      <div className="space-y-1">
                        <div className="flex items-center gap-2">
                          <span className="font-mono font-semibold text-slate-900">
                            {s.sessionNumber}
                          </span>
                          <Badge variant="outline">{s.terminal.terminalCode}</Badge>
                          {getSessionStatusBadge(s.status)}
                        </div>
                        <p className="text-sm text-slate-700">
                          Cashier: <span className="font-medium">{s.cashier.fullName}</span> (
                          {s.cashier.email})
                        </p>
                        <p className="text-xs text-slate-500">
                          Requested at {formatDateTime(s.requestedAt)}
                        </p>
                      </div>
                      {isShowroomManager && (
                        <div className="flex gap-2">
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => {
                              setRejectDayStartSession(s);
                              setRejectReason('');
                            }}
                          >
                            <XCircle className="mr-1.5 h-4 w-4 text-rose-600" />
                            Reject
                          </Button>
                          <Button
                            size="sm"
                            onClick={() => {
                              setDayStartModalSession(s);
                              setDayStartDenoms({ ...EMPTY_DENOMINATIONS });
                              setDayStartNotes('');
                              setConfirmZeroFloat(false);
                            }}
                          >
                            <CheckCircle2 className="mr-1.5 h-4 w-4" />
                            Count Float & Approve
                          </Button>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>

          {/* Pending Midday Cash In / Cash Out Requests */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <ArrowUpRight className="h-4 w-4 text-blue-600" />
                Pending Midday Cash In / Cash Out Requests ({pendingCashMovements.length})
              </CardTitle>
            </CardHeader>
            <CardContent>
              {pendingCashMovements.length === 0 ? (
                <p className="text-sm text-slate-500">No pending Cash In / Cash Out requests.</p>
              ) : (
                <div className="space-y-3">
                  {pendingCashMovements.map((m) => (
                    <div
                      key={m.id}
                      className="flex flex-col justify-between gap-3 rounded-lg border border-slate-200 bg-white p-4 sm:flex-row sm:items-center"
                    >
                      <div className="space-y-1">
                        <div className="flex items-center gap-2">
                          <Badge
                            className={
                              m.type === 'CASH_IN'
                                ? 'bg-emerald-100 text-emerald-800'
                                : 'bg-blue-100 text-blue-800'
                            }
                          >
                            {m.type === 'CASH_IN' ? (
                              <ArrowDownRight className="mr-1 h-3.5 w-3.5" />
                            ) : (
                              <ArrowUpRight className="mr-1 h-3.5 w-3.5" />
                            )}
                            {m.type}
                          </Badge>
                          <span className="font-mono text-sm font-semibold">{m.movementNumber}</span>
                          <span className="font-mono text-sm font-bold text-slate-900">
                            {formatCurrency(Number(m.requestedAmount))}
                          </span>
                        </div>
                        <p className="text-sm text-slate-700">
                          Requested by {m.requestedBy.fullName} • {m.reason}
                        </p>
                        <p className="text-xs text-slate-500">
                          {m.session.sessionNumber} • {formatDateTime(m.requestedAt)}
                        </p>
                      </div>
                      {isShowroomManager && (
                        <div className="flex gap-2">
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => {
                              setRejectMovementItem(m);
                              setRejectMovementReason('');
                            }}
                          >
                            Reject
                          </Button>
                          <Button
                            size="sm"
                            onClick={() => {
                              setMovementModalItem(m);
                              setMovementDenoms({ ...EMPTY_DENOMINATIONS });
                              setMovementNotes('');
                            }}
                          >
                            Count & Approve
                          </Button>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      )}

      {/* TAB 2: MANAGER AUTH TOKEN DESK */}
      {activeTab === 'TOKENS' && isShowroomManager && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <Key className="h-4 w-4 text-slate-700" />
                Active Daily Authorization Token
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <p className="text-xs text-slate-500">
                Required on the Standalone POS terminal strictly for <strong>Refunds</strong>,{' '}
                <strong>Midday Cash In</strong>, and <strong>Midday Cash Out</strong>. Normal sales
                and Warranty Claim replacements do not require this token.
              </p>

              {dailyTokenRes?.active && dailyTokenRes.token ? (
                <div className="rounded-lg border border-emerald-200 bg-emerald-50/60 p-4 space-y-2">
                  <div className="flex items-center justify-between">
                    <Badge className="bg-emerald-100 text-emerald-800">ACTIVE TODAY</Badge>
                    <span className="font-mono text-xs text-slate-600">
                      Ends with ••••{dailyTokenRes.token.tokenHint}
                    </span>
                  </div>
                  <p className="text-xs text-slate-700">
                    Issued by <strong>{dailyTokenRes.token.issuedBy.fullName}</strong> at{' '}
                    {formatDateTime(dailyTokenRes.token.issuedAt)}
                  </p>
                  <p className="text-xs text-slate-500">
                    Expires at {formatDateTime(dailyTokenRes.token.expiresAt)}
                  </p>
                  <div className="pt-2">
                    <Button
                      size="sm"
                      variant="destructive"
                      onClick={() => {
                        setIsRevokeModalOpen(true);
                        setRevokeReason('');
                      }}
                    >
                      <Ban className="mr-1.5 h-4 w-4" />
                      Revoke Active Token
                    </Button>
                  </div>
                </div>
              ) : (
                <div className="rounded-lg border border-dashed border-slate-300 p-4 text-sm text-slate-500">
                  No active Daily Authorization Token for today ({dailyTokenRes?.businessDate}).
                </div>
              )}

              <div className="space-y-2 border-t border-slate-200 pt-4">
                <label className="text-xs font-medium text-slate-700">
                  Issue / Replace Daily Token Reason (Optional)
                </label>
                <div className="flex gap-2">
                  <Input
                    value={tokenReason}
                    onChange={(e) => setTokenReason(e.target.value)}
                    placeholder="e.g., Morning opening authorization key"
                  />
                  <Button onClick={handleGenerateToken} disabled={generateToken.isPending}>
                    {dailyTokenRes?.active ? 'Replace Token' : 'Generate Token'}
                  </Button>
                </div>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">One-Time Token Display</CardTitle>
            </CardHeader>
            <CardContent>
              {issuedTokenOnce ? (
                <div className="space-y-3 rounded-lg border border-amber-300 bg-amber-50 p-4">
                  <div className="flex items-center gap-2 text-xs font-semibold text-amber-800">
                    <AlertTriangle className="h-4 w-4" />
                    Copy or note this token now. It is hashed on the server and will not be shown again.
                  </div>
                  <div className="flex items-center justify-between rounded border border-amber-200 bg-white px-3 py-2">
                    <code className="font-mono text-sm font-bold text-slate-900">
                      {issuedTokenOnce.rawToken}
                    </code>
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => {
                        void navigator.clipboard.writeText(issuedTokenOnce.rawToken);
                        setCopiedToken(true);
                        toast.success('Token copied to clipboard');
                      }}
                    >
                      {copiedToken ? (
                        <Check className="h-4 w-4 text-emerald-600" />
                      ) : (
                        <Copy className="h-4 w-4" />
                      )}
                    </Button>
                  </div>
                  <p className="text-xs text-slate-600">
                    Expires: {formatDateTime(issuedTokenOnce.expiresAt)}
                  </p>
                </div>
              ) : (
                <p className="text-sm text-slate-500">
                  When you generate or replace today&apos;s Daily Authorization Token, the plaintext
                  token appears here once. Generating a replacement immediately invalidates any prior
                  token.
                </p>
              )}
            </CardContent>
          </Card>
        </div>
      )}

      {/* TAB 3: DAY CLOSE & RECONCILIATION */}
      {activeTab === 'RECONCILIATION' && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">
              Pending Day Close & Variance Approvals ({reconciliationQueue.length})
            </CardTitle>
          </CardHeader>
          <CardContent>
            {reconciliationQueue.length === 0 ? (
              <p className="text-sm text-slate-500">
                No POS sessions currently awaiting Day Close reconciliation or variance approval.
              </p>
            ) : (
              <div className="space-y-3">
                {reconciliationQueue.map((s) => (
                  <div
                    key={s.id}
                    className="flex flex-col justify-between gap-3 rounded-lg border border-slate-200 bg-white p-4 sm:flex-row sm:items-center"
                  >
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        <span className="font-mono font-semibold text-slate-900">
                          {s.sessionNumber}
                        </span>
                        {getSessionStatusBadge(s.status)}
                      </div>
                      <p className="text-sm text-slate-700">
                        Cashier: {s.cashier.fullName} • Expected Drawer Cash:{' '}
                        <strong>{formatCurrency(Number(s.expectedDrawerCash))}</strong>
                      </p>
                      {s.varianceAmount !== null && (
                        <p className="text-xs font-medium text-rose-700">
                          Submitted Closing: {formatCurrency(Number(s.actualClosingCash ?? 0))} •
                          Variance: {formatCurrency(Number(s.varianceAmount))}
                        </p>
                      )}
                    </div>
                    <Button
                      size="sm"
                      onClick={() => {
                        setReconcileSessionId(s.id);
                        setClosingDenoms({ ...EMPTY_DENOMINATIONS });
                        setVarianceReason('');
                        setVarianceDecisionNotes('');
                      }}
                    >
                      {s.status === 'OPEN'
                        ? 'Count & Close Session'
                        : s.status === 'PENDING_RECONCILIATION'
                          ? 'Count & Reconcile'
                          : 'Review Variance'}
                    </Button>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {/* TAB 4: SHIFT HISTORY */}
      {activeTab === 'REPORTS' && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">POS Shift History</CardTitle>
          </CardHeader>
          <CardContent>
            {loadingSessions ? (
              <p className="text-sm text-slate-400">Loading shift history...</p>
            ) : sessions.length === 0 ? (
              <p className="text-sm text-slate-500">No POS sessions recorded yet.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-slate-200 text-xs uppercase text-slate-500">
                    <tr>
                      <th className="py-2 pr-3">Session</th>
                      <th className="py-2 pr-3">Date</th>
                      <th className="py-2 pr-3">Cashier</th>
                      <th className="py-2 pr-3">Status</th>
                      <th className="py-2 pr-3 text-right">Opening</th>
                      <th className="py-2 pr-3 text-right">Cash Sales</th>
                      <th className="py-2 pr-3 text-right">Expected</th>
                      <th className="py-2 text-right">Variance</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {sessions.map((s) => (
                      <tr key={s.id} className="hover:bg-slate-50">
                        <td className="py-2.5 pr-3 font-mono font-medium">{s.sessionNumber}</td>
                        <td className="py-2.5 pr-3">{s.businessDate}</td>
                        <td className="py-2.5 pr-3">{s.cashier.fullName}</td>
                        <td className="py-2.5 pr-3">{getSessionStatusBadge(s.status)}</td>
                        <td className="py-2.5 pr-3 text-right font-mono">
                          {formatCurrency(Number(s.openingFloat))}
                        </td>
                        <td className="py-2.5 pr-3 text-right font-mono">
                          {formatCurrency(Number(s.cashSalesTotal))}
                        </td>
                        <td className="py-2.5 pr-3 text-right font-mono">
                          {formatCurrency(Number(s.expectedDrawerCash))}
                        </td>
                        <td className="py-2.5 text-right font-mono">
                          {s.varianceAmount !== null ? formatCurrency(Number(s.varianceAmount)) : '—'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {/* MODAL: Approve Day Start with 11-Denomination Float */}
      <Dialog
        open={Boolean(dayStartModalSession)}
        onOpenChange={(open) => !open && setDayStartModalSession(null)}
      >
        <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Approve Day Start & Count Opening Float</DialogTitle>
            <DialogDescription>
              Session {dayStartModalSession?.sessionNumber} • Cashier:{' '}
              {dayStartModalSession?.cashier.fullName}
            </DialogDescription>
          </DialogHeader>
          <CashDenominationCounter value={dayStartDenoms} onChange={setDayStartDenoms} />
          <div className="space-y-3 pt-2">
            <label className="flex items-center gap-2 text-xs text-slate-600">
              <input
                type="checkbox"
                checked={confirmZeroFloat}
                onChange={(e) => setConfirmZeroFloat(e.target.checked)}
              />
              Confirm zero opening float (only if drawer starts with LKR 0.00)
            </label>
            <Input
              value={dayStartNotes}
              onChange={(e) => setDayStartNotes(e.target.value)}
              placeholder="Optional handover notes"
            />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDayStartModalSession(null)}>
              Cancel
            </Button>
            <Button onClick={handleApproveDayStart} disabled={approveDayStart.isPending}>
              Confirm Opening Float & Open Shift
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* MODAL: Reject Day Start */}
      <Dialog
        open={Boolean(rejectDayStartSession)}
        onOpenChange={(open) => !open && setRejectDayStartSession(null)}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Reject Day Start Request</DialogTitle>
            <DialogDescription>{rejectDayStartSession?.sessionNumber}</DialogDescription>
          </DialogHeader>
          <Input
            value={rejectReason}
            onChange={(e) => setRejectReason(e.target.value)}
            placeholder="Reason for rejecting Day Start request"
          />
          <DialogFooter>
            <Button variant="outline" onClick={() => setRejectDayStartSession(null)}>
              Cancel
            </Button>
            <Button
              variant="destructive"
              onClick={handleRejectDayStart}
              disabled={rejectDayStart.isPending}
            >
              Reject Request
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* MODAL: Revoke Daily Token */}
      <Dialog open={isRevokeModalOpen} onOpenChange={setIsRevokeModalOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Revoke Active Daily Authorization Token</DialogTitle>
            <DialogDescription>
              This immediately blocks Refunds and Cash In/Out authorizations until a new token is generated.
            </DialogDescription>
          </DialogHeader>
          <Input
            value={revokeReason}
            onChange={(e) => setRevokeReason(e.target.value)}
            placeholder="Reason for revoking token"
          />
          <DialogFooter>
            <Button variant="outline" onClick={() => setIsRevokeModalOpen(false)}>
              Cancel
            </Button>
            <Button variant="destructive" onClick={handleRevokeToken} disabled={revokeToken.isPending}>
              Revoke Token
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* MODAL: Approve Midday Cash In / Cash Out with 11-Denomination Count */}
      <Dialog
        open={Boolean(movementModalItem)}
        onOpenChange={(open) => !open && setMovementModalItem(null)}
      >
        <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>
              Approve {movementModalItem?.type} ({movementModalItem?.movementNumber})
            </DialogTitle>
            <DialogDescription>
              Requested Amount: {formatCurrency(Number(movementModalItem?.requestedAmount ?? 0))} •{' '}
              {movementModalItem?.reason}
            </DialogDescription>
          </DialogHeader>
          <CashDenominationCounter value={movementDenoms} onChange={setMovementDenoms} />
          <Input
            value={movementNotes}
            onChange={(e) => setMovementNotes(e.target.value)}
            placeholder="Optional approval remarks"
          />
          <DialogFooter>
            <Button variant="outline" onClick={() => setMovementModalItem(null)}>
              Cancel
            </Button>
            <Button onClick={handleApproveMovement} disabled={approveMovement.isPending}>
              Confirm Count & Approve
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* MODAL: Reject Cash Movement */}
      <Dialog
        open={Boolean(rejectMovementItem)}
        onOpenChange={(open) => !open && setRejectMovementItem(null)}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Reject {rejectMovementItem?.movementNumber}</DialogTitle>
          </DialogHeader>
          <Input
            value={rejectMovementReason}
            onChange={(e) => setRejectMovementReason(e.target.value)}
            placeholder="Reason for rejecting cash movement"
          />
          <DialogFooter>
            <Button variant="outline" onClick={() => setRejectMovementItem(null)}>
              Cancel
            </Button>
            <Button
              variant="destructive"
              onClick={handleRejectMovement}
              disabled={rejectMovement.isPending}
            >
              Reject Request
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* MODAL: Day Close Reconciliation & Sales Manager Variance Decision */}
      <Dialog
        open={Boolean(reconcileSessionId)}
        onOpenChange={(open) => !open && setReconcileSessionId(null)}
      >
        <DialogContent className="max-w-4xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>
              Day Close Reconciliation — {reconciliationDetail?.sessionNumber ?? '...'}
            </DialogTitle>
            <DialogDescription>
              Authoritative backend cash summary and 11-denomination physical count.
            </DialogDescription>
          </DialogHeader>

          {loadingReconciliation || !reconciliationDetail ? (
            <p className="text-sm text-slate-500">Loading reconciliation summary...</p>
          ) : (
            <div className="space-y-5">
              {/* Ledger Breakdown */}
              <div className="grid grid-cols-2 gap-3 rounded-lg border border-slate-200 bg-slate-50 p-4 sm:grid-cols-3">
                <div>
                  <p className="text-xs text-slate-500">Opening Float</p>
                  <p className="font-mono text-sm font-semibold">
                    {formatCurrency(Number(reconciliationDetail.ledgerSummary.openingFloat))}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-slate-500">Approved Cash In</p>
                  <p className="font-mono text-sm font-semibold text-emerald-700">
                    +{formatCurrency(Number(reconciliationDetail.ledgerSummary.totalApprovedCashIn))}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-slate-500">Cash Sales</p>
                  <p className="font-mono text-sm font-semibold text-emerald-700">
                    +{formatCurrency(Number(reconciliationDetail.ledgerSummary.totalCashSales))}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-slate-500">Cash Refunds</p>
                  <p className="font-mono text-sm font-semibold text-rose-700">
                    -{formatCurrency(Number(reconciliationDetail.ledgerSummary.totalCashRefunds))}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-slate-500">Approved Cash Out</p>
                  <p className="font-mono text-sm font-semibold text-rose-700">
                    -{formatCurrency(Number(reconciliationDetail.ledgerSummary.totalApprovedCashOut))}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-slate-500">Expected Drawer Cash</p>
                  <p className="font-mono text-base font-bold text-slate-900">
                    {formatCurrency(Number(reconciliationDetail.ledgerSummary.expectedDrawerCash))}
                  </p>
                </div>
              </div>

              {/* Prior Attempts History */}
              {reconciliationDetail.reconciliationAttempts.length > 0 && (
                <div className="space-y-2">
                  <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                    Reconciliation Attempt History
                  </h4>
                  {reconciliationDetail.reconciliationAttempts.map((a) => (
                    <div
                      key={a.id}
                      className="rounded border border-slate-200 bg-white p-3 text-xs space-y-1"
                    >
                      <div className="flex items-center justify-between font-semibold">
                        <span>
                          Attempt #{a.attemptNumber} by {a.submittedBy.fullName}
                        </span>
                        <Badge variant="outline">{a.decision}</Badge>
                      </div>
                      <p>
                        Expected: {formatCurrency(Number(a.expectedDrawerCash))} • Actual:{' '}
                        {formatCurrency(Number(a.actualClosingCash))} • Variance:{' '}
                        <strong>{formatCurrency(Number(a.varianceAmount))}</strong> ({a.varianceType})
                      </p>
                      {a.varianceReason && <p className="text-slate-600">Reason: {a.varianceReason}</p>}
                      {a.decisionNotes && (
                        <p className="text-slate-600">Manager Note: {a.decisionNotes}</p>
                      )}
                    </div>
                  ))}
                </div>
              )}

              {/* Showroom Manager Closing Count Form */}
              {(reconciliationDetail.status === 'OPEN' ||
                reconciliationDetail.status === 'PENDING_RECONCILIATION') &&
                isShowroomManager && (
                <div className="space-y-3 border-t border-slate-200 pt-4">
                  <CashDenominationCounter
                    value={closingDenoms}
                    onChange={setClosingDenoms}
                    expectedAmount={Number(reconciliationDetail.ledgerSummary.expectedDrawerCash)}
                  />
                  <div className="space-y-1">
                    <label className="text-xs font-medium text-slate-700">
                      Variance Reason (Mandatory if Actual ≠ Expected)
                    </label>
                    <Input
                      value={varianceReason}
                      onChange={(e) => setVarianceReason(e.target.value)}
                      placeholder="Explain any cash shortage or surplus (min 10 characters)"
                    />
                  </div>
                  <div className="flex justify-end gap-2">
                    <Button variant="outline" onClick={() => setReconcileSessionId(null)}>
                      Cancel
                    </Button>
                    <Button
                      onClick={handleSubmitReconciliation}
                      disabled={reconcileSession.isPending}
                    >
                      {reconciliationDetail.status === 'OPEN' ? 'Count & Close Session' : 'Submit Closing Count'}
                    </Button>
                  </div>
                </div>
              )}

              {/* Variance Decision Form (Manager / Director / Sales Manager) */}
              {reconciliationDetail.status === 'PENDING_VARIANCE_APPROVAL' && canApproveVariance && (
                <div className="space-y-3 rounded-xl border border-emerald-200 bg-emerald-50/40 p-4">
                  <div className="flex items-center justify-between gap-2">
                    <label className="text-xs font-bold text-slate-800">
                      Variance Decision Notes
                    </label>
                    <Badge className="bg-emerald-100 text-emerald-800 border-emerald-200 text-[10px]">
                      Authorized Decision
                    </Badge>
                  </div>
                  <Input
                    value={varianceDecisionNotes}
                    onChange={(e) => setVarianceDecisionNotes(e.target.value)}
                    placeholder="Enter approval notes or recount instructions"
                    className="bg-white"
                  />
                  <div className="flex flex-wrap justify-end gap-2 pt-1">
                    <Button
                      variant="outline"
                      onClick={() => handleDecideVariance('REJECT_RECOUNT')}
                      disabled={decideVariance.isPending}
                      className="border-rose-300 text-rose-700 hover:bg-rose-50 font-semibold gap-1.5"
                    >
                      <XCircle className="h-4 w-4" />
                      <span>Request Recount</span>
                    </Button>
                    <Button
                      onClick={() => handleDecideVariance('APPROVE')}
                      disabled={decideVariance.isPending}
                      className="bg-emerald-600 hover:bg-emerald-700 text-white font-bold shadow-sm gap-1.5 px-5"
                    >
                      <CheckCircle2 className="h-4 w-4" />
                      <span>Approve Variance &amp; Close Shift</span>
                    </Button>
                  </div>
                </div>
              )}
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
