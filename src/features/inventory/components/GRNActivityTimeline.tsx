import React, { useMemo } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../../../components/ui/card';
import { Badge } from '../../../components/ui/badge';
import { Button } from '../../../components/ui/button';
import { Skeleton } from '../../../components/ui/skeleton';
import { formatDateTime } from '../../../utils/formatters';
import { extractErrorMessage } from '../../../api/client';
import type { GrnActivityRecord } from '../../../api/grns/grns.types';
import { cn } from '../../../utils/cn';
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  DollarSign,
  FileEdit,
  History,
  PlusCircle,
  RefreshCw,
  RotateCcw,
  Send,
  ShieldCheck,
  Tag,
  Trash2,
  XCircle,
} from 'lucide-react';

interface GRNActivityTimelineProps {
  records?: GrnActivityRecord[];
  isLoading?: boolean;
  isError?: boolean;
  error?: unknown;
  onRetry?: () => void;
  grnNumber?: string;
}

interface ActionPresentation {
  label: string;
  dotClass: string;
  badgeClass: string;
  Icon: React.ComponentType<{ className?: string }>;
}

function getActionPresentation(actionType: string): ActionPresentation {
  switch (actionType) {
    case 'GRN_CREATED':
      return {
        label: 'GRN Created',
        dotClass: 'bg-slate-600',
        badgeClass: 'bg-slate-100 text-slate-700 border-slate-200',
        Icon: PlusCircle,
      };
    case 'GRN_UPDATED':
      return {
        label: 'GRN Updated',
        dotClass: 'bg-sky-600',
        badgeClass: 'bg-sky-50 text-sky-700 border-sky-200',
        Icon: FileEdit,
      };
    case 'GRN_SUBMITTED_FOR_VERIFICATION':
      return {
        label: 'Submitted for Verification',
        dotClass: 'bg-amber-500',
        badgeClass: 'bg-amber-50 text-amber-800 border-amber-200',
        Icon: Send,
      };
    case 'GRN_VERIFIED_BY_STOCK_MANAGER':
      return {
        label: 'Verified by Stock Manager',
        dotClass: 'bg-emerald-600',
        badgeClass: 'bg-emerald-50 text-emerald-800 border-emerald-200',
        Icon: ShieldCheck,
      };
    case 'GRN_APPROVED_BY_FINANCE_MANAGER':
      return {
        label: 'Approved by Finance',
        dotClass: 'bg-emerald-700',
        badgeClass: 'bg-emerald-50 text-emerald-800 border-emerald-200',
        Icon: CheckCircle2,
      };
    case 'GRN_REJECTED':
      return {
        label: 'GRN Rejected',
        dotClass: 'bg-rose-600',
        badgeClass: 'bg-rose-50 text-rose-800 border-rose-200',
        Icon: XCircle,
      };
    case 'GRN_COSTING_UPDATED':
      return {
        label: 'Landed Costing Updated',
        dotClass: 'bg-indigo-500',
        badgeClass: 'bg-indigo-50 text-indigo-700 border-indigo-200',
        Icon: DollarSign,
      };
    case 'GRN_COSTING_FINALIZED':
      return {
        label: 'Landed Costing Finalized',
        dotClass: 'bg-indigo-600',
        badgeClass: 'bg-indigo-50 text-indigo-800 border-indigo-200',
        Icon: DollarSign,
      };
    case 'GRN_PRICING_ASSIGNED':
      return {
        label: 'Selling Prices Assigned',
        dotClass: 'bg-violet-500',
        badgeClass: 'bg-violet-50 text-violet-700 border-violet-200',
        Icon: Tag,
      };
    case 'GRN_PRICING_COMPLETED':
      return {
        label: 'Pricing Completed & Posted to Inventory',
        dotClass: 'bg-emerald-600',
        badgeClass: 'bg-emerald-50 text-emerald-800 border-emerald-200',
        Icon: CheckCircle2,
      };
    case 'GRN_CAPITALIZATION_REVERSED':
      return {
        label: 'Capitalization Reversed',
        dotClass: 'bg-rose-600',
        badgeClass: 'bg-rose-50 text-rose-800 border-rose-200',
        Icon: RotateCcw,
      };
    case 'GRN_DELETED':
      return {
        label: 'GRN Deleted',
        dotClass: 'bg-slate-500',
        badgeClass: 'bg-slate-100 text-slate-700 border-slate-200',
        Icon: Trash2,
      };
    default:
      return {
        label: actionType.replace(/^GRN_/, '').replace(/_/g, ' '),
        dotClass: 'bg-slate-500',
        badgeClass: 'bg-slate-100 text-slate-700 border-slate-200',
        Icon: Clock,
      };
  }
}

