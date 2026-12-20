import { maxBookmarksPerUser } from '../../src/utils/bookmarkLimits.js';
import { randomBytes } from 'node:crypto';
import { createApp } from '../../src/app.js';

export const origin = 'http://localhost:5173';

export const baseConfig = {
  frontendOrigin: origin,
  isProduction: false,
  jwtSecret: 'test-only-secret-not-for-production-1234567890',
  trustProxyHops: 0,
};

// Keep HTTP and authentication tests independent of external Atlas availability.
// The database adapter is exercised separately by the opt-in MongoDB integration test.
export function createMemoryUsers() {
  const records = new Map();

  return {
    records,

    async createUser(data) {
      if (
        [...records.values()].some(
          (user) => user.email === data.email || user.username === data.username,
        )
      ) {
        const error = new Error('Duplicate');
        error.code = 11000;
        throw error;
      }

      const user = {
        ...data,
        _id: randomBytes(12).toString('hex'),
        createdAt: new Date(),
        sessions: [],
        bookmarks: [],
      };
      records.set(user._id, user);
      return user;
    },

    async findByEmailForLogin(email) {
      return [...records.values()].find((user) => user.email === email) ?? null;
    },

    async findPublicByUsername(username) {
      const user = [...records.values()].find((item) => item.username === username);
      if (!user) return null;
      const { _id, displayName, createdAt } = user;
      return { _id, displayName, username, createdAt };
    },

    async addSession(id, session) {
      const user = records.get(String(id));
      if (!user) return false;
      user.sessions = [...user.sessions, session].slice(-5);
      return true;
    },

    async findSessionUser(id, tokenHash, now) {
      const user = records.get(String(id));
      if (
        !user?.sessions.some(
          (session) => session.tokenHash === tokenHash && session.expiresAt > now,
        )
      ) {
        return null;
      }
      return user;
    },

    async addBookmark(id, postId) {
      const user = records.get(String(id));
      if (!user) return false;
      if (user.bookmarks.includes(String(postId))) return true;
      if (user.bookmarks.length >= maxBookmarksPerUser) return false;
      user.bookmarks.push(String(postId));
      return true;
    },

    async removeBookmark(id, postId) {
      const user = records.get(String(id));
      if (user) user.bookmarks = user.bookmarks.filter((ref) => ref !== String(postId));
    },

    async removePostBookmarks(postId) {
      for (const user of records.values()) await this.removeBookmark(user._id, postId);
    },

    async removeMissingBookmarks(id, postIds) {
      const user = records.get(String(id));
      if (user) user.bookmarks = user.bookmarks.filter((ref) => !postIds.includes(ref));
    },

    async markNotificationsRead(id, through) {
      const user = records.get(String(id));
      if (user && (!user.notificationsReadThrough || user.notificationsReadThrough < through)) {
        user.notificationsReadThrough = through;
      }
    },

    async removeSession(id, tokenHash) {
      const user = records.get(String(id));
      if (user) user.sessions = user.sessions.filter((session) => session.tokenHash !== tokenHash);
    },
  };
}

export function createTestApp(config = baseConfig) {
  const users = createMemoryUsers();
  return { app: createApp({ config, users }), users };
}
