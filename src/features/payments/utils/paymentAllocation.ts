export interface AllocatableInvoice {
  id: string;
  dueDate: string;
  invoiceDate: string;
  uncollectedBalance: number;
}

export type AllocationSettlementType = 'FULL' | 'PARTIAL' | 'UNPAID';

export interface InvoiceAllocationResult {
  invoiceId: string;
  allocatedAmount: number;
  settlementType: AllocationSettlementType;
}

function roundMoney(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

/**
 * Allocates `totalPayment` across `selectedInvoices` in oldest-due-date-first (FIFO) order.
 * Never allocates more than an invoice's `uncollectedBalance` or `totalPayment`.
 */
export function allocateFifoAcrossInvoices(
  invoices: AllocatableInvoice[],
  selectedIds: Set<string>,
  totalPayment: number,
): Record<string, InvoiceAllocationResult> {
  const result: Record<string, InvoiceAllocationResult> = {};
  let remaining = Math.max(0, roundMoney(Number.isFinite(totalPayment) ? totalPayment : 0));

  const orderedSelected = [...invoices]
    .filter((inv) => selectedIds.has(inv.id) && inv.uncollectedBalance > 0)
    .sort((a, b) => {
      const dueDiff = new Date(a.dueDate).getTime() - new Date(b.dueDate).getTime();
      if (dueDiff !== 0) return dueDiff;
      return new Date(a.invoiceDate).getTime() - new Date(b.invoiceDate).getTime();
    });

  for (const inv of invoices) {
    result[inv.id] = {
      invoiceId: inv.id,
      allocatedAmount: 0,
      settlementType: 'UNPAID',
    };
  }

  for (const inv of orderedSelected) {
    if (remaining <= 0) break;
    const cap = Math.max(0, roundMoney(inv.uncollectedBalance));
    if (cap <= 0) continue;

    const alloc = roundMoney(Math.min(remaining, cap));
    remaining = roundMoney(remaining - alloc);

    const settlementType: AllocationSettlementType =
      alloc <= 0 ? 'UNPAID' : alloc >= cap - 0.009 ? 'FULL' : 'PARTIAL';

    result[inv.id] = {
      invoiceId: inv.id,
      allocatedAmount: alloc,
      settlementType,
    };
  }

  return result;
}
