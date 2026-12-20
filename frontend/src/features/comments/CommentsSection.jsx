import { useLayoutEffect, useRef, useState } from 'react';
import { useViewGuard } from '../../hooks/useViewGuard.js';
import { useWrite, writeKey } from '../../hooks/useWrite.js';
import { GuestAction } from '../auth/GuestAction.jsx';
import { useInfiniteQuery, useQueryClient } from '@tanstack/react-query';
import { LoaderCircle, Send, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { authKey } from '../auth/authApi.js';
import { Avatar } from '../posts/Avatar.jsx';
import { ProfileLink } from '../posts/ProfileLink.jsx';
import { postError } from '../posts/postsApi.js';
import { timeLabel } from '../posts/postUtils.js';
import {
  commentKeys,
  fetchComments,
  createComment,
  deleteComment,
  refreshComments,
} from './commentsApi.js';
import postStyles from '../posts/Posts.module.css';
import styles from './Comments.module.css';

import { maxCommentLength, textIssue } from '../../../../shared/inputPolicy.js';

function CommentComposer({ postId, user }) {
  const [text, setText] = useState('');
  const [error, setError] = useState(null);
  const validationError = text.trim() ? textIssue(text, maxCommentLength) : null;
  const queryClient = useQueryClient();
  const captureView = useViewGuard();
  const mutation = useWrite(writeKey(user.id, 'comment', postId), {
    mutationFn: ({ text }) => createComment({ id: postId, text, viewerId: user.id }),
    onSuccess: async () => {
      setText('');
      setError(null);
      await refreshComments(queryClient, postId);
    },
    onError: async (error, { isCurrent }) => {
      if (isCurrent()) setError(postError(error));
      else toast.error(postError(error));
      if (error.response?.status === 401)
        await queryClient.invalidateQueries({ queryKey: authKey });
    },
  });

  function submit(event) {
    event.preventDefault();
    if (text.trim() && !validationError && !mutation.isPending)
      mutation.mutate({ text: text.trim(), isCurrent: captureView() });
  }

  return (
    <form className={styles.composer} onSubmit={submit} aria-busy={mutation.isPending}>
      <label htmlFor="comment-text">Write a comment</label>
      <textarea
        id="comment-text"
        aria-describedby="comment-text-length"
        value={text}
        onChange={(event) => {
          setText(event.target.value);
          setError(null);
        }}
        placeholder="Join the conversation…"
        rows={3}
        dir="auto"
        aria-invalid={Boolean(validationError)}
        maxLength={maxCommentLength}
        disabled={mutation.isPending}
      />
      {(error || validationError) && (
        <p className={postStyles.error} role="alert">
          {error || validationError}
        </p>
      )}
      <div className={styles.composerFooter}>
        <span id="comment-text-length" className={postStyles.characterCount}>
          {text.length}/{maxCommentLength}
        </span>
        <button
          className={postStyles.primaryButton}
          type="submit"
          disabled={!text.trim() || Boolean(validationError) || mutation.isPending}
        >
          {mutation.isPending ? (
            <LoaderCircle className={postStyles.spinner} size={17} />
          ) : (
            <Send size={17} aria-hidden="true" />
          )}
          {mutation.isPending ? 'Posting…' : 'Comment'}
        </button>
      </div>
    </form>
  );
}

function CommentItem({ comment, postId, user }) {
  const [confirm, setConfirm] = useState(false);
  const deleteRef = useRef(null);
  const cancelRef = useRef(null);
  const restoreFocus = useRef(false);

  useLayoutEffect(() => {
    if (confirm) cancelRef.current?.focus({ preventScroll: true });
    else if (restoreFocus.current) {
      restoreFocus.current = false;
      deleteRef.current?.focus({ preventScroll: true });
    }
  }, [confirm]);

  function closeConfirmation() {
    restoreFocus.current = true;
    setConfirm(false);
  }
  const queryClient = useQueryClient();
  const ownsComment = user?.id === comment.author.id;
  const mutation = useWrite(writeKey(user?.id, 'delete-comment', comment.id), {
    mutationFn: () => deleteComment({ id: postId, commentId: comment.id, viewerId: user.id }),
    onSuccess: async () => {
      // Refetch the paginated list and the post count together; avoid stale loaded pages.
      await refreshComments(queryClient, postId);
      toast.success('Comment deleted.');
    },
    onError: async (error) => {
      closeConfirmation();
      toast.error(postError(error));
      if (error.response?.status === 401)
        await queryClient.invalidateQueries({ queryKey: authKey });
      await refreshComments(queryClient, postId);
    },
  });

  return (
    <article className={styles.comment} aria-label={`Comment by ${comment.author.displayName}`}>
      <Avatar name={comment.author.displayName} username={comment.author.username} />
      <div className={styles.commentContent}>
        <header className={styles.commentHeader}>
          <div className={postStyles.author}>
            <strong>
              <ProfileLink username={comment.author.username}>
                {comment.author.displayName}
              </ProfileLink>
            </strong>
            <div className={postStyles.meta}>
              <ProfileLink username={comment.author.username}>
                @{comment.author.username}
              </ProfileLink>
              <span aria-hidden="true">·</span>
              <time dateTime={comment.createdAt}>{timeLabel(comment.createdAt)}</time>
            </div>
          </div>
          {ownsComment && !confirm && (
            <button
              type="button"
              ref={deleteRef}
              className={styles.deleteIcon}
              aria-label="Delete own comment"
              title="Delete comment"
              disabled={mutation.isPending}
              onClick={() => setConfirm(true)}
            >
              <Trash2 size={17} aria-hidden="true" />
            </button>
          )}
        </header>
        <p className={styles.commentText} dir="auto">
          {comment.text}
        </p>
        {ownsComment && confirm && (
          <div
            className={postStyles.deletePrompt}
            role="group"
            aria-label="Confirm comment deletion"
          >
            <p>Delete this comment?</p>
            <button
              type="button"
              ref={cancelRef}
              className={postStyles.secondaryButton}
              disabled={mutation.isPending}
              onClick={closeConfirmation}
            >
              Cancel
            </button>
            <button
              type="button"
              className={postStyles.dangerButton}
              disabled={mutation.isPending}
              onClick={() => mutation.mutate()}
            >
              {mutation.isPending ? 'Deleting…' : 'Delete'}
            </button>
          </div>
        )}
      </div>
    </article>
  );
}

export function CommentsSection({ post, user }) {
  const result = useInfiniteQuery({
    queryKey: commentKeys.list(post.id),
    queryFn: (context) => fetchComments(post.id, context),
    initialPageParam: null,
    getNextPageParam: (page) => page.nextCursor ?? undefined,
    retry: (count, error) =>
      error.response?.status !== 404 && error.response?.status !== 400 && count < 1,
  });
  const comments = result.data?.pages.flatMap((page) => page.comments) ?? [];
  return (
    <section className={styles.section} id="comments" aria-labelledby="comments-title">
      <h2 id="comments-title">
        Comments <span>({post.commentsCount})</span>
      </h2>
      {user ? (
        <CommentComposer key={user.id} postId={post.id} user={user} />
      ) : (
        <div className={styles.guestPrompt}>
          <GuestAction
            action="comment"
            returnTo={`/posts/${post.id}#comments`}
            className={styles.guestLink}
            aria-label="Sign in to comment"
          >
            Sign in
          </GuestAction>{' '}
          to join the conversation.
        </div>
      )}
      {result.isPending ? (
        <p className={styles.status} role="status">
          <LoaderCircle className={postStyles.spinner} size={18} /> Loading comments…
        </p>
      ) : result.isError && !comments.length ? (
        <div className={styles.status} role="alert">
          {postError(result.error)}
          <button
            className={postStyles.secondaryButton}
            type="button"
            onClick={() => result.refetch()}
          >
            Retry
          </button>
        </div>
      ) : !comments.length ? (
        <p className={styles.status}>No comments yet.</p>
      ) : (
        <div className={styles.list}>
          {comments.map((comment) => (
            <CommentItem key={comment.id} comment={comment} postId={post.id} user={user} />
          ))}
          {result.hasNextPage && (
            <button
              className={postStyles.loadMore}
              type="button"
              disabled={result.isFetchingNextPage}
              onClick={() => result.fetchNextPage()}
            >
              {result.isFetchingNextPage
                ? 'Loading…'
                : result.isFetchNextPageError
                  ? 'Retry loading comments'
                  : 'Load more comments'}
            </button>
          )}
        </div>
      )}
    </section>
  );
}
