import assert from 'node:assert/strict';
import { test } from 'node:test';
import request from 'supertest';
import { EventEmitter } from 'node:events';
import { createApp } from '../src/app.js';
import { loadConfig } from '../src/config/env.js';
import { hashPassword, verifyPassword } from '../src/utils/password.js';
import { admitUpload } from '../src/middleware/postUpload.js';
import { createPostFixture, png } from './helpers/postFixtures.js';
import { baseConfig, createMemoryUsers, origin } from './helpers/testApp.js';
import { buildVercelConfig } from '../../scripts/configure-vercel.js';

test('production refuses missing or partial media credentials, while text-only dev is allowed', () => {
  const env = {
    NODE_ENV: 'development',
    FRONTEND_ORIGIN: 'http://localhost:5173',
    MONGODB_URI: 'mongodb://localhost/fragment',
    JWT_SECRET: 'test-only-secret-not-for-production-1234567890',
  };
  assert.equal(loadConfig(env).media, null);
  const production = {
    ...env,
    NODE_ENV: 'production',
    FRONTEND_ORIGIN: 'https://fragment.example',
  };
  assert.throws(() => loadConfig(production), /CLOUDINARY credentials/);
  assert.throws(
    () => loadConfig({ ...production, CLOUDINARY_CLOUD_NAME: 'fake' }),
    /CLOUDINARY credentials/,
  );
  assert.equal(
    loadConfig({
      ...production,
      CLOUDINARY_CLOUD_NAME: 'fake',
      CLOUDINARY_API_KEY: 'fake',
      CLOUDINARY_API_SECRET: 'fake',
    }).isProduction,
    true,
  );
});

test('readiness fails when the database is disconnected; liveness and errors are uncached', async () => {
  let connected = false;
  const app = createApp({ config: baseConfig, users: createMemoryUsers(), ready: () => connected });
  await request(app).get('/api/ready').expect('Cache-Control', 'no-store').expect(503);
  await request(app).get('/api/health').expect(200);
  connected = true;
  await request(app).get('/api/ready').expect('Cache-Control', 'no-store').expect(200);
  await request(app).get('/api/unknown').expect('Cache-Control', 'no-store').expect(404);
  await request(app)
    .post('/api/auth/login')
    .set('Origin', origin)
    .set('Content-Type', 'application/json; charset=iso-8859-1')
    .send('{}')
    .expect('Cache-Control', 'no-store')
    .expect(415);
});

test('password derivation admits two jobs, rejects excess without queuing, and recovers', async () => {
  const password = 'A unique memorable password';
  const jobs = await Promise.allSettled([
    hashPassword(password),
    hashPassword(password),
    hashPassword(password),
  ]);
  assert.equal(jobs.filter((result) => result.status === 'fulfilled').length, 2);
  assert.equal(jobs[2].reason.code, 'AUTH_BUSY');
  assert.equal(await verifyPassword(password, jobs[0].value), true);
});

test('multipart admission releases capacity once on finish or disconnect', () => {
  const responses = Array.from({ length: 6 }, () => new EventEmitter());
  const outcomes = [];
  const req = { is: () => true };
  for (const res of responses.slice(0, 5))
    admitUpload(req, res, (error) => outcomes.push(error?.code));
  assert.deepEqual(outcomes, [undefined, undefined, undefined, undefined, 'MEDIA_BUSY']);
  responses[0].emit('finish');
  responses[0].emit('close');
  admitUpload(req, responses[5], (error) => assert.equal(error, undefined));
  for (const res of responses.slice(1, 4)) res.emit('close');
  responses[5].emit('finish');
});

test('a possibly committed write concern failure retains the referenced Cloudinary image', async () => {
  const { app, owner, posts, media } = await createPostFixture();
  const original = posts.create.bind(posts);
  posts.create = async (data) => {
    await original(data);
    throw Object.assign(new Error('private server details'), {
      name: 'MongoWriteConcernError',
      code: 64,
    });
  };
  const result = await request(app)
    .post('/api/posts')
    .set('Origin', origin)
    .set('Cookie', owner)
    .attach('image', png, 'photo.png')
    .expect(503);
  assert.equal(result.body.error.code, 'DATABASE_UNAVAILABLE');
  assert.equal(posts.records.size, 1);
  assert.equal(media.removed.length, 0);
  assert.doesNotMatch(JSON.stringify(result.body), /private server details/);
});

test('Vercel deployment config preserves same-origin API, deep links and security headers', () => {
  const config = buildVercelConfig('https://fragment-example.onrender.com');
  assert.equal(config.outputDirectory, 'frontend/dist');
  assert.equal(config.rewrites[1].destination, 'https://fragment-example.onrender.com/api/:path*');
  assert.equal(config.rewrites.at(-1).destination, '/index.html');
  const csp = config.headers[0].headers.find(
    (header) => header.key === 'Content-Security-Policy',
  ).value;
  assert.match(csp, /script-src 'self'/);
  assert.match(csp, /https:\/\/res\.cloudinary\.com/);
  for (const value of [
    'http://fragment.onrender.com',
    'https://fragment.onrender.com/api',
    'https://x.example.com',
    'https://user:pw@fragment.onrender.com',
    'https://fragment.onrender.com?foo=bar',
  ]) {
    assert.throws(() => buildVercelConfig(value));
  }
});

test('the outer API rate limit covers invalid sessions while exempting health probes', async () => {
  const app = createApp({ config: baseConfig, users: createMemoryUsers(), ready: () => true });
  for (let i = 0; i < 300; i++) {
    await request(app).get('/api/auth/me').expect(401);
  }
  const blocked = await request(app).get('/api/auth/me').expect(429);
  assert.equal(blocked.body.error.code, 'RATE_LIMITED');
  assert.equal(blocked.headers['cache-control'], 'no-store');
  await request(app).get('/api/health').expect(200);
  await request(app).get('/api/ready').expect(200);
});
