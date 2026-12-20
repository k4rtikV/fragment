import { useLayoutEffect, useRef, useState } from 'react';
import { useViewGuard } from '../../hooks/useViewGuard.js';
import { useWrite, writeKey } from '../../hooks/useWrite.js';
import { Link } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { Ellipsis, Link2, MessageCircle, Pencil, Star, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { Avatar } from './Avatar.jsx';
import { ProfileLink } from './ProfileLink.jsx';
import { profileKeys } from '../profiles/profilesApi.js';
import { EditPostEditor } from './PostEditor.jsx';
import { BookmarkButton } from './BookmarkButton.jsx';
import { LikeButton } from './LikeButton.jsx';
import { LikeCount } from './LikeCount.jsx';
import { PostImage } from './PostImage.jsx';
import { notificationKeys } from '../notifications/notificationsApi.js';
import { commentKeys } from '../comments/commentsApi.js';
import { deletePost, postError, postKeys } from './postsApi.js';
import { timeLabel } from './postUtils.js';
import styles from './Posts.module.css';

export function PostCard({ post, user, onDeleted, detail = false }) {
  const ownsPost = Boolean(user && user.id === post.author.id);
  const menuRef = useRef(null);
  const cancelDeleteRef = useRef(null);
  const restoreOptionsFocus = useRef(false);
  const queryClient = useQueryClient();
  const [editing, setEditing] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const captureView = useViewGuard();
  const remove = useWrite(writeKey(user?.id, 'post-change', post.id), {
    mutationFn: () => deletePost(post.id, user.id),
    onSuccess: async (_result, isCurrent) => {
      queryClient.setQueriesData(
        { queryKey: postKeys.feed },
        (data) =>
          data && {
            ...data,
            pages: data.pages.map((page) => ({
              ...page,
              posts: page.posts.filter((item) => item.id !== post.id),
            })),
          },
      );
      if (isCurrent()) onDeleted?.();
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: postKeys.feed }),
        queryClient.invalidateQueries({ queryKey: postKeys.detail(post.id) }),
        queryClient.invalidateQueries({ queryKey: postKeys.likes(post.id) }),
        queryClient.invalidateQueries({ queryKey: commentKeys.list(post.id) }),
        queryClient.invalidateQueries({ queryKey: profileKeys.detail(post.author.username) }),
        queryClient.invalidateQueries({ queryKey: notificationKeys.inbox(user.id) }),
      ]);
      toast.success('Post deleted.');
    },
    onError: (error) => toast.error(postError(error)),
  });

  useLayoutEffect(() => {
    if (confirmDelete) {
      cancelDeleteRef.current?.focus({ preventScroll: true });
    } else if (!editing && restoreOptionsFocus.current) {
      restoreOptionsFocus.current = false;
      menuRef.current?.querySelector('summary')?.focus({ preventScroll: true });
    }
  }, [confirmDelete, editing]);

  function closeEditor() {
    restoreOptionsFocus.current = true;
    setEditing(false);
  }

  function cancelDelete() {
    restoreOptionsFocus.current = true;
    setConfirmDelete(false);
  }

  function closeMenu() {
    if (menuRef.current) menuRef.current.open = false;
  }

  async function copyLink() {
    const url = new URL(`/posts/${post.id}`, window.location.origin);
    try {
      await navigator.clipboard.writeText(url.href);
      toast.success('Post link copied.');
    } catch {
      toast.error('Could not copy the link. Open the post to copy its address.');
    }
  }

  return (
    <article
      className={`${styles.postCard}${ownsPost ? ` ${styles.ownPost}` : ''}`}
      aria-label={`Post by ${post.author.displayName}`}
    >
      <header className={styles.postHeader}>
        <Avatar name={post.author.displayName} username={post.author.username} />
        <div className={styles.author}>
          <div className={styles.authorTitle}>
            <strong>
              <ProfileLink username={post.author.username}>{post.author.displayName}</ProfileLink>
            </strong>
            {ownsPost && (
              <span className={styles.ownPostLabel}>
                <Star size={13} fill="currentColor" aria-hidden="true" />
                Your post
              </span>
            )}
          </div>
          <div className={styles.meta}>
            <ProfileLink username={post.author.username}>@{post.author.username}</ProfileLink>
            <span aria-hidden="true">·</span>
            {detail ? (
              <time dateTime={post.createdAt}>{timeLabel(post.createdAt)}</time>
            ) : (
              <Link to={`/posts/${post.id}`} aria-label="Open post">
                <time dateTime={post.createdAt}>{timeLabel(post.createdAt)}</time>
              </Link>
            )}
            {post.editedAt && <span>· Edited</span>}
          </div>
        </div>
        {ownsPost && !editing && (
          <details className={styles.menu} ref={menuRef} name="fragment-post-actions">
            <summary className={styles.iconButton} aria-label="Post options" title="Post options">
              <Ellipsis size={22} aria-hidden="true" />
            </summary>
            <div className={styles.menuPanel}>
              <button
                type="button"
                disabled={remove.isPending}
                onClick={() => {
                  closeMenu();
                  setConfirmDelete(false);
                  setEditing(true);
                }}
              >
                <Pencil size={16} aria-hidden="true" /> Edit post
              </button>
              <button
                type="button"
                className={styles.dangerText}
                disabled={remove.isPending}
                onClick={() => {
                  closeMenu();
                  setConfirmDelete(true);
                }}
              >
                <Trash2 size={16} aria-hidden="true" /> Delete post
              </button>
            </div>
          </details>
        )}
      </header>

      {editing && ownsPost ? (
        <EditPostEditor user={user} post={post} onCancel={closeEditor} />
      ) : (
        <>
          {post.text && (
            <p className={styles.postText} dir="auto">
              {post.text}
            </p>
          )}
          {post.image && (
            <PostImage
              key={post.image.url}
              image={post.image}
              authorName={post.author.displayName}
              detail={detail}
            />
          )}

          {confirmDelete && ownsPost && (
            <div className={styles.deletePrompt} role="group" aria-label="Confirm post deletion">
              <p>Delete this post? This cannot be undone.</p>
              <button
                ref={cancelDeleteRef}
                className={styles.secondaryButton}
                type="button"
                onClick={cancelDelete}
                disabled={remove.isPending}
              >
                Cancel
              </button>
              <button
                className={styles.dangerButton}
                type="button"
                onClick={() => remove.mutate(captureView())}
                disabled={remove.isPending}
              >
                {remove.isPending ? 'Deleting…' : 'Delete'}
              </button>
            </div>
          )}

          <footer className={styles.postFooter}>
            <div className={styles.engagementActions}>
              <div className={styles.likeGroup}>
                <LikeButton post={post} user={user} />
                <LikeCount post={post} />
              </div>
              {detail ? (
                <a
                  href="#comments"
                  className={`${styles.stat} ${styles.commentButton}`}
                  aria-label={`${post.commentsCount} comments`}
                >
                  <MessageCircle size={19} aria-hidden="true" /> {post.commentsCount}
                </a>
              ) : (
                <Link
                  to={`/posts/${post.id}#comments`}
                  className={`${styles.stat} ${styles.commentButton}`}
                  aria-label={`${post.commentsCount} comments, open post`}
                >
                  <MessageCircle size={19} aria-hidden="true" /> {post.commentsCount}
                </Link>
              )}
            </div>
            <div className={styles.utilityActions}>
              <BookmarkButton post={post} user={user} />
              <button
                type="button"
                className={styles.shareButton}
                onClick={copyLink}
                aria-label="Copy post link"
                title="Copy post link"
              >
                <Link2 size={19} aria-hidden="true" /> <span>Share</span>
              </button>
            </div>
          </footer>
        </>
      )}
    </article>
  );
}
