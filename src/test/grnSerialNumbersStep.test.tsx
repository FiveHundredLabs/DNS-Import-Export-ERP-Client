import React, { useState } from 'react';
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent, within } from '@testing-library/react';
import {
  GRNSerialNumbersStep,
  type SerialIntakeLineItem,
  type SerialDuplicateStats,
} from '../features/inventory/components/GRNSerialNumbersStep';

function computeDuplicates(items: SerialIntakeLineItem[]): SerialDuplicateStats {
  const counts = new Map<string, number>();
  const intraDuplicates = new Set<string>();
  const dbDuplicates = new Set<string>();

  items.forEach((item) => {
    const goodQty = Math.max(0, Number(item.receivedQuantity || 0) - item.damagedQuantity);
    (item.serialNumbers || []).slice(0, goodQty).forEach((sn) => {
      const clean = (sn || '').trim();
      if (!clean) return;
      const upper = clean.toUpperCase();
      const prev = counts.get(upper) || 0;
      counts.set(upper, prev + 1);
      if (prev >= 1) intraDuplicates.add(upper);
    });
  });

  return {
    counts,
    intraDuplicates,
    dbDuplicates,
    hasAnyDuplicate: intraDuplicates.size > 0 || dbDuplicates.size > 0,
    totalDuplicates: intraDuplicates.size + dbDuplicates.size,
  };
}

function Harness({ initialItems }: { initialItems: SerialIntakeLineItem[] }) {
  const [items, setItems] = useState(initialItems);
  const [scanInputs, setScanInputs] = useState<Record<string, string>>({});
  const [bulkPasteOpen, setBulkPasteOpen] = useState<Record<string, boolean>>({});
  const [bulkPasteText, setBulkPasteText] = useState<Record<string, string>>({});

  const totalSerialsRequired = items.reduce(
    (sum, it) => sum + Math.max(0, Number(it.receivedQuantity || 0) - it.damagedQuantity),
    0,
  );
  const totalSerialsEntered = items.reduce((sum, it) => {
    const goodQty = Math.max(0, Number(it.receivedQuantity || 0) - it.damagedQuantity);
    return sum + (it.serialNumbers || []).slice(0, goodQty).filter((s) => s && s.trim()).length;
  }, 0);
  const dupStats = computeDuplicates(items);

  const handleUpdate = (tempId: string, index: number, value: string) => {
    setItems((prev) =>
      prev.map((it) => {
        if (it._tempId !== tempId) return it;
        const goodQty = Math.max(0, Number(it.receivedQuantity || 0) - it.damagedQuantity);
        const next = [...(it.serialNumbers || [])];
        while (next.length < goodQty) next.push('');
        next[index] = value;
        return { ...it, serialNumbers: next };
      }),
    );
  };

  const handleScanNext = (tempId: string) => {
    const val = (scanInputs[tempId] || '').trim();
    if (!val) return;
    const target = items.find((i) => i._tempId === tempId);
    if (!target) return;
    const goodQty = Math.max(0, Number(target.receivedQuantity || 0) - target.damagedQuantity);
    const serials = target.serialNumbers || [];
    let firstEmpty = -1;
    for (let i = 0; i < goodQty; i++) {
      if (!serials[i]?.trim()) {
        firstEmpty = i;
        break;
      }
    }
    if (firstEmpty === -1) return;
    handleUpdate(tempId, firstEmpty, val);
    setScanInputs((prev) => ({ ...prev, [tempId]: '' }));
  };

  const handleAutoFill = (tempId: string) => {
    setItems((prev) =>
      prev.map((it) => {
        if (it._tempId !== tempId) return it;
        const goodQty = Math.max(0, Number(it.receivedQuantity || 0) - it.damagedQuantity);
        return {
          ...it,
          serialNumbers: Array.from({ length: goodQty }, (_, i) => `AUTO-${tempId}-${i + 1}`),
        };
      }),
    );
  };

  const handleBulkApply = (tempId: string) => {
    const lines = (bulkPasteText[tempId] || '')
      .split(/[\n,]+/)
      .map((s) => s.trim())
      .filter(Boolean);
    setItems((prev) =>
      prev.map((it) => {
        if (it._tempId !== tempId) return it;
        const goodQty = Math.max(0, Number(it.receivedQuantity || 0) - it.damagedQuantity);
        const next = [...(it.serialNumbers || [])];
        while (next.length < goodQty) next.push('');
        for (let i = 0; i < goodQty && i < lines.length; i++) next[i] = lines[i];
        return { ...it, serialNumbers: next };
      }),
    );
    setBulkPasteOpen((prev) => ({ ...prev, [tempId]: false }));
    setBulkPasteText((prev) => ({ ...prev, [tempId]: '' }));
  };

  const handleClear = (tempId: string) => {
    setItems((prev) =>
      prev.map((it) => {
        if (it._tempId !== tempId) return it;
        const goodQty = Math.max(0, Number(it.receivedQuantity || 0) - it.damagedQuantity);
        return { ...it, serialNumbers: new Array(goodQty).fill('') };
      }),
    );
  };

  return (
    <GRNSerialNumbersStep
      visible={true}
      totalItemCount={items.length}
      serializedItems={items}
      totalSerialsRequired={totalSerialsRequired}
      totalSerialsEntered={totalSerialsEntered}
      isSerialStepComplete={
        totalSerialsEntered === totalSerialsRequired && !dupStats.hasAnyDuplicate
      }
      serialDuplicateStats={dupStats}
      submitting={false}
      scanInputs={scanInputs}
      bulkPasteOpen={bulkPasteOpen}
      bulkPasteText={bulkPasteText}
      onScanInputChange={(tempId, value) => setScanInputs((prev) => ({ ...prev, [tempId]: value }))}
      onScanNextSerial={handleScanNext}
      onToggleBulkPaste={(tempId, nextOpen) =>
        setBulkPasteOpen((prev) => ({
          ...prev,
          [tempId]: nextOpen !== undefined ? nextOpen : !prev[tempId],
        }))
      }
      onBulkPasteTextChange={(tempId, value) =>
        setBulkPasteText((prev) => ({ ...prev, [tempId]: value }))
      }
      onApplyBulkSerials={handleBulkApply}
      onAutoGenerateSerials={handleAutoFill}
      onClearSerials={handleClear}
      onUpdateItemSerial={handleUpdate}
      onProceedFromStep3={vi.fn()}
    />
  );
}

