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
import { maxBookmarksPerUser } from '../src/utils/bookmarkLimits.js';
import { baseConfig, origin } from './helpers/testApp.js';
import { createFakeMedia } from './helpers/postFixtures.js';

const uri = process.env.TEST_MONGODB_URI;

test(
  'MongoDB bookmark references are atomic, bounded, private, paginated and cleaned on deletion',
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
      const viewer = await account('viewer');
      const api = (method, path, account) =>
        request(app)[method](path).set('Origin', origin).set('Cookie', account.cookie);
      const list = '/api/users/me/bookmarks';
      // Simulate a legacy user without the new field.
      await User.collection.updateOne({ _id: viewer.user._id }, { $unset: { bookmarks: '' } });
      const rows = await Post.insertMany(
        Array.from({ length: maxBookmarksPerUser + 2 }, (_, i) => ({
          author: { userId: owner.user._id, username: 'owner', displayName: 'owner' },
          text: 'Post ' + i,
          createdAt: new Date('2026-01-01'),
        })),
      );
      const first = String(rows[0]._id);
      const path = '/api/posts/' + first + '/bookmark';
      const responses = await Promise.all(
        Array.from({ length: 8 }, () => api('put', path, viewer).expect(200)),
      );
      assert.ok(responses.every((r) => r.body.bookmarkedByMe));
      let stored = await User.findById(viewer.user._id).select('+bookmarks').lean();
      assert.deepEqual(stored.bookmarks.map(String), [first]);
      assert.equal(
        (await api('get', '/api/posts/' + first, viewer)).body.post.bookmarkedByMe,
        true,
      );
      assert.equal(
        (await api('get', '/api/posts/' + first, owner)).body.post.bookmarkedByMe,
        false,
      );
      assert.equal((await api('get', '/api/auth/me', viewer)).body.user.bookmarks, undefined);
      assert.equal((await request(app).get('/api/users/viewer')).body.profile.bookmarks, undefined);
      assert.deepEqual((await api('get', list, owner)).body.posts, []);
      assert.equal((await api('get', list, viewer)).body.posts[0].id, first);
      // Fill to one below capacity and race two different saves; at most one may succeed.
      await User.updateOne(
        { _id: viewer.user._id },
        { $set: { bookmarks: rows.slice(0, maxBookmarksPerUser - 1).map((r) => r._id) } },
      );
      const race = await Promise.all(
        [rows[maxBookmarksPerUser - 1], rows[maxBookmarksPerUser]].map((row) =>
          api('put', '/api/posts/' + row._id + '/bookmark', viewer),
        ),
      );
      assert.deepEqual(race.map((r) => r.status).sort(), [200, 409]);
      stored = await User.findById(viewer.user._id).select('+bookmarks').lean();
      assert.equal(stored.bookmarks.length, maxBookmarksPerUser);
      const saved = stored.bookmarks.map(String);
      const page = await api('get', list, viewer).query({ limit: 2 }).expect(200);
      assert.deepEqual(
        page.body.posts.map((p) => p.id),
        saved.sort().reverse().slice(0, 2),
      );
      const next = await api('get', list, viewer)
        .query({ limit: 2, cursor: page.body.nextCursor })
        .expect(200);
      assert.deepEqual(
        next.body.posts.map((p) => p.id),
        saved.slice(2, 4),
      );
      await api('put', path, owner).expect(200);
      await api('delete', '/api/posts/' + first, owner).expect(204);
      assert.equal(await User.countDocuments({ bookmarks: first }), 0);
      assert.equal((await api('get', list, owner)).body.posts.length, 0);
      await api('put', '/api/posts/' + rows.at(-1)._id + '/bookmark', viewer).expect(200);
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
