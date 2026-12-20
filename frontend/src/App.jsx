import { lazy, Suspense } from 'react';
import { Link, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { LogOut, Moon, Sun } from 'lucide-react';
import { Toaster, toast } from 'sonner';
import { useTheme } from './hooks/useTheme.js';
import { useAuth } from './features/auth/useAuth.js';
import { authReturnTo } from './features/auth/returnTo.js';
import { authKey, readAuthError, signOut } from './features/auth/authApi.js';
import { FeedPage } from './pages/FeedPage.jsx';
import { NotificationBell } from './features/notifications/NotificationBell.jsx';
import { isViewerNotificationQuery } from './features/notifications/notificationsApi.js';
import { isViewerPostQuery } from './features/posts/postsApi.js';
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
  const returnTo = authReturnTo(useLocation());
  const logout = useMutation({
    mutationFn: signOut,
    onSuccess: async () => {
      await queryClient.cancelQueries({ queryKey: authKey });
      const viewerId = queryClient.getQueryData(authKey)?.id;
      const viewerQueries = {
        predicate: (query) =>
          isViewerPostQuery(query, viewerId) || isViewerNotificationQuery(query, viewerId),
      };
      await queryClient.cancelQueries(viewerQueries);
      queryClient.setQueryData(authKey, null);
      queryClient.removeQueries(viewerQueries);
      toast.success('Signed out.');
      navigate('/', { replace: true });
    },
    onError: (error) => toast.error(readAuthError(error).message),
  });

  return (
    <>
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
                    {user.displayName.trim().charAt(0).toUpperCase()}
                  </span>
                  <span className={styles.identityName}>@{user.username}</span>
                </Link>
                <NotificationBell key={user.id} user={user} />
                <button
                  type="button"
                  className={styles.themeButton}
                  aria-label="Sign out"
                  onClick={() => logout.mutate()}
                  disabled={logout.isPending}
                >
                  <LogOut size={19} />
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
              onClick={toggleTheme}
            >
              {theme === 'dark' ? <Sun size={20} /> : <Moon size={20} />}
            </button>
          </div>
        </div>
      </header>

      <main className={styles.main}>
        <Suspense fallback={<p role="status">Loading…</p>}>
          <Routes>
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
