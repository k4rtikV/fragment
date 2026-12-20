import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Bell, Heart, MessageCircle, X } from 'lucide-react';
import { toast } from 'sonner';
import { authKey } from '../auth/authApi.js';
import { postError } from '../posts/postsApi.js';
import { timeLabel } from '../posts/postUtils.js';
import {
  fetchNotifications,
  markAllNotificationsRead,
  markNotificationRead,
  notificationKeys,
} from './notificationsApi.js';
import styles from './Notifications.module.css';

function NotificationsDialog({ query, mutation, close, triggerRef }) {
  const dialogRef = useRef(null);
  const closeRef = useRef(null);
  const backdropPressed = useRef(false);

  useLayoutEffect(() => {
    const dialog = dialogRef.current;
    const trigger = triggerRef.current;
    const previousOverflow = document.body.style.overflow;
    dialog.showModal();
    document.body.style.overflow = 'hidden';
    closeRef.current.focus();
    return () => {
      dialog.close();
      document.body.style.overflow = previousOverflow;
      if (trigger?.isConnected) trigger.focus({ preventScroll: true });
    };
  }, [triggerRef]);

  const events = query.isError ? [] : (query.data?.notifications ?? []);
  const unread = query.isError ? 0 : (query.data?.unreadCount ?? 0);

  return (
    <dialog
      ref={dialogRef}
      className={styles.panel}
      aria-labelledby="notifications-heading"
      onCancel={(event) => {
        event.preventDefault();
        close();
      }}
      onPointerDown={(event) => {
        backdropPressed.current = event.target === event.currentTarget;
      }}
      onClick={(event) => {
        if (backdropPressed.current && event.target === event.currentTarget) close();
        backdropPressed.current = false;
      }}
    >
      <div className={styles.content}>
        <header className={styles.heading}>
          <h2 id="notifications-heading">Notifications</h2>
          <button
            type="button"
            className={styles.markAll}
            disabled={!unread || mutation.isPending}
            onClick={() => mutation.mutate(null)}
          >
            Mark all read
          </button>
          <button
            ref={closeRef}
            type="button"
            className={styles.close}
            onClick={close}
            aria-label="Close notifications"
          >
            <X size={19} />
          </button>
        </header>
        {query.isPending ? (
          <p className={styles.state} role="status">
            Loading notifications…
          </p>
        ) : query.isError ? (
          <div className={styles.state} role="alert">
            <p>{postError(query.error)}</p>
            <button type="button" className={styles.markAll} onClick={() => query.refetch()}>
              Try again
            </button>
          </div>
        ) : !events.length ? (
          <div className={styles.state}>
            <Bell size={26} aria-hidden="true" />
            <strong>No notifications yet</strong>
            <p>Likes and comments on your posts will appear here.</p>
          </div>
        ) : (
          <ul className={styles.list}>
            {events.map((event) => (
              <li key={event.id}>
                <Link
                  to={`/posts/${event.postId}${event.type === 'comment' ? '#comments' : ''}`}
                  className={`${styles.item} ${!event.read ? styles.unread : ''}`}
                  onClick={(click) => {
                    if (
                      click.button !== 0 ||
                      click.metaKey ||
                      click.ctrlKey ||
                      click.altKey ||
                      click.shiftKey
                    )
                      return;
                    if (!event.read) mutation.mutate(event);
                    close();
                  }}
                >
                  <span
                    className={`${styles.eventIcon} ${event.type === 'like' ? styles.likeIcon : ''}`}
                  >
                    {event.type === 'like' ? (
                      <Heart size={18} aria-hidden="true" />
                    ) : (
                      <MessageCircle size={18} aria-hidden="true" />
                    )}
                  </span>
                  <span className={styles.eventText}>
                    <span>
                      <strong>{event.actor.displayName}</strong>{' '}
                      {event.type === 'like' ? 'liked your post.' : 'commented on your post.'}
                    </span>
                    <span className={styles.meta}>
                      @{event.actor.username} ·{' '}
                      <time dateTime={event.createdAt}>{timeLabel(event.createdAt)}</time>
                    </span>
                  </span>
                  {!event.read && <span className={styles.dot} aria-label="Unread" />}
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>
    </dialog>
  );
}

export function NotificationBell({ user }) {
  const queryClient = useQueryClient();
  const queryKey = notificationKeys.inbox(user.id);
  const triggerRef = useRef(null);
  const [open, setOpen] = useState(false);
  const inbox = useQuery({
    queryKey,
    queryFn: (context) => fetchNotifications(context, user.id),
    staleTime: 30_000,
    refetchInterval: 30_000,
    refetchIntervalInBackground: false,
    refetchOnWindowFocus: 'always',
    retry: (count, error) => ![401, 429].includes(error.response?.status) && count < 1,
  });
  const authRequired = inbox.error?.response?.status === 401;
  useEffect(() => {
    if (authRequired) void queryClient.invalidateQueries({ queryKey: authKey });
  }, [authRequired, queryClient]);

  const mutation = useMutation({
    mutationFn: (event) =>
      event ? markNotificationRead(event, user.id) : markAllNotificationsRead(user.id),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey, exact: true });
    },
    onError: async (error) => {
      toast.error(postError(error));
      if (error.response?.status === 401)
        await queryClient.invalidateQueries({ queryKey: authKey });
      await queryClient.invalidateQueries({ queryKey, exact: true });
    },
  });
  const count = inbox.isError ? 0 : (inbox.data?.unreadCount ?? 0);

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        className={styles.bell}
        aria-label={count ? `Notifications, ${count} unread` : 'Notifications'}
        aria-haspopup="dialog"
        aria-expanded={open}
        title="Notifications"
        onClick={() => {
          setOpen(true);
          void inbox.refetch();
        }}
      >
        <Bell size={19} aria-hidden="true" />
        {count > 0 && (
          <span className={styles.badge} aria-hidden="true">
            {count > 99 ? '99+' : count}
          </span>
        )}
      </button>
      {open && (
        <NotificationsDialog
          query={inbox}
          mutation={mutation}
          close={() => setOpen(false)}
          triggerRef={triggerRef}
        />
      )}
    </>
  );
}
