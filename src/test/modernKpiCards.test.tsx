import { describe, it, expect, vi, beforeEach } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { DollarSign, ShieldCheck, Truck, Wallet } from 'lucide-react';
import { formatFullLkrAmount, ModernKpiCard } from '../features/dashboard/components/executive/ModernKpiCard';
import { DirectorDashboard } from '../features/dashboard/DirectorDashboard';
import { ManagerDashboard } from '../features/dashboard/ManagerDashboard';
import { SalesManagerDashboard } from '../features/dashboard/SalesManagerDashboard';
import { PurchasingDashboard } from '../features/purchasing/PurchasingDashboard';
import { StockManagerDashboard } from '../features/dashboard/StockManagerDashboard';
import { StockKeeperDashboard } from '../features/dashboard/StockKeeperDashboard';
import { ShowroomManagerDashboard } from '../features/dashboard/ShowroomManagerDashboard';
import { AreaManagerDashboard } from '../features/dashboard/AreaManagerDashboard';
import type { UserRole } from '../types/auth';
import type {
  AreaManagerDashboardResponse,
  DirectorDashboardResponse,
  InventoryDashboardResponse,
  ManagerDashboardResponse,
  PurchasingDashboardResponse,
  SalesManagerDashboardResponse,
  ShowroomManagerDashboardResponse,
} from '../api/dashboards/dashboards.types';

const mockNavigate = vi.fn();
let mockRole: UserRole = 'MANAGER';

vi.mock('react-router-dom', async () => {
  const actual = await vi.importActual<typeof import('react-router-dom')>('react-router-dom');
  return {
    ...actual,
    useNavigate: () => mockNavigate,
  };
});

vi.mock('../hooks/useAuth', () => ({
  useAuth: () => ({
    role: mockRole,
    currentUser: { id: 'usr-1', name: 'Nimal Perera', email: 'nimal@dns.lk', role: mockRole, phone: '', isActive: true },
    rawUser: { id: 'usr-1', name: 'Nimal Perera', email: 'nimal@dns.lk', role: mockRole, phone: '', isActive: true },
    isAuthenticated: true,
    isInitializing: false,
    hasPermission: () => true,
    canAccessRoute: () => true,
  }),
}));

vi.mock('../api/inventory/inventory.hooks', () => ({
  useStockValuation: () => ({
    data: { summary: { goodInHouseStockValue: '15420500.50', incompleteBatchCount: 0 } },
    isPending: false,
    isError: false,
  }),
}));

const sampleDirectorDashboard: DirectorDashboardResponse = {
  range: '30d',
  generatedAt: '2026-12-16T00:00:00.000Z',
  areas: [{ id: 'a1', name: 'Colombo' }],
  kpis: {
    totalNetRevenue: { value: 12450800.5, delta: { value: '9.1%', isPositive: true }, b2bValue: 9200500, posValue: 3250300.5 },
    verifiedCollections: { value: 10125400, delta: { value: '5.4%', isPositive: true }, collectionRatePct: 81.3 },
    openReceivables: { value: 3450200, overdueAmount: 840100, overdueCount: 6 },
    pendingExecutiveApprovals: { count: 7, breakdown: '4 Orders · 3 POs' },
  },
  revenueTrend: [
    { label: 'W1', date: '2026-11-20', b2b: 2000000, pos: 800000, total: 2800000, orders: 12, collections: 2400000 },
    { label: 'W2', date: '2026-11-27', b2b: 2500000, pos: 900000, total: 3400000, orders: 15, collections: 2900000 },
  ],
  territoryBreakdown: [
    { areaId: 'a1', areaName: 'Colombo', managerName: 'Kasun', revenue: 7200000, target: 7000000, sharePct: 58, collectionRatePct: 85, activeDealers: 20 },
  ],
  paymentMix: { total: 10125400, items: [{ method: 'Cash', amount: 4000000, sharePct: 40, color: '#10B981' }, { method: 'Bank', amount: 6125400, sharePct: 60, color: '#6366F1' }] },
  inventoryHealth: { available: 1200, reserved: 140, dispatch: 30, delivered: 50, sold: 900, damaged: 12, scrapOff: 2, totalSkuCount: 45, lowStockCount: 3 },
  orderToCashFunnel: { quotationsCount: 20, ordersCount: 15, deliveredCount: 12, invoicedCount: 11, conversionRatePct: 75, averageOrderValue: 450000, aovDelta: { value: '3%', isPositive: true }, aovTrend: [], openPoCommitment: 1200000, openPoCount: 4 },
  executiveApprovalQueue: [],
  recentAuditTrail: [],
};

