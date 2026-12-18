import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { approvalsApi } from '../approvals/approvals.api';
import { approvalQueryKeys } from '../approvals/approvals.hooks';
import { inventoryQueryKeys } from '../inventory/inventory.hooks';
import { orderQueryKeys } from '../orders/orders.hooks';
import { coaKeys } from '../finance/coa/coa.hooks';
import { journalKeys } from '../finance/journals/journals.hooks';
import { customerQueryKeys } from '../customers/customers.hooks';
import { invoicesApi } from './invoices.api';
import type { ApprovalActionPayload } from '../approvals/approvals.types';
import type {
  CreateInvoiceRequest,
  InvoiceQuery,
  IssueInvoiceRequest,
  UpdateDraftInvoiceRequest,
} from './invoices.types';

export const invoiceQueryKeys = {
  all: ['invoices'] as const,
  lists: () => [...invoiceQueryKeys.all, 'list'] as const,
  list: (params: InvoiceQuery = {}) => [...invoiceQueryKeys.lists(), params] as const,
  eligibleDeliveryNotes: (orderId: string, page: number, limit: number) =>
    [...invoiceQueryKeys.all, 'eligible-delivery-notes', orderId, page, limit] as const,
  details: () => [...invoiceQueryKeys.all, 'detail'] as const,
  detail: (id: string) => [...invoiceQueryKeys.details(), id] as const,
};

export function useEligibleInvoiceDeliveryNotes(
  orderId: string | undefined,
  page = 1,
  limit = 20,
) {
  return useQuery({
    queryKey: invoiceQueryKeys.eligibleDeliveryNotes(orderId ?? '', page, limit),
    queryFn: ({ signal }) => invoicesApi.eligibleDeliveryNotes({ orderId: orderId!, page, limit }, signal),
    enabled: Boolean(orderId),
    placeholderData: (previousData, previousQuery) =>
      previousQuery?.queryKey[2] === orderId ? previousData : undefined,
    staleTime: 10_000,
  });
}

export function useInvoices(params: InvoiceQuery = {}) {
  return useQuery({
    queryKey: invoiceQueryKeys.list(params),
    queryFn: ({ signal }) => invoicesApi.list(params, signal),
    placeholderData: keepPreviousData,
    staleTime: 0,
  });
}

export function useInvoice(id: string | undefined) {
  return useQuery({
    queryKey: invoiceQueryKeys.detail(id ?? ''),
    queryFn: ({ signal }) => invoicesApi.getById(id!, signal),
    enabled: Boolean(id),
    staleTime: 0,
  });
}

export function useInvoicePdfData() {
  return useMutation({
    mutationFn: (id: string) => invoicesApi.getPdfData(id),
  });
}

function useInvalidateInvoices() {
  const queryClient = useQueryClient();
  return async (id?: string, invalidateInventory = false, invalidateOrders = false) => {
    await queryClient.invalidateQueries({ queryKey: invoiceQueryKeys.all });
    await queryClient.invalidateQueries({ queryKey: approvalQueryKeys.all });
    if (id) await queryClient.invalidateQueries({ queryKey: invoiceQueryKeys.detail(id) });
    if (invalidateInventory) {
      await queryClient.invalidateQueries({ queryKey: customerQueryKeys.all });
      await queryClient.invalidateQueries({ queryKey: inventoryQueryKeys.all });
      await queryClient.invalidateQueries({ queryKey: coaKeys.all });
      await queryClient.invalidateQueries({ queryKey: journalKeys.all });
      await queryClient.invalidateQueries({ queryKey: ['finance', 'reports'] });
    }
    if (invalidateOrders) await queryClient.invalidateQueries({ queryKey: orderQueryKeys.all });
  };
}

export function useCreateInvoiceDraft() {
  const invalidate = useInvalidateInvoices();
  return useMutation({
    mutationFn: (payload: CreateInvoiceRequest) => invoicesApi.create(payload),
    onSuccess: (created) => invalidate(created.id),
  });
}

export function useUpdateInvoiceDraft(id: string) {
  const invalidate = useInvalidateInvoices();
  return useMutation({
    mutationFn: (payload: UpdateDraftInvoiceRequest) => invoicesApi.updateDraft(id, payload),
    onSuccess: () => invalidate(id),
  });
}

export function useIssueInvoice(id: string) {
  const invalidate = useInvalidateInvoices();
  return useMutation({
    mutationFn: (payload?: IssueInvoiceRequest) => invoicesApi.issue(id, payload),
    onSuccess: (result) => invalidate(id, result.status === 'ISSUED', result.status === 'ISSUED'),
  });
}

export function useInvoiceApprovalAction(id: string) {
  const invalidate = useInvalidateInvoices();
  return useMutation({
    mutationFn: (payload: ApprovalActionPayload) =>
      approvalsApi.executeRoleAction('INVOICE', id, payload),
    onSuccess: (_result, payload) => invalidate(id, payload.action === 'APPROVE', payload.action === 'APPROVE'),
  });
}
