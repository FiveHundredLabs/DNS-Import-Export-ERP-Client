const ALLOWED_INTERNATIONAL_PHONE_CHARS = /^\+?[\d\s().-]+$/;

export const INTERNATIONAL_PHONE_ERROR_MESSAGE =
  'Enter a valid international phone number (7 to 15 digits, e.g., +94 77 123 4567 or +44 20 7946 0958).';

/**
 * Validates both local and international phone numbers (ITU-T E.164 compatible).
 * Accepts optional leading `+`, digits, spaces, hyphens, parentheses, and dots,
 * with 7 to 15 numeric digits total (not all zeros).
 */
export function isValidInternationalPhone(raw: string): boolean {
  const trimmed = raw.trim();
  if (!trimmed || !ALLOWED_INTERNATIONAL_PHONE_CHARS.test(trimmed)) {
    return false;
  }

  const digits = trimmed.replace(/\D/g, '');
  if (digits.length < 7 || digits.length > 15) {
    return false;
  }
  if (/^0+$/.test(digits)) {
    return false;
  }

  return true;
}
