import React from 'react';
import type { ApprovalItem } from '../../../api/approvals/approvals.types';
import { Button } from '../../../components/ui/button';
import { cn } from '../../../utils/cn';
import { getApprovalEntityLabel } from '../approvalHelpers';
import { AlertTriangle, CheckCircle, Info, ShieldAlert, X } from 'lucide-react';

interface ApprovalConfirmModalProps {
  item: ApprovalItem | null;
  action: 'APPROVE' | 'REJECT' | null;
  comment: string;
  onCommentChange: (value: string) => void;
  error: string | null;
  submitting: boolean;
  actorRole?: string | null;
  isAdminOverride?: boolean;
  onClose: () => void;
  onConfirm: () => void;
}

interface ImpactNotice {
  tone: 'amber' | 'rose' | 'blue';
  title: string;
  description: string;
}

export function getApprovalImpactNotice(
  item: ApprovalItem,
  action: 'APPROVE' | 'REJECT',
): ImpactNotice {
  const isApprove = action === 'APPROVE';

  switch (item.entityType) {
    case 'INVOICE':
      return isApprove
        ? {
            tone: 'amber',
            title: 'Financial & Inventory Posting Impact',
            description:
              'Confirming will permanently issue this invoice, transition delivered physical units to SOLD, update stock balances, and post Accounts Receivable, Revenue, and COGS journals to the General Ledger.',
          }
        : {
            tone: 'rose',
            title: 'Return to Draft',
            description:
              'Rejecting will return this invoice to DRAFT status. No stock movement or General Ledger posting will occur.',
          };

    case 'POS_VARIANCE':
      return isApprove
        ? {
            tone: 'amber',
            title: 'POS Shift Closure & GL Posting Impact',
            description:
              'Confirming will close this POS session and post the cash overage/shortage adjustment journal to the General Ledger (Cash Over/Short).',
          }
        : {
            tone: 'rose',
            title: 'Mandatory Recount Required',
            description:
              'Rejecting will return this POS session to Pending Reconciliation for a physical cash recount. No General Ledger journal will be posted.',
          };

    case 'GRN':
      if (!isApprove) {
        return {
          tone: 'rose',
          title: 'GRN Rejection & Barcode Cancellation',
          description:
            'Rejecting will mark this GRN as rejected and transition its pending physical unit barcodes to REJECTED. Purchase Order quantities and stock balances will not be updated.',
        };
      }
      if (item.stageNumber === 1) {
        return {
          tone: 'blue',
          title: 'Stage 1 Physical Verification Only',
          description:
            'Confirming will complete Stage 1 physical intake verification and advance this GRN to Stage 2 Commercial Approval. Stock balances and General Ledger accounts will not be modified yet.',
        };
      }
      return {
        tone: 'amber',
        title: 'Purchase Order Receipt & Costing Handoff',
        description:
          'Confirming will approve this GRN, increment linked Purchase Order received quantities, and unlock Finance Landed Costing & Pricing. Stock capitalization and GL entries will post once pricing is completed.',
      };

    case 'ORDER':
      if (!isApprove) {
        return {
          tone: 'rose',
          title: 'Order Rejection',
          description:
            'Rejecting will permanently mark this Sales Order as REJECTED and release any allocated stock.',
        };
      }
      if (item.stageNumber === 1 || item.metadata?.approvalStage === 'AREA_MANAGER_REVIEW') {
        return {
          tone: 'blue',
          title: 'Stage 1 Verification Only',
          description:
            'Confirming will complete Stage 1 verification and move this Sales Order to Sales Manager Approval. No stock will be reserved at this stage.',
        };
      }
      return {
        tone: 'amber',
        title: 'Stock Reservation Impact',
        description:
          'Confirming will grant final order approval and immediately reserve stock quantities across the selected batches and stock balance for dispatch.',
      };

    case 'PURCHASE_ORDER':
      if (!isApprove) {
        return {
          tone: 'rose',
          title: 'Purchase Order Rejection',
          description:
            'Rejecting will mark this Purchase Order as REJECTED and notify the creator. No inventory or accounting changes occur.',
        };
      }
      if (item.stageNumber === 1) {
        return {
          tone: 'blue',
          title: 'Stage 1 Technical Verification Only',
          description:
            'Confirming will complete Stage 1 verification and advance this Purchase Order to Stage 2 Final Management Approval.',
        };
      }
      return {
        tone: 'amber',
        title: 'Final Procurement Authorization',
        description:
          'Confirming will mark this Purchase Order as APPROVED so it can be issued to the supplier and received via GRN.',
      };

    case 'CUSTOMER':
      return isApprove
        ? {
            tone: 'amber',
            title: 'Account & Credit Terms Activation',
            description:
              'Confirming will activate this customer account, assign its customer code if pending, and enable its approved credit limit and credit days for Sales Orders and Invoicing.',
          }
        : {
            tone: 'rose',
            title: 'Onboarding Rejection',
            description:
              'Rejecting will mark this customer onboarding request as REJECTED and notify the sales team.',
          };

    case 'COMMISSION_PERIOD':
      return {
        tone: 'amber',
        title: 'Permanent Commission Snapshot Lock',
        description:
          'Confirming will permanently approve and lock all commission statements for this period. Approved periods cannot be edited or recalculated.',
      };

    default:
      return {
        tone: isApprove ? 'amber' : 'rose',
        title: isApprove ? 'Final Approval Confirmation' : 'Final Rejection Confirmation',
        description: isApprove
          ? 'Confirming will immediately execute this approval action and record your decision in the audit trail.'
          : 'Confirming will immediately reject this request and record your decision in the audit trail.',
      };
  }
}

