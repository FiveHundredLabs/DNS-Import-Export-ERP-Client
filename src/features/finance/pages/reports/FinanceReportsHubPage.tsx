import { reportTabState } from './ReportHeaderNav';
import { useReportParams } from './reportFilters';
import { FinanceEmptyState } from '../../components/FinanceEmptyState';
import { Link, useLocation } from 'react-router-dom';
import {
  TrendingUp,
  Scale,
  FileSpreadsheet,
  BookOpen,
  Receipt,
  Search,
  ArrowRight,
  ShieldCheck,
  FileText,
  BarChart3,
  Target,
  HandCoins,
  ReceiptText,
} from 'lucide-react';
import { Card } from '../../../../components/ui/card';
import { Badge } from '../../../../components/ui/badge';
import { Input } from '../../../../components/ui/input';
import { useAuth } from '../../../../hooks/useAuth';

interface ReportCardItem {
  id: string;
  title: string;
  category: string;
  description: string;
  path: string;
  icon: any;
  badge: string;
  badgeColor: string;
  features: string[];
}

const REPORT_CARDS: ReportCardItem[] = [
  {
    id: 'monthly-audit',
    title: 'Monthly Transactions & Double-Entry Audit',
    category: 'Finance Manager Oversight',
    description: 'Find manual and automated journals for a month and inspect their debit and credit lines.',
    path: '/finance/reports/monthly-audit',
    icon: FileText,
    badge: 'Automated vs Manual Filter',
    badgeColor: 'bg-primary-light text-primary-text border-primary-border',
    features: ['Journal origin and status filters', 'Debit and credit lines', 'Journal voucher links'],
  },
  {
    id: 'pnl',
    title: 'Profit & Loss Statement (P&L)',
    category: 'Financial Performance',
    description: 'Calculates Gross Revenue, landed COGS, overhead expenses, and bottom-line Net Operating Profit.',
    path: '/finance/reports/pnl',
    icon: TrendingUp,
    badge: 'Income Statement',
    badgeColor: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    features: ['Gross & Net Margins (%)', 'COGS Landed Cost', 'Operational Overheads'],
  },
  {
    id: 'balance-sheet',
    title: 'Balance Sheet Statement',
    category: 'Financial Position',
    description: 'Review assets, liabilities and equity at a cutoff date, with an optional prior-date comparison.',
    path: '/finance/reports/balance-sheet',
    icon: Scale,
    badge: 'Position at a Date',
    badgeColor: 'bg-primary-light text-primary-text border-primary-border',
    features: ['Current & Non-Current Assets', 'Payables & Debt Liabilities', "Owner's Equity & Reserves"],
  },
  {
    id: 'trial-balance',
    title: 'Trial Balance Statement',
    category: 'Ledger Verification',
    description: 'Summary of all general ledger account balances with total Debits and Credits testing zero net variance.',
    path: '/finance/reports/trial-balance',
    icon: FileSpreadsheet,
    badge: 'Debit and Credit Check',
    badgeColor: 'bg-primary-light text-blue-700 border-primary-border',
    features: ['All GL Account Codes', 'Total Debits = Total Credits', 'Account Drill-downs'],
  },
  {
    id: 'general-ledger',
    title: 'General Ledger Explorer',
    category: 'Account Statements',
    description: 'Chronological transaction explorer per account with opening balances, journal entries, and running totals.',
    path: '/finance/reports/general-ledger',
    icon: BookOpen,
    badge: 'Journal Line Details',
    badgeColor: 'bg-slate-100 text-slate-700 border-slate-200',
    features: ['Account Specific Filter', 'Opening & Closing Balances', 'Journal Voucher Links'],
  },
  {
    id: 'vat',
    title: 'VAT Summary',
    category: 'Tax',
    description: 'Review posted output VAT, input VAT, and the net position for a period.',
    path: '/finance/reports/vat',
    icon: Receipt,
    badge: 'Ledger Summary',
    badgeColor: 'bg-amber-50 text-amber-700 border-amber-200',
    features: ['Input and output VAT', 'VAT account drill-downs', 'Printable VAT summary'],
  },
];

