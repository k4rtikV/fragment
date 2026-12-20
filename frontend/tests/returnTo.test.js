import assert from 'node:assert/strict';
import test from 'node:test';
import { authReturnTo, safeReturnTo } from '../src/features/auth/returnTo.js';

const post = '/posts/507f1f77bcf86cd799439011';

test('auth destinations preserve public routes, feed sort, comment anchor and profile tab', () => {
  for (const path of [
    '/',
    '/?sort=latest',
    '/?sort=liked',
    '/?sort=discussed',
    post,
    post + '#comments',
    '/users/kartik_varma',
    '/users/kavx_kavx?tab=bookmarks',
  ]) {
    assert.equal(safeReturnTo(path), path);
  }
});

test('auth destinations reject external, encoded or unrecognized destinations', () => {
  for (const path of [
    undefined,
    null,
    1,
    {},
    '',
    'https://evil.example/',
    '//evil.example',
    '/\\evil.example',
    '/%2fevil.example',
    '/login',
    '/signup',
    '/admin',
    '/posts/invalid',
    post + '?redirect=https://evil.example',
    post + '#unknown',
    post + '\n',
    '/?sort=liked&next=//evil.example',
    '/?sort=unknown',
    '/users/test?tab=other',
    '/users/../login',
  ]) {
    assert.equal(safeReturnTo(path), '/');
  }
});

test('auth links carry current location and preserve prior destination between auth screens', () => {
  const destination = post + '#comments';
  assert.equal(authReturnTo({ pathname: post, search: '', hash: '#comments' }), destination);
  assert.equal(authReturnTo({ pathname: '/', search: '?sort=liked', hash: '' }), '/?sort=liked');
  for (const pathname of ['/login', '/signup']) {
    assert.equal(authReturnTo({ pathname, state: { returnTo: destination } }), destination);
    assert.equal(authReturnTo({ pathname, state: { returnTo: '//evil.example' } }), '/');
  }
});