describe('GRN Step 3 (GRNSerialNumbersStep) high-volume UX redesign', () => {
  it('handles 100+ unit products compactly without rendering all 100 inputs at once, allows instant product switching, and shows Required/Recorded/Remaining counts', () => {
    const initialItems: SerialIntakeLineItem[] = [
      {
        _tempId: 'p1',
        productId: 'prod-1',
        productNameSnapshot: 'Power Grill',
        skuSnapshot: 'DNS-WEL-PG-000001',
        receivedQuantity: 100,
        damagedQuantity: 0,
        serialNumbers: [],
      },
      {
        _tempId: 'p2',
        productId: 'prod-2',
        productNameSnapshot: 'Solar Inverter 5kW',
        skuSnapshot: 'DNS-SOL-IN-000002',
        receivedQuantity: 25,
        damagedQuantity: 0,
        serialNumbers: [],
      },
    ];

    render(<Harness initialItems={initialItems} />);

    // Only 20 unit inputs rendered for a 100-unit product (paginated, not 100 stacked boxes)
    const unitGrid = screen.getByTestId('serial-units-grid');
    expect(within(unitGrid).getAllByRole('textbox')).toHaveLength(20);
    expect(screen.getByText(/Showing 1–20 of 100 units/i)).toBeInTheDocument();

    // Required / Recorded / Remaining clearly displayed
    expect(screen.getByText('Required')).toBeInTheDocument();
    expect(screen.getByText('Recorded')).toBeInTheDocument();
    expect(screen.getByText('Remaining')).toBeInTheDocument();
    expect(screen.getByText(/Next slot: Unit #1 of 100/i)).toBeInTheDocument();

    // Scan a serial for Power Grill via Rapid Scan Input
    const scanInput = screen.getByPlaceholderText(/Scan next serial barcode for Power Grill/i);
    fireEvent.change(scanInput, { target: { value: 'PG-SN-001' } });
    fireEvent.keyDown(scanInput, { key: 'Enter' });

    expect(screen.getByDisplayValue('PG-SN-001')).toBeInTheDocument();
    expect(screen.getByText(/Next slot: Unit #2 of 100/i)).toBeInTheDocument();

    // Switch immediately to Product 2 (Solar Inverter 5kW) without scrolling through 100 units
    const productTabs = screen.getAllByRole('tab', { name: /Solar Inverter 5kW/i });
    fireEvent.click(productTabs[0]);

    const p2ScanInput = screen.getByPlaceholderText(/Scan next serial barcode for Solar Inverter 5kW/i);
    expect(p2ScanInput).toBeInTheDocument();
    expect(screen.getByText(/Next slot: Unit #1 of 25/i)).toBeInTheDocument();

    // Auto-Fill completes all 25 units and exposes 1-click Next product jump back to Power Grill
    fireEvent.click(screen.getByRole('button', { name: /Auto-Fill/i }));
    expect(screen.getByText(/All 25 units recorded/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Next: Power Grill/i })).toBeInTheDocument();
  });

  it('preserves Bulk Paste, Clear, individual unit editing, search, and duplicate filtering', () => {
    const initialItems: SerialIntakeLineItem[] = [
      {
        _tempId: 'p1',
        productId: 'prod-1',
        productNameSnapshot: 'Chainsaw Pro',
        skuSnapshot: 'DNS-CHN-001',
        receivedQuantity: 10,
        damagedQuantity: 0,
        serialNumbers: [],
      },
    ];

    render(<Harness initialItems={initialItems} />);

    // Bulk Paste
    fireEvent.click(screen.getByRole('button', { name: /Bulk Paste/i }));
    const pasteBox = screen.getByPlaceholderText(/SN-10001/i);
    fireEvent.change(pasteBox, { target: { value: 'CS-001\nCS-002\nCS-003' } });
    fireEvent.click(screen.getByRole('button', { name: /Apply to 10 Units/i }));

    expect(screen.getByDisplayValue('CS-001')).toBeInTheDocument();
    expect(screen.getByDisplayValue('CS-003')).toBeInTheDocument();

    // Filter to Recorded (3)
    fireEvent.click(screen.getByRole('button', { name: /Recorded \(3\)/i }));
    const unitGrid = screen.getByTestId('serial-units-grid');
    expect(within(unitGrid).getAllByRole('textbox')).toHaveLength(3);

    // Create an intentional duplicate via inline edit on Unit #2 and verify Duplicates filter surfaces
    fireEvent.change(screen.getByLabelText('Unit #2 serial number'), {
      target: { value: 'CS-001' },
    });
    expect(screen.getByRole('button', { name: /Duplicates \(2\)/i })).toBeInTheDocument();

    // Clear resets all units cleanly
    fireEvent.click(screen.getByRole('button', { name: /^Clear$/i }));
    expect(screen.getByRole('button', { name: /Recorded \(0\)/i })).toBeInTheDocument();
  });
});
