import mongoose from 'mongoose';
import { Post } from '../models/Post.js';
import { User } from '../models/User.js';

export async function connectDatabase(uri) {
  await mongoose.connect(uri, {
    dbName: 'fragment',
    serverSelectionTimeoutMS: 10_000,
    maxPoolSize: 10,
    connectTimeoutMS: 10_000,
    socketTimeoutMS: 25_000,
    waitQueueTimeoutMS: 5_000,
    bufferCommands: false,
  });

  // Ensure the unique username and email indexes exist before accepting signups.
  await Promise.all([User.init(), Post.init()]);
}

export async function disconnectDatabase() {
  await mongoose.disconnect();
}

export function databaseReady() {
  return mongoose.connection.readyState === 1;
}
