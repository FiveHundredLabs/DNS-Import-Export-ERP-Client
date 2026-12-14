import React from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, expect, it, vi } from 'vitest';
import { inventoryApi } from '../api/inventory/inventory.api';
import type { DamagedPhysicalUnitItem } from '../api/inventory/inventory.types';
import { DamagedStockPage } from '../features/inventory/DamagedStockPage';

const productId = 'damaged-product';
const updatedAt = '2026-12-14T10:00:00Z';
const supplierA = { id: 'supplier-a', name: 'Original Supplier A' };
const supplierB = { id: 'supplier-b', name: 'Original Supplier B' };

afterEach(() => vi.restoreAllMocks());

async function openBarcodes(units: DamagedPhysicalUnitItem[]) {
  const meta = { page: 1, pageSize: 20, total: 1, totalPages: 1, hasNextPage: false, hasPreviousPage: false };
  vi.spyOn(inventoryApi, 'getDamagedStock').mockResolvedValue({
    data: [{ productId, sku: 'TEST-SKU', name: 'Test product', category: null, brand: null,
      damagedQuantity: units.length, scrapOffQuantity: 0, updatedAt, physicalUnits: [], costPrice: 600 }],
    meta,
  });
  vi.spyOn(inventoryApi, 'getPendingSupplierReturns').mockResolvedValue({ data: [], meta: { ...meta, total: 0 } });
  vi.spyOn(inventoryApi, 'getDamagedUnits').mockResolvedValue({ data: units, meta: { ...meta, total: units.length } });
  render(<QueryClientProvider client={new QueryClient()}><MemoryRouter><DamagedStockPage /></MemoryRouter></QueryClientProvider>);
  const table = await screen.findByRole('table');
  fireEvent.click(await within(table).findByRole('button', { name: /Select Barcodes/ }));
  await within(table).findByText(units[0].barcode);
  return within(table);
}

function barcode(value: string, quarantineCost: string | null, returnSupplier: DamagedPhysicalUnitItem['returnSupplier']) {
  return { id: value, barcode: value, status: 'DAMAGED', updatedAt, quarantineCost, returnSupplier };
}

it('holds unvalued barcodes out of both individual and bulk disposition selection', async () => {
  const table = await openBarcodes([barcode('ON-HOLD', null, supplierA), barcode('ELIGIBLE', '600', supplierA)]);
  expect(table.getByRole('checkbox', { name: /ON-HOLD/ })).toBeDisabled();
  expect(table.getByText(/Finance needs to confirm/)).toBeVisible();
  fireEvent.click(table.getByRole('button', { name: 'Select Eligible Units (1)' }));
  expect(table.getByRole('checkbox', { name: /ON-HOLD/ })).not.toBeChecked();
  expect(table.getByRole('checkbox', { name: /ELIGIBLE/ })).toBeChecked();
});

it('holds a mixed-supplier return and fills the remaining barcode’s supplier after removal', async () => {
  const recordReturn = vi.spyOn(inventoryApi, 'returnDamagedToSupplier').mockResolvedValue({
    id: 'return-id', productId, returnNumber: 'SR-001', debitNoteNumber: 'DN-001',
    financeStatus: 'PENDING_FINANCE_REVIEW', returnedQuantity: 1, unitBarcodes: ['BARCODE-A'],
    totalEstimatedValue: '600', message: 'Return recorded',
  });
  const table = await openBarcodes([barcode('BARCODE-A', '600', supplierA), barcode('BARCODE-B', '525', supplierB)]);
  fireEvent.click(table.getByRole('button', { name: 'Select Eligible Units (2)' }));
  fireEvent.click(table.getByRole('button', { name: 'Return to Supplier' }));
  expect(screen.getByRole('status')).toHaveTextContent('Record one return per supplier');
  expect(screen.getByRole('button', { name: 'Record Return for Finance Review' })).toBeDisabled();
  fireEvent.click(screen.getByRole('button', { name: 'Remove barcode BARCODE-B' }));
  const supplier = screen.getByLabelText('Supplier from Original Receipt');
  expect(supplier).toHaveValue(supplierA.name);
  expect(supplier).toHaveAttribute('readonly');
  expect(screen.queryByText(/Record one return per supplier/)).toBeNull();
  fireEvent.change(screen.getByLabelText(/RMA \/ Return Justification/), { target: { value: 'Factory defect' } });
  fireEvent.click(screen.getByRole('button', { name: 'Record Return for Finance Review' }));
  await waitFor(() => expect(recordReturn).toHaveBeenCalledWith({
    productId, supplierId: supplierA.id, unitBarcodes: ['BARCODE-A'], reason: 'Factory defect',
  }));
});
