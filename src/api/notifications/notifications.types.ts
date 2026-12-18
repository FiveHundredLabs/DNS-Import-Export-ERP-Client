export type NotificationCategory =
  | 'APPROVAL'
  | 'ORDER'
  | 'QUOTATION'
  | 'PURCHASING'
  | 'CUSTOMER'
  | 'INVENTORY'
  | 'INVOICE'
  | 'FINANCE'
  | 'POS'
  | 'WARRANTY'
  | 'COMMISSION';

export type NotificationSeverity = 'INFO' | 'WARNING' | 'ACTION_REQUIRED';

export interface NotificationItemDto {
  id: string;
  category: NotificationCategory;
  eventType: string;
  severity: NotificationSeverity;
  title: string;
  message: string;
  entityType: string | null;
  entityId: string | null;
  referenceNumber: string | null;
  actionUrl: string | null;
  readAt: string | null;
  createdAt: string;
}

export interface NotificationListResponse {
  items: NotificationItemDto[];
  nextCursor: string | null;
  unreadCount: number;
}

export interface UnreadCountResponse {
  unreadCount: number;
}

export interface MarkReadResponse {
  updated: number;
  unreadCount: number;
}
