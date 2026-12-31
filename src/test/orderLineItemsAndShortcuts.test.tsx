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

  it('renders mobile-friendly stacked cards without HTML table overflow on mobile viewports', () => {
    const originalMatchMedia = window.matchMedia;
    Object.defineProperty(window, 'matchMedia', {
      writable: true,
      configurable: true,
      value: vi.fn().mockImplementation((query: string) => ({
        matches: query === '(max-width: 1023px)',
        media: query,
        onchange: null,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
        addListener: vi.fn(),
        removeListener: vi.fn(),
        dispatchEvent: vi.fn(),
      })),
    });

    try {
      const onSelectBatch = vi.fn();
      const onQuantityChange = vi.fn();
      const onDiscountChange = vi.fn();
      const onRemoveLine = vi.fn();

      const rows: SalesDocumentLineRow[] = [
        {
          id: 'line-mobile-1',
          productName: 'Power Grill',
          sku: 'DNS-WEL-PG-000001',
          uomCode: 'PCS',
          selectedBatchId: 'batch-1',
          selectedBatchNumber: 'BAT-20261214-23C46',
          selectedBatchAvailable: 88,
          totalEligibleAvailable: 197,
          eligibleBatches: [
            { id: 'batch-1', batchNumber: 'BAT-20261214-23C46', availableQuantity: 88, sellingPrice: 12000 },
            { id: 'batch-2', batchNumber: 'BAT-20261215-99Z11', availableQuantity: 109, sellingPrice: 12500 },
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
          onSelectBatch={onSelectBatch}
          onQuantityChange={onQuantityChange}
          onDiscountChange={onDiscountChange}
          onRemoveLine={onRemoveLine}
        />,
      );

      // Mobile card container renders instead of a wide horizontal table
      expect(screen.getByTestId('line-items-mobile-cards')).toBeTruthy();
      expect(document.querySelector('table')).toBeNull();

      // Product details, batch info, both availability counts, pricing, and totals render cleanly once
      expect(screen.getByText('Power Grill')).toBeTruthy();
      expect(screen.getByText('DNS-WEL-PG-000001 · PCS')).toBeTruthy();
      expect(screen.getByText('Selected batch avail:')).toBeTruthy();
      expect(screen.getByText('88 PCS')).toBeTruthy();
      expect(screen.getByText('All batches stock:')).toBeTruthy();
      expect(screen.getByText('197 PCS')).toBeTruthy();
      expect(screen.getByText('(2 batches)')).toBeTruthy();
      expect(screen.getByText('LKR 12,000.00')).toBeTruthy();
      expect(screen.getByText('LKR 22,800.00')).toBeTruthy();

      // Interactive controls work cleanly without duplicate inputs
      fireEvent.change(screen.getByLabelText('Select batch for Power Grill'), {
        target: { value: 'batch-2' },
      });
      expect(onSelectBatch).toHaveBeenCalledWith(0, 'batch-2');

      const qtyInput = screen.getByLabelText('Quantity for Power Grill') as HTMLInputElement;
      expect(qtyInput.max).toBe('88');
      fireEvent.change(qtyInput, { target: { value: '120' } });
      expect(onQuantityChange).toHaveBeenCalledWith(0, 88);

      fireEvent.click(screen.getByRole('button', { name: '10%*' }));
      expect(onDiscountChange).toHaveBeenCalledWith(0, 10);

      fireEvent.click(screen.getByRole('button', { name: 'Remove Power Grill' }));
      expect(onRemoveLine).toHaveBeenCalledWith(0);
    } finally {
      Object.defineProperty(window, 'matchMedia', {
        writable: true,
        configurable: true,
        value: originalMatchMedia,
      });
    }
  });

  it('surfaces quantity errors, floor-price blocks, and Purchase Order fields cleanly in mobile card layout', () => {
    const originalMatchMedia = window.matchMedia;
    Object.defineProperty(window, 'matchMedia', {
      writable: true,
      configurable: true,
      value: vi.fn().mockImplementation((query: string) => ({
        matches: query === '(max-width: 1023px)',
        media: query,
        onchange: null,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
        addListener: vi.fn(),
        removeListener: vi.fn(),
        dispatchEvent: vi.fn(),
      })),
    });

    try {
      const salesRows: SalesDocumentLineRow[] = [
        {
          id: 'line-mobile-floor',
          productName: 'Industrial Relay',
          sku: 'REL-001',
          uomCode: 'PCS',
          selectedBatchId: 'batch-1',
          selectedBatchNumber: 'BAT-1',
          selectedBatchAvailable: 10,
          totalEligibleAvailable: 10,
          eligibleBatches: [
            { id: 'batch-1', batchNumber: 'BAT-1', availableQuantity: 10, sellingPrice: 1300 },
          ],
          unitPrice: 1300,
          quantity: '',
          quantityError: 'Quantity is required.',
          discountPercentage: 20,
          discountAmount: 0,
          lineTotal: 0,
          configuredDiscountLevels: [5, 10],
          allowedDiscountLevels: [5],
          isExcessDiscount: true,
          isBelowFloor: true,
          floorPrice: 1150,
          enforceBatchStockCap: true,
        },
      ];

      const { unmount } = renderWithQuery(
        <DocumentLineItemsTable
          mode="sales"
          title="Order Line Items"
          rows={salesRows}
          onAddProduct={vi.fn()}
          onSelectBatch={vi.fn()}
          onQuantityChange={vi.fn()}
          onDiscountChange={vi.fn()}
          onRemoveLine={vi.fn()}
        />,
      );

      expect(screen.getByTestId('line-items-mobile-cards')).toBeTruthy();
      expect(screen.getByText('Quantity is required.')).toBeTruthy();
      expect(screen.getByText('Blocked — Below Floor')).toBeTruthy();
      expect(screen.getByText(/Below Floor \(LKR 1,150\.00\)/i)).toBeTruthy();
      unmount();

      const poRows: PurchaseDocumentLineRow[] = [
        {
          id: 'po-mobile-1',
          productId: 'prod-1',
          productCode: 'SKU-001',
          productName: 'Industrial Breaker',
          notes: 'Urgent delivery',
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
          title="Product Lines"
          rows={poRows}
          onAddEmptyLine={vi.fn()}
          onChooseProduct={vi.fn()}
          onUpdateLine={vi.fn()}
          onRemoveLine={vi.fn()}
        />,
      );

      expect(screen.getByTestId('line-items-mobile-cards')).toBeTruthy();
      expect(document.querySelector('table')).toBeNull();
      expect(screen.getByLabelText('Quantity for Industrial Breaker')).toBeTruthy();
      expect(screen.getByText('LKR 18,000.00')).toBeTruthy();
    } finally {
      Object.defineProperty(window, 'matchMedia', {
        writable: true,
        configurable: true,
        value: originalMatchMedia,
      });
    }
  });
});
