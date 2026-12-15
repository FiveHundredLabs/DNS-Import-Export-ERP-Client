import { PurchasingReportTable } from './PurchasingReportTable';
import type { DocumentColumn } from '../../../services/documentExport';

interface Item {
  productId: string; sku: string; product: string; uom: string; receipts: number;
  received: number; damaged: number; accepted: number; acceptedValue: string;
}

const columns: DocumentColumn<Item>[] = [
  { label: 'SKU', value: row => row.sku },
  { label: 'Product', value: row => row.product },
  { label: 'UOM', value: row => row.uom },
  { label: 'GRNs', value: row => row.receipts, format: 'integer' },
  { label: 'Received', value: row => row.received, format: 'integer' },
  { label: 'Damaged', value: row => row.damaged, format: 'integer' },
  { label: 'Accepted', value: row => row.accepted, format: 'integer' },
  { label: 'Accepted value (LKR)', value: row => Number(row.acceptedValue), format: 'amount' },
];

export default function PurchaseByItemPage() {
  return <PurchasingReportTable title="Purchase by Item Summary" subtitle="Approved receipts grouped by product and receipt UOM. Accepted value uses the unit cost recorded on the GRN."
    columns={columns} endpoint="/reports/purchasing/by-item" searchLabel="Product or SKU" dateLabel="Receipt date"
    countLabel="item and UOM groups" rowKey={row => row.productId + '/' + row.uom} />;
}
