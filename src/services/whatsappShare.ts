import type { PublicDocumentType } from '../api/public-documents/public-documents.types';

const COMPANY_NAME = 'DNS Import & Export (Pvt) Ltd';

/**
 * Normalizes a phone/WhatsApp number into international digits-only format required by `https://wa.me/<digits>`.
 * Supports Sri Lankan local numbers (`0771234567`, `771234567`, `+94771234567`, `0094771234567`)
 * as well as international numbers with leading `+` or `00`.
 * Returns `null` if the input cannot form a valid international phone number.
 */
export function normalizeWhatsAppNumber(raw?: string | null): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed || !/^\+?[\d\s().-]+$/.test(trimmed)) return null;

  const hasExplicitPlus = trimmed.startsWith('+');
  let digits = trimmed.replace(/\D/g, '');
  if (!digits || /^0+$/.test(digits)) return null;

  if (trimmed.startsWith('00')) {
    digits = digits.slice(2);
  } else if (!hasExplicitPlus) {
    // Sri Lankan local 10-digit numbers starting with 0 (e.g. 0771234567, 0112345678)
    if (digits.length === 10 && digits.startsWith('0')) {
      digits = `94${digits.slice(1)}`;
    } else if (digits.length === 9 && /^[1-9]/.test(digits)) {
      // 9-digit Sri Lankan number without leading 0 (e.g. 771234567)
      digits = `94${digits}`;
    }
  }

  // ITU-T E.164 international phone numbers are 7..15 digits (Sri Lanka: 11 digits starting with 94)
  if (digits.length < 7 || digits.length > 15) {
    return null;
  }
  if (digits.startsWith('94') && digits.length !== 11) {
    return null;
  }

  return digits;
}

export function buildPublicDocumentUrl(publicPath: string): string {
  const origin =
    typeof window !== 'undefined' && window.location?.origin
      ? window.location.origin.replace(/\/+$/, '')
      : '';
  const cleanPath = publicPath.startsWith('/') ? publicPath : `/${publicPath}`;
  return `${origin}${cleanPath}`;
}

export function buildWhatsAppChatUrl(normalizedPhone: string, message: string): string {
  return `https://wa.me/${normalizedPhone}?text=${encodeURIComponent(message)}`;
}

/**
 * Opens a direct WhatsApp chat window using E.164/Sri Lankan phone normalization.
 * If the phone number is empty or invalid, returns `{ opened: false, normalizedPhone: null }`
 * without opening a broken `wa.me` link.
 */
export function openWhatsAppChat(
  rawPhone: string | null | undefined,
  message: string,
): { opened: boolean; normalizedPhone: string | null } {
  const normalized = normalizeWhatsAppNumber(rawPhone);
  if (!normalized) {
    return { opened: false, normalizedPhone: null };
  }
  const url = buildWhatsAppChatUrl(normalized, message);
  window.open(url, '_blank', 'noopener,noreferrer');
  return { opened: true, normalizedPhone: normalized };
}

function formatAmountLkr(amount: string | number): string {
  const num = Number(amount);
  const safe = Number.isFinite(num) ? num : 0;
  return `LKR ${new Intl.NumberFormat('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(safe)}`;
}

