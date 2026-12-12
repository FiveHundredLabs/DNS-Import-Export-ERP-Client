import { describe, expect, it } from 'vitest';
import {
  EMPTY_DENOMINATIONS,
  LKR_DENOMINATIONS,
  computeDenominationTotals,
} from './CashDenominationCounter';

describe('CashDenominationCounter — 11 LKR Denominations', () => {
  it('defines exactly 11 LKR denominations (8 notes + 3 coins)', () => {
    expect(LKR_DENOMINATIONS).toHaveLength(11);
    expect(LKR_DENOMINATIONS.filter((d) => d.kind === 'NOTE')).toHaveLength(8);
    expect(LKR_DENOMINATIONS.filter((d) => d.kind === 'COIN')).toHaveLength(3);
  });

  it('computes notesTotal, coinsTotal, and grand totalAmount accurately', () => {
    const res = computeDenominationTotals({
      note5000: 2, // 10000
      note2000: 3, // 6000
      note1000: 5, // 5000
      note500: 4, // 2000
      note100: 15, // 1500
      note50: 6, // 300
      note20: 5, // 100
      note10: 5, // 50
      coin5: 6, // 30
      coin2: 8, // 16
      coin1: 4, // 4
    });
    expect(res.notesTotal).toBe(24950);
    expect(res.coinsTotal).toBe(50);
    expect(res.totalAmount).toBe(25000);
  });

  it('returns 0 for EMPTY_DENOMINATIONS', () => {
    const res = computeDenominationTotals(EMPTY_DENOMINATIONS);
    expect(res).toEqual({ notesTotal: 0, coinsTotal: 0, totalAmount: 0 });
  });
});