const sampleManagerDashboard: ManagerDashboardResponse = {
  range: '30d',
  generatedAt: '2026-12-16T00:00:00.000Z',
  kpis: {
    netSales: { value: 4250000, delta: { value: '8.4%', isPositive: true }, b2bValue: 3100000, posValue: 1150000 },
    pendingApprovals: { count: 9, urgentCount: 3 },
    cashInHand: { value: 640000.75, unhandedCount: 6, overdue24hCount: 2 },
    fulfillmentRate: { ratePct: 86.7, delta: { value: '2.1%', isPositive: true }, awaitingDispatchCount: 4 },
  },
  salesVsCollectionsTrend: [
    { label: 'W1', sales: 900000, collections: 720000, orders: 14 },
    { label: 'W2', sales: 1120000, collections: 980000, orders: 19 },
  ],
  approvalsByDepartment: [
    { department: 'Sales Orders', count: 4, color: '#6366F1', route: '/approvals/my-approvals' },
    { department: 'Purchasing', count: 3, color: '#F59E0B', route: '/approvals/my-approvals' },
  ],
  showroomPulse: { openSessions: 2, totalTerminals: 2, todayNetSales: 185000, pendingDayStarts: 0, pendingCashMovements: 1, pendingVariances: 1 },
  warehousePulse: { lowStockSkus: 5, damagedUnits: 7, pendingGrns: 2, inTransitDeliveries: 3 },
  procurementPulse: { pendingApprovalCount: 2, approvedOpenCount: 4, partiallyReceivedCount: 1, openCommitmentValue: 1450000 },
  priorityApprovalQueue: [],
  overdueHandovers: [
    { repId: 'r1', repName: 'Yesandu', areaName: 'Maharagama', amount: 420000, receiptsCount: 4, hoursHeld: 30, isOverdue24h: true },
    { repId: 'r2', repName: 'Chandu', areaName: 'Kandy', amount: 220000.75, receiptsCount: 2, hoursHeld: 14, isOverdue24h: false },
  ],
};

const sampleSalesManagerDashboard: SalesManagerDashboardResponse = {
  range: '30d',
  periodLabel: 'Dec 2026',
  generatedAt: '2026-12-16T00:00:00.000Z',
  kpis: {
    companyNetSales: { value: 8400000, target: 10000000, attainmentPct: 84.0, delta: { value: '6.2%', isPositive: true } },
    approvedCollections: { value: 6850000, efficiencyPct: 81.5, delta: { value: '3.4%', isPositive: true } },
    unpaidReceivables: { value: 2480000.25, overdueAmount: 920000, overdueInvoices: 7 },
    salesForceHealth: { activeAreaManagers: 4, activeSalesReps: 18, pendingApprovals: 5 },
  },
  monthlyTargetTrend: [
    { month: 'Nov', b2bSales: 6200000, posSales: 1400000, target: 9500000, collections: 6400000 },
    { month: 'Dec', b2bSales: 6900000, posSales: 1500000, target: 10000000, collections: 6850000 },
  ],
  territoryAttainment: [
    { areaId: 'a1', areaName: 'Colombo', managerId: 'm1', managerName: 'Kasun', target: 4000000, invoicedSales: 4200000, approvedCollections: 3600000, achievementPct: 105, reps: [] },
  ],
  topUnpaidInvoices: [],
  agingBuckets: [{ bucket: 'Current', amount: 1560000, invoiceCount: 11, color: '#10B981' }],
  collectionsRecoveryTrend: [{ month: 'Nov', collected: 6400000 }, { month: 'Dec', collected: 6850000 }],
  pendingDecisions: { orders: [], quotations: [], customers: [], posVariances: [] },
};

const samplePurchasingDashboard: PurchasingDashboardResponse = {
  role: 'PURCHASING_MANAGER',
  generatedAt: '2026-12-16T00:00:00.000Z',
  kpis: {
    totalProcurementValue: 9650400.5,
    totalPoCount: 14,
    pendingActionCount: 3,
    pendingActionLabel: 'Pending Verification',
    pendingActionSubtext: 'Submitted POs awaiting verification',
    approvedReadyForGrnCount: 6,
    partiallyReceivedCount: 2,
    activeSuppliersCount: 11,
    totalGrnsCount: 28,
  },
  recentPurchaseOrders: [],
  actionQueue: [],
  keySuppliers: [],
};

