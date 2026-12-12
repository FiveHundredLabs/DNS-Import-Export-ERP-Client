import React, { useState } from 'react';
import { useTerritoryPerformance } from '../../api/commissions/commissions.hooks';
import { SubordinateRepsTable } from './SubordinateRepsTable';
import { PerformanceAuditDrawer } from './PerformanceAuditDrawer';
import { SchemeProgressTracker } from './SchemeProgressTracker';
import { formatCurrency } from '../../utils/formatters';
import { Badge } from '../../components/ui/badge';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '../../components/ui/select';
import { useAreas } from '../../hooks/useAreas';
import { DashboardSkeleton } from '../../components/common/LoadingSkeleton';
import {
  AlertCircle,
  Banknote,
  Coins,
  Info,
  MapPin,
  ShieldCheck,
  TrendingUp,
} from 'lucide-react';

interface ManagerTerritoryViewProps {
  areaId?: string;
  periodId: string;
  canSwitchArea?: boolean;
  onAreaChange?: (areaId: string) => void;
}

export function ManagerTerritoryView({
  areaId,
  periodId,
  canSwitchArea = false,
  onAreaChange,
}: ManagerTerritoryViewProps) {
  const { areas } = useAreas();
  const [selectedRepId, setSelectedRepId] = useState<string | null>(null);

  const { data, isLoading, isError, error } = useTerritoryPerformance(
    { periodId: periodId || undefined, areaId: canSwitchArea ? areaId : undefined },
    Boolean(periodId),
  );

  const selectedRep = data?.subordinateReps.find((r) => r.repId === selectedRepId);

  if (isLoading) {
    return <DashboardSkeleton />;
  }

  if (isError || !data) {
    return (
      <div className="p-6 bg-white border border-rose-200 rounded-xl text-center space-y-2">
        <AlertCircle className="h-6 w-6 text-rose-500 mx-auto" />
        <p className="text-sm font-semibold text-slate-900">Territory Data Unavailable</p>
        <p className="text-xs text-rose-600">
          {error instanceof Error ? error.message : 'Could not load area territory performance.'}
        </p>
      </div>
    );
  }

  const mgr = data.manager;

  return (
    <div className="space-y-6">
      <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-xs space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-4">
          <div className="space-y-0.5">
            <div className="flex items-center gap-2">
              <MapPin className="h-4 w-4 text-slate-500" />
              <h2 className="text-base font-semibold text-slate-900">
                {data.area.areaName} Territory Overview
              </h2>
            </div>
            <p className="text-xs text-slate-500">
              Period: <strong className="text-slate-700">{data.period.label}</strong> (
              {data.period.startDate} → {data.period.endDate})
              {mgr.managerName ? ` • Area Manager: ${mgr.managerName}` : ''}
            </p>
          </div>

          <div className="flex items-center gap-2">
            {canSwitchArea && onAreaChange && (
              <Select value={data.area.id} onValueChange={onAreaChange}>
                <SelectTrigger className="h-8 text-xs bg-white border-slate-200 text-slate-700 min-w-36">
                  <SelectValue placeholder="Switch Territory" />
                </SelectTrigger>
                <SelectContent>
                  {areas.map((a) => (
                    <SelectItem key={a.id} value={a.id} className="text-xs">
                      {a.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}

            <Badge
              variant="outline"
              className="text-xs font-normal border-slate-200 text-slate-600 bg-slate-50"
            >
              <ShieldCheck className="h-3.5 w-3.5 mr-1 text-emerald-600 inline" /> Territory Scoped
            </Badge>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="p-4 rounded-lg bg-slate-50/80 border border-slate-200/80 space-y-1.5">
            <span className="text-xs font-medium text-slate-500 flex items-center justify-between">
              Territory Rep Sales (No VAT)
              <TrendingUp className="h-4 w-4 text-slate-400" />
            </span>
            <div className="text-xl font-bold text-slate-900">
              {formatCurrency(data.territoryTotals.sales)}
            </div>
            <p className="text-[11px] text-slate-500">
              Attributed via Sales Orders created by area reps
            </p>
          </div>

          <div className="p-4 rounded-lg bg-slate-50/80 border border-slate-200/80 space-y-1.5">
            <span className="text-xs font-medium text-slate-500 flex items-center justify-between">
              Territory Cleared Collections
              <Banknote className="h-4 w-4 text-slate-400" />
            </span>
            <div className="text-xl font-bold text-slate-900">
              {formatCurrency(data.territoryTotals.collections)}
            </div>
            <p className="text-[11px] text-slate-500">
              Approved cash/bank &amp; bank-cleared cheques
            </p>
          </div>

          <div className="p-4 rounded-lg bg-indigo-50/50 border border-indigo-200/80 space-y-1.5">
            <span className="text-xs font-semibold text-indigo-900 flex items-center justify-between">
              Area Manager Commission
              <Coins className="h-4 w-4 text-indigo-600" />
            </span>
            {mgr.eligible ? (
              <>
                <div className="text-xl font-bold text-indigo-700">
                  {formatCurrency(mgr.commissionEarned ?? 0)}
                </div>
                <p className="text-[11px] text-indigo-800 truncate">
                  {mgr.scopeType} • {mgr.applicableRateOrTier}
                </p>
              </>
            ) : (
              <>
                <div className="text-sm font-semibold text-slate-700">Not Eligible</div>
                <p className="text-[11px] text-slate-500">
                  No commission scheme assigned to your role or area.
                </p>
              </>
            )}
          </div>
        </div>

        {!mgr.eligible && (
          <div className="p-3 rounded-lg bg-slate-50 border border-slate-200/80 text-xs text-slate-600 flex items-center gap-2">
            <Info className="h-4 w-4 text-slate-500 shrink-0" />
            <span>
              You are not currently eligible for commissions. No commission scheme has been assigned
              to your role or area.
            </span>
          </div>
        )}
      </div>

      {mgr.eligible && mgr.scheme && (
        <SchemeProgressTracker
          actualSales={mgr.qualifyingSales ?? 0}
          clearedCollections={mgr.qualifyingCollections ?? 0}
          targetAmount={mgr.targetAmount ?? 0}
          scheme={mgr.scheme}
          applicableRateOrTier={mgr.applicableRateOrTier ?? ''}
          explanation={mgr.explanation ?? ''}
        />
      )}

      <SubordinateRepsTable
        reps={data.subordinateReps}
        onViewRep={(repId) => setSelectedRepId(repId)}
      />

      <PerformanceAuditDrawer
        open={Boolean(selectedRepId)}
        onClose={() => setSelectedRepId(null)}
        repId={selectedRepId}
        repName={selectedRep?.repName}
        periodId={data.period.id}
      />
    </div>
  );
}
