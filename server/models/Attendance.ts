import mongoose, { Schema, Document, Types } from 'mongoose';
import { timeStringToMinutes } from '../utils/helpers';

export interface IAttendance extends Document {
  attendanceId: string;
  employee: Types.ObjectId;
  attendanceDate: Date;
  checkInTime?: string;
  checkOutTime?: string;
  status: 'Present' | 'Absent' | 'Half Day' | 'On Leave';
  remarks?: string;
}

const attendanceSchema = new Schema<IAttendance>(
  {
    attendanceId: {
      type: String,
      required: [true, 'Attendance ID is required'],
      unique: true,
      trim: true,
      uppercase: true,
    },
    employee: {
      type: Schema.Types.ObjectId,
      ref: 'Employee',
      required: [true, 'Employee reference is required'],
    },
    attendanceDate: {
      type: Date,
      required: [true, 'Attendance date is required'],
    },
    checkInTime: {
      type: String,
      trim: true,
      default: '',
    },
    checkOutTime: {
      type: String,
      trim: true,
      default: '',
    },
    status: {
      type: String,
      required: [true, 'Attendance status is required'],
      enum: ['Present', 'Absent', 'Half Day', 'On Leave'],
    },
    remarks: {
      type: String,
      trim: true,
      default: '',
    },
  },
  {
    collection: 'attendances',
    timestamps: true,
  }
);

attendanceSchema.pre('validate', function () {
  if (this.checkInTime && this.checkOutTime) {
    const inMin = timeStringToMinutes(this.checkInTime);
    const outMin = timeStringToMinutes(this.checkOutTime);
    if (inMin < 0 || outMin < 0) {
      throw new Error('Times must use HH:MM (24-hour) format.');
    }
    if (outMin <= inMin) {
      throw new Error('Check-out time must be later than check-in time.');
    }
  }
});

// Strict unique compound index: one attendance record per employee per day
attendanceSchema.index({ employee: 1, attendanceDate: 1 }, { unique: true });
attendanceSchema.index({ attendanceDate: -1, status: 1 });

export const Attendance = mongoose.model<IAttendance>('Attendance', attendanceSchema);
