import { useState } from 'react';
import { useAuth } from '../../hooks/useAuth';
import { useReports } from '../../hooks/useReports';
import { ReportsDateFilterToolbar, ReportsFilterToolbar } from './ReportsFilterToolbar';
import { ExecutiveOverviewTab } from './ExecutiveOverviewTab';
import { InventoryAnalyticsTab } from './InventoryAnalyticsTab';
import { FinanceCollectionsTab } from './FinanceCollectionsTab';
import { ReportNavigationTab } from './ReportNavigationTab';
import { TableLoadingSkeleton, CardGridSkeleton } from '../../components/common/LoadingSkeleton';
import { ErrorState } from '../../components/common/ErrorState';
import { PageHeader } from '../../components/common/PageHeader';
import { triggerPrintReport } from '../../utils/exportUtils';
import {
  BarChart3,
  TrendingUp,
  Package,
  DollarSign,
  MapPin,
} from 'lucide-react';

export type ReportTabType = 'overview' | 'sales' | 'inventory' | 'finance' | 'area' | 'commission' | 'pos';

const salesReportLinks = [
  { to: '/reports/sales', title: 'Sales Reports', description: 'Open the server-backed Sales report hub for summaries, orders, customers, products, targets, collections, and profitability.' },
  { to: '/reports/sales/summary', title: 'Sales Summary', description: 'Paginated B2B and POS revenue, discounts, returns, and transaction counts with PDF and Excel exports.' },
];
const areaReportLinks = [
  { to: '/reports/sales/area', title: 'Area-wise Sales', description: 'View server-aggregated sales by the order creator’s current assigned area, with the source-data limitation shown on the report.' },
];
const commissionReportLinks = [
  { to: '/reports/sales/targets', title: 'Sales Targets', description: 'Review existing commission-period targets and qualifying sales using the server-backed report.' },
  { to: '/reports/sales/collection-targets', title: 'Collection Targets', description: 'Compare configured collection-based targets with qualifying collections for the selected commission period.' },
];
const posReportLinks = [
  { to: '/reports/sales/showroom', title: 'Showroom Sales', description: 'Review POS sales and processed refunds by event date, including tender impacts and PDF/Excel export.' },
];