const sampleInventoryDashboard: InventoryDashboardResponse = {
  role: 'STOCK_MANAGER',
  generatedAt: '2026-12-16T00:00:00.000Z',
  stages: { available: 1420, reserved: 180, dispatch: 45, delivered: 90, sold: 1100, damaged: 18, scrapOff: 4, totalSkuCount: 62, lowStockCount: 5 },
  kpis: {
    activeSkusCount: 62,
    availableUnits: 1420,
    reservedUnits: 180,
    draftOrRejectedGrnsCount: 3,
    ordersReadyToDispatchCount: 8,
    inTransitDeliveryNotesCount: 5,
    grnsPendingVerificationCount: 4,
    dnRejectionsOrCancellationsCount: 2,
    damagedUnitsCount: 18,
    damagedStockValuation: 485250.5,
  },
  lowStockWatch: [],
  pendingGrnVerifications: [],
  pendingDeliveryDecisions: [],
  damagedStockWatch: [],
};

const sampleShowroomDashboard: ShowroomManagerDashboardResponse = {
  generatedAt: '2026-12-16T00:00:00.000Z',
  dailyTokenStatus: { hasActiveToken: true, tokenHint: 'TOK-88' },
  kpis: {
    openSessionsCount: 2,
    totalTerminalsCount: 3,
    expectedDrawerCash: 342500,
    pendingApprovalsCount: 4,
    todayNetSales: 765250.5,
    todayTransactionsCount: 23,
    todayRefundsTotal: 15000,
  },
  activeAndPendingSessions: [],
  pendingWarrantyReplacements: [],
  pendingCashMovements: [],
};

const sampleAreaManagerDashboard: AreaManagerDashboardResponse = {
  generatedAt: '2026-12-16T00:00:00.000Z',
  areaProfile: { areaId: 'a1', areaName: 'Maharagama', activeRepsCount: 6, activeDealersCount: 42 },
  salesPerformance: { todaySales: 185000, todayTarget: 250000, mtdSales: 2450000, mtdTarget: 3000000 },
  kpis: { areaOutstandingAr: 1895600.5, pendingOrderApprovals: 5, activeFieldOfficers: 6, overdueDealersCount: 4 },
  warrantyAlert: null,
  teamLeaderboard: [],
  recentAreaOrders: [],
};

vi.mock('../api/dashboards/dashboards.hooks', () => ({
  useDirectorDashboard: () => ({ data: sampleDirectorDashboard, isPending: false, isError: false, error: null, isFetching: false, refetch: vi.fn() }),
  useManagerDashboard: () => ({ data: sampleManagerDashboard, isPending: false, isError: false, error: null, isFetching: false, refetch: vi.fn() }),
  useSalesManagerDashboardLive: () => ({ data: sampleSalesManagerDashboard, isPending: false, isError: false, error: null, isFetching: false, refetch: vi.fn() }),
  usePurchasingDashboard: () => ({ data: samplePurchasingDashboard, isPending: false, isError: false, error: null, isFetching: false, refetch: vi.fn() }),
  useInventoryDashboard: () => ({ data: sampleInventoryDashboard, isPending: false, isError: false, error: null, isFetching: false, refetch: vi.fn() }),
  useShowroomManagerDashboard: () => ({ data: sampleShowroomDashboard, isPending: false, isError: false, error: null, isFetching: false, refetch: vi.fn() }),
  useAreaManagerDashboard: () => ({ data: sampleAreaManagerDashboard, isPending: false, isError: false, error: null, isFetching: false, refetch: vi.fn() }),
}));

