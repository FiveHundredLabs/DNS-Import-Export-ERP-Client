import { Boxes, TrendingUp, Scale, AlertTriangle, Clock3, ArrowUpRight, ArrowDownRight, Activity } from 'lucide-react';
import { ReportHubLayout, ReportCardDef } from '../shared/ReportSharedUI';

const INVENTORY_REPORT_CARDS: ReportCardDef[] = [
  {
    id: 'stock-summary',
    title: 'Stock Summary Report',
    category: 'Stock Overview',
    description: 'Product-wise current stock across the single warehouse, with all-product totals and configured reorder alerts.',
    path: '/reports/inventory/stock-summary',
    icon: Boxes,
    badge: 'Live Stock',
    badgeColor: 'bg-blue-50 text-blue-700 border-blue-200',
    features: ['Seven stock stages', 'All-product totals', 'Configured reorder levels'],
  },
  {
    id: 'stock-movement',
    title: 'Stock Movement Report',
    category: 'Movement History',
    description: 'Detailed paginated stock ledger with batch attribution, document references, date filters, and event totals.',
    path: '/reports/inventory/movements',
    icon: TrendingUp,
    badge: 'Movement Audit',
    badgeColor: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    features: ['Lifecycle movement types', 'Reference documents', 'PDF and Excel export'],
  },
  {
    id: 'stock-valuation',
    title: 'Stock Valuation Report',
    category: 'Inventory Valuation',
    description: 'Permission-protected operational value for priced good stock held in-house, including batch reservations.',
    path: '/reports/inventory/valuation',
    icon: Scale,
    badge: 'Landed Cost',
    badgeColor: 'bg-violet-50 text-violet-700 border-violet-200',
    features: ['Batch landed cost', 'Available + reserved', 'Unpriced stock disclosure'],
  },
  {
    id: 'low-stock',
    title: 'Low Stock & Reorder Report',
    category: 'Replenishment',
    description: 'Current products at or below their configured reorder level, including a separate out-of-stock count.',
    path: '/reports/inventory/low-stock',
    icon: AlertTriangle,
    badge: 'Reorder Alert',
    badgeColor: 'bg-red-50 text-red-700 border-red-200',
    features: ['Below Reorder Level', 'Critical Stock Alert', 'Supplier Reference'],
  },
  {
    id: 'stock-aging',
    title: 'Stock Aging Report',
    category: 'Batch Aging',
    description: 'Current available and reserved quantities by batch receipt age, with unassigned legacy stock shown as age unknown.',
    path: '/reports/inventory/aging',
    icon: Clock3,
    badge: 'Receipt Age',
    badgeColor: 'bg-amber-50 text-amber-700 border-amber-200',
    features: ['Batch receipt date', 'Age buckets', 'Legacy quantity disclosure'],
  },
  {
    id: 'fast-moving',
    title: 'Fast-Moving Stock',
    category: 'Stock Velocity',
    description: 'Ranks positive net unit sales for the selected date range and unit of measure.',
    path: '/reports/inventory/fast-moving',
    icon: ArrowUpRight,
    badge: 'Highest Activity',
    badgeColor: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    features: ['Issued-unit ledger', 'POS return adjustment', 'UOM-aware display'],
  },
  {
    id: 'slow-moving',
    title: 'Slow-Moving Stock',
    category: 'Stock Velocity',
    description: 'Ranks in-house products with the lowest recorded net sales, including stocked products with no sales.',
    path: '/reports/inventory/slow-moving',
    icon: ArrowDownRight,
    badge: 'Low Activity',
    badgeColor: 'bg-orange-50 text-orange-700 border-orange-200',
    features: ['Zero-sales stock included', 'No invented cutoff', 'UOM-aware display'],
  },
  {
    id: 'stock-activity',
    title: 'Stock Activity Report',
    category: 'Movement Summary',
    description: 'Groups stock ledger events by product and lifecycle movement type for a selected period.',
    path: '/reports/inventory/activity',
    icon: Activity,
    badge: 'Lifecycle Events',
    badgeColor: 'bg-sky-50 text-sky-700 border-sky-200',
    features: ['Movement type totals', 'Ledger record counts', 'Not treated as sales'],
  },
];

export function InventoryReportsHubPage() {
  return (
    <ReportHubLayout
      title="Inventory Reports"
      subtitle="Current stock, movement audit, receipt aging, velocity, operational valuation, and reorder visibility for the single warehouse."
      badgeLabel="8 Reports"
      cards={INVENTORY_REPORT_CARDS}
      searchPlaceholder="Search inventory reports..."
      countLabel="Inventory Reports"
    />
  );
}

