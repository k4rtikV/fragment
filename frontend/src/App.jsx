import { lazy, Suspense, useEffect, useLayoutEffect, useRef } from 'react';
import { Link, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { LogOut, Moon, Sun } from 'lucide-react';
import { Toaster, toast } from 'sonner';
import { useTheme } from './hooks/useTheme.js';
import { useAuth } from './features/auth/useAuth.js';
import { authReturnTo } from './features/auth/returnTo.js';
import { useViewGuard } from './hooks/useViewGuard.js';
import { useWrite } from './hooks/useWrite.js';
import {
  authKey,
  authTransitionKey,
  authChangeEvent,
  announceAuthChange,
  withAuthLock,
  readAuthError,
  signOut,
} from './features/auth/authApi.js';
import { FeedPage } from './pages/FeedPage.jsx';
import { NotificationBell } from './features/notifications/NotificationBell.jsx';
import { isViewerNotificationQuery } from './features/notifications/notificationsApi.js';
import { isViewerPostQuery } from './features/posts/postsApi.js';
import { avatarInitial } from './features/posts/postUtils.js';
import { profilePath } from './features/posts/ProfileLink.jsx';
import styles from './App.module.css';

const LoginPage = lazy(() =>
  import('./pages/LoginPage.jsx').then((module) => ({ default: module.LoginPage })),
);
const PostDetailPage = lazy(() =>
  import('./pages/PostDetailPage.jsx').then((module) => ({ default: module.PostDetailPage })),
);
const ProfilePage = lazy(() =>
  import('./pages/ProfilePage.jsx').then((module) => ({ default: module.ProfilePage })),
);
const SignupPage = lazy(() =>
  import('./pages/SignupPage.jsx').then((module) => ({ default: module.SignupPage })),
);

export default function App() {
  const { theme, toggleTheme } = useTheme();
  const { data: user, isPending, isError } = useAuth();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const location = useLocation();
  const { pathname, hash } = location;
  const returnTo = authReturnTo(location);
  const mainRef = useRef(null);
  const previousPath = useRef(pathname);

  useLayoutEffect(() => {
    if (previousPath.current === pathname) return;
    previousPath.current = pathname;
    mainRef.current?.focus({ preventScroll: true });
    if (!hash) window.scrollTo(0, 0);
  }, [pathname, hash]);
  // Native details remain independently keyboard-operable. Delegate dismissal
  // once for the group, including menus in dynamically paginated cards.
  useEffect(() => {
    const openOptions = () => document.querySelector('details[name="fragment-post-actions"][open]');

    function dismissOutside(event) {
      const menu = openOptions();
      if (menu && !menu.contains(event.target)) menu.open = false;
    }

    function dismissWithEscape(event) {
      if (
        event.key !== 'Escape' ||
        event.defaultPrevented ||
        document.querySelector('dialog[open]')
      )
        return;
      const menu = openOptions();
      if (!menu) return;
      event.preventDefault();
      menu.open = false;
      menu.querySelector('summary')?.focus({ preventScroll: true });
    }

    document.addEventListener('pointerdown', dismissOutside);
    document.addEventListener('keydown', dismissWithEscape);
    return () => {
      document.removeEventListener('pointerdown', dismissOutside);
      document.removeEventListener('keydown', dismissWithEscape);
    };
  }, []);

  const captureView = useViewGuard();
  useEffect(() => {
    function onStorage(event) {
      if (event.key === authChangeEvent) void queryClient.invalidateQueries({ queryKey: authKey });
    }
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, [queryClient]);

  // Identity changes from another tab must discard the previous private cache.
  const previousViewer = useRef(user?.id);
  useEffect(() => {
    const oldViewer = previousViewer.current;
    previousViewer.current = user?.id;
    if (!oldViewer || oldViewer === user?.id) return;
    const filters = {
      predicate: (query) =>
        isViewerPostQuery(query, oldViewer) || isViewerNotificationQuery(query, oldViewer),
    };
    void queryClient.cancelQueries(filters).then(() => {
      if (queryClient.getQueryData(authKey)?.id !== oldViewer) queryClient.removeQueries(filters);
    });
  }, [user?.id, queryClient]);

  const logout = useWrite(authTransitionKey, {
    mutationFn: ({ viewerId, isCurrent }) =>
      withAuthLock(async () => {
        await queryClient.cancelQueries({ queryKey: authKey });
        await signOut(viewerId);
        await queryClient.cancelQueries({ queryKey: authKey });
        queryClient.setQueryData(authKey, null);
        announceAuthChange();
        toast.success('Signed out.');
        if (isCurrent()) navigate('/', { replace: true });
      }),
    onError: (error) => {
      toast.error(readAuthError(error).message);
      void queryClient.invalidateQueries({ queryKey: authKey });
    },
  });

  return (
    <>
      <a
        href="#main-content"
        className={styles.skipLink}
        onClick={(event) => {
          event.preventDefault();
          mainRef.current?.focus({ preventScroll: true });
          mainRef.current?.scrollIntoView({ block: 'start' });
        }}
      >
        Skip to content
      </a>
      <header className={styles.header}>
        <div className={styles.headerInner}>
          <Link className={styles.wordmark} to="/" aria-label="Fragment home">
            fragment<span>.</span>
          </Link>

          <div className={styles.actions}>
            {user ? (
              <>
                <Link
                  className={styles.identity}
                  to={profilePath(user.username)}
                  title={`@${user.username}`}
                  aria-label="Your profile"
                >
                  <span className={styles.avatar} aria-hidden="true">
                    {avatarInitial(user.displayName)}
                  </span>
                  <span className={styles.identityName}>@{user.username}</span>
                </Link>
                <NotificationBell key={user.id} user={user} />
                <button
                  type="button"
                  className={styles.themeButton}
                  aria-label="Sign out"
                  title="Sign out"
                  aria-busy={logout.isPending}
                  onClick={() => logout.mutate({ viewerId: user.id, isCurrent: captureView() })}
                  disabled={logout.isPending}
                >
                  <LogOut size={19} aria-hidden="true" />
                </button>
              </>
            ) : (
              !isPending && (
                <Link className={styles.signInLink} to="/login" state={{ returnTo }}>
                  {isError ? 'Retry sign in' : 'Sign in'}
                </Link>
              )
            )}

            <button
              type="button"
              className={styles.themeButton}
              aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} theme`}
              title={`Switch to ${theme === 'dark' ? 'light' : 'dark'} theme`}
              onClick={toggleTheme}
            >
              {theme === 'dark' ? (
                <Sun size={20} aria-hidden="true" />
              ) : (
                <Moon size={20} aria-hidden="true" />
              )}
            </button>
          </div>
        </div>
      </header>

      <main ref={mainRef} id="main-content" tabIndex={-1} className={styles.main}>
        <Suspense fallback={<p role="status">Loading…</p>}>
          <Routes key={user?.id ?? 'guest'}>
            <Route path="/" element={<FeedPage />} />
            <Route path="/posts/:id" element={<PostDetailPage />} />
            <Route path="/users/:username" element={<ProfilePage />} />
            <Route path="/login" element={<LoginPage />} />
            <Route path="/signup" element={<SignupPage />} />
            <Route
              path="*"
              element={
                <section className={styles.notFound}>
                  <h1>Page not found</h1>
                  <Link to="/">Return home</Link>
                </section>
              }
            />
          </Routes>
        </Suspense>
      </main>
      <Toaster theme={theme} position="bottom-right" richColors />
    </>
  );
}
