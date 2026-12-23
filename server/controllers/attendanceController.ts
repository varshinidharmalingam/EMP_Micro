import { Response } from 'express';
import mongoose from 'mongoose';
import { z } from 'zod';
import { Attendance } from '../models/Attendance';
import { Employee } from '../models/Employee';
import { AuthRequest } from '../middleware/auth';
import { AppError, isValidObjectId, normalizeUtcDate, parsePagination, timeStringToMinutes } from '../utils/helpers';

const attendanceSchema = z.object({
  employee: z.string().min(1, 'Employee is required'),
  attendanceDate: z.string().min(1, 'Attendance date is required'),
  checkInTime: z.string().trim().optional().default(''),
  checkOutTime: z.string().trim().optional().default(''),
  status: z.enum(['Present', 'Absent', 'Half Day', 'On Leave']),
  remarks: z.string().trim().max(250).optional().default(''),
});

export async function getAttendance(req: AuthRequest, res: Response): Promise<void> {
  const user = req.user!;
  const employeeId = typeof req.query.employee === 'string' ? req.query.employee.trim() : '';
  const status = typeof req.query.status === 'string' ? req.query.status.trim() : '';
  const dateStr = typeof req.query.date === 'string' ? req.query.date.trim() : '';
  const monthStr = typeof req.query.month === 'string' ? req.query.month.trim() : '';
  const yearStr = typeof req.query.year === 'string' ? req.query.year.trim() : '';
  const { page, limit, skip } = parsePagination(req.query as Record<string, unknown>);

  const filter: Record<string, unknown> = {};

  if (user.role === 'Employee') {
    if (!user.employeeId) {
      res.status(200).json({
        success: true,
        data: [],
        summary: { total: 0, present: 0, absent: 0, halfDay: 0, onLeave: 0, percentage: 0 },
        pagination: { page: 1, limit, total: 0, totalPages: 1 },
      });
      return;
    }
    filter.employee = new mongoose.Types.ObjectId(user.employeeId);
  } else if (user.role === 'Manager' && user.employeeId && req.query.scope === 'team') {
    const reports = await Employee.find({ manager: user.employeeId }).select('_id').lean();
    const ids = [new mongoose.Types.ObjectId(user.employeeId), ...reports.map((r) => r._id)];
    filter.employee = { $in: ids };
  } else if (employeeId && isValidObjectId(employeeId)) {
    filter.employee = new mongoose.Types.ObjectId(employeeId);
  }

  if (['Present', 'Absent', 'Half Day', 'On Leave'].includes(status)) {
    filter.status = status;
  }

  if (dateStr) {
    filter.attendanceDate = normalizeUtcDate(dateStr);
  } else if (monthStr && yearStr) {
    const m = Number(monthStr);
    const y = Number(yearStr);
    if (m >= 1 && m <= 12 && y >= 2000 && y <= 2100) {
      const start = new Date(Date.UTC(y, m - 1, 1));
      const end = new Date(Date.UTC(y, m, 1));
      filter.attendanceDate = { $gte: start, $lt: end };
    }
  }

  const [total, data, summaryAgg] = await Promise.all([
    Attendance.countDocuments(filter),
    Attendance.find(filter)
      .populate({
        path: 'employee',
        select: 'employeeId firstName lastName department status',
        populate: { path: 'department', select: 'name' },
      })
      .sort({ attendanceDate: -1, createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    Attendance.aggregate([
      { $match: filter },
      { $group: { _id: '$status', count: { $sum: 1 } } },
    ]),
  ]);

  const counts = { Present: 0, Absent: 0, 'Half Day': 0, 'On Leave': 0 };
  for (const row of summaryAgg) {
    if (row._id in counts) counts[row._id as keyof typeof counts] = row.count;
  }
  const grandTotal = counts.Present + counts.Absent + counts['Half Day'] + counts['On Leave'];
  const percentage =
    grandTotal > 0 ? Math.round(((counts.Present + counts['Half Day'] * 0.5) / grandTotal) * 1000) / 10 : 0;

  res.status(200).json({
    success: true,
    data,
    summary: {
      total: grandTotal,
      present: counts.Present,
      absent: counts.Absent,
      halfDay: counts['Half Day'],
      onLeave: counts['On Leave'],
      percentage,
    },
    pagination: { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) },
  });
}

export async function markAttendance(req: AuthRequest, res: Response): Promise<void> {
  const payload = attendanceSchema.parse(req.body);
  if (!isValidObjectId(payload.employee)) throw new AppError('Invalid employee reference.', 400);

  const emp = await Employee.findById(payload.employee);
  if (!emp) throw new AppError('Employee not found.', 404);

  const attDate = normalizeUtcDate(payload.attendanceDate);

  if (payload.checkInTime && payload.checkOutTime) {
    const inMin = timeStringToMinutes(payload.checkInTime);
    const outMin = timeStringToMinutes(payload.checkOutTime);
    if (inMin < 0 || outMin < 0) {
      throw new AppError('Times must use HH:MM (24-hour) format.', 400);
    }
    if (outMin <= inMin) {
      throw new AppError('Check-out time must be later than check-in time.', 400);
    }
  }

  const existing = await Attendance.findOne({ employee: emp._id, attendanceDate: attDate });
  if (existing) {
    throw new AppError(
      `Attendance for ${emp.firstName} ${emp.lastName} on ${attDate.toISOString().slice(0, 10)} is already marked.`,
      409
    );
  }

  const dateTag = attDate.toISOString().slice(0, 10).replace(/-/g, '');
  const attendanceId = `ATT-${dateTag}-${emp.employeeId.slice(-4)}`;

  const record = await Attendance.create({
    attendanceId,
    employee: emp._id,
    attendanceDate: attDate,
    checkInTime: payload.status === 'Absent' || payload.status === 'On Leave' ? '' : payload.checkInTime,
    checkOutTime: payload.status === 'Absent' || payload.status === 'On Leave' ? '' : payload.checkOutTime,
    status: payload.status,
    remarks: payload.remarks,
  });

  const populated = await Attendance.findById(record._id)
    .populate({
      path: 'employee',
      select: 'employeeId firstName lastName department',
      populate: { path: 'department', select: 'name' },
    })
    .lean();

  res.status(201).json({ success: true, data: populated });
}

export async function updateAttendance(req: AuthRequest, res: Response): Promise<void> {
  const { id } = req.params;
  if (!isValidObjectId(id)) throw new AppError('Invalid attendance record ID.', 400);

  const record = await Attendance.findById(id);
  if (!record) throw new AppError('Attendance record not found.', 404);

  const body = req.body as Record<string, unknown>;
  const status = typeof body.status === 'string' ? body.status : record.status;
  const checkInTime = body.checkInTime !== undefined ? String(body.checkInTime).trim() : record.checkInTime || '';
  const checkOutTime = body.checkOutTime !== undefined ? String(body.checkOutTime).trim() : record.checkOutTime || '';

  if (!['Present', 'Absent', 'Half Day', 'On Leave'].includes(status)) {
    throw new AppError('Invalid attendance status.', 400);
  }

  if (checkInTime && checkOutTime) {
    const inMin = timeStringToMinutes(checkInTime);
    const outMin = timeStringToMinutes(checkOutTime);
    if (inMin < 0 || outMin < 0) {
      throw new AppError('Times must use HH:MM (24-hour) format.', 400);
    }
    if (outMin <= inMin) {
      throw new AppError('Check-out time must be later than check-in time.', 400);
    }
  }

  record.status = status as 'Present' | 'Absent' | 'Half Day' | 'On Leave';
  record.checkInTime = status === 'Absent' || status === 'On Leave' ? '' : checkInTime;
  record.checkOutTime = status === 'Absent' || status === 'On Leave' ? '' : checkOutTime;
  if (body.remarks !== undefined) record.remarks = String(body.remarks).trim();

  await record.save();

  const populated = await Attendance.findById(record._id)
    .populate({
      path: 'employee',
      select: 'employeeId firstName lastName department',
      populate: { path: 'department', select: 'name' },
    })
    .lean();

  res.status(200).json({ success: true, data: populated });
}
