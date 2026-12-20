import { Link } from 'react-router-dom';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Heart } from 'lucide-react';
import { toast } from 'sonner';
import { authKey } from '../auth/authApi.js';
import { postError, postKeys, refreshPostQueries, setPostLike } from './postsApi.js';
import styles from './Posts.module.css';

export function LikeButton({ post, user }) {
  const queryClient = useQueryClient();
  const mutation = useMutation({
    mutationFn: (liked) => setPostLike({ id: post.id, liked }),
    onSuccess: async (engagement) => {
      const apply = (item) => (item?.id === post.id ? { ...item, ...engagement } : item);
      queryClient.setQueryData(postKeys.detailFor(post.id, user?.id), apply);
      queryClient.setQueryData(
        postKeys.feedFor(user?.id),
        (data) =>
          data && {
            ...data,
            pages: data.pages.map((page) => ({ ...page, posts: page.posts.map(apply) })),
          },
      );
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
      <Link
        to="/login"
        state={{ returnTo: `/posts/${post.id}` }}
        className={styles.stat}
        aria-label={`Sign in to like post, ${post.likesCount} likes`}
      >
        <Heart size={19} /> {post.likesCount}
      </Link>
    );
  }
  return (
    <button
      type="button"
      className={`${styles.stat} ${styles.likeButton} ${post.likedByMe ? styles.liked : ''}`}
      aria-pressed={post.likedByMe}
      aria-label={`${post.likedByMe ? 'Unlike' : 'Like'} post, ${post.likesCount} likes`}
      title={post.likedByMe ? 'Unlike' : 'Like'}
      disabled={mutation.isPending}
      onClick={() => mutation.mutate(!post.likedByMe)}
    >
      <Heart size={19} fill={post.likedByMe ? 'currentColor' : 'none'} />
      <span>{post.likesCount}</span>
    </button>
  );
}
