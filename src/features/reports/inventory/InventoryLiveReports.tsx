import {
  SalesReportTable,
  salesInteger,
  salesText,
  type SalesReportColumn,
  type SalesReportFilter,
} from '../sales/SalesReportTable';

const inventoryBackPath = '/reports/inventory';

const stockSummaryColumns: SalesReportColumn[] = [
  salesText('SKU', 'sku', 'sku'),
  salesText('Product', 'name', 'name'),
  salesText('Category', 'category', 'category'),
  salesText('UOM', 'uom', 'uom'),
  salesInteger('Available', 'available', 'available'),
  salesInteger('Reserved', 'reserved', 'reserved'),
  salesInteger('Dispatch', 'dispatch', 'dispatch'),
  salesInteger('Delivered', 'delivered', 'delivered'),
  salesInteger('Sold', 'sold', 'sold'),
  salesInteger('Damaged', 'damaged', 'damaged'),
  salesInteger('Scrap off', 'scrapOff', 'scrapOff'),
  salesInteger('Reorder level', 'reorderLevel', 'reorderLevel'),
  salesText('Status', 'status', 'status'),
];

export function StockSummaryReportPage() {
  return <SalesReportTable
    title="Stock Summary Report"
    subtitle="Current seven-stage stock quantities from the single-warehouse StockBalance source. This is a current snapshot, not historical stock by date."
    endpoint="/reports/inventory/stock-summary"
    columns={stockSummaryColumns}
    countLabel="products"
    backPath={inventoryBackPath}
    dateFilters={false}
    summaryLabels={{
      productCount: { label: 'Products', format: 'integer' },
      available: { label: 'Available units', format: 'integer' },
      reserved: { label: 'Reserved units', format: 'integer' },
      dispatch: { label: 'Dispatch', format: 'integer' },
      delivered: { label: 'Delivered', format: 'integer' },
      sold: { label: 'Sold', format: 'integer' },
      damaged: { label: 'Damaged', format: 'integer' },
      scrapOff: { label: 'Scrap off', format: 'integer' },
      outOfStockCount: { label: 'Out of stock', format: 'integer' },
      lowStockCount: { label: 'At/below reorder', format: 'integer' },
    }}
  />;
}

export function LowStockReportPage() {
  return <SalesReportTable
    title="Low Stock & Reorder Report"
    subtitle="Products whose current available quantity is at or below the configured product reorder level. Reserved, dispatched, and delivered units are not counted as available."
    endpoint="/reports/inventory/low-stock"
    columns={[
      salesText('SKU', 'sku', 'sku'), salesText('Product', 'name', 'name'),
      salesText('Category', 'category', 'category'), salesText('UOM', 'uom', 'uom'),
      salesInteger('Available', 'available', 'available'), salesInteger('Reserved', 'reserved', 'reserved'),
      salesInteger('Reorder level', 'reorderLevel', 'reorderLevel'), salesText('Status', 'status', 'status'),
    ]}
    countLabel="low-stock products"
    backPath={inventoryBackPath}
    dateFilters={false}
    summaryLabels={{
      productCount: { label: 'Matching products', format: 'integer' },
      outOfStockCount: { label: 'Out of stock', format: 'integer' },
      lowStockCount: { label: 'Below reorder with stock', format: 'integer' },
      available: { label: 'Available units', format: 'integer' },
    }}
  />;
}

export function StockValuationReportPage() {
  return <SalesReportTable
    title="Operational Stock Valuation"
    subtitle="Existing Inventory calculation: recorded batch landed cost multiplied by good in-house available and reserved quantity. This is not Finance carrying value, COGS, or a journal balance."
    endpoint="/reports/inventory/valuation"
    columns={[
      salesText('SKU', 'sku', 'sku'), salesText('Product', 'name', 'name'), salesText('Category', 'category', 'category'),
      salesInteger('Good in-house units', 'goodInHouseQuantity', 'goodInHouseQuantity'),
      { label: 'Good in-house value (LKR)', value: row => row.stockValue == null ? '' : Number(row.stockValue), format: 'amount', sortKey: 'stockValue' },
      salesInteger('Unpriced batches', 'incompleteBatchCount', 'incompleteBatchCount'),
    ]}
    countLabel="products"
    backPath={inventoryBackPath}
    dateFilters={false}
    summaryLabels={{
      goodInHouseStockValue: { label: 'Good in-house value (LKR)', format: 'amount' },
      goodInHouseQuantity: { label: 'Good in-house units', format: 'integer' },
      incompleteBatchCount: { label: 'Unpriced batches', format: 'integer' },
      valuedProductCount: { label: 'Products with recorded value', format: 'integer' },
    }}
    unsorted
  />;
}

