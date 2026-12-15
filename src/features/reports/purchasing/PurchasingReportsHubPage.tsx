import {
  FileText, BarChart3, Building2, Package, RotateCcw, TrendingDown,
  CreditCard, AlertCircle,
} from 'lucide-react';
import { ReportHubLayout, ReportCardDef } from '../shared/ReportSharedUI';

const PURCHASING_REPORT_CARDS: ReportCardDef[] = [
  {
    id: 'purchase-by-item', title: 'Purchase by Item Summary', category: 'Purchasing',
    path: '/reports/purchasing/by-item', icon: Package, badge: 'Receipts',
    badgeColor: 'bg-blue-50 text-blue-700 border-blue-200',
    description: 'Approved receipt quantities and accepted value by item.',
    features: ['SKU and receipt UOM', 'Received, damaged and accepted quantities'],
  },
  {
    id: 'open-orders', title: 'Open Purchase Orders', category: 'Purchasing',
    description: 'Outstanding items on approved and partially received orders.',
    path: '/reports/purchasing/open-orders', icon: Package, badge: 'Receiving',
    badgeColor: 'bg-blue-50 text-blue-700 border-blue-200',
    features: ['Unreceived and partial orders', 'Outstanding quantity by item'],
  },
  {
    id: 'po-report',
    title: 'Purchase Order Report',
    category: 'PO Management',
    description: 'Complete purchase order list with status breakdown — draft, pending, approved, received, cancelled and rejected POs.',
    path: '/reports/purchasing/orders',
    icon: FileText,
    badge: 'PO Status',
    badgeColor: 'bg-blue-50 text-blue-700 border-blue-200',
    features: ['PO Status Breakdown', 'Value by Status', 'Supplier Filter'],
  },
  {
    id: 'purchase-summary',
    title: 'Purchase Summary Report',
    category: 'Purchase Analytics',
    description: 'Monthly approved receipts, received and accepted quantities, damaged units, and accepted receipt value.',
    path: '/reports/purchasing/summary',
    icon: BarChart3,
    badge: 'Period Trends',
    badgeColor: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    features: ['Asia/Colombo receipt month', 'Accepted value from GRN line costs'],
  },
  {
    id: 'supplier-purchase',
    title: 'Supplier Purchase Report',
    category: 'Supplier Analytics',
    description: 'Supplier-wise approved receipt history, quantities, and accepted value based on GRN line costs.',
    path: '/reports/purchasing/suppliers',
    icon: Building2,
    badge: 'Supplier View',
    badgeColor: 'bg-purple-50 text-purple-700 border-purple-200',
    features: ['Approved GRN count', 'Received, accepted and damaged quantities'],
  },
  {
    id: 'grn-report',
    title: 'GRN Report',
    category: 'Goods Receipt',
    description: 'Received goods and GRN history — quantities, dates, statuses, and supplier-wise goods receipt notes.',
    path: '/reports/purchasing/grn',
    icon: Package,
    badge: 'Goods Receipt',
    badgeColor: 'bg-sky-50 text-sky-700 border-sky-200',
    features: ['GRN History', 'Status Filter', 'Supplier-wise GRN'],
  },
  {
    id: 'purchase-returns',
    title: 'Purchase Return Report',
    category: 'Returns Management',
    description: 'Goods returned to suppliers — quantities, return reasons, return values, and complete return history.',
    path: '/reports/purchasing/returns',
    icon: RotateCcw,
    badge: 'Returns',
    badgeColor: 'bg-amber-50 text-amber-700 border-amber-200',
    features: ['Return Quantities', 'Return Reasons', 'Return Value'],
  },
  {
    id: 'cost-analysis',
    title: 'Purchase Cost Analysis',
    category: 'Cost Intelligence',
    description: 'Approved GRN batches with recorded landed unit costs and current batch selling prices.',
    path: '/reports/purchasing/cost-analysis',
    icon: TrendingDown,
    badge: 'Landed Cost',
    badgeColor: 'bg-violet-50 text-violet-700 border-violet-200',
    features: ['Batch-level cost and price', 'No derived margin or forecast'],
  },
  {
    id: 'supplier-payments',
    title: 'Supplier Payment Report',
    category: 'AP Payments',
    description: 'Supplier-wise payment history, paid amounts, payment dates, payment methods, and outstanding supplier balances.',
    path: '/reports/purchasing/payments',
    icon: CreditCard,
    badge: 'Supplier AP',
    badgeColor: 'bg-green-50 text-green-700 border-green-200',
    features: ['Paid vs Pending', 'Payment Method Split', 'Supplier-wise Payments'],
  },
  {
    id: 'purchase-outstanding',
    title: 'Purchase Outstanding Report',
    category: 'AP Payables',
    description: 'Current posted supplier bill balances using recorded advances, payment allocations, and posted return credits.',
    path: '/reports/purchasing/outstanding',
    icon: AlertCircle,
    badge: 'AP Aging',
    badgeColor: 'bg-red-50 text-red-700 border-red-200',
    features: ['Posted bills only', 'Existing payable allocation rules'],
  },
];

export function PurchasingReportsHubPage() {
  return (
    <ReportHubLayout
      title="Purchasing Reports"
      subtitle="End-to-end purchasing analytics — purchase orders, GRN, supplier performance, costs, payments, and payables."
      badgeLabel={PURCHASING_REPORT_CARDS.length + " Reports"}
      cards={PURCHASING_REPORT_CARDS}
      searchPlaceholder="Search purchasing reports by title or category..."
      countLabel="Purchasing Reports"
    />
  );
}

export default PurchasingReportsHubPage;

