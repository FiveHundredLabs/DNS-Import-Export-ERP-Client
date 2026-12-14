import { PurchasingReportTable } from './PurchasingReportTable';
import type { DocumentColumn } from '../../../services/documentExport';

interface PurchaseOrder {
  id: string; poNumber: string; orderDate: string; expectedDeliveryDate: string | null;
  supplier: { name: string }; status: string; totalAmount: string;
}
const dates = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Colombo' });
const statuses: Record<string, string> = { DRAFT: 'Draft', PENDING_VERIFICATION: 'Pending verification',
  PENDING_APPROVAL: 'Pending approval', APPROVED: 'Approved', PARTIALLY_RECEIVED: 'Partially received',
  COMPLETED: 'Completed', REJECTED: 'Rejected', CANCELLED: 'Cancelled' };
const columns: DocumentColumn<PurchaseOrder>[] = [
  {label: 'PO number', value: r => r.poNumber}, {label: 'Supplier', value: r => r.supplier.name},
  {label: 'Order date', value: r => dates.format(new Date(r.orderDate))},
  {label: 'Expected delivery', value: r => r.expectedDeliveryDate ? dates.format(new Date(r.expectedDeliveryDate)) : ''},
  {label: 'Status', value: r => statuses[r.status] ?? r.status},
  {label: 'Order value (LKR)', value: r => Number(r.totalAmount), format:'amount'},
];
export function POReportPage() {
  return <PurchasingReportTable title="Purchase Order Report" subtitle="Order values and counts by current approval and receiving status."
    endpoint="/reports/purchasing/orders" columns={columns} rowKey={r => r.id} searchLabel="PO or supplier"
    dateLabel="Order date" statusLabel="Order status" statuses={statuses} countLabel="purchase orders" />;
}
export default POReportPage;
