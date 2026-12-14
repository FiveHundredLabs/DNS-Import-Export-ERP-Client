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
