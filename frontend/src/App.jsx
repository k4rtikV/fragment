import { lazy, Suspense } from 'react';
import { Link, Route, Routes, useNavigate } from 'react-router-dom';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { LogOut, Moon, Sun } from 'lucide-react';
import { Toaster, toast } from 'sonner';
import { useTheme } from './hooks/useTheme.js';
import { useAuth } from './features/auth/useAuth.js';
import { authKey, readAuthError, signOut } from './features/auth/authApi.js';
import { FeedPage } from './pages/FeedPage.jsx';
import styles from './App.module.css';

const LoginPage = lazy(() =>
  import('./pages/LoginPage.jsx').then((module) => ({ default: module.LoginPage })),
);
const PostDetailPage = lazy(() =>
  import('./pages/PostDetailPage.jsx').then((module) => ({ default: module.PostDetailPage })),
);
const SignupPage = lazy(() =>
  import('./pages/SignupPage.jsx').then((module) => ({ default: module.SignupPage })),
);

export default function App() {
  const { theme, toggleTheme } = useTheme();
  const { data: user, isPending, isError } = useAuth();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const logout = useMutation({
    mutationFn: signOut,
    onSuccess: async () => {
      await queryClient.cancelQueries({ queryKey: authKey });
      queryClient.setQueryData(authKey, null);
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
                <span className={styles.identity} title={`@${user.username}`}>
                  <span className={styles.avatar} aria-hidden="true">
                    {user.displayName.trim().charAt(0).toUpperCase()}
                  </span>
                  <span className={styles.identityName}>@{user.username}</span>
                </span>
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
                <Link className={styles.signInLink} to="/login">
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
