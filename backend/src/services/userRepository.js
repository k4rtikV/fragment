import { User } from '../models/User.js';

const maxSessions = 5;

export const userRepository = {
  async createUser(data) {
    return User.create(data);
  },

  async findByEmailForLogin(email) {
    return User.findOne({ email }).select('+passwordHash').lean();
  },

  async addSession(userId, session) {
    const result = await User.updateOne(
      { _id: userId },
      {
        $push: {
          sessions: { $each: [session], $slice: -maxSessions },
        },
      },
      { runValidators: true },
    );
    return result.matchedCount === 1;
  },

  async findSessionUser(userId, tokenHash, now) {
    return User.findOne({
      _id: userId,
      sessions: { $elemMatch: { tokenHash, expiresAt: { $gt: now } } },
    })
      .select('_id displayName username email createdAt')
      .lean();
  },

  async removeSession(userId, tokenHash) {
    await User.updateOne({ _id: userId }, { $pull: { sessions: { tokenHash } } });
  },
};
