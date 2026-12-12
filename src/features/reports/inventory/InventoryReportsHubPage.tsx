import { Boxes, TrendingUp, Scale, AlertTriangle } from 'lucide-react';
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
    description: 'Live paginated movement ledger with batch attribution, business document references, and date filters.',
    path: '/reports/inventory/movements',
    icon: TrendingUp,
    badge: 'Movement Audit',
    badgeColor: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    features: ['Lifecycle movement types', 'Reference documents', 'Date range filter'],
  },
  {
    id: 'stock-valuation',
    title: 'Stock Valuation Report',
    category: 'Inventory Valuation',
    description: 'Permission-protected operational value for capitalized good stock held in-house, including batch reservations.',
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
    description: 'Products at or below their configured reorder level, including a separate count of fully out-of-stock products.',
    path: '/reports/inventory/low-stock',
    icon: AlertTriangle,
    badge: 'Reorder Alert',
    badgeColor: 'bg-red-50 text-red-700 border-red-200',
    features: ['Below Reorder Level', 'Critical Stock Alert', 'Supplier Reference'],
  },
];

export function InventoryReportsHubPage() {
  return (
    <ReportHubLayout
      title="Inventory Reports"
      subtitle="Complete inventory visibility — stock levels, movement history, landed cost valuation, and reorder alerts."
      badgeLabel="4 Reports"
      cards={INVENTORY_REPORT_CARDS}
      searchPlaceholder="Search inventory reports..."
      countLabel="Inventory Reports"
    />
  );
}

