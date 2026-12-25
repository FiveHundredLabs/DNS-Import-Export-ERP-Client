import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { useNavigate, useLocation, useSearchParams, Link } from 'react-router-dom';
import { toast } from 'sonner';
import { useAuth } from '../../hooks/useAuth';
import { useDebounce } from '../../hooks/useDebounce';
import {
  useMyApprovalCounts,
  useMyPendingApprovals,
  useExecuteRoleApprovalAction,
} from '../../api/approvals/approvals.hooks';
import type {
  ApprovalActionPayload,
  ApprovalItem,
  ApprovalQueryParams,
} from '../../api/approvals/approvals.types';
import {
  APPROVAL_ENTITY_TABS,
  getApprovalDocumentLink,
  getApprovalEntityLabel,
} from './approvalHelpers';
import { Card, CardContent } from '../../components/ui/card';
import { Button } from '../../components/ui/button';
import { Input } from '../../components/ui/input';
import { Badge } from '../../components/ui/badge';
import { TableLoadingSkeleton } from '../../components/common/LoadingSkeleton';
import { EmptyState } from '../../components/common/EmptyState';
import { formatDateTime } from '../../utils/formatters';
import { cn } from '../../utils/cn';
import { buildEntryNavigationState } from '../../utils/navigationContext';
import {
  Check,
  CheckCircle,
  Clock,
  AlertTriangle,
  RefreshCw,
  Search,
  ShoppingCart,
  ShoppingBag,
  Receipt,
  Store,
  FileText,
  Award,
  Boxes,
  Landmark,
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  ShieldCheck,
  Lock,
  X,
} from 'lucide-react';

const SCROLL_STORAGE_KEY = 'my_approvals_scroll_top';

