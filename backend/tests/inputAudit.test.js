import assert from 'node:assert/strict';
import { test } from 'node:test';
import request from 'supertest';
import { signupSchema, loginSchema } from '../src/validators/auth.js';
import {
  signupSchema as browserSignup,
  loginSchema as browserLogin,
} from '../../frontend/src/features/auth/authSchemas.js';
import { hashPassword } from '../src/utils/password.js';
import { createTestApp, origin } from './helpers/testApp.js';
import { createPostFixture } from './helpers/postFixtures.js';

const account = {
  username: 'normal_user',
  displayName: 'Kartik Varma',
  email: 'user@example.com',
  password: 'A unique memorable passphrase',
};

const invalid = [
  ['password', ' '.repeat(20)],
  ['password', 'shortpassword'],
  ['password', 'passwordpassword'],
  ['password', 'a'.repeat(15)],
  ['password', '🔑'.repeat(65)],
  ['password', 'valid-looking pass\ud800'],
  ['displayName', '\u200b\u200b'],
  ['displayName', 'Name\u0000'],
  ['displayName', 'Name\u202e'],
  ['displayName', 'Name\nMore'],
  ['username', '___'],
  ['username', 'r3tard'],
  ['username', 'n1gg4'],
  ['displayName', 'F U C K'],
  ['displayName', 'Ｒｅｔａｒｄ'],
  ['email', 'me@invalid'],
  ['username', 'name with spaces'],
];

test('browser and API share strict signup validation, including common prohibited-name evasions', () => {
  for (const [field, value] of invalid) {
    const body = { ...account, [field]: value };
    for (const schema of [signupSchema, browserSignup]) {
      const result = schema.safeParse(body);
      assert.equal(result.success, false, field);
      assert.ok(result.error.issues.some((issue) => issue.path[0] === field));
    }
  }
  for (const displayName of [
    'Scunthorpe',
    'Dickinson',
    'Assassin',
    'Nigel',
    'कार्तिक',
    'محمد',
    '👩‍💻',
    'José',
  ]) {
    assert.ok(signupSchema.safeParse({ ...account, displayName }).success, displayName);
  }
  for (const password of [
    '  A memorable password  ',
    '🔑🌿🌻🫧🌈🍒🍎🍊🍋🍌🍉🍇🍓🫐🥝',
    'z'.repeat(255) + 'x',
  ]) {
    const result = signupSchema.parse({ ...account, password });
    assert.equal(result.password, password);
  }
  assert.equal(signupSchema.safeParse({ ...account, password: 'z'.repeat(257) }).success, false);
  assert.equal(signupSchema.safeParse({ ...account, role: 'admin' }).success, false);
});

test('API rejects prohibited or invisible identities without creating accounts', async () => {
  const { app, users } = createTestApp();
  for (const [field, value] of invalid.slice(8, 15)) {
    await request(app)
      .post('/api/auth/signup')
      .set('Origin', origin)
      .send({ ...account, [field]: value })
      .expect(400);
  }
  assert.equal(users.records.size, 0);
});

test('existing short passwords and exact password whitespace remain usable', async () => {
  const { app, users } = createTestApp();
  const password = '  old123  ';
  await users.createUser({ ...account, passwordHash: await hashPassword(password) });
  for (const schema of [loginSchema, browserLogin]) {
    assert.equal(schema.parse({ email: ' USER@example.com ', password }).password, password);
  }
  await request(app)
    .post('/api/auth/login')
    .set('Origin', origin)
    .send({ email: account.email, password: password.trim() })
    .expect(401);
  await request(app)
    .post('/api/auth/login')
    .set('Origin', origin)
    .send({ email: ' USER@example.com ', password })
    .expect(200);
});

test('failed login throttling is keyed by normalized account as well as IP', async () => {
  const { app } = createTestApp();
  for (let i = 0; i < 10; i++) {
    await request(app)
      .post('/api/auth/login')
      .set('Origin', origin)
      .send({
        email: i % 2 ? ' UNKNOWN@example.com ' : 'unknown@example.com',
        password: 'incorrect',
      })
      .expect(401);
  }
  await request(app)
    .post('/api/auth/login')
    .set('Origin', origin)
    .send({ email: 'unknown@example.com', password: 'incorrect' })
    .expect(429);
  await request(app)
    .post('/api/auth/login')
    .set('Origin', origin)
    .send({ email: 'another@example.com', password: 'incorrect' })
    .expect(401);
});

test('posts and comments reject hidden controls, malformed Unicode and raw overlength text while preserving legitimate text', async () => {
  const { app, owner } = await createPostFixture();
  const post = await request(app)
    .post('/api/posts')
    .set('Origin', origin)
    .set('Cookie', owner)
    .send({ text: 'नमस्ते\nمرحبا 👩‍💻 ' + 'x'.repeat(980) })
    .expect(201);
  const id = post.body.post.id;
  for (const value of ['\u200b', 'abc\u0000', 'abc\u202e', '\ud800', 'x'.repeat(1000) + ' ']) {
    await request(app)
      .post('/api/posts')
      .set('Origin', origin)
      .set('Cookie', owner)
      .send({ text: value })
      .expect(400);
    await request(app)
      .post('/api/posts/' + id + '/comments')
      .set('Origin', origin)
      .set('Cookie', owner)
      .send({ text: value })
      .expect(400);
  }
  for (const [url, text] of [
    ['/api/posts', 'x'.repeat(1000)],
    ['/api/posts/' + id + '/comments', '好'.repeat(500)],
  ]) {
    await request(app)
      .post(url)
      .set('Origin', origin)
      .set('Cookie', owner)
      .send({ text })
      .expect(201);
  }
});
