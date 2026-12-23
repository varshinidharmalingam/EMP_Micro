import { Response } from 'express';
import mongoose from 'mongoose';
import { z } from 'zod';
import { LeaveRecord } from '../models/LeaveRecord';
import { Employee } from '../models/Employee';
import { AuthRequest } from '../middleware/auth';
import { AppError, daysBetweenInclusive, isValidObjectId, normalizeUtcDate, parsePagination } from '../utils/helpers';

const applyLeaveSchema = z.object({
  employee: z.string().optional(),
  leaveType: z.enum(['Casual', 'Sick', 'Earned', 'Loss of Pay']),
  fromDate: z.string().min(1, 'From date is required'),
  toDate: z.string().min(1, 'To date is required'),
  reason: z.string().trim().max(500).optional().default(''),
});

const reviewLeaveSchema = z.object({
  status: z.enum(['Approved', 'Rejected']),
  reviewNote: z.string().trim().max(300).optional().default(''),
});

async function generateNextLeaveId(): Promise<string> {
  const count = await LeaveRecord.countDocuments();
  let candidate = 1001 + count;
  while (await LeaveRecord.exists({ leaveId: `LV-${candidate}` })) {
    candidate++;
  }
  return `LV-${candidate}`;
}

export async function getLeaves(req: AuthRequest, res: Response): Promise<void> {
  const user = req.user!;
  const status = typeof req.query.status === 'string' ? req.query.status.trim() : '';
  const leaveType = typeof req.query.leaveType === 'string' ? req.query.leaveType.trim() : '';
  const { page, limit, skip } = parsePagination(req.query as Record<string, unknown>);

  const filter: Record<string, unknown> = {};

  if (user.role === 'Employee') {
    if (!user.employeeId) {
      res.status(200).json({ success: true, data: [], pagination: { page: 1, limit, total: 0, totalPages: 1 } });
      return;
    }
    filter.employee = new mongoose.Types.ObjectId(user.employeeId);
  } else if (user.role === 'Manager' && user.employeeId) {
    const reports = await Employee.find({ manager: user.employeeId }).select('_id').lean();
    const ids = [new mongoose.Types.ObjectId(user.employeeId), ...reports.map((r) => r._id)];
    filter.employee = { $in: ids };
  }

  if (['Pending', 'Approved', 'Rejected'].includes(status)) filter.status = status;
  if (['Casual', 'Sick', 'Earned', 'Loss of Pay'].includes(leaveType)) filter.leaveType = leaveType;

  const [total, data] = await Promise.all([
    LeaveRecord.countDocuments(filter),
    LeaveRecord.find(filter)
      .populate({
        path: 'employee',
        select: 'employeeId firstName lastName email department manager avatarUrl',
        populate: { path: 'department', select: 'name' },
      })
      .populate('reviewedBy', 'employeeId firstName lastName')
      .sort({ appliedDate: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
  ]);

  res.status(200).json({
    success: true,
    data,
    pagination: { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) },
  });
}

export async function applyLeave(req: AuthRequest, res: Response): Promise<void> {
  const user = req.user!;
  const payload = applyLeaveSchema.parse(req.body);

  let targetEmployeeId = user.employeeId;
  if (user.role === 'Admin' && payload.employee) {
    if (!isValidObjectId(payload.employee)) throw new AppError('Invalid employee reference.', 400);
    targetEmployeeId = payload.employee;
  }

  if (!targetEmployeeId) {
    throw new AppError('No employee profile is linked to this account.', 400);
  }

  const emp = await Employee.findById(targetEmployeeId);
  if (!emp) throw new AppError('Employee not found.', 404);

  const fromDate = normalizeUtcDate(payload.fromDate);
  const toDate = normalizeUtcDate(payload.toDate);
  if (toDate < fromDate) {
    throw new AppError('To Date cannot be earlier than From Date.', 400);
  }

  const totalDays = daysBetweenInclusive(fromDate, toDate);
  const leaveId = await generateNextLeaveId();

  // New leave applications always start as Pending
  const record = await LeaveRecord.create({
    leaveId,
    employee: emp._id,
    leaveType: payload.leaveType,
    fromDate,
    toDate,
    totalDays,
    reason: payload.reason,
    status: 'Pending',
    appliedDate: new Date(),
  });

  const populated = await LeaveRecord.findById(record._id)
    .populate({
      path: 'employee',
      select: 'employeeId firstName lastName department',
      populate: { path: 'department', select: 'name' },
    })
    .lean();

  res.status(201).json({ success: true, data: populated });
}

export async function reviewLeave(req: AuthRequest, res: Response): Promise<void> {
  const user = req.user!;
  const { id } = req.params;
  if (!isValidObjectId(id)) throw new AppError('Invalid leave record ID.', 400);

  const payload = reviewLeaveSchema.parse(req.body);
  const leave = await LeaveRecord.findById(id).populate('employee', 'manager firstName lastName');
  if (!leave) throw new AppError('Leave record not found.', 404);

  if (leave.status !== 'Pending') {
    throw new AppError(`This leave request has already been ${leave.status.toLowerCase()}.`, 400);
  }

  const empDoc = leave.employee as unknown as { _id: mongoose.Types.ObjectId; manager?: mongoose.Types.ObjectId | null };
  if (user.role === 'Manager') {
    if (!user.employeeId || empDoc.manager?.toString() !== user.employeeId) {
      throw new AppError('Managers can only approve or reject leave requests from their direct team members.', 403);
    }
  }

  leave.status = payload.status;
  leave.reviewedBy = user.employeeId ? new mongoose.Types.ObjectId(user.employeeId) : null;
  leave.reviewedAt = new Date();
  leave.reviewNote = payload.reviewNote || '';
  await leave.save();

  const populated = await LeaveRecord.findById(leave._id)
    .populate({
      path: 'employee',
      select: 'employeeId firstName lastName department',
      populate: { path: 'department', select: 'name' },
    })
    .populate('reviewedBy', 'employeeId firstName lastName')
    .lean();

  res.status(200).json({ success: true, data: populated });
}

export async function deleteLeave(req: AuthRequest, res: Response): Promise<void> {
  const user = req.user!;
  const { id } = req.params;
  if (!isValidObjectId(id)) throw new AppError('Invalid leave record ID.', 400);

  const leave = await LeaveRecord.findById(id);
  if (!leave) throw new AppError('Leave record not found.', 404);

  if (user.role !== 'Admin') {
    if (leave.employee.toString() !== user.employeeId || leave.status !== 'Pending') {
      throw new AppError('Only pending personal leave requests can be cancelled.', 403);
    }
  }

  await leave.deleteOne();
  res.status(200).json({ success: true, message: 'Leave request deleted.' });
}
