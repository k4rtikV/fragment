import { Types } from 'mongoose';
import { maxLikesPerPost, maxCommentsPerPost } from '../utils/engagementLimits.js';
import { Post } from '../models/Post.js';
import { feedRankField } from '../utils/feedSort.js';
import { maxNotifications } from '../utils/notifications.js';
import { ApiError } from '../utils/apiError.js';

function projection(viewerId) {
  return {
    author: 1,
    text: 1,
    image: 1,
    createdAt: 1,
    editedAt: 1,
    contentVersion: 1,
    likesCount: { $size: { $ifNull: ['$likes', []] } },
    commentsCount: { $size: { $ifNull: ['$comments', []] } },
    likedByMe: viewerId
      ? { $in: [new Types.ObjectId(viewerId), { $ifNull: ['$likes.userId', []] }] }
      : { $literal: false },
  };
}

export const postRepository = {
  async create(data) {
    return Post.create(data);
  },

  async list({ cursor, limit, viewerId, authorId, ids, sort = 'latest' }) {
    const rankField = feedRankField(sort);
    if (rankField) {
      // Rank from the existing embedded engagement arrays; no counter drift or migration.
      // Drop the arrays before sorting and cap the ranked query's time/memory consumption.
      const pipeline = [
        ...(authorId ? [{ $match: { 'author.userId': new Types.ObjectId(authorId) } }] : []),
        { $project: projection(viewerId) },
        ...(cursor
          ? [
              {
                $match: {
                  $or: [
                    { [rankField]: { $lt: cursor.score } },
                    { [rankField]: cursor.score, createdAt: { $lt: cursor.createdAt } },
                    {
                      [rankField]: cursor.score,
                      createdAt: cursor.createdAt,
                      _id: { $lt: cursor.id },
                    },
                  ],
                },
              },
            ]
          : []),
        { $sort: { [rankField]: -1, createdAt: -1, _id: -1 } },
        { $limit: limit },
      ];
      try {
        return await Post.aggregate(pipeline).allowDiskUse(false).option({ maxTimeMS: 5000 });
      } catch (error) {
        if (error?.code === 50 || error?.code === 292) {
          throw new ApiError(
            503,
            'RANKING_UNAVAILABLE',
            'Rankings are temporarily unavailable. Try Latest or retry.',
          );
        }
        throw error;
      }
    }

    const match = cursor
      ? {
          $or: [
            { createdAt: { $lt: cursor.createdAt } },
            { createdAt: cursor.createdAt, _id: { $lt: cursor.id } },
          ],
        }
      : {};

    if (authorId) match['author.userId'] = new Types.ObjectId(authorId);
    if (ids) match._id = { $in: ids.map((id) => new Types.ObjectId(id)) };

    return Post.aggregate([
      { $match: match },
      { $sort: { createdAt: -1, _id: -1 } },
      { $limit: limit },
      { $project: projection(viewerId) },
    ]);
  },

  async authorStats(authorId) {
    const [result] = await Post.aggregate([
      { $match: { 'author.userId': new Types.ObjectId(authorId) } },
      {
        $group: {
          _id: null,
          postsCount: { $sum: 1 },
          likesReceived: { $sum: { $size: { $ifNull: ['$likes', []] } } },
        },
      },
      { $project: { _id: 0, postsCount: 1, likesReceived: 1 } },
    ]);
    return result ?? { postsCount: 0, likesReceived: 0 };
  },

  async exists(id) {
    return Boolean(await Post.exists({ _id: id }));
  },

  async existingIds(ids) {
    const rows = await Post.find({ _id: { $in: ids } })
      .select('_id')
      .lean();
    return rows.map((row) => String(row._id));
  },

  async findView(id, viewerId) {
    const [post] = await Post.aggregate([
      { $match: { _id: new Types.ObjectId(id) } },
      { $project: projection(viewerId) },
    ]);
    return post ?? null;
  },

  async setLike({ id, user, liked }) {
    const userId = user._id;
    // An atomic conditional update prevents duplicate likes even across simultaneous requests.
    if (liked) {
      await Post.updateOne(
        {
          _id: id,
          'likes.userId': { $ne: userId },
          $expr: { $lt: [{ $size: { $ifNull: ['$likes', []] } }, maxLikesPerPost] },
        },
        {
          $push: {
            likes: {
              userId,
              username: user.username,
              displayName: user.displayName,
              notificationId: new Types.ObjectId(),
              createdAt: new Date(),
              notificationRead: false,
            },
          },
        },
        { runValidators: true, timestamps: false },
      );
    } else {
      await Post.updateOne(
        { _id: id, 'likes.userId': userId },
        { $pull: { likes: { userId } } },
        { timestamps: false },
      );
    }
    return this.findView(id, userId);
  },

  async listLikes({ id, cursor, limit }) {
    const likes = { $ifNull: ['$likes', []] };
    const input = cursor
      ? {
          $filter: {
            input: likes,
            as: 'like',
            cond: { $lt: ['$$like.userId', cursor] },
          },
        }
      : likes;
    // Sort by stable user ID rather than timestamps: legacy likes have no event timestamp.
    // Send only the bounded page of public identity fields to the application.
    const [row] = await Post.aggregate([
      { $match: { _id: new Types.ObjectId(id) } },
      {
        $project: {
          _id: 0,
          likes: {
            $map: {
              input: { $slice: [{ $sortArray: { input, sortBy: { userId: -1 } } }, limit] },
              as: 'like',
              in: {
                userId: '$$like.userId',
                username: '$$like.username',
                displayName: '$$like.displayName',
              },
            },
          },
        },
      },
    ]);
    return row?.likes ?? null;
  },

  async listComments({ id, cursor, limit }) {
    const comments = { $ifNull: ['$comments', []] };
    const input = cursor
      ? {
          $filter: {
            input: comments,
            as: 'comment',
            cond: {
              $or: [
                { $lt: ['$$comment.createdAt', cursor.createdAt] },
                {
                  $and: [
                    { $eq: ['$$comment.createdAt', cursor.createdAt] },
                    { $lt: ['$$comment._id', cursor.id] },
                  ],
                },
              ],
            },
          },
        }
      : comments;
    const [row] = await Post.aggregate([
      { $match: { _id: new Types.ObjectId(id) } },
      {
        $project: {
          _id: 0,
          comments: {
            $slice: [{ $sortArray: { input, sortBy: { createdAt: -1, _id: -1 } } }, limit],
          },
        },
      },
    ]);
    return row?.comments ?? null;
  },

  async addComment({ id, comment }) {
    const result = await Post.updateOne(
      { _id: id, $expr: { $lt: [{ $size: { $ifNull: ['$comments', []] } }, maxCommentsPerPost] } },
      { $push: { comments: comment } },
      { runValidators: true, timestamps: false },
    );
    if (result.modifiedCount === 1) return { added: true };
    return (await Post.exists({ _id: id })) ? { added: false } : null;
  },

  async deleteComment({ id, commentId, userId }) {
    const match = { _id: commentId, userId };
    const result = await Post.updateOne(
      { _id: id, comments: { $elemMatch: match } },
      { $pull: { comments: match } },
      { timestamps: false },
    );
    return result.modifiedCount === 1;
  },

  async listNotifications(authorId) {
    const recipient = new Types.ObjectId(authorId);
    // Events live on their source engagement record. Removing that record removes
    // its notification atomically; a duplicate like never creates another event.
    const eventArray = (field, type, eventId, eligibility) => ({
      $map: {
        input: {
          $filter: {
            input: { $ifNull: [`$${field}`, []] },
            as: 'event',
            cond: {
              $and: [{ $ne: ['$$event.userId', recipient] }, eligibility],
            },
          },
        },
        as: 'event',
        in: {
          id: `$$event.${eventId}`,
          postId: '$_id',
          type: { $literal: type },
          username: '$$event.username',
          displayName: '$$event.displayName',
          createdAt: '$$event.createdAt',
          read: { $ifNull: ['$$event.notificationRead', false] },
        },
      },
    });

    try {
      return await Post.aggregate([
        {
          $match: {
            'author.userId': recipient,
            $or: [
              { 'likes.notificationId': { $exists: true } },
              { 'comments.notificationEnabled': true },
            ],
          },
        },
        {
          $project: {
            events: {
              $concatArrays: [
                eventArray('likes', 'like', 'notificationId', {
                  $eq: [{ $type: '$$event.notificationId' }, 'objectId'],
                }),
                eventArray('comments', 'comment', '_id', {
                  $eq: ['$$event.notificationEnabled', true],
                }),
              ],
            },
          },
        },
        { $unwind: '$events' },
        { $replaceRoot: { newRoot: '$events' } },
        { $sort: { createdAt: -1, id: -1 } },
        { $limit: maxNotifications },
      ])
        .allowDiskUse(false)
        .option({ maxTimeMS: 5000 });
    } catch (error) {
      if (error?.code === 50 || error?.code === 292) {
        throw new ApiError(
          503,
          'NOTIFICATIONS_UNAVAILABLE',
          'Notifications are temporarily unavailable. Please retry.',
        );
      }
      throw error;
    }
  },

  async markNotificationRead({ authorId, postId, type, id }) {
    const field = type === 'like' ? 'likes' : 'comments';
    const eventId = type === 'like' ? 'notificationId' : '_id';
    const event = {
      [eventId]: new Types.ObjectId(id),
      userId: { $ne: new Types.ObjectId(authorId) },
      ...(type === 'comment' && { notificationEnabled: true }),
    };
    const result = await Post.updateOne(
      { _id: postId, 'author.userId': authorId, [field]: { $elemMatch: event } },
      { $set: { [`${field}.$.notificationRead`]: true } },
      { timestamps: false },
    );
    return result.matchedCount === 1;
  },

  async findOwned(id, userId) {
    return Post.findOne({ _id: id, 'author.userId': userId }).select('-likes -comments').lean();
  },

  async updateOwned({ id, userId, version, text, image }) {
    const result = await Post.updateOne(
      { _id: id, 'author.userId': userId, contentVersion: version },
      {
        $set: { text, image, editedAt: new Date() },
        $inc: { contentVersion: 1 },
      },
      { runValidators: true },
    );
    return result.modifiedCount === 1;
  },

  async deleteOwned(id, userId) {
    return Post.findOneAndDelete({ _id: id, 'author.userId': userId }).select('_id image').lean();
  },
};
