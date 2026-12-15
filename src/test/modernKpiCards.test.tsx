import { describe, it, expect, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { DollarSign, ShieldCheck, Truck, Wallet } from 'lucide-react';
import { ModernKpiCard } from '../features/dashboard/components/executive/ModernKpiCard';
import { ManagerDashboard } from '../features/dashboard/ManagerDashboard';
import { SalesManagerDashboard } from '../features/dashboard/SalesManagerDashboard';
import type {
  ManagerDashboardResponse,
  SalesManagerDashboardResponse,
} from '../api/dashboards/dashboards.types';

const mockNavigate = vi.fn();

vi.mock('react-router-dom', async () => {
  const actual = await vi.importActual<typeof import('react-router-dom')>('react-router-dom');
  return {
    ...actual,
    useNavigate: () => mockNavigate,
  };
});

vi.mock('../hooks/useAuth', () => ({
  useAuth: () => ({
    role: 'MANAGER',
    currentUser: { id: 'mgr-1', name: 'Nimal Perera', email: 'nimal@dns.lk', role: 'MANAGER', phone: '', isActive: true },
    rawUser: { id: 'mgr-1', name: 'Nimal Perera', email: 'nimal@dns.lk', role: 'MANAGER', phone: '', isActive: true },
    isAuthenticated: true,
    isInitializing: false,
    hasPermission: () => true,
    canAccessRoute: () => true,
  }),
}));

const sampleManagerDashboard: ManagerDashboardResponse = {
  range: '30d',
  generatedAt: '2026-12-16T00:00:00.000Z',
  kpis: {
    netSales: { value: 4250000, delta: { value: '8.4%', isPositive: true }, b2bValue: 3100000, posValue: 1150000 },
    pendingApprovals: { count: 9, urgentCount: 3 },
    cashInHand: { value: 640000, unhandedCount: 6, overdue24hCount: 2 },
    fulfillmentRate: { ratePct: 86.7, delta: { value: '2.1%', isPositive: true }, awaitingDispatchCount: 4 },
  },
  salesVsCollectionsTrend: [
    { label: 'W1', sales: 900000, collections: 720000, orders: 14 },
    { label: 'W2', sales: 1120000, collections: 980000, orders: 19 },
    { label: 'W3', sales: 1050000, collections: 890000, orders: 16 },
    { label: 'W4', sales: 1180000, collections: 1020000, orders: 22 },
  ],
  approvalsByDepartment: [
    { department: 'Sales Orders', count: 4, color: '#6366F1', route: '/approvals/my-approvals' },
    { department: 'Purchasing', count: 3, color: '#F59E0B', route: '/approvals/my-approvals' },
    { department: 'POS Variances', count: 2, color: '#EF4444', route: '/approvals/my-approvals' },
  ],
  showroomPulse: {
    openSessions: 2,
    totalTerminals: 2,
    todayNetSales: 185000,
    pendingDayStarts: 0,
    pendingCashMovements: 1,
    pendingVariances: 1,
  },
  warehousePulse: {
    lowStockSkus: 5,
    damagedUnits: 7,
    pendingGrns: 2,
    inTransitDeliveries: 3,
  },
  procurementPulse: {
    pendingApprovalCount: 2,
    approvedOpenCount: 4,
    partiallyReceivedCount: 1,
    openCommitmentValue: 1450000,
  },
  priorityApprovalQueue: [],
  overdueHandovers: [
    { repId: 'r1', repName: 'Yesandu', areaName: 'Maharagama', amount: 420000, receiptsCount: 4, hoursHeld: 30, isOverdue24h: true },
    { repId: 'r2', repName: 'Chandu', areaName: 'Kandy', amount: 220000, receiptsCount: 2, hoursHeld: 14, isOverdue24h: false },
  ],
};

const sampleSalesManagerDashboard: SalesManagerDashboardResponse = {
  range: '30d',
  periodLabel: 'Dec 2026',
  generatedAt: '2026-12-16T00:00:00.000Z',
  kpis: {
    companyNetSales: { value: 8400000, target: 10000000, attainmentPct: 84.0, delta: { value: '6.2%', isPositive: true } },
    approvedCollections: { value: 6850000, efficiencyPct: 81.5, delta: { value: '3.4%', isPositive: true } },
    unpaidReceivables: { value: 2480000, overdueAmount: 920000, overdueInvoices: 7 },
    salesForceHealth: { activeAreaManagers: 4, activeSalesReps: 18, pendingApprovals: 5 },
  },
  monthlyTargetTrend: [
    { month: 'Sep', b2bSales: 5100000, posSales: 1200000, target: 8500000, collections: 5400000 },
    { month: 'Oct', b2bSales: 5800000, posSales: 1350000, target: 9000000, collections: 6000000 },
    { month: 'Nov', b2bSales: 6200000, posSales: 1400000, target: 9500000, collections: 6400000 },
    { month: 'Dec', b2bSales: 6900000, posSales: 1500000, target: 10000000, collections: 6850000 },
  ],
  territoryAttainment: [
    { areaId: 'a1', areaName: 'Colombo', managerId: 'm1', managerName: 'Kasun', target: 4000000, invoicedSales: 4200000, approvedCollections: 3600000, achievementPct: 105, reps: [] },
    { areaId: 'a2', areaName: 'Kandy', managerId: 'm2', managerName: 'Nadeesha', target: 3000000, invoicedSales: 2550000, approvedCollections: 2100000, achievementPct: 85, reps: [] },
  ],
  topUnpaidInvoices: [],
  agingBuckets: [
    { bucket: 'Current', amount: 1560000, invoiceCount: 11, color: '#10B981' },
    { bucket: '1-30d', amount: 520000, invoiceCount: 4, color: '#F59E0B' },
    { bucket: '31-60d', amount: 400000, invoiceCount: 3, color: '#EF4444' },
  ],
  collectionsRecoveryTrend: [
    { month: 'Sep', collected: 5400000 },
    { month: 'Oct', collected: 6000000 },
    { month: 'Nov', collected: 6400000 },
    { month: 'Dec', collected: 6850000 },
  ],
  pendingDecisions: { orders: [], quotations: [], customers: [], posVariances: [] },
};

vi.mock('../api/dashboards/dashboards.hooks', () => ({
  useManagerDashboard: () => ({
    data: sampleManagerDashboard,
    isPending: false,
    isError: false,
    error: null,
    isFetching: false,
    refetch: vi.fn(),
  }),
  useSalesManagerDashboardLive: () => ({
    data: sampleSalesManagerDashboard,
    isPending: false,
    isError: false,
    error: null,
    isFetching: false,
    refetch: vi.fn(),
  }),
}));

describe('Modern KPI Cards & Role Dashboards', () => {
  it('renders all 4 sparkline variants cleanly even with edge-case datasets (empty, single, zero)', () => {
    const onCardClick = vi.fn();
    const { container } = render(
      <div>
        <ModernKpiCard title="Area Empty" subtitle="YTD" value="0" infoTooltip="Info A" icon={DollarSign} theme="indigo" sparklineVariant="area" sparklineData={[]} onClick={onCardClick} />
        <ModernKpiCard title="Bars Single" subtitle="YTD" value="86.7" valueSuffix="%" infoTooltip="Info B" icon={Truck} theme="amber" sparklineVariant="bars" sparklineData={[42]} />
        <ModernKpiCard title="Soft Zero" subtitle="YTD" value="0" infoTooltip="Info C" icon={ShieldCheck} theme="coral" sparklineVariant="softArea" sparklineData={[0, 0, 0]} />
        <ModernKpiCard title="Dotted Peak" subtitle="YTD" value="LKR 2.48M" infoTooltip="Info D" icon={Wallet} theme="rose" sparklineVariant="dottedArea" sparklineData={[10, 45, 28, 70, 32]} />
      </div>,
    );

    expect(container.innerHTML).not.toContain('NaN');

    const infoBtn = screen.getByRole('button', { name: 'About Area Empty' });
    fireEvent.click(infoBtn);
    expect(screen.getByRole('tooltip')).toHaveTextContent('Info A');
    expect(onCardClick).not.toHaveBeenCalled();
  });

  it('renders Manager-specific modern KPI cards wired to real Manager dashboard data', () => {
    mockNavigate.mockClear();
    render(
      <MemoryRouter>
        <ManagerDashboard />
      </MemoryRouter>,
    );

    expect(screen.getByText('Operational Revenue')).toBeInTheDocument();
    expect(screen.getByText('Order Fulfillment Rate')).toBeInTheDocument();
    expect(screen.getByText('Pending Approvals')).toBeInTheDocument();
    expect(screen.getByText('Field Cash in Hand')).toBeInTheDocument();
    expect(screen.getByText('86.7')).toBeInTheDocument();
    expect(screen.getByText('3 urgent')).toBeInTheDocument();
    expect(screen.getByText('2 overdue >24h')).toBeInTheDocument();

    fireEvent.click(screen.getByText('Pending Approvals'));
    expect(mockNavigate).toHaveBeenCalledWith('/approvals/my-approvals');
  });

  it('renders Sales Manager-specific modern KPI cards distinct from Manager dashboard', () => {
    mockNavigate.mockClear();
    render(
      <MemoryRouter>
        <SalesManagerDashboard />
      </MemoryRouter>,
    );

    expect(screen.getByText('Company Net Sales')).toBeInTheDocument();
    expect(screen.getByText('Collection Efficiency')).toBeInTheDocument();
    expect(screen.getByText('Overdue & Open AR')).toBeInTheDocument();
    expect(screen.getByText('Territory & Team Health')).toBeInTheDocument();
    expect(screen.getByText('81.5')).toBeInTheDocument();
    expect(screen.getByText('7 overdue')).toBeInTheDocument();
    expect(screen.getByText('5 pending decisions')).toBeInTheDocument();

    fireEvent.click(screen.getByText('Collection Efficiency'));
    expect(mockNavigate).toHaveBeenCalledWith('/reports/sales/collections');
  });
});
