import { Link, useNavigate, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ArrowLeft, LoaderCircle } from 'lucide-react';
import { useAuth } from '../features/auth/useAuth.js';
import { PostCard } from '../features/posts/PostCard.jsx';
import { fetchPost, postError, postKeys } from '../features/posts/postsApi.js';
import styles from '../features/posts/Posts.module.css';

export function PostDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const auth = useAuth();
  const result = useQuery({
    queryKey: postKeys.detail(id),
    queryFn: ({ signal }) => fetchPost(id, signal),
    retry: (count, error) =>
      error.response?.status !== 404 && error.response?.status !== 400 && count < 1,
  });

  return (
    <div className={styles.feed}>
      <Link className={styles.backLink} to="/">
        <ArrowLeft size={18} /> Back to feed
      </Link>
      {result.isPending ? (
        <div className={styles.stateCard} role="status">
          <LoaderCircle className={styles.spinner} size={20} /> Loading post…
        </div>
      ) : result.isError ? (
        <div className={styles.stateCard} role="alert">
          {postError(result.error)}
        </div>
      ) : (
        <PostCard
          post={result.data}
          user={auth.data}
          detail
          onDeleted={() => navigate('/', { replace: true })}
        />
      )}
    </div>
  );
}