const movementTypes = [
  'GRN_INWARD', 'ORDER_RESERVED', 'ORDER_RELEASED', 'DISPATCH', 'DELIVERED', 'INVOICED_SOLD',
  'NORMAL_RETURN_RESERVED', 'DAMAGED_REMOVED', 'REPLACEMENT_RESERVED', 'STOCK_RECOVERY', 'SCRAP_OFF', 'ADJUSTMENT',
];
const movementFilter: SalesReportFilter = {
  name: 'movementType', label: 'Movement type',
  options: movementTypes.map(value => ({ value, label: value.replaceAll('_', ' ') })),
};

export function StockMovementReportPage() {
  return <SalesReportTable
    title="Stock Movement Report"
    subtitle="Read-only stock ledger detail. Event quantities represent lifecycle transitions; the same physical unit may appear in more than one transition."
    endpoint="/reports/inventory/movements"
    columns={[
      salesText('Movement date', 'date', 'date'), salesText('Movement', 'movementType', 'movementType'),
      salesText('SKU', 'sku', 'sku'), salesText('Product', 'product', 'name'), salesText('UOM', 'uom', 'uom'),
      salesText('Batch', 'batchNumber', 'batchNumber'), salesInteger('Event quantity', 'quantity', 'quantity'),
      salesText('Reference type', 'referenceType', 'reference'), salesText('Reference', 'reference', 'reference'),
      salesText('Handled by', 'handledBy', 'handledBy'),
    ]}
    countLabel="movement records"
    filters={[movementFilter]}
    backPath={inventoryBackPath}
    summaryLabels={{
      movementRecords: { label: 'Ledger records', format: 'integer' },
      eventUnits: { label: 'Event units (not unique units)', format: 'integer' },
    }}
  />;
}

const agingBuckets = ['0-30 days', '31-60 days', '61-90 days', '91-180 days', '181+ days', 'Unknown / unassigned'];
const agingFilter: SalesReportFilter = {
  name: 'ageBucket', label: 'Receipt age', options: agingBuckets.map(value => ({ value, label: value })),
};

export function StockAgingReportPage() {
  return <SalesReportTable
    title="Stock Aging Report"
    subtitle="Current in-house stock is grouped by its age since the batch GRN receipt date. Use the receipt-age filter to focus the view; unassigned legacy stock is shown with unknown age."
    endpoint="/reports/inventory/aging"
    columns={[
      salesText('SKU', 'sku', 'sku'), salesText('Product', 'product', 'name'),
      salesText('Batch', 'batchNumber', 'batchNumber'), salesText('GRN', 'grnNumber', 'grnNumber'),
      salesText('Batch status', 'batchStatus', 'batchStatus'), salesText('Received date', 'receivedDate', 'receivedDate'),
      salesInteger('Age (days)', 'ageDays', 'ageDays'), salesText('Age bucket', 'ageBucket', 'ageBucket'),
      salesInteger('Available', 'available', 'available'), salesInteger('Reserved', 'reserved', 'reserved'),
      salesInteger('In-house units', 'inHouseQuantity', 'inHouseQuantity'),
      salesText('Data quality', 'dataQuality', 'dataQuality'),
    ]}
    countLabel="batches and legacy stock rows"
    filters={[agingFilter]}
    dateFilters={false}
    backPath={inventoryBackPath}
    summaryLabels={{
      reportedInHouseQuantity: { label: 'Shown in-house units', format: 'integer' },
      available: { label: 'Available units', format: 'integer' },
      reserved: { label: 'Reserved units', format: 'integer' },
      unassignedLegacyQuantity: { label: 'Unassigned / age unknown', format: 'integer' },
      batchBalanceMismatchProducts: { label: 'Batch / balance mismatches', format: 'integer' },
      age0To30: { label: '0–30 days', format: 'integer' },
      age31To60: { label: '31–60 days', format: 'integer' },
      age61To90: { label: '61–90 days', format: 'integer' },
      age91To180: { label: '91–180 days', format: 'integer' },
      age181Plus: { label: '181+ days', format: 'integer' },
    }}
  />;
}

