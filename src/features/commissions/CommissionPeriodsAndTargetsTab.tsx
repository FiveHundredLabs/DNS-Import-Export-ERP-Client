import React, { useMemo, useState } from 'react';
import {
  COMMISSION_ROLES,
  COMMISSION_ROLE_LABELS,
  CommissionPeriodRecord,
  CommissionRoleCode,
  TargetScopeType,
} from '../../api/commissions/commissions.types';
import {
  useCreateCommissionPeriod,
  useSalesTargets,
  useUpdateCommissionPeriod,
  useUpsertSalesTarget,
} from '../../api/commissions/commissions.hooks';
import { useUsers } from '../../hooks/useUsers';
import { useAreas } from '../../hooks/useAreas';
import { formatCurrency } from '../../utils/formatters';
import { Card, CardContent, CardHeader, CardTitle } from '../../components/ui/card';
import { Button } from '../../components/ui/button';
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
import { Calendar, Edit2, Info, Plus, Target } from 'lucide-react';
import { toast } from 'sonner';

interface CommissionPeriodsAndTargetsTabProps {
  periods: CommissionPeriodRecord[];
  selectedPeriodId: string;
  onSelectPeriod: (periodId: string) => void;
  canEditConfig: boolean;
  canManageTargets: boolean;
  allowCreatePeriod?: boolean;
  financeReview?: boolean;
}

const TARGET_SCOPE_LABELS: Record<TargetScopeType, string> = {
  INDIVIDUAL: '1. Individual User Target (Highest Priority)',
  AREA: '2. Area Target',
  COMPANY_WIDE: '2. Company-Wide Target',
  SHOWROOM: '2. Showroom Target',
  ROLE_DEFAULT: '4. Role Default Target (Fallback)',
};

