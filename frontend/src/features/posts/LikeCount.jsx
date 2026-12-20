import { useId, useLayoutEffect, useRef, useState } from 'react';
import { useInfiniteQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { X } from 'lucide-react';
import { Avatar } from './Avatar.jsx';
import { profilePath } from './ProfileLink.jsx';
import { fetchPostLikes, postError, postKeys } from './postsApi.js';
import styles from './Posts.module.css';
import dialogStyles from './LikesDialog.module.css';

function LikesDialog({ postId, onClose, triggerRef }) {
  const dialogRef = useRef(null);
  const closeRef = useRef(null);
  const backdropPressed = useRef(false);
  const titleId = useId();
  const query = useInfiniteQuery({
    queryKey: postKeys.likes(postId),
    queryFn: (context) => fetchPostLikes(postId, context),
    initialPageParam: null,
    getNextPageParam: (page) => page.nextCursor ?? undefined,
    staleTime: 0,
    retry: (count, error) => ![400, 404].includes(error.response?.status) && count < 1,
  });
  // The list is public. Deduplicate in case a like changes between page requests.
  const seen = new Set();
  const likes = (query.data?.pages.flatMap((page) => page.likes) ?? []).filter((like) => {
    if (seen.has(like.id)) return false;
    seen.add(like.id);
    return true;
  });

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

  return (
    <dialog
      ref={dialogRef}
      className={dialogStyles.dialog}
      aria-labelledby={titleId}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onPointerDown={(event) => {
        backdropPressed.current = event.target === event.currentTarget;
      }}
      onClick={(event) => {
        if (backdropPressed.current && event.target === event.currentTarget) onClose();
        backdropPressed.current = false;
      }}
    >
      <div className={dialogStyles.panel}>
        <header className={dialogStyles.heading}>
          <h2 id={titleId}>Likes</h2>
          <button
            ref={closeRef}
            className={styles.iconButton}
            type="button"
            aria-label="Close likes"
            onClick={onClose}
          >
            <X size={19} aria-hidden="true" />
          </button>
        </header>
        {query.isPending ||
        (query.isFetching && !query.isFetchingNextPage && !query.isFetchedAfterMount) ? (
          <p className={dialogStyles.status} role="status">
            Loading likes…
          </p>
        ) : query.isError && !query.isFetchNextPageError ? (
          <div className={dialogStyles.status} role="alert">
            <p>{postError(query.error)}</p>
            <button
              type="button"
              className={styles.secondaryButton}
              onClick={() => query.refetch()}
            >
              Retry
            </button>
          </div>
        ) : !likes.length ? (
          <p className={dialogStyles.status}>No likes yet.</p>
        ) : (
          <ul className={dialogStyles.list}>
            {likes.map((like) => (
              <li key={like.id}>
                <Link
                  to={profilePath(like.username)}
                  className={dialogStyles.person}
                  onClick={onClose}
                >
                  <Avatar name={like.displayName} />
                  <span className={dialogStyles.identity}>
                    <strong>{like.displayName}</strong>
                    <span>@{like.username}</span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
        {query.hasNextPage && (!query.isError || query.isFetchNextPageError) && (
          <button
            type="button"
            className={styles.loadMore}
            disabled={query.isFetching}
            onClick={() => query.fetchNextPage()}
          >
            {query.isFetchingNextPage
              ? 'Loading…'
              : query.isFetchNextPageError
                ? 'Retry loading likes'
                : 'Load more likes'}
          </button>
        )}
      </div>
    </dialog>
  );
}

export function LikeCount({ post }) {
  const [open, setOpen] = useState(false);
  const triggerRef = useRef(null);
  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        className={`${styles.likeCount} ${post.likedByMe ? styles.liked : ''}`}
        aria-label={`View likes, ${post.likesCount} total`}
        aria-haspopup="dialog"
        title="View users who liked this post"
        onClick={() => setOpen(true)}
      >
        {post.likesCount}
      </button>
      {open && (
        <LikesDialog postId={post.id} triggerRef={triggerRef} onClose={() => setOpen(false)} />
      )}
    </>
  );
}
