import { useState } from 'react';
import { Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { publicDocumentsApi } from '../../api/public-documents/public-documents.api';
import type {
  CreatePublicShareResponse,
  PublicDocumentType,
} from '../../api/public-documents/public-documents.types';
import { extractErrorMessage } from '../../api/client';
import {
  buildPublicDocumentUrl,
  buildWhatsAppChatUrl,
  buildWhatsAppDocumentMessage,
  normalizeWhatsAppNumber,
} from '../../services/whatsappShare';
import { Button } from '../ui/button';
import { cn } from '../../utils/cn';

/** Official WhatsApp emblem vector icon */
export function WhatsAppIcon({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 32 32"
      fill="currentColor"
      aria-hidden="true"
      className={cn('h-4 w-4 shrink-0', className)}
    >
      <path d="M16.01 3.2c-7.06 0-12.8 5.74-12.8 12.8 0 2.26.59 4.46 1.71 6.4L3.1 28.9l6.67-1.75a12.76 12.76 0 0 0 6.24 1.62h.01c7.05 0 12.79-5.74 12.79-12.79 0-3.42-1.33-6.63-3.75-9.04a12.7 12.7 0 0 0-9.05-3.74Zm0 23.4h-.01a10.6 10.6 0 0 1-5.4-1.48l-.39-.23-3.96 1.04 1.06-3.86-.25-.4a10.58 10.58 0 0 1-1.63-5.67c0-5.85 4.76-10.61 10.61-10.61 2.83 0 5.49 1.1 7.49 3.11a10.52 10.52 0 0 1 3.1 7.51c0 5.85-4.76 10.59-10.62 10.59Zm5.82-7.95c-.32-.16-1.88-.93-2.18-1.03-.29-.11-.5-.16-.72.16-.21.32-.82 1.03-1.01 1.24-.19.21-.37.24-.69.08-.32-.16-1.35-.5-2.57-1.59-.95-.85-1.59-1.9-1.78-2.22-.19-.32-.02-.49.14-.65.14-.14.32-.37.48-.56.16-.19.21-.32.32-.53.11-.21.05-.4-.03-.56-.08-.16-.72-1.73-.98-2.37-.26-.62-.52-.54-.72-.55h-.61c-.21 0-.56.08-.85.4-.29.32-1.12 1.09-1.12 2.66s1.14 3.09 1.3 3.3c.16.21 2.25 3.43 5.45 4.81.76.33 1.36.53 1.82.67.76.24 1.46.21 2.01.13.61-.09 1.88-.77 2.15-1.51.27-.75.27-1.39.19-1.52-.08-.13-.29-.21-.61-.37Z" />
    </svg>
  );
}

export interface SendWhatsAppButtonProps {
  documentType: PublicDocumentType;
  documentId: string;
  /** Optional fallback recipient name for pre-composed message greetings */
  fallbackRecipientName?: string;
  /** Optional custom button label (defaults to "Send WhatsApp") */
  label?: string;
  /** Render as a compact icon-only trigger (e.g. inside table rows or mobile cards) */
  iconOnly?: boolean;
  /** Prevent click events from bubbling to parent clickable rows/cards */
  stopPropagation?: boolean;
  /** Optional tooltip / accessible label */
  title?: string;
  /** Optional custom message formatter that receives the generated share metadata & public URL */
  customMessageBuilder?: (share: CreatePublicShareResponse, publicUrl: string) => string;
  size?: 'default' | 'sm' | 'lg' | 'icon-sm';
  disabled?: boolean;
  className?: string;
  fullWidth?: boolean;
  onShared?: (share: CreatePublicShareResponse) => void;
}

function getMissingWhatsAppMessage(documentType: PublicDocumentType): string {
  return documentType === 'PURCHASE_ORDER'
    ? "The supplier's WhatsApp number has not been added."
    : "The customer's WhatsApp number has not been added.";
}

function getInvalidWhatsAppMessage(documentType: PublicDocumentType): string {
  return documentType === 'PURCHASE_ORDER'
    ? "The supplier's saved WhatsApp number is invalid. Please update it in Supplier Management."
    : "The customer's saved WhatsApp number is invalid. Please update it in Customer Master.";
}

export function SendWhatsAppButton({
  documentType,
  documentId,
  fallbackRecipientName,
  label = 'Send WhatsApp',
  iconOnly = false,
  stopPropagation = false,
  title,
  customMessageBuilder,
  size = 'default',
  disabled = false,
  className,
  fullWidth = false,
  onShared,
}: SendWhatsAppButtonProps) {
  const [loading, setLoading] = useState(false);

  const handleClick = async () => {
    if (disabled || loading || !documentId) return;
    setLoading(true);
    try {
      const share = await publicDocumentsApi.createShare({
        documentType,
        documentId,
      });

      const rawWhatsappNumber = share.recipientPhone?.trim() || '';
      if (!rawWhatsappNumber) {
        toast.error(getMissingWhatsAppMessage(documentType));
        return;
      }

      const normalized = normalizeWhatsAppNumber(rawWhatsappNumber);
      if (!normalized) {
        toast.error(getInvalidWhatsAppMessage(documentType));
        return;
      }

      const publicUrl = buildPublicDocumentUrl(share.publicPath);
      const message = customMessageBuilder
        ? customMessageBuilder(share, publicUrl)
        : buildWhatsAppDocumentMessage({
            documentType: share.documentType,
            recipientName: share.recipientName || fallbackRecipientName || 'Valued Partner',
            recipientCompanyName: share.recipientCompanyName,
            documentNumber: share.documentNumber,
            totalAmount: share.totalAmount,
            publicUrl,
            documentDate: share.documentDate,
            dueDate: share.dueDate,
            expectedDeliveryDate: share.expectedDeliveryDate,
            paymentMethod: share.paymentMethod,
          });

      const url = buildWhatsAppChatUrl(normalized, message);
      window.open(url, '_blank', 'noopener,noreferrer');
      toast.success(`WhatsApp opened for ${share.recipientName}. Review and press Send.`);
      onShared?.(share);
    } catch (error) {
      toast.error(extractErrorMessage(error, 'Unable to prepare WhatsApp share link.'));
    } finally {
      setLoading(false);
    }
  };

  return (
    <Button
      type="button"
      size={size}
      disabled={disabled || loading}
      title={title || (iconOnly ? label : undefined)}
      aria-label={title || label}
      onClick={(e) => {
        if (stopPropagation) e.stopPropagation();
        void handleClick();
      }}
      className={cn(
        'inline-flex items-center justify-center gap-2 rounded-lg bg-[#25D366] text-white font-semibold shadow-xs transition-all hover:bg-[#1EBE5D] active:bg-[#19A751] focus-visible:ring-2 focus-visible:ring-[#25D366]/40 disabled:opacity-60 cursor-pointer whitespace-nowrap',
        fullWidth && 'w-full',
        className,
      )}
    >
      {loading ? (
        <Loader2 className="h-4 w-4 animate-spin shrink-0" />
      ) : (
        <WhatsAppIcon className="h-4 w-4" />
      )}
      {!iconOnly && <span>{loading ? 'Preparing…' : label}</span>}
    </Button>
  );
}
