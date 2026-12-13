import { useMemo, useState, type FormEvent } from 'react';
import {
  COMMISSION_ROLES,
  COMMISSION_ROLE_LABELS,
  type CommissionPeriodRecord,
  type CommissionRoleCode,
  type TargetScopeType,
} from '../../api/commissions/commissions.types';
import { useSalesTargets, useUpsertSalesTarget } from '../../api/commissions/commissions.hooks';
import { useUsers } from '../../hooks/useUsers';
import { useAreas } from '../../hooks/useAreas';
import { formatCurrency } from '../../utils/formatters';
import { Card, CardContent, CardHeader, CardTitle } from '../../components/ui/card';
import { Button } from '../../components/ui/button';
import { Input } from '../../components/ui/input';
import { Badge } from '../../components/ui/badge';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '../../components/ui/table';
import { Info, Target } from 'lucide-react';
import { toast } from 'sonner';

interface CommissionSalesTargetsPanelProps {
  periods: CommissionPeriodRecord[];
  selectedPeriodId: string;
  onSelectPeriod: (periodId: string) => void;
  canManageTargets: boolean;
}

const TARGET_SCOPE_LABELS: Record<TargetScopeType, string> = {
  INDIVIDUAL: 'Individual user',
  AREA: 'Area',
  COMPANY_WIDE: 'Company-wide',
  SHOWROOM: 'Showroom',
  ROLE_DEFAULT: 'Role default',
};

