import assert from 'node:assert/strict';
import { test } from 'node:test';
import request from 'supertest';
import { createPostFixture, png } from './helpers/postFixtures.js';
import { origin } from './helpers/testApp.js';

function write(app, method, path, cookie) {
  return request(app)[method](path).set('Origin', origin).set('Cookie', cookie);
}

test('public profiles expose only public fields, with accurate live statistics and no settings', async () => {
  const { app, owner, other, users } = await createPostFixture();
  const record = [...users.records.values()].find((user) => user.username === 'owner');
  // Deliberately return the full account to ensure the controller still uses an allowlist.
  users.findPublicByUsername = async (username) =>
    [...users.records.values()].find((user) => user.username === username) ?? null;

  const empty = await request(app).get('/api/users/owner').expect(200);
  assert.deepEqual(empty.body.profile, {
    id: record._id,
    username: 'owner',
    displayName: 'owner',
    createdAt: record.createdAt.toISOString(),
    postsCount: 0,
    likesReceived: 0,
  });

  const first = await write(app, 'post', '/api/posts', owner).send({ text: 'Hello' }).expect(201);
  const second = await write(app, 'post', '/api/posts', owner)
    .field('text', '')
    .attach('image', png, 'photo.png')
    .expect(201);
  await write(app, 'post', '/api/posts', other).send({ text: 'Other author' }).expect(201);
  const path = '/api/posts/' + first.body.post.id;
  await write(app, 'put', path + '/like', other).expect(200);
  await write(app, 'put', path + '/like', owner).expect(200);
  const profile = await request(app).get('/api/users/OWNER').expect(200);
  assert.deepEqual(profile.body.profile, {
    ...empty.body.profile,
    postsCount: 2,
    likesReceived: 2,
  });
  assert.equal(profile.headers['cache-control'], 'no-store');
  assert.deepEqual(
    (await request(app).get('/api/users/owner').set('Cookie', other).expect(200)).body,
    profile.body,
  );
  await write(app, 'delete', path + '/like', other).expect(200);
  assert.equal((await request(app).get('/api/users/owner')).body.profile.likesReceived, 1);
  await write(app, 'delete', path, owner).expect(204);
  const after = (await request(app).get('/api/users/owner')).body.profile;
  assert.deepEqual(after, { ...empty.body.profile, postsCount: 1, likesReceived: 0 });
  assert.equal(
    (await request(app).get('/api/users/owner/posts')).body.posts[0].id,
    second.body.post.id,
  );
  await write(app, 'patch', '/api/users/owner', owner).send({ displayName: 'Changed' }).expect(404);
});

test('profile pagination is scoped to the author and viewer with stable timestamp ties', async () => {
  const { app, owner, other, posts } = await createPostFixture();
  const ownerIds = [];
  for (let i = 0; i < 5; i++) {
    const created = await write(app, 'post', '/api/posts', owner)
      .send({ text: 'Owner ' + i })
      .expect(201);
    ownerIds.push(created.body.post.id);
    await write(app, 'post', '/api/posts', other)
      .send({ text: 'Other ' + i })
      .expect(201);
  }
  for (const post of posts.records.values()) post.createdAt = new Date('2026-01-01T00:00:00Z');
  await write(app, 'put', '/api/posts/' + ownerIds[0] + '/like', other).expect(200);
  const path = '/api/users/owner/posts';
  const seen = [];
  let cursor;
  do {
    const page = await request(app)
      .get(path)
      .query({ limit: 2, ...(cursor ? { cursor } : {}) })
      .set('Cookie', other)
      .expect(200);
    assert.equal(page.headers['cache-control'], 'no-store');
    for (const post of page.body.posts) {
      assert.equal(post.author.username, 'owner');
      assert.equal(post.likedByMe, post.id === ownerIds[0]);
      assert.equal(post.likes, undefined);
      seen.push(post.id);
    }
    cursor = page.body.nextCursor;
  } while (cursor);
  assert.deepEqual(seen, [...ownerIds].sort().reverse());
  const guest = await request(app).get(path).expect(200);
  assert.ok(guest.body.posts.every((post) => !post.likedByMe));
});

test('invalid or missing profile usernames and malformed pagination return controlled errors', async () => {
  const { app } = await createPostFixture();
  for (const path of ['/api/users/missing', '/api/users/missing/posts']) {
    await request(app).get(path).expect(404);
  }
  for (const username of ['a', 'abc-def', 'abc%20def', 'a'.repeat(25), '%24ne']) {
    await request(app)
      .get('/api/users/' + username)
      .expect(400);
    await request(app)
      .get('/api/users/' + username + '/posts')
      .expect(400);
  }
  for (const query of ['limit=0', 'limit=21', 'cursor=bad', 'authorId=owner']) {
    await request(app)
      .get('/api/users/owner/posts?' + query)
      .expect(400);
  }
  const page = await request(app).get('/api/users/owner/posts').expect(200);
  assert.deepEqual(page.body, { posts: [], nextCursor: null });
});
