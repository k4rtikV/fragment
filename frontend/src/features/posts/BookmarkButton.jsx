import { useWrite, writeKey } from '../../hooks/useWrite.js';
import { GuestAction } from '../auth/GuestAction.jsx';
import { useQueryClient } from '@tanstack/react-query';
import { Bookmark } from 'lucide-react';
import { toast } from 'sonner';
import { authKey } from '../auth/authApi.js';
import {
  isViewerPostQuery,
  postError,
  postKeys,
  refreshPostQueries,
  setPostBookmark,
} from './postsApi.js';
import styles from './Posts.module.css';

export function BookmarkButton({ post, user }) {
  const queryClient = useQueryClient();
  const mutation = useWrite(writeKey(user?.id, 'bookmark', post.id), {
    mutationFn: (bookmarked) => setPostBookmark({ id: post.id, viewerId: user?.id, bookmarked }),
    onSuccess: async ({ bookmarkedByMe }) => {
      const apply = (item) => (item?.id === post.id ? { ...item, bookmarkedByMe } : item);
      queryClient.setQueriesData(
        {
          queryKey: postKeys.detail(post.id),
          predicate: (query) => isViewerPostQuery(query, user.id),
        },
        apply,
      );
      queryClient.setQueriesData(
        { queryKey: postKeys.feed, predicate: (query) => isViewerPostQuery(query, user.id) },
        (data) =>
          data && {
            ...data,
            pages: data.pages.map((page) => ({ ...page, posts: page.posts.map(apply) })),
          },
      );
      if (!bookmarkedByMe) {
        queryClient.setQueriesData(
          { queryKey: postKeys.bookmarksFor(user.id), exact: true },
          (data) =>
            data && {
              ...data,
              pages: data.pages.map((page) => ({
                ...page,
                posts: page.posts.filter((item) => item.id !== post.id),
              })),
            },
        );
      }
      toast.success(bookmarkedByMe ? 'Post bookmarked.' : 'Bookmark removed.');
      await refreshPostQueries(queryClient, post.id);
    },
    onError: async (error) => {
      toast.error(postError(error));
      if (error.response?.status === 401)
        await queryClient.invalidateQueries({ queryKey: authKey });
      await refreshPostQueries(queryClient, post.id);
    },
  });
  if (!user) {
    return (
      <GuestAction
        action="bookmark"
        className={styles.bookmarkButton}
        aria-label="Sign in to bookmark post"
        title="Sign in to bookmark post"
      >
        <Bookmark aria-hidden="true" size={19} />
      </GuestAction>
    );
  }
  const saved = Boolean(post.bookmarkedByMe);
  return (
    <button
      type="button"
      className={`${styles.bookmarkButton} ${saved ? styles.bookmarked : ''}`}
      aria-pressed={saved}
      aria-label={saved ? 'Remove bookmark' : 'Bookmark post'}
      title={saved ? 'Remove bookmark' : 'Bookmark post'}
      aria-busy={mutation.isPending}
      disabled={mutation.isPending}
      onClick={() => mutation.mutate(!saved)}
    >
      <Bookmark aria-hidden="true" size={19} fill={saved ? 'currentColor' : 'none'} />
    </button>
  );
}
