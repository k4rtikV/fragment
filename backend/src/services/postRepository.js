import { Types } from 'mongoose';
import { maxLikesPerPost, maxCommentsPerPost } from '../utils/engagementLimits.js';
import { Post } from '../models/Post.js';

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

  async list({ cursor, limit, viewerId }) {
    const match = cursor
      ? {
          $or: [
            { createdAt: { $lt: cursor.createdAt } },
            { createdAt: cursor.createdAt, _id: { $lt: cursor.id } },
          ],
        }
      : {};

    return Post.aggregate([
      { $match: match },
      { $sort: { createdAt: -1, _id: -1 } },
      { $limit: limit },
      { $project: projection(viewerId) },
    ]);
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
        { $push: { likes: { userId, username: user.username } } },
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
