import { Link, useLocation, useSearchParams } from 'react-router-dom';
import { useInfiniteQuery, useQueryClient } from '@tanstack/react-query';
import { LoaderCircle, RefreshCw } from 'lucide-react';
import { useAuth } from '../features/auth/useAuth.js';
import { authReturnTo } from '../features/auth/returnTo.js';
import { PostEditor } from '../features/posts/PostEditor.jsx';
import { PostCard } from '../features/posts/PostCard.jsx';
import { fetchFeed, postError, postKeys } from '../features/posts/postsApi.js';
import styles from '../features/posts/Posts.module.css';

const sortLabels = {
  latest: 'Latest',
  liked: 'Most liked',
  discussed: 'Most discussed',
};

export function FeedPage() {
  const auth = useAuth();
  const returnTo = authReturnTo(useLocation());
  const [searchParams, setSearchParams] = useSearchParams();
  const queryClient = useQueryClient();
  const requested = searchParams.get('sort');
  const sort = Object.hasOwn(sortLabels, requested) ? requested : 'latest';
  const queryKey = postKeys.feedFor(auth.data?.id, sort);
  const feed = useInfiniteQuery({
    queryKey,
    enabled: !auth.isPending,
    queryFn: (context) => fetchFeed(context, sort),
    ...(sort !== 'latest' && { staleTime: 0 }),
    initialPageParam: null,
    getNextPageParam: (page) => page.nextCursor ?? undefined,
  });
  // Engagement can change between page requests. Never render the same post twice.
  const seen = new Set();
  const posts = (feed.data?.pages.flatMap((page) => page.posts) ?? []).filter((post) => {
    if (seen.has(post.id)) return false;
    seen.add(post.id);
    return true;
  });

  function changeSort(event) {
    const next = event.target.value;
    setSearchParams(next === 'latest' ? {} : { sort: next });
  }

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
              <Link className={styles.primaryButton} to="/signup" state={{ returnTo }}>
                Create account
              </Link>
              <Link className={styles.secondaryButton} to="/login" state={{ returnTo }}>
                Sign in
              </Link>
            </div>
          </section>
        )
      )}

      <section className={styles.feedSection} aria-labelledby="feed-title">
        <div className={styles.feedHeading}>
          <h2 id="feed-title" className={styles.sectionTitle}>
            {sortLabels[sort]} posts
          </h2>
          <div className={styles.feedSortActions}>
            {sort !== 'latest' && (
              <button
                type="button"
                className={styles.sortRefresh}
                aria-label="Refresh rankings"
                title="Refresh rankings"
                disabled={feed.isFetching}
                onClick={() => queryClient.resetQueries({ queryKey, exact: true })}
              >
                <RefreshCw size={17} aria-hidden="true" />
              </button>
            )}
            <select
              className={styles.feedSort}
              aria-label="Sort posts"
              value={sort}
              onChange={changeSort}
            >
              {Object.entries(sortLabels).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          </div>
        </div>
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
                disabled={feed.isFetching}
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
