import assert from 'node:assert/strict';
import { test } from 'node:test';
import jwt from 'jsonwebtoken';
import request from 'supertest';
import { baseConfig, createTestApp, origin } from './helpers/testApp.js';

const account = {
  displayName: 'Test Person',
  username: 'Test_User',
  email: 'Test@Example.com',
  password: 'A unique test password',
};

function signup(app, body = account, requestOrigin = origin) {
  return request(app).post('/api/auth/signup').set('Origin', requestOrigin).send(body);
}

function login(
  app,
  body = { email: account.email, password: account.password },
  requestOrigin = origin,
) {
  return request(app).post('/api/auth/login').set('Origin', requestOrigin).send(body);
}

test('signup normalizes identity, hashes passwords and requires a separate login', async () => {
  const { app, users } = createTestApp();
  const response = await signup(app).expect(201);
  const user = [...users.records.values()][0];

  assert.equal(response.headers['set-cookie'], undefined);
  assert.equal(response.headers['cache-control'], 'no-store');
  assert.equal(user.username, 'test_user');
  assert.equal(user.email, 'test@example.com');
  assert.notEqual(user.passwordHash, account.password);
  assert.match(user.passwordHash, /^scrypt-v1:/);
  assert.equal(user.sessions.length, 0);
  assert.equal(response.body.passwordHash, undefined);
});

test('signup rejects duplicate email and duplicate normalized username', async () => {
  const { app } = createTestApp();
  await signup(app).expect(201);

  await signup(app, { ...account, username: 'another_user' }).expect(409);
  await signup(app, { ...account, email: 'another@example.com', username: 'TEST_USER' }).expect(
    409,
  );
});

test('invalid signup input is rejected without creating an account', async () => {
  const { app, users } = createTestApp();
  const response = await signup(app, { ...account, username: 'x', password: '123' }).expect(400);

  assert.ok(response.body.error.fields.username);
  assert.ok(response.body.error.fields.password);
  assert.equal(users.records.size, 0);
});

test('unknown email and wrong password return the same generic error', async () => {
  const { app } = createTestApp();
  await signup(app).expect(201);
  const invalidPassword = await login(app, { email: account.email, password: 'incorrect' }).expect(
    401,
  );
  const unknownEmail = await login(app, {
    email: 'unknown@example.com',
    password: 'incorrect',
  }).expect(401);

  assert.deepEqual(invalidPassword.body, unknownEmail.body);
  assert.equal(invalidPassword.headers['set-cookie'], undefined);
});

test('login sets a persistent HttpOnly cookie, me returns safe identity and logout revokes reuse', async () => {
  const { app, users } = createTestApp();
  await signup(app).expect(201);
  const result = await login(app).expect(200);
  const cookieHeader = result.headers['set-cookie'][0];
  const cookie = cookieHeader.split(';')[0];

  assert.match(cookieHeader, /^fragment_session=/);
  assert.match(cookieHeader, /HttpOnly/);
  assert.match(cookieHeader, /SameSite=Lax/);
  assert.match(cookieHeader, /Max-Age=604800/);
  assert.doesNotMatch(cookieHeader, /; Secure/);
  assert.equal(result.body.user.passwordHash, undefined);
  assert.equal(result.body.user.sessions, undefined);
  assert.equal(result.body.token, undefined);
  assert.equal([...users.records.values()][0].sessions.length, 1);

  const me = await request(app).get('/api/auth/me').set('Cookie', cookie).expect(200);
  assert.equal(me.body.user.username, 'test_user');
  assert.equal(me.body.user.email, 'test@example.com');
  assert.equal(me.body.user.passwordHash, undefined);
  assert.equal(me.body.user.sessions, undefined);

  await request(app).get('/api/auth/me').expect(401);
  await request(app)
    .post('/api/auth/logout')
    .set('Origin', origin)
    .set('Cookie', cookie)
    .expect(204);

  assert.equal([...users.records.values()][0].sessions.length, 0);
  await request(app).get('/api/auth/me').set('Cookie', cookie).expect(401);
  await request(app).post('/api/auth/logout').set('Origin', origin).expect(204);
});

test('state-changing routes reject unapproved or missing origins', async () => {
  const { app, users } = createTestApp();
  await signup(app, account, 'https://untrusted.example').expect(403);
  await request(app).post('/api/auth/signup').send(account).expect(403);
  assert.equal(users.records.size, 0);
});

test('forged and expired tokens do not authenticate', async () => {
  const { app } = createTestApp();
  const forged = jwt.sign({ sub: '0123456789abcdef01234567', jti: 'fake' }, 'wrong-secret', {
    algorithm: 'HS256',
    issuer: 'fragment-api',
    audience: 'fragment-web',
    expiresIn: 3600,
  });
  const expired = jwt.sign({ sub: '0123456789abcdef01234567', jti: 'fake' }, baseConfig.jwtSecret, {
    algorithm: 'HS256',
    issuer: 'fragment-api',
    audience: 'fragment-web',
    expiresIn: -1,
  });

  for (const token of [forged, expired]) {
    await request(app).get('/api/auth/me').set('Cookie', `fragment_session=${token}`).expect(401);
  }
});

test('production uses Secure host-only cookie naming and flags', async () => {
  const productionOrigin = 'https://fragment.example';
  const { app } = createTestApp({
    ...baseConfig,
    frontendOrigin: productionOrigin,
    isProduction: true,
  });
  await signup(app, account, productionOrigin).expect(201);
  const response = await login(app, undefined, productionOrigin).expect(200);
  const cookie = response.headers['set-cookie'][0];

  assert.match(cookie, /^__Host-fragment_session=/);
  assert.match(cookie, /; Secure/);
  assert.match(cookie, /; HttpOnly/);
  assert.match(cookie, /; Path=\//);
  assert.doesNotMatch(cookie, /Domain=/);
});

test('signup requests are rate limited', async () => {
  const { app } = createTestApp();
  for (let attempt = 0; attempt < 8; attempt++) {
    await signup(app, {}).expect(400);
  }
  const response = await signup(app, {}).expect(429);
  assert.equal(response.body.error.code, 'RATE_LIMITED');
  assert.ok(response.headers['retry-after']);
});
