import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  Award,
  Bell,
  CheckCircle2,
  ChevronDown,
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
  notificationKeys,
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

function normalizeNotificationActionUrl(actionUrl: string): string {
  // Normalize legacy backend `/delivery-notes/:id` links to the frontend `/inventory/delivery-notes/:id` route
  if (actionUrl === '/delivery-notes' || actionUrl.startsWith('/delivery-notes/')) {
    return `/inventory${actionUrl}`;
  }
  return actionUrl;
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
  const queryClient = useQueryClient();
  const { role } = useAuth();
  const [isOpen, setIsOpen] = useState(false);
  const [sessionUnreadCount, setSessionUnreadCount] = useState(0);
  const [canScrollDown, setCanScrollDown] = useState(false);
  const popoverRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const autoMarkedForSessionRef = useRef(false);

  const isNotificationsEnabled = Boolean(role && role !== 'SALES_REP');

  const unreadQuery = useUnreadNotificationCount({
    enabled: isNotificationsEnabled,
  });

  const listQuery = useNotificationsInfiniteList({
    enabled: isOpen && isNotificationsEnabled,
    unreadOnly: false,
    limit: 15,
  });

  const markReadMutation = useMarkNotificationRead();
  // Do not invalidate the open list immediately so newly opened unread items keep
  // their light-grey highlight during this session; invalidate when closing.
  const markAllReadMutation = useMarkAllNotificationsRead({ invalidateList: false });

  const unreadCount = unreadQuery.data?.unreadCount ?? 0;

  const closePopover = () => {
    setIsOpen(false);
    setSessionUnreadCount(0);
    if (autoMarkedForSessionRef.current) {
      autoMarkedForSessionRef.current = false;
      void queryClient.invalidateQueries({ queryKey: notificationKeys.list(false) });
    }
  };

  // Automatically mark unread notifications as read once the panel opens and list loads
  useEffect(() => {
    if (!isOpen || !isNotificationsEnabled) return;
    if (autoMarkedForSessionRef.current) return;
    if (!listQuery.isSuccess) return;

    const loadedUnread =
      listQuery.data?.pages.flatMap((p) => p.items).filter((i) => !i.readAt).length ?? 0;
    const effectiveUnread = Math.max(unreadCount, sessionUnreadCount, loadedUnread);

    if (effectiveUnread > 0) {
      autoMarkedForSessionRef.current = true;
      setSessionUnreadCount(effectiveUnread);
      markAllReadMutation.mutate();
    }
  }, [
    isOpen,
    isNotificationsEnabled,
    listQuery.isSuccess,
    listQuery.data,
    unreadCount,
    sessionUnreadCount,
    markAllReadMutation,
  ]);

  // Close on outside click or Escape
  useEffect(() => {
    function handlePointerDown(e: MouseEvent) {
      if (popoverRef.current && !popoverRef.current.contains(e.target as Node)) {
        closePopover();
      }
    }
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape' && isOpen) {
        closePopover();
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

  const hasMoreNotifications = notifications.length > 4 || Boolean(listQuery.hasNextPage);

  useEffect(() => {
    if (!isOpen) return;
    const el = listRef.current;
    if (el && el.scrollHeight > el.clientHeight) {
      const remaining = el.scrollHeight - el.scrollTop - el.clientHeight;
      setCanScrollDown(remaining > 6);
    } else {
      setCanScrollDown(notifications.length > 4);
    }
  }, [isOpen, notifications.length]);

  const handleListScroll = () => {
    const el = listRef.current;
    if (!el || el.scrollHeight <= el.clientHeight) return;
    const remaining = el.scrollHeight - el.scrollTop - el.clientHeight;
    setCanScrollDown(remaining > 6);
  };

  const handleScrollDown = () => {
    const el = listRef.current;
    if (!el) return;
    if (typeof el.scrollBy === 'function') {
      el.scrollBy({ top: 180, behavior: 'smooth' });
    } else {
      el.scrollTop += 180;
    }
  };

  if (!isNotificationsEnabled) {
    return null;
  }

  const handleToggle = () => {
    if (isOpen) {
      closePopover();
    } else {
      autoMarkedForSessionRef.current = false;
      setSessionUnreadCount(unreadCount);
      setIsOpen(true);
    }
  };

  const handleOpenNotification = (item: NotificationItemDto) => {
    if (!item.readAt && !autoMarkedForSessionRef.current) {
      markReadMutation.mutate(item.id);
    }
    if (item.actionUrl) {
      const targetUrl = normalizeNotificationActionUrl(item.actionUrl);
      const pathname = targetUrl.split('?')[0];
      if (role && !canAccessRoute(role, pathname)) {
        toast.error('You no longer have access to view this record.');
        return;
      }
      closePopover();
      navigate(targetUrl);
    }
  };

  const headerBadgeCount = Math.max(unreadCount, sessionUnreadCount);

  return (
    <div className={cn('relative', className)} ref={popoverRef}>
      {/* Header Toolbar Trigger Button */}
      <button
        type="button"
        onClick={handleToggle}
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
            onClick={closePopover}
            aria-hidden="true"
          />
          <div className="fixed inset-x-3 sm:inset-x-6 top-16 max-w-sm mx-auto md:mx-0 md:absolute md:inset-x-auto md:top-auto md:right-0 md:mt-2.5 md:w-96 rounded-2xl border border-slate-200/90 bg-white p-3 shadow-2xl shadow-slate-900/20 z-50 animate-in fade-in zoom-in-95 duration-150 text-slate-900 overscroll-contain">
            {/* Header */}
            <div className="flex items-center justify-between pb-2.5 px-1 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <h3 className="text-xs font-bold text-slate-900 tracking-tight">
                  ERP Activity & Alerts
                </h3>
                {headerBadgeCount > 0 && (
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-rose-100 text-rose-700 font-mono">
                    {headerBadgeCount > 99 ? '99+' : headerBadgeCount} new
                  </span>
                )}
              </div>
            </div>

            {/* Single Notifications List (capped to max 4 visible items at a time) */}
            <div className="relative mt-2">
              <div
                ref={listRef}
                data-testid="notifications-scroll-list"
                onScroll={handleListScroll}
                className={cn(
                  'space-y-1.5 max-h-[304px] overflow-y-auto overscroll-contain scroll-smooth',
                  hasMoreNotifications && 'pr-1',
                )}
                style={{ maxHeight: 'min(304px, calc(100vh - 10rem))' }}
              >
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
                    No notifications yet.
                  </div>
                ) : (
                  notifications.map((item) => {
                    const isUnread = !item.readAt;
                    return (
                      <div
                        key={item.id}
                        onClick={() => handleOpenNotification(item)}
                        className={cn(
                          'min-h-[70px] p-2.5 rounded-xl transition-colors flex items-start gap-2.5 cursor-pointer',
                          isUnread
                            ? 'bg-slate-100/80 hover:bg-slate-200/60'
                            : 'bg-white hover:bg-slate-50',
                        )}
                      >
                        <div className="mt-0.5 p-1.5 rounded-lg bg-white border border-slate-200/80 shrink-0 shadow-2xs">
                          {getCategoryIcon(item.category)}
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-2">
                            <p
                              className={cn(
                                'text-[12px] leading-4 truncate',
                                isUnread
                                  ? 'font-semibold text-slate-900'
                                  : 'font-medium text-slate-700',
                              )}
                            >
                              {item.title}
                            </p>
                            <span className="text-[10px] font-mono text-slate-400 shrink-0">
                              {formatRelativeTime(item.createdAt)}
                            </span>
                          </div>
                          <p className="text-[11px] text-slate-600 line-clamp-2 mt-0.5 leading-[16px]">
                            {item.message}
                          </p>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>

              {hasMoreNotifications && canScrollDown && (
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-x-0 bottom-0 h-7 bg-gradient-to-t from-white via-white/80 to-transparent rounded-b-xl"
                />
              )}
            </div>

            {hasMoreNotifications && (
              <div className="pt-2 mt-2 border-t border-slate-100 space-y-1">
                {notifications.length > 4 && canScrollDown && (
                  <button
                    type="button"
                    onClick={handleScrollDown}
                    className="w-full flex items-center justify-center gap-1.5 rounded-lg py-1 text-[11px] font-medium text-slate-500 hover:text-slate-700 hover:bg-slate-50 transition-colors cursor-pointer"
                  >
                    <ChevronDown className="h-3.5 w-3.5 text-slate-400" />
                    <span>
                      Scroll for more notifications ({notifications.length}
                      {listQuery.hasNextPage ? '+' : ''} total)
                    </span>
                  </button>
                )}

                {notifications.length > 4 && !canScrollDown && !listQuery.hasNextPage && (
                  <p className="py-0.5 text-center text-[11px] text-slate-400">
                    All {notifications.length} notifications shown
                  </p>
                )}

                {listQuery.hasNextPage && (
                  <button
                    type="button"
                    disabled={listQuery.isFetchingNextPage}
                    onClick={() => void listQuery.fetchNextPage()}
                    className="w-full rounded-lg py-1.5 text-center text-xs font-medium text-slate-600 hover:bg-slate-100 transition-colors cursor-pointer disabled:opacity-50"
                  >
                    {listQuery.isFetchingNextPage ? 'Loading older…' : 'Show older'}
                  </button>
                )}
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}
