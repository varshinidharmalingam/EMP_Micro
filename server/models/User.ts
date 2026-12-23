import mongoose, { Schema, Document, Types } from 'mongoose';

export type UserRole = 'Admin' | 'Manager' | 'Employee';

export interface IUser extends Document {
  name: string;
  email: string;
  passwordHash: string;
  role: UserRole;
  employee: Types.ObjectId | null;
  isActive: boolean;
  lastLoginAt: Date | null;
}

const userSchema = new Schema<IUser>(
  {
    name: {
      type: String,
      required: [true, 'Name is required'],
      trim: true,
      maxlength: 100,
    },
    email: {
      type: String,
      required: [true, 'Email is required'],
      unique: true,
      lowercase: true,
      trim: true,
      match: [/^[^\s@]+@[^\s@]+\.[^\s@]+$/, 'Please provide a valid email address'],
    },
    passwordHash: {
      type: String,
      required: true,
      select: false,
    },
    role: {
      type: String,
      enum: ['Admin', 'Manager', 'Employee'],
      required: [true, 'Role is required'],
      default: 'Employee',
    },
    employee: {
      type: Schema.Types.ObjectId,
      ref: 'Employee',
      default: null,
    },
    isActive: {
      type: Boolean,
      default: true,
    },
    lastLoginAt: {
      type: Date,
      default: null,
    },
  },
  {
    collection: 'users',
    timestamps: true,
  }
);

export const User = mongoose.model<IUser>('User', userSchema);