export function CommissionSalesTargetsPanel({
  periods,
  selectedPeriodId,
  onSelectPeriod,
  canManageTargets,
}: CommissionSalesTargetsPanelProps) {
  const { users } = useUsers();
  const { areas } = useAreas();
  const upsertTarget = useUpsertSalesTarget();
  const { data: targetsData, isLoading: targetsLoading } = useSalesTargets(
    selectedPeriodId ? { periodId: selectedPeriodId } : undefined,
    Boolean(selectedPeriodId),
  );

  const [targetScope, setTargetScope] = useState<TargetScopeType>('INDIVIDUAL');
  const [targetRole, setTargetRole] = useState<CommissionRoleCode>('SALES_REP');
  const [targetUserId, setTargetUserId] = useState('');
  const [targetAreaId, setTargetAreaId] = useState('');
  const [targetAmount, setTargetAmount] = useState(500000);
  const [targetNotes, setTargetNotes] = useState('');

  const selectedPeriod = useMemo(
    () => periods.find((period) => period.id === selectedPeriodId) ?? periods[0] ?? null,
    [periods, selectedPeriodId],
  );
  const eligibleUsersForRole = useMemo(
    () => users.filter((user) => user.isActive && user.role === targetRole),
    [users, targetRole],
  );

  const handleSaveTarget = async (event: FormEvent) => {
    event.preventDefault();
    if (!selectedPeriod) {
      toast.error('Select a commission period first.');
      return;
    }
    if (targetScope === 'INDIVIDUAL' && !targetUserId) {
      toast.error('Please select a user for the individual target.');
      return;
    }
    if (targetScope === 'AREA' && !targetAreaId) {
      toast.error('Please select an area target.');
      return;
    }

    await upsertTarget.mutateAsync({
      periodId: selectedPeriod.id,
      scopeType: targetScope,
      roleCode: targetScope === 'ROLE_DEFAULT' || targetScope === 'INDIVIDUAL' ? targetRole : undefined,
      userId: targetScope === 'INDIVIDUAL' ? targetUserId : undefined,
      areaId: targetScope === 'AREA' ? targetAreaId : undefined,
      targetAmount: Number(targetAmount) || 0,
      notes: targetNotes.trim() || undefined,
    });
    setTargetNotes('');
  };

  return (
    <Card className="border border-slate-200/90 shadow-2xs">
      <CardHeader className="p-4 sm:p-5 border-b border-slate-100 space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <CardTitle className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <Target className="h-4 w-4 text-primary" />
              Sales Targets {selectedPeriod ? `— ${selectedPeriod.label}` : ''}
            </CardTitle>
            {selectedPeriod && (
              <p className="text-xs text-slate-500 mt-1">Period status: {selectedPeriod.status.replace('_', ' ')}</p>
            )}
          </div>
          <label className="w-full sm:w-auto text-xs font-semibold text-slate-600">
            Target period
            <select
              aria-label="Target period"
              value={selectedPeriod?.id ?? ''}
              onChange={(event) => onSelectPeriod(event.target.value)}
              className="mt-1 block w-full sm:min-w-64 h-9 px-3 text-xs rounded-lg border border-slate-200 bg-white"
            >
              {periods.map((period) => (
                <option key={period.id} value={period.id}>
                  {period.label} · {period.status.replace('_', ' ')}
                </option>
              ))}
            </select>
          </label>
        </div>
        <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-200/80 text-[11px] text-slate-600 flex items-start gap-2">
          <Info className="h-3.5 w-3.5 text-primary shrink-0 mt-0.5" />
          <span>
            <strong>Target priority:</strong> Individual → scoped target (Area, Company-wide, or Showroom) → scheme default → role default. Only one target applies per user.
          </span>
        </div>
      </CardHeader>

      <CardContent className="p-4 sm:p-5 space-y-5">
        {canManageTargets && selectedPeriod?.status === 'OPEN' && (
          <form onSubmit={handleSaveTarget} className="grid grid-cols-1 md:grid-cols-5 gap-3 p-4 rounded-xl bg-slate-50 border border-slate-200/80 items-end">
            <div>
              <label className="block text-[11px] font-semibold text-slate-700 mb-1">Target scope</label>
              <select value={targetScope} onChange={(event) => {
                setTargetScope(event.target.value as TargetScopeType);
                setTargetUserId('');
                setTargetAreaId('');
              }} className="w-full h-9 px-2.5 text-xs rounded-lg border border-slate-200 bg-white">
                {Object.entries(TARGET_SCOPE_LABELS).map(([scope, label]) => <option key={scope} value={scope}>{label}</option>)}
              </select>
            </div>

            {(targetScope === 'INDIVIDUAL' || targetScope === 'ROLE_DEFAULT') && (
              <div>
                <label className="block text-[11px] font-semibold text-slate-700 mb-1">Role</label>
                <select value={targetRole} onChange={(event) => {
                  setTargetRole(event.target.value as CommissionRoleCode);
                  setTargetUserId('');
                }} className="w-full h-9 px-2.5 text-xs rounded-lg border border-slate-200 bg-white">
                  {COMMISSION_ROLES.map((role) => <option key={role} value={role}>{COMMISSION_ROLE_LABELS[role]}</option>)}
                </select>
              </div>
            )}

            {targetScope === 'INDIVIDUAL' && (
              <div>
                <label className="block text-[11px] font-semibold text-slate-700 mb-1">Employee</label>
                <select value={targetUserId} onChange={(event) => setTargetUserId(event.target.value)} className="w-full h-9 px-2.5 text-xs rounded-lg border border-slate-200 bg-white">
                  <option value="">Select employee…</option>
                  {eligibleUsersForRole.map((user) => <option key={user.id} value={user.id}>{user.fullName || user.name}</option>)}
                </select>
              </div>
            )}

            {targetScope === 'AREA' && (
              <div>
                <label className="block text-[11px] font-semibold text-slate-700 mb-1">Area</label>
                <select value={targetAreaId} onChange={(event) => setTargetAreaId(event.target.value)} className="w-full h-9 px-2.5 text-xs rounded-lg border border-slate-200 bg-white">
                  <option value="">Select area…</option>
                  {areas.map((area) => <option key={area.id} value={area.id}>{area.name}</option>)}
                </select>
              </div>
            )}

            <div>
              <label className="block text-[11px] font-semibold text-slate-700 mb-1">Target amount (LKR)</label>
              <Input type="number" min={0} step={5000} value={targetAmount} onChange={(event) => setTargetAmount(parseFloat(event.target.value) || 0)} className="h-9 text-xs font-mono font-bold bg-white" />
            </div>
            <div>
              <Button type="submit" size="sm" disabled={upsertTarget.isPending} className="w-full h-9 text-xs font-bold">
                {upsertTarget.isPending ? 'Saving…' : 'Save target'}
              </Button>
            </div>
            <div className="md:col-span-5">
              <label className="block text-[11px] font-semibold text-slate-700 mb-1">Notes (optional)</label>
              <Input value={targetNotes} onChange={(event) => setTargetNotes(event.target.value)} maxLength={500} className="h-9 text-xs bg-white" />
            </div>
          </form>
        )}

        <div className="border border-slate-200/80 rounded-xl overflow-x-auto">
          <Table>
            <TableHeader className="bg-slate-50">
              <TableRow>
                <TableHead className="font-bold text-slate-700">Scope</TableHead>
                <TableHead className="font-bold text-slate-700">Assigned to</TableHead>
                <TableHead className="font-bold text-slate-700">Role</TableHead>
                <TableHead className="text-right font-bold text-slate-700">Target amount</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {targetsLoading ? (
                <TableRow><TableCell colSpan={4} className="text-center py-8 text-xs text-slate-400">Loading targets…</TableCell></TableRow>
              ) : (targetsData?.items ?? []).length === 0 ? (
                <TableRow><TableCell colSpan={4} className="text-center py-8 text-xs text-slate-400">No custom targets for this period. Schemes use their configured default target.</TableCell></TableRow>
              ) : targetsData!.items.map((target) => (
                <TableRow key={target.id}>
                  <TableCell className="text-xs font-semibold text-slate-800"><Badge variant="outline" className="text-[10px]">{TARGET_SCOPE_LABELS[target.scopeType]}</Badge></TableCell>
                  <TableCell className="text-xs text-slate-700">{target.user?.fullName || target.area?.areaName || (target.scopeType === 'COMPANY_WIDE' ? 'Company-wide' : target.scopeType === 'SHOWROOM' ? 'Showroom' : 'All users in role')}</TableCell>
                  <TableCell className="text-xs text-slate-500">{target.roleCode ? COMMISSION_ROLE_LABELS[target.roleCode] || target.roleCode : '—'}</TableCell>
                  <TableCell className="text-right text-xs font-mono font-bold text-slate-900">{formatCurrency(target.targetAmount)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      </CardContent>
    </Card>
  );
}
