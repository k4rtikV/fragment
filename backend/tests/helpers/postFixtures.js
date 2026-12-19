import { randomBytes } from 'node:crypto';
import { createApp } from '../../src/app.js';
import { issueSession } from '../../src/utils/session.js';
import { baseConfig, createMemoryUsers } from './testApp.js';

export const png = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+j7WQAAAAASUVORK5CYII=',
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
    async list({ cursor, limit }) {
      return [...records.values()]
        .sort((a, b) => b.createdAt - a.createdAt || b._id.localeCompare(a._id))
        .filter(
          (post) =>
            !cursor ||
            post.createdAt < cursor.createdAt ||
            (+post.createdAt === +cursor.createdAt && post._id < String(cursor.id)),
        )
        .slice(0, limit);
    },
    async findView(id) {
      return records.get(String(id)) ?? null;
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
