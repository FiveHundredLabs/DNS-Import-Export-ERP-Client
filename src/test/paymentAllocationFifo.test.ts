import { describe, it, expect } from 'vitest';
import {
  allocateFifoAcrossInvoices,
  type AllocatableInvoice,
} from '../features/payments/utils/paymentAllocation';

const FIVE_INVOICES: AllocatableInvoice[] = [
  { id: 'inv-1', invoiceDate: '2026-10-01', dueDate: '2026-10-31', uncollectedBalance: 10000 },
  { id: 'inv-2', invoiceDate: '2026-10-05', dueDate: '2026-11-05', uncollectedBalance: 10000 },
  { id: 'inv-3', invoiceDate: '2026-10-10', dueDate: '2026-11-10', uncollectedBalance: 10000 },
  { id: 'inv-4', invoiceDate: '2026-10-15', dueDate: '2026-11-15', uncollectedBalance: 10000 },
  { id: 'inv-5', invoiceDate: '2026-10-20', dueDate: '2026-11-20', uncollectedBalance: 10000 },
];

describe('allocateFifoAcrossInvoices', () => {
  it('allocates LKR 25,000 across all 5 selected invoices oldest-due-first (2 Full, 1 Partial, 2 Unpaid)', () => {
    const selected = new Set(FIVE_INVOICES.map((i) => i.id));
    const res = allocateFifoAcrossInvoices(FIVE_INVOICES, selected, 25000);

    expect(res['inv-1']).toEqual({ invoiceId: 'inv-1', allocatedAmount: 10000, settlementType: 'FULL' });
    expect(res['inv-2']).toEqual({ invoiceId: 'inv-2', allocatedAmount: 10000, settlementType: 'FULL' });
    expect(res['inv-3']).toEqual({ invoiceId: 'inv-3', allocatedAmount: 5000, settlementType: 'PARTIAL' });
    expect(res['inv-4']).toEqual({ invoiceId: 'inv-4', allocatedAmount: 0, settlementType: 'UNPAID' });
    expect(res['inv-5']).toEqual({ invoiceId: 'inv-5', allocatedAmount: 0, settlementType: 'UNPAID' });
  });

  it('allocates LKR 25,000 across only the last 3 selected invoices when the first 2 are deselected', () => {
    const selected = new Set(['inv-3', 'inv-4', 'inv-5']);
    const res = allocateFifoAcrossInvoices(FIVE_INVOICES, selected, 25000);

    expect(res['inv-1']).toEqual({ invoiceId: 'inv-1', allocatedAmount: 0, settlementType: 'UNPAID' });
    expect(res['inv-2']).toEqual({ invoiceId: 'inv-2', allocatedAmount: 0, settlementType: 'UNPAID' });
    expect(res['inv-3']).toEqual({ invoiceId: 'inv-3', allocatedAmount: 10000, settlementType: 'FULL' });
    expect(res['inv-4']).toEqual({ invoiceId: 'inv-4', allocatedAmount: 10000, settlementType: 'FULL' });
    expect(res['inv-5']).toEqual({ invoiceId: 'inv-5', allocatedAmount: 5000, settlementType: 'PARTIAL' });
  });

  it('never allocates more than an invoice remaining uncollected balance', () => {
    const selected = new Set(['inv-1']);
    const res = allocateFifoAcrossInvoices(FIVE_INVOICES, selected, 50000);

    expect(res['inv-1']).toEqual({ invoiceId: 'inv-1', allocatedAmount: 10000, settlementType: 'FULL' });
    expect(res['inv-2'].allocatedAmount).toBe(0);
  });

  it('uses invoiceDate ascending as tie-breaker when dueDates are equal', () => {
    const tied: AllocatableInvoice[] = [
      { id: 'b', invoiceDate: '2026-11-05', dueDate: '2026-12-01', uncollectedBalance: 5000 },
      { id: 'a', invoiceDate: '2026-11-01', dueDate: '2026-12-01', uncollectedBalance: 5000 },
    ];
    const res = allocateFifoAcrossInvoices(tied, new Set(['a', 'b']), 6000);

    expect(res['a']).toEqual({ invoiceId: 'a', allocatedAmount: 5000, settlementType: 'FULL' });
    expect(res['b']).toEqual({ invoiceId: 'b', allocatedAmount: 1000, settlementType: 'PARTIAL' });
  });
});
