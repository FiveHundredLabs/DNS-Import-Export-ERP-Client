import { useMemo, useCallback } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ApprovalRequest, ApprovalActionType, ApprovalDocumentType } from '../types/approval';
import { UserRole } from '../types/auth';
import { approvalsApi } from '../api/approvals/approvals.api';
import type { ApprovalItem } from '../api/approvals/approvals.types';
import { ordersApi } from '../api/orders/orders.api';
import { orderQueryKeys } from '../api/orders/orders.hooks';
import { quotationsApi } from '../api/quotations/quotations.api';
import { quotationKeys } from '../api/quotations/quotations.hooks';
import { extractErrorMessage } from '../api/client';

function mapEntityTypeToDocType(entityType: string, item?: ApprovalItem): ApprovalDocumentType {
  const upper = (entityType || '').toUpperCase();
  if (upper === 'ORDER') {
    return item?.metadata?.approvalType === 'SPECIAL' ? 'SPECIAL_SALES_ORDER' : 'SALES_ORDER';
  }
  if (upper === 'QUOTATION') return 'QUOTATION_DISCOUNT';
  if (upper === 'CUSTOMER') return 'CUSTOMER_CREATION';
  if (upper === 'PURCHASE_ORDER') return 'PURCHASE_ORDER';
  if (upper === 'GRN') return 'GRN_RECEIPT';
  return 'SALES_ORDER';
}

function mapDocTypeToEntityType(docType: ApprovalDocumentType): string {
  switch (docType) {
    case 'CUSTOMER_CREATION':
      return 'CUSTOMER';
    case 'PURCHASE_ORDER':
      return 'PURCHASE_ORDER';
    case 'GRN_RECEIPT':
      return 'GRN';
    case 'QUOTATION_DISCOUNT':
      return 'QUOTATION';
    default:
      return 'ORDER';
  }
}

