import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Types } from 'mongoose';
import request from 'supertest';
import { createPostFixture } from './helpers/postFixtures.js';
import { origin } from './helpers/testApp.js';
import { maxLikesPerPost, maxCommentsPerPost } from '../src/utils/engagementLimits.js';

function write(app, method, path, cookie) {
  return request(app)[method](path).set('Origin', origin).set('Cookie', cookie);
}

async function setup() {
  const fixture = await createPostFixture();
  const { app, owner } = fixture;
  const created = await write(app, 'post', '/api/posts', owner).send({ text: 'Hello' }).expect(201);
  return { ...fixture, id: created.body.post.id, path: '/api/posts/' + created.body.post.id };
}

test('likes are idempotent, personalized, public counts are visible, and users can unlike', async () => {
  const { app, owner, other, path } = await setup();
  const likePath = path + '/like';
  const first = await write(app, 'put', likePath, other).expect(200);
  assert.deepEqual(first.body, { likesCount: 1, likedByMe: true });
  assert.deepEqual((await write(app, 'put', likePath, other).expect(200)).body, first.body);
  const guest = await request(app).get(path).expect(200);
  assert.equal(guest.body.post.likesCount, 1);
  assert.equal(guest.body.post.likedByMe, false);
  assert.equal(guest.body.post.likes, undefined);
  const ownView = await request(app).get(path).set('Cookie', owner).expect(200);
  assert.equal(ownView.body.post.likedByMe, false);
  const otherFeed = await request(app).get('/api/posts').set('Cookie', other).expect(200);
  assert.equal(otherFeed.body.posts[0].likedByMe, true);
  assert.equal(otherFeed.headers['cache-control'], 'no-store');
  await write(app, 'put', likePath, owner).expect(200);
  const unlike = await write(app, 'delete', likePath, other).expect(200);
  assert.deepEqual(unlike.body, { likesCount: 1, likedByMe: false });
  assert.deepEqual((await write(app, 'delete', likePath, other).expect(200)).body, unlike.body);
});

test('engagement writes require auth and approved origin, unknown posts and malformed IDs are rejected', async () => {
  const { app, owner, path } = await setup();
  for (const [method, url] of [
    ['put', path + '/like'],
    ['delete', path + '/like'],
    ['post', path + '/comments'],
    ['delete', path + '/comments/' + new Types.ObjectId()],
  ]) {
    await request(app)[method](url).set('Origin', origin).send({ text: 'guest' }).expect(401);
  }
  await write(app, 'put', path + '/like', owner)
    .set('Origin', 'https://invalid.example')
    .expect(403);
  const missing = '/api/posts/' + new Types.ObjectId();
  await write(app, 'put', missing + '/like', owner).expect(404);
  await write(app, 'post', missing + '/comments', owner)
    .send({ text: 'missing' })
    .expect(404);
  await request(app)
    .get(missing + '/comments')
    .expect(404);
  await request(app).get('/api/posts/not-an-id/comments').expect(400);
  await write(app, 'delete', path + '/comments/bad', owner).expect(400);
});

test('comment validation, public reads, owner-only deletion and counts', async () => {
  const { app, owner, other, path } = await setup();
  const comments = path + '/comments';
  await write(app, 'post', comments, other).send({ text: '  ' }).expect(400);
  await write(app, 'post', comments, other)
    .send({ text: 'a'.repeat(501) })
    .expect(400);
  await write(app, 'post', comments, other).send({ text: 'valid', userId: 'forged' }).expect(400);
  const created = await write(app, 'post', comments, other)
    .send({ text: '  Nice post!  ' })
    .expect(201);
  assert.equal(created.body.comment.text, 'Nice post!');
  assert.equal(created.body.comment.author.username, 'other');
  const guest = await request(app).get(comments).expect(200);
  assert.deepEqual(guest.body.comments, [created.body.comment]);
  assert.equal(guest.body.nextCursor, null);
  assert.deepEqual(Object.keys(guest.body.comments[0].author).sort(), [
    'displayName',
    'id',
    'username',
  ]);
  assert.equal((await request(app).get(path)).body.post.commentsCount, 1);
  const target = comments + '/' + created.body.comment.id;
  // Owning the post does not grant the right to delete someone else's comment.
  await write(app, 'delete', target, owner).expect(404);
  await write(app, 'delete', target, other).expect(204);
  await write(app, 'delete', target, other).expect(404);
  assert.equal((await request(app).get(path)).body.post.commentsCount, 0);
  assert.deepEqual((await request(app).get(comments)).body.comments, []);
});

