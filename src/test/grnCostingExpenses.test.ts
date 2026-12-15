import { describe, expect, it } from 'vitest';
import { getGrnCostingExpenses } from '../features/inventory/utils/grnDocumentNotes';

describe('GRN costing expenses', () => {
  it('returns each entered cost by its saved name and amount without repeating the custom total', () => {
    const notes = JSON.stringify({
      remarks: 'Received in good condition',
      expensesBreakdown: {
        freightAmount: 1200,
        portDutyAmount: 500,
        localTransportAmount: 250,
        otherChargesAmount: 750,
        customExpenses: [
          { category: 'Customs Brokerage', description: 'Port agent fee', amount: 500 },
          { category: 'Cargo Insurance', description: '', amount: 250 },
        ],
      },
    });

    expect(getGrnCostingExpenses(notes)).toEqual([
      { name: 'Freight / Shipping', amount: 1200 },
      { name: 'Port & Duty', amount: 500 },
      { name: 'Local Transport', amount: 250 },
      { name: 'Customs Brokerage — Port agent fee', amount: 500 },
      { name: 'Cargo Insurance', amount: 250 },
    ]);
  });

  it('keeps a legacy aggregate clearly identified when individual expense names were not stored', () => {
    expect(getGrnCostingExpenses('Receiving note', { freightCharges: '100', otherLandingCosts: '350' })).toEqual([
      { name: 'Freight / Shipping', amount: 100 },
      { name: 'Other landed costs (legacy aggregate)', amount: 350 },
    ]);
  });

  it('ignores empty, invalid, and zero amount lines', () => {
    const notes = JSON.stringify({ expensesBreakdown: {
      freightAmount: 0,
      customExpenses: [
        { category: 'No charge', amount: 0 },
        { category: 'Invalid', amount: 'not-a-number' },
      ],
    } });
    expect(getGrnCostingExpenses(notes)).toEqual([]);
  });
});
