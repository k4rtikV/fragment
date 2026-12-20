import { Types } from 'mongoose';
import { maxNotifications } from '../../src/utils/notifications.js';
import { randomBytes } from 'node:crypto';
import { createApp } from '../../src/app.js';
import { maxLikesPerPost, maxCommentsPerPost } from '../../src/utils/engagementLimits.js';
import { issueSession } from '../../src/utils/session.js';
import { feedRank, feedRankField } from '../../src/utils/feedSort.js';
import { baseConfig, createMemoryUsers } from './testApp.js';

export const png = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAACXBIWXMAAAPoAAAD6AG1e1JrAAAADElEQVQImWP4//8/AAX+Av5Y8msOAAAAAElFTkSuQmCC',
  'base64',
);

export function createMemoryPosts() {
  const records = new Map();
  return {
    records,
    async create(data) {
      const post = {
        ...data,
        _id: randomBytes(12).toString('hex'),
        createdAt: new Date(),
        contentVersion: 0,
        likes: [],
        comments: [],
      };
      records.set(post._id, post);
      return post;
    },
    async list({ cursor, limit, authorId, ids, sort = 'latest' }) {
      const ranked = Boolean(feedRankField(sort));
      return [...records.values()]
        .filter((post) => !ids || ids.map(String).includes(post._id))
        .filter((post) => !authorId || String(post.author.userId) === String(authorId))
        .sort(
          (a, b) =>
            (ranked ? feedRank(b, sort) - feedRank(a, sort) : 0) ||
            b.createdAt - a.createdAt ||
            b._id.localeCompare(a._id),
        )
        .filter(
          (post) =>
            !cursor ||
            (ranked && feedRank(post, sort) < cursor.score) ||
            ((!ranked || feedRank(post, sort) === cursor.score) &&
              (post.createdAt < cursor.createdAt ||
                (+post.createdAt === +cursor.createdAt && post._id < String(cursor.id)))),
        )
        .slice(0, limit);
    },
    async authorStats(authorId) {
      const posts = [...records.values()].filter(
        (post) => String(post.author.userId) === String(authorId),
      );
      return {
        postsCount: posts.length,
        likesReceived: posts.reduce((total, post) => total + post.likes.length, 0),
      };
    },
    async exists(id) {
      return records.has(String(id));
    },
    async existingIds(ids) {
      return ids.map(String).filter((id) => records.has(id));
    },
    async findView(id) {
      return records.get(String(id)) ?? null;
    },
    async setLike({ id, user, liked }) {
      const post = records.get(String(id));
      if (!post) return null;
      const index = post.likes.findIndex((like) => String(like.userId) === String(user._id));
      if (liked && index === -1 && post.likes.length < maxLikesPerPost) {
        post.likes.push({
          userId: user._id,
          username: user.username,
          displayName: user.displayName,
          notificationId: new Types.ObjectId(),
          createdAt: new Date(),
          notificationRead: false,
        });
      } else if (!liked && index !== -1) {
        post.likes.splice(index, 1);
      }
      return {
        likesCount: post.likes.length,
        likedByMe: post.likes.some((like) => String(like.userId) === String(user._id)),
      };
    },
    async listLikes({ id, cursor, limit }) {
      const post = records.get(String(id));
      if (!post) return null;
      return [...post.likes]
        .filter((like) => !cursor || String(like.userId) < String(cursor))
        .sort((a, b) => String(b.userId).localeCompare(String(a.userId)))
        .slice(0, limit);
    },
    async listComments({ id, cursor, limit }) {
      const post = records.get(String(id));
      if (!post) return null;
      return [...post.comments]
        .sort((a, b) => b.createdAt - a.createdAt || String(b._id).localeCompare(String(a._id)))
        .filter(
          (comment) =>
            !cursor ||
            comment.createdAt < cursor.createdAt ||
            (+comment.createdAt === +cursor.createdAt && String(comment._id) < String(cursor.id)),
        )
        .slice(0, limit);
    },
    async addComment({ id, comment }) {
      const post = records.get(String(id));
      if (!post) return null;
      if (post.comments.length >= maxCommentsPerPost) return { added: false };
      post.comments.push(comment);
      return { added: true };
    },
    async deleteComment({ id, commentId, userId }) {
      const post = records.get(String(id));
      if (!post) return false;
      const index = post.comments.findIndex(
        (comment) =>
          String(comment._id) === String(commentId) && String(comment.userId) === String(userId),
      );
      if (index === -1) return false;
      post.comments.splice(index, 1);
      return true;
    },
    async listNotifications(authorId) {
      const events = [];
      for (const post of records.values()) {
        if (String(post.author.userId) !== String(authorId)) continue;
        for (const [field, type, idField] of [
          ['likes', 'like', 'notificationId'],
          ['comments', 'comment', '_id'],
        ]) {
          for (const item of post[field]) {
            if (
              String(item.userId) === String(authorId) ||
              !item[idField] ||
              (type === 'comment' && !item.notificationEnabled)
            )
              continue;
            events.push({
              id: item[idField],
              postId: post._id,
              type,
              username: item.username,
              displayName: item.displayName,
              createdAt: item.createdAt,
              read: item.notificationRead,
            });
          }
        }
      }
      return events
        .sort((a, b) => b.createdAt - a.createdAt || String(b.id).localeCompare(String(a.id)))
        .slice(0, maxNotifications);
    },
    async markNotificationRead({ authorId, postId, type, id }) {
      const post = records.get(String(postId));
      if (!post || String(post.author.userId) !== String(authorId)) return false;
      const items = type === 'like' ? post.likes : post.comments;
      const event = items.find(
        (item) =>
          String(type === 'like' ? item.notificationId : item._id) === String(id) &&
          String(item.userId) !== String(authorId) &&
          (type === 'like' || item.notificationEnabled),
      );
      if (!event) return false;
      event.notificationRead = true;
      return true;
    },
    async findOwned(id, userId) {
      const post = records.get(String(id));
      return post && String(post.author.userId) === String(userId) ? { ...post } : null;
    },
    async updateOwned({ id, userId, version, text, image }) {
      const post = await this.findOwned(id, userId);
      if (!post || post.contentVersion !== version) return false;
      records.set(String(id), {
        ...post,
        text,
        image,
        contentVersion: version + 1,
        editedAt: new Date(),
      });
      return true;
    },
    async deleteOwned(id, userId) {
      const post = await this.findOwned(id, userId);
      if (post) records.delete(String(id));
      return post;
    },
  };
}

export function createFakeMedia() {
  const uploaded = [];
  const removed = [];
  return {
    uploaded,
    removed,
    async uploadImage() {
      const publicId = 'fragment/posts/' + randomBytes(8).toString('hex');
      uploaded.push(publicId);
      return {
        publicId,
        url: 'https://res.cloudinary.com/fragment-test/image/upload/' + publicId + '.webp',
        width: 1,
        height: 1,
        format: 'webp',
      };
    },
    async removeImage(publicId) {
      removed.push(publicId);
      return true;
    },
  };
}

export async function createPostFixture({
  posts = createMemoryPosts(),
  media = createFakeMedia(),
} = {}) {
  const users = createMemoryUsers();
  const app = createApp({ config: baseConfig, users, posts, media });
  async function account(username) {
    const user = await users.createUser({
      username,
      displayName: username,
      email: username + '@example.com',
      passwordHash: 'test-only',
    });
    const { token, session } = issueSession(user._id, baseConfig.jwtSecret);
    await users.addSession(user._id, session);
    return 'fragment_session=' + token;
  }
  return { app, users, posts, media, owner: await account('owner'), other: await account('other') };
}
