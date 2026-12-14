import { describe, it, expect, vi, beforeEach } from 'vitest';
import React from 'react';
import '@testing-library/jest-dom';
import { render, screen, waitFor, fireEvent, act } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ReportsPage } from '../features/reports/ReportsPage';
import { apiGet } from '../api/client';
import { authService } from '../services/AuthService';
import { reportService } from '../services/ReportService';
import { advancedReportService } from '../services/AdvancedReportService';
import * as exportUtils from '../utils/exportUtils';

vi.mock('../hooks/useAreas', () => ({
  useAreas: () => ({ areas: [{ id: 'area-01', code: 'KEL', name: 'Kelaniya' }] }),
}));
vi.mock('../hooks/useUsers', () => ({
  useUsers: () => ({ users: [{ id: 'rep-01', role: 'SALES_REP', name: 'Kasun Wickramasinghe' }] }),
}));
vi.mock('../api/client', () => ({
  apiGet: vi.fn(async (path: string) => {
    if (path.startsWith('/reports/sales/summary')) {
      return {
        rows: [{
          id: '2026-12', period: '2026-12', b2bNetRevenue: '60.0000', posNetRevenue: '40.0000',
          netRevenue: '100.0000', transactions: '2',
        }],
        total: 1,
        pageSize: 25,
        summary: { b2bNetRevenue: '60', posNetRevenue: '40', netRevenue: '100', transactions: '2' },
      };
    }
    return {
      rows: [], total: 0, pageSize: 25,
      summary: {
        productCount: 0, available: 0, reserved: 0, dispatch: 0, delivered: 0,
        sold: 0, damaged: 0, scrapOff: 0, outOfStockCount: 0, lowStockCount: 0,
      },
      asOf: null,
    };
  }),
}));

function renderReportsPage() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 0 } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter>
        <ReportsPage />
      </MemoryRouter>
    </QueryClientProvider>
  );
}

