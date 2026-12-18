import { apiGet, apiPatch, apiPost } from '../client';
import type {
  MarkReadResponse,
  NotificationListResponse,
  UnreadCountResponse,
} from './notifications.types';

export interface ListNotificationsParams {
  limit?: number;
  cursor?: string;
  unreadOnly?: boolean;
}

export const notificationsApi = {
  getUnreadCount: (signal?: AbortSignal) =>
    apiGet<UnreadCountResponse>('/notifications/unread-count', { signal }),

  list: (params: ListNotificationsParams = {}, signal?: AbortSignal) =>
    apiGet<NotificationListResponse>('/notifications', {
      params: {
        limit: params.limit ?? 15,
        ...(params.cursor ? { cursor: params.cursor } : {}),
        ...(params.unreadOnly ? { unreadOnly: true } : {}),
      },
      signal,
    }),

  markAsRead: (id: string) => apiPatch<MarkReadResponse>(`/notifications/${id}/read`),

  markAllAsRead: () => apiPost<MarkReadResponse>('/notifications/mark-all-read'),
};
