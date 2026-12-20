import { useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Ellipsis, Link2, MessageCircle, Pencil, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { Avatar } from './Avatar.jsx';
import { ProfileLink } from './ProfileLink.jsx';
import { profileKeys } from '../profiles/profilesApi.js';
import { PostEditor } from './PostEditor.jsx';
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
  const ownsPost = user?.id === post.author.id;
  const menuRef = useRef(null);
  const queryClient = useQueryClient();
  const [editing, setEditing] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const remove = useMutation({
    mutationFn: () => deletePost(post.id),
    onSuccess: async () => {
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
      onDeleted?.();
      queryClient.removeQueries({ queryKey: postKeys.detail(post.id) });
      queryClient.removeQueries({ queryKey: postKeys.likes(post.id) });
      queryClient.removeQueries({ queryKey: commentKeys.list(post.id) });
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: postKeys.feed }),
        queryClient.invalidateQueries({ queryKey: profileKeys.detail(post.author.username) }),
        queryClient.invalidateQueries({ queryKey: notificationKeys.inbox(user.id) }),
      ]);
      toast.success('Post deleted.');
    },
    onError: (error) => toast.error(postError(error)),
  });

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
    <article className={styles.postCard} aria-label={`Post by ${post.author.displayName}`}>
      <header className={styles.postHeader}>
        <Avatar name={post.author.displayName} username={post.author.username} />
        <div className={styles.author}>
          <strong>
            <ProfileLink username={post.author.username}>{post.author.displayName}</ProfileLink>
          </strong>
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
          <details className={styles.menu} ref={menuRef}>
            <summary className={styles.iconButton} aria-label="Post options">
              <Ellipsis size={22} />
            </summary>
            <div className={styles.menuPanel}>
              <button
                type="button"
                onClick={() => {
                  closeMenu();
                  setConfirmDelete(false);
                  setEditing(true);
                }}
              >
                <Pencil size={16} /> Edit post
              </button>
              <button
                type="button"
                className={styles.dangerText}
                onClick={() => {
                  closeMenu();
                  setConfirmDelete(true);
                }}
              >
                <Trash2 size={16} /> Delete post
              </button>
            </div>
          </details>
        )}
      </header>

      {editing && ownsPost ? (
        <PostEditor user={user} post={post} onCancel={() => setEditing(false)} />
      ) : (
        <>
          {post.text && <p className={styles.postText}>{post.text}</p>}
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
                className={styles.secondaryButton}
                type="button"
                onClick={() => setConfirmDelete(false)}
                disabled={remove.isPending}
              >
                Cancel
              </button>
              <button
                className={styles.dangerButton}
                type="button"
                onClick={() => remove.mutate()}
                disabled={remove.isPending}
              >
                {remove.isPending ? 'Deleting…' : 'Delete'}
              </button>
            </div>
          )}

          <footer className={styles.postFooter}>
            <div className={styles.likeGroup}>
              <LikeButton post={post} user={user} />
              <LikeCount post={post} />
            </div>
            {detail ? (
              <a
                href="#comments"
                className={styles.stat}
                aria-label={`${post.commentsCount} comments`}
              >
                <MessageCircle size={19} /> {post.commentsCount}
              </a>
            ) : (
              <Link
                to={`/posts/${post.id}#comments`}
                className={styles.stat}
                aria-label={`${post.commentsCount} comments, open post`}
              >
                <MessageCircle size={19} /> {post.commentsCount}
              </Link>
            )}
            <BookmarkButton post={post} user={user} />
            <button
              type="button"
              className={styles.shareButton}
              onClick={copyLink}
              aria-label="Copy post link"
              title="Copy post link"
            >
              <Link2 size={19} /> <span>Share</span>
            </button>
          </footer>
        </>
      )}
    </article>
  );
}
