import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Types } from 'mongoose';
import request from 'supertest';
import { createPostFixture } from './helpers/postFixtures.js';
import { origin } from './helpers/testApp.js';
import { maxNotifications } from '../src/utils/notifications.js';

const path = '/api/notifications';
const req = (app, method, url, cookie) =>
  request(app)[method](url).set('Origin', origin).set('Cookie', cookie);
const readPath = (event) => `${path}/${event.postId}/${event.type}/${event.id}/read`;
const inbox = async (app, cookie) => (await req(app, 'get', path, cookie).expect(200)).body;

test('only new external engagement generates a recipient-private notification; repeated likes and self-activity do not', async () => {
  const { app, owner, other, users, posts } = await createPostFixture();
  const ownerUser = [...users.records.values()].find((u) => u.username === 'owner');
  const otherUser = [...users.records.values()].find((u) => u.username === 'other');
  const post = (await req(app, 'post', '/api/posts', owner).send({ text: 'Hello' }).expect(201))
    .body.post;
  const postPath = '/api/posts/' + post.id;
  const row = posts.records.get(post.id);
  // Old records must not create retroactive alerts.
  row.likes.push({ userId: new Types.ObjectId(), username: 'legacy' });
  row.comments.push({
    _id: new Types.ObjectId(),
    userId: new Types.ObjectId(),
    username: 'legacy',
    displayName: 'Legacy',
    text: 'Old',
    createdAt: new Date(),
  });
  await req(app, 'put', postPath + '/like', owner).expect(200);
  await req(app, 'post', postPath + '/comments', owner)
    .send({ text: 'Self' })
    .expect(201);
  assert.deepEqual(await inbox(app, owner), { notifications: [], unreadCount: 0 });
  await Promise.all(
    Array.from({ length: 4 }, () => req(app, 'put', postPath + '/like', other).expect(200)),
  );
  const comment = (
    await req(app, 'post', postPath + '/comments', other)
      .send({ text: 'New comment' })
      .expect(201)
  ).body.comment;
  const result = await req(app, 'get', path, owner).expect(200);
  assert.equal(result.headers['cache-control'], 'no-store');
  assert.equal(result.body.unreadCount, 2);
  const events = result.body.notifications;
  assert.deepEqual(events.map((e) => e.type).sort(), ['comment', 'like']);
  assert.ok(
    events.every(
      (e) =>
        e.postId === post.id &&
        !e.read &&
        e.actor.username === otherUser.username &&
        e.actor.displayName === otherUser.displayName,
    ),
  );
  assert.ok(
    events.every((e) => Object.keys(e).sort().join(',') === 'actor,createdAt,id,postId,read,type'),
  );
  assert.equal(events.find((e) => e.type === 'comment').id, comment.id);
  assert.deepEqual(await inbox(app, other), { notifications: [], unreadCount: 0 });
  await request(app).get(path).expect(401);
  await request(app).put(readPath(events[0])).set('Origin', origin).expect(401);
  await request(app)
    .put(path + '/read-all')
    .set('Origin', origin)
    .expect(401);
  await req(app, 'put', readPath(events[0]), other).expect(404);
  await req(app, 'put', readPath(events[0]), owner)
    .set('Origin', 'https://bad.example')
    .expect(403);
  await req(app, 'put', path + '/read-all', owner)
    .set('Origin', 'https://bad.example')
    .expect(403);
  await req(app, 'put', path + '/' + post.id + '/fake/' + events[0].id + '/read', owner).expect(
    400,
  );
  await req(app, 'put', path + '/' + post.id + '/like/nope/read', owner).expect(400);
  assert.equal(ownerUser.notificationsReadThrough, undefined);
  // No read-state or internal event metadata in public comments, profiles, or account data.
  assert.ok(
    (await request(app).get(postPath + '/comments')).body.comments.every(
      (c) => c.notificationEnabled === undefined && c.notificationRead === undefined,
    ),
  );
  assert.equal(
    (await request(app).get('/api/users/owner')).body.profile.notificationsReadThrough,
    undefined,
  );
});