test('comments use stable composite cursors even at identical timestamps', async () => {
  const { app, owner, path, posts, id } = await setup();
  for (let i = 0; i < 7; i++) {
    await write(app, 'post', path + '/comments', owner)
      .send({ text: String(i) })
      .expect(201);
  }
  for (const comment of posts.records.get(id).comments)
    comment.createdAt = new Date('2026-01-01T00:00:00Z');
  let cursor;
  const ids = [];
  do {
    const page = await request(app)
      .get(path + '/comments')
      .query({ limit: 3, ...(cursor && { cursor }) })
      .expect(200);
    ids.push(...page.body.comments.map((item) => item.id));
    cursor = page.body.nextCursor;
  } while (cursor);
  assert.deepEqual(
    ids,
    posts.records
      .get(id)
      .comments.map((comment) => String(comment._id))
      .sort()
      .reverse(),
  );
  await request(app)
    .get(path + '/comments?cursor=invalid')
    .expect(400);
  await request(app)
    .get(path + '/comments?limit=31')
    .expect(400);
});

test('embedded engagement caps and independent posting/engagement rate limits', async () => {
  const { app, owner, other, path, posts, id } = await setup();
  const post = posts.records.get(id);
  post.likes = Array.from({ length: maxLikesPerPost }, () => ({
    userId: new Types.ObjectId(),
    username: 'user',
  }));
  await write(app, 'put', path + '/like', other).expect(409);
  post.comments = Array.from({ length: maxCommentsPerPost }, () => ({
    _id: new Types.ObjectId(),
    userId: new Types.ObjectId(),
    username: 'user',
    displayName: 'User',
    text: 'Test',
    createdAt: new Date(),
  }));
  await write(app, 'post', path + '/comments', other)
    .send({ text: 'full' })
    .expect(409);
  post.comments = [];
  for (let i = 0; i < 20; i++)
    await write(app, 'post', path + '/comments', owner)
      .send({ text: String(i) })
      .expect(201);
  await write(app, 'post', path + '/comments', owner)
    .send({ text: 'rate limit' })
    .expect(429);
  await write(app, 'post', '/api/posts', owner).send({ text: 'Unrelated post' }).expect(201);
  await write(app, 'delete', path, owner).expect(204);
  await request(app)
    .get(path + '/comments')
    .expect(404);
});

test('public paginated liker identities include legacy likes and exclude private notification fields', async () => {
  const { app, owner, other, path, id, posts } = await setup();
  const url = path + '/likes';
  const empty = await request(app).get(url).expect(200);
  assert.deepEqual(empty.body, { likes: [], nextCursor: null });
  await write(app, 'put', path + '/like', owner).expect(200);
  await write(app, 'put', path + '/like', other).expect(200);
  await write(app, 'put', path + '/like', other).expect(200);
  const legacy = { userId: new Types.ObjectId(), username: 'legacy' };
  posts.records.get(id).likes.push(legacy);
  const result = [];
  let cursor;
  do {
    const page = await request(app)
      .get(url)
      .query({ limit: 1, ...(cursor && { cursor }) })
      .expect(200);
    assert.equal(page.headers['cache-control'], 'no-store');
    assert.ok(page.body.likes.length <= 1);
    for (const like of page.body.likes) {
      assert.deepEqual(Object.keys(like).sort(), ['displayName', 'id', 'username']);
      result.push(like);
    }
    cursor = page.body.nextCursor;
  } while (cursor);
  assert.deepEqual(
    result.map((like) => like.id),
    result
      .map((like) => like.id)
      .sort()
      .reverse(),
  );
  assert.deepEqual(result.map((like) => like.username).sort(), ['legacy', 'other', 'owner']);
  assert.equal(result.find((like) => like.username === 'legacy').displayName, 'legacy');
  await write(app, 'delete', path + '/like', other).expect(200);
  const after = await request(app).get(url).expect(200);
  assert.deepEqual(after.body.likes.map((like) => like.username).sort(), ['legacy', 'owner']);
  for (const query of [{ limit: 31 }, { limit: 0 }, { cursor: 'invalid' }, { username: 'owner' }])
    await request(app).get(url).query(query).expect(400);
  await request(app).get('/api/posts/invalid/likes').expect(400);
  await write(app, 'delete', path, owner).expect(204);
  await request(app).get(url).expect(404);
});
