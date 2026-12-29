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

/**
 * Returns true when an approval item requires the user to complete additional
 * workflow steps, data entry, or calculations on the module screen before a final
 * approval/rejection decision can be made (so direct list Approve/Reject buttons
 * must be replaced with a View action).
 */
export function requiresWorkflowCompletionBeforeApproval(
  item: Pick<ApprovalItem, 'entityType' | 'stageNumber' | 'metadata'>,
): boolean {
  if (item.metadata?.requiresWorkflowCompletion === true) {
    return true;
  }

  // GRN Stage 2 Finance Approval requires completing landed costing & selling price setup first
  if (
    item.entityType === 'GRN' &&
    (item.stageNumber === 2 ||
      item.metadata?.status === 'SUBMITTED' ||
      item.metadata?.status === 'COSTED')
  ) {
    return true;
  }

  // Customer Onboarding Step 1 drafts require Step 2 territory assignment & credit terms setup
  if (item.entityType === 'CUSTOMER' && item.metadata?.requiresOnboardingStep2 === true) {
    return true;
  }

  // Sales Orders with unconfirmed revised batch prices require recording customer confirmation first
  if (item.entityType === 'ORDER' && item.metadata?.requiresPriceConfirmation === true) {
    return true;
  }

  return false;
}

export function getApprovalViewActionTooltip(
  item: Pick<ApprovalItem, 'entityType' | 'stageNumber' | 'metadata'>,
): string {
  if (typeof item.metadata?.workflowActionHint === 'string' && item.metadata.workflowActionHint.trim()) {
    return item.metadata.workflowActionHint;
  }
  if (
    item.entityType === 'GRN' &&
    (item.stageNumber === 2 ||
      item.metadata?.status === 'SUBMITTED' ||
      item.metadata?.status === 'COSTED')
  ) {
    return 'Open Finance costing & pricing to complete landed costs and selling prices before approval.';
  }
  if (item.entityType === 'CUSTOMER' && item.metadata?.requiresOnboardingStep2 === true) {
    return 'Open Customer Onboarding to complete Step 2 details and credit terms before approval.';
  }
  if (item.entityType === 'ORDER' && item.metadata?.requiresPriceConfirmation === true) {
    return 'Open the Sales Order to record customer price confirmation before approval.';
  }
  return 'Open document to review details and complete required steps.';
}

export function getApprovalDocumentLink(
  item: Pick<ApprovalItem, 'id' | 'entityType'> & Partial<Pick<ApprovalItem, 'stageNumber' | 'metadata'>>,
): string {
  switch (item.entityType) {
    case 'CUSTOMER':
      if (item.metadata?.requiresOnboardingStep2 === true) {
        return `/customers/onboarding/${item.id}`;
      }
      return `/customers/${item.id}`;
    case 'PURCHASE_ORDER':
      return `/purchasing/orders/${item.id}`;
    case 'GRN':
      if (item.metadata?.status === 'COSTED') {
        return `/finance/ap/bills?queue=COSTED&grnId=${encodeURIComponent(item.id)}&view=detail`;
      }
      if (item.stageNumber === 2 || item.metadata?.status === 'SUBMITTED') {
        return `/finance/ap/bills?queue=COSTING&grnId=${encodeURIComponent(item.id)}&view=detail`;
      }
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
