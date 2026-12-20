import { api } from '../../lib/api.js';

export const notificationKeys = {
  inbox: (userId) => ['notifications', userId],
};

export function isViewerNotificationQuery({ queryKey }, viewerId) {
  return Boolean(viewerId && queryKey[0] === 'notifications' && queryKey[1] === viewerId);
}

export async function fetchNotifications({ signal }) {
  const response = await api.get('/notifications', { signal });
  return response.data;
}

export async function markNotificationRead(event) {
  await api.put(`/notifications/${event.postId}/${event.type}/${event.id}/read`);
}

export async function markAllNotificationsRead() {
  await api.put('/notifications/read-all');
}
