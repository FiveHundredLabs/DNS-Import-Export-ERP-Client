import { describe, expect, it, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { ProductSelector } from '../ProductSelector';

const mockProducts = [
  {
    id: 'p1',
    name: 'Power Grill',
    sku: 'DNS-WEL-PG-000001',
    barcode: 'BC-1',
    stockOnHand: 10,
    damagedStock: 0,
    uomCode: 'PCS',
    pricing: { currentSellingPrice: 5200, maxDiscountPercentage: 8 },
  },
  {
    id: 'p2',
    name: 'power bbbbbb',
    sku: 'DNS-WEL-PB-000001',
    barcode: 'BC-2',
    stockOnHand: 5,
    damagedStock: 0,
    uomCode: 'PCS',
    pricing: { currentSellingPrice: 20000, maxDiscountPercentage: 10 },
  },
  {
    id: 'p3',
    name: 'power guinder',
    sku: 'DNS-WEL-PG-000002',
    barcode: 'BC-3',
    stockOnHand: 8,
    damagedStock: 0,
    uomCode: 'PCS',
    pricing: { currentSellingPrice: 10000, maxDiscountPercentage: 10 },
  },
];

vi.mock('../../../api/products/products.hooks', () => ({
  useProducts: () => ({
    data: { data: mockProducts, meta: { total: 3, totalPages: 1 } },
    isLoading: false,
    isFetching: false,
  }),
}));

describe('ProductSelector keyboard navigation & highlight', () => {
  it('highlights the active item with light grey background on ArrowDown/ArrowUp and selects on Enter', () => {
    const onSelect = vi.fn();
    render(<ProductSelector onSelect={onSelect} />);

    const input = screen.getByRole('combobox');
    fireEvent.focus(input);

    const options = screen.getAllByRole('option');
    expect(options).toHaveLength(3);

    // First option is highlighted by default when opened
    expect(options[0].className).toContain('bg-slate-100');
    expect(options[1].className).not.toContain('bg-slate-100 ring-1');

    // ArrowDown moves highlight to second option
    fireEvent.keyDown(input, { key: 'ArrowDown' });
    expect(options[1].className).toContain('bg-slate-100');
    expect(options[0].className).not.toContain('bg-slate-100 ring-1');

    // ArrowUp moves highlight back to first option
    fireEvent.keyDown(input, { key: 'ArrowUp' });
    expect(options[0].className).toContain('bg-slate-100');

    // Move to second option and press Enter to select it
    fireEvent.keyDown(input, { key: 'ArrowDown' });
    fireEvent.keyDown(input, { key: 'Enter' });

    expect(onSelect).toHaveBeenCalledTimes(1);
    expect(onSelect.mock.calls[0][0].id).toBe('p2');
  });
});
