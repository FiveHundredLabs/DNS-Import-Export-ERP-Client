import { Link } from 'react-router-dom';
import { canReviewFinanceCommissions } from '../../rules/permissions';
import React, { useEffect, useState } from 'react';
import { useAuth } from '../../hooks/useAuth';
import {
  COMMISSION_ROLES,
  COMMISSION_ROLE_DESCRIPTIONS,
  COMMISSION_ROLE_LABELS,
  CommissionRoleCode,
  CommissionScenarioType,
  CommissionScopeType,
  ROLE_ALLOWED_SCENARIOS,
  ROLE_ALLOWED_SCOPES,
} from '../../api/commissions/commissions.types';
import {
  useCommissionConfigs,
  useCommissionPeriodSchedule,
  useCommissionPeriods,
  useDeactivateCommissionConfig,
  useUpdateCommissionPeriodSchedule,
  useUpsertCommissionConfig,
} from '../../api/commissions/commissions.hooks';
import { extractErrorMessage } from '../../api/client';
import { COMMISSION_SCENARIO_INFO } from '../../types/commissionConfig';
import { formatCurrency } from '../../utils/formatters';
import { Card, CardContent, CardHeader, CardTitle } from '../../components/ui/card';
import { Button } from '../../components/ui/button';
import { ConfirmButton } from '../../components/ui/confirm-button';
import { Input } from '../../components/ui/input';
import { Badge } from '../../components/ui/badge';
import {
  Dialog,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '../../components/ui/dialog';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '../../components/ui/table';
import { CommissionSalesTargetsPanel } from './CommissionSalesTargetsPanel';
import { CommissionReportTab } from './CommissionReportTab';
import { toast } from 'sonner';
import {
  Award,
  Banknote,
  Calendar,
  CheckCircle2,
  Edit2,
  Info,
  Layers,
  Lock,
  Plus,
  ShieldAlert,
  Sliders,
  Target,
  Trash2,
  Users,
} from 'lucide-react';

interface LocalTier {
  id: string;
  tierLabel: string;
  minSalesAmount: number;
  commissionReward: number;
}

const DEFAULT_TIERS: LocalTier[] = [
  { id: 't1', tierLabel: 'Tier 1: Above LKR 100k', minSalesAmount: 100000, commissionReward: 2500 },
  { id: 't2', tierLabel: 'Tier 2: Above LKR 250k', minSalesAmount: 250000, commissionReward: 7500 },
  { id: 't3', tierLabel: 'Tier 3: Above LKR 500k', minSalesAmount: 500000, commissionReward: 18000 },
];

export function CommissionConfigPage() {
  const { role } = useAuth();

  const canAccess =
    role === 'DIRECTOR' ||
    role === 'MANAGER' ||
    role === 'SALES_MANAGER' ||
    role === 'FINANCE_MANAGER';
  const canEditConfig = role === 'DIRECTOR' || role === 'MANAGER';
  const canManageTargets = role === 'DIRECTOR' || role === 'MANAGER';
  const canReviewInFinance =
    canReviewFinanceCommissions(role) && role !== 'DIRECTOR' && role !== 'MANAGER';

  const [activeTab, setActiveTab] = useState<'config' | 'reports'>(
    canEditConfig ? 'config' : 'reports',
  );

  const { data: periods = [] } = useCommissionPeriods(canAccess);
  const { data: periodSchedule, isLoading: scheduleLoading, isError: scheduleError, refetch: refetchSchedule } =
    useCommissionPeriodSchedule(canEditConfig);
  const updatePeriodSchedule = useUpdateCommissionPeriodSchedule();
  const [selectedPeriodId, setSelectedPeriodId] = useState('');
  const [recurringDay, setRecurringDay] = useState<number | ''>('');

  useEffect(() => {
    if (periodSchedule?.recurringDayOfMonth) {
      setRecurringDay(periodSchedule.recurringDayOfMonth);
    }
  }, [periodSchedule?.recurringDayOfMonth]);

  useEffect(() => {
    if (!canEditConfig && activeTab !== 'reports') {
      setActiveTab('reports');
    }
  }, [canEditConfig, activeTab]);

  useEffect(() => {
    if (!selectedPeriodId && periods.length > 0) {
      const open = periods.find((p) => p.status === 'OPEN');
      setSelectedPeriodId((open ?? periods[0]).id);
    }
  }, [periods, selectedPeriodId]);

  const { data: configsData, isLoading: configsLoading } = useCommissionConfigs(
    undefined,
    canAccess && canEditConfig,
  );
  const upsertConfig = useUpsertCommissionConfig();
  const deactivateConfig = useDeactivateCommissionConfig();

  // Form state
  const [selectedRole, setSelectedRole] = useState<CommissionRoleCode>('SALES_REP');
  const [scopeType, setScopeType] = useState<CommissionScopeType>('INDIVIDUAL');
  const [activeScenario, setActiveScenario] = useState<CommissionScenarioType>('COLLECTION_BASED');
  const [collectionPercentage, setCollectionPercentage] = useState<number>(2.5);
  const [targetSalesAmount, setTargetSalesAmount] = useState<number>(500000);
  const [targetCommissionPercentage, setTargetCommissionPercentage] = useState<number>(3.0);
  const [applyOnSurplusOnly, setApplyOnSurplusOnly] = useState<boolean>(true);
  const [tiers, setTiers] = useState<LocalTier[]>(DEFAULT_TIERS);

  // Tier modal
  const [tierModalOpen, setTierModalOpen] = useState(false);
  const [editingTierId, setEditingTierId] = useState<string | null>(null);
  const [tierMinSales, setTierMinSales] = useState<number>(100000);
  const [tierReward, setTierReward] = useState<number>(2500);
  const [tierLabel, setTierLabel] = useState('');

  // Reset scope & scenario defaults when role changes
  const handleSelectRole = (nextRole: CommissionRoleCode) => {
    setSelectedRole(nextRole);
    const allowedScopes = ROLE_ALLOWED_SCOPES[nextRole];
    setScopeType(allowedScopes[0]);
    const allowedScenarios = ROLE_ALLOWED_SCENARIOS[nextRole];
    if (!allowedScenarios.includes(activeScenario)) {
      setActiveScenario(allowedScenarios[0]);
    }
  };

  // Sync form from matching existing role-wide scheme if found
  useEffect(() => {
    const items = configsData?.items ?? [];
    const match = items.find(
      (s) =>
        s.roleCode === selectedRole &&
        s.scopeType === scopeType &&
        !s.targetUserId &&
        !s.targetAreaId,
    );

    if (match) {
      setActiveScenario(match.activeScenario);
      setCollectionPercentage(match.collectionPercentage ?? 2.5);
      setTargetSalesAmount(match.targetSalesAmount ?? 500000);
      setTargetCommissionPercentage(match.targetCommissionPercentage ?? 3.0);
      setApplyOnSurplusOnly(match.applyOnSurplusOnly);
      if (match.tiers && match.tiers.length > 0) {
        setTiers(
          match.tiers.map((t, idx) => ({
            id: t.id || `tier-${idx}`,
            tierLabel: t.tierLabel,
            minSalesAmount: t.minSalesAmount,
            commissionReward: t.commissionReward,
          })),
        );
      }
    }
  }, [configsData, selectedRole, scopeType]);

  const handleSaveScheme = async () => {
    if (!canEditConfig) return;
    if (activeScenario === 'TIER_BASED' && tiers.length === 0) {
      toast.error('Add at least one tier for Tier-Based commission.');
      return;
    }

    await upsertConfig.mutateAsync({
      roleCode: selectedRole,
      scopeType,
      activeScenario,
      collectionPercentage:
        activeScenario === 'COLLECTION_BASED' ? Number(collectionPercentage) : undefined,
      targetSalesAmount:
        activeScenario === 'TARGET_BASED' ? Number(targetSalesAmount) : undefined,
      targetCommissionPercentage:
        activeScenario === 'TARGET_BASED' ? Number(targetCommissionPercentage) : undefined,
      applyOnSurplusOnly: activeScenario === 'TARGET_BASED' ? applyOnSurplusOnly : undefined,
      tiers:
        activeScenario === 'TIER_BASED'
          ? tiers.map((t) => ({
              tierLabel: t.tierLabel,
              minSalesAmount: Number(t.minSalesAmount),
              commissionReward: Number(t.commissionReward),
            }))
          : undefined,
    });
  };

  const handleSaveRecurringDay = async () => {
    if (typeof recurringDay !== 'number' || recurringDay < 1 || recurringDay > 28) {
      toast.error('Choose a monthly cutoff day from 1 to 28.');
      return;
    }
    try {
      const result = await updatePeriodSchedule.mutateAsync({ recurringDayOfMonth: recurringDay });
      setSelectedPeriodId(result.currentPeriod.id);
    } catch (error) {
      toast.error(extractErrorMessage(error) || 'Could not save the monthly commission cutoff.');
    }
  };

  const handleSaveTier = () => {
    if (tierMinSales < 0 || tierReward < 0) {
      toast.error('Tier amounts cannot be negative.');
      return;
    }
    const label = tierLabel.trim() || `Tier: Sales ≥ ${formatCurrency(tierMinSales)}`;
    const next = [...tiers];
    if (editingTierId) {
      const idx = next.findIndex((t) => t.id === editingTierId);
      if (idx !== -1) {
        next[idx] = { ...next[idx], tierLabel: label, minSalesAmount: tierMinSales, commissionReward: tierReward };
      }
    } else {
      next.push({
        id: `tier-${Date.now()}`,
        tierLabel: label,
        minSalesAmount: tierMinSales,
        commissionReward: tierReward,
      });
    }
    next.sort((a, b) => a.minSalesAmount - b.minSalesAmount);
    setTiers(next);
    setTierModalOpen(false);
  };

  if (!canAccess) {
    return (
      <div className="p-8 max-w-2xl mx-auto text-center space-y-4">
        <div className="h-14 w-14 rounded-2xl bg-rose-50 text-rose-600 mx-auto flex items-center justify-center">
          <ShieldAlert className="h-7 w-7" />
        </div>
        <h1 className="text-xl font-bold text-slate-900">Restricted Access</h1>
        <p className="text-sm text-slate-500 leading-relaxed">
          Commission Configuration and Period Reports are restricted to Director, Manager, Sales
          Manager, and Finance Manager roles.
        </p>
      </div>
    );
  }

  const allowedScopes = ROLE_ALLOWED_SCOPES[selectedRole];
  const allowedScenarios = ROLE_ALLOWED_SCENARIOS[selectedRole];
  const allSchemes = configsData?.items ?? [];

  return (
    <div className="space-y-6 pb-20">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b border-slate-200/80 pb-5">
        <div className="flex items-center gap-2.5">
          <div className="h-10 w-10 rounded-xl bg-primary/10 text-primary flex items-center justify-center shadow-xs">
            <Award className="h-5 w-5" />
          </div>
            <div>
              <h1 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight flex items-center gap-2">
                {canEditConfig
                  ? 'Commission Configuration & Reports'
                  : 'Commission Calculations & Period Reports'}
                {!canEditConfig && (
                  <Badge variant="outline" className="text-[10px] gap-1 text-slate-600">
                    <Lock className="h-3 w-3" /> View-Only
                  </Badge>
                )}
              </h1>
              <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
                {canEditConfig
                  ? 'Role-scoped commission schemes, configurable periods, and sales targets.'
                  : 'Review employee commission calculations, formulas, and period breakdown details.'}
              </p>
            </div>
          </div>

          {canEditConfig && (
            <div className="flex items-center gap-1.5 p-1 bg-slate-100 rounded-xl border border-slate-200/80 self-start sm:self-auto">
              <button
                type="button"
                onClick={() => setActiveTab('config')}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                  activeTab === 'config'
                    ? 'bg-white text-primary shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Sliders className="h-3.5 w-3.5" />
                Schemes
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('reports')}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                  activeTab === 'reports'
                    ? 'bg-white text-primary shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Calendar className="h-3.5 w-3.5" />
                Reports
              </button>
            </div>
          )}
      </div>

      {/* TAB 1: SCHEMES (Director & Manager only) */}
      {canEditConfig && activeTab === 'config' && (
        <div className="space-y-6">
          <Card className="border border-slate-200/90 shadow-sm">
            <CardHeader className="p-4 sm:p-5 pb-3">
              <CardTitle className="text-sm font-bold text-slate-900 flex items-center gap-2">
                <Calendar className="h-4 w-4 text-primary" />
                Monthly commission cutoff
              </CardTitle>
              <p className="text-xs text-slate-500 mt-1">
                Periods run from the selected day to the same day next month. Finance can review the
                previous period on each cutoff date. Dates use Sri Lanka business time.
              </p>
            </CardHeader>
            <CardContent className="p-4 sm:p-5 pt-0">
              {scheduleError ? (
                <div className="flex flex-col sm:flex-row sm:items-center gap-3 text-xs text-rose-700" role="alert">
                  <span>Could not load the saved commission cutoff.</span>
                  <Button type="button" size="sm" variant="outline" onClick={() => void refetchSchedule()}>
                    Try again
                  </Button>
                </div>
              ) : (
                <div className="flex flex-col sm:flex-row sm:items-end gap-3">
                  <div className="w-full sm:max-w-xs">
                    <label htmlFor="commission-recurring-day" className="block text-xs font-semibold text-slate-700 mb-1.5">
                      Period starts on day
                    </label>
                    <select
                      id="commission-recurring-day"
                      value={recurringDay}
                      onChange={(event) => setRecurringDay(event.target.value ? Number(event.target.value) : '')}
                      disabled={scheduleLoading || updatePeriodSchedule.isPending}
                      className="w-full h-9 px-3 text-sm rounded-lg border border-slate-200 bg-white disabled:bg-slate-50"
                    >
                      <option value="">Select a day (1–28)</option>
                      {Array.from({ length: 28 }, (_, index) => index + 1).map((day) => (
                        <option key={day} value={day}>{day}{day === 1 ? 'st' : day === 2 ? 'nd' : day === 3 ? 'rd' : 'th'} of each month</option>
                      ))}
                    </select>
                  </div>
                  <Button
                    type="button"
                    size="sm"
                    onClick={() => void handleSaveRecurringDay()}
                    disabled={
                      scheduleLoading || updatePeriodSchedule.isPending || typeof recurringDay !== 'number' ||
                      recurringDay === periodSchedule?.recurringDayOfMonth
                    }
                  >
                    {updatePeriodSchedule.isPending ? 'Saving…' : 'Save cutoff day'}
                  </Button>
                  {periodSchedule?.recurringDayOfMonth && (
                    <span className="text-xs text-slate-500 sm:ml-auto">
                      Current setting: day {periodSchedule.recurringDayOfMonth} each month
                      {periodSchedule.isDefault ? ' (Default)' : ''} · Auto-submits at 9:30 AM (Asia/Colombo)
                    </span>
                  )}
                </div>
              )}
            </CardContent>
          </Card>

          {/* Next Period Effective-Date Notice */}
          <div className="p-3.5 rounded-xl border border-blue-200 bg-blue-50/70 text-xs text-blue-900 flex items-start gap-2.5">
            <Info className="h-4 w-4 text-blue-600 shrink-0 mt-0.5" />
            <div>
              <strong>Effective-Date Policy:</strong> New or modified commission schemes take effect
              from the start of the <strong>next commission period</strong> (
              <span className="font-mono font-bold">
                {configsData?.nextEffectiveFrom ?? 'Next Period Start'}
              </span>
              ), keeping the current period’s rules intact. Newly added employees under an existing
              active role scheme start earning from their join date.
            </div>
          </div>

          {/* 5 Role Cards */}
          <div>
            <span className="text-xs font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1.5 mb-2.5">
              <Users className="h-3.5 w-3.5 text-primary" />
              Select Role to Configure
            </span>
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5">
              {COMMISSION_ROLES.map((r) => {
                const isSelected = selectedRole === r;
                const count = allSchemes.filter((s) => s.roleCode === r).length;
                return (
                  <button
                    key={r}
                    type="button"
                    onClick={() => handleSelectRole(r)}
                    className={`p-3.5 rounded-xl border text-left transition-all flex flex-col justify-between min-h-[88px] ${
                      isSelected
                        ? 'border-primary ring-2 ring-primary/20 bg-primary/5 shadow-xs'
                        : 'border-slate-200 bg-white hover:border-slate-300'
                    }`}
                  >
                    <div>
                      <div className="text-xs font-black text-slate-900">
                        {COMMISSION_ROLE_LABELS[r]}
                      </div>
                      <p className="text-[10px] text-slate-400 line-clamp-2 mt-0.5">
                        {COMMISSION_ROLE_DESCRIPTIONS[r]}
                      </p>
                    </div>
                    <div className="mt-2 pt-2 border-t border-slate-100 flex items-center justify-between text-[10px]">
                      <span className="text-slate-400 font-semibold">Schemes:</span>
                      <Badge variant="outline" className="text-[10px] px-1.5 py-0">
                        {count} configured
                      </Badge>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Configuration Card */}
          <Card className="border border-slate-200/90 shadow-sm">
            <CardHeader className="bg-slate-50/70 border-b border-slate-100 p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <div>
                <CardTitle className="text-base font-black text-slate-900">
                  Configure: {COMMISSION_ROLE_LABELS[selectedRole]}
                </CardTitle>
                <p className="text-xs text-slate-500 mt-0.5">
                  Assign mutually exclusive scope and calculation scenario.
                </p>
              </div>
              {canEditConfig && (
                <Button
                  type="button"
                  size="sm"
                  onClick={handleSaveScheme}
                  disabled={upsertConfig.isPending}
                  className="text-xs h-8 px-4 gap-1.5 font-bold"
                >
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  {upsertConfig.isPending ? 'Saving...' : 'Schedule / Save Scheme'}
                </Button>
              )}
            </CardHeader>

            <CardContent className="p-5 space-y-6">
              {/* Role-Aware Scope Selection */}
              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200/80 space-y-3">
                <span className="block text-xs font-bold uppercase tracking-wider text-slate-600">
                  Applicable Scope
                </span>

                {allowedScopes.length > 1 ? (
                  <div className="flex flex-wrap gap-2">
                    {allowedScopes.map((sc) => (
                      <button
                        key={sc}
                        type="button"
                        disabled={!canEditConfig}
                        onClick={() => setScopeType(sc)}
                        className={`px-3.5 py-2 rounded-lg border text-xs font-bold transition-all ${
                          scopeType === sc
                            ? 'border-primary bg-primary text-white'
                            : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-100'
                        }`}
                      >
                        {sc === 'INDIVIDUAL'
                          ? `Individual ${COMMISSION_ROLE_LABELS[selectedRole]}`
                          : sc === 'AREA'
                            ? 'Entire Assigned Area'
                            : 'Company-Wide Sales'}
                      </button>
                    ))}
                  </div>
                ) : (
                  <Badge variant="outline" className="text-xs bg-white">
                    {scopeType === 'INDIVIDUAL'
                      ? `Individual ${COMMISSION_ROLE_LABELS[selectedRole]}`
                      : 'Showroom Sales (POS)'}
                  </Badge>
                )}

                <p className="text-[11px] text-slate-600">
                  Once configured for <strong>{COMMISSION_ROLE_LABELS[selectedRole]}</strong>, this
                  scheme automatically applies to all existing users in this role and any new users
                  added in the future (from their join date).
                </p>
              </div>

              {/* 3 Scenario Cards */}
              <div>
                <span className="block text-xs font-bold uppercase tracking-wider text-slate-600 mb-2.5">
                  Calculation Scenario
                </span>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  {(['COLLECTION_BASED', 'TIER_BASED', 'TARGET_BASED'] as const).map((sc) => {
                    const isAllowed = allowedScenarios.includes(sc);
                    const isSelected = activeScenario === sc;
                    const info = COMMISSION_SCENARIO_INFO[sc];
                    return (
                      <div
                        key={sc}
                        onClick={() => {
                          if (isAllowed && canEditConfig) setActiveScenario(sc);
                        }}
                        className={`p-4 rounded-xl border transition-all ${
                          !isAllowed
                            ? 'border-slate-200 bg-slate-100/70 opacity-60 cursor-not-allowed'
                            : isSelected
                              ? 'border-primary ring-2 ring-primary/20 bg-primary/[0.03] cursor-pointer'
                              : 'border-slate-200 bg-white hover:border-slate-300 cursor-pointer'
                        }`}
                      >
                        <div className="flex items-center justify-between mb-1.5">
                          <span className="text-xs font-black text-slate-900 flex items-center gap-1.5">
                            {sc === 'COLLECTION_BASED' ? (
                              <Banknote className="h-4 w-4 text-emerald-600" />
                            ) : sc === 'TIER_BASED' ? (
                              <Layers className="h-4 w-4 text-blue-600" />
                            ) : (
                              <Target className="h-4 w-4 text-purple-600" />
                            )}
                            {info.badge}
                          </span>
                          {!isAllowed ? (
                            <Badge variant="outline" className="text-[9px]">
                              Sales Rep / AM Only
                            </Badge>
                          ) : (
                            <input
                              type="radio"
                              readOnly
                              checked={isSelected}
                              className="h-4 w-4 text-primary"
                            />
                          )}
                        </div>
                        <p className="text-[11px] text-slate-500 leading-relaxed">
                          {info.description}
                        </p>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Scenario Parameters */}
              {activeScenario === 'COLLECTION_BASED' && (
                <div className="space-y-3 p-4 rounded-xl bg-slate-50 border border-slate-200/80">
                  <div className="p-3 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-900 flex items-start gap-2">
                    <Info className="h-4 w-4 text-amber-600 shrink-0 mt-0.5" />
                    <span>
                      <strong>Cheque Clearance Rule:</strong> Cheque collections qualify for
                      commission <strong>only after successful bank clearance</strong> (cleared
                      date), not upon initial receipt or Finance handover acceptance. Cash and Bank
                      Transfers qualify once approved by Finance.
                    </span>
                  </div>
                  <div className="max-w-xs">
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Collection Commission Percentage (%)
                    </label>
                    <Input
                      type="number"
                      min={0}
                      max={100}
                      step={0.25}
                      disabled={!canEditConfig}
                      value={collectionPercentage}
                      onChange={(e) => setCollectionPercentage(parseFloat(e.target.value) || 0)}
                      className="h-9 font-mono font-bold bg-white"
                    />
                  </div>
                </div>
              )}

              {activeScenario === 'TIER_BASED' && (
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-slate-700">
                      Fixed LKR Reward Tiers (Highest reached tier applies)
                    </span>
                    {canEditConfig && (
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => {
                          setEditingTierId(null);
                          setTierMinSales(100000);
                          setTierReward(2500);
                          setTierLabel('');
                          setTierModalOpen(true);
                        }}
                        className="h-8 text-xs gap-1"
                      >
                        <Plus className="h-3.5 w-3.5" /> Add Tier
                      </Button>
                    )}
                  </div>
                  <div className="border border-slate-200 rounded-xl overflow-hidden">
                    <Table>
                      <TableHeader className="bg-slate-50">
                        <TableRow>
                          <TableHead className="text-xs font-bold">Tier Label</TableHead>
                          <TableHead className="text-xs font-bold">Min Qualifying Sales</TableHead>
                          <TableHead className="text-xs font-bold">Fixed Reward (LKR)</TableHead>
                          {canEditConfig && <TableHead className="text-right text-xs font-bold">Actions</TableHead>}
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {tiers.map((tier) => (
                          <TableRow key={tier.id}>
                            <TableCell className="text-xs font-semibold">{tier.tierLabel}</TableCell>
                            <TableCell className="text-xs font-mono font-bold">
                              ≥ {formatCurrency(tier.minSalesAmount)}
                            </TableCell>
                            <TableCell className="text-xs font-mono font-bold text-emerald-700">
                              {formatCurrency(tier.commissionReward)}
                            </TableCell>
                            {canEditConfig && (
                              <TableCell className="text-right space-x-1">
                                <Button
                                  type="button"
                                  size="icon-sm"
                                  variant="ghost"
                                  onClick={() => {
                                    setEditingTierId(tier.id);
                                    setTierLabel(tier.tierLabel);
                                    setTierMinSales(tier.minSalesAmount);
                                    setTierReward(tier.commissionReward);
                                    setTierModalOpen(true);
                                  }}
                                >
                                  <Edit2 className="h-3.5 w-3.5" />
                                </Button>
                                <Button
                                  type="button"
                                  size="icon-sm"
                                  variant="ghost"
                                  onClick={() => {
                                    if (tiers.length <= 1) {
                                      toast.error('At least one tier is required.');
                                      return;
                                    }
                                    setTiers(tiers.filter((t) => t.id !== tier.id));
                                  }}
                                  className="text-rose-600"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </Button>
                              </TableCell>
                            )}
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </div>
                </div>
              )}

              {activeScenario === 'TARGET_BASED' && (
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4 p-4 rounded-xl bg-slate-50 border border-slate-200/80">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Scheme Default Target (LKR)
                    </label>
                    <Input
                      type="number"
                      min={0}
                      step={5000}
                      disabled={!canEditConfig}
                      value={targetSalesAmount}
                      onChange={(e) => setTargetSalesAmount(parseFloat(e.target.value) || 0)}
                      className="h-9 font-mono font-bold bg-white"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Commission Percentage (%)
                    </label>
                    <Input
                      type="number"
                      min={0}
                      max={100}
                      step={0.25}
                      disabled={!canEditConfig}
                      value={targetCommissionPercentage}
                      onChange={(e) => setTargetCommissionPercentage(parseFloat(e.target.value) || 0)}
                      className="h-9 font-mono font-bold bg-white"
                    />
                  </div>
                  <div className="flex items-end pb-2">
                    <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
                      <input
                        type="checkbox"
                        disabled={!canEditConfig}
                        checked={applyOnSurplusOnly}
                        onChange={(e) => setApplyOnSurplusOnly(e.target.checked)}
                        className="h-4 w-4 rounded"
                      />
                      Apply % on surplus above target only
                    </label>
                  </div>
                </div>
              )}
            </CardContent>
          </Card>

          {/* Active & Scheduled Schemes Registry */}
          <Card className="border border-slate-200/90 shadow-2xs">
            <CardHeader className="p-4 sm:p-5 border-b border-slate-100 bg-slate-50/50">
              <CardTitle className="text-sm font-bold text-slate-900">
                Active & Scheduled Commission Schemes
              </CardTitle>
            </CardHeader>
            <CardContent className="p-0 overflow-x-auto">
              <Table className="min-w-[850px]">
                <TableHeader className="bg-slate-50/80">
                  <TableRow>
                    <TableHead className="font-bold text-slate-700">Role</TableHead>
                    <TableHead className="font-bold text-slate-700">Scope & Target</TableHead>
                    <TableHead className="font-bold text-slate-700">Scenario</TableHead>
                    <TableHead className="font-bold text-slate-700">Effective Window</TableHead>
                    <TableHead className="font-bold text-slate-700">Status</TableHead>
                    {canEditConfig && <TableHead className="text-right font-bold text-slate-700">Actions</TableHead>}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {configsLoading ? (
                    <TableRow>
                      <TableCell colSpan={6} className="text-center py-8 text-xs text-slate-400">
                        Loading schemes...
                      </TableCell>
                    </TableRow>
                  ) : allSchemes.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={6} className="text-center py-8 text-xs text-slate-400">
                        No commission schemes configured yet.
                      </TableCell>
                    </TableRow>
                  ) : (
                    allSchemes.map((s) => (
                      <TableRow key={s.id}>
                        <TableCell className="text-xs font-bold text-slate-900">
                          {COMMISSION_ROLE_LABELS[s.roleCode] || s.roleCode}
                        </TableCell>
                        <TableCell className="text-xs text-slate-700">
                          <span className="font-semibold">{s.scopeType}</span>
                          {s.targetUser
                            ? ` — ${s.targetUser.fullName}`
                            : s.targetArea
                              ? ` — ${s.targetArea.areaName}`
                              : ' (All Users in Role)'}
                        </TableCell>
                        <TableCell className="text-xs text-slate-700">
                          {s.activeScenario.replace(/_/g, ' ')}
                        </TableCell>
                        <TableCell className="text-xs font-mono text-slate-600">
                          {s.effectiveFrom} → {s.effectiveTo ?? 'Open-ended'}
                        </TableCell>
                        <TableCell>
                          <Badge
                            variant="outline"
                            className={
                              s.scheduleStatus === 'ACTIVE'
                                ? 'bg-emerald-50 text-emerald-700 border-emerald-200 text-[10px]'
                                : s.scheduleStatus === 'SCHEDULED'
                                  ? 'bg-blue-50 text-blue-700 border-blue-200 text-[10px]'
                                  : 'bg-amber-50 text-amber-700 border-amber-200 text-[10px]'
                            }
                          >
                            {s.scheduleStatus}
                          </Badge>
                        </TableCell>
                        {canEditConfig && (
                          <TableCell className="text-right">
                            <ConfirmButton
                              type="button"
                              size="xs"
                              variant="ghost"
                              confirmTitle="Deactivate Commission Scheme?"
                              confirmMessage="Active schemes will expire at the start of the next commission period; future scheduled schemes will be cancelled immediately."
                              confirmLabel="Deactivate"
                              confirmVariant="destructive"
                              onConfirm={async () => { await deactivateConfig.mutateAsync(s.id); }}
                              className="text-rose-600 text-xs"
                            >
                              Deactivate
                            </ConfirmButton>
                          </TableCell>
                        )}
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </CardContent>
          </Card>

          <CommissionSalesTargetsPanel
            periods={periods}
            selectedPeriodId={selectedPeriodId}
            onSelectPeriod={setSelectedPeriodId}
            canManageTargets={canManageTargets}
          />
        </div>
      )}

      {canReviewInFinance && (
        <Link to="/finance/commissions" className="inline-block text-sm font-medium text-primary underline">
          Open Finance commission approvals
        </Link>
      )}
      {/* Reports */}
      {(!canEditConfig || activeTab === 'reports') && (
        <CommissionReportTab
          periods={periods}
          selectedPeriodId={selectedPeriodId}
          onSelectPeriod={setSelectedPeriodId}
        />
      )}

      {/* Tier Modal */}
      <Dialog open={tierModalOpen} onOpenChange={setTierModalOpen}>
        <DialogHeader>
          <DialogTitle className="text-base font-bold text-slate-900">
            {editingTierId ? 'Edit Commission Tier' : 'Add Commission Tier'}
          </DialogTitle>
          <DialogDescription className="text-xs text-slate-500">
            Define minimum qualifying sales (LKR) and fixed LKR reward.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-3 py-2 text-xs">
          <div>
            <label className="block font-semibold text-slate-700 mb-1">Tier Label</label>
            <Input
              value={tierLabel}
              onChange={(e) => setTierLabel(e.target.value)}
              placeholder="e.g. Tier 1: Above LKR 100k"
              className="h-9 text-xs"
            />
          </div>
          <div>
            <label className="block font-semibold text-slate-700 mb-1">
              Minimum Qualifying Sales (LKR)
            </label>
            <Input
              type="number"
              min={0}
              step={5000}
              value={tierMinSales}
              onChange={(e) => setTierMinSales(parseFloat(e.target.value) || 0)}
              className="h-9 font-mono font-bold"
            />
          </div>
          <div>
            <label className="block font-semibold text-slate-700 mb-1">
              Fixed Commission Reward (LKR)
            </label>
            <Input
              type="number"
              min={0}
              step={500}
              value={tierReward}
              onChange={(e) => setTierReward(parseFloat(e.target.value) || 0)}
              className="h-9 font-mono font-bold text-emerald-700"
            />
          </div>
        </div>
        <DialogFooter className="gap-2">
          <Button type="button" variant="outline" size="sm" onClick={() => setTierModalOpen(false)}>
            Cancel
          </Button>
          <Button type="button" size="sm" onClick={handleSaveTier}>
            {editingTierId ? 'Save Tier' : 'Add Tier'}
          </Button>
        </DialogFooter>
      </Dialog>
    </div>
  );
}

export default CommissionConfigPage;