function readStringField(obj: Record<string, unknown> | null | undefined, key: string): string | undefined {
  if (!obj || typeof obj !== 'object') return undefined;
  const val = obj[key];
  return typeof val === 'string' && val.trim().length > 0 ? val.trim() : undefined;
}

function formatRoleLabel(role?: string | null): string | null {
  if (!role) return null;
  return role
    .split('_')
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1).toLowerCase())
    .join(' ');
}

export const GRNActivityTimeline: React.FC<GRNActivityTimelineProps> = ({
  records = [],
  isLoading = false,
  isError = false,
  error,
  onRetry,
  grnNumber,
}) => {
  // Sort chronologically (earliest -> latest) without mutating incoming array
  const chronologicalRecords = useMemo(() => {
    return [...records].sort((a, b) => {
      const diff = new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime();
      if (diff !== 0) return diff;
      return a.id.localeCompare(b.id);
    });
  }, [records]);

  return (
    <Card className="overflow-hidden border-slate-200 shadow-sm">
      <CardHeader className="gap-2 border-b border-slate-100 bg-slate-50/70 p-4">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0 space-y-1">
            <CardTitle className="flex items-center gap-2 text-base font-bold text-slate-900">
              <History className="h-4 w-4 text-primary" />
              <span>GRN Activity Timeline</span>
            </CardTitle>
            <CardDescription className="text-xs leading-relaxed">
              Authoritative audit trail of lifecycle actions recorded for{' '}
              <span className="font-mono font-semibold text-slate-700">{grnNumber || 'this GRN'}</span>{' '}
              (chronological order).
            </CardDescription>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <Badge variant="outline" className="bg-white font-mono text-[11px]">
              {chronologicalRecords.length} {chronologicalRecords.length === 1 ? 'event' : 'events'}
            </Badge>
            {onRetry && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={onRetry}
                disabled={isLoading}
                className="h-7 gap-1 bg-white text-xs"
              >
                <RefreshCw className={cn('h-3 w-3', isLoading && 'animate-spin')} />
                Refresh
              </Button>
            )}
          </div>
        </div>
      </CardHeader>

      <CardContent className="p-4 sm:p-5">
        {isLoading ? (
          <div role="status" aria-label="Loading GRN activity timeline" className="space-y-3">
            {[1, 2, 3].map((row) => (
              <div key={row} className="flex items-start gap-3">
                <Skeleton className="h-5 w-5 rounded-full shrink-0 mt-1" />
                <Skeleton className="h-16 w-full rounded-xl" />
              </div>
            ))}
          </div>
        ) : isError ? (
          <div
            role="alert"
            className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-rose-200 bg-rose-50/80 p-4 text-xs text-rose-800"
          >
            <div className="flex items-start gap-2">
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-rose-600" />
              <span>
                {extractErrorMessage(error, 'GRN activity history could not be loaded. Please try again.')}
              </span>
            </div>
            {onRetry && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={onRetry}
                className="h-7 bg-white text-xs w-fit gap-1"
              >
                <RefreshCw className="h-3 w-3" />
                Retry
              </Button>
            )}
          </div>
        ) : chronologicalRecords.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50/60 px-4 py-10 text-center space-y-1.5">
            <History className="h-7 w-7 text-slate-300 mx-auto" />
            <p className="text-sm font-medium text-slate-700">No activity recorded yet</p>
            <p className="text-xs text-slate-500">
              Lifecycle events such as creation, verification, costing, pricing, and rejections will appear here once logged.
            </p>
          </div>
        ) : (
          <ol className="relative pl-7 space-y-4 before:absolute before:left-2.5 before:top-2 before:bottom-2 before:w-0.5 before:bg-slate-200">
            {chronologicalRecords.map((record) => {
              const presentation = getActionPresentation(record.actionType);
              const Icon = presentation.Icon;
              const actorDisplay =
                record.actor?.displayName ||
                record.actor?.fullName ||
                record.actorName ||
                'System';
              const roleLabel = formatRoleLabel(record.actorRole);
              const fromStatus = readStringField(record.oldValue, 'status');
              const toStatus = readStringField(record.newValue, 'status');
              const remarkText =
                record.remark?.trim() ||
                readStringField(record.newValue, 'rejectionReason') ||
                readStringField(record.newValue, 'reversalReason');
              const poNumber = readStringField(record.newValue, 'poNumber');
              const journalEntryNumber = readStringField(record.newValue, 'journalEntryNumber');

              return (
                <li key={record.id} className="relative">
                  <span
                    className={cn(
                      'absolute -left-7 top-1.5 flex h-5 w-5 items-center justify-center rounded-full text-white ring-4 ring-white shadow-2xs',
                      presentation.dotClass,
                    )}
                    aria-hidden="true"
                  >
                    <Icon className="h-3 w-3" />
                  </span>

                  <div className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-2xs space-y-2">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1.5">
                      <div className="flex items-center gap-2 flex-wrap">
                        <Badge
                          variant="outline"
                          className={cn('text-[11px] font-semibold px-2 py-0.5', presentation.badgeClass)}
                        >
                          {presentation.label}
                        </Badge>
                        {fromStatus && toStatus && fromStatus !== toStatus && (
                          <span className="text-[11px] text-slate-500">
                            <span className="font-mono font-medium text-slate-700">{fromStatus}</span>
                            {' → '}
                            <span className="font-mono font-semibold text-slate-900">{toStatus}</span>
                          </span>
                        )}
                        {!fromStatus && toStatus && (
                          <span className="text-[11px] text-slate-500">
                            Status: <span className="font-mono font-semibold text-slate-800">{toStatus}</span>
                          </span>
                        )}
                      </div>

                      <time
                        dateTime={record.createdAt}
                        className="text-[11px] font-mono text-slate-500 shrink-0"
                      >
                        {formatDateTime(record.createdAt)}
                      </time>
                    </div>

                    <div className="flex items-center gap-2 flex-wrap text-xs text-slate-700">
                      <span className="font-semibold text-slate-900">{actorDisplay}</span>
                      {roleLabel && (
                        <Badge variant="outline" className="text-[10px] bg-slate-50 text-slate-600 border-slate-200 py-0 px-1.5">
                          {roleLabel}
                        </Badge>
                      )}
                      {record.actor?.email && record.actor.email !== actorDisplay && (
                        <span className="text-[11px] text-slate-400 font-mono">{record.actor.email}</span>
                      )}
                    </div>

                    {remarkText && (
                      <p className="text-xs text-slate-600 bg-slate-50 border border-slate-100 rounded-lg px-3 py-2 leading-relaxed">
                        {remarkText}
                      </p>
                    )}

                    {(poNumber || journalEntryNumber) && (
                      <div className="flex flex-wrap items-center gap-2 pt-0.5 text-[11px] text-slate-500">
                        {poNumber && (
                          <span className="font-mono bg-slate-100 text-slate-700 px-1.5 py-0.5 rounded">
                            PO: {poNumber}
                          </span>
                        )}
                        {journalEntryNumber && (
                          <span className="font-mono bg-indigo-50 text-indigo-700 px-1.5 py-0.5 rounded">
                            Journal: {journalEntryNumber}
                          </span>
                        )}
                      </div>
                    )}
                  </div>
                </li>
              );
            })}
          </ol>
        )}
      </CardContent>
    </Card>
  );
};