export function CommissionPeriodsAndTargetsTab({
  periods,
  selectedPeriodId,
  onSelectPeriod,
  canEditConfig,
  canManageTargets,
  allowCreatePeriod = true,
  financeReview = false,
}: CommissionPeriodsAndTargetsTabProps) {
  const { users } = useUsers();
  const { areas } = useAreas();

  const createPeriod = useCreateCommissionPeriod();
  const updatePeriod = useUpdateCommissionPeriod();
  const upsertTarget = useUpsertSalesTarget();

  const { data: targetsData, isLoading: targetsLoading } = useSalesTargets(
    selectedPeriodId ? { periodId: selectedPeriodId } : undefined,
    Boolean(selectedPeriodId),
  );

  // Period modal state
  const [periodModalOpen, setPeriodModalOpen] = useState(false);
  const [editingPeriod, setEditingPeriod] = useState<CommissionPeriodRecord | null>(null);
  const [periodLabel, setPeriodLabel] = useState('');
  const [periodStart, setPeriodStart] = useState('');
  const [periodEnd, setPeriodEnd] = useState('');

  // Target form state
  const [targetScope, setTargetScope] = useState<TargetScopeType>('INDIVIDUAL');
  const [targetRole, setTargetRole] = useState<CommissionRoleCode>('SALES_REP');
  const [targetUserId, setTargetUserId] = useState('');
  const [targetAreaId, setTargetAreaId] = useState('');
  const [targetAmount, setTargetAmount] = useState<number>(500000);
  const [targetNotes, setTargetNotes] = useState('');

  const selectedPeriod = useMemo(
    () => periods.find((p) => p.id === selectedPeriodId) ?? periods[0] ?? null,
    [periods, selectedPeriodId],
  );

  const eligibleUsersForRole = useMemo(
    () => users.filter((u) => u.isActive && u.role === targetRole),
    [users, targetRole],
  );

  const openCreatePeriod = () => {
    setEditingPeriod(null);
    const baseStart = selectedPeriod?.endDate || new Date().toISOString().slice(0, 10);
    const d = new Date(`${baseStart}T00:00:00.000Z`);
    const nextMonth = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate()));
    const endStr = nextMonth.toISOString().slice(0, 10);
    setPeriodStart(baseStart);
    setPeriodEnd(endStr);
    setPeriodLabel(`${baseStart} to ${endStr}`);
    setPeriodModalOpen(true);
  };

  const openEditPeriod = (p: CommissionPeriodRecord) => {
    setEditingPeriod(p);
    setPeriodLabel(p.label);
    setPeriodStart(p.startDate);
    setPeriodEnd(p.endDate);
    setPeriodModalOpen(true);
  };

  const handleSavePeriod = async () => {
    if (!periodLabel.trim() || !periodStart || !periodEnd) {
      toast.error('Please enter period label, start date, and end date.');
      return;
    }
    if (periodEnd <= periodStart) {
      toast.error('End date must be after start date.');
      return;
    }

    if (editingPeriod) {
      await updatePeriod.mutateAsync({
        id: editingPeriod.id,
        payload: { label: periodLabel.trim(), startDate: periodStart, endDate: periodEnd },
      });
    } else {
      const created = await createPeriod.mutateAsync({
        label: periodLabel.trim(),
        startDate: periodStart,
        endDate: periodEnd,
      });
      onSelectPeriod(created.id);
    }
    setPeriodModalOpen(false);
  };

  const handleSaveTarget = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedPeriod) {
      toast.error('Select a commission period first.');
      return;
    }
    if (targetScope === 'INDIVIDUAL' && !targetUserId) {
      toast.error('Please select a user for Individual target.');
      return;
    }
    if (targetScope === 'AREA' && !targetAreaId) {
      toast.error('Please select an area for Area target.');
      return;
    }

    await upsertTarget.mutateAsync({
      periodId: selectedPeriod.id,
      scopeType: targetScope,
      roleCode:
        targetScope === 'ROLE_DEFAULT' || targetScope === 'INDIVIDUAL' ? targetRole : undefined,
      userId: targetScope === 'INDIVIDUAL' ? targetUserId : undefined,
      areaId: targetScope === 'AREA' ? targetAreaId : undefined,
      targetAmount: Number(targetAmount) || 0,
      notes: targetNotes.trim() || undefined,
    });
    setTargetNotes('');
  };

  return (
    <div className="space-y-6">
      {/* Configurable Commission Periods */}
      <Card className="border border-slate-200/90 shadow-2xs">
        <CardHeader className="p-4 sm:p-5 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <CardTitle className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <Calendar className="h-4 w-4 text-primary" />
              Configurable Commission Periods
            </CardTitle>
            <p className="text-xs text-slate-500 mt-0.5">
              Define custom start and end dates (e.g. 25th to 25th). Transactions are evaluated on
              [Start Date, End Date).
            </p>
          </div>

          {canEditConfig && allowCreatePeriod && (
            <Button type="button" size="sm" onClick={openCreatePeriod} className="text-xs h-8 gap-1.5">
              <Plus className="h-3.5 w-3.5" />
              New Commission Period
            </Button>
          )}
        </CardHeader>

        <CardContent className="p-0 overflow-x-auto">
          <Table>
            <TableHeader className="bg-slate-50/80">
              <TableRow>
                <TableHead className="font-bold text-slate-700">Period Label</TableHead>
                <TableHead className="font-bold text-slate-700">Start Date</TableHead>
                <TableHead className="font-bold text-slate-700">End Date (Exclusive)</TableHead>
                <TableHead className="font-bold text-slate-700">Status</TableHead>
                <TableHead className="text-right font-bold text-slate-700">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {periods.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={5} className="text-center py-8 text-xs text-slate-400">
                    No commission periods configured.
                  </TableCell>
                </TableRow>
              ) : (
                periods.map((p) => {
                  const isSelected = p.id === selectedPeriod?.id;
                  return (
                    <TableRow
                      key={p.id}
                      className={isSelected ? 'bg-primary/5' : 'hover:bg-slate-50/70'}
                    >
                      <TableCell className="text-xs font-bold text-slate-900">{p.label}</TableCell>
                      <TableCell className="text-xs font-mono text-slate-700">{p.startDate}</TableCell>
                      <TableCell className="text-xs font-mono text-slate-700">{p.endDate}</TableCell>
                      <TableCell>
                        <Badge
                          variant="outline"
                          className={
                            p.status === 'APPROVED'
                              ? 'bg-emerald-50 text-emerald-700 border-emerald-200 text-[10px]'
                              : p.status === 'PENDING_APPROVAL'
                                ? 'bg-amber-50 text-amber-700 border-amber-200 text-[10px]'
                                : 'bg-blue-50 text-blue-700 border-blue-200 text-[10px]'
                          }
                        >
                          {p.status}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-right space-x-1">
                        <Button
                          type="button"
                          size="xs"
                          variant={isSelected ? 'default' : 'outline'}
                          disabled={financeReview && isSelected}
                          onClick={() => onSelectPeriod(p.id)}
                        >
                          {isSelected ? 'Selected' : financeReview && p.status !== 'OPEN' ? 'View targets' : 'Manage Targets'}
                        </Button>
                        {canEditConfig && p.status === 'OPEN' && (
                          <Button
                            type="button"
                            size={financeReview ? 'xs' : 'icon-sm'}
                            variant="ghost"
                            onClick={() => openEditPeriod(p)}
                            title="Edit Open Period"
                          >
                            <Edit2 className="h-3.5 w-3.5 text-slate-500" />
                            {financeReview && <span className="ml-1">Edit period</span>}
                          </Button>
                        )}
                      </TableCell>
                    </TableRow>
                  );
                })
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      {/* Universal 4-Level Target Management */}
      <Card className="border border-slate-200/90 shadow-2xs">
        <CardHeader className="p-4 sm:p-5 border-b border-slate-100 space-y-2">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
            <CardTitle className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <Target className="h-4 w-4 text-primary" />
              Sales Targets {selectedPeriod ? `— ${selectedPeriod.label}` : ''}
            </CardTitle>
            {selectedPeriod && (
              <Badge variant="outline" className="text-[11px]">
                Period Status: {selectedPeriod.status}
              </Badge>
            )}
          </div>
          <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-200/80 text-[11px] text-slate-600 flex items-start gap-2">
            <Info className="h-3.5 w-3.5 text-primary shrink-0 mt-0.5" />
            <span>
              <strong>Target Resolution Priority:</strong> 1. Individual Target → 2. Scoped Target
              (Area / Company-Wide / Showroom) → 3. Scheme Default Target → 4. Role Default Target.
              Only one target applies per user.
            </span>
          </div>
        </CardHeader>

        <CardContent className="p-4 sm:p-5 space-y-5">
          {canManageTargets && selectedPeriod?.status === 'OPEN' && (
            <form
              onSubmit={handleSaveTarget}
              className="grid grid-cols-1 md:grid-cols-5 gap-3 p-4 rounded-xl bg-slate-50 border border-slate-200/80 items-end"
            >
              <div>
                <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                  Target Scope
                </label>
                <select
                  value={targetScope}
                  onChange={(e) => {
                    setTargetScope(e.target.value as TargetScopeType);
                    setTargetUserId('');
                    setTargetAreaId('');
                  }}
                  className="w-full h-9 px-2.5 text-xs rounded-lg border border-slate-200 bg-white"
                >
                  {Object.entries(TARGET_SCOPE_LABELS).map(([k, label]) => (
                    <option key={k} value={k}>
                      {label}
                    </option>
                  ))}
                </select>
              </div>

              {(targetScope === 'INDIVIDUAL' || targetScope === 'ROLE_DEFAULT') && (
                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 mb-1">Role</label>
                  <select
                    value={targetRole}
                    onChange={(e) => {
                      setTargetRole(e.target.value as CommissionRoleCode);
                      setTargetUserId('');
                    }}
                    className="w-full h-9 px-2.5 text-xs rounded-lg border border-slate-200 bg-white"
                  >
                    {COMMISSION_ROLES.map((r) => (
                      <option key={r} value={r}>
                        {COMMISSION_ROLE_LABELS[r]}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {targetScope === 'INDIVIDUAL' && (
                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                    Employee
                  </label>
                  <select
                    value={targetUserId}
                    onChange={(e) => setTargetUserId(e.target.value)}
                    className="w-full h-9 px-2.5 text-xs rounded-lg border border-slate-200 bg-white"
                  >
                    <option value="">Select employee...</option>
                    {eligibleUsersForRole.map((u) => (
                      <option key={u.id} value={u.id}>
                        {u.fullName || u.name}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {targetScope === 'AREA' && (
                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                    Area
                  </label>
                  <select
                    value={targetAreaId}
                    onChange={(e) => setTargetAreaId(e.target.value)}
                    className="w-full h-9 px-2.5 text-xs rounded-lg border border-slate-200 bg-white"
                  >
                    <option value="">Select area...</option>
                    {areas.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.name}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div>
                <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                  Target Amount (LKR)
                </label>
                <Input
                  type="number"
                  min={0}
                  step={financeReview ? "any" : 5000}
                  value={targetAmount}
                  onChange={(e) => setTargetAmount(parseFloat(e.target.value) || 0)}
                  className="h-9 text-xs font-mono font-bold bg-white"
                />
              </div>

              <div>
                <Button
                  type="submit"
                  size="sm"
                  disabled={upsertTarget.isPending}
                  className="w-full h-9 text-xs font-bold"
                >
                  {upsertTarget.isPending ? 'Saving...' : 'Save Target'}
                </Button>
              </div>
            </form>
          )}

          <div className="border border-slate-200/80 rounded-xl overflow-hidden">
            <Table>
              <TableHeader className="bg-slate-50">
                <TableRow>
                  <TableHead className="font-bold text-slate-700">Scope</TableHead>
                  <TableHead className="font-bold text-slate-700">Assigned To</TableHead>
                  <TableHead className="font-bold text-slate-700">Role</TableHead>
                  <TableHead className="text-right font-bold text-slate-700">Target Amount</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {targetsLoading ? (
                  <TableRow>
                    <TableCell colSpan={4} className="text-center py-8 text-xs text-slate-400">
                      Loading targets...
                    </TableCell>
                  </TableRow>
                ) : (targetsData?.items ?? []).length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={4} className="text-center py-8 text-xs text-slate-400">
                      No custom targets set for this period. Schemes will use their default target
                      threshold if configured.
                    </TableCell>
                  </TableRow>
                ) : (
                  targetsData!.items.map((t) => (
                    <TableRow key={t.id}>
                      <TableCell className="text-xs font-semibold text-slate-800">
                        <Badge variant="outline" className="text-[10px]">
                          {t.scopeType}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-xs text-slate-700">
                        {t.user?.fullName ||
                          t.area?.areaName ||
                          (t.scopeType === 'COMPANY_WIDE'
                            ? 'Company-Wide'
                            : t.scopeType === 'SHOWROOM'
                              ? 'Showroom'
                              : 'All Users in Role')}
                      </TableCell>
                      <TableCell className="text-xs text-slate-500">
                        {t.roleCode ? COMMISSION_ROLE_LABELS[t.roleCode] || t.roleCode : '—'}
                      </TableCell>
                      <TableCell className="text-right text-xs font-mono font-bold text-slate-900">
                        {formatCurrency(t.targetAmount)}
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>

      {/* Create / Edit Period Dialog */}
      <Dialog open={periodModalOpen} onOpenChange={setPeriodModalOpen}>
        <DialogHeader>
          <DialogTitle className="text-base font-bold text-slate-900">
            {editingPeriod ? 'Edit Commission Period' : 'Create Commission Period'}
          </DialogTitle>
          <DialogDescription className="text-xs text-slate-500">
            {financeReview ? 'Set the first day of the period and the first day that is outside it.' : 'Configure the period label and date range.'}
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-3 py-2 text-xs">
          <div>
            <label htmlFor="commission-period-label" className="block font-semibold text-slate-700 mb-1">Period label *</label>
            <Input id="commission-period-label" required
              value={periodLabel}
              onChange={(e) => setPeriodLabel(e.target.value)}
              placeholder="e.g. 25 Jan 2026 - 25 Feb 2026"
              className="h-9 text-xs"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="commission-period-start" className="block font-semibold text-slate-700 mb-1">Start date *</label>
              <Input id="commission-period-start" required
                type="date"
                value={periodStart}
                onChange={(e) => setPeriodStart(e.target.value)}
                className="h-9 text-xs"
              />
            </div>
            <div>
              <label htmlFor="commission-period-end" className="block font-semibold text-slate-700 mb-1">
                End date (excluded) *
              </label>
              <Input id="commission-period-end" required
                type="date"
                value={periodEnd}
                onChange={(e) => setPeriodEnd(e.target.value)}
                className="h-9 text-xs"
              />
            </div>
          </div>
        </div>
        <DialogFooter className="gap-2">
          <Button type="button" variant="outline" size="sm" onClick={() => setPeriodModalOpen(false)}>
            Cancel
          </Button>
          <Button
            type="button"
            size="sm"
            onClick={handleSavePeriod}
            disabled={createPeriod.isPending || updatePeriod.isPending}
          >
            {editingPeriod ? 'Save Period' : 'Create Period'}
          </Button>
        </DialogFooter>
      </Dialog>
    </div>
  );
}
