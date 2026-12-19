import api from '../lib/axios';
import type { BackendNotificationResponse, PageResponse } from '../types/api';

/**
 * Customer-portal API helpers.
 *
 * This module deliberately reuses the single shared Axios instance from
 * `lib/axios` so the existing auth interceptor, base URL, timeout and 401
 * handling continue to apply. No new Axios instance or backend endpoint is
 * introduced.
 *
 * The notification service currently returns all notifications without
 * customer scoping, so the portal cross-references notification.deliveryId
 * against the authenticated customer's own deliveries before rendering.
 */
export const customerNotificationApi = {
  list: (page = 0, size = 100) =>
    api.get<PageResponse<BackendNotificationResponse>>('/api/v1/notifications', {
      params: { page, size },
    }),

  markRead: (id: string) =>
    api.patch<{ message: string }>(`/api/v1/notifications/${id}/read`),

  markAllRead: () =>
    api.post<{ message: string }>('/api/v1/notifications/read-all'),

  dismiss: (id: string) => api.delete(`/api/v1/notifications/${id}`),
};