const uomOptions = ['PCS', 'BOX', 'PACK', 'SET', 'KG', 'G', 'L', 'ML', 'M', 'CM', 'ROLL', 'PAIR', 'DOZEN'];
const uomFilter: SalesReportFilter = {
  name: 'uom', label: 'Unit of measure', options: uomOptions.map(value => ({ value, label: value })),
};

function StockVelocityReport({ kind }: { kind: 'fast-moving' | 'slow-moving' }) {
  const fast = kind === 'fast-moving';
  return <SalesReportTable
    title={fast ? 'Fast-Moving Stock Report' : 'Slow-Moving Stock Report'}
    subtitle={fast
      ? 'Ranks products with positive recorded net unit sales in the selected period, highest first.'
      : 'Ranks currently in-house products by the lowest recorded net unit sales in the selected period, including stocked products with zero sales.'}
    endpoint={`/reports/inventory/${kind}`}
    columns={[
      salesText('SKU', 'sku', 'sku'), salesText('Product', 'name', 'name'), salesText('UOM', 'uom', 'uom'),
      salesInteger('Gross units sold', 'grossUnitsSold', 'grossUnitsSold'),
      salesInteger('Processed POS returns', 'returnedUnits', 'returnedUnits'),
      salesInteger('Net units sold', 'netUnitsSold', 'netUnitsSold'),
      salesInteger('Available now', 'available', 'available'), salesInteger('Reserved now', 'reserved', 'reserved'),
      salesInteger('In-house now', 'inHouseQuantity', 'inHouseQuantity'),
    ]}
    countLabel="products"
    filters={[uomFilter]}
    backPath={inventoryBackPath}
    summaryLabels={{
      products: { label: 'Ranked products', format: 'integer' },
      stockedNoSales: { label: 'Stocked with zero net sales', format: 'integer' },
      grossUnitsSold: { label: 'Gross units sold', format: 'integer' },
      returnedUnits: { label: 'Processed POS return units', format: 'integer' },
      netUnitsSold: { label: 'Net units sold', format: 'integer' },
      inHouseQuantity: { label: 'Current in-house units', format: 'integer' },
    }}
  />;
}

export function FastMovingStockReportPage() { return <StockVelocityReport kind="fast-moving" />; }
export function SlowMovingStockReportPage() { return <StockVelocityReport kind="slow-moving" />; }

const activityTypes = movementTypes;
const activityMovementFilter: SalesReportFilter = {
  name: 'movementType', label: 'Movement type', options: activityTypes.map(value => ({ value, label: value.replaceAll('_', ' ') })),
};

export function StockActivityReportPage() {
  return <SalesReportTable
    title="Stock Activity Report"
    subtitle="Movement records and quantities grouped by product and lifecycle event. Event-unit totals can include the same unit at multiple stages and are not sales totals."
    endpoint="/reports/inventory/activity"
    columns={[
      salesText('SKU', 'sku', 'sku'), salesText('Product', 'product', 'name'), salesText('UOM', 'uom', 'uom'),
      salesText('Movement type', 'movementType', 'movementType'),
      salesInteger('Ledger records', 'movementCount', 'movementCount'),
      salesInteger('Event units (not unique)', 'eventUnits', 'eventUnits'),
      salesText('Last activity date', 'lastActivity', 'lastActivity'),
    ]}
    countLabel="product movement groups"
    filters={[activityMovementFilter]}
    backPath={inventoryBackPath}
    summaryLabels={{
      movementGroups: { label: 'Product / movement groups', format: 'integer' },
      movementRecords: { label: 'Ledger records', format: 'integer' },
      eventUnits: { label: 'Event units (not unique)', format: 'integer' },
    }}
  />;
}
