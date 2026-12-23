import mongoose, { Schema, Document, Types } from 'mongoose';

export interface IPayroll extends Document {
  payrollId: string;
  salary: Types.ObjectId;
  employee: Types.ObjectId;
  payMonth: number;
  payYear: number;
  workingDays: number;
  daysPresent: number;
  unpaidLeaveDays: number;
  basicPaySnapshot: number;
  hraSnapshot: number;
  specialAllowanceSnapshot: number;
  grossPay: number;
  pfDeduction: number;
  taxDeduction: number;
  netPay: number;
  paidDate: Date;
}

const payrollSchema = new Schema<IPayroll>(
  {
    payrollId: {
      type: String,
      required: [true, 'Payroll ID is required'],
      unique: true,
      trim: true,
      uppercase: true,
    },
    salary: {
      type: Schema.Types.ObjectId,
      ref: 'Salary',
      required: [true, 'Salary reference is required'],
    },
    employee: {
      type: Schema.Types.ObjectId,
      ref: 'Employee',
      required: [true, 'Employee reference is required'],
    },
    payMonth: {
      type: Number,
      required: [true, 'Pay month is required'],
      min: 1,
      max: 12,
    },
    payYear: {
      type: Number,
      required: [true, 'Pay year is required'],
      min: 2000,
      max: 2100,
    },
    workingDays: {
      type: Number,
      required: [true, 'Working days is required'],
      min: 1,
      max: 31,
    },
    daysPresent: {
      type: Number,
      required: true,
      min: 0,
    },
    unpaidLeaveDays: {
      type: Number,
      required: [true, 'Unpaid leave days is required'],
      min: 0,
    },
    basicPaySnapshot: {
      type: Number,
      required: true,
    },
    hraSnapshot: {
      type: Number,
      required: true,
    },
    specialAllowanceSnapshot: {
      type: Number,
      required: true,
    },
    grossPay: {
      type: Number,
      required: true,
      min: 0,
    },
    pfDeduction: {
      type: Number,
      required: true,
      min: 0,
    },
    taxDeduction: {
      type: Number,
      required: true,
      min: 0,
    },
    netPay: {
      type: Number,
      required: true,
    },
    paidDate: {
      type: Date,
      required: [true, 'Paid date is required'],
    },
  },
  {
    collection: 'payrolls',
    timestamps: true,
  }
);

// Prevent duplicate payroll generation for the same salary record and month/year
payrollSchema.index({ salary: 1, payMonth: 1, payYear: 1 }, { unique: true });
payrollSchema.index({ payYear: -1, payMonth: -1 });
payrollSchema.index({ employee: 1, payYear: -1, payMonth: -1 });

export const Payroll = mongoose.model<IPayroll>('Payroll', payrollSchema);