function formatReadableDate(iso?: string | null): string | null {
  if (!iso) return null;
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return null;
  return parsed.toLocaleDateString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export interface WhatsAppMessageContext {
  documentType: PublicDocumentType;
  recipientName: string;
  recipientCompanyName?: string | null;
  documentNumber: string;
  totalAmount: string | number;
  publicUrl: string;
  documentDate?: string | null;
  dueDate?: string | null;
  expectedDeliveryDate?: string | null;
  paymentMethod?: string | null;
}

/**
 * Generates concise, marketing-grade, document-specific WhatsApp messages
 * in the name of DNS Import & Export (Pvt) Ltd.
 */
export function buildWhatsAppDocumentMessage(ctx: WhatsAppMessageContext): string {
  const recipient = ctx.recipientName?.trim() || 'Valued Partner';
  const amount = formatAmountLkr(ctx.totalAmount);

  switch (ctx.documentType) {
    case 'SALES_INVOICE': {
      const due = formatReadableDate(ctx.dueDate);
      return [
        `Dear ${recipient},`,
        ``,
        `Thank you for choosing ${COMPANY_NAME}.`,
        ``,
        `Please find your invoice details below:`,
        ``,
        `*Invoice No:* ${ctx.documentNumber}`,
        `*Total Amount:* ${amount}`,
        ...(due ? [`*Due Date:* ${due}`] : []),
        ``,
        `You can view and download your invoice using the link below:`,
        ``,
        ctx.publicUrl,
        ``,
        `We appreciate your business and look forward to serving you again.`,
        ``,
        `Best regards,`,
        COMPANY_NAME,
      ].join('\n');
    }

    case 'PROFORMA_INVOICE': {
      const delivery = formatReadableDate(ctx.expectedDeliveryDate);
      return [
        `Dear ${recipient},`,
        ``,
        `Thank you for your interest in ${COMPANY_NAME}.`,
        ``,
        `Please find your Proforma Invoice details below for your review and confirmation:`,
        ``,
        `*Proforma Ref:* ${ctx.documentNumber}`,
        `*Estimated Total:* ${amount}`,
        ...(delivery ? [`*Requested Delivery:* ${delivery}`] : []),
        ``,
        `You can view and download your Proforma Invoice using the link below:`,
        ``,
        ctx.publicUrl,
        ``,
        `Please let us know if you have any questions or would like to proceed.`,
        ``,
        `Best regards,`,
        COMPANY_NAME,
      ].join('\n');
    }

    case 'PURCHASE_ORDER': {
      const expected = formatReadableDate(ctx.expectedDeliveryDate);
      return [
        `Dear ${recipient},`,
        ``,
        `Please find our approved Purchase Order from ${COMPANY_NAME} below:`,
        ``,
        `*Purchase Order No:* ${ctx.documentNumber}`,
        `*Order Total:* ${amount}`,
        ...(expected ? [`*Expected Delivery:* ${expected}`] : []),
        ``,
        `You can view and download the official Purchase Order using the link below:`,
        ``,
        ctx.publicUrl,
        ``,
        `Kindly confirm receipt and share the expected dispatch schedule at your earliest convenience.`,
        ``,
        `Best regards,`,
        COMPANY_NAME,
      ].join('\n');
    }

    case 'PAYMENT_RECEIPT': {
      const paidDate = formatReadableDate(ctx.documentDate);
      const method = ctx.paymentMethod
        ? ctx.paymentMethod
            .split(',')
            .map((m) => m.trim().replace(/_/g, ' '))
            .join(', ')
        : null;
      return [
        `Dear ${recipient},`,
        ``,
        `Thank you for your payment to ${COMPANY_NAME}.`,
        ``,
        `We are pleased to confirm receipt of your payment with the details below:`,
        ``,
        `*Receipt No:* ${ctx.documentNumber}`,
        `*Amount Received:* ${amount}`,
        ...(paidDate ? [`*Date:* ${paidDate}`] : []),
        ...(method ? [`*Payment Method:* ${method}`] : []),
        ``,
        `You can view and download your official payment receipt using the link below:`,
        ``,
        ctx.publicUrl,
        ``,
        `We truly value your continued partnership.`,
        ``,
        `Best regards,`,
        COMPANY_NAME,
      ].join('\n');
    }

    case 'QUOTATION': {
      const validUntil = formatReadableDate(ctx.dueDate);
      return [
        `Dear ${recipient},`,
        ``,
        `Thank you for your inquiry with ${COMPANY_NAME}.`,
        ``,
        `Please find our official quotation details below:`,
        ``,
        `*Quotation No:* ${ctx.documentNumber}`,
        `*Estimated Total:* ${amount}`,
        ...(validUntil ? [`*Valid Until:* ${validUntil}`] : []),
        ``,
        `You can view and download your quotation using the link below:`,
        ``,
        ctx.publicUrl,
        ``,
        `Please let us know if you have any questions or would like to confirm your order.`,
        ``,
        `Best regards,`,
        COMPANY_NAME,
      ].join('\n');
    }

    case 'CUSTOMER_STATEMENT': {
      const asOf = formatReadableDate(ctx.documentDate);
      return [
        `Dear ${recipient},`,
        ``,
        `Please find your current account statement from ${COMPANY_NAME}:`,
        ``,
        `*Statement Ref:* ${ctx.documentNumber}`,
        `*Total Outstanding:* ${amount}`,
        ...(asOf ? [`*As Of:* ${asOf}`] : []),
        ``,
        `You can view and download your full open-invoice statement using the link below:`,
        ``,
        ctx.publicUrl,
        ``,
        `We appreciate your continued partnership and prompt settlement.`,
        ``,
        `Best regards,`,
        COMPANY_NAME,
      ].join('\n');
    }
  }
}
