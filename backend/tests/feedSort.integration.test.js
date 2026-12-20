import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { test } from 'node:test';
import mongoose from 'mongoose';
import request from 'supertest';
import { Post } from '../src/models/Post.js';
import { User } from '../src/models/User.js';
import { postRepository } from '../src/services/postRepository.js';
import { createPostFixture } from './helpers/postFixtures.js';
import { origin } from './helpers/testApp.js';

const uri = process.env.TEST_MONGODB_URI;

test(
  'MongoDB ranks all posts by live counts and paginates tied ranks without additional collections',
  { skip: !uri },
  async () => {
    await mongoose.connect(uri, {
      dbName: 'fragment_test_' + randomUUID().replaceAll('-', ''),
      serverSelectionTimeoutMS: 10000,
    });
    try {
      await Promise.all([User.init(), Post.init()]);
      const { app, owner, other } = await createPostFixture({ posts: postRepository });
      const api = (method, path, cookie) =>
        request(app)[method](path).set('Origin', origin).set('Cookie', cookie);
      const rows = [];
      for (let i = 0; i < 7; i++) {
        const id = (
          await api('post', '/api/posts', owner)
            .send({ text: 'Post ' + i })
            .expect(201)
        ).body.post.id;
        const likes = i % 3;
        const comments = (i + 1) % 4;
        if (likes > 0) await api('put', '/api/posts/' + id + '/like', other).expect(200);
        if (likes > 1) await api('put', '/api/posts/' + id + '/like', owner).expect(200);
        for (let j = 0; j < comments; j++)
          await api('post', '/api/posts/' + id + '/comments', other)
            .send({ text: 'C ' + j })
            .expect(201);
        rows.push({ id, likes, comments });
      }
      await Post.collection.updateMany(
        {},
        { $set: { createdAt: new Date('2026-01-01T00:00:00Z') } },
      );
      for (const sort of ['liked', 'discussed', 'latest']) {
        const seen = [];
        let cursor;
        do {
          const response = await api('get', '/api/posts', other)
            .query({ sort, limit: 2, ...(cursor ? { cursor } : {}) })
            .expect(200);
          for (const post of response.body.posts) {
            assert.equal(post.likedByMe, rows.find((r) => r.id === post.id).likes > 0);
            seen.push(post.id);
          }
          cursor = response.body.nextCursor;
        } while (cursor);
        const expected = [...rows]
          .sort(
            (a, b) =>
              (sort === 'liked'
                ? b.likes - a.likes
                : sort === 'discussed'
                  ? b.comments - a.comments
                  : 0) || b.id.localeCompare(a.id),
          )
          .map((row) => row.id);
        assert.deepEqual(seen, expected);
      }
      const target = rows.at(-1).id;
      await api('put', '/api/posts/' + target + '/like', owner).expect(200);
      await api('put', '/api/posts/' + target + '/like', other).expect(200);
      assert.equal(
        (await request(app).get('/api/posts?sort=liked').expect(200)).body.posts[0].id,
        target,
      );
      await api('delete', '/api/posts/' + target + '/like', owner).expect(200);
      assert.notEqual(
        (await request(app).get('/api/posts?sort=liked').expect(200)).body.posts[0].id,
        target,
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
