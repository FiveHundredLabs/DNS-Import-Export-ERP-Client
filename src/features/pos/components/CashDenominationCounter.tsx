import { RotateCcw } from 'lucide-react';
import { Button } from '../../../components/ui/button';
import { Input } from '../../../components/ui/input';
import { formatCurrency } from '../../../utils/formatters';
import type { CashDenominationInput } from '../../../api/pos/pos.types';

export const EMPTY_DENOMINATIONS: CashDenominationInput = {
  note5000: 0,
  note2000: 0,
  note1000: 0,
  note500: 0,
  note100: 0,
  note50: 0,
  note20: 0,
  note10: 0,
  coin5: 0,
  coin2: 0,
  coin1: 0,
};

export const LKR_DENOMINATIONS: ReadonlyArray<{
  key: keyof CashDenominationInput;
  label: string;
  faceValue: number;
  kind: 'NOTE' | 'COIN';
}> = [
  { key: 'note5000', label: 'Rs. 5,000', faceValue: 5000, kind: 'NOTE' },
  { key: 'note2000', label: 'Rs. 2,000', faceValue: 2000, kind: 'NOTE' },
  { key: 'note1000', label: 'Rs. 1,000', faceValue: 1000, kind: 'NOTE' },
  { key: 'note500', label: 'Rs. 500', faceValue: 500, kind: 'NOTE' },
  { key: 'note100', label: 'Rs. 100', faceValue: 100, kind: 'NOTE' },
  { key: 'note50', label: 'Rs. 50', faceValue: 50, kind: 'NOTE' },
  { key: 'note20', label: 'Rs. 20', faceValue: 20, kind: 'NOTE' },
  { key: 'note10', label: 'Rs. 10', faceValue: 10, kind: 'NOTE' },
  { key: 'coin5', label: 'Rs. 5 Coin', faceValue: 5, kind: 'COIN' },
  { key: 'coin2', label: 'Rs. 2 Coin', faceValue: 2, kind: 'COIN' },
  { key: 'coin1', label: 'Rs. 1 Coin', faceValue: 1, kind: 'COIN' },
];

export function computeDenominationTotals(counts: CashDenominationInput) {
  let notesTotal = 0;
  let coinsTotal = 0;
  for (const item of LKR_DENOMINATIONS) {
    const qty = Math.max(0, Math.floor(Number(counts[item.key]) || 0));
    const sub = qty * item.faceValue;
    if (item.kind === 'NOTE') notesTotal += sub;
    else coinsTotal += sub;
  }
  return {
    notesTotal,
    coinsTotal,
    totalAmount: notesTotal + coinsTotal,
  };
}

interface CashDenominationCounterProps {
  value: CashDenominationInput;
  onChange: (next: CashDenominationInput) => void;
  expectedAmount?: number | null;
  disabled?: boolean;
}

