import mongoose from 'mongoose';

const sessionSchema = new mongoose.Schema(
  {
    tokenHash: { type: String, required: true },
    expiresAt: { type: Date, required: true },
    createdAt: { type: Date, required: true },
  },
  { _id: false },
);

const userSchema = new mongoose.Schema(
  {
    displayName: { type: String, required: true, trim: true, maxlength: 60 },
    username: {
      type: String,
      required: true,
      trim: true,
      lowercase: true,
      match: /^[a-z0-9_]{3,24}$/,
      unique: true,
      immutable: true,
    },
    email: { type: String, required: true, trim: true, lowercase: true, unique: true },
    passwordHash: { type: String, required: true, select: false },
    sessions: { type: [sessionSchema], default: [], select: false },
  },
  {
    timestamps: true,
    collection: 'users',
    versionKey: false,
    toJSON: {
      transform(_document, result) {
        delete result.passwordHash;
        delete result.sessions;
        return result;
      },
    },
  },
);

export const User = mongoose.model('User', userSchema);
