import { PurchasingReportTable } from './PurchasingReportTable';
import type { DocumentColumn } from '../../../services/documentExport';
interface Line {
  id: string; poNumber: string; date: string; supplier: string; status: string;
  sku: string; product: string; uom: string; ordered: number; received: number; remaining: number;
}

const dateFormat = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Colombo' });
const columns: DocumentColumn<Line>[] = [
  { label: 'PO', value: r => r.poNumber },
  { label: 'Order date', value: r => dateFormat.format(new Date(r.date)) },
  { label: 'Supplier', value: r => r.supplier },
  { label: 'Receipt status', value: r => r.status === 'PARTIALLY_RECEIVED' ? 'Partially received' : 'Unreceived' },
  { label: 'SKU', value: r => r.sku }, { label: 'Item', value: r => r.product },
  { label: 'UOM', value: r => r.uom },
  { label: 'Ordered', value: r => r.ordered, format: 'integer' },
  { label: 'Received', value: r => r.received, format: 'integer' },
  { label: 'Remaining', value: r => r.remaining, format: 'integer' },
];
const endpoint = '/reports/purchasing/open-orders';

export default function OpenPurchaseOrdersPage() {
  return <PurchasingReportTable title="Open Purchase Orders" subtitle="Approved orders with items still awaiting receipt."
    endpoint={endpoint} columns={columns} rowKey={row => row.id} searchLabel="PO or supplier" dateLabel="Order date"
    countLabel="outstanding item lines" statuses={{ APPROVED: 'Unreceived', PARTIALLY_RECEIVED: 'Partially received' }} />;
}