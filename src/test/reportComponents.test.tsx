import { describe, it, expect, vi, beforeEach } from 'vitest';
import React from 'react';
import '@testing-library/jest-dom';
import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ReportsPage } from '../features/reports/ReportsPage';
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
  apiGet: vi.fn(async () => ({
    rows: [], total: 0, pageSize: 25,
    summary: { productCount: 0, available: 0, reserved: 0, dispatch: 0, delivered: 0, sold: 0, damaged: 0, scrapOff: 0, outOfStockCount: 0, lowStockCount: 0 },
    asOf: null,
  })),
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

describe('Phase 11 — Enterprise Analytics & Reporting UI Components', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    // Reset to DIRECTOR by default
    authService.switchRole('DIRECTOR');

    vi.spyOn(reportService, 'getExecutiveKpis').mockResolvedValue({
      grossRevenue: 100, totalCollected: 50, totalOutstanding: 25, totalOverdue: 5,
      totalOrdersCount: 2, activeCustomersCount: 1,
    });
    vi.spyOn(reportService, 'getSalesReport').mockResolvedValue({
      totalSales: 100, invoiceSales: 60, posSales: 40, totalOrders: 2, averageOrderValue: 50,
      salesByDate: [{ date: '2026-12-01', amount: 100 }],
      salesByRep: [{ repId: 'rep-01', repName: 'Kasun Wickramasinghe', amount: 100, orderCount: 2 }],
      salesByCategory: [{ category: 'Appliances', amount: 100, quantity: 2 }],
      salesByProduct: [{ productId: 'product-01', productName: 'Product', sku: 'SKU-1', quantity: 2, totalAmount: 100 }],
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

  it('renders ReportsPage with executive KPIs and tab navigation', async () => {
    renderReportsPage();

    // Page title and description
    expect(screen.getByText('Enterprise Analytics & Reporting')).toBeInTheDocument();
    expect(screen.getByText(/Single Source of Truth/i)).toBeInTheDocument();

    // Verify Tab headers
    expect(screen.getByText('Executive Overview')).toBeInTheDocument();
    expect(screen.getByText('Sales Analytics')).toBeInTheDocument();
    expect(screen.getByText('Inventory Analytics')).toBeInTheDocument();
    expect(screen.getByText('Finance & Collections')).toBeInTheDocument();
    expect(screen.getByText('Area Performance')).toBeInTheDocument();

    // Wait for data load
    await waitFor(() => {
      expect(screen.getByText('Gross Revenue')).toBeInTheDocument();
      expect(screen.getByText('Total Collections')).toBeInTheDocument();
      expect(screen.getByText('Receivables')).toBeInTheDocument();
    });
  });

  it('navigates seamlessly between tabs', async () => {
    renderReportsPage();

    await waitFor(() => {
      expect(screen.getByText('Gross Revenue')).toBeInTheDocument();
    });

    // 1. Switch to Sales Analytics
    fireEvent.click(screen.getByText('Sales Analytics'));
    await waitFor(() => {
      expect(screen.getByText('Sales Performance by Representative')).toBeInTheDocument();
      expect(screen.getByText('Sales by Product Category')).toBeInTheDocument();
    });

    // 2. Switch to Inventory Analytics
    fireEvent.click(screen.getByText('Inventory Analytics'));
    await waitFor(() => {
      expect(screen.getByText('Inventory Overview')).toBeInTheDocument();
      expect(screen.getByText('Stock Aging')).toBeInTheDocument();
      expect(screen.getByText('Low Stock & Reorder')).toBeInTheDocument();
    });

    // 3. Switch to Finance & Collections
    fireEvent.click(screen.getByText('Finance & Collections'));
    await waitFor(() => {
      expect(screen.getByText('Total Trade Receivables')).toBeInTheDocument();
      expect(screen.getByText('Collections by Settlement Instrument')).toBeInTheDocument();
    });

    // 4. Switch to Area Performance
    fireEvent.click(screen.getByText('Area Performance'));
    await waitFor(() => {
      expect(screen.getByText(/Territory Target/i)).toBeInTheDocument();
      expect(screen.getByText(/Sales Rep Territory Performance/i)).toBeInTheDocument();
    });
  });

  it('triggers print when clicking Print button', async () => {
    const printSpy = vi.spyOn(exportUtils, 'triggerPrintReport');

    renderReportsPage();

    // Wait for KPI data to load
    await waitFor(() => {
      expect(screen.getByText('Gross Revenue')).toBeInTheDocument();
    });

    const printBtn = screen.getByText('Print');
    fireEvent.click(printBtn);

    expect(printSpy).toHaveBeenCalled();
    printSpy.mockRestore();
  });

  it('applies date range filter correctly', async () => {
    renderReportsPage();

    await waitFor(() => {
      expect(screen.getByText('Start Date')).toBeInTheDocument();
    });

    const startDateInputs = screen.getAllByDisplayValue('');
    const startDateInput = startDateInputs[0];
    fireEvent.change(startDateInput, { target: { value: '2025-01-01' } });

    await waitFor(() => {
      expect(screen.getByText('Reset Filters')).toBeInTheDocument();
    });

    // Reset filters
    fireEvent.click(screen.getByText('Reset Filters'));
  });

  it('enforces territory locking for AREA_MANAGER role', async () => {
    authService.switchRole('AREA_MANAGER');

    renderReportsPage();

    await waitFor(() => {
      expect(screen.getByText(/Territory: (Kelaniya|Western Province Central)/i)).toBeInTheDocument();
    });

    // Area dropdown should be disabled
    const areaSelect = screen.getByTestId('area-filter-select');
    expect(areaSelect).toBeDisabled();
  });

  it('hides Area Performance tab and locks portfolio for SALES_REP role', async () => {
    authService.switchRole('SALES_REP');

    renderReportsPage();

    await waitFor(() => {
      expect(screen.getByText(/Portfolio: Test DIRECTOR \(Sales Rep\)/i)).toBeInTheDocument();
    });

    // Area Performance tab must NOT be visible for Sales Rep
    expect(screen.queryByText('Area Performance')).toBeNull();
  });

  it('reuses overview requests and avoids loading unrelated reports', async () => {
    const salesSpy = vi.spyOn(reportService, 'getSalesReport');
    const financeSpy = vi.spyOn(reportService, 'getFinanceReport');
    const kpiSpy = vi.spyOn(reportService, 'getExecutiveKpis');
    const grnSpy = vi.spyOn(advancedReportService, 'getGrnSummary');
    const weeklySpy = vi.mocked(advancedReportService.getWeeklySalesPerformance);
    const creditSpy = vi.mocked(advancedReportService.getCreditExceptions);
    const chequeAgingSpy = vi.mocked(advancedReportService.getChequeRealizationAndAging);
    const areaSpy = vi.spyOn(reportService, 'getAreaPerformanceReport');
    const commissionSalesSpy = vi.mocked(advancedReportService.getCommissionLinkedSales);
    const performanceCommissionSpy = vi.mocked(advancedReportService.getPerformanceBasedCommission);
    const commissionAdjustmentSpy = vi.mocked(advancedReportService.getCommissionAdjustments);
    const tillSpy = vi.mocked(advancedReportService.getCashierTillReconciliation);
    const showroomSpy = vi.mocked(advancedReportService.getDailyShowroomSummary);
    const posChequeSpy = vi.mocked(advancedReportService.getPosChequeRegister);
    const posAuditSpy = vi.mocked(advancedReportService.getPosAuditLog);

    renderReportsPage();

    await waitFor(() => expect(screen.getByText('Gross Revenue')).toBeInTheDocument());
    expect(salesSpy).toHaveBeenCalledTimes(1);
    expect(financeSpy).toHaveBeenCalledTimes(1);
    expect(kpiSpy).toHaveBeenCalledTimes(1);
    expect(grnSpy).not.toHaveBeenCalled();

    fireEvent.click(screen.getByText('Inventory Analytics'));
    await waitFor(() => expect(screen.getByText('Inventory Overview')).toBeInTheDocument());
    expect(salesSpy).toHaveBeenCalledTimes(1);
    expect(financeSpy).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByText('Sales Analytics'));
    await waitFor(() => expect(screen.getByText('Sales Performance by Representative')).toBeInTheDocument());
    expect(salesSpy).toHaveBeenCalledTimes(2);
    expect(financeSpy).toHaveBeenCalledTimes(1);
    expect(weeklySpy).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByText('Finance & Collections'));
    await waitFor(() => expect(screen.getByText('Total Trade Receivables')).toBeInTheDocument());
    expect(financeSpy).toHaveBeenCalledTimes(2);
    expect(creditSpy).toHaveBeenCalledTimes(1);
    expect(chequeAgingSpy).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByText('Area Performance'));
    await waitFor(() => expect(screen.getByText(/Territory Target/i)).toBeInTheDocument());
    expect(areaSpy).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByText('Commission Analytics'));
    await waitFor(() => expect(screen.getByText('Performance Based Commission')).toBeInTheDocument());
    expect(commissionSalesSpy).toHaveBeenCalledTimes(1);
    expect(performanceCommissionSpy).toHaveBeenCalledTimes(1);
    expect(commissionAdjustmentSpy).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByText('POS Analytics'));
    await waitFor(() => expect(screen.getByText('Daily Showroom Sales Summary')).toBeInTheDocument());
    expect(tillSpy).toHaveBeenCalledTimes(1);
    expect(showroomSpy).toHaveBeenCalledTimes(1);
    expect(posChequeSpy).toHaveBeenCalledTimes(1);
    expect(posAuditSpy).toHaveBeenCalledTimes(1);

    expect(grnSpy).not.toHaveBeenCalled();
  });
});