const CROSS_MODULE_FINANCE_CARDS: ReportCardItem[] = [
  {
    id: 'stock-valuation',
    title: 'Operational Stock Valuation',
    category: 'Inventory Valuation',
    description: 'Recorded batch landed cost multiplied by good in-house available and reserved inventory.',
    path: '/reports/inventory/valuation',
    icon: BarChart3,
    badge: 'Landed Cost',
    badgeColor: 'bg-violet-50 text-violet-700 border-violet-200',
    features: ['Batch landed cost', 'Available + reserved stock', 'Unpriced batch disclosure'],
  },
  {
    id: 'sales-targets',
    title: 'Sales Target Achievement',
    category: 'Commissions & Targets',
    description: 'Commission period sales targets vs qualifying sales actuals across eligible roles.',
    path: '/reports/sales/targets',
    icon: Target,
    badge: 'Target vs Actual',
    badgeColor: 'bg-amber-50 text-amber-700 border-amber-200',
    features: ['Commission period scope', 'Achievement %', 'PDF and Excel export'],
  },
  {
    id: 'collection-targets',
    title: 'Collection Targets vs Actual',
    category: 'Commissions & Targets',
    description: 'Collection targets and qualifying collection actuals from active collection-based commission rules.',
    path: '/reports/sales/collection-targets',
    icon: HandCoins,
    badge: 'Collections Target',
    badgeColor: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    features: ['Configured users only', 'Period target vs actual', 'PDF and Excel export'],
  },
  {
    id: 'customer-payments',
    title: 'Customer Payment History',
    category: 'Receivables & Collections',
    description: 'Customer invoice payment receipts with collector, payment method, status, and reference details.',
    path: '/reports/sales/customer-payments',
    icon: ReceiptText,
    badge: 'Payment History',
    badgeColor: 'bg-cyan-50 text-cyan-700 border-cyan-200',
    features: ['Receipt audit history', 'Cash / cheque / transfer split', 'PDF and Excel export'],
  },
];

export function FinanceReportsHubPage() {
  const location = useLocation();
  const { rawUser, role, canAccessRoute } = useAuth();
  const [params, update] = useReportParams();
  const hubBase = location.pathname === '/reports/finance' ? '/reports/finance' : '/finance/reports';
  const search = params.get('q') ?? '';
  const query = search.trim().toLowerCase();
  const availableCoreCards = rawUser
    ? REPORT_CARDS.filter((report) => canAccessRoute(report.path))
    : REPORT_CARDS;
  const availableCrossModuleCards =
    rawUser && role === 'FINANCE_MANAGER'
      ? CROSS_MODULE_FINANCE_CARDS.filter((report) => canAccessRoute(report.path))
      : [];
  const allAvailableCards = [...availableCoreCards, ...availableCrossModuleCards];
  const filteredReports = allAvailableCards.filter((report) =>
    [report.title, report.category, report.description, ...report.features].some((text) => text.toLowerCase().includes(query)),
  );

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">Financial Reports & Statements</h1>
          </div>
          <p className="text-sm text-slate-500 mt-0.5">
            Open a report to review ledger activity, compare periods, or download a statement.
          </p>
        </div>
      </div>

      {/* Search Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 bg-white p-3 shadow-sm">
        <div className="relative flex-1 max-w-md">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
          <Input
            value={search}
            onChange={(e) => update({ q: e.target.value || null })}
            aria-label="Search financial reports"
            placeholder="Search reports by name or topic"
            className="pl-9 text-xs"
          />
        </div>
        <div className="text-xs text-slate-500">
          <span className="font-semibold text-slate-800">{filteredReports.length}</span> of {allAvailableCards.length} reports
        </div>
      </div>

      {filteredReports.length === 0 && (
        <FinanceEmptyState title="No matching reports">
          <button type="button" onClick={() => update({ q: null })} className="font-medium text-primary hover:underline">Clear report search</button>
        </FinanceEmptyState>
      )}
      {/* Report Cards Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
        {filteredReports.map((report) => {
          const Icon = report.icon;
          return (
            <Link key={report.id} to={report.path} state={reportTabState(search, hubBase)} className="group block">
              <Card className="h-full p-5 border-slate-200 transition-all hover:border-primary hover:shadow-md flex flex-col justify-between">
                <div>
                  <div className="flex flex-wrap items-start justify-between gap-2 mb-3">
                    <div className="p-2.5 rounded-lg bg-primary-light text-primary border border-primary-border/40 group-hover:bg-primary group-hover:text-white transition-colors">
                      <Icon className="h-5 w-5" />
                    </div>
                    <Badge variant="outline" className={`text-[10px] font-semibold ${report.badgeColor}`}>
                      {report.badge}
                    </Badge>
                  </div>

                  <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    {report.category}
                  </span>
                  <h3 className="text-base font-bold text-slate-900 group-hover:text-primary transition-colors mt-0.5">
                    {report.title}
                  </h3>
                  <p className="text-xs text-slate-500 mt-2 line-clamp-2 leading-relaxed">
                    {report.description}
                  </p>

                  <div className="mt-4 pt-3 border-t border-slate-100 space-y-1">
                    {report.features.map((feat, idx) => (
                      <div key={idx} className="flex items-center gap-1.5 text-[11px] text-slate-600">
                        <div className="h-1.5 w-1.5 rounded-full bg-primary-light" />
                        <span>{feat}</span>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="mt-5 pt-3 border-t border-slate-100 flex items-center justify-between text-xs font-semibold text-primary group-hover:text-primary-text">
                  <span>Open report</span>
                  <ArrowRight className="h-4 w-4 group-hover:translate-x-1 transition-transform" />
                </div>
              </Card>
            </Link>
          );
        })}
      </div>
    </div>
  );
}
