/**
 * GRN notes are also used by the costing workflow to persist structured cost
 * inputs. A customer/warehouse-facing receipt should only show human remarks,
 * never those internal costing fields.
 */
export function getGrnReceivingRemarks(notes?: string | null): string | undefined {
  const value = notes?.trim();
  if (!value) return undefined;

  try {
    const parsed: unknown = JSON.parse(value);
    if (typeof parsed === 'string') return parsed.trim() || undefined;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return undefined;

    const remarks = (parsed as { remarks?: unknown }).remarks;
    return typeof remarks === 'string' ? remarks.trim() || undefined : undefined;
  } catch {
    return value;
  }
}

export interface GrnCostingExpense {
  name: string;
  amount: number;
}

/** Reads the existing costing snapshot from GRN notes without changing its source data. */
export function getGrnCostingExpenses(
  notes?: string | null,
  costing?: { freightCharges?: string | number | null; otherLandingCosts?: string | number | null } | null,
): GrnCostingExpense[] {
  const asAmount = (value: unknown): number => {
    const amount = typeof value === 'number' || typeof value === 'string' ? Number(value) : 0;
    return Number.isFinite(amount) && amount > 0 ? amount : 0;
  };

  let breakdown: Record<string, unknown> | undefined;
  if (notes?.trim()) {
    try {
      const parsed: unknown = JSON.parse(notes);
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        const value = (parsed as { expensesBreakdown?: unknown }).expensesBreakdown;
        if (value && typeof value === 'object' && !Array.isArray(value)) {
          breakdown = value as Record<string, unknown>;
        }
      }
    } catch {
      // Legacy plain-text receiving notes have no structured expense breakdown.
    }
  }

  if (breakdown) {
    const expenses: GrnCostingExpense[] = [];
    const add = (name: string, value: unknown) => {
      const amount = asAmount(value);
      if (amount > 0) expenses.push({ name, amount });
    };

    add('Freight / Shipping', breakdown.freightAmount);
    add('Port & Duty', breakdown.portDutyAmount);
    add('Local Transport', breakdown.localTransportAmount);

    const customExpenses = Array.isArray(breakdown.customExpenses) ? breakdown.customExpenses : [];
    if (customExpenses.length > 0) {
      customExpenses.forEach((entry) => {
        if (!entry || typeof entry !== 'object') return;
        const expense = entry as { category?: unknown; description?: unknown; amount?: unknown };
        const category = typeof expense.category === 'string' ? expense.category.trim() : '';
        const description = typeof expense.description === 'string' ? expense.description.trim() : '';
        const name = category && description ? `${category} — ${description}` : description || category || 'Other expense';
        add(name, expense.amount);
      });
    } else {
      add('Other charges', breakdown.otherChargesAmount);
    }

    return expenses;
  }

  // Older GRNs may have persisted only aggregate costing fields. Preserve accuracy
  // while making clear that the original expense names were not stored.
  const freight = asAmount(costing?.freightCharges);
  const other = asAmount(costing?.otherLandingCosts);
  return [
    ...(freight ? [{ name: 'Freight / Shipping', amount: freight }] : []),
    ...(other ? [{ name: 'Other landed costs (legacy aggregate)', amount: other }] : []),
  ];
}
