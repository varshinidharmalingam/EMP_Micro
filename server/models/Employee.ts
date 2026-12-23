import mongoose, { Schema, Document, Types } from 'mongoose';

export interface IPhoneNumber {
  label: string;
  number: string;
  isPrimary?: boolean;
}

export interface IEmployee extends Document {
  employeeId: string;
  firstName: string;
  lastName: string;
  gender: 'Male' | 'Female' | 'Other';
  email: string;
  dateOfBirth: Date;
  dateOfJoining: Date;
  status: 'Active' | 'Inactive';
  department: Types.ObjectId;
  designation: Types.ObjectId;
  manager: Types.ObjectId | null;
  phoneNumbers: IPhoneNumber[];
  avatarUrl?: string;
  address?: string;
}

const phoneSchema = new Schema<IPhoneNumber>(
  {
    label: {
      type: String,
      trim: true,
      default: 'Mobile',
      enum: ['Mobile', 'Work', 'Home', 'Emergency'],
    },
    number: {
      type: String,
      required: [true, 'Phone number is required'],
      trim: true,
      match: [/^\d{10}$/, 'Phone number must contain exactly 10 digits'],
    },
    isPrimary: {
      type: Boolean,
      default: false,
    },
  },
  { _id: true }
);

const employeeSchema = new Schema<IEmployee>(
  {
    employeeId: {
      type: String,
      required: [true, 'Employee ID is required'],
      unique: true,
      trim: true,
      uppercase: true,
    },
    firstName: {
      type: String,
      required: [true, 'First name is required'],
      trim: true,
      maxlength: 60,
    },
    lastName: {
      type: String,
      required: [true, 'Last name is required'],
      trim: true,
      maxlength: 60,
    },
    gender: {
      type: String,
      required: [true, 'Gender is required'],
      enum: ['Male', 'Female', 'Other'],
    },
    email: {
      type: String,
      required: [true, 'Email is required'],
      unique: true,
      lowercase: true,
      trim: true,
      match: [/^[^\s@]+@[^\s@]+\.[^\s@]+$/, 'Please provide a valid email address'],
    },
    dateOfBirth: {
      type: Date,
      required: [true, 'Date of birth is required'],
    },
    dateOfJoining: {
      type: Date,
      required: [true, 'Date of joining is required'],
      validate: {
        validator: function (val: Date) {
          const doc = this as unknown as { dateOfBirth?: Date };
          return !doc.dateOfBirth || val > doc.dateOfBirth;
        },
        message: 'Date of joining must be after date of birth',
      },
    },
    status: {
      type: String,
      enum: ['Active', 'Inactive'],
      default: 'Active',
    },
    department: {
      type: Schema.Types.ObjectId,
      ref: 'Department',
      required: [true, 'Department reference is required'],
    },
    designation: {
      type: Schema.Types.ObjectId,
      ref: 'Designation',
      required: [true, 'Designation reference is required'],
    },
    manager: {
      type: Schema.Types.ObjectId,
      ref: 'Employee',
      default: null,
    },
    phoneNumbers: {
      type: [phoneSchema],
      validate: {
        validator: function (arr: IPhoneNumber[]) {
          return Array.isArray(arr) && arr.length > 0;
        },
        message: 'At least one 10-digit phone number is required',
      },
    },
    avatarUrl: {
      type: String,
      default: '',
    },
    address: {
      type: String,
      trim: true,
      default: '',
    },
  },
  {
    collection: 'employees',
    timestamps: true,
    toJSON: { virtuals: true },
    toObject: { virtuals: true },
  }
);

employeeSchema.virtual('fullName').get(function (this: IEmployee) {
  return `${this.firstName} ${this.lastName}`;
});

employeeSchema.index({ department: 1, status: 1 });
employeeSchema.index({ designation: 1 });
employeeSchema.index({ manager: 1 });
employeeSchema.index({ firstName: 'text', lastName: 'text', employeeId: 'text', email: 'text' });

export const Employee = mongoose.model<IEmployee>('Employee', employeeSchema);