describe('Reports dashboard integration', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    vi.clearAllMocks();
    authService.switchRole('DIRECTOR');

    vi.spyOn(reportService, 'getExecutiveKpis').mockResolvedValue({
      grossRevenue: 100, totalCollected: 50, totalOutstanding: 25, totalOverdue: 5,
      totalOrdersCount: 2, activeCustomersCount: 1,
    });
    vi.spyOn(reportService, 'getSalesReport').mockResolvedValue({
      totalSales: 100, invoiceSales: 60, posSales: 40, totalOrders: 2, averageOrderValue: 50,
      salesByDate: [{ date: '2026-12', amount: 100 }],
      salesByRep: [], salesByCategory: [], salesByProduct: [],
    });
    vi.spyOn(reportService, 'getFinanceReport').mockResolvedValue({
      totalReceivables: 25, currentDue: 10, nearDue: 10, overdue: 5,
      agingBuckets: [{ bucket: 'Current', amount: 10, customerCount: 1 }],
      totalCollections: 50, collectionsByMethod: [], topDebtors: [],
    });
    vi.spyOn(reportService, 'getAreaPerformanceReport').mockResolvedValue({
      areaId: 'area-01', areaName: 'Kelaniya', region: 'Western Province Central',
      totalSales: 100, totalCollections: 50, totalTarget: 100, achievementPercentage: 100,
      activeCustomersCount: 1, repPerformance: [], topCustomers: [],
    });
    vi.spyOn(advancedReportService, 'getWeeklySalesPerformance').mockResolvedValue([]);
    vi.spyOn(advancedReportService, 'getCreditExceptions').mockResolvedValue([]);
    vi.spyOn(advancedReportService, 'getChequeRealizationAndAging').mockResolvedValue([]);
    vi.spyOn(advancedReportService, 'getCommissionLinkedSales').mockResolvedValue([]);
    vi.spyOn(advancedReportService, 'getPerformanceBasedCommission').mockResolvedValue([]);
    vi.spyOn(advancedReportService, 'getCommissionAdjustments').mockResolvedValue([]);
    vi.spyOn(advancedReportService, 'getCashierTillReconciliation').mockResolvedValue([]);
    vi.spyOn(advancedReportService, 'getDailyShowroomSummary').mockResolvedValue([]);
    vi.spyOn(advancedReportService, 'getPosChequeRegister').mockResolvedValue([]);
    vi.spyOn(advancedReportService, 'getPosAuditLog').mockResolvedValue([]);
    vi.spyOn(advancedReportService, 'getGrnSummary').mockResolvedValue([]);
  });

  it('renders overview KPIs from server sales summary and finance report', async () => {
    renderReportsPage();

    expect(screen.getByText('Enterprise Analytics & Reporting')).toBeInTheDocument();
    expect(screen.getByText('Executive Overview')).toBeInTheDocument();
    expect(screen.getByText('Sales Analytics')).toBeInTheDocument();
    expect(screen.getByText('Inventory Analytics')).toBeInTheDocument();
    expect(screen.getByText('Finance & Collections')).toBeInTheDocument();

    await waitFor(() => {
      expect(screen.getByText('Net Revenue')).toBeInTheDocument();
      expect(screen.getByText('Total Collections')).toBeInTheDocument();
      expect(screen.getByText('Receivables')).toBeInTheDocument();
      expect(screen.getByText('Monthly Sales Summary')).toBeInTheDocument();
    });
    expect(screen.getAllByText(/100\.00/).length).toBeGreaterThan(0);
    expect(screen.getByText(/up to 25 monthly periods/i)).toBeInTheDocument();
  });

  it('shows an error for an incomplete Sales Summary response instead of displaying false zeroes', async () => {
    vi.mocked(apiGet).mockImplementationOnce(async () => ({} as never));
    renderReportsPage();
    expect(await screen.findByText('The sales summary response is incomplete. Please retry.')).toBeInTheDocument();
    expect(screen.queryByText('Net Revenue')).toBeNull();
  });

  it('routes legacy dashboard tabs to authoritative report pages', async () => {
    renderReportsPage();

    await waitFor(() => expect(screen.getByText('Net Revenue')).toBeInTheDocument());

    fireEvent.click(screen.getByText('Sales Analytics'));
    expect(await screen.findByText('Sales Reports')).toBeInTheDocument();
    expect(screen.getByText('Sales Summary')).toBeInTheDocument();

    fireEvent.click(screen.getByText('Inventory Analytics'));
    expect(await screen.findByText('Inventory Overview')).toBeInTheDocument();
    expect(screen.getByText('Stock Aging')).toBeInTheDocument();

    fireEvent.click(screen.getByText('Finance & Collections'));
    expect(await screen.findByText('Total Trade Receivables')).toBeInTheDocument();
    expect(screen.getByText('Collections by Settlement Instrument')).toBeInTheDocument();

    fireEvent.click(screen.getByText('Area Performance'));
    expect(await screen.findByText('Area-wise Sales')).toBeInTheDocument();

    fireEvent.click(screen.getByText('Commission Analytics'));
    expect(await screen.findByText('Sales Targets')).toBeInTheDocument();
    expect(screen.getByText('Collection Targets')).toBeInTheDocument();

    fireEvent.click(screen.getByText('POS Analytics'));
    expect(await screen.findByText('Showroom Sales')).toBeInTheDocument();
  });

  it('triggers print from the overview toolbar', async () => {
    const printSpy = vi.spyOn(exportUtils, 'triggerPrintReport').mockImplementation(() => {});
    renderReportsPage();
    await waitFor(() => expect(screen.getByText('Net Revenue')).toBeInTheDocument());
    fireEvent.click(screen.getByText('Print'));
    expect(printSpy).toHaveBeenCalled();
  });

  it('applies and resets the overview date range', async () => {
    renderReportsPage();
    await waitFor(() => expect(screen.getByText('Start Date')).toBeInTheDocument());
    const dateInputs = screen.getAllByDisplayValue('');
    await act(async () => {
      fireEvent.change(dateInputs[0], { target: { value: '2026-01-01' } });
      await waitFor(() => {
        expect(apiGet).toHaveBeenCalledWith(expect.stringContaining('from=2026-01-01'));
      });
    });
    await act(async () => {
      fireEvent.click(screen.getByText('Reset Dates'));
    });
  });

  it('does not expose unsupported area filters or the Area Performance tab to AREA_MANAGER', async () => {
    authService.switchRole('AREA_MANAGER');
    renderReportsPage();
    await waitFor(() => expect(screen.getByText('Net Revenue')).toBeInTheDocument());
    expect(screen.queryByTestId('area-filter-select')).toBeNull();
    expect(screen.queryByText('Area Performance')).toBeNull();
  });

  it('does not call capped or sample-driven legacy services for non-Finance report views', async () => {
    const salesSpy = vi.mocked(reportService.getSalesReport);
    const kpiSpy = vi.mocked(reportService.getExecutiveKpis);
    const financeSpy = vi.mocked(reportService.getFinanceReport);
    const areaSpy = vi.mocked(reportService.getAreaPerformanceReport);
    const weeklySpy = vi.mocked(advancedReportService.getWeeklySalesPerformance);
    const commissionSpy = vi.mocked(advancedReportService.getCommissionLinkedSales);
    const posSpy = vi.mocked(advancedReportService.getDailyShowroomSummary);

    renderReportsPage();
    await waitFor(() => expect(screen.getByText('Net Revenue')).toBeInTheDocument());
    expect(apiGet).toHaveBeenCalledWith(expect.stringContaining('/reports/sales/summary'));
    expect(salesSpy).not.toHaveBeenCalled();
    expect(kpiSpy).not.toHaveBeenCalled();
    expect(financeSpy).toHaveBeenCalledTimes(1);
    expect(areaSpy).not.toHaveBeenCalled();

    fireEvent.click(screen.getByText('Inventory Analytics'));
    await waitFor(() => expect(apiGet).toHaveBeenCalledWith('/reports/inventory/stock-summary?page=1', expect.anything()));
    fireEvent.click(screen.getByText('Sales Analytics'));
    expect(await screen.findByText('Sales Reports')).toBeInTheDocument();
    fireEvent.click(screen.getByText('Area Performance'));
    expect(await screen.findByText('Area-wise Sales')).toBeInTheDocument();
    fireEvent.click(screen.getByText('Commission Analytics'));
    expect(await screen.findByText('Sales Targets')).toBeInTheDocument();
    fireEvent.click(screen.getByText('POS Analytics'));
    expect(await screen.findByText('Showroom Sales')).toBeInTheDocument();

    expect(salesSpy).not.toHaveBeenCalled();
    expect(kpiSpy).not.toHaveBeenCalled();
    expect(areaSpy).not.toHaveBeenCalled();
    expect(weeklySpy).not.toHaveBeenCalled();
    expect(commissionSpy).not.toHaveBeenCalled();
    expect(posSpy).not.toHaveBeenCalled();
    expect(vi.mocked(advancedReportService.getGrnSummary)).not.toHaveBeenCalled();

    fireEvent.click(screen.getByText('Finance & Collections'));
    expect(await screen.findByText('Total Trade Receivables')).toBeInTheDocument();
    expect(financeSpy).toHaveBeenCalledTimes(2);
  });
});
