import mongoose from 'mongoose';
import { User } from '../models/User.js';

export async function connectDatabase(uri) {
  await mongoose.connect(uri, {
    dbName: 'fragment',
    serverSelectionTimeoutMS: 10_000,
    maxPoolSize: 10,
  });

  // Ensure the unique username and email indexes exist before accepting signups.
  await User.init();
}

export async function disconnectDatabase() {
  await mongoose.disconnect();
}
