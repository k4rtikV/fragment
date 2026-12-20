import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Types } from 'mongoose';
import request from 'supertest';
import { maxBookmarksPerUser } from '../src/utils/bookmarkLimits.js';
import { createPostFixture, png } from './helpers/postFixtures.js';
import { origin } from './helpers/testApp.js';

const listPath = '/api/users/me/bookmarks';
const write = (app, method, path, cookie) =>
  request(app)[method](path).set('Origin', origin).set('Cookie', cookie);
const get = (app, path, cookie) => request(app).get(path).set('Cookie', cookie);

test('bookmarks are private, persistent, idempotent and do not copy media or change post engagement', async () => {
  const { app, owner, other, users, media } = await createPostFixture();
  const post = (
    await write(app, 'post', '/api/posts', owner)
      .field('text', 'Saved photo')
      .attach('image', png, 'photo.png')
      .expect(201)
  ).body.post;
  const path = '/api/posts/' + post.id;
  await request(app).get(listPath).expect(401);
  await request(app)
    .put(path + '/bookmark')
    .set('Origin', origin)
    .expect(401);
  await request(app)
    .delete(path + '/bookmark')
    .set('Origin', origin)
    .expect(401);
  await write(app, 'put', path + '/bookmark', other)
    .set('Origin', 'https://bad.example')
    .expect(403);
  for (let i = 0; i < 2; i++) {
    const result = await write(app, 'put', path + '/bookmark', other).expect(200);
    assert.deepEqual(result.body, { bookmarkedByMe: true });
  }
  const otherUser = [...users.records.values()].find((u) => u.username === 'other');
  assert.deepEqual(otherUser.bookmarks, [post.id]);
  const saved = await get(app, listPath, other).expect(200);
  assert.equal(saved.headers['cache-control'], 'no-store');
  assert.deepEqual(saved.body, { posts: [{ ...post, bookmarkedByMe: true }], nextCursor: null });
  assert.deepEqual((await get(app, listPath, owner).expect(200)).body.posts, []);
  assert.equal((await get(app, path, owner).expect(200)).body.post.bookmarkedByMe, false);
  assert.equal((await request(app).get(path)).body.post.bookmarkedByMe, false);
  for (const sort of ['latest', 'liked', 'discussed']) {
    assert.equal(
      (await get(app, '/api/posts?sort=' + sort, other)).body.posts[0].bookmarkedByMe,
      true,
    );
    assert.equal(
      (await get(app, '/api/posts?sort=' + sort, owner)).body.posts[0].bookmarkedByMe,
      false,
    );
  }
  assert.equal(
    (await get(app, '/api/users/owner/posts', other)).body.posts[0].bookmarkedByMe,
    true,
  );
  assert.equal(
    (await get(app, '/api/users/owner/posts', owner)).body.posts[0].bookmarkedByMe,
    false,
  );
  assert.equal((await request(app).get('/api/users/other')).body.profile.bookmarks, undefined);
  assert.equal((await get(app, '/api/auth/me', other)).body.user.bookmarks, undefined);
  await get(app, listPath + '?userId=' + otherUser._id, owner).expect(400);
  await get(app, '/api/users/other/bookmarks', owner).expect(404);
  const edited = await write(app, 'patch', path, owner)
    .send({ text: 'Edited current content', version: 0, imageAction: 'keep' })
    .expect(200);
  assert.equal(edited.body.post.bookmarkedByMe, false);
  assert.equal((await get(app, listPath, other)).body.posts[0].text, 'Edited current content');
  assert.equal(media.uploaded.length, 1);
  assert.deepEqual(media.removed, []);
  for (let i = 0; i < 2; i++) {
    assert.deepEqual((await write(app, 'delete', path + '/bookmark', other).expect(200)).body, {
      bookmarkedByMe: false,
    });
  }
  assert.deepEqual((await get(app, listPath, other)).body.posts, []);
  assert.equal(otherUser.bookmarks.length, 0);
});

test('bookmark pagination is stable and skips deleted or stale references, and cleanup is account-independent', async () => {
  const { app, owner, other, users, posts } = await createPostFixture();
  const ids = [];
  for (let i = 0; i < 7; i++) {
    const id = (
      await write(app, 'post', '/api/posts', owner)
        .send({ text: 'P ' + i })
        .expect(201)
    ).body.post.id;
    ids.push(id);
    await write(app, 'put', '/api/posts/' + id + '/bookmark', other).expect(200);
    await write(app, 'put', '/api/posts/' + id + '/bookmark', owner).expect(200);
  }
  for (const post of posts.records.values()) post.createdAt = new Date('2026-01-01');
  const stale = String(new Types.ObjectId());
  const otherUser = [...users.records.values()].find((u) => u.username === 'other');
  otherUser.bookmarks.push(stale);
  await write(app, 'delete', '/api/posts/' + ids[0], owner).expect(204);
  for (const u of users.records.values()) assert.ok(!u.bookmarks.includes(ids[0]));
  await write(app, 'put', '/api/posts/' + ids[0] + '/bookmark', other).expect(404);
  await write(app, 'put', '/api/posts/nope/bookmark', other).expect(400);
  await write(app, 'delete', '/api/posts/' + stale + '/bookmark', other).expect(200);
  otherUser.bookmarks.push(stale);
  let cursor;
  const seen = [];
  do {
    const page = await get(app, listPath, other)
      .query({ limit: 2, ...(cursor && { cursor }) })
      .expect(200);
    seen.push(...page.body.posts.map((p) => p.id));
    assert.ok(page.body.posts.every((p) => p.bookmarkedByMe));
    cursor = page.body.nextCursor;
  } while (cursor);
  assert.deepEqual(seen, ids.slice(1).sort().reverse());
  await get(app, listPath + '?cursor=bad', other).expect(400);
  await get(app, listPath + '?limit=21', other).expect(400);
});

test('bookmark cap allows repeated saves but rejects new saves until capacity is available', async () => {
  const { app, other, users, posts } = await createPostFixture();
  const author = [...users.records.values()].find((u) => u.username === 'owner');
  const viewer = [...users.records.values()].find((u) => u.username === 'other');
  const data = {
    author: { userId: author._id, username: author.username, displayName: author.displayName },
    text: 'Test',
    image: null,
  };
  for (let i = 0; i < maxBookmarksPerUser; i++) {
    const row = await posts.create(data);
    viewer.bookmarks.push(row._id);
  }
  const existing = viewer.bookmarks[0];
  const target = (await posts.create(data))._id;
  const path = '/api/posts/' + target + '/bookmark';
  await write(app, 'put', '/api/posts/' + existing + '/bookmark', other).expect(200);
  const result = await write(app, 'put', path, other).expect(409);
  assert.equal(result.body.error.code, 'BOOKMARK_LIMIT');
  posts.records.delete(existing); // Simulate an earlier incomplete deletion cleanup.
  await write(app, 'put', path, other).expect(200);
  assert.equal(viewer.bookmarks.length, maxBookmarksPerUser);
  assert.ok(viewer.bookmarks.includes(target));
  assert.ok(!viewer.bookmarks.includes(existing));
});
