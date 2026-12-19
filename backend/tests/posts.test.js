import assert from 'node:assert/strict';
import { test } from 'node:test';
import request from 'supertest';
import { createPostFixture, png } from './helpers/postFixtures.js';
import { origin } from './helpers/testApp.js';
import { createImageService } from '../src/services/imageService.js';

function write(app, method, path, cookie) {
  return request(app)[method](path).set('Origin', origin).set('Cookie', cookie);
}

test('text, image-only and combined posts appear in guest feed and detail without storage IDs', async () => {
  const { app, owner, media } = await createPostFixture();
  const text = await write(app, 'post', '/api/posts', owner)
    .send({ text: '  Hello Fragment  ' })
    .expect(201);
  assert.equal(text.body.post.text, 'Hello Fragment');
  assert.equal(text.body.post.image, null);
  const photo = await write(app, 'post', '/api/posts', owner)
    .attach('image', png, { filename: 'photo.png', contentType: 'image/png' })
    .expect(201);
  assert.equal(photo.body.post.text, '');
  assert.equal(photo.body.post.image.publicId, undefined);
  const both = await write(app, 'post', '/api/posts', owner)
    .field('text', 'Both')
    .attach('image', png, 'photo.png')
    .expect(201);
  assert.equal(both.body.post.text, 'Both');
  assert.equal(media.uploaded.length, 2);
  const feed = await request(app).get('/api/posts').expect(200);
  assert.equal(feed.body.posts.length, 3);
  assert.equal(feed.body.nextCursor, null);
  const detail = await request(app)
    .get('/api/posts/' + photo.body.post.id)
    .expect(200);
  assert.deepEqual(detail.body.post, photo.body.post);
  assert.deepEqual(Object.keys(detail.body.post.author).sort(), ['displayName', 'id', 'username']);
});

test('writes require authentication and valid origin, nonempty content and genuine supported image signatures', async () => {
  const { app, owner, media } = await createPostFixture();
  await request(app).post('/api/posts').set('Origin', origin).send({ text: 'guest' }).expect(401);
  await write(app, 'post', '/api/posts', owner)
    .set('Origin', 'https://invalid.example')
    .send({ text: 'bad origin' })
    .expect(403);
  await write(app, 'post', '/api/posts', owner).send({ text: '  ' }).expect(400);
  await write(app, 'post', '/api/posts', owner)
    .send({ text: 'x'.repeat(1001) })
    .expect(400);
  await write(app, 'post', '/api/posts', owner).send({ text: 'valid', author: 'fake' }).expect(400);
  await write(app, 'post', '/api/posts', owner)
    .attach('image', Buffer.from('not an image'), 'bad.png')
    .expect(400);
  await write(app, 'post', '/api/posts', owner)
    .attach('image', png, { filename: 'bad.jpg', contentType: 'image/jpeg' })
    .expect(400);
  await write(app, 'post', '/api/posts', owner)
    .attach('image', Buffer.alloc(3 * 1024 * 1024 + 1), 'large.png')
    .expect(413);
  assert.equal(media.uploaded.length, 0);
});

test('owner can edit, replace, remove and delete, with stale-edit and nonowner protection', async () => {
  const { app, owner, other, media } = await createPostFixture();
  const first = await write(app, 'post', '/api/posts', owner)
    .field('text', 'Initial')
    .attach('image', png, 'a.png')
    .expect(201);
  const path = '/api/posts/' + first.body.post.id;
  const edit = { text: 'Updated', version: 0, imageAction: 'keep' };
  await write(app, 'patch', path, other).send(edit).expect(404);
  await write(app, 'delete', path, other).expect(404);
  const updated = await write(app, 'patch', path, owner).send(edit).expect(200);
  assert.equal(updated.body.post.version, 1);
  assert.ok(updated.body.post.editedAt);
  assert.deepEqual(updated.body.post.image, first.body.post.image);
  await write(app, 'patch', path, owner).send(edit).expect(409);
  const replaced = await write(app, 'patch', path, owner)
    .field('text', 'Replacement')
    .field('version', '1')
    .field('imageAction', 'replace')
    .attach('image', png, 'b.png')
    .expect(200);
  assert.notEqual(replaced.body.post.image.url, first.body.post.image.url);
  assert.deepEqual(media.removed, [media.uploaded[0]]);
  await write(app, 'patch', path, owner)
    .send({ text: '', version: 2, imageAction: 'remove' })
    .expect(400);
  const removed = await write(app, 'patch', path, owner)
    .send({ text: 'Text only', version: 2, imageAction: 'remove' })
    .expect(200);
  assert.equal(removed.body.post.image, null);
  assert.deepEqual(media.removed, media.uploaded);
  await write(app, 'patch', path, owner)
    .field('text', 'Final')
    .field('version', '3')
    .field('imageAction', 'replace')
    .attach('image', png, 'c.png')
    .expect(200);
  await write(app, 'delete', path, owner).expect(204);
  await request(app).get(path).expect(404);
  assert.deepEqual(media.removed, media.uploaded);
});

test('cursor pagination is stable for posts with identical timestamps', async () => {
  const { app, owner, posts } = await createPostFixture();
  for (let i = 0; i < 7; i++)
    await write(app, 'post', '/api/posts', owner)
      .send({ text: String(i) })
      .expect(201);
  for (const post of posts.records.values()) post.createdAt = new Date('2026-01-01T00:00:00Z');
  const ids = [];
  let cursor;
  do {
    const result = await request(app)
      .get('/api/posts')
      .query({ limit: 3, ...(cursor && { cursor }) })
      .expect(200);
    ids.push(...result.body.posts.map((post) => post.id));
    cursor = result.body.nextCursor;
  } while (cursor);
  assert.deepEqual(ids, [...posts.records.keys()].sort().reverse());
  await request(app).get('/api/posts?cursor=invalid').expect(400);
  await request(app).get('/api/posts?limit=21').expect(400);
  await request(app).get('/api/posts/not-an-id').expect(400);
});

test('database write failure cleans the newly uploaded asset', async () => {
  const { app, owner, posts, media } = await createPostFixture();
  posts.create = async () => {
    throw new Error('Test write failure');
  };
  await write(app, 'post', '/api/posts', owner).attach('image', png, 'photo.png').expect(500);
  assert.deepEqual(media.removed, media.uploaded);
  assert.equal(media.removed.length, 1);
});

test('text posts work with no media credentials, image posts return a structured 503', async () => {
  const { app, owner } = await createPostFixture({ media: createImageService(null) });
  await write(app, 'post', '/api/posts', owner).send({ text: 'Text only' }).expect(201);
  const response = await write(app, 'post', '/api/posts', owner)
    .attach('image', png, 'photo.png')
    .expect(503);
  assert.equal(response.body.error.code, 'MEDIA_UNAVAILABLE');
});
