export const maxNotifications = 100;

export function notificationView(event, readThrough) {
  return {
    id: String(event.id),
    postId: String(event.postId),
    type: event.type,
    actor: {
      username: event.username,
      displayName: event.displayName || event.username,
    },
    createdAt: event.createdAt,
    read: Boolean(
      event.read || (readThrough && new Date(event.createdAt) <= new Date(readThrough)),
    ),
  };
}