export const ApprovalConfirmModal: React.FC<ApprovalConfirmModalProps> = ({
  item,
  action,
  comment,
  onCommentChange,
  error,
  submitting,
  actorRole,
  isAdminOverride = false,
  onClose,
  onConfirm,
}) => {
  if (!item || !action) return null;

  const isApprove = action === 'APPROVE';
  const minCommentLength =
    item.entityType === 'POS_VARIANCE' && action === 'REJECT' ? 10 : 3;
  const trimmedLength = comment.trim().length;
  const impact = getApprovalImpactNotice(item, action);
  const entityLabel = getApprovalEntityLabel(item.entityType);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4"
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="approval-confirm-modal-title"
    >
      <div className="bg-white rounded-2xl shadow-2xl border border-slate-200/90 w-full max-w-lg max-h-[90vh] flex flex-col overflow-hidden animate-in fade-in zoom-in-95 duration-150">
        <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain [scrollbar-width:thin] p-5 sm:p-6 space-y-4">
        {/* Header */}
        <div className="flex items-start justify-between border-b border-slate-100 pb-3 gap-3">
          <div className="flex items-center gap-2.5">
            <div
              className={cn(
                'p-2 rounded-lg shrink-0',
                isApprove ? 'bg-emerald-50 text-emerald-600' : 'bg-rose-50 text-rose-600',
              )}
            >
              {isApprove ? (
                <CheckCircle className="h-5 w-5" />
              ) : (
                <AlertTriangle className="h-5 w-5" />
              )}
            </div>
            <div>
              <h3
                id="approval-confirm-modal-title"
                className="font-semibold text-slate-900 text-base leading-snug"
              >
                {isApprove ? 'Confirm Final Approval' : 'Confirm Final Rejection'}
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                {entityLabel}: <strong className="text-slate-800">{item.referenceNumber}</strong>
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={submitting}
            aria-label="Close confirmation dialog"
            title="Close (Esc)"
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-slate-200/90 bg-white text-slate-600 shadow-2xs transition-colors hover:border-slate-300 hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30 disabled:opacity-50 cursor-pointer"
          >
            <X className="h-4 w-4 stroke-[2.25]" />
          </button>
        </div>

        {/* Document Summary */}
        <div className="bg-slate-50 p-3.5 rounded-lg border border-slate-200 text-xs space-y-1.5">
          <div className="flex justify-between gap-3">
            <span className="text-slate-500 shrink-0">Document:</span>
            <span className="font-semibold text-slate-900 text-right">{item.title}</span>
          </div>
          <div className="flex justify-between gap-3">
            <span className="text-slate-500 shrink-0">Current Stage:</span>
            <span className="font-medium text-slate-800 text-right">
              {item.currentStage} (Stage {item.stageNumber} of {item.totalStages})
            </span>
          </div>
          <div className="flex justify-between gap-3">
            <span className="text-slate-500 shrink-0">Department / Assigned:</span>
            <span className="font-medium text-slate-800 text-right">
              {item.department} · {item.assignedRole.replace(/_/g, ' ')}
            </span>
          </div>
          {item.amount !== undefined && item.amount !== 0 && (
            <div className="flex justify-between gap-3 pt-1 border-t border-slate-200/80">
              <span className="text-slate-500 shrink-0">Financial Value:</span>
              <span className="font-bold text-slate-900 tabular-nums">
                {item.amount.toLocaleString()} {item.currency || 'LKR'}
              </span>
            </div>
          )}
        </div>

        {/* Pipeline Downstream Impact Warning */}
        <div
          className={cn(
            'p-3 rounded-lg border text-xs flex items-start gap-2.5',
            impact.tone === 'amber' && 'bg-amber-50/90 border-amber-200 text-amber-900',
            impact.tone === 'rose' && 'bg-rose-50/90 border-rose-200 text-rose-900',
            impact.tone === 'blue' && 'bg-blue-50/90 border-blue-200 text-blue-900',
          )}
        >
          {impact.tone === 'blue' ? (
            <Info className="h-4 w-4 text-blue-600 shrink-0 mt-0.5" />
          ) : (
            <ShieldAlert
              className={cn(
                'h-4 w-4 shrink-0 mt-0.5',
                impact.tone === 'amber' ? 'text-amber-600' : 'text-rose-600',
              )}
            />
          )}
          <div className="space-y-0.5">
            <div className="font-semibold">{impact.title}</div>
            <p className="leading-relaxed opacity-90">{impact.description}</p>
          </div>
        </div>

        {/* Validation / API Error */}
        {error && (
          <div
            role="alert"
            className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-700 flex items-start gap-2"
          >
            <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        {/* Decision Reason / Comment */}
        <div className="space-y-1.5">
          <label
            htmlFor="approval-decision-comment"
            className="text-xs font-semibold text-slate-700 block"
          >
            {isAdminOverride ? 'Executive Decision Reason / Comment' : 'Decision Comment / Reason'}{' '}
            <span className="text-rose-500">*</span>
          </label>
          <textarea
            id="approval-decision-comment"
            rows={3}
            value={comment}
            onChange={(e) => onCommentChange(e.target.value)}
            disabled={submitting}
            placeholder={
              isApprove
                ? 'Enter approval remarks (min 3 characters)...'
                : minCommentLength === 10
                  ? 'Enter recount / rejection notes (min 10 characters)...'
                  : 'Enter explicit reason for rejection (min 3 characters)...'
            }
            className="w-full p-2.5 text-xs rounded-lg border border-slate-200 focus:outline-hidden focus:ring-2 focus:ring-blue-500 disabled:bg-slate-50"
          />
          <p className="text-[11px] text-slate-400">
            Minimum {minCommentLength} characters required ({trimmedLength}/{minCommentLength}).
            Permanently attributed in the audit log under your{' '}
            <strong className="text-slate-600">{actorRole || 'USER'}</strong> identity.
          </p>
        </div>

        {/* Explicit Final Confirmation Actions */}
        <div className="flex items-center justify-end gap-3 pt-2 border-t border-slate-100">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={onClose}
            disabled={submitting}
            className="text-xs"
          >
            Cancel
          </Button>
          <Button
            type="button"
            size="sm"
            onClick={onConfirm}
            disabled={submitting || trimmedLength < minCommentLength}
            data-testid="approval-final-confirm-btn"
            className={cn(
              'text-xs font-semibold text-white',
              isApprove
                ? 'bg-emerald-600 hover:bg-emerald-700'
                : 'bg-rose-600 hover:bg-rose-700',
            )}
          >
            {submitting
              ? 'Processing...'
              : isApprove
                ? 'Confirm Final Approval'
                : 'Confirm Final Rejection'}
          </Button>
        </div>
        </div>
      </div>
    </div>
  );
};
