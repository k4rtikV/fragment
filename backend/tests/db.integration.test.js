import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { test } from 'node:test';
import mongoose from 'mongoose';
import { User } from '../src/models/User.js';
import { userRepository } from '../src/services/userRepository.js';

const uri = process.env.TEST_MONGODB_URI;

test(
  'MongoDB user repository enforces uniqueness and bounded, revocable sessions',
  { skip: !uri },
  async () => {
    // A unique disposable database prevents accidental changes to the application database.
    const dbName = `fragment_test_${randomUUID().replaceAll('-', '')}`;
    await mongoose.connect(uri, { dbName, serverSelectionTimeoutMS: 10_000 });

    try {
      await User.init();
      const user = await userRepository.createUser({
        displayName: 'Integration Test',
        username: 'integration_user',
        email: 'integration@example.com',
        passwordHash: 'test-hash-only',
      });

      await assert.rejects(
        () =>
          userRepository.createUser({
            displayName: 'Duplicate',
            username: 'integration_user',
            email: 'duplicate@example.com',
            passwordHash: 'test-hash-only',
          }),
        { code: 11000 },
      );

      const initial = await userRepository.findByEmailForLogin(user.email);
      assert.equal(initial.passwordHash, 'test-hash-only');

      const now = new Date();
      for (let index = 0; index < 6; index++) {
        await userRepository.addSession(user._id, {
          tokenHash: `session-${index}`,
          createdAt: now,
          expiresAt: new Date(now.getTime() + 60_000),
        });
      }

      assert.equal(await userRepository.findSessionUser(user._id, 'session-0', now), null);
      assert.ok(await userRepository.findSessionUser(user._id, 'session-5', now));
      const stored = await User.findById(user._id).select('+sessions').lean();
      assert.equal(stored.sessions.length, 5);
      assert.equal(
        await userRepository.findSessionUser(
          user._id,
          'session-5',
          new Date(now.getTime() + 60_001),
        ),
        null,
      );
      await userRepository.removeSession(user._id, 'session-5');
      assert.equal(await userRepository.findSessionUser(user._id, 'session-5', now), null);
    } finally {
      try {
        await mongoose.connection.dropDatabase();
      } finally {
        await mongoose.disconnect();
      }
    }
  },
);