test('read state persists and activity removal clears only the matching notification', async () => {
  const { app, owner, other, users, posts } = await createPostFixture();
  const post = (await req(app, 'post', '/api/posts', owner).send({ text: 'Post' }).expect(201)).body
    .post;
  const postPath = '/api/posts/' + post.id;
  await req(app, 'put', postPath + '/like', other).expect(200);
  const comment = (
    await req(app, 'post', postPath + '/comments', other)
      .send({ text: 'Comment' })
      .expect(201)
  ).body.comment;
  let data = await inbox(app, owner);
  const like = data.notifications.find((e) => e.type === 'like');
  await req(app, 'put', readPath(like), owner).expect(204);
  await req(app, 'put', readPath(like), owner).expect(204);
  data = await inbox(app, owner);
  assert.equal(data.unreadCount, 1);
  assert.equal(data.notifications.find((e) => e.id === like.id).read, true);
  await req(app, 'put', path + '/read-all', owner).expect(204);
  data = await inbox(app, owner);
  assert.equal(data.unreadCount, 0);
  assert.ok(data.notifications.every((e) => e.read));
  assert.equal(
    (await req(app, 'get', '/api/auth/me', owner)).body.user.notificationsReadThrough,
    undefined,
  );
  await req(app, 'delete', postPath + '/like', other).expect(200);
  assert.equal((await inbox(app, owner)).notifications.length, 1);
  await req(app, 'put', readPath(like), owner).expect(404);
  await req(app, 'put', postPath + '/like', other).expect(200);
  const ownerUser = [...users.records.values()].find((u) => u.username === 'owner');
  const newLike = posts.records.get(post.id).likes[0];
  newLike.createdAt = new Date(+ownerUser.notificationsReadThrough + 100);
  data = await inbox(app, owner);
  assert.equal(data.unreadCount, 1);
  assert.notEqual(data.notifications[0].id, like.id);
  await req(app, 'delete', postPath + '/comments/' + comment.id, owner).expect(404);
  await req(app, 'delete', postPath + '/comments/' + comment.id, other).expect(204);
  assert.deepEqual(
    (await inbox(app, owner)).notifications.map((e) => e.type),
    ['like'],
  );
  await req(app, 'delete', postPath, owner).expect(204);
  assert.deepEqual(await inbox(app, owner), { notifications: [], unreadCount: 0 });
});

test('inbox shows only the latest 100 active events with deterministic ordering and read-all applies beyond the visible limit', async () => {
  const { app, owner, other, posts, users } = await createPostFixture();
  const ownerUser = [...users.records.values()].find((u) => u.username === 'owner');
  const otherUser = [...users.records.values()].find((u) => u.username === 'other');
  const createdAt = new Date('2026-01-01');
  const post = await posts.create({
    author: { userId: ownerUser._id, username: 'owner', displayName: 'owner' },
    text: 'Busy post',
  });
  for (let i = 0; i < maxNotifications + 5; i++) {
    post.comments.push({
      _id: new Types.ObjectId(),
      userId: otherUser._id,
      username: 'other',
      displayName: 'other',
      createdAt,
      text: 'Comment',
      notificationEnabled: true,
    });
  }
  const data = await inbox(app, owner);
  assert.equal(data.notifications.length, maxNotifications);
  assert.equal(data.unreadCount, maxNotifications);
  assert.deepEqual(
    data.notifications.map((e) => e.id),
    post.comments
      .map((c) => String(c._id))
      .sort()
      .reverse()
      .slice(0, maxNotifications),
  );
  await req(app, 'put', path + '/read-all', owner).expect(204);
  post.comments.splice(-10, 10);
  assert.equal((await inbox(app, owner)).unreadCount, 0);
  assert.deepEqual(await inbox(app, other), { notifications: [], unreadCount: 0 });
});
