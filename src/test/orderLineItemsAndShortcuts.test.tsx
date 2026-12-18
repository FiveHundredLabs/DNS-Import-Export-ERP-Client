import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import {
  DocumentLineItemsTable,
  type SalesDocumentLineRow,
  type PurchaseDocumentLineRow,
} from '../components/common/DocumentLineItemsTable';
import {
  useKeyboardShortcuts,
  submitFormOnCtrlEnter,
} from '../hooks/useKeyboardShortcuts';

function renderWithQuery(ui: ReactNode) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(<QueryClientProvider client={client}>{ui}</QueryClientProvider>);
}

function ShortcutHarness({
  onAltA,
  onBareK,
  onFormSubmit,
  enabled = true,
}: {
  onAltA: () => void;
  onBareK: () => void;
  onFormSubmit: () => void;
  enabled?: boolean;
}) {
  useKeyboardShortcuts(
    [
      { key: 'a', alt: true, allowInInputs: true, handler: onAltA },
      { key: 'k', handler: onBareK },
    ],
    enabled,
  );

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        onFormSubmit();
      }}
      onKeyDown={submitFormOnCtrlEnter}
    >
      <input aria-label="Text Input" type="text" />
      <button type="submit">Submit Form</button>
    </form>
  );
}

describe('DocumentLineItemsTable & Keyboard Shortcuts', () => {
  it('renders Sales Order line items without VAT column and distinguishes selected batch vs all-batches stock', () => {
    const onQuantityChange = vi.fn();
    const rows: SalesDocumentLineRow[] = [
      {
        id: 'line-1',
        productName: 'Power Drill 800W',
        sku: 'DNS-BOS-PD-000001',
        uomCode: 'PCS',
        selectedBatchId: 'batch-1',
        selectedBatchNumber: 'BAT-20261215-001',
        selectedBatchAvailable: 5,
        totalEligibleAvailable: 18,
        eligibleBatches: [
          { id: 'batch-1', batchNumber: 'BAT-20261215-001', availableQuantity: 5, sellingPrice: 12000 },
          { id: 'batch-2', batchNumber: 'BAT-20261216-002', availableQuantity: 13, sellingPrice: 12500 },
        ],
        unitPrice: 12000,
        quantity: 2,
        discountPercentage: 5,
        discountAmount: 1200,
        lineTotal: 22800,
        configuredDiscountLevels: [5, 10],
        allowedDiscountLevels: [5],
        isExcessDiscount: false,
        enforceBatchStockCap: true,
      },
    ];

    renderWithQuery(
      <DocumentLineItemsTable
        mode="sales"
        title="Order Line Items"
        rows={rows}
        onAddProduct={vi.fn()}
        onSelectBatch={vi.fn()}
        onQuantityChange={onQuantityChange}
        onDiscountChange={vi.fn()}
        onRemoveLine={vi.fn()}
      />,
    );

    // No VAT or Tax header column
    expect(screen.queryByText(/VAT/i)).toBeNull();
    expect(screen.queryByText(/Tax \(0%\)/i)).toBeNull();

    // Product details & combined stock across all eligible batches displayed directly below
    expect(screen.getByText('Power Drill 800W')).toBeTruthy();
    expect(screen.getByText(/All batches stock:/i)).toBeTruthy();
    expect(screen.getByText('18 PCS')).toBeTruthy();

    // Selected batch stock badge clearly distinct from total stock
    expect(screen.getByText(/Batch avail:/i)).toBeTruthy();
    expect(screen.getByText('5 PCS')).toBeTruthy();

    // Quantity input strictly clamps entries exceeding selected batch stock (5)
    const qtyInput = screen.getByLabelText('Quantity for Power Drill 800W') as HTMLInputElement;
    expect(qtyInput.max).toBe('5');
    fireEvent.change(qtyInput, { target: { value: '12' } });
    expect(onQuantityChange).toHaveBeenCalledWith(0, 5);
  });

  it('renders Purchase Order mode with PO-specific fields and no sales-only batch stock fields', () => {
    const onAddEmptyLine = vi.fn();
    const rows: PurchaseDocumentLineRow[] = [
      {
        id: 'po-line-1',
        productId: 'prod-1',
        productCode: 'SKU-001',
        productName: 'Industrial Breaker',
        notes: 'Pack of 10',
        quantity: 4,
        unitPrice: '5000',
        discountType: 'PERCENTAGE',
        discountValue: 10,
        lineTotal: 18000,
        isMissingPrice: false,
      },
    ];

    renderWithQuery(
      <DocumentLineItemsTable
        mode="purchase"
        title="Line Items"
        rows={rows}
        onAddEmptyLine={onAddEmptyLine}
        onChooseProduct={vi.fn()}
        onUpdateLine={vi.fn()}
        onRemoveLine={vi.fn()}
      />,
    );

    expect(screen.getByText('Line Items (1)')).toBeTruthy();
    expect(screen.getByText(/Unit Price \(LKR\)/i)).toBeTruthy();
    expect(screen.getByText(/Line Total \(LKR\)/i)).toBeTruthy();
    expect(screen.queryByText(/All batches stock:/i)).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: /Add Product/i }));
    expect(onAddEmptyLine).toHaveBeenCalledTimes(1);
  });

  it('handles Alt+A, ignores bare keys while typing in inputs, respects enabled flag, and submits form on Ctrl+Enter', () => {
    const onAltA = vi.fn();
    const onBareK = vi.fn();
    const onFormSubmit = vi.fn();

    const { rerender } = render(
      <ShortcutHarness
        onAltA={onAltA}
        onBareK={onBareK}
        onFormSubmit={onFormSubmit}
        enabled={true}
      />,
    );

    const input = screen.getByLabelText('Text Input');

    // Bare key inside input must NOT trigger shortcut
    fireEvent.keyDown(input, { key: 'k' });
    expect(onBareK).not.toHaveBeenCalled();

    // Bare key outside input triggers shortcut
    fireEvent.keyDown(document.body, { key: 'k' });
    expect(onBareK).toHaveBeenCalledTimes(1);

    // Alt+A triggers even inside input (allowInInputs: true)
    fireEvent.keyDown(input, { key: 'a', altKey: true });
    expect(onAltA).toHaveBeenCalledTimes(1);

    // Ctrl+Enter submits the form
    fireEvent.keyDown(input, { key: 'Enter', ctrlKey: true });
    expect(onFormSubmit).toHaveBeenCalledTimes(1);

    // Disabled shortcuts (e.g., unauthorized role) must NOT fire
    rerender(
      <ShortcutHarness
        onAltA={onAltA}
        onBareK={onBareK}
        onFormSubmit={onFormSubmit}
        enabled={false}
      />,
    );
    fireEvent.keyDown(input, { key: 'a', altKey: true });
    expect(onAltA).toHaveBeenCalledTimes(1);
  });
});
