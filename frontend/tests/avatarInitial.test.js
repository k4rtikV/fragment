import assert from 'node:assert/strict';
import { test } from 'node:test';
import { avatarInitial } from '../src/features/posts/postUtils.js';

test('Fragment avatars use one lowercase initial followed by a dot', () => {
  assert.equal(avatarInitial('radioactive'), 'r.');
  assert.equal(avatarInitial(' Karticc '), 'k.');
  assert.equal(avatarInitial('Élodie'), 'é.');
  assert.equal(avatarInitial('😀'), '😀.');
  assert.equal(avatarInitial('  '), '?.');
  assert.equal(avatarInitial(undefined), '?.');
});