export function ReportsPage() {
  const { user } = useAuth();
  const [activeTab, setActiveTab] = useState<ReportTabType>('overview');

  const {
    filter,
    updateFilter,
    resetFilter,
    kpis,
    salesReport,
    financeReport,
    loading,
    error,
    refresh,
    advancedReports,
  } = useReports(activeTab);

  const isAreaPerformanceAllowed =
    user?.role === 'DIRECTOR' || user?.role === 'MANAGER';

  const tabTitles: Record<ReportTabType, string> = {
    commission: 'Commission Analytics',
    pos: 'POS Analytics',
    overview: 'Executive Overview',
    sales: 'Sales Analytics',
    inventory: 'Inventory Analytics',
    finance: 'Finance & Collections',
    area: 'Area Performance',
  };


  return (
    <div className="w-full space-y-5">
      {/* Page Header */}
      <PageHeader
        title="Enterprise Analytics & Reporting"
        subtitle="Single Source of Truth cross-functional business intelligence across sales, stock, and collections."
        breadcrumbs={[
          { label: 'Analytics & Reports' },
        ]}
      />

      {activeTab === 'overview' && (
        <ReportsDateFilterToolbar filter={filter} onFilterChange={updateFilter} onReset={resetFilter} onPrint={triggerPrintReport} />
      )}
      {activeTab === 'finance' && (
        <ReportsFilterToolbar
          user={user}
          filter={filter}
          onFilterChange={updateFilter}
          onReset={resetFilter}
          onPrint={triggerPrintReport}
          activeTabTitle={tabTitles[activeTab]}
        />
      )}

      {/* Tab Navigation */}
      <div className="border-b border-slate-200">
        <nav className="flex space-x-2 sm:space-x-4 overflow-x-auto" aria-label="Reports Tabs">
          <button
            onClick={() => setActiveTab('overview')}
            className={`py-3 px-3 sm:px-4 font-semibold text-xs sm:text-sm border-b-2 whitespace-nowrap flex items-center gap-2 transition-colors ${
              activeTab === 'overview'
                ? 'border-primary text-primary'
                : 'border-transparent text-slate-500 hover:text-slate-700 hover:border-slate-300'
            }`}
          >
            <TrendingUp className="w-4 h-4" />
            <span>Executive Overview</span>
          </button>

          <button
            onClick={() => setActiveTab('sales')}
            className={`py-3 px-3 sm:px-4 font-semibold text-xs sm:text-sm border-b-2 whitespace-nowrap flex items-center gap-2 transition-colors ${
              activeTab === 'sales'
                ? 'border-primary text-primary'
                : 'border-transparent text-slate-500 hover:text-slate-700 hover:border-slate-300'
            }`}
          >
            <BarChart3 className="w-4 h-4" />
            <span>Sales Analytics</span>
          </button>

          <button
            onClick={() => setActiveTab('inventory')}
            className={`py-3 px-3 sm:px-4 font-semibold text-xs sm:text-sm border-b-2 whitespace-nowrap flex items-center gap-2 transition-colors ${
              activeTab === 'inventory'
                ? 'border-primary text-primary'
                : 'border-transparent text-slate-500 hover:text-slate-700 hover:border-slate-300'
            }`}
          >
            <Package className="w-4 h-4" />
            <span>Inventory Analytics</span>
          </button>

          <button
            onClick={() => setActiveTab('finance')}
            className={`py-3 px-3 sm:px-4 font-semibold text-xs sm:text-sm border-b-2 whitespace-nowrap flex items-center gap-2 transition-colors ${
              activeTab === 'finance'
                ? 'border-primary text-primary'
                : 'border-transparent text-slate-500 hover:text-slate-700 hover:border-slate-300'
            }`}
          >
            <DollarSign className="w-4 h-4" />
            <span>Finance & Collections</span>
          </button>

          <button
            onClick={() => setActiveTab('commission')}
            className={`py-3 px-3 sm:px-4 font-semibold text-xs sm:text-sm border-b-2 whitespace-nowrap flex items-center gap-2 transition-colors ${
              activeTab === 'commission'
                ? 'border-primary text-primary'
                : 'border-transparent text-slate-500 hover:text-slate-700 hover:border-slate-300'
            }`}
          >
            <BarChart3 className="w-4 h-4" />
            <span>Commission Analytics</span>
          </button>

          <button
            onClick={() => setActiveTab('pos')}
            className={`py-3 px-3 sm:px-4 font-semibold text-xs sm:text-sm border-b-2 whitespace-nowrap flex items-center gap-2 transition-colors ${
              activeTab === 'pos'
                ? 'border-primary text-primary'
                : 'border-transparent text-slate-500 hover:text-slate-700 hover:border-slate-300'
            }`}
          >
            <MapPin className="w-4 h-4" />
            <span>POS Analytics</span>
          </button>

          {isAreaPerformanceAllowed && (
            <button
              onClick={() => setActiveTab('area')}
              className={`py-3 px-3 sm:px-4 font-semibold text-xs sm:text-sm border-b-2 whitespace-nowrap flex items-center gap-2 transition-colors ${
                activeTab === 'area'
                  ? 'border-primary text-primary'
                  : 'border-transparent text-slate-500 hover:text-slate-700 hover:border-slate-300'
              }`}
            >
              <MapPin className="w-4 h-4" />
              <span>Area Performance</span>
            </button>
          )}
        </nav>
      </div>

      {/* Content Body */}
      {loading ? (
        <div className="space-y-6">
          <CardGridSkeleton count={6} />
          <TableLoadingSkeleton rows={5} cols={4} />
        </div>
      ) : error ? (
        <ErrorState message={error} onRetry={refresh} />
      ) : (
        <>
          {activeTab === 'overview' && kpis && salesReport && (
            <ExecutiveOverviewTab kpis={kpis} salesReport={salesReport} />
          )}

          {activeTab === 'sales' && <ReportNavigationTab title="Sales Analytics" description="Open a dedicated server-backed Sales report. Each report has its own applicable filters, pagination, and PDF/Excel export." reports={salesReportLinks} />}

          {activeTab === 'inventory' && <InventoryAnalyticsTab />}

          {activeTab === 'finance' && financeReport && (
            <FinanceCollectionsTab financeReport={financeReport} advancedReports={advancedReports} />
          )}

          {activeTab === 'area' && isAreaPerformanceAllowed && <ReportNavigationTab title="Area Performance" description="Area comparisons are available from the server-backed report, with current-area attribution and other data limitations documented in the report itself." reports={areaReportLinks} />}
          {activeTab === 'commission' && <ReportNavigationTab title="Commission Analytics" description="Commission target reporting uses existing commission configuration and server-calculated period data." reports={commissionReportLinks} />}
          {activeTab === 'pos' && <ReportNavigationTab title="POS Analytics" description="POS sales and refund reporting uses the same server-backed showroom report as the Sales reports hub." reports={posReportLinks} />}
        </>
      )}
    </div>
  );
}