export function useApprovals(userRole?: UserRole) {
  const queryClient = useQueryClient();
  const canApproveOrdersOrQuotes =
    userRole === 'DIRECTOR' ||
    userRole === 'MANAGER' ||
    userRole === 'SALES_MANAGER' ||
    userRole === 'AREA_MANAGER';

  const {
    data: approvals = [],
    isLoading: loading,
    error: queryError,
    refetch,
  } = useQuery<ApprovalRequest[]>({
    queryKey: ['approvals', 'unified', userRole],
    queryFn: async ({ signal }) => {
      const [myApprovalsRes, pendingOrdersRes, pendingQuotesRes] = await Promise.all([
        approvalsApi.getMyPendingApprovals({ limit: 50 }, signal).catch(() => ({ data: [] as ApprovalItem[] })),
        canApproveOrdersOrQuotes
          ? ordersApi.list({ status: 'PENDING_APPROVAL', limit: 50 }, signal).catch(() => ({ data: [] }))
          : Promise.resolve({ data: [] }),
        userRole === 'DIRECTOR' || userRole === 'MANAGER' || userRole === 'SALES_MANAGER'
          ? quotationsApi.findPendingApprovals({ pageSize: 50 }, signal).catch(() => ({ data: [] }))
          : Promise.resolve({ data: [] }),
      ]);

      const mapped: ApprovalRequest[] = [];
      const seenKeys = new Set<string>();

      for (const item of myApprovalsRes.data ?? []) {
        const docType = mapEntityTypeToDocType(item.entityType, item);
        const key = `${docType}:${item.id}`;
        if (seenKeys.has(key)) continue;
        seenKeys.add(key);

        mapped.push({
          id: `${docType}:${item.id}`,
          documentType: docType,
          documentId: item.id,
          documentReferenceNumber: item.referenceNumber,
          title: item.title,
          description: item.summary,
          initiatorId: item.requestedBy?.id || '',
          initiatorName: item.requestedBy?.name || 'System User',
          initiatorRole: (item.requestedBy?.role as UserRole) || 'SALES_REP',
          currentApproverRole: (item.assignedRole as UserRole) || 'MANAGER',
          isSpecialScenario: item.urgency === 'CRITICAL' || item.urgency === 'HIGH',
          status: 'PENDING',
          history: [],
          metadata: { amount: item.amount, urgency: item.urgency },
          createdAt: item.requestedAt,
          updatedAt: item.requestedAt,
        });
      }

      for (const o of pendingOrdersRes.data ?? []) {
        const docType: ApprovalDocumentType = o.isSpecialApproval ? 'SPECIAL_SALES_ORDER' : 'SALES_ORDER';
        const key = `${docType}:${o.id}`;
        if (seenKeys.has(key)) continue;
        seenKeys.add(key);

        const ownerRole = (o.currentApprovalOwnerRole || o.currentApproverRole || o.targetApproverRole || 'SALES_MANAGER') as UserRole;
        mapped.push({
          id: key,
          documentType: docType,
          documentId: o.id,
          documentReferenceNumber: o.orderNumber,
          title: `${o.isSpecialApproval ? 'Special' : 'Standard'} Order — ${o.customerNameSnapshot}`,
          description:
            o.specialApprovalReasons?.[0] || `Order total: LKR ${o.totalAmount.toLocaleString()}`,
          initiatorId: o.salesRepId,
          initiatorName: o.salesRepNameSnapshot,
          initiatorRole: 'SALES_REP',
          currentApproverRole: ownerRole,
          isSpecialScenario: o.isSpecialApproval,
          specialReason: o.specialApprovalReasons?.[0],
          status: 'PENDING',
          history: [],
          metadata: { amount: o.totalAmount },
          createdAt: o.createdAt,
          updatedAt: o.updatedAt,
        });
      }

      for (const q of pendingQuotesRes.data ?? []) {
        const key = `QUOTATION_DISCOUNT:${q.id}`;
        if (seenKeys.has(key)) continue;
        seenKeys.add(key);

        mapped.push({
          id: key,
          documentType: 'QUOTATION_DISCOUNT',
          documentId: q.id,
          documentReferenceNumber: q.quotationNumber,
          title: `Quotation Approval — ${q.customerNameSnapshot}`,
          description: q.approvalReason || `Quotation total: LKR ${q.totalAmount.toLocaleString()}`,
          initiatorId: q.salesRepId,
          initiatorName: q.salesRepNameSnapshot,
          initiatorRole: (q.createdByRole as UserRole) || 'SALES_REP',
          currentApproverRole: 'SALES_MANAGER',
          isSpecialScenario: Boolean(q.requiresApproval),
          specialReason: q.approvalReason || undefined,
          status: 'PENDING',
          history: [],
          metadata: { amount: q.totalAmount },
          createdAt: q.createdAt,
          updatedAt: q.updatedAt,
        });
      }

      return mapped.sort(
        (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
      );
    },
    enabled: Boolean(userRole),
    staleTime: 20_000,
  });

  const executeAction = useCallback(
    async (
      id: string,
      action: ApprovalActionType,
      _actorId: string,
      _actorName: string,
      _actorRole: UserRole,
      comment: string,
      targetRole?: UserRole,
    ) => {
      const target = approvals.find((a) => a.id === id);
      if (!target) {
        throw new Error('Approval request not found.');
      }

      if (target.documentType === 'SALES_ORDER' || target.documentType === 'SPECIAL_SALES_ORDER') {
        if (action === 'APPROVE') {
          await ordersApi.approve(target.documentId, { remark: comment });
        } else if (action === 'REJECT') {
          await ordersApi.reject(target.documentId, { remark: comment || 'Rejected' });
        } else if (action === 'ESCALATE') {
          if (targetRole === 'DIRECTOR') {
            await ordersApi.escalateToDirector(target.documentId, {
              remark: comment || 'Escalated to Director',
            });
          } else {
            await ordersApi.escalateToManager(target.documentId, {
              remark: comment || 'Escalated to Manager',
            });
          }
        }
      } else if (target.documentType === 'QUOTATION_DISCOUNT') {
        if (action === 'APPROVE') {
          await quotationsApi.approve(target.documentId, comment);
        } else if (action === 'REJECT') {
          await quotationsApi.reject(target.documentId, comment || 'Rejected');
        } else if (action === 'ESCALATE') {
          await quotationsApi.escalate(
            target.documentId,
            targetRole === 'DIRECTOR' ? 'DIRECTOR' : 'MANAGER',
            comment || 'Escalated',
          );
        }
      } else {
        const entityType = mapDocTypeToEntityType(target.documentType);
        await approvalsApi.executeRoleAction(entityType, target.documentId, {
          action: action === 'REJECT' ? 'REJECT' : 'APPROVE',
          comment: comment || 'Processed',
          rejectionReason: action === 'REJECT' ? comment || 'Rejected' : undefined,
        });
      }

      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['approvals'] }),
        queryClient.invalidateQueries({ queryKey: orderQueryKeys.all }),
        queryClient.invalidateQueries({ queryKey: quotationKeys.all }),
      ]);

      return target;
    },
    [approvals, queryClient],
  );

  const error = useMemo(
    () => (queryError ? extractErrorMessage(queryError) : null),
    [queryError],
  );

  return {
    approvals,
    loading,
    error,
    refetch: async () => {
      await refetch();
    },
    executeAction,
  };
}
