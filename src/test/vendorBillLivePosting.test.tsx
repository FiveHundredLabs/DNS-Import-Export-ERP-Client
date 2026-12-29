import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { productsApi } from '../api/products/products.api';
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
      minFloorPricePercentage: 5,
    }],
  };
  return {
    grn,
    lineId,
    list: { data: [grn] },
    costing: { costing: null },
    user: { role: 'FINANCE_MANAGER' },
    update: vi.fn(),
    complete: vi.fn(),
    pricing: vi.fn(),
    capitalize: vi.fn(),
    reverse: vi.fn(),
    refetch: vi.fn(),
  };
});

vi.mock('../hooks/useAuth', () => ({ useAuth: () => ({ currentUser: fixtures.user }) }));

vi.mock('../api/grns', () => ({
  useGrns: (params: { status?: string; statuses?: string }) => {
    const statuses = params.statuses?.split(',') ?? (params.status ? [params.status] : []);
    const data = fixtures.list.data.filter((grn) => !statuses.length || statuses.includes(grn.status));
    return { data: { data, meta: { total: data.length } }, refetch: fixtures.refetch };
  },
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
    fixtures.grn.status = 'APPROVED';
    fixtures.user.role = 'FINANCE_MANAGER';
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

  it.each(['FINANCE_OFFICER', 'FINANCE_MANAGER'])(
    'offers costing for a stock-verified receipt in the Pending queue for %s',
    async (role) => {
      fixtures.user.role = role;
      fixtures.grn.status = 'SUBMITTED';

      render(
        <MemoryRouter initialEntries={['/finance/ap/bills?queue=PENDING&view=list']}>
          <VendorBillCostingPage />
        </MemoryRouter>,
      );

      fireEvent.click(await screen.findByRole('button', { name: 'Enter costing' }));

      if (role === 'FINANCE_OFFICER') {
        const completeCosting = await screen.findByRole('button', { name: /complete costing/i });
        expect(completeCosting).toBeEnabled();
        fireEvent.click(completeCosting);
        await waitFor(() => expect(fixtures.complete).toHaveBeenCalledTimes(1));
        expect(fixtures.capitalize).not.toHaveBeenCalled();
      } else {
        expect(await screen.findByRole('button', { name: /continue to pricing/i })).toBeEnabled();
      }
    },
  );

  it('keeps a receipt awaiting stock verification read-only', async () => {
    fixtures.grn.status = 'PENDING_STOCK_MANAGER_APPROVAL';

    render(
      <MemoryRouter initialEntries={[`/finance/ap/bills?grnId=${fixtures.grn.id}`]}>
        <VendorBillCostingPage />
      </MemoryRouter>,
    );

    expect(await screen.findByDisplayValue('100')).toBeDisabled();
    expect(screen.queryByRole('button', { name: /continue to pricing/i })).not.toBeInTheDocument();
  });

  it('keeps the editable floor and its validation in the simplified pricing view', async () => {
    render(
      <MemoryRouter initialEntries={[`/finance/ap/bills?grnId=${fixtures.grn.id}`]}>
        <VendorBillCostingPage />
      </MemoryRouter>,
    );
    fireEvent.click(await screen.findByRole('button', { name: /continue to pricing/i }));

    expect(screen.getByRole('columnheader', { name: 'Unit Profit' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: '+20%' })).not.toBeInTheDocument();
    expect(screen.getByRole('combobox', { name: 'Batch rule for Test product' })).toHaveTextContent('Batch Only');

    const price = screen.getByRole('spinbutton', { name: 'New selling price for Test product' });
    const unitProfit = price.closest('td')?.nextElementSibling;
    const floor = screen.getByRole('spinbutton', { name: 'Floor percentage for Test product' });
    const floorPrice = floor.closest('td')?.nextElementSibling;
    const post = screen.getByRole('button', { name: /post bill & apply prices/i });
    expect(price).toHaveValue(null);
    expect(unitProfit).toBeEmptyDOMElement();
    expect(floor).toHaveValue(null);
    expect(floorPrice).toBeEmptyDOMElement();
    expect(post).toBeDisabled();

    fireEvent.change(price, { target: { value: '110' } });
    expect(unitProfit).toHaveTextContent('10.00');
    expect(floorPrice).toBeEmptyDOMElement();
    fireEvent.change(floor, { target: { value: '20' } });
    expect(floor).toHaveAccessibleDescription(/between 0% and 10.00%/);
    expect(post).toBeDisabled();

    fireEvent.change(floor, { target: { value: '10' } });
    expect(floor).not.toHaveAttribute('aria-invalid');
    expect(floorPrice).toHaveTextContent('110.00');
    expect(post).toBeEnabled();

    fireEvent.change(floor, { target: { value: '0' } });
    expect(floorPrice).toHaveTextContent('100.00');
    fireEvent.change(floor, { target: { value: '' } });
    expect(floorPrice).toBeEmptyDOMElement();

    fireEvent.change(price, { target: { value: '' } });
    expect(price).toHaveValue(null);
    expect(unitProfit).toBeEmptyDOMElement();
    expect(post).toBeDisabled();
  });

  it('loads the product’s previous batches on demand and leaves the price entry blank', async () => {
    const previousBatch = {
      id: 'prior-batch', batchNumber: 'BATCH-PREVIOUS', grnId: 'previous-grn',
      grnNumber: 'GRN-PREVIOUS', grnDate: '2026-12-08', grnStatus: 'PRICED', supplierName: null,
      status: 'ACTIVE' as const, availableQuantity: 8, initialQuantity: 10,
      sellingPrice: 175, unitCost: 95, minFloorPricePercentage: 0,
      receivedDate: '2026-12-08', createdAt: '2026-12-08', updatedAt: '2026-12-08',
    };
    const readBatches = vi.spyOn(productsApi, 'getBatchPricing').mockResolvedValue({
      productId: 'product-1', productName: 'Test product', sku: 'TEST-SKU', barcode: '',
      batches: [
        previousBatch,
        { ...previousBatch, id: 'this-batch', batchNumber: 'BATCH-THIS-GRN', grnId: fixtures.grn.id },
        { ...previousBatch, id: 'future-batch', batchNumber: 'BATCH-LATER', grnDate: '2026-12-10' },
      ],
      summary: {
        totalBatches: 3, activeBatches: 3, holdBatches: 0, depletedBatches: 0, totalAvailableQty: 24,
        latestCostPrice: 95, latestSellingPrice: 175, eligibleForPriceUpdate: 3,
      },
    });
    const queryClient = new QueryClient();
    render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter initialEntries={[`/finance/ap/bills?grnId=${fixtures.grn.id}`]}>
          <VendorBillCostingPage />
        </MemoryRouter>
      </QueryClientProvider>,
    );
    fireEvent.click(await screen.findByRole('button', { name: /continue to pricing/i }));
    const disclosure = screen.getByRole('button', { name: 'Previous batches for Test product' });
    expect(disclosure).toHaveAttribute('aria-expanded', 'false');
    expect(readBatches).not.toHaveBeenCalled();

    fireEvent.click(disclosure);
    expect(await screen.findByRole('rowheader', { name: 'BATCH-PREVIOUS' })).toBeInTheDocument();
    expect(readBatches).toHaveBeenCalledWith('product-1', expect.any(AbortSignal));
    expect(disclosure).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByRole('cell', { name: 'LKR 175.00' })).toBeInTheDocument();
    expect(screen.queryByRole('rowheader', { name: 'BATCH-THIS-GRN' })).not.toBeInTheDocument();
    expect(screen.queryByRole('rowheader', { name: 'BATCH-LATER' })).not.toBeInTheDocument();
    expect(screen.getByRole('spinbutton', { name: 'New selling price for Test product' })).toHaveValue(null);

    fireEvent.click(disclosure);
    expect(screen.queryByRole('table', { name: 'Previous batch prices' })).not.toBeInTheDocument();
    readBatches.mockRestore();
  });

  it('shows the saved selling price on a finalized receipt', async () => {
    fixtures.grn.status = 'PRICED';
    render(
      <MemoryRouter initialEntries={[`/finance/ap/bills?grnId=${fixtures.grn.id}`]}>
        <VendorBillCostingPage />
      </MemoryRouter>,
    );
    fireEvent.click(await screen.findByRole('button', { name: /2\. pricing & margin/i }));

    const price = screen.getByRole('spinbutton', { name: 'New selling price for Test product' });
    expect(price).toHaveValue(200);
    expect(price).toBeDisabled();
    expect(screen.getByRole('spinbutton', { name: 'Floor percentage for Test product' })).toHaveValue(5);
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
    const price = await screen.findByRole('spinbutton', { name: 'New selling price for Test product' });
    fireEvent.change(price, { target: { value: '200' } });
    fireEvent.click(screen.getByRole('button', { name: /post bill & apply prices/i }));

    await waitFor(() => expect(fixtures.capitalize).toHaveBeenCalledTimes(1));
    expect(fixtures.pricing).toHaveBeenCalledWith({
      items: [expect.objectContaining({ grnProductId: fixtures.lineId, sellingPrice: 200, minFloorPricePercentage: 5 })],
    });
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
