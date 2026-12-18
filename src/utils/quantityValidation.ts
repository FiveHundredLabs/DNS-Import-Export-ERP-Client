export type QuantityInputValue = number | '';

export const QUANTITY_REQUIRED_MESSAGE = 'Quantity is required.';
export const QUANTITY_INVALID_MESSAGE = 'Quantity must be a whole number greater than 0.';

/**
 * Parse raw string input from a quantity field without auto-populating 0 or 1.
 * Empty or whitespace-only values stay `''`.
 */
export function parseQuantityInput(rawValue: string): QuantityInputValue {
  const trimmed = rawValue.trim();
  if (trimmed === '') {
    return '';
  }
  const parsed = Number(trimmed);
  if (!Number.isFinite(parsed)) {
    return '';
  }
  return parsed;
}

/**
 * Validate a line-item quantity value.
 * Rejects empty values, zero, negative numbers, decimals, and non-finite numbers.
 */
export function validateLineQuantity(value: QuantityInputValue | null | undefined): string | null {
  if (value === '' || value === null || value === undefined) {
    return QUANTITY_REQUIRED_MESSAGE;
  }
  if (typeof value !== 'number' || !Number.isFinite(value) || !Number.isInteger(value) || value <= 0) {
    return QUANTITY_INVALID_MESSAGE;
  }
  return null;
}

/**
 * Returns the inline error message to display for a quantity field:
 * - Immediately flags invalid non-empty entries (e.g. 0, negative, decimal).
 * - Shows "Quantity is required." when empty once the user attempts to continue/save/submit.
 */
export function getVisibleQuantityError(
  value: QuantityInputValue | null | undefined,
  showRequiredError: boolean,
): string | null {
  if (value === '' || value === null || value === undefined) {
    return showRequiredError ? QUANTITY_REQUIRED_MESSAGE : null;
  }
  return validateLineQuantity(value);
}

/**
 * Safe numeric quantity strictly for preview/display calculations (totals, subtotals, summaries).
 * Returns 0 when empty or invalid so financial previews never display NaN.
 */
export function toSafeCalculationQuantity(value: QuantityInputValue | null | undefined): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0) {
    return 0;
  }
  return Math.floor(value);
}
