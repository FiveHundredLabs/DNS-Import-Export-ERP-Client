import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { VendorBillCostingPage } from '../features/finance/pages/ap/VendorBillCostingPage';
import { apService } from '../features/finance/services/apService';

const fixtures = vi.hoisted(() => {
  const grnId = 'fb292380-3e6d-441f-bac0-17718671ec02';
  const lineId = 'bba4a776-16cb-4ee7-9a82-d5f4d5dcbe7e';
  const grn = {
    id: grnId,
    grnNumber: 'LIVE-GRN-1001',
    backendManaged: true,
    status: 'APPROVED',
    supplierId: 'supplier-1',
    supplierName: 'Test supplier',
    receivedDate: '2026-12-09',
    items: [{
      id: lineId,
      productId: 'product-1',
      productNameSnapshot: 'Test product',
      skuSnapshot: 'TEST-SKU',
      unitCostSnapshot: 100,
      receivedQuantity: 2,
      damagedQuantity: 0,
      currentSellingPrice: 200,
    }],
  };
  return {
    grn,
    lineId,
    list: { data: [grn] },
    costing: { costing: null },
    update: vi.fn(),
    complete: vi.fn(),
    pricing: vi.fn(),
    capitalize: vi.fn(),
    reverse: vi.fn(),
    refetch: vi.fn(),
  };
});

vi.mock('../api/grns', () => ({
  useGrns: () => ({ data: fixtures.list, refetch: fixtures.refetch }),
  useGrn: () => ({ data: fixtures.grn, refetch: fixtures.refetch }),
  useGrnCosting: () => ({ data: fixtures.costing, refetch: fixtures.refetch }),
  useUpdateGrnCosting: () => ({ mutateAsync: fixtures.update }),
  useCompleteGrnCosting: () => ({ mutateAsync: fixtures.complete }),
  useAssignGrnPricing: () => ({ mutateAsync: fixtures.pricing }),
  useCapitalizeGrn: () => ({ mutateAsync: fixtures.capitalize }),
  useReverseCapitalizeGrn: () => ({ mutateAsync: fixtures.reverse }),
}));

vi.mock('../api/supplier-payments', () => ({
  useAvailableAdvances: () => ({ data: undefined }),
}));

describe('live vendor costing workflow', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    apService.reset();
    fixtures.update.mockResolvedValue({});
    fixtures.complete.mockResolvedValue({});
    fixtures.pricing.mockResolvedValue({});
    fixtures.capitalize.mockResolvedValue({
      id: fixtures.grn.id,
      journal: { id: 'server-journal' },
      costing: {
        postedToGL: true,
        itemsSubtotal: '220.0000',
        appliedAdvanceAmount: '20.0000',
        totalLandedCost: '220.0000',
      },
    });
  });

  it('posts the line costs to the server and does not create a local AP journal', async () => {
    const localPost = vi.spyOn(apService, 'postVendorBill');
    render(
      <MemoryRouter initialEntries={[`/finance/ap/bills?grnId=${fixtures.grn.id}`]}>
        <VendorBillCostingPage />
      </MemoryRouter>,
    );
    const unitCost = await screen.findByDisplayValue('100');
    fireEvent.change(unitCost, { target: { value: '110' } });
    fireEvent.click(screen.getByRole('button', { name: /continue to pricing/i }));
    fireEvent.click(await screen.findByRole('button', { name: /post bill & apply prices/i }));

    await waitFor(() => expect(fixtures.capitalize).toHaveBeenCalledTimes(1));
    expect(fixtures.update).toHaveBeenCalledWith(expect.objectContaining({
      items: [{ grnProductId: fixtures.lineId, unitCost: 110, lineDiscount: 0 }],
    }));
    await waitFor(() => expect(apService.getBillByGrnId(fixtures.grn.id)).toMatchObject({
      journalEntryId: 'server-journal',
      balanceDue: 200,
    }));
    expect(localPost).not.toHaveBeenCalled();
    localPost.mockRestore();
  });
});
