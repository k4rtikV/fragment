import assert from 'node:assert/strict';
import { test } from 'node:test';
import request from 'supertest';
import { createTestApp, origin } from './helpers/testApp.js';

const { app } = createTestApp();

test('health endpoint returns a successful no-cache liveness response', async () => {
  const response = await request(app).get('/api/health').expect(200);
  assert.deepEqual(response.body, { status: 'ok', service: 'fragment-api' });
  assert.equal(response.headers['cache-control'], 'no-store');
  assert.equal(response.headers['x-content-type-options'], 'nosniff');
  assert.equal(response.headers['x-powered-by'], undefined);
});

test('unknown routes return a structured 404', async () => {
  const response = await request(app).get('/api/unknown').expect(404);
  assert.equal(response.body.error.code, 'NOT_FOUND');
});

test('malformed JSON returns a structured 400', async () => {
  const response = await request(app)
    .post('/api/unknown')
    .set('Origin', origin)
    .set('Content-Type', 'application/json')
    .send('{"broken":')
    .expect(400);
  assert.equal(response.body.error.code, 'INVALID_JSON');
});

test('oversized JSON returns a structured 413', async () => {
  const response = await request(app)
    .post('/api/unknown')
    .set('Origin', origin)
    .send({ content: 'a'.repeat(33 * 1024) })
    .expect(413);
  assert.equal(response.body.error.code, 'PAYLOAD_TOO_LARGE');
});
