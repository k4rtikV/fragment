import { useEffect } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { ArrowLeft, Bookmark, CalendarDays, LoaderCircle } from 'lucide-react';
import { useAuth } from '../features/auth/useAuth.js';
import { Avatar } from '../features/posts/Avatar.jsx';
import { PostCard } from '../features/posts/PostCard.jsx';
import { fetchBookmarks, postError, postKeys } from '../features/posts/postsApi.js';
import { fetchProfile, fetchProfilePosts, profileKeys } from '../features/profiles/profilesApi.js';
import styles from '../features/posts/Posts.module.css';
import profileStyles from './ProfilePage.module.css';

const numberLabel = new Intl.NumberFormat();
const joinedLabel = new Intl.DateTimeFormat(undefined, { month: 'long', year: 'numeric' });
const retryRead = (count, error) => ![400, 401, 404].includes(error.response?.status) && count < 1;

export function ProfilePage() {
  const { username: routeUsername } = useParams();
  const username = routeUsername.toLowerCase();
  const auth = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const profile = useQuery({
    queryKey: profileKeys.detail(username),
    queryFn: ({ signal }) => fetchProfile(username, signal),
    retry: retryRead,
  });
  const identity = profile.data;
  const ownsProfile = Boolean(auth.data && identity && auth.data.id === identity.id);
  const showBookmarks = ownsProfile && searchParams.get('tab') === 'bookmarks';
  const feed = useInfiniteQuery({
    queryKey: showBookmarks
      ? postKeys.bookmarksFor(auth.data.id)
      : postKeys.profileFor(username, auth.data?.id),
    enabled: profile.isSuccess && !auth.isPending,
    ...(showBookmarks && { staleTime: 0 }),
    queryFn: (context) =>
      showBookmarks
        ? fetchBookmarks(context, auth.data?.id)
        : fetchProfilePosts(username, context, auth.data?.id),
    initialPageParam: null,
    getNextPageParam: (page) => page.nextCursor ?? undefined,
    retry: retryRead,
  });
  const privateAccessLost = showBookmarks && [401, 409].includes(feed.error?.response?.status);
  const posts = privateAccessLost ? [] : (feed.data?.pages.flatMap((page) => page.posts) ?? []);

  const refetchAuth = auth.refetch;
  useEffect(() => {
    if (privateAccessLost) void refetchAuth();
  }, [privateAccessLost, refetchAuth]);

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [username]);

  return (
    <div className={`${styles.feed} route-enter`}>
      <Link className={styles.backLink} to="/">
        <ArrowLeft size={18} /> Back to feed
      </Link>
      {profile.isPending ? (
        <div className={styles.stateCard} role="status">
          <LoaderCircle className={styles.spinner} size={20} /> Loading profile…
        </div>
      ) : profile.isError ? (
        <div className={styles.stateCard} role="alert">
          <p>{postError(profile.error)}</p>
          {![400, 404].includes(profile.error.response?.status) && (
            <button
              type="button"
              className={styles.secondaryButton}
              onClick={() => profile.refetch()}
            >
              Try again
            </button>
          )}
        </div>
      ) : (
        <>
          <section className={profileStyles.profile} aria-label="User profile">
            <div className={profileStyles.identity}>
              <Avatar name={identity.displayName} large />
              <div className={profileStyles.info}>
                <h1>{identity.displayName}</h1>
                <p>@{identity.username}</p>
                <p className={profileStyles.joined}>
                  <CalendarDays size={15} aria-hidden="true" />
                  Joined{' '}
                  <time dateTime={identity.createdAt}>
                    {joinedLabel.format(new Date(identity.createdAt))}
                  </time>
                </p>
              </div>
            </div>
            <dl className={profileStyles.stats}>
              <div>
                <dt>Posts</dt>
                <dd>{numberLabel.format(identity.postsCount)}</dd>
              </div>
              <div>
                <dt>Likes received</dt>
                <dd>{numberLabel.format(identity.likesReceived)}</dd>
              </div>
            </dl>
          </section>
          <section className={styles.feedSection} aria-labelledby="profile-posts">
            {ownsProfile ? (
              <div className={profileStyles.tabs} role="group" aria-label="Profile sections">
                <button
                  type="button"
                  aria-pressed={!showBookmarks}
                  onClick={() => setSearchParams({})}
                >
                  Your posts
                </button>
                <button
                  type="button"
                  aria-pressed={showBookmarks}
                  onClick={() => setSearchParams({ tab: 'bookmarks' })}
                >
                  <Bookmark size={17} aria-hidden="true" /> Bookmarked posts
                </button>
              </div>
            ) : (
              <h2 id="profile-posts" className={styles.sectionTitle}>
                Posts
              </h2>
            )}
            {ownsProfile && (
              <h2 id="profile-posts" className={profileStyles.visuallyHidden}>
                {showBookmarks ? 'Bookmarked posts' : 'Your posts'}
              </h2>
            )}
            {feed.isPending ? (
              <div className={styles.stateCard} role="status">
                <LoaderCircle className={styles.spinner} size={20} /> Loading posts…
              </div>
            ) : privateAccessLost ? (
              <div className={styles.stateCard} role="alert">
                <p>Sign in again to view your bookmarks.</p>
                <Link
                  className={styles.primaryButton}
                  to="/login"
                  state={{ returnTo: `/users/${username}?tab=bookmarks` }}
                >
                  Sign in
                </Link>
              </div>
            ) : feed.isError && !posts.length ? (
              <div className={styles.stateCard} role="alert">
                <p>{postError(feed.error)}</p>
                <button
                  type="button"
                  className={styles.secondaryButton}
                  onClick={() => feed.refetch()}
                >
                  Try again
                </button>
              </div>
            ) : !posts.length ? (
              <div className={styles.stateCard}>
                <h3>{showBookmarks ? 'No bookmarks yet' : 'No posts yet'}</h3>
                <p>
                  {showBookmarks
                    ? 'Bookmark posts to find them here later.'
                    : ownsProfile
                      ? 'Share a moment from the feed.'
                      : 'This user has not shared any posts yet.'}
                </p>
                {ownsProfile && (
                  <Link className={styles.primaryButton} to="/">
                    Go to feed
                  </Link>
                )}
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
        </>
      )}
    </div>
  );
}
