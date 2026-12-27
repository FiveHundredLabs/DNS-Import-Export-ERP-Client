import { useState } from 'react';
import { AlertCircle, Check, Copy, ExternalLink, Loader2, Phone } from 'lucide-react';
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
import { Input } from '../ui/input';
import {
  Dialog,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '../ui/dialog';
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
  /** Optional fallback phone number if already available in the current view */
  fallbackPhone?: string | null;
  /** Optional fallback recipient name for error dialogs */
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

interface PendingShareState {
  share: CreatePublicShareResponse;
  publicUrl: string;
  message: string;
  originalPhone: string;
}

export function SendWhatsAppButton({
  documentType,
  documentId,
  fallbackPhone,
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
  const [pendingShare, setPendingShare] = useState<PendingShareState | null>(null);
  const [manualPhone, setManualPhone] = useState('');
  const [phoneError, setPhoneError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const openWhatsAppTab = (normalizedPhone: string, message: string, share: CreatePublicShareResponse) => {
    const url = buildWhatsAppChatUrl(normalizedPhone, message);
    window.open(url, '_blank', 'noopener,noreferrer');
    toast.success(`WhatsApp opened for ${share.recipientName}. Review and press Send.`);
    onShared?.(share);
  };

  const handleClick = async () => {
    if (disabled || loading || !documentId) return;
    setLoading(true);
    try {
      const share = await publicDocumentsApi.createShare({
        documentType,
        documentId,
      });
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

      const rawPhone = share.recipientPhone || fallbackPhone || '';
      const normalized = normalizeWhatsAppNumber(rawPhone);

      if (normalized) {
        openWhatsAppTab(normalized, message, share);
      } else {
        setPendingShare({
          share,
          publicUrl,
          message,
          originalPhone: rawPhone,
        });
        setManualPhone(rawPhone);
        setPhoneError(
          rawPhone
            ? `The saved phone number "${rawPhone}" is not a valid WhatsApp number. Please enter a valid mobile number with country code (e.g. 0771234567 or +94771234567).`
            : `No WhatsApp number is saved for ${share.recipientName || fallbackRecipientName || 'this recipient'}. Enter a valid number below to continue.`,
        );
      }
    } catch (error) {
      toast.error(extractErrorMessage(error, 'Unable to prepare WhatsApp share link.'));
    } finally {
      setLoading(false);
    }
  };

  const handleConfirmManualPhone = () => {
    if (!pendingShare) return;
    const normalized = normalizeWhatsAppNumber(manualPhone);
    if (!normalized) {
      setPhoneError('Please enter a valid WhatsApp number (e.g. 0771234567 or +94771234567).');
      return;
    }
    const current = pendingShare;
    setPendingShare(null);
    setPhoneError(null);
    openWhatsAppTab(normalized, current.message, current.share);
  };

  const handleCopyLink = async () => {
    if (!pendingShare) return;
    try {
      await navigator.clipboard.writeText(pendingShare.publicUrl);
      setCopied(true);
      toast.success('Public document link copied.');
      setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error('Unable to copy link automatically.');
    }
  };

  return (
    <>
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

      <Dialog
        open={Boolean(pendingShare)}
        onOpenChange={(open) => {
          if (!open) {
            setPendingShare(null);
            setPhoneError(null);
          }
        }}
      >
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-base font-bold text-slate-900">
            <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-[#25D366]/15 text-[#169C49]">
              <WhatsAppIcon className="h-4 w-4" />
            </span>
            <span>Enter Recipient WhatsApp Number</span>
          </DialogTitle>
          <DialogDescription className="text-xs text-slate-600">
            A secure public document link has been generated for{' '}
            <span className="font-mono font-semibold text-slate-800">
              {pendingShare?.share.documentNumber}
            </span>
            . Enter a valid WhatsApp number for{' '}
            <span className="font-semibold text-slate-800">
              {pendingShare?.share.recipientName}
            </span>{' '}
            to open their chat.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 py-2">
          {phoneError && (
            <div className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
              <span>{phoneError}</span>
            </div>
          )}

          <label className="block space-y-1.5 text-xs font-semibold text-slate-700">
            <span>WhatsApp Phone Number</span>
            <div className="relative">
              <Phone className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
              <Input
                type="tel"
                value={manualPhone}
                onChange={(e) => {
                  setManualPhone(e.target.value);
                  if (phoneError) setPhoneError(null);
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleConfirmManualPhone();
                  }
                }}
                placeholder="e.g. 077 123 4567 or +94 77 123 4567"
                className="pl-9 font-mono text-sm"
                autoFocus
              />
            </div>
            <span className="block text-[11px] font-normal text-slate-500">
              Sri Lankan local numbers (07X...) are automatically converted to +94 format.
            </span>
          </label>

          {pendingShare && (
            <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  Public Document Link
                </span>
                <button
                  type="button"
                  onClick={() => void handleCopyLink()}
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-primary hover:underline cursor-pointer"
                >
                  {copied ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
                  {copied ? 'Copied' : 'Copy Link'}
                </button>
              </div>
              <p className="break-all font-mono text-[11px] text-slate-700">
                {pendingShare.publicUrl}
              </p>
            </div>
          )}
        </div>

        <DialogFooter className="gap-2">
          <Button
            type="button"
            variant="outline"
            onClick={() => {
              setPendingShare(null);
              setPhoneError(null);
            }}
          >
            Cancel
          </Button>
          <Button
            type="button"
            onClick={handleConfirmManualPhone}
            className="gap-2 bg-[#25D366] text-white hover:bg-[#1EBE5D]"
          >
            <WhatsAppIcon className="h-4 w-4" />
            <span>Open WhatsApp Chat</span>
            <ExternalLink className="h-3.5 w-3.5" />
          </Button>
        </DialogFooter>
      </Dialog>
    </>
  );
}
