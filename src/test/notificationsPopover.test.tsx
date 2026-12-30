import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { NotificationsPopover } from '../components/header/NotificationsPopover';
import type { NotificationItemDto } from '../api/notifications/notifications.types';

const mockNavigate = vi.fn();
const mockMarkAllMutate = vi.fn();
const mockFetchNextPage = vi.fn();

let mockItems: NotificationItemDto[] = [];
let mockUnreadCount = 0;
let mockHasNextPage = false;

vi.mock('react-router-dom', async () => {
  const actual = await vi.importActual('react-router-dom');
  return {
    ...actual,
    useNavigate: () => mockNavigate,
  };
});

vi.mock('../hooks/useAuth', () => ({
  useAuth: () => ({
    role: 'DIRECTOR',
    currentUser: { id: 'u-1', name: 'Director User', role: 'DIRECTOR' },
  }),
}));

vi.mock('../api/notifications/notifications.hooks', () => ({
  notificationKeys: {
    all: ['notifications'],
    unreadCount: () => ['notifications', 'unread-count'],
    list: (unreadOnly: boolean) => ['notifications', 'list', { unreadOnly }],
  },
  useUnreadNotificationCount: () => ({
    data: { unreadCount: mockUnreadCount },
  }),
  useNotificationsInfiniteList: () => ({
    isLoading: false,
    isError: false,
    isSuccess: true,
    hasNextPage: mockHasNextPage,
    isFetchingNextPage: false,
    fetchNextPage: mockFetchNextPage,
    data: {
      pages: [{ items: mockItems, nextCursor: mockHasNextPage ? 'cursor-2' : null }],
    },
  }),
  useMarkNotificationRead: () => ({ mutate: vi.fn() }),
  useMarkAllNotificationsRead: () => ({ mutate: mockMarkAllMutate }),
}));

function buildNotifications(count: number): NotificationItemDto[] {
  return Array.from({ length: count }, (_, idx) => ({
    id: `notif-${idx + 1}`,
    category: 'APPROVAL',
    title: `Notification ${idx + 1}`,
    message: `Detailed update message for notification item #${idx + 1}.`,
    actionUrl: '/approvals',
    readAt: idx < 2 ? null : '2026-12-30T10:00:00Z',
    createdAt: '2026-12-30T12:00:00Z',
  })) as NotificationItemDto[];
}

function renderPopover() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter>
        <NotificationsPopover />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe('NotificationsPopover compact 4-item scroll behavior', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockItems = [];
    mockUnreadCount = 0;
    mockHasNextPage = false;
  });

  it('caps list height to 4 visible notifications, enables contained smooth vertical scroll, and shows scroll indicator when > 4 notifications exist', () => {
    mockItems = buildNotifications(7);
    mockUnreadCount = 2;

    renderPopover();
    fireEvent.click(screen.getByRole('button', { name: /notifications/i }));

    const scrollContainer = screen.getByTestId('notifications-scroll-list');
    expect(scrollContainer.className).toContain('max-h-[304px]');
    expect(scrollContainer.className).toContain('overflow-y-auto');
    expect(scrollContainer.className).toContain('overscroll-contain');
    expect(scrollContainer.className).toContain('scroll-smooth');

    // Clear indication that additional notifications can be viewed by scrolling
    expect(screen.getByText(/Scroll for more notifications \(7 total\)/i)).toBeInTheDocument();

    // Auto mark-all-read on open remains intact
    expect(mockMarkAllMutate).toHaveBeenCalledTimes(1);

    // Scrolling to the bottom updates the indicator cleanly
    Object.defineProperty(scrollContainer, 'scrollHeight', { value: 520, configurable: true });
    Object.defineProperty(scrollContainer, 'clientHeight', { value: 304, configurable: true });
    Object.defineProperty(scrollContainer, 'scrollTop', { value: 216, configurable: true });
    fireEvent.scroll(scrollContainer);

    expect(screen.queryByText(/Scroll for more notifications/i)).not.toBeInTheDocument();
    expect(screen.getByText(/All 7 notifications shown/i)).toBeInTheDocument();
  });

  it('does not display the scroll indicator when 4 or fewer notifications are available', () => {
    mockItems = buildNotifications(4);
    mockUnreadCount = 2;

    renderPopover();
    fireEvent.click(screen.getByRole('button', { name: /notifications/i }));

    expect(screen.getByTestId('notifications-scroll-list')).toBeInTheDocument();
    expect(screen.queryByText(/Scroll for more notifications/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/All 4 notifications shown/i)).not.toBeInTheDocument();
  });

  it('preserves Show older pagination action and notification navigation click behavior', () => {
    mockItems = buildNotifications(6);
    mockHasNextPage = true;

    renderPopover();
    fireEvent.click(screen.getByRole('button', { name: /notifications/i }));

    expect(screen.getByText(/Scroll for more notifications \(6\+ total\)/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /show older/i }));
    expect(mockFetchNextPage).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByText('Notification 1'));
    expect(mockNavigate).toHaveBeenCalledWith('/approvals');
  });
});
