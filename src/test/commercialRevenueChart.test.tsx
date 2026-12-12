import { cloneElement, type ReactElement } from 'react';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { CommercialRevenueChart } from '../features/dashboard/components/executive/CommercialRevenueChart';
import { formatCurrency } from '../utils/formatters';

// Supply measured dimensions in jsdom while rendering the real Recharts charts.
const dimensions = vi.hoisted(() => ({ width: 800 }));
vi.mock('recharts', async (importOriginal) => ({
  ...await importOriginal<typeof import('recharts')>(),
  ResponsiveContainer: ({ children }: { children: ReactElement }) =>
    cloneElement(children, { width: dimensions.width, height: 250 }),
}));

afterEach(cleanup);

const points = [
  { date: '2026-12-08', label: 'Dec 08', b2b: 3000, pos: 0, total: 3000, orders: 1, b2bOrders: 1, posOrders: 0 },
  { date: '2026-12-09', label: 'Dec 09', b2b: 17000, pos: 0, total: 17000, orders: 5, b2bOrders: 5, posOrders: 0 },
  { date: '2026-12-10', label: 'Dec 10', b2b: 0, pos: 0, total: 0, orders: 0, b2bOrders: 0, posOrders: 0 },
  { date: '2026-12-11', label: 'Dec 11', b2b: 0, pos: 22766, total: 22766, orders: 5, b2bOrders: 0, posOrders: 5 },
];
const revenue = {
  value: 42766, b2bValue: 20000, posValue: 22766,
  delta: { value: '0%', isPositive: true },
};

describe('Commercial revenue chart', () => {
  it.each([320, 768, 1280])('renders each channel with exact values at %spx chart width', (width) => {
    dimensions.width = width;
    const { container } = render(<CommercialRevenueChart points={points} revenue={revenue} />);
    expect(screen.getByText(formatCurrency(42766))).toBeInTheDocument();
    expect(screen.getByText('11 total')).toBeInTheDocument();
    expect(container.querySelectorAll('.recharts-line')).toHaveLength(0);
    expect(container.querySelectorAll('.recharts-bar')).toHaveLength(3);
    fireEvent.click(screen.getByRole('button', { name: 'View chart data' }));
    const table = screen.getByRole('table');
    expect(within(table).getAllByRole('row')).toHaveLength(5);
    expect(within(table).getByText(formatCurrency(17000))).toBeInTheDocument();
    expect(within(table).getByText(formatCurrency(22766))).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Showroom POS' }));
    expect(screen.getByRole('button', { name: 'Showroom POS' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByText('5 total')).toBeInTheDocument();
    expect(within(table).queryByRole('columnheader', { name: 'B2B revenue' })).not.toBeInTheDocument();
    expect(within(table).getByText(formatCurrency(22766))).toBeInTheDocument();
    expect(container.querySelectorAll('.recharts-bar')).toHaveLength(2);

    fireEvent.click(screen.getByRole('button', { name: 'B2B Field' }));
    expect(screen.getByText(formatCurrency(20000))).toBeInTheDocument();
    expect(screen.getByText('6 total')).toBeInTheDocument();
    expect(within(table).queryByRole('columnheader', { name: 'POS revenue' })).not.toBeInTheDocument();
    expect(within(table).getByText(formatCurrency(17000))).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Combined' }));
    expect(screen.getByText('11 total')).toBeInTheDocument();
    expect(container.querySelectorAll('.recharts-bar')).toHaveLength(3);
  });

  it('does not substitute combined counts when channel counts are missing', () => {
    render(<CommercialRevenueChart points={points.map(({ posOrders, ...point }) => point)} revenue={revenue} />);
    fireEvent.click(screen.getByRole('button', { name: 'Showroom POS' }));
    expect(screen.getByText('Count unavailable')).toBeInTheDocument();
    expect(screen.queryByText('11 total')).not.toBeInTheDocument();
  });

  it('handles an empty response without inventing points', () => {
    render(<CommercialRevenueChart points={[]} revenue={{ ...revenue, value: 0 }} />);
    expect(screen.getByRole('status')).toHaveTextContent('No chart data');
  });
});
