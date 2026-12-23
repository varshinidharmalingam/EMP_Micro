import mongoose, { Schema, Document, Types } from 'mongoose';

export interface ISalary extends Document {
  salaryId: string;
  employee: Types.ObjectId;
  basicPay: number;
  hra: number;
  specialAllowance: number;
  totalSalary: number;
  effectiveFrom: Date;
  isCurrent: boolean;
  revisionNote?: string;
}

const salarySchema = new Schema<ISalary>(
  {
    salaryId: {
      type: String,
      required: [true, 'Salary ID is required'],
      unique: true,
      trim: true,
      uppercase: true,
    },
    employee: {
      type: Schema.Types.ObjectId,
      ref: 'Employee',
      required: [true, 'Employee reference is required'],
    },
    basicPay: {
      type: Number,
      required: [true, 'Basic pay is required'],
      min: [1, 'Basic pay must be positive'],
    },
    hra: {
      type: Number,
      required: [true, 'HRA is required'],
      min: [0, 'HRA cannot be negative'],
    },
    specialAllowance: {
      type: Number,
      required: [true, 'Special allowance is required'],
      min: [0, 'Special allowance cannot be negative'],
    },
    totalSalary: {
      type: Number,
      required: true,
      min: [1, 'Total salary must be positive'],
    },
    effectiveFrom: {
      type: Date,
      required: [true, 'Effective date is required'],
    },
    isCurrent: {
      type: Boolean,
      default: true,
    },
    revisionNote: {
      type: String,
      trim: true,
      default: '',
    },
  },
  {
    collection: 'salaries',
    timestamps: true,
  }
);

salarySchema.pre('validate', function () {
  if (
    typeof this.basicPay === 'number' &&
    typeof this.hra === 'number' &&
    typeof this.specialAllowance === 'number'
  ) {
    this.totalSalary = Math.round((this.basicPay + this.hra + this.specialAllowance) * 100) / 100;
  }
});

salarySchema.index({ employee: 1, effectiveFrom: -1 });
salarySchema.index({ employee: 1, isCurrent: 1 });

export const Salary = mongoose.model<ISalary>('Salary', salarySchema);
