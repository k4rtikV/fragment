import { Link } from 'react-router-dom';
import styles from './Posts.module.css';

export function profilePath(username) {
  return `/users/${encodeURIComponent(username)}`;
}

export function ProfileLink({ username, children, className, label }) {
  return (
    <Link to={profilePath(username)} className={className ?? styles.profileLink} aria-label={label}>
      {children}
    </Link>
  );
}
