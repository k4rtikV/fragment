import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { test } from 'node:test';
import mongoose, { Types } from 'mongoose';
import request from 'supertest';
import { Post } from '../src/models/Post.js';
import { User } from '../src/models/User.js';
import { postRepository } from '../src/services/postRepository.js';
import { createPostFixture } from './helpers/postFixtures.js';
import { origin } from './helpers/testApp.js';
import { maxLikesPerPost, maxCommentsPerPost } from '../src/utils/engagementLimits.js';

const uri = process.env.TEST_MONGODB_URI;
test(
  'MongoDB atomically protects embedded engagement, paginates and preserves two collections',
  { skip: !uri },
  async () => {
    await mongoose.connect(uri, {
      dbName: 'fragment_test_' + randomUUID().replaceAll('-', ''),
      serverSelectionTimeoutMS: 10000,
    });
    try {
      await Promise.all([User.init(), Post.init()]);
      const { app, owner, other } = await createPostFixture({ posts: postRepository });
      const write = (method, url, cookie = owner) =>
        request(app)[method](url).set('Origin', origin).set('Cookie', cookie);
      const created = await write('post', '/api/posts').send({ text: 'Atomic test' }).expect(201);
      const id = created.body.post.id;
      const path = '/api/posts/' + id;
      const before = await Post.findById(id).lean();
      const concurrent = await Promise.all(
        Array.from({ length: 12 }, () => write('put', path + '/like', other).expect(200)),
      );
      assert.ok(
        concurrent.every((response) => response.body.likesCount === 1 && response.body.likedByMe),
      );
      assert.equal((await Post.findById(id).lean()).likes.length, 1);
      await write('put', path + '/like').expect(200);
      const feed = await request(app).get('/api/posts').set('Cookie', owner).expect(200);
      assert.equal(feed.body.posts[0].likedByMe, true);
      assert.equal(feed.body.posts[0].likesCount, 2);
      assert.equal((await request(app).get(path)).body.post.likedByMe, false);
      // Public liker pagination is compatible with legacy rows that predate notifications.
      const legacy = { userId: new Types.ObjectId(), username: 'legacy' };
      await Post.collection.updateOne(
        { _id: new Types.ObjectId(id) },
        { $push: { likes: legacy } },
      );
      let likesCursor;
      const publicLikes = [];
      do {
        const page = await request(app)
          .get(path + '/likes')
          .query({ limit: 1, ...(likesCursor && { cursor: likesCursor }) })
          .expect(200);
        publicLikes.push(...page.body.likes);
        likesCursor = page.body.nextCursor;
      } while (likesCursor);
      assert.deepEqual(publicLikes.map((like) => like.username).sort(), [
        'legacy',
        'other',
        'owner',
      ]);
      assert.deepEqual(
        publicLikes.map((like) => like.id),
        publicLikes
          .map((like) => like.id)
          .sort()
          .reverse(),
      );
      assert.equal(publicLikes.find((like) => like.username === 'legacy').displayName, 'legacy');
      assert.ok(
        publicLikes.every(
          (like) => Object.keys(like).sort().join(',') === 'displayName,id,username',
        ),
      );
      await Post.collection.updateOne(
        { _id: new Types.ObjectId(id) },
        { $pull: { likes: { userId: legacy.userId } } },
      );

      await Promise.all(
        Array.from({ length: 5 }, () => write('delete', path + '/like', other).expect(200)),
      );
      assert.equal((await Post.findById(id).lean()).likes.length, 1);

      const createdComments = await Promise.all(
        Array.from({ length: 6 }, (_, index) =>
          write('post', path + '/comments', other)
            .send({ text: String(index) })
            .expect(201),
        ),
      );
      const ids = createdComments
        .map((item) => item.body.comment.id)
        .sort()
        .reverse();
      await Post.collection.updateOne(
        { _id: new Types.ObjectId(id) },
        { $set: { 'comments.$[].createdAt': new Date('2026-01-01T00:00:00Z') } },
      );
      let cursor;
      const seen = [];
      do {
        const page = await request(app)
          .get(path + '/comments')
          .query({ limit: 2, ...(cursor && { cursor }) })
          .expect(200);
        seen.push(...page.body.comments.map((comment) => comment.id));
        cursor = page.body.nextCursor;
      } while (cursor);
      assert.deepEqual(seen, ids);
      const next = path + '/comments/' + ids[0];
      await write('delete', next, owner).expect(404);
      await write('delete', next, other).expect(204);
      const after = await Post.findById(id).lean();
      assert.equal(after.comments.length, 5);
      assert.equal(after.contentVersion, before.contentVersion);
      assert.equal(+after.updatedAt, +before.updatedAt);
      assert.equal(after.editedAt, null);
      await write('patch', path)
        .send({ text: 'Edited', imageAction: 'keep', version: 0 })
        .expect(200);

      // Fill to one below each cap, then race two writes. Only one may be accepted.
      const fakeLikes = Array.from({ length: maxLikesPerPost - 1 }, () => ({
        userId: new Types.ObjectId(),
        username: 'test_user',
      }));
      const fakeComments = Array.from({ length: maxCommentsPerPost - 1 }, () => ({
        _id: new Types.ObjectId(),
        userId: new Types.ObjectId(),
        username: 'test_user',
        displayName: 'Test',
        text: 'test',
        createdAt: new Date(),
      }));
      await Post.collection.updateOne(
        { _id: new Types.ObjectId(id) },
        { $set: { likes: fakeLikes, comments: fakeComments } },
      );
      const likes = await Promise.all([
        write('put', path + '/like'),
        write('put', path + '/like', other),
      ]);
      assert.deepEqual(likes.map((result) => result.status).sort(), [200, 409]);
      const comments = await Promise.all([
        write('post', path + '/comments').send({ text: 'one' }),
        write('post', path + '/comments', other).send({ text: 'two' }),
      ]);
      assert.deepEqual(comments.map((result) => result.status).sort(), [201, 409]);
      const capped = await Post.findById(id).lean();
      assert.equal(capped.likes.length, maxLikesPerPost);
      assert.equal(capped.comments.length, maxCommentsPerPost);
      await write('delete', path).expect(204);
      await request(app)
        .get(path + '/comments')
        .expect(404);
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
