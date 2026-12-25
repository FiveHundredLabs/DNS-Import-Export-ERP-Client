import type { ApprovalEntityType, ApprovalItem } from '../../api/approvals/approvals.types';

export const APPROVAL_ENTITY_TABS: readonly ('ALL' | ApprovalEntityType)[] = [
  'ALL',
  'CUSTOMER',
  'ORDER',
  'INVOICE',
  'PURCHASE_ORDER',
  'GRN',
  'POS_VARIANCE',
  'COMMISSION_PERIOD',
] as const;

export function getApprovalEntityLabel(entityType: string, allLabel = 'All Pipelines'): string {
  switch (entityType) {
    case 'ALL':
      return allLabel;
    case 'CUSTOMER':
      return 'Customer';
    case 'ORDER':
      return 'Sales Order';
    case 'INVOICE':
      return 'Invoice';
    case 'PURCHASE_ORDER':
      return 'Purchase Order';
    case 'GRN':
      return 'GRN';
    case 'POS_VARIANCE':
      return 'POS Variance';
    case 'COMMISSION_PERIOD':
      return 'Commissions';
    default:
      return entityType.replace(/_/g, ' ');
  }
}

export function getApprovalDocumentLink(
  item: Pick<ApprovalItem, 'id' | 'entityType'>,
): string {
  switch (item.entityType) {
    case 'CUSTOMER':
      return `/customers/${item.id}`;
    case 'PURCHASE_ORDER':
      return `/purchasing/orders/${item.id}`;
    case 'GRN':
      return `/inventory/grn/${item.id}`;
    case 'ORDER':
      return `/orders/${item.id}`;
    case 'INVOICE':
      return `/invoices/${item.id}`;
    case 'POS_VARIANCE':
      return `/pos?tab=RECONCILIATION&sessionId=${encodeURIComponent(item.id)}`;
    case 'COMMISSION_PERIOD':
      return `/finance/commissions?periodId=${encodeURIComponent(item.id)}`;
    case 'QUOTATION':
      return `/quotations/${item.id}`;
    case 'DELIVERY_NOTE':
      return `/inventory/delivery-notes/${item.id}`;
    default:
      return '/approvals/my-approvals';
  }
}
