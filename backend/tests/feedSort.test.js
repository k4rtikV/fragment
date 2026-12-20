import assert from 'node:assert/strict';
import { test } from 'node:test';
import request from 'supertest';
import { createPostFixture } from './helpers/postFixtures.js';
import { origin } from './helpers/testApp.js';
import { encodeCursor } from '../src/utils/postCursor.js';

function write(app, method, path, cookie) {
  return request(app)[method](path).set('Origin', origin).set('Cookie', cookie);
}

// Distinct rankings, zero engagement, identical timestamps and tied scores.
const ranks = [
  { text: 'Old favorite', likes: 2, comments: 0, date: '2026-01-01T00:00:00Z' },
  { text: 'Discussion', likes: 0, comments: 3, date: '2026-01-02T00:00:00Z' },
  { text: 'Tied A', likes: 1, comments: 1, date: '2026-01-03T00:00:00Z' },
  { text: 'Tied B', likes: 1, comments: 1, date: '2026-01-03T00:00:00Z' },
  { text: 'New post', likes: 0, comments: 0, date: '2026-01-04T00:00:00Z' },
];

async function fixture() {
  const data = await createPostFixture();
  const { app, owner, other, posts } = data;
  const created = [];
  for (const row of ranks) {
    const result = await write(app, 'post', '/api/posts', owner)
      .send({ text: row.text })
      .expect(201);
    const id = result.body.post.id;
    const path = '/api/posts/' + id;
    if (row.likes > 0) await write(app, 'put', path + '/like', other).expect(200);
    if (row.likes > 1) await write(app, 'put', path + '/like', owner).expect(200);
    for (let i = 0; i < row.comments; i++) {
      await write(app, 'post', path + '/comments', other)
        .send({ text: 'Comment ' + i })
        .expect(201);
    }
    posts.records.get(id).createdAt = new Date(row.date);
    created.push({ ...row, id });
  }
  return { ...data, created };
}

function expected(rows, sort) {
  return [...rows]
    .sort(
      (a, b) =>
        (sort === 'liked'
          ? b.likes - a.likes
          : sort === 'discussed'
            ? b.comments - a.comments
            : 0) ||
        new Date(b.date) - new Date(a.date) ||
        b.id.localeCompare(a.id),
    )
    .map((row) => row.id);
}

test('all feed sorts use complete server-side rankings with score, date, ID tie-breaking and viewer-scoped likes', async () => {
  const { app, other, created } = await fixture();
  for (const sort of ['latest', 'liked', 'discussed']) {
    const ids = [];
    let cursor;
    do {
      const page = await request(app)
        .get('/api/posts')
        .set('Cookie', other)
        .query({ sort, limit: 2, ...(cursor ? { cursor } : {}) })
        .expect(200);
      assert.equal(page.headers['cache-control'], 'no-store');
      for (const post of page.body.posts) {
        const original = created.find((row) => row.id === post.id);
        assert.equal(post.likesCount, original.likes);
        assert.equal(post.commentsCount, original.comments);
        assert.equal(post.likedByMe, original.likes > 0);
        assert.equal(post.likes, undefined);
        assert.equal(post.comments, undefined);
        ids.push(post.id);
      }
      cursor = page.body.nextCursor;
    } while (cursor);
    assert.deepEqual(ids, expected(created, sort));
    const guest = await request(app).get('/api/posts').query({ sort }).expect(200);
    assert.ok(guest.body.posts.every((post) => !post.likedByMe));
    assert.deepEqual(
      guest.body.posts.map((post) => post.id),
      expected(created, sort),
    );
  }
  const defaultFeed = await request(app).get('/api/posts').expect(200);
  assert.deepEqual(
    defaultFeed.body.posts.map((post) => post.id),
    expected(created, 'latest'),
  );
});

test('ranked cursors reject mode mismatches, forged rank values and invalid sort parameters', async () => {
  const { app, created } = await fixture();
  for (const sort of ['latest', 'liked', 'discussed']) {
    const first = await request(app).get('/api/posts').query({ sort, limit: 1 }).expect(200);
    for (const wrong of ['latest', 'liked', 'discussed'].filter((m) => m !== sort)) {
      await request(app)
        .get('/api/posts')
        .query({ sort: wrong, cursor: first.body.nextCursor })
        .expect(400);
    }
    await request(app)
      .get('/api/users/owner/posts')
      .query({ cursor: first.body.nextCursor })
      .expect(400);
  }
  for (const query of [
    'sort=unknown',
    'sort%5B%24ne%5D=liked',
    'sort=liked&sort=discussed',
    'sort=',
  ]) {
    await request(app)
      .get('/api/posts?' + query)
      .expect(400);
  }
  const chronological = encodeCursor({ _id: created[0].id, createdAt: created[0].date });
  await request(app).get('/api/posts').query({ sort: 'latest', cursor: chronological }).expect(400);
  const ranked = encodeCursor(
    { _id: created[0].id, createdAt: created[0].date, likesCount: 5001 },
    'liked',
  );
  await request(app).get('/api/posts').query({ sort: 'liked', cursor: ranked }).expect(400);
  for (const score of [-1, 0.2, '2', null]) {
    const forged = Buffer.from(
      JSON.stringify({ id: created[0].id, createdAt: created[0].date, sort: 'liked', score }),
    ).toString('base64url');
    await request(app).get('/api/posts').query({ sort: 'liked', cursor: forged }).expect(400);
  }
});

test('like, unlike and comment mutations change the live ranking without stored counters', async () => {
  const { app, owner, other, created } = await fixture();
  const favorite = '/api/posts/' + created[0].id;
  const newer = '/api/posts/' + created[4].id;
  await write(app, 'delete', favorite + '/like', owner).expect(200);
  await write(app, 'delete', favorite + '/like', other).expect(200);
  await write(app, 'put', newer + '/like', other).expect(200);
  await write(app, 'put', newer + '/like', owner).expect(200);
  const liked = await request(app).get('/api/posts?sort=liked').expect(200);
  assert.equal(liked.body.posts[0].id, created[4].id);
  const discussion = '/api/posts/' + created[1].id;
  const original = await request(app)
    .get(discussion + '/comments')
    .expect(200);
  for (const comment of original.body.comments)
    await write(app, 'delete', discussion + '/comments/' + comment.id, other).expect(204);
  const discussed = await request(app).get('/api/posts?sort=discussed').expect(200);
  assert.equal(discussed.body.posts[0].commentsCount, 1);
  assert.equal(discussed.body.posts.find((post) => post.id === created[1].id).commentsCount, 0);
});
