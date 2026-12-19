import { Types } from 'mongoose';
import { Post } from '../models/Post.js';

function projection() {
  return {
    author: 1,
    text: 1,
    image: 1,
    createdAt: 1,
    editedAt: 1,
    contentVersion: 1,
    likesCount: { $size: { $ifNull: ['$likes', []] } },
    commentsCount: { $size: { $ifNull: ['$comments', []] } },
  };
}

export const postRepository = {
  async create(data) {
    return Post.create(data);
  },

  async list({ cursor, limit }) {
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
      { $project: projection() },
    ]);
  },

  async findView(id) {
    const [post] = await Post.aggregate([
      { $match: { _id: new Types.ObjectId(id) } },
      { $project: projection() },
    ]);
    return post ?? null;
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
