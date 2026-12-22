import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { notificationsApi } from './notifications.api';
import type {
  NotificationListResponse,
  UnreadCountResponse,
} from './notifications.types';

export const notificationKeys = {
  all: ['notifications'] as const,
  unreadCount: () => ['notifications', 'unread-count'] as const,
  list: (unreadOnly: boolean) => ['notifications', 'list', { unreadOnly }] as const,
};

export function useUnreadNotificationCount(options?: { enabled?: boolean }) {
  return useQuery({
    queryKey: notificationKeys.unreadCount(),
    queryFn: ({ signal }) => notificationsApi.getUnreadCount(signal),
    enabled: options?.enabled ?? true,
    refetchInterval: 60_000,
    refetchIntervalInBackground: false,
    refetchOnWindowFocus: true,
    staleTime: 30_000,
    retry: false,
  });
}

export function useNotificationsInfiniteList(options: {
  enabled: boolean;
  unreadOnly: boolean;
  limit?: number;
}) {
  const limit = options.limit ?? 15;
  return useInfiniteQuery<NotificationListResponse>({
    queryKey: notificationKeys.list(options.unreadOnly),
    queryFn: ({ pageParam, signal }) =>
      notificationsApi.list(
        {
          limit,
          unreadOnly: options.unreadOnly,
          cursor: typeof pageParam === 'string' ? pageParam : undefined,
        },
        signal,
      ),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (lastPage) => lastPage.nextCursor ?? undefined,
    enabled: options.enabled,
    staleTime: 15_000,
    retry: false,
  });
}

export function useMarkNotificationRead() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (id: string) => notificationsApi.markAsRead(id),
    onSuccess: (res) => {
      queryClient.setQueryData<UnreadCountResponse>(notificationKeys.unreadCount(), {
        unreadCount: res.unreadCount,
      });
      void queryClient.invalidateQueries({ queryKey: notificationKeys.all });
    },
  });
}

export function useMarkAllNotificationsRead(options?: { invalidateList?: boolean }) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: () => notificationsApi.markAllAsRead(),
    onSuccess: () => {
      queryClient.setQueryData<UnreadCountResponse>(notificationKeys.unreadCount(), {
        unreadCount: 0,
      });
      if (options?.invalidateList !== false) {
        void queryClient.invalidateQueries({ queryKey: notificationKeys.all });
      }
    },
  });
}
