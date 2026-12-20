import { api, viewerRequest } from '../../lib/api.js';

export const notificationKeys = {
  inbox: (userId) => ['notifications', userId],
};

export function isViewerNotificationQuery({ queryKey }, viewerId) {
  return Boolean(viewerId && queryKey[0] === 'notifications' && queryKey[1] === viewerId);
}

export async function fetchNotifications({ signal }, viewerId) {
  const response = await api.get('/notifications', { signal, ...viewerRequest(viewerId) });
  return response.data;
}

export async function markNotificationRead(event, viewerId) {
  await api.put(
    `/notifications/${event.postId}/${event.type}/${event.id}/read`,
    undefined,
    viewerRequest(viewerId),
  );
}

export async function markAllNotificationsRead(viewerId) {
  await api.put('/notifications/read-all', undefined, viewerRequest(viewerId));
}