export function MyApprovalsPage() {
  const { role } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams, setSearchParams] = useSearchParams();
  const scrollContainerRef = useRef<HTMLDivElement>(null);

  const isDirectorOrManager = role === 'DIRECTOR' || role === 'MANAGER';

  // Restore initial filters & pagination from URL search params
  const [searchInput, setSearchInput] = useState(() => searchParams.get('q') || '');
  const debouncedSearch = useDebounce(searchInput, 300);
  const entityFilter = searchParams.get('type') || 'ALL';
  const page = Math.max(1, Number(searchParams.get('page') || '1') || 1);
  const pageSize = 15;

  const queryParams = useMemo<ApprovalQueryParams>(() => {
    const q = (searchParams.get('q') || '').trim();
    return {
      page,
      limit: pageSize,
      search: q || undefined,
      entityType: entityFilter !== 'ALL' ? entityFilter : undefined,
      sortBy: 'requestedAt',
      sortOrder: 'desc',
    };
  }, [page, pageSize, searchParams, entityFilter]);

  // Counts query is decoupled from pagination/filter changes and cached for 60s
  const countsQuery = useMyApprovalCounts();
  const pendingQuery = useMyPendingApprovals(queryParams);
  const executeRoleMutation = useExecuteRoleApprovalAction();

  const counts = countsQuery.data ?? null;
  const requests = pendingQuery.data?.data ?? [];
  const total = pendingQuery.data?.meta?.total ?? 0;
  const loading = pendingQuery.isLoading;
  const error = pendingQuery.error ? pendingQuery.error.message : null;

  // Inline Action Modal State (POST /approvals/my-approvals/:type/:id/action)
  const [activeItem, setActiveItem] = useState<ApprovalItem | null>(null);
  const [dialogAction, setDialogAction] = useState<'APPROVE' | 'REJECT' | null>(null);
  const [actionComment, setActionComment] = useState('');
  const [actionError, setActionError] = useState<string | null>(null);
  const submitting = executeRoleMutation.isPending;

  const minCommentLength =
    activeItem?.entityType === 'POS_VARIANCE' && dialogAction === 'REJECT' ? 10 : 3;

  // Sync debounced search into URL query params
  useEffect(() => {
    const currentQ = searchParams.get('q') || '';
    const nextQ = debouncedSearch.trim();
    if (currentQ !== nextQ) {
      setSearchParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          if (nextQ) {
            next.set('q', nextQ);
          } else {
            next.delete('q');
          }
          next.set('page', '1');
          return next;
        },
        { replace: true },
      );
    }
  }, [debouncedSearch, searchParams, setSearchParams]);

  const setEntityFilter = (nextType: string) => {
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        if (nextType && nextType !== 'ALL') {
          next.set('type', nextType);
        } else {
          next.delete('type');
        }
        next.set('page', '1');
        return next;
      },
      { replace: true },
    );
  };

  const setPage = (nextPage: number) => {
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        next.set('page', String(Math.max(1, nextPage)));
        return next;
      },
      { replace: true },
    );
  };

  const fetchCounts = useCallback(() => {
    countsQuery.refetch();
  }, [countsQuery]);

  const fetchRequests = useCallback(() => {
    pendingQuery.refetch();
  }, [pendingQuery]);

  const closeActionDialog = useCallback(() => {
    setActiveItem(null);
    setDialogAction(null);
    setActionComment('');
    setActionError(null);
  }, []);

  const handleOpenInlineAction = (
    e: React.MouseEvent,
    item: ApprovalItem,
    action: 'APPROVE' | 'REJECT',
  ) => {
    e.stopPropagation();
    setActiveItem(item);
    setDialogAction(action);
    setActionComment('');
    setActionError(null);
  };

  const handleConfirmInlineAction = async () => {
    if (!activeItem || !dialogAction) return;
    if (actionComment.trim().length < minCommentLength) {
      setActionError(
        `A comment of at least ${minCommentLength} characters is required.`,
      );
      return;
    }

    try {
      setActionError(null);
      const payload: ApprovalActionPayload = {
        action: dialogAction,
        comment: actionComment.trim(),
        rejectionReason: dialogAction === 'REJECT' ? actionComment.trim() : undefined,
      };
      await executeRoleMutation.mutateAsync({
        entityType: activeItem.entityType,
        entityId: activeItem.id,
        payload,
      });
      toast.success(
        `${activeItem.referenceNumber} ${dialogAction === 'APPROVE' ? 'approved' : 'rejected'} successfully.`,
      );
      closeActionDialog();
    } catch (err: any) {
      setActionError(err?.message || 'Failed to execute approval action');
    }
  };

  // Restore scroll position after data finishes loading
  useEffect(() => {
    if (loading) return;
    const saved = sessionStorage.getItem(SCROLL_STORAGE_KEY);
    if (saved && scrollContainerRef.current) {
      const top = Number(saved);
      if (!Number.isNaN(top)) {
        scrollContainerRef.current.scrollTop = top;
      }
      sessionStorage.removeItem(SCROLL_STORAGE_KEY);
    }
  }, [loading]);

  const totalPages = Math.ceil(total / pageSize) || 1;

  const getEntityIcon = (entityType: string) => {
    switch (entityType) {
      case 'CUSTOMER':
        return <Landmark className="h-4 w-4 text-emerald-600" />;
      case 'ORDER':
        return <ShoppingBag className="h-4 w-4 text-indigo-600" />;
      case 'INVOICE':
        return <Receipt className="h-4 w-4 text-cyan-600" />;
      case 'PURCHASE_ORDER':
        return <ShoppingCart className="h-4 w-4 text-blue-600" />;
      case 'GRN':
        return <Boxes className="h-4 w-4 text-amber-600" />;
      case 'POS_VARIANCE':
        return <Store className="h-4 w-4 text-rose-600" />;
      case 'COMMISSION_PERIOD':
        return <Award className="h-4 w-4 text-purple-600" />;
      default:
        return <FileText className="h-4 w-4 text-slate-600" />;
    }
  };

  const getDocumentLink = (item: ApprovalItem): string => getApprovalDocumentLink(item);

  const canInlineAction = (item: ApprovalItem, action: 'APPROVE' | 'REJECT'): boolean => {
    if (item.isFinanceRestricted && role !== 'FINANCE_MANAGER') {
      return false;
    }
    return Array.isArray(item.allowedActions) && item.allowedActions.includes(action);
  };

  const handleOpenItem = (item: ApprovalItem) => {
    const target = getDocumentLink(item);
    if (scrollContainerRef.current) {
      sessionStorage.setItem(SCROLL_STORAGE_KEY, String(scrollContainerRef.current.scrollTop));
    }
    navigate(target, {
      state: buildEntryNavigationState(location, 'My Approvals'),
    });
  };

  return (
    <div
      ref={scrollContainerRef}
      className="flex-1 flex flex-col min-h-0 overflow-y-auto bg-slate-50/50 p-4 sm:p-6 space-y-5"
    >
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900">
              My Approvals
            </h1>
            <Badge
              variant="outline"
              className="bg-blue-50 text-blue-700 border-blue-200 font-semibold px-2.5 py-0.5"
            >
              Role: {role || 'USER'}
            </Badge>
          </div>
          <p className="text-xs sm:text-sm text-slate-500 mt-1">
            Pending approvals assigned to your role. Take quick inline action or open the document to review full details.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 sm:gap-3">
          {isDirectorOrManager && (
            <Link
              to="/admin/approval-engine"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-purple-700 bg-purple-50 border border-purple-200 rounded-lg hover:bg-purple-100 shadow-sm transition"
            >
              <ShieldCheck className="h-3.5 w-3.5" />
              Administrative Approval Engine
            </Link>
          )}
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              fetchCounts();
              fetchRequests();
            }}
            disabled={loading}
            className="h-8 gap-1.5 text-xs"
          >
            <RefreshCw className={cn('h-3.5 w-3.5', loading && 'animate-spin')} />
            Refresh
          </Button>
        </div>
      </div>

      {/* Role-Specific Metric Summary */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3 sm:gap-4">
        <Card
          onClick={() => setEntityFilter('ALL')}
          className={cn(
            'border shadow-sm bg-white cursor-pointer transition hover:border-blue-300',
            entityFilter === 'ALL' ? 'border-blue-400 ring-1 ring-blue-100' : 'border-slate-200',
          )}
        >
          <CardContent className="p-4">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-slate-500">Pending For You</span>
              <Clock className="h-4 w-4 text-blue-600" />
            </div>
            <div className="text-2xl font-bold text-blue-700 mt-2">{counts?.total ?? '-'}</div>
            <p className="text-[11px] text-slate-400 mt-1">Action required</p>
          </CardContent>
        </Card>

        {counts?.byModule &&
          Object.entries(counts.byModule)
            .filter(([, cnt]) => cnt > 0)
            .map(([mod, cnt]) => (
              <Card
                key={mod}
                onClick={() => setEntityFilter(mod)}
                className={cn(
                  'border shadow-sm bg-white cursor-pointer transition hover:border-blue-300',
                  entityFilter === mod ? 'border-blue-400 ring-1 ring-blue-100' : 'border-slate-200',
                )}
              >
                <CardContent className="p-4">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-medium text-slate-500">
                      {getApprovalEntityLabel(mod)}
                    </span>
                    {getEntityIcon(mod)}
                  </div>
                  <div className="text-2xl font-bold text-slate-800 mt-2">{cnt}</div>
                  <p className="text-[11px] text-slate-400 mt-1">In your queue</p>
                </CardContent>
              </Card>
            ))}
      </div>

      {/* Filter and Search Bar */}
      <Card className="border border-slate-200 shadow-sm bg-white">
        <CardContent className="p-4 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
          <div className="flex-1 w-full flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-3">
            <div className="relative w-full sm:w-64 lg:w-72">
              <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-slate-400" />
              <Input
                placeholder="Search reference, title..."
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                className="pl-8 h-9 text-xs"
              />
            </div>

            {/* Entity Tabs — All 7 Supported Adapters */}
            <div className="flex flex-wrap items-center gap-0.5 bg-slate-100 p-0.5 rounded-lg text-xs font-medium text-slate-600">
              {APPROVAL_ENTITY_TABS.map((tab) => {
                const tabCount =
                  tab === 'ALL' ? counts?.total : counts?.byModule?.[tab];
                return (
                  <button
                    key={tab}
                    onClick={() => setEntityFilter(tab)}
                    className={cn(
                      'px-2.5 sm:px-3 py-1.5 rounded-md transition whitespace-nowrap inline-flex items-center gap-1.5',
                      entityFilter === tab
                        ? 'bg-white text-slate-900 shadow-sm font-semibold'
                        : 'hover:text-slate-900 text-slate-500',
                    )}
                  >
                    <span>{getApprovalEntityLabel(tab, 'All Assigned')}</span>
                    {typeof tabCount === 'number' && tabCount > 0 && (
                      <span
                        className={cn(
                          'text-[10px] px-1.5 py-0 rounded-full font-bold tabular-nums',
                          entityFilter === tab
                            ? 'bg-blue-100 text-blue-700'
                            : 'bg-slate-200/80 text-slate-600',
                        )}
                      >
                        {tabCount}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="text-xs text-slate-500 shrink-0">
            {total} item(s) awaiting your decision
          </div>
        </CardContent>
      </Card>

      {/* Pending Items: Responsive Cards (< lg) & Desktop Table (>= lg) */}
      <Card className="border border-slate-200 shadow-sm bg-white flex flex-col">
        {loading ? (
          <div className="p-4">
            <TableLoadingSkeleton rows={6} />
          </div>
        ) : error ? (
          <div className="p-8 text-center text-sm text-rose-600">
            <AlertTriangle className="h-8 w-8 mx-auto mb-2 text-rose-500" />
            {error}
          </div>
        ) : requests.length === 0 ? (
          <div className="p-6">
            <EmptyState
              title="You're all caught up!"
              description="There are currently no pending approval requests assigned to your role."
              icon={CheckCircle}
            />
          </div>
        ) : (
          <>
            {/* Mobile & Tablet Card Layout (< lg) */}
            <div className="divide-y divide-slate-200 lg:hidden">
              {requests.map((item) => {
                const allowApprove = canInlineAction(item, 'APPROVE');
                const allowReject = canInlineAction(item, 'REJECT');
                const financeLocked = item.isFinanceRestricted && role !== 'FINANCE_MANAGER';

                return (
                  <div
                    key={`card-${item.entityType}-${item.id}`}
                    onClick={() => handleOpenItem(item)}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        handleOpenItem(item);
                      }
                    }}
                    className="p-4 space-y-3 hover:bg-slate-50/80 active:bg-slate-100/70 transition-colors cursor-pointer"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div className="p-2 rounded-lg bg-slate-100 border border-slate-200 shrink-0">
                          {getEntityIcon(item.entityType)}
                        </div>
                        <div className="min-w-0">
                          <div className="font-semibold text-sm text-slate-900 truncate">
                            {item.referenceNumber}
                          </div>
                          <span className="text-[10px] font-medium text-slate-500 uppercase tracking-wider">
                            {getApprovalEntityLabel(item.entityType)}
                          </span>
                        </div>
                      </div>

                      {item.amount !== undefined && item.amount !== 0 && (
                        <span className="text-xs font-bold text-slate-900 shrink-0">
                          {item.amount.toLocaleString()} {item.currency || 'LKR'}
                        </span>
                      )}
                    </div>

                    <div className="space-y-0.5">
                      <div className="text-xs font-semibold text-slate-800 break-words">
                        {item.title}
                      </div>
                      <div className="text-xs text-slate-500 break-words">{item.summary}</div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-2 border-t border-slate-100 text-xs">
                      <div>
                        <span className="text-[10px] uppercase tracking-wider text-slate-400 block">
                          Stage
                        </span>
                        <span className="font-medium text-slate-800">{item.currentStage}</span>
                        <span className="text-[11px] text-slate-400 block">
                          Stage {item.stageNumber} of {item.totalStages}
                        </span>
                      </div>
                      <div>
                        <span className="text-[10px] uppercase tracking-wider text-slate-400 block">
                          Submitted By
                        </span>
                        <span className="font-medium text-slate-800">{item.requestedBy.name}</span>
                        <span className="text-[11px] text-slate-500 block">
                          {formatDateTime(item.requestedAt)}
                        </span>
                      </div>
                    </div>

                    <div className="pt-1 flex flex-wrap items-center justify-end gap-2">
                      {financeLocked && (
                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-amber-50 border border-amber-200 text-amber-700 text-xs font-medium">
                          <Lock className="h-3 w-3" /> Finance Exclusive
                        </span>
                      )}
                      {allowApprove && (
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={(e) => handleOpenInlineAction(e, item, 'APPROVE')}
                          className="h-8 px-3 text-xs font-semibold text-emerald-700 border-emerald-200 hover:bg-emerald-50 hover:text-emerald-800 gap-1"
                        >
                          <Check className="h-3.5 w-3.5" /> Approve
                        </Button>
                      )}
                      {allowReject && (
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={(e) => handleOpenInlineAction(e, item, 'REJECT')}
                          className="h-8 px-3 text-xs font-semibold text-rose-700 border-rose-200 hover:bg-rose-50 hover:text-rose-800 gap-1"
                        >
                          <X className="h-3.5 w-3.5" /> Reject
                        </Button>
                      )}
                      <Button
                        size="sm"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleOpenItem(item);
                        }}
                        className="h-8 px-3.5 text-xs font-semibold bg-blue-600 hover:bg-blue-700 text-white gap-1.5"
                      >
                        Review &amp; Decide <ArrowRight className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Desktop Table Layout (>= lg) */}
            <div className="hidden lg:block w-full overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/75 text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
                    <th className="py-3 px-4 w-[18%]">Entity &amp; Reference</th>
                    <th className="py-3 px-4 w-[28%]">Title &amp; Summary</th>
                    <th className="py-3 px-4 w-[18%]">Stage</th>
                    <th className="py-3 px-4 w-[14%] hidden xl:table-cell">Submitted By &amp; Date</th>
                    <th className="py-3 px-4 text-right whitespace-nowrap">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs">
                  {requests.map((item) => {
                    const allowApprove = canInlineAction(item, 'APPROVE');
                    const allowReject = canInlineAction(item, 'REJECT');
                    const financeLocked = item.isFinanceRestricted && role !== 'FINANCE_MANAGER';

                    return (
                      <tr
                        key={`${item.entityType}-${item.id}`}
                        onClick={() => handleOpenItem(item)}
                        className="hover:bg-blue-50/40 transition-colors cursor-pointer align-top"
                      >
                        {/* Entity & Ref */}
                        <td className="py-3.5 px-4 font-medium text-slate-900">
                          <div className="flex items-start gap-2.5">
                            <div className="p-1.5 rounded-md bg-slate-100 border border-slate-200 shrink-0 mt-0.5">
                              {getEntityIcon(item.entityType)}
                            </div>
                            <div className="min-w-0">
                              <div className="font-semibold text-slate-900 hover:text-blue-600 transition break-all">
                                {item.referenceNumber}
                              </div>
                              <span className="text-[10px] text-slate-400 uppercase tracking-wider block mt-0.5">
                                {getApprovalEntityLabel(item.entityType)}
                              </span>
                            </div>
                          </div>
                        </td>

                        {/* Title & Summary */}
                        <td className="py-3.5 px-4">
                          <div className="font-medium text-slate-800 line-clamp-2" title={item.title}>
                            {item.title}
                          </div>
                          <div className="text-[11px] text-slate-500 line-clamp-2 mt-0.5" title={item.summary}>
                            {item.summary}
                          </div>
                          {item.amount !== undefined && item.amount !== 0 && (
                            <div className="text-[11px] font-semibold text-slate-900 mt-1">
                              Value: {item.amount.toLocaleString()} {item.currency || 'LKR'}
                            </div>
                          )}
                          <div className="xl:hidden mt-1 text-[10px] text-slate-400">
                            By <span className="text-slate-600 font-medium">{item.requestedBy.name}</span> •{' '}
                            {formatDateTime(item.requestedAt)}
                          </div>
                        </td>

                        {/* Stage */}
                        <td className="py-3.5 px-4">
                          <div className="font-medium text-slate-800 text-[11px] leading-snug">
                            {item.currentStage}
                          </div>
                          <span className="text-[10px] text-slate-400 block mt-0.5">
                            Stage {item.stageNumber} of {item.totalStages}
                          </span>
                        </td>

                        {/* Initiator & Date (xl+) */}
                        <td className="py-3.5 px-4 text-slate-600 hidden xl:table-cell">
                          <div className="text-[11px] font-medium text-slate-800">
                            {item.requestedBy.name}
                          </div>
                          <div className="text-[10px] text-slate-400 mt-0.5">
                            {formatDateTime(item.requestedAt)}
                          </div>
                        </td>

                        {/* Inline Actions + Review & Decide */}
                        <td className="py-3.5 px-4 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1.5">
                            {financeLocked && (
                              <span
                                className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-amber-50 border border-amber-200 text-amber-700 text-[11px] font-medium"
                                title="Finance Manager approval required"
                              >
                                <Lock className="h-3 w-3" /> Finance Exclusive
                              </span>
                            )}
                            {allowApprove && (
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={(e) => handleOpenInlineAction(e, item, 'APPROVE')}
                                className="h-7 px-2.5 text-xs font-semibold text-emerald-700 border-emerald-200 hover:bg-emerald-50 hover:text-emerald-800 gap-1"
                              >
                                <Check className="h-3 w-3" />
                                Approve
                              </Button>
                            )}
                            {allowReject && (
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={(e) => handleOpenInlineAction(e, item, 'REJECT')}
                                className="h-7 px-2.5 text-xs font-semibold text-rose-700 border-rose-200 hover:bg-rose-50 hover:text-rose-800 gap-1"
                              >
                                <X className="h-3 w-3" />
                                Reject
                              </Button>
                            )}
                            <Button
                              size="sm"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleOpenItem(item);
                              }}
                              className="h-7 px-3 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 gap-1.5 shadow-xs"
                            >
                              Review &amp; Decide
                              <ArrowRight className="h-3 w-3" />
                            </Button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </>
        )}

        {/* Pagination Bar */}
        <div className="border-t border-slate-200 px-4 py-3 flex flex-col sm:flex-row items-center justify-between gap-2 bg-white text-xs text-slate-500">
          <div>
            Page <strong>{page}</strong> of <strong>{totalPages}</strong> ({total} total items)
          </div>
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              disabled={page <= 1 || loading}
              onClick={() => setPage(page - 1)}
              className="h-7 text-xs"
            >
              <ChevronLeft className="h-3.5 w-3.5 mr-1" /> Previous
            </Button>
            <Button
              variant="outline"
              size="sm"
              disabled={page >= totalPages || loading}
              onClick={() => setPage(page + 1)}
              className="h-7 text-xs"
            >
              Next <ChevronRight className="h-3.5 w-3.5 ml-1" />
            </Button>
          </div>
        </div>
      </Card>

      {/* Inline Role Approval Action Modal */}
      {activeItem && dialogAction && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 backdrop-blur-xs p-4">
          <div className="bg-white rounded-xl shadow-xl border border-slate-200 w-full max-w-lg p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2">
                <div
                  className={cn(
                    'p-2 rounded-lg',
                    dialogAction === 'APPROVE'
                      ? 'bg-emerald-50 text-emerald-600'
                      : 'bg-rose-50 text-rose-600',
                  )}
                >
                  {dialogAction === 'APPROVE' ? (
                    <CheckCircle className="h-5 w-5" />
                  ) : (
                    <AlertTriangle className="h-5 w-5" />
                  )}
                </div>
                <div>
                  <h3 className="font-bold text-slate-900 text-base">
                    {dialogAction === 'APPROVE' ? 'Approve Request' : 'Reject Request'}
                  </h3>
                  <p className="text-xs text-slate-500">
                    {activeItem.referenceNumber} ({getApprovalEntityLabel(activeItem.entityType)})
                  </p>
                </div>
              </div>
              <button
                onClick={closeActionDialog}
                aria-label="Close modal"
                className="text-slate-400 hover:text-slate-600 p-1 rounded-md"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="bg-slate-50 p-3 rounded-lg border border-slate-200 text-xs space-y-1.5">
              <div className="flex justify-between gap-3">
                <span className="text-slate-500 shrink-0">Title:</span>
                <span className="font-semibold text-slate-800 text-right">{activeItem.title}</span>
              </div>
              <div className="flex justify-between gap-3">
                <span className="text-slate-500 shrink-0">Stage:</span>
                <span className="font-semibold text-slate-800 text-right">{activeItem.currentStage}</span>
              </div>
              {activeItem.amount !== undefined && activeItem.amount !== 0 && (
                <div className="flex justify-between gap-3">
                  <span className="text-slate-500 shrink-0">Amount:</span>
                  <span className="font-bold text-slate-900">
                    {activeItem.amount.toLocaleString()} {activeItem.currency || 'LKR'}
                  </span>
                </div>
              )}
            </div>

            {actionError && (
              <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-700 flex items-start gap-2">
                <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
                <span>{actionError}</span>
              </div>
            )}

            <div className="space-y-2">
              <label className="text-xs font-semibold text-slate-700 block">
                Decision Comment / Reason <span className="text-rose-500">*</span>
              </label>
              <textarea
                rows={3}
                value={actionComment}
                onChange={(e) => setActionComment(e.target.value)}
                placeholder={
                  dialogAction === 'APPROVE'
                    ? 'Enter approval remarks (min 3 characters)...'
                    : minCommentLength === 10
                      ? 'Enter recount / rejection notes (min 10 characters)...'
                      : 'Enter rejection reason (min 3 characters)...'
                }
                className="w-full p-2.5 text-xs rounded-lg border border-slate-200 focus:outline-hidden focus:ring-2 focus:ring-blue-500"
              />
              <p className="text-[11px] text-slate-400">
                Minimum {minCommentLength} characters. Recorded under your {role || 'USER'} audit identity.
              </p>
            </div>

            <div className="flex items-center justify-end gap-3 pt-2">
              <Button
                variant="outline"
                size="sm"
                onClick={closeActionDialog}
                disabled={submitting}
                className="text-xs"
              >
                Cancel
              </Button>
              <Button
                size="sm"
                onClick={handleConfirmInlineAction}
                disabled={submitting || actionComment.trim().length < minCommentLength}
                className={cn(
                  'text-xs font-semibold text-white',
                  dialogAction === 'APPROVE'
                    ? 'bg-emerald-600 hover:bg-emerald-700'
                    : 'bg-rose-600 hover:bg-rose-700',
                )}
              >
                {submitting
                  ? 'Submitting...'
                  : `Confirm ${dialogAction === 'APPROVE' ? 'Approval' : 'Rejection'}`}
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
