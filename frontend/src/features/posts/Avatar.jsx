import { avatarInitial } from './postUtils.js';
import { ProfileLink } from './ProfileLink.jsx';
import styles from './Posts.module.css';

export function Avatar({ name, username, large = false }) {
  const initial = avatarInitial(name);
  const avatar = (
    <span
      className={large ? `${styles.avatar} ${styles.largeAvatar}` : styles.avatar}
      aria-hidden="true"
    >
      {initial}
    </span>
  );
  return username ? (
    <ProfileLink
      username={username}
      className={styles.avatarLink}
      label={`View @${username}'s profile`}
    >
      {avatar}
    </ProfileLink>
  ) : (
    avatar
  );
}
