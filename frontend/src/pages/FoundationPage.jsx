import { useQuery } from '@tanstack/react-query';
import { CheckCircle2, LoaderCircle, RefreshCw, TriangleAlert } from 'lucide-react';
import { api } from '../lib/api.js';
import styles from './FoundationPage.module.css';

async function fetchHealth() {
  const response = await api.get('/health');
  if (response.data?.status !== 'ok') {
    throw new Error('Unexpected API health response.');
  }
  return response.data;
}

export function FoundationPage() {
  const { isPending, isError, isFetching, refetch } = useQuery({
    queryKey: ['health'],
    queryFn: fetchHealth,
  });

  return (
    <section className={styles.panel} aria-labelledby="foundation-heading">
      <p className={styles.eyebrow}>Fragment · Development</p>
      <h1 id="foundation-heading">Project foundation</h1>
      <p className={styles.description}>Pieces of everyday life. The social feed is up next.</p>
      <div className={styles.statusRow}>
        <div className={styles.status} role="status" aria-live="polite">
          {isPending ? (
            <>
              <LoaderCircle className={styles.spinner} size={19} /> Checking API connection
            </>
          ) : isError ? (
            <>
              <TriangleAlert size={19} /> API unavailable
            </>
          ) : (
            <>
              <CheckCircle2 size={19} /> API connected
            </>
          )}
        </div>
        <button
          className={styles.retryButton}
          type="button"
          onClick={() => refetch()}
          disabled={isFetching}
          aria-label="Check API connection again"
        >
          <RefreshCw size={18} />
          Retry
        </button>
      </div>
    </section>
  );
}
