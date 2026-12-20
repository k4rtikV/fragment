import assert from 'node:assert/strict';
import { test } from 'node:test';
import request from 'supertest';
import sharp from 'sharp';
import mongoose from 'mongoose';
import { createPostFixture, createFakeMedia, png } from './helpers/postFixtures.js';
import { origin } from './helpers/testApp.js';

const write = (app, owner) =>
  request(app).post('/api/posts').set('Origin', origin).set('Cookie', owner);

test('real JPEG, PNG and WebP pixels decode and resize; metadata and original filenames do not reach storage', async () => {
  const media = createFakeMedia();
  const captured = [];
  const upload = media.uploadImage.bind(media);
  media.uploadImage = async (file) => {
    captured.push(file);
    return upload(file);
  };
  const { app, owner } = await createPostFixture({ media });
  for (const format of ['jpeg', 'png', 'webp']) {
    const image = await sharp({
      create: { width: 2200, height: 500, channels: 4, background: '#af334488' },
    })
      .withMetadata({ orientation: 6 })
      .toFormat(format)
      .toBuffer();
    const result = await write(app, owner)
      .attach('image', image, {
        filename: 'private-photo.' + format,
        contentType: 'image/' + format,
      })
      .expect(201);
    const file = captured.at(-1);
    const info = await sharp(file.buffer).metadata();
    assert.equal(file.mime, 'image/webp');
    assert.equal(info.format, 'webp');
    assert.equal(info.width, file.width);
    assert.equal(info.height, file.height);
    assert.equal(Math.max(info.width, info.height), 1600);
    assert.equal(info.exif, undefined);
    assert.equal(info.icc, undefined);
    assert.equal(info.xmp, undefined);
    assert.equal(info.orientation, undefined);
    assert.equal(file.originalname, undefined);
    assert.equal(result.body.post.image.publicId, undefined);
  }
});

test('spoofed, malformed, truncated, oversized and excessive-dimension images never reach the provider', async () => {
  const { app, owner, media } = await createPostFixture();
  for (const length of [8, 24, 33, 40, 60]) {
    await write(app, owner).attach('image', png.subarray(0, length), 'bad.png').expect(400);
  }
  await write(app, owner).attach('image', png, 'bad.jpg').expect(400);
  await write(app, owner)
    .attach('image', Buffer.alloc(3 * 1024 * 1024 + 1), 'big.png')
    .expect(413);
  const wide = await sharp({
    create: { width: 12001, height: 1, channels: 3, background: 'white' },
  })
    .png()
    .toBuffer();
  await write(app, owner).attach('image', wide, 'wide.png').expect(400);
  const many = await sharp({
    create: { width: 5000, height: 5000, channels: 3, background: 'white' },
  })
    .png()
    .toBuffer();
  await write(app, owner).attach('image', many, 'large.png').expect(400);
  await write(app, owner)
    .set('Content-Type', 'multipart/form-data; boundary=broken')
    .send('--broken\r\n')
    .expect(400);
  assert.equal(media.uploaded.length, 0);
});

test('database network failures return safe 503 responses and do not delete possibly committed media', async () => {
  const { app, owner, posts, media } = await createPostFixture();
  const original = posts.create.bind(posts);
  posts.create = async (data) => {
    await original(data);
    throw new mongoose.mongo.MongoNetworkError('Private URI and credentials');
  };
  const result = await write(app, owner).attach('image', png, 'photo.png').expect(503);
  assert.equal(result.body.error.code, 'DATABASE_UNAVAILABLE');
  assert.match(result.body.error.message, /may have been saved/);
  assert.equal(media.removed.length, 0);
  assert.equal(posts.records.size, 1);
  assert.equal(JSON.stringify(result.body).includes('Private URI'), false);
  posts.list = async () => {
    throw new mongoose.mongo.MongoNetworkError('Private URI');
  };
  const read = await request(app).get('/api/posts').expect(503);
  assert.equal(read.body.error.code, 'DATABASE_UNAVAILABLE');
  assert.equal(read.headers['cache-control'], 'no-store');
});

test('bounded image processing accepts two simultaneous decodes and rejects excess work', async () => {
  const { prepareImage } = await import('../src/services/prepareImage.js');
  const results = await Promise.allSettled(
    Array.from({ length: 3 }, () => prepareImage(png, 'image/png')),
  );
  assert.equal(results.filter((item) => item.status === 'fulfilled').length, 2);
  assert.equal(results[2].reason.code, 'MEDIA_BUSY');
  assert.ok((await prepareImage(png, 'image/png')).buffer.length);
});
