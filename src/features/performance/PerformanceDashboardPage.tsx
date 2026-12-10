import React, { useEffect, useState } from 'react';
import { useAuth } from '../../hooks/useAuth';
import { useCommissionPeriods } from '../../api/commissions/commissions.hooks';
import { RepPersonalPerformanceView } from './RepPersonalPerformanceView';
import { ManagerTerritoryView } from './ManagerTerritoryView';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '../../components/ui/select';
import { Badge } from '../../components/ui/badge';
import { Calendar, MapPin, ShieldAlert, Store, TrendingUp, User } from 'lucide-react';

export function PerformanceDashboardPage() {
  const { role } = useAuth();

  const isSalesRep = role === 'SALES_REP';
  const isAreaManager = role === 'AREA_MANAGER';
  const isSalesManager = role === 'SALES_MANAGER';
  const isShowroomManager = role === 'SHOWROOM_MANAGER';
  const isEligibleRole = isSalesRep || isAreaManager || isSalesManager || isShowroomManager;

  const { data: periods = [] } = useCommissionPeriods(isEligibleRole);
  const [selectedPeriodId, setSelectedPeriodId] = useState('');

  useEffect(() => {
    if (!selectedPeriodId && periods.length > 0) {
      const open = periods.find((p) => p.status === 'OPEN');
      setSelectedPeriodId((open ?? periods[0]).id);
    }
  }, [periods, selectedPeriodId]);

  const roleSubtitle = isSalesRep
    ? 'Track your qualifying sales, cleared collections, and active commission scheme.'
    : isAreaManager
      ? 'Territory sales rep leaderboard, area totals, and your Area Manager commission statement.'
      : isSalesManager
        ? 'Track your Sales Manager performance and active commission scheme.'
        : isShowroomManager
          ? 'Track showroom POS sales performance and your active commission scheme.'
          : 'This module is available for Sales Rep, Area Manager, Sales Manager, and Showroom Manager.';

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200 pb-4">
        <div className="flex items-center gap-2.5">
          <span className="p-2 rounded-xl bg-indigo-600 text-white shadow-xs">
            <TrendingUp className="h-6 w-6" />
          </span>
          <div>
            <h1 className="text-xl font-bold text-slate-900 tracking-tight">
              Performance &amp; Incentives Desk
            </h1>
            <p className="text-xs text-slate-500">{roleSubtitle}</p>
          </div>
        </div>

        {isEligibleRole && (
          <div className="flex flex-wrap items-center gap-3">
            <Badge
              variant="outline"
              className="text-xs font-semibold py-1 px-2.5 border-slate-300 bg-white text-slate-700 shadow-2xs"
            >
              {isSalesRep && (
                <span className="flex items-center gap-1.5 text-indigo-700 font-bold">
                  <User className="h-3.5 w-3.5" /> Sales Representative
                </span>
              )}
              {isAreaManager && (
                <span className="flex items-center gap-1.5 text-emerald-700 font-bold">
                  <MapPin className="h-3.5 w-3.5" /> Area Manager
                </span>
              )}
              {isSalesManager && (
                <span className="flex items-center gap-1.5 text-purple-700 font-bold">
                  <TrendingUp className="h-3.5 w-3.5" /> Sales Manager
                </span>
              )}
              {isShowroomManager && (
                <span className="flex items-center gap-1.5 text-blue-700 font-bold">
                  <Store className="h-3.5 w-3.5" /> Showroom Manager
                </span>
              )}
            </Badge>

            <div className="flex items-center bg-white border border-slate-300 rounded-lg p-0.5 shadow-2xs">
              <Select value={selectedPeriodId} onValueChange={setSelectedPeriodId}>
                <SelectTrigger className="h-8 border-0 text-xs font-semibold min-w-52 bg-transparent text-slate-800 shadow-none focus:ring-0">
                  <Calendar className="h-3.5 w-3.5 mr-1.5 text-indigo-600" />
                  <SelectValue placeholder="Select Commission Period" />
                </SelectTrigger>
                <SelectContent>
                  {periods.map((p) => (
                    <SelectItem key={p.id} value={p.id} className="text-xs">
                      {p.label} ({p.startDate} → {p.endDate})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
        )}
      </div>

      {!isEligibleRole ? (
        <div className="bg-white border border-slate-200 rounded-xl p-12 text-center space-y-3">
          <ShieldAlert className="h-10 w-10 text-slate-400 mx-auto" />
          <h3 className="text-base font-semibold text-slate-900">Access Restricted</h3>
          <p className="text-xs text-slate-500 max-w-md mx-auto">
            This module is reserved for Sales Representatives, Area Managers, Sales Managers, and
            Showroom Managers.
          </p>
        </div>
      ) : !selectedPeriodId ? (
        <div className="bg-white border border-slate-200 rounded-xl p-10 text-center text-xs text-slate-500">
          Loading commission periods...
        </div>
      ) : isAreaManager ? (
        <ManagerTerritoryView periodId={selectedPeriodId} canSwitchArea={false} />
      ) : (
        <RepPersonalPerformanceView periodId={selectedPeriodId} />
      )}
    </div>
  );
}
export default PerformanceDashboardPage;
