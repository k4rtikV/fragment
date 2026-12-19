import styles from './Posts.module.css';

export function Avatar({ name }) {
  const initial = Array.from(name?.trim() ?? '')[0]?.toUpperCase() || '?';
  return (
    <span className={styles.avatar} aria-hidden="true">
      {initial}
    </span>
  );
}
