import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { test } from 'node:test';
import mongoose from 'mongoose';
import request from 'supertest';
import { Post } from '../src/models/Post.js';
import { User } from '../src/models/User.js';
import { postRepository } from '../src/services/postRepository.js';
import { createPostFixture, png } from './helpers/postFixtures.js';
import { origin } from './helpers/testApp.js';

const uri = process.env.TEST_MONGODB_URI;
test(
  'real MongoDB persists posts, indexes cursor order and enforces atomic versions and ownership in exactly two collections',
  { skip: !uri },
  async () => {
    await mongoose.connect(uri, {
      dbName: 'fragment_test_' + randomUUID().replaceAll('-', ''),
      serverSelectionTimeoutMS: 10000,
    });
    try {
      await Promise.all([User.init(), Post.init()]);
      const { app, owner, other, media } = await createPostFixture({ posts: postRepository });
      const ids = [];
      for (let i = 0; i < 4; i++) {
        const result = await request(app)
          .post('/api/posts')
          .set('Origin', origin)
          .set('Cookie', owner)
          .field('text', 'Post ' + i)
          .attach('image', png, 'photo.png')
          .expect(201);
        ids.push(result.body.post.id);
      }
      await Post.collection.updateMany(
        {},
        { $set: { createdAt: new Date('2026-01-01T00:00:00Z') } },
      );
      const page = await request(app).get('/api/posts?limit=2').expect(200);
      const next = await request(app)
        .get('/api/posts')
        .query({ limit: 2, cursor: page.body.nextCursor })
        .expect(200);
      assert.deepEqual(
        [...page.body.posts, ...next.body.posts].map((post) => post.id),
        ids.sort().reverse(),
      );
      assert.equal(next.body.nextCursor, null);
      const path = '/api/posts/' + ids[0];
      const edit = { text: 'Changed', version: 0, imageAction: 'keep' };
      await request(app)
        .patch(path)
        .set('Origin', origin)
        .set('Cookie', other)
        .send(edit)
        .expect(404);
      const results = await Promise.all(
        [1, 2].map(() =>
          request(app).patch(path).set('Origin', origin).set('Cookie', owner).send(edit),
        ),
      );
      assert.deepEqual(results.map((result) => result.status).sort(), [200, 409]);
      await request(app).delete(path).set('Origin', origin).set('Cookie', owner).expect(204);
      assert.equal(media.removed.length, 1);
      await request(app).get(path).expect(404);
      assert.deepEqual(
        (await mongoose.connection.db.listCollections().toArray())
          .map((collection) => collection.name)
          .sort(),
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
