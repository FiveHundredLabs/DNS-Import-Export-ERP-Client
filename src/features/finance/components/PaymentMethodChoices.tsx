import { Banknote, CreditCard, Landmark } from 'lucide-react';
import { cn } from '../../../utils/cn';

type PaymentMethod = 'CASH' | 'BANK_TRANSFER' | 'CHEQUE';

const methods = [
  { value: 'CASH', label: 'Cash', icon: Banknote, color: 'emerald' },
  { value: 'BANK_TRANSFER', label: 'Bank transfer', icon: Landmark, color: 'blue' },
  { value: 'CHEQUE', label: 'Cheque', icon: CreditCard, color: 'amber' },
] as const;

export function PaymentMethodChoices({ value, onChange }: {
  value: PaymentMethod;
  onChange: (method: PaymentMethod) => void;
}) {
  return (
    <fieldset className="min-w-0">
      <legend className="mb-2 text-sm font-semibold text-slate-800">Payment method</legend>
      <div className="finance-methods">
        {methods.map(({ value: method, label, icon: Icon, color }) => (
          <label key={method} className={cn('finance-method', `finance-method-${color}`)}>
            <input className="sr-only" type="radio" name="finance-payment-method" value={method}
              checked={method === value} onChange={() => onChange(method)} />
            <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{label}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}
