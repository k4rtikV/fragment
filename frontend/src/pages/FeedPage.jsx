import { Link } from 'react-router-dom';
import { useInfiniteQuery } from '@tanstack/react-query';
import { LoaderCircle } from 'lucide-react';
import { useAuth } from '../features/auth/useAuth.js';
import { PostEditor } from '../features/posts/PostEditor.jsx';
import { PostCard } from '../features/posts/PostCard.jsx';
import { fetchFeed, postError, postKeys } from '../features/posts/postsApi.js';
import styles from '../features/posts/Posts.module.css';

export function FeedPage() {
  const auth = useAuth();
  const feed = useInfiniteQuery({
    queryKey: postKeys.feedFor(auth.data?.id),
    enabled: !auth.isPending,
    queryFn: fetchFeed,
    initialPageParam: null,
    getNextPageParam: (page) => page.nextCursor ?? undefined,
  });
  const posts = feed.data?.pages.flatMap((page) => page.posts) ?? [];

  return (
    <div className={styles.feed}>
      {auth.data ? (
        <PostEditor key={auth.data.id} user={auth.data} />
      ) : (
        !auth.isPending && (
          <section className={styles.guestCard}>
            <div>
              <h1>Share your moment.</h1>
              <p>Join Fragment to post and take part in the conversation.</p>
            </div>
            <div className={styles.guestActions}>
              <Link className={styles.primaryButton} to="/signup">
                Create account
              </Link>
              <Link className={styles.secondaryButton} to="/login">
                Sign in
              </Link>
            </div>
          </section>
        )
      )}

      <section className={styles.feedSection} aria-labelledby="feed-title">
        <h2 id="feed-title" className={styles.sectionTitle}>
          Latest posts
        </h2>
        {feed.isPending ? (
          <div className={styles.stateCard} role="status">
            <LoaderCircle className={styles.spinner} size={20} /> Loading posts…
          </div>
        ) : feed.isError && !posts.length ? (
          <div className={styles.stateCard} role="alert">
            <p>{postError(feed.error)}</p>
            <button className={styles.secondaryButton} type="button" onClick={() => feed.refetch()}>
              Try again
            </button>
          </div>
        ) : !posts.length ? (
          <div className={styles.stateCard}>
            <h3>No posts yet</h3>
            <p>
              {auth.data
                ? 'Be the first to share something.'
                : 'Come back when someone shares a post.'}
            </p>
          </div>
        ) : (
          <>
            {posts.map((post) => (
              <PostCard key={post.id} post={post} user={auth.data} />
            ))}
            {feed.hasNextPage && (
              <button
                className={styles.loadMore}
                type="button"
                onClick={() => feed.fetchNextPage()}
                disabled={feed.isFetchingNextPage}
              >
                {feed.isFetchingNextPage
                  ? 'Loading…'
                  : feed.isFetchNextPageError
                    ? 'Retry loading posts'
                    : 'Load more posts'}
              </button>
            )}
          </>
        )}
      </section>
    </div>
  );
}
