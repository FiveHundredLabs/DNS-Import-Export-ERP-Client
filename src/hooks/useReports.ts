import { useState, useEffect, useCallback, useRef } from 'react';
import { reportService } from '../services/ReportService';
import { advancedReportService } from '../services/AdvancedReportService';
import { useAuth } from './useAuth';
import {
  ReportFilter,
  ExecutiveKpiSummary,
  SalesSummaryReport,
  FinanceReport,
  AreaPerformanceReport,
} from '../types/reports';

export type ReportsView = 'overview' | 'sales' | 'inventory' | 'finance' | 'area' | 'commission' | 'pos';

export function useReports(activeView: ReportsView, initialFilter: ReportFilter = {}) {
  const { user } = useAuth();
  const [filter, setFilter] = useState<ReportFilter>(() => {
    const f: ReportFilter = { ...initialFilter };
    if (user?.role === 'SALES_REP') {
      f.salesRepId = user.id;
      if (user.areaId) f.areaId = user.areaId;
    } else if (user?.role === 'AREA_MANAGER') {
      if (user.areaId) f.areaId = user.areaId;
    }
    return f;
  });

  const [kpis, setKpis] = useState<ExecutiveKpiSummary | null>(null);
  const [salesReport, setSalesReport] = useState<SalesSummaryReport | null>(null);
  const [financeReport, setFinanceReport] = useState<FinanceReport | null>(null);
  const [areaPerformance, setAreaPerformance] = useState<AreaPerformanceReport | null>(null);
  const [selectedAreaId, setSelectedAreaId] = useState<string>(user?.areaId || 'area-01');

  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  const [advancedReports, setAdvancedReports] = useState<any>({});
  const requestVersion = useRef(0);

  const fetchReports = useCallback(async () => {
    const version = ++requestVersion.current;
    if (!user) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    setKpis(null);
    setSalesReport(null);
    setFinanceReport(null);
    setAreaPerformance(null);
    setAdvancedReports({});

    try {
      switch (activeView) {
        case 'overview': {
          const salesPromise = reportService.getSalesReport(user, filter);
          const financePromise = reportService.getFinanceReport(user, filter);
          const [kpiRes, salesRes, finRes] = await Promise.all([
            reportService.getExecutiveKpis(user, filter, {
              salesReport: salesPromise,
              financeReport: financePromise,
            }),
            salesPromise,
            financePromise,
          ]);
          if (version !== requestVersion.current) return;
          setKpis(kpiRes);
          setSalesReport(salesRes);
          setFinanceReport(finRes);
          break;
        }
        case 'sales': {
          const [salesRes, weeklySales] = await Promise.all([
            reportService.getSalesReport(user, filter),
            advancedReportService.getWeeklySalesPerformance(user, filter),
          ]);
          if (version !== requestVersion.current) return;
          setSalesReport(salesRes);
          setAdvancedReports({ weeklySalesPerformance: weeklySales });
          break;
        }
        case 'finance': {
          const [finRes, creditExceptions, chequeRealizationAndAging] = await Promise.all([
            reportService.getFinanceReport(user, filter),
            advancedReportService.getCreditExceptions(user, filter),
            advancedReportService.getChequeRealizationAndAging(user, filter),
          ]);
          if (version !== requestVersion.current) return;
          setFinanceReport(finRes);
          setAdvancedReports({ creditExceptions, chequeRealizationAndAging });
          break;
        }
        case 'area': {
          if (user.role === 'DIRECTOR' || user.role === 'MANAGER') {
            const areaToFetch = selectedAreaId || filter.areaId || 'area-01';
            const areaRes = await reportService.getAreaPerformanceReport(areaToFetch, user, filter);
            if (version !== requestVersion.current) return;
            setAreaPerformance(areaRes);
          }
          break;
        }
        case 'commission': {
          const [commissionLinkedSales, performanceCommission, commissionAdjustments] = await Promise.all([
            advancedReportService.getCommissionLinkedSales(user, filter),
            advancedReportService.getPerformanceBasedCommission(user, filter),
            advancedReportService.getCommissionAdjustments(user, filter),
          ]);
          if (version !== requestVersion.current) return;
          setAdvancedReports({ commissionLinkedSales, performanceCommission, commissionAdjustments });
          break;
        }
        case 'pos': {
          const [tillReconciliation, dailyShowroomSummary, posChequeRegister, posAuditLog] = await Promise.all([
            advancedReportService.getCashierTillReconciliation(user, filter),
            advancedReportService.getDailyShowroomSummary(user, filter),
            advancedReportService.getPosChequeRegister(user, filter),
            advancedReportService.getPosAuditLog(user, filter),
          ]);
          if (version !== requestVersion.current) return;
          setAdvancedReports({ tillReconciliation, dailyShowroomSummary, posChequeRegister, posAuditLog });
          break;
        }
        case 'inventory':
          // InventoryAnalyticsTab uses its server-backed StockBalance summary query.
          break;
      }
    } catch (err: any) {
      if (version === requestVersion.current) {
        setError(err?.message || 'Failed to load enterprise reports');
      }
    } finally {
      if (version === requestVersion.current) setLoading(false);
    }
  }, [user, filter, selectedAreaId, activeView]);

  useEffect(() => {
    void fetchReports();
    return () => { requestVersion.current += 1; };
  }, [fetchReports]);

  const updateFilter = useCallback((updates: Partial<ReportFilter>) => {
    setFilter((prev) => {
      const next = { ...prev, ...updates };
      // Prevent role violations
      if (user?.role === 'SALES_REP') {
        next.salesRepId = user.id;
      } else if (user?.role === 'AREA_MANAGER') {
        next.areaId = user.areaId;
      }
      return next;
    });
    if (updates.areaId && user?.role !== 'AREA_MANAGER') {
      setSelectedAreaId(updates.areaId);
    }
  }, [user]);

  const resetFilter = useCallback(() => {
    const defaultF: ReportFilter = {};
    if (user?.role === 'SALES_REP') {
      defaultF.salesRepId = user.id;
      if (user.areaId) defaultF.areaId = user.areaId;
    } else if (user?.role === 'AREA_MANAGER') {
      if (user.areaId) defaultF.areaId = user.areaId;
    } else {
      setSelectedAreaId('area-01');
    }
    setFilter(defaultF);
  }, [user]);

  return {
    filter,
    updateFilter,
    resetFilter,
    kpis,
    salesReport,
    financeReport,
    areaPerformance,
    selectedAreaId,
    setSelectedAreaId,
    loading,
    error,
    refresh: fetchReports,
    advancedReports,
  };
}