describe('Modern KPI Cards & All Role Dashboards', () => {
  beforeEach(() => {
    mockRole = 'MANAGER';
    mockNavigate.mockClear();
  });

  it('displays full non-truncated currency values with smaller LKR prefix and zero truncate classes', () => {
    const onCardClick = vi.fn();
    const { container } = render(
      <div>
        <ModernKpiCard
          title="Operational Revenue Overview"
          subtitle="Last 30 days · B2B & Showroom"
          valuePrefix="LKR"
          value={formatFullLkrAmount(12450800.5)}
          infoTooltip="Full revenue breakdown"
          icon={DollarSign}
          theme="indigo"
          sparklineVariant="area"
          sparklineData={[]}
          onClick={onCardClick}
        />
        <ModernKpiCard title="Fulfillment" subtitle="Orders" value="86.7" valueSuffix="%" infoTooltip="Info B" icon={Truck} theme="amber" sparklineVariant="bars" sparklineData={[42]} />
        <ModernKpiCard title="Pending" subtitle="Queue" value="0" infoTooltip="Info C" icon={ShieldCheck} theme="coral" sparklineVariant="softArea" sparklineData={[0, 0, 0]} />
        <ModernKpiCard title="Cash" subtitle="Wallet" valuePrefix="LKR" value={formatFullLkrAmount(2480000)} infoTooltip="Info D" icon={Wallet} theme="rose" sparklineVariant="dottedArea" sparklineData={[10, 45, 28, 70, 32]} />
      </div>,
    );

    expect(container.innerHTML).not.toContain('NaN');
    expect(container.innerHTML).not.toContain('truncate');
    expect(screen.getByText('12,450,800.50')).toBeInTheDocument();
    expect(screen.getByText('2,480,000.00')).toBeInTheDocument();

    const infoBtn = screen.getByRole('button', { name: 'About Operational Revenue Overview' });
    fireEvent.click(infoBtn);
    expect(screen.getByRole('tooltip')).toHaveTextContent('Full revenue breakdown');
    expect(onCardClick).not.toHaveBeenCalled();
  });

  it('renders full LKR values on Director, Manager, and Sales Manager dashboards', () => {
    mockRole = 'DIRECTOR';
    const d1 = render(<MemoryRouter><DirectorDashboard /></MemoryRouter>);
    expect(screen.getByText('12,450,800.50')).toBeInTheDocument();
    expect(screen.getByText('10,125,400.00')).toBeInTheDocument();
    expect(screen.getByText('3,450,200.00')).toBeInTheDocument();
    expect(
      screen.queryByText(/Company-wide commercial revenue, territory performance/i),
    ).not.toBeInTheDocument();
    expect(d1.container.querySelector('.xl\\:grid-cols-4')).toBeTruthy();
    d1.unmount();

    mockRole = 'MANAGER';
    const d2 = render(<MemoryRouter><ManagerDashboard /></MemoryRouter>);
    expect(screen.getByText('4,250,000.00')).toBeInTheDocument();
    expect(screen.getByText('640,000.75')).toBeInTheDocument();
    expect(screen.getByText('86.7')).toBeInTheDocument();
    expect(
      screen.queryByText(/Real-time commercial cashflow, multi-department approvals/i),
    ).not.toBeInTheDocument();
    expect(d2.container.querySelector('.xl\\:grid-cols-4')).toBeTruthy();
    d2.unmount();

    mockRole = 'SALES_MANAGER';
    const d3 = render(<MemoryRouter><SalesManagerDashboard /></MemoryRouter>);
    expect(screen.getByText('8,400,000.00')).toBeInTheDocument();
    expect(screen.getByText('2,480,000.25')).toBeInTheDocument();
    expect(screen.getByText('81.5')).toBeInTheDocument();
    d3.unmount();
  });

  it('renders full values on Purchasing, Stock Manager, Stock Keeper, Showroom Manager, and Area Manager dashboards', () => {
    mockRole = 'PURCHASING_MANAGER';
    const p1 = render(<MemoryRouter><PurchasingDashboard /></MemoryRouter>);
    expect(screen.getByText('9,650,400.50')).toBeInTheDocument();
    expect(screen.getByText('Pending Verification')).toBeInTheDocument();
    p1.unmount();

    mockRole = 'STOCK_MANAGER';
    const s1 = render(<MemoryRouter><StockManagerDashboard /></MemoryRouter>);
    expect(screen.getByText('485,250.50')).toBeInTheDocument();
    expect(screen.getByText('Damaged Stock Valuation')).toBeInTheDocument();
    s1.unmount();

    mockRole = 'STOCK_KEEPER';
    const s2 = render(<MemoryRouter><StockKeeperDashboard /></MemoryRouter>);
    expect(screen.getByText('Orders Ready to Dispatch')).toBeInTheDocument();
    expect(screen.queryByText('485,250.50')).not.toBeInTheDocument();
    s2.unmount();

    mockRole = 'SHOWROOM_MANAGER';
    const sh = render(<MemoryRouter><ShowroomManagerDashboard /></MemoryRouter>);
    expect(screen.getByText('765,250.50')).toBeInTheDocument();
    expect(screen.getByText('342,500.00')).toBeInTheDocument();
    sh.unmount();

    mockRole = 'AREA_MANAGER';
    const am = render(<MemoryRouter><AreaManagerDashboard /></MemoryRouter>);
    expect(screen.getByText('1,895,600.50')).toBeInTheDocument();
    expect(screen.getByText('Area Outstanding AR')).toBeInTheDocument();
    am.unmount();
  });
});
