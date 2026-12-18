import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  Award,
  Bell,
  Check,
  CheckCheck,
  CheckCircle2,
  Loader2,
  Package,
  Receipt,
  ShieldCheck,
  ShoppingCart,
  Truck,
  Users,
} from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '../../hooks/useAuth';
import { canAccessRoute } from '../../rules/permissions';
import {
  useMarkAllNotificationsRead,
  useMarkNotificationRead,
  useNotificationsInfiniteList,
  useUnreadNotificationCount,
} from '../../api/notifications/notifications.hooks';
import type {
  NotificationCategory,
  NotificationItemDto,
} from '../../api/notifications/notifications.types';
import { cn } from '../../utils/cn';

interface NotificationsPopoverProps {
  className?: string;
}

function formatRelativeTime(isoDate: string): string {
  const diffMs = Date.now() - new Date(isoDate).getTime();
  const minutes = Math.max(0, Math.floor(diffMs / 60_000));
  if (minutes < 1) return 'Just now';
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days}d ago`;
  return new Date(isoDate).toLocaleDateString('en-GB', {
    day: '2-digit',
    month: 'short',
  });
}

function getCategoryIcon(category: NotificationCategory) {
  switch (category) {
    case 'APPROVAL':
      return <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />;
    case 'ORDER':
    case 'QUOTATION':
      return <ShoppingCart className="h-3.5 w-3.5 text-indigo-600" />;
    case 'PURCHASING':
      return <Truck className="h-3.5 w-3.5 text-blue-600" />;
    case 'CUSTOMER':
      return <Users className="h-3.5 w-3.5 text-violet-600" />;
    case 'INVENTORY':
      return <Package className="h-3.5 w-3.5 text-amber-600" />;
    case 'INVOICE':
    case 'FINANCE':
    case 'POS':
      return <Receipt className="h-3.5 w-3.5 text-sky-600" />;
    case 'WARRANTY':
      return <ShieldCheck className="h-3.5 w-3.5 text-teal-600" />;
    case 'COMMISSION':
      return <Award className="h-3.5 w-3.5 text-amber-600" />;
    default:
      return <AlertTriangle className="h-3.5 w-3.5 text-slate-500" />;
  }
}

export function NotificationsPopover({ className }: NotificationsPopoverProps) {
  const navigate = useNavigate();
  const { role } = useAuth();
  const [isOpen, setIsOpen] = useState(false);
  const [unreadOnly, setUnreadOnly] = useState(false);
  const popoverRef = useRef<HTMLDivElement>(null);

  const isNotificationsEnabled = Boolean(role && role !== 'SALES_REP');

  const unreadQuery = useUnreadNotificationCount({
    enabled: isNotificationsEnabled,
  });

  const listQuery = useNotificationsInfiniteList({
    enabled: isOpen && isNotificationsEnabled,
    unreadOnly,
    limit: 15,
  });

  const markReadMutation = useMarkNotificationRead();
  const markAllReadMutation = useMarkAllNotificationsRead();

  // Close on outside click or Escape
  useEffect(() => {
    function handlePointerDown(e: MouseEvent) {
      if (popoverRef.current && !popoverRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    }
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape' && isOpen) {
        setIsOpen(false);
      }
    }
    if (isOpen) {
      document.addEventListener('mousedown', handlePointerDown);
      document.addEventListener('keydown', handleKeyDown);
    }
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen]);

  const notifications = useMemo<NotificationItemDto[]>(() => {
    return listQuery.data?.pages.flatMap((page) => page.items) ?? [];
  }, [listQuery.data]);

  const unreadCount = unreadQuery.data?.unreadCount ?? 0;

  if (!isNotificationsEnabled) {
    return null;
  }

  const handleOpenNotification = (item: NotificationItemDto) => {
    if (!item.readAt) {
      markReadMutation.mutate(item.id);
    }
    if (item.actionUrl) {
      const pathname = item.actionUrl.split('?')[0];
      if (role && !canAccessRoute(role, pathname)) {
        toast.error('You no longer have access to view this record.');
        return;
      }
      setIsOpen(false);
      navigate(item.actionUrl);
    }
  };

  return (
    <div className={cn('relative', className)} ref={popoverRef}>
      {/* Header Toolbar Trigger Button */}
      <button
        type="button"
        onClick={() => setIsOpen((prev) => !prev)}
        className={cn(
          'relative flex h-9 w-9 items-center justify-center rounded-lg text-primary-foreground/80 hover:bg-primary-foreground/15 hover:text-primary-foreground transition-all duration-150 focus:outline-none focus:ring-2 focus:ring-primary-foreground shrink-0 cursor-pointer',
          isOpen && 'bg-primary-foreground/20 text-primary-foreground',
        )}
        title="Notifications"
        aria-label={`Notifications${unreadCount > 0 ? ` (${unreadCount} unread)` : ''}`}
        aria-expanded={isOpen}
      >
        <Bell
          className="h-[17px] w-[17px] transition-transform duration-150 hover:scale-105"
          strokeWidth={1.5}
        />
        {unreadCount > 0 && (
          <span className="absolute -top-0.5 -right-0.5 flex min-w-[16px] h-4 items-center justify-center rounded-full bg-rose-500 px-1 text-[9px] font-bold text-white ring-2 ring-primary">
            {unreadCount > 99 ? '99+' : unreadCount}
          </span>
        )}
      </button>

      {/* Notifications Popover */}
      {isOpen && (
        <>
          <div
            className="fixed inset-0 bg-slate-900/40 backdrop-blur-xs z-40 md:hidden"
            onClick={() => setIsOpen(false)}
            aria-hidden="true"
          />
          <div className="fixed inset-x-3 sm:inset-x-6 top-16 max-w-sm mx-auto md:mx-0 md:absolute md:inset-x-auto md:top-auto md:right-0 md:mt-2.5 md:w-96 rounded-2xl border border-slate-200/90 bg-white p-3 shadow-2xl shadow-slate-900/20 z-50 animate-in fade-in zoom-in-95 duration-150 text-slate-900">
            {/* Header */}
            <div className="flex items-center justify-between pb-2.5 px-1 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <h3 className="text-xs font-bold text-slate-900 tracking-tight">
                  ERP Activity & Alerts
                </h3>
                {unreadCount > 0 && (
                  <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-full bg-rose-100 text-rose-700 font-mono">
                    {unreadCount} new
                  </span>
                )}
              </div>
              {unreadCount > 0 && (
                <button
                  type="button"
                  disabled={markAllReadMutation.isPending}
                  onClick={() => markAllReadMutation.mutate()}
                  className="text-[11px] font-medium text-slate-500 hover:text-slate-800 flex items-center gap-1 transition-colors cursor-pointer disabled:opacity-50"
                >
                  <CheckCheck className="h-3.5 w-3.5" />
                  <span>Mark all read</span>
                </button>
              )}
            </div>

            {/* Filter Toggle */}
            <div className="mt-2 flex items-center gap-1 rounded-lg bg-slate-100 p-0.5 text-[11px] font-medium">
              <button
                type="button"
                onClick={() => setUnreadOnly(false)}
                className={cn(
                  'flex-1 rounded-md py-1 transition-colors cursor-pointer',
                  !unreadOnly
                    ? 'bg-white text-slate-900 shadow-2xs font-semibold'
                    : 'text-slate-500 hover:text-slate-700',
                )}
              >
                All
              </button>
              <button
                type="button"
                onClick={() => setUnreadOnly(true)}
                className={cn(
                  'flex-1 rounded-md py-1 transition-colors cursor-pointer',
                  unreadOnly
                    ? 'bg-white text-slate-900 shadow-2xs font-semibold'
                    : 'text-slate-500 hover:text-slate-700',
                )}
              >
                Unread
              </button>
            </div>

            {/* Notifications List */}
            <div className="mt-2 divide-y divide-slate-100 max-h-84 overflow-y-auto">
              {listQuery.isLoading ? (
                <div className="flex items-center justify-center py-8 text-xs text-slate-500 gap-2">
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>Loading notifications…</span>
                </div>
              ) : listQuery.isError ? (
                <div className="py-8 text-center text-xs text-rose-600">
                  Failed to load notifications.
                </div>
              ) : notifications.length === 0 ? (
                <div className="py-8 text-center text-xs text-slate-500">
                  {unreadOnly
                    ? 'You are all caught up! No unread notifications.'
                    : 'No notifications yet.'}
                </div>
              ) : (
                notifications.map((item) => {
                  const isUnread = !item.readAt;
                  return (
                    <div
                      key={item.id}
                      onClick={() => handleOpenNotification(item)}
                      className={cn(
                        'py-2.5 px-2 rounded-lg transition-colors flex items-start gap-2.5 cursor-pointer group',
                        isUnread
                          ? 'bg-primary/5 hover:bg-primary/10'
                          : 'hover:bg-slate-50 opacity-85',
                      )}
                    >
                      <div className="mt-0.5 p-1.5 rounded-md bg-white border border-slate-200/80 shrink-0 shadow-2xs">
                        {getCategoryIcon(item.category)}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-start justify-between gap-1.5">
                          <p
                            className={cn(
                              'text-[12px] leading-snug',
                              isUnread
                                ? 'font-semibold text-slate-900'
                                : 'font-medium text-slate-700',
                            )}
                          >
                            {item.title}
                          </p>
                          <span className="text-[10px] font-mono text-slate-400 shrink-0 mt-0.5">
                            {formatRelativeTime(item.createdAt)}
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-600 line-clamp-2 mt-0.5 leading-relaxed">
                          {item.message}
                        </p>
                        <div className="mt-1 flex items-center justify-between gap-2">
                          {item.referenceNumber ? (
                            <span className="inline-flex items-center rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-mono text-slate-600">
                              {item.referenceNumber}
                            </span>
                          ) : (
                            <span />
                          )}
                          {isUnread && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                markReadMutation.mutate(item.id);
                              }}
                              className="inline-flex items-center gap-0.5 text-[10px] font-medium text-primary hover:underline cursor-pointer"
                            >
                              <Check className="h-3 w-3" />
                              Mark read
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            {listQuery.hasNextPage && (
              <div className="pt-2 mt-1 border-t border-slate-100">
                <button
                  type="button"
                  disabled={listQuery.isFetchingNextPage}
                  onClick={() => void listQuery.fetchNextPage()}
                  className="w-full rounded-lg py-1.5 text-center text-xs font-medium text-slate-600 hover:bg-slate-100 transition-colors cursor-pointer disabled:opacity-50"
                >
                  {listQuery.isFetchingNextPage ? 'Loading older…' : 'Show older'}
                </button>
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}
