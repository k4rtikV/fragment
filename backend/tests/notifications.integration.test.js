import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { test } from 'node:test';
import mongoose from 'mongoose';
import request from 'supertest';
import { Post } from '../src/models/Post.js';
import { User } from '../src/models/User.js';
import { createApp } from '../src/app.js';
import { userRepository } from '../src/services/userRepository.js';
import { postRepository } from '../src/services/postRepository.js';
import { issueSession } from '../src/utils/session.js';
import { baseConfig, origin } from './helpers/testApp.js';
import { createFakeMedia } from './helpers/postFixtures.js';

const uri = process.env.TEST_MONGODB_URI;
test(
  'MongoDB derives private notifications from atomic source events and persists read state with only two collections',
  { skip: !uri },
  async () => {
    await mongoose.connect(uri, {
      dbName: 'fragment_test_' + randomUUID().replaceAll('-', ''),
      serverSelectionTimeoutMS: 10000,
    });
    try {
      await Promise.all([User.init(), Post.init()]);
      const app = createApp({
        config: baseConfig,
        users: userRepository,
        posts: postRepository,
        media: createFakeMedia(),
      });
      async function account(username) {
        const user = await userRepository.createUser({
          username,
          displayName: username,
          email: username + '@example.com',
          passwordHash: 'test-only',
        });
        const { token, session } = issueSession(user._id, baseConfig.jwtSecret);
        await userRepository.addSession(user._id, session);
        return { user, cookie: 'fragment_session=' + token };
      }
      const owner = await account('owner');
      const other = await account('other');
      const api = (method, path, account) =>
        request(app)[method](path).set('Origin', origin).set('Cookie', account.cookie);
      const path = '/api/notifications';
      const inbox = async (a) => (await api('get', path, a).expect(200)).body;
      const post = (await api('post', '/api/posts', owner).send({ text: 'Test' }).expect(201)).body
        .post;
      const url = '/api/posts/' + post.id;
      // Legacy engagement must not be retroactively notified.
      await Post.collection.updateOne(
        { _id: new mongoose.Types.ObjectId(post.id) },
        {
          $push: {
            likes: { userId: new mongoose.Types.ObjectId(), username: 'legacy' },
            comments: {
              _id: new mongoose.Types.ObjectId(),
              userId: new mongoose.Types.ObjectId(),
              username: 'legacy',
              displayName: 'Legacy',
              text: 'Legacy',
              createdAt: new Date(),
            },
          },
        },
      );
      await api('put', url + '/like', owner).expect(200);
      await api('post', url + '/comments', owner)
        .send({ text: 'Self' })
        .expect(201);
      assert.equal((await inbox(owner)).unreadCount, 0);
      await Promise.all(
        Array.from({ length: 8 }, () => api('put', url + '/like', other).expect(200)),
      );
      const comment = (
        await api('post', url + '/comments', other)
          .send({ text: 'Hello' })
          .expect(201)
      ).body.comment;
      let data = await inbox(owner);
      assert.equal(data.unreadCount, 2);
      assert.deepEqual(data.notifications.map((e) => e.type).sort(), ['comment', 'like']);
      assert.equal((await inbox(other)).notifications.length, 0);
      const like = data.notifications.find((e) => e.type === 'like');
      const read = path + '/' + post.id + '/like/' + like.id + '/read';
      await api('put', read, other).expect(404);
      await api('put', read, owner).expect(204);
      await api('put', read, owner).expect(204);
      assert.equal((await inbox(owner)).unreadCount, 1);
      const commentRead = path + '/' + post.id + '/comment/' + comment.id + '/read';
      await api('put', commentRead, owner).expect(204);
      assert.equal((await inbox(owner)).unreadCount, 0);
      await api('post', url + '/comments', other)
        .send({ text: 'New before mark all' })
        .expect(201);
      assert.equal((await inbox(owner)).unreadCount, 1);
      await api('put', path + '/read-all', owner).expect(204);
      assert.equal((await inbox(owner)).unreadCount, 0);
      const stored = await User.findById(owner.user._id).select('+notificationsReadThrough').lean();
      assert.ok(stored.notificationsReadThrough instanceof Date);
      await api('delete', url + '/like', other).expect(200);
      await api('put', read, owner).expect(404);
      await api('put', url + '/like', other).expect(200);
      data = await inbox(owner);
      assert.equal(data.unreadCount, 1);
      assert.notEqual(data.notifications.find((e) => e.type === 'like').id, like.id);
      await api('delete', url + '/comments/' + comment.id, other).expect(204);
      assert.ok(!(await inbox(owner)).notifications.some((e) => e.id === comment.id));
      // Notification reads/watermark do not modify post content timestamps or version.
      const unchanged = (await api('get', url, owner)).body.post;
      assert.equal(unchanged.version, post.version);
      assert.equal(unchanged.editedAt, post.editedAt);
      // Exercise database limit across more than 100 engagement events.
      const createdAt = new Date('2026-01-01');
      const extra = Array.from({ length: 105 }, () => ({
        _id: new mongoose.Types.ObjectId(),
        userId: other.user._id,
        username: 'other',
        displayName: 'other',
        text: 'seed',
        createdAt,
        notificationEnabled: true,
      }));
      await Post.collection.updateOne(
        { _id: new mongoose.Types.ObjectId(post.id) },
        { $push: { comments: { $each: extra } } },
      );
      data = await inbox(owner);
      assert.equal(data.notifications.length, 100);
      const seedIds = data.notifications
        .filter((e) => +new Date(e.createdAt) === +createdAt)
        .map((e) => e.id);
      assert.deepEqual(
        seedIds,
        extra
          .map((c) => String(c._id))
          .sort()
          .reverse()
          .slice(0, seedIds.length),
      );
      await api('delete', url, owner).expect(204);
      assert.deepEqual(await inbox(owner), { notifications: [], unreadCount: 0 });
      assert.deepEqual(
        (await mongoose.connection.db.listCollections().toArray()).map((c) => c.name).sort(),
        ['posts', 'users'],
      );
    } finally {
      try {
        await mongoose.connection.dropDatabase();
      } finally {
        await mongoose.disconnect();
      }
    }
  },
);
