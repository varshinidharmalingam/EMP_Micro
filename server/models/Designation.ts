import mongoose, { Schema, Document } from 'mongoose';

export interface IDesignation extends Document {
  designationId: string;
  title: string;
  titleNormalized: string;
  grade: string;
  minBasicPay: number;
  maxBasicPay: number;
}

const designationSchema = new Schema<IDesignation>(
  {
    designationId: {
      type: String,
      required: [true, 'Designation ID is required'],
      unique: true,
      trim: true,
      uppercase: true,
    },
    title: {
      type: String,
      required: [true, 'Designation title is required'],
      trim: true,
      minlength: [2, 'Title must be at least 2 characters'],
      maxlength: [100, 'Title cannot exceed 100 characters'],
    },
    titleNormalized: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
    },
    grade: {
      type: String,
      required: [true, 'Grade is required'],
      trim: true,
      uppercase: true,
      maxlength: [10, 'Grade cannot exceed 10 characters'],
    },
    minBasicPay: {
      type: Number,
      required: [true, 'Minimum basic pay is required'],
      min: [0, 'Minimum basic pay cannot be negative'],
    },
    maxBasicPay: {
      type: Number,
      required: [true, 'Maximum basic pay is required'],
      min: [0, 'Maximum basic pay cannot be negative'],
      validate: {
        validator: function (val: number) {
          const doc = this as unknown as { minBasicPay?: number };
          return doc.minBasicPay === undefined || val >= doc.minBasicPay;
        },
        message: 'Maximum basic pay must be greater than or equal to minimum basic pay',
      },
    },
  },
  {
    collection: 'designations',
    timestamps: true,
  }
);

designationSchema.pre('validate', function () {
  const doc = this as unknown as { title?: string; titleNormalized?: string };
  if (doc.title) {
    doc.titleNormalized = doc.title.trim().toLowerCase();
  }
});

export const Designation = mongoose.model<IDesignation>('Designation', designationSchema);
