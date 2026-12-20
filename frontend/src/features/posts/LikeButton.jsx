import { useWrite, writeKey } from '../../hooks/useWrite.js';
import { GuestAction } from '../auth/GuestAction.jsx';
import { useQueryClient } from '@tanstack/react-query';
import { Heart } from 'lucide-react';
import { toast } from 'sonner';
import { authKey } from '../auth/authApi.js';
import { profileKeys } from '../profiles/profilesApi.js';
import {
  isViewerPostQuery,
  postError,
  postKeys,
  refreshPostQueries,
  setPostLike,
} from './postsApi.js';
import styles from './Posts.module.css';

export function LikeButton({ post, user }) {
  const queryClient = useQueryClient();
  const mutation = useWrite(writeKey(user?.id, 'like', post.id), {
    mutationFn: (liked) => setPostLike({ id: post.id, viewerId: user?.id, liked }),
    onSuccess: async (engagement) => {
      const apply = (item) => (item?.id === post.id ? { ...item, ...engagement } : item);
      queryClient.setQueriesData(
        {
          queryKey: postKeys.detail(post.id),
          predicate: (query) => isViewerPostQuery(query, user?.id),
        },
        apply,
      );
      queryClient.setQueriesData(
        { queryKey: postKeys.feed, predicate: (query) => isViewerPostQuery(query, user?.id) },
        (data) =>
          data && {
            ...data,
            pages: data.pages.map((page) => ({ ...page, posts: page.posts.map(apply) })),
          },
      );
      await Promise.all([
        refreshPostQueries(queryClient, post.id),
        queryClient.invalidateQueries({ queryKey: postKeys.likes(post.id) }),
        queryClient.invalidateQueries({ queryKey: profileKeys.detail(post.author.username) }),
      ]);
    },
    onError: async (error) => {
      toast.error(postError(error));
      if (error.response?.status === 401)
        await queryClient.invalidateQueries({ queryKey: authKey });
      await Promise.all([
        refreshPostQueries(queryClient, post.id),
        queryClient.invalidateQueries({ queryKey: postKeys.likes(post.id) }),
        queryClient.invalidateQueries({ queryKey: profileKeys.detail(post.author.username) }),
      ]);
    },
  });
  if (!user) {
    return (
      <GuestAction
        action="like"
        className={`${styles.stat} ${styles.likeButton}`}
        aria-label={`Sign in to like post, ${post.likesCount} likes`}
        title="Sign in to like post"
      >
        <Heart size={19} aria-hidden="true" />
      </GuestAction>
    );
  }
  return (
    <button
      type="button"
      className={`${styles.stat} ${styles.likeButton} ${post.likedByMe ? styles.liked : ''}`}
      aria-pressed={post.likedByMe}
      aria-label={`${post.likedByMe ? 'Unlike' : 'Like'} post, ${post.likesCount} likes`}
      title={post.likedByMe ? 'Unlike' : 'Like'}
      aria-busy={mutation.isPending}
      disabled={mutation.isPending}
      onClick={() => mutation.mutate(!post.likedByMe)}
    >
      <Heart size={19} aria-hidden="true" fill={post.likedByMe ? 'currentColor' : 'none'} />
    </button>
  );
}
