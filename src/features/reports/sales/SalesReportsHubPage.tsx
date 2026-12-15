import {
  TrendingUp, FileSpreadsheet, Users2, MapPin, Target, UserCheck,
  Package, Banknote, AlertCircle, BarChart3, Store, ReceiptText, HandCoins,
} from 'lucide-react';
import { ReportHubLayout, ReportCardDef } from '../shared/ReportSharedUI';

const SALES_REPORT_CARDS: ReportCardDef[] = [
  {
    id: 'sales-summary',
    title: 'Sales Summary Report',
    category: 'Sales Overview',
    description: 'B2B invoices and showroom POS sales, discounts, credit notes, refunds, and period trends.',
    path: '/reports/sales/summary',
    icon: TrendingUp,
    badge: 'Period Trends',
    badgeColor: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    features: ['Monthly / Quarterly / Yearly', 'Revenue Trends', 'Delivered Order Counts'],
  },
  {
    id: 'sales-orders',
    title: 'Sales Order Report',
    category: 'Order Management',
    description: 'Current sales order status and value, grouped by order creation date.',
    path: '/reports/sales/orders',
    icon: FileSpreadsheet,
    badge: 'Order Status',
    badgeColor: 'bg-blue-50 text-blue-700 border-blue-200',
    features: ['Status Breakdown', 'Order Filtering', 'Value by Status'],
  },
  {
    id: 'rep-performance',
    title: 'Sales Rep Performance Report',
    category: 'Team Performance',
    description: 'Issued invoice sales attributed to the order creator, associated returns, customer coverage, and collections.',
    path: '/reports/sales/rep-performance',
    icon: Users2,
    badge: 'Rep Analytics',
    badgeColor: 'bg-purple-50 text-purple-700 border-purple-200',
    features: ['Delivered Orders by Rep', 'Customer Coverage', 'Revenue per Rep'],
  },
  {
    id: 'area-sales',
    title: 'Area-wise Sales Report',
    category: 'Geographic Performance',
    description: 'Issued invoice totals grouped by the order creator’s current assigned area.',
    path: '/reports/sales/area',
    icon: MapPin,
    badge: 'Area Breakdown',
    badgeColor: 'bg-sky-50 text-sky-700 border-sky-200',
    features: ['Area Revenue Totals', 'Area Manager View', 'Performance Comparison'],
  },
  {
    id: 'target-achievement',
    title: 'Sales Target Achievement Report',
    category: 'Targets & KPIs',
    description: 'Sales targets and qualifying sales from existing commission period configuration.',
    path: '/reports/sales/targets',
    icon: Target,
    badge: 'Target vs Actual',
    badgeColor: 'bg-amber-50 text-amber-700 border-amber-200',
    features: ['Achievement %', 'Remaining Targets', 'Monthly Comparisons'],
  },
  {
    id: 'customer-sales',
    title: 'Customer-wise Sales Report',
    category: 'Customer Analytics',
    description: 'Customer invoice totals, credit notes, current outstanding balances, and last invoice date.',
    path: '/reports/sales/customers',
    icon: UserCheck,
    badge: 'Customer Insights',
    badgeColor: 'bg-teal-50 text-teal-700 border-teal-200',
    features: ['Purchase History', 'Outstanding Balance', 'Order Frequency'],
  },
  {
    id: 'product-sales',
    title: 'Product-wise Sales Report',
    category: 'Product Performance',
    description: 'Product quantities and revenue from invoices and POS, including POS return events.',
    path: '/reports/sales/products',
    icon: Package,
    badge: 'SKU Analytics',
    badgeColor: 'bg-indigo-50 text-indigo-700 border-indigo-200',
    features: ['Top-Selling Products', 'Qty & Revenue by SKU', 'Return Quantities'],
  },
  {
    id: 'collections',
    title: 'Sales Collection Report',
    category: 'Collections & Payments',
    description: 'Existing collection tracking view for receipt review and collector monitoring.',
    path: '/reports/sales/collections',
    icon: Banknote,
    badge: 'Collections',
    badgeColor: 'bg-green-50 text-green-700 border-green-200',
    features: ['By Rep / Area / Customer', 'Payment Method Split', 'Cheque & Transfer'],
  },
  {
    id: 'customer-payment-history',
    title: 'Customer Payment History',
    category: 'Collections & Payments',
    description: 'Customer invoice payment receipts with collector, method, approval status, and references.',
    path: '/reports/sales/customer-payments',
    icon: ReceiptText,
    badge: 'Payment History',
    badgeColor: 'bg-cyan-50 text-cyan-700 border-cyan-200',
    features: ['Receipt History', 'Payment Method & Status', 'PDF and Excel Export'],
  },
  {
    id: 'collection-targets',
    title: 'Collection Targets vs Actual',
    category: 'Targets & KPIs',
    description: 'Collection targets and qualifying collections from the existing collection-based commission approach.',
    path: '/reports/sales/collection-targets',
    icon: HandCoins,
    badge: 'Collections Target',
    badgeColor: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    features: ['Configured Users Only', 'Period Target vs Actual', 'Explicit Missing Configuration Notice'],
  },
  {
    id: 'outstanding',
    title: 'Sales Outstanding Report',
    category: 'Receivables',
    description: 'Current positive issued invoice balances with due-date aging.',
    path: '/reports/sales/outstanding',
    icon: AlertCircle,
    badge: 'Aging Analysis',
    badgeColor: 'bg-red-50 text-red-700 border-red-200',
    features: ['Aging Buckets', 'Overdue Tracking', 'Customer-wise Outstanding'],
  },
  {
    id: 'profitability',
    title: 'Sales Profitability Report',
    category: 'Profitability',
    description: 'Historical recorded landed cost and revenue with cost-coverage limitations shown explicitly.',
    path: '/reports/sales/profitability',
    icon: BarChart3,
    badge: 'Gross Margin',
    badgeColor: 'bg-violet-50 text-violet-700 border-violet-200',
    features: ['Landed Cost vs Revenue', 'Gross Profit Margin', 'COGS Analysis'],
  },
  {
    id: 'showroom-sales',
    title: 'Showroom Sales Report',
    category: 'POS & Showroom',
    description: 'POS sale and processed-refund events with cash/card impact, filtered by event date.',
    path: '/reports/sales/showroom',
    icon: Store,
    badge: 'POS Showroom',
    badgeColor: 'bg-orange-50 text-orange-700 border-orange-200',
    features: ['Cash / Card / Cheque Split', 'POS Transactions', 'Daily Showroom Revenue'],
  },
];

export function SalesReportsHubPage() {
  return (
    <ReportHubLayout
      title="Sales Reports"
      subtitle="Comprehensive sales analytics — orders, rep performance, collections, profitability, and showroom POS."
      badgeLabel="13 Reports"
      cards={SALES_REPORT_CARDS}
      searchPlaceholder="Search sales reports by title or category..."
      countLabel="Sales Reports"
    />
  );
}

