import { ApiError } from '../utils/apiError.js';
import { notificationView, maxNotifications } from '../utils/notifications.js';
import { requirePostId } from '../utils/postCursor.js';

export function createNotificationController({ users, posts }) {
  return {
    async list(request, response) {
      const user = request.auth.user;
      const events = await posts.listNotifications(user._id);
      const notifications = events
        .slice(0, maxNotifications)
        .map((event) => notificationView(event, user.notificationsReadThrough));
      response.set('Cache-Control', 'no-store');
      response.json({
        notifications,
        unreadCount: notifications.filter((event) => !event.read).length,
      });
    },

    async markRead(request, response) {
      const postId = requirePostId(request.params.postId);
      const { id, type } = request.params;
      if (!/^[a-f0-9]{24}$/i.test(id) || !['like', 'comment'].includes(type)) {
        throw new ApiError(400, 'INVALID_NOTIFICATION', 'Invalid notification.');
      }
      const found = await posts.markNotificationRead({
        authorId: request.auth.user._id,
        postId,
        type,
        id,
      });
      if (!found) throw new ApiError(404, 'NOTIFICATION_NOT_FOUND', 'Notification not found.');
      response.set('Cache-Control', 'no-store');
      response.status(204).end();
    },

    async markAllRead(request, response) {
      await users.markNotificationsRead(request.auth.user._id, new Date());
      response.set('Cache-Control', 'no-store');
      response.status(204).end();
    },
  };
}
