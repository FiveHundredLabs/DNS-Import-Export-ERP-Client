import { useMemo, useState } from 'react';
import {
  Quotation,
  QuotationFilters,
  QuotationSummary,
  CreateQuotationInput,
  UpdateQuotationInput,
} from '../types/quotation';
import {
  useQuotationsQuery,
  useQuotationSummaryQuery,
  useCreateQuotation,
  useUpdateQuotation,
  useSubmitQuotation,
  useApproveQuotation,
  useRejectQuotation,
  useConvertQuotationToOrder,
} from '../api/quotations/quotations.hooks';
import type { ConvertQuotationPayload, QuotationListParams } from '../api/quotations/quotations.types';
import { SalesOrder } from '../types/order';
import { extractErrorMessage } from '../api/client';

const EMPTY_SUMMARY: QuotationSummary = {
  totalCount: 0,
  draftCount: 0,
  pendingApprovalCount: 0,
  approvedCount: 0,
  convertedCount: 0,
  rejectedCount: 0,
  expiredCount: 0,
  totalPipelineValue: 0,
};

export function useQuotations(initialFilters?: QuotationFilters) {
  const [filters, setFilters] = useState<QuotationFilters>(
    initialFilters || { page: 1, pageSize: 15, status: 'ALL', sortByDate: 'desc' },
  );

  const apiParams = useMemo<QuotationListParams>(
    () => ({
      page: filters.page ?? 1,
      pageSize: filters.pageSize ?? 15,
      status: filters.status && filters.status !== 'ALL' ? filters.status : undefined,
      customerId: filters.customerId || undefined,
      salesRepId: filters.salesRepId || undefined,
      areaId: filters.areaId || undefined,
      search: filters.search?.trim() || undefined,
      sortByDate: filters.sortByDate ?? 'desc',
    }),
    [filters],
  );

  const listQuery = useQuotationsQuery(apiParams);
  const summaryQuery = useQuotationSummaryQuery(apiParams);
  const createMutation = useCreateQuotation();
  const updateMutation = useUpdateQuotation();
  const submitMutation = useSubmitQuotation();
  const approveMutation = useApproveQuotation();
  const rejectMutation = useRejectQuotation();
  const convertMutation = useConvertQuotationToOrder();

  const createQuotation = async (input: CreateQuotationInput): Promise<Quotation> => {
    return createMutation.mutateAsync({
      customerId: input.customerId,
      items: input.items.map((i) => ({
        productId: i.productId,
        stockBatchId: i.stockBatchId,
        quantity: i.quantity,
        requestedDiscountPercentage: i.requestedDiscountPercentage ?? 0,
      })),
      validDays: input.validDays,
      validUntil: input.validUntil,
      creditDays: input.creditDays,
      notes: input.notes,
      termsAndConditions: input.termsAndConditions,
      taxEnabled: input.taxEnabled,
      taxRatePercentage: input.taxRatePercentage,
      saveAsDraft: input.saveAsDraft,
    });
  };

  const updateQuotation = async (
    id: string,
    updates: UpdateQuotationInput,
  ): Promise<Quotation> => {
    return updateMutation.mutateAsync({
      id,
      payload: {
        items: updates.items?.map((i) => ({
          productId: i.productId,
          stockBatchId: i.stockBatchId,
          quantity: i.quantity,
          requestedDiscountPercentage: i.requestedDiscountPercentage ?? 0,
        })),
        validDays: updates.validDays,
        validUntil: updates.validUntil,
        creditDays: updates.creditDays,
        notes: updates.notes,
        termsAndConditions: updates.termsAndConditions,
        taxEnabled: updates.taxEnabled,
        taxRatePercentage: updates.taxRatePercentage,
        saveAsDraft: updates.saveAsDraft,
      },
    });
  };

  const submitForApproval = async (id: string, reason?: string): Promise<Quotation> => {
    return submitMutation.mutateAsync({ id, remark: reason });
  };

  const approveQuotation = async (id: string, comment: string): Promise<Quotation> => {
    return approveMutation.mutateAsync({ id, remark: comment });
  };

  const rejectQuotation = async (id: string, reason: string): Promise<Quotation> => {
    return rejectMutation.mutateAsync({ id, reason });
  };

  const convertToSalesOrder = async (
    id: string,
    details?: { deliveryAddress?: string; deliveryDate?: string; customerPoNumber?: string } & ConvertQuotationPayload,
  ): Promise<SalesOrder> => {
    const converted = await convertMutation.mutateAsync({
      id,
      payload: {
        deliveryDate: details?.deliveryDate,
        poId: details?.customerPoNumber,
        expectedVersion: details?.expectedVersion,
        batchSelections: details?.batchSelections,
      },
    });
    return converted as unknown as SalesOrder;
  };

  const issueQuotation = async (id: string): Promise<Quotation> => {
    return submitMutation.mutateAsync({ id });
  };

  const quotations = listQuery.data?.data ?? [];
  const total = listQuery.data?.meta.total ?? 0;
  const pageSize = filters.pageSize ?? 15;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const summary = summaryQuery.data ?? EMPTY_SUMMARY;
  const loading = listQuery.isLoading;
  const error = listQuery.error ? extractErrorMessage(listQuery.error) : null;

  return {
    quotations,
    summary,
    loading,
    error,
    filters,
    setFilters,
    total,
    totalPages,
    refetch: async () => {
      await Promise.all([listQuery.refetch(), summaryQuery.refetch()]);
    },
    createQuotation,
    updateQuotation,
    submitForApproval,
    issueQuotation,
    approveQuotation,
    rejectQuotation,
    convertToSalesOrder,
  };
}
