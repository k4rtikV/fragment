import { Link } from 'react-router-dom';
import { useAuth } from '../features/auth/useAuth.js';
import styles from './FoundationPage.module.css';

export function FoundationPage() {
  const { data: user, isPending, isError, refetch } = useAuth();

  return (
    <section className={styles.panel} aria-labelledby="foundation-heading">
      <h1 id="foundation-heading">
        {user ? `Welcome, ${user.displayName}` : 'Welcome to Fragment'}
      </h1>
      {isPending ? (
        <p className={styles.description} role="status">
          Checking your session…
        </p>
      ) : isError ? (
        <>
          <p className={styles.description} role="alert">
            Unable to check your session.
          </p>
          <button className={styles.retryButton} type="button" onClick={() => refetch()}>
            Retry
          </button>
        </>
      ) : user ? (
        <p className={styles.description}>
          You're signed in as @{user.username}. The feed is up next.
        </p>
      ) : (
        <>
          <p className={styles.description}>Pieces of everyday life. Join to share your own.</p>
          <div className={styles.statusRow}>
            <Link to="/signup">Create account</Link>
            <Link to="/login">Sign in</Link>
          </div>
        </>
      )}
    </section>
  );
}
