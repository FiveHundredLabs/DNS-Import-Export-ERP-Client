import { describe, expect, it } from 'vitest';
import { mapPurchaseOrder } from '../api/purchase-orders/purchase-orders.types';
import type { PurchaseOrderApiRecord } from '../api/purchase-orders/purchase-orders.types';

describe('purchase order GRN relation mapping', () => {
  it('preserves linked GRN status for the receiving selector', () => {
    const record = {
      id: 'po-1',
      poNumber: 'PO-2026-001',
      status: 'APPROVED',
      grn: {
        id: 'grn-1',
        grnNumber: 'GRN-2026-001',
        status: 'PENDING_STOCK_MANAGER_APPROVAL',
      },
    } as PurchaseOrderApiRecord;

    expect(mapPurchaseOrder(record).grn).toEqual(record.grn);
  });
});
