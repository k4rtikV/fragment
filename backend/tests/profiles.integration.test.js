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
  'MongoDB public profiles use author-scoped pagination, current counts, and the existing two collections',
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
        return { id: String(user._id), cookie: 'fragment_session=' + token };
      }
      const owner = await account('owner');
      const other = await account('other');
      const api = (method, path, account) =>
        request(app)[method](path).set('Origin', origin).set('Cookie', account.cookie);
      const ids = [];
      for (let i = 0; i < 5; i++) {
        ids.push(
          (
            await api('post', '/api/posts', owner)
              .send({ text: 'Owner ' + i })
              .expect(201)
          ).body.post.id,
        );
        await api('post', '/api/posts', other)
          .send({ text: 'Other ' + i })
          .expect(201);
      }
      await Post.collection.updateMany(
        {},
        { $set: { createdAt: new Date('2026-01-01T00:00:00Z') } },
      );
      await api('put', '/api/posts/' + ids[0] + '/like', other).expect(200);
      const stats = (await request(app).get('/api/users/owner').expect(200)).body.profile;
      assert.deepEqual(Object.keys(stats).sort(), [
        'createdAt',
        'displayName',
        'id',
        'likesReceived',
        'postsCount',
        'username',
      ]);
      assert.equal(stats.id, owner.id);
      assert.equal(stats.postsCount, 5);
      assert.equal(stats.likesReceived, 1);
      let cursor;
      const seen = [];
      do {
        const page = await api('get', '/api/users/owner/posts', other)
          .query({ limit: 2, ...(cursor ? { cursor } : {}) })
          .expect(200);
        for (const post of page.body.posts) {
          assert.equal(post.author.id, owner.id);
          assert.equal(post.likedByMe, post.id === ids[0]);
          seen.push(post.id);
        }
        cursor = page.body.nextCursor;
      } while (cursor);
      assert.deepEqual(seen, [...ids].sort().reverse());
      await api('delete', '/api/posts/' + ids[0], owner).expect(204);
      const after = (await request(app).get('/api/users/owner').expect(200)).body.profile;
      assert.equal(after.postsCount, 4);
      assert.equal(after.likesReceived, 0);
      assert.ok(
        (await Post.collection.indexes()).some(
          (i) => i.key['author.userId'] === 1 && i.key.createdAt === -1 && i.key._id === -1,
        ),
      );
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
