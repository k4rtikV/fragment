import { useEffect } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ArrowLeft, LoaderCircle } from 'lucide-react';
import { useAuth } from '../features/auth/useAuth.js';
import { CommentsSection } from '../features/comments/CommentsSection.jsx';
import { PostCard } from '../features/posts/PostCard.jsx';
import { fetchPost, postError, postKeys } from '../features/posts/postsApi.js';
import styles from '../features/posts/Posts.module.css';

export function PostDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { hash } = useLocation();
  const auth = useAuth();
  const result = useQuery({
    queryKey: postKeys.detailFor(id, auth.data?.id),
    enabled: !auth.isPending,
    queryFn: ({ signal }) => fetchPost(id, signal, auth.data?.id),
    retry: (count, error) =>
      error.response?.status !== 404 && error.response?.status !== 400 && count < 1,
  });

  useEffect(() => {
    if (!result.isSuccess) return;
    if (hash === '#comments') {
      document.getElementById('comments')?.scrollIntoView({ block: 'start' });
    } else {
      window.scrollTo(0, 0);
    }
  }, [id, hash, result.isSuccess]);

  return (
    <div className={`${styles.feed} route-enter`}>
      <Link className={styles.backLink} to="/">
        <ArrowLeft size={18} /> Back to feed
      </Link>
      {result.isPending ? (
        <div className={styles.stateCard} role="status">
          <LoaderCircle className={styles.spinner} size={20} /> Loading post…
        </div>
      ) : result.isError ? (
        <div className={styles.stateCard} role="alert">
          <p>{postError(result.error)}</p>
          {![400, 404].includes(result.error.response?.status) && (
            <button
              className={styles.secondaryButton}
              type="button"
              disabled={result.isFetching}
              onClick={() => result.refetch()}
            >
              Try again
            </button>
          )}
        </div>
      ) : (
        <>
          <PostCard
            key={id}
            post={result.data}
            user={auth.data}
            detail
            onDeleted={() => navigate('/', { replace: true })}
          />
          <CommentsSection
            key={id + ':' + (auth.data?.id ?? 'guest')}
            post={result.data}
            user={auth.data}
          />
        </>
      )}
    </div>
  );
}
