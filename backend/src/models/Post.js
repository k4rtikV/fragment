import mongoose from 'mongoose';
import { maxPostLength, maxCommentLength } from '../../../shared/inputPolicy.js';

const { Schema } = mongoose;

const authorSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    username: { type: String, required: true },
    displayName: { type: String, required: true },
  },
  { _id: false },
);

const imageSchema = new Schema(
  {
    publicId: { type: String, required: true },
    url: { type: String, required: true },
    width: { type: Number, required: true, min: 1 },
    height: { type: Number, required: true, min: 1 },
    format: { type: String, required: true },
  },
  { _id: false },
);

const likeSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    username: { type: String, required: true },
    displayName: { type: String, maxlength: 60 },
    notificationId: { type: Schema.Types.ObjectId },
    createdAt: { type: Date },
    notificationRead: { type: Boolean, default: false },
  },
  { _id: false },
);

const commentSchema = new Schema({
  userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  username: { type: String, required: true },
  displayName: { type: String, required: true },
  text: { type: String, required: true, trim: true, maxlength: maxCommentLength },
  createdAt: { type: Date, default: Date.now, required: true },
  notificationEnabled: { type: Boolean, default: false },
  notificationRead: { type: Boolean, default: false },
});

const postSchema = new Schema(
  {
    author: { type: authorSchema, required: true, immutable: true },
    text: { type: String, trim: true, maxlength: maxPostLength, default: '' },
    image: { type: imageSchema, default: null },
    likes: { type: [likeSchema], default: [] },
    comments: { type: [commentSchema], default: [] },
    contentVersion: { type: Number, default: 0, min: 0 },
    editedAt: { type: Date, default: null },
  },
  {
    collection: 'posts',
    timestamps: true,
    versionKey: false,
  },
);

postSchema.index({ createdAt: -1, _id: -1 });
postSchema.index({ 'author.userId': 1, createdAt: -1, _id: -1 });
postSchema.pre('validate', function () {
  if (!this.text?.trim() && !this.image) {
    this.invalidate('text', 'A post must contain text or an image.');
  }
});

export const Post = mongoose.model('Post', postSchema);
