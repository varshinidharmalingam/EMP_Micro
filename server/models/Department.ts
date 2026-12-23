import mongoose, { Schema, Document } from 'mongoose';

export interface IDepartment extends Document {
  departmentId: string;
  name: string;
  nameNormalized: string;
  location: string;
  description?: string;
  createdDate: Date;
}

const departmentSchema = new Schema<IDepartment>(
  {
    departmentId: {
      type: String,
      required: [true, 'Department ID is required'],
      unique: true,
      trim: true,
      uppercase: true,
    },
    name: {
      type: String,
      required: [true, 'Department name is required'],
      trim: true,
      minlength: [2, 'Department name must be at least 2 characters'],
      maxlength: [100, 'Department name cannot exceed 100 characters'],
    },
    nameNormalized: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
    },
    location: {
      type: String,
      required: [true, 'Location is required'],
      trim: true,
      maxlength: [120, 'Location cannot exceed 120 characters'],
    },
    description: {
      type: String,
      trim: true,
      default: '',
    },
    createdDate: {
      type: Date,
      default: Date.now,
    },
  },
  {
    collection: 'departments',
    timestamps: true,
  }
);

departmentSchema.pre('validate', function () {
  if (this.name) {
    this.nameNormalized = this.name.trim().toLowerCase();
  }
});

export const Department = mongoose.model<IDepartment>('Department', departmentSchema);
