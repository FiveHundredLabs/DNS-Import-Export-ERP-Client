import { useState, useEffect, useCallback, useRef } from 'react';
import { apiGet } from '../api/client';
import { useAuth } from './useAuth';
import {
  ReportFilter,
  ReportsOverviewMetrics,
  SalesSummaryReport,
  FinanceReport,
} from '../types/reports';

interface ServerFinanceOverview {
  financeReport: FinanceReport;
  creditExceptions: Array<{
    customerId: string;
    customerName: string;
    orderAmount: number;
    creditLimit: number;
    exceededAmount: number;
    approvedBy: string;
  }>;
  chequeRealizationAndAging: Array<{
    chequeNumber: string;
    customerName: string;
    amount: number;
    dueDate: string;
    status: string;
  }>;
}

export type ReportsView = 'overview' | 'sales' | 'inventory' | 'finance' | 'area' | 'commission' | 'pos';

type NumericReportValue = number | string | null | undefined;

interface ServerSalesSummary {
  rows: Array<{
    period: string;
    netRevenue: NumericReportValue;
  }>;
  summary: {
    b2bNetRevenue: NumericReportValue;
    posNetRevenue: NumericReportValue;
    netRevenue: NumericReportValue;
    transactions: NumericReportValue;
  };
}

function numericValue(value: NumericReportValue): number {
  if (value == null || (typeof value === 'string' && value.trim() === '')) {
    throw new Error('The sales summary response is missing a numeric value.');
  }
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) throw new Error('The sales summary response contains an invalid numeric value.');
  return parsed;
}

function mapSalesSummary(result: ServerSalesSummary): SalesSummaryReport {
  if (!result || !Array.isArray(result.rows) || !result.summary) {
    throw new Error('The sales summary response is incomplete. Please retry.');
  }
  const summary = result.summary;
  const netRevenue = numericValue(summary.netRevenue);
  const transactions = numericValue(summary.transactions);
  return {
    totalSales: netRevenue,
    invoiceSales: numericValue(summary.b2bNetRevenue),
    posSales: numericValue(summary.posNetRevenue),
    totalOrders: transactions,
    averageOrderValue: transactions > 0 ? netRevenue / transactions : 0,
    salesByDate: result.rows.map((row) => {
      if (!row.period) throw new Error('The sales summary response contains a row without a period.');
      return { date: row.period, amount: numericValue(row.netRevenue) };
    }),
    salesByRep: [],
    salesByCategory: [],
    salesByProduct: [],
  };
}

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

  const [kpis, setKpis] = useState<ReportsOverviewMetrics | null>(null);
  const [salesReport, setSalesReport] = useState<SalesSummaryReport | null>(null);
  const [financeReport, setFinanceReport] = useState<FinanceReport | null>(null);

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
    setAdvancedReports({});

    try {
      switch (activeView) {
        case 'overview': {
          const params = new URLSearchParams({ page: '1', groupBy: 'month' });
          const finParams = new URLSearchParams();
          if (filter.startDate) {
            params.set('from', filter.startDate);
            finParams.set('from', filter.startDate);
          }
          if (filter.endDate) {
            params.set('to', filter.endDate);
            finParams.set('to', filter.endDate);
          }
          const finQs = finParams.toString();
          const salesPromise = apiGet<ServerSalesSummary>(`/reports/sales/summary?${params.toString()}`)
            .then(mapSalesSummary);
          const financePromise = apiGet<ServerFinanceOverview>(
            `/reports/sales/finance-overview${finQs ? `?${finQs}` : ''}`
          );
          const [salesRes, finOverview] = await Promise.all([
            salesPromise,
            financePromise,
          ]);
          if (version !== requestVersion.current) return;
          const finRes = finOverview.financeReport;
          setKpis({
            netRevenue: salesRes.totalSales,
            totalCollected: finRes.totalCollections,
            totalOutstanding: finRes.totalReceivables,
            totalOverdue: finRes.overdue,
            salesTransactions: salesRes.totalOrders,
          });
          setSalesReport(salesRes);
          setFinanceReport(finRes);
          break;
        }
        case 'finance': {
          const finParams = new URLSearchParams();
          if (filter.startDate) finParams.set('from', filter.startDate);
          if (filter.endDate) finParams.set('to', filter.endDate);
          const finQs = finParams.toString();
          const finOverview = await apiGet<ServerFinanceOverview>(
            `/reports/sales/finance-overview${finQs ? `?${finQs}` : ''}`
          );
          if (version !== requestVersion.current) return;
          setFinanceReport(finOverview.financeReport);
          setAdvancedReports({
            creditExceptions: finOverview.creditExceptions,
            chequeRealizationAndAging: finOverview.chequeRealizationAndAging,
          });
          break;
        }
        case 'sales':
        case 'inventory':
        case 'area':
        case 'commission':
        case 'pos':
          // These tabs link to dedicated server-backed reports; they need no legacy dashboard query.
          break;
      }
    } catch (err: any) {
      if (version === requestVersion.current) {
        setError(err?.message || 'Failed to load enterprise reports');
      }
    } finally {
      if (version === requestVersion.current) setLoading(false);
    }
  }, [user, filter, activeView]);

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
  }, [user]);

  const resetFilter = useCallback(() => {
    const defaultF: ReportFilter = {};
    if (user?.role === 'SALES_REP') {
      defaultF.salesRepId = user.id;
      if (user.areaId) defaultF.areaId = user.areaId;
    } else if (user?.role === 'AREA_MANAGER') {
      if (user.areaId) defaultF.areaId = user.areaId;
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
    loading,
    error,
    refresh: fetchReports,
    advancedReports,
  };
}