export function CashDenominationCounter({
  value,
  onChange,
  expectedAmount,
  disabled = false,
}: CashDenominationCounterProps) {
  const { notesTotal, coinsTotal, totalAmount } = computeDenominationTotals(value);
  const notes = LKR_DENOMINATIONS.filter((d) => d.kind === 'NOTE');
  const coins = LKR_DENOMINATIONS.filter((d) => d.kind === 'COIN');

  const handleQtyChange = (key: keyof CashDenominationInput, raw: string) => {
    const parsed = raw === '' ? 0 : Math.max(0, Math.min(100_000, Math.floor(Number(raw) || 0)));
    onChange({ ...value, [key]: parsed });
  };

  const variance =
    expectedAmount !== undefined && expectedAmount !== null
      ? totalAmount - expectedAmount
      : null;

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
          LKR Cash Denomination Count (11 Denominations)
        </span>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          disabled={disabled}
          onClick={() => onChange({ ...EMPTY_DENOMINATIONS })}
          className="h-7 px-2 text-xs text-slate-600"
        >
          <RotateCcw className="mr-1 h-3.5 w-3.5" />
          Clear All
        </Button>
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {/* Notes Column */}
        <div className="rounded-lg border border-slate-200 bg-slate-50/60 p-3">
          <div className="mb-2 flex items-center justify-between text-xs font-semibold text-slate-700">
            <span>Currency Notes</span>
            <span className="text-emerald-700">{formatCurrency(notesTotal)}</span>
          </div>
          <div className="space-y-2">
            {notes.map((item) => {
              const qty = value[item.key] || 0;
              const sub = qty * item.faceValue;
              return (
                <div key={item.key} className="grid grid-cols-12 items-center gap-2 text-sm">
                  <span className="col-span-4 font-medium text-slate-700">{item.label}</span>
                  <div className="col-span-4">
                    <Input
                      type="number"
                      min={0}
                      max={100000}
                      step={1}
                      disabled={disabled}
                      value={qty === 0 ? '' : qty}
                      placeholder="0"
                      onChange={(e) => handleQtyChange(item.key, e.target.value)}
                      className="h-8 bg-white text-right font-mono text-sm"
                    />
                  </div>
                  <span className="col-span-4 text-right font-mono text-xs text-slate-600">
                    {formatCurrency(sub)}
                  </span>
                </div>
              );
            })}
          </div>
        </div>

        {/* Coins & Summary Column */}
        <div className="flex flex-col justify-between gap-3">
          <div className="rounded-lg border border-slate-200 bg-slate-50/60 p-3">
            <div className="mb-2 flex items-center justify-between text-xs font-semibold text-slate-700">
              <span>Coins</span>
              <span className="text-emerald-700">{formatCurrency(coinsTotal)}</span>
            </div>
            <div className="space-y-2">
              {coins.map((item) => {
                const qty = value[item.key] || 0;
                const sub = qty * item.faceValue;
                return (
                  <div key={item.key} className="grid grid-cols-12 items-center gap-2 text-sm">
                    <span className="col-span-4 font-medium text-slate-700">{item.label}</span>
                    <div className="col-span-4">
                      <Input
                        type="number"
                        min={0}
                        max={100000}
                        step={1}
                        disabled={disabled}
                        value={qty === 0 ? '' : qty}
                        placeholder="0"
                        onChange={(e) => handleQtyChange(item.key, e.target.value)}
                        className="h-8 bg-white text-right font-mono text-sm"
                      />
                    </div>
                    <span className="col-span-4 text-right font-mono text-xs text-slate-600">
                      {formatCurrency(sub)}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="rounded-lg border border-slate-200 bg-white p-3 space-y-1.5">
            <div className="flex justify-between text-xs text-slate-600">
              <span>Total Notes</span>
              <span className="font-mono font-medium">{formatCurrency(notesTotal)}</span>
            </div>
            <div className="flex justify-between text-xs text-slate-600">
              <span>Total Coins</span>
              <span className="font-mono font-medium">{formatCurrency(coinsTotal)}</span>
            </div>
            <div className="border-t border-slate-200 pt-1.5 flex justify-between text-sm font-bold text-slate-900">
              <span>Grand Total</span>
              <span className="font-mono text-emerald-700">{formatCurrency(totalAmount)}</span>
            </div>

            {variance !== null && (
              <div className="mt-2 border-t border-slate-200 pt-2 space-y-1">
                <div className="flex justify-between text-xs text-slate-600">
                  <span>Expected Drawer Cash</span>
                  <span className="font-mono font-medium">{formatCurrency(expectedAmount!)}</span>
                </div>
                <div className="flex justify-between text-xs font-semibold">
                  <span>Variance</span>
                  <span
                    className={
                      variance === 0
                        ? 'text-emerald-700'
                        : variance > 0
                          ? 'text-blue-700'
                          : 'text-rose-700'
                    }
                  >
                    {variance === 0
                      ? 'Balanced (LKR 0.00)'
                      : `${variance > 0 ? 'Surplus +' : 'Shortage -'}${formatCurrency(Math.abs(variance))}`}
                  </span>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
