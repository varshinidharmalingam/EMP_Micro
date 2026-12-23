import mongoose, { Schema, Document, Types } from 'mongoose';
import { daysBetweenInclusive } from '../utils/helpers';

export interface ILeaveRecord extends Document {
  leaveId: string;
  employee: Types.ObjectId;
  leaveType: 'Casual' | 'Sick' | 'Earned' | 'Loss of Pay';
  fromDate: Date;
  toDate: Date;
  totalDays: number;
  reason?: string;
  status: 'Pending' | 'Approved' | 'Rejected';
  appliedDate: Date;
  reviewedBy: Types.ObjectId | null;
  reviewedAt: Date | null;
  reviewNote?: string;
}

const leaveRecordSchema = new Schema<ILeaveRecord>(
  {
    leaveId: {
      type: String,
      required: [true, 'Leave ID is required'],
      unique: true,
      trim: true,
      uppercase: true,
    },
    employee: {
      type: Schema.Types.ObjectId,
      ref: 'Employee',
      required: [true, 'Employee reference is required'],
    },
    leaveType: {
      type: String,
      required: [true, 'Leave type is required'],
      enum: ['Casual', 'Sick', 'Earned', 'Loss of Pay'],
    },
    fromDate: {
      type: Date,
      required: [true, 'From date is required'],
    },
    toDate: {
      type: Date,
      required: [true, 'To date is required'],
      validate: {
        validator: function (val: Date) {
          const doc = this as unknown as { fromDate?: Date };
          return !doc.fromDate || val >= doc.fromDate;
        },
        message: 'To Date cannot be earlier than From Date',
      },
    },
    totalDays: {
      type: Number,
      required: true,
      min: 1,
    },
    reason: {
      type: String,
      trim: true,
      maxlength: 500,
      default: '',
    },
    status: {
      type: String,
      enum: ['Pending', 'Approved', 'Rejected'],
      default: 'Pending',
    },
    appliedDate: {
      type: Date,
      default: Date.now,
    },
    reviewedBy: {
      type: Schema.Types.ObjectId,
      ref: 'Employee',
      default: null,
    },
    reviewedAt: {
      type: Date,
      default: null,
    },
    reviewNote: {
      type: String,
      trim: true,
      default: '',
    },
  },
  {
    collection: 'leaveRecords',
    timestamps: true,
  }
);

leaveRecordSchema.pre('validate', function () {
  const doc = this as unknown as { fromDate?: Date; toDate?: Date; totalDays?: number };
  if (doc.fromDate && doc.toDate && doc.toDate >= doc.fromDate) {
    doc.totalDays = daysBetweenInclusive(doc.fromDate, doc.toDate);
  }
});

leaveRecordSchema.index({ employee: 1, status: 1, fromDate: -1 });
leaveRecordSchema.index({ status: 1, appliedDate: -1 });

export const LeaveRecord = mongoose.model<ILeaveRecord>('LeaveRecord', leaveRecordSchema);
