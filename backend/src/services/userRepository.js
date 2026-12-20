import { maxBookmarksPerUser } from '../utils/bookmarkLimits.js';
import { User } from '../models/User.js';

const maxSessions = 5;

export const userRepository = {
  async createUser(data) {
    return User.create(data);
  },

  async findByEmailForLogin(email) {
    return User.findOne({ email }).select('+passwordHash').lean();
  },

  async findPublicByUsername(username) {
    return User.findOne({ username }).select('_id displayName username createdAt').lean();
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
      .select('_id displayName username email createdAt +bookmarks +notificationsReadThrough')
      .lean();
  },

  async addBookmark(userId, postId) {
    const result = await User.updateOne(
      {
        _id: userId,
        bookmarks: { $ne: postId },
        $expr: { $lt: [{ $size: { $ifNull: ['$bookmarks', []] } }, maxBookmarksPerUser] },
      },
      { $addToSet: { bookmarks: postId } },
      { timestamps: false },
    );
    if (result.modifiedCount === 1) return true;
    // Repeated saves remain successful, including when the account is at its limit.
    return Boolean(await User.exists({ _id: userId, bookmarks: postId }));
  },

  async removeBookmark(userId, postId) {
    await User.updateOne({ _id: userId }, { $pull: { bookmarks: postId } }, { timestamps: false });
  },

  async removePostBookmarks(postId) {
    await User.updateMany(
      { bookmarks: postId },
      { $pull: { bookmarks: postId } },
      { timestamps: false },
    );
  },

  async removeMissingBookmarks(userId, postIds) {
    if (!postIds.length) return;
    await User.updateOne(
      { _id: userId },
      { $pull: { bookmarks: { $in: postIds } } },
      { timestamps: false },
    );
  },

  async markNotificationsRead(userId, through) {
    await User.updateOne(
      { _id: userId },
      { $max: { notificationsReadThrough: through } },
      { timestamps: false },
    );
  },

  async removeSession(userId, tokenHash) {
    await User.updateOne({ _id: userId }, { $pull: { sessions: { tokenHash } } });
  },
};
