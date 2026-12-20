import assert from 'node:assert/strict';
import { test } from 'node:test';
import request from 'supertest';
import { createPostFixture } from './helpers/postFixtures.js';
import { origin } from './helpers/testApp.js';

test('stale viewer requests cannot write as another account or read its personalized data', async () => {
  const { app, posts, owner, other, users } = await createPostFixture();
  const identity = (username) =>
    String([...users.records.values()].find((user) => user.username === username)._id);
  const ownerId = identity('owner');
  const otherId = identity('other');
  const created = await request(app)
    .post('/api/posts')
    .set('Origin', origin)
    .set('Cookie', owner)
    .set('X-Fragment-Viewer', ownerId)
    .field('text', 'Original post')
    .expect(201);
  const id = created.body.post.id;
  const staleActions = [
    request(app).post('/api/posts').field('text', 'Wrong identity'),
    request(app).put(`/api/posts/${id}/like`),
    request(app).put(`/api/posts/${id}/bookmark`),
    request(app).post(`/api/posts/${id}/comments`).send({ text: 'Wrong identity' }),
    request(app).delete(`/api/posts/${id}`),
    request(app).post('/api/auth/logout'),
    request(app).get('/api/users/me/bookmarks'),
    request(app).get('/api/notifications'),
    request(app).get('/api/posts'),
    request(app).get(`/api/posts/${id}`),
    request(app).get('/api/users/owner/posts'),
  ];
  for (const action of staleActions) {
    const response = await action
      .set('Origin', origin)
      .set('Cookie', other)
      .set('X-Fragment-Viewer', ownerId)
      .expect(409);
    assert.equal(response.body.error.code, 'SESSION_CHANGED');
    assert.equal(response.headers['set-cookie'], undefined);
  }
  assert.equal(posts.records.size, 1);
  const post = posts.records.get(id);
  assert.equal(post.likes.length, 0);
  assert.equal(post.comments.length, 0);
  await request(app)
    .put(`/api/posts/${id}/like`)
    .set('Origin', origin)
    .set('Cookie', other)
    .set('X-Fragment-Viewer', otherId)
    .expect(200);
  await request(app)
    .get('/api/posts')
    .set('Cookie', other)
    .set('X-Fragment-Viewer', 'guest')
    .expect(409);
  await request(app).get('/api/posts').set('X-Fragment-Viewer', 'guest').expect(200);
  await request(app).get('/api/auth/me').set('Cookie', other).expect(200);
});

test('late reads with invalid or revoked cookies never send a cookie deletion', async () => {
  const { app, owner } = await createPostFixture();
  const invalid = await request(app)
    .get('/api/auth/me')
    .set('Cookie', 'fragment_session=invalid')
    .expect(401);
  assert.equal(invalid.headers['set-cookie'], undefined);
  const logout = await request(app)
    .post('/api/auth/logout')
    .set('Origin', origin)
    .set('Cookie', owner)
    .expect(204);
  assert.ok(logout.headers['set-cookie']);
  const revoked = await request(app).get('/api/auth/me').set('Cookie', owner).expect(401);
  assert.equal(revoked.headers['set-cookie'], undefined);
});
