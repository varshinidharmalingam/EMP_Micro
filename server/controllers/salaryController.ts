import { Response } from 'express';
import { z } from 'zod';
import { Salary } from '../models/Salary';
import { Employee } from '../models/Employee';
import { Designation } from '../models/Designation';
import { AuthRequest } from '../middleware/auth';
import { AppError, isValidObjectId, parsePagination } from '../utils/helpers';

const salarySchema = z.object({
  salaryId: z.string().trim().min(2).max(30).optional(),
  employee: z.string().min(1, 'Employee is required'),
  basicPay: z.coerce.number().positive('Basic pay must be a positive number'),
  hra: z.coerce.number().min(0, 'HRA cannot be negative'),
  specialAllowance: z.coerce.number().min(0, 'Special allowance cannot be negative'),
  effectiveFrom: z.string().min(1, 'Effective date is required'),
  revisionNote: z.string().trim().max(200).optional().default(''),
});

async function generateNextSalaryId(): Promise<string> {
  const count = await Salary.countDocuments();
  let candidate = 1001 + count;
  while (await Salary.exists({ salaryId: `SAL-${candidate}` })) {
    candidate++;
  }
  return `SAL-${candidate}`;
}

export async function getSalaries(req: AuthRequest, res: Response): Promise<void> {
  const user = req.user!;
  const employeeId = typeof req.query.employee === 'string' ? req.query.employee.trim() : '';
  const currentOnly = req.query.currentOnly === 'true';
  const all = req.query.all === 'true';
  const { page, limit, skip } = parsePagination(req.query as Record<string, unknown>);

  const filter: Record<string, unknown> = {};
  if (user.role === 'Employee') {
    if (!user.employeeId) {
      res.status(200).json({ success: true, data: [], pagination: { page: 1, limit, total: 0, totalPages: 1 } });
      return;
    }
    filter.employee = user.employeeId;
  } else if (employeeId && isValidObjectId(employeeId)) {
    filter.employee = employeeId;
  }
  if (currentOnly) filter.isCurrent = true;

  const query = Salary.find(filter)
    .populate({
      path: 'employee',
      select: 'employeeId firstName lastName email status department designation',
      populate: [
        { path: 'department', select: 'departmentId name' },
        { path: 'designation', select: 'designationId title grade minBasicPay maxBasicPay' },
      ],
    })
    .sort({ isCurrent: -1, effectiveFrom: -1 });

  const [total, data] = await Promise.all([
    Salary.countDocuments(filter),
    all ? query.lean() : query.skip(skip).limit(limit).lean(),
  ]);

  res.status(200).json({
    success: true,
    data,
    pagination: all
      ? { page: 1, limit: total || 1, total, totalPages: 1 }
      : { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) },
  });
}

export async function createSalary(req: AuthRequest, res: Response): Promise<void> {
  const payload = salarySchema.parse(req.body);
  if (!isValidObjectId(payload.employee)) throw new AppError('Invalid employee reference.', 400);

  const emp = await Employee.findById(payload.employee);
  if (!emp) throw new AppError('Employee not found.', 404);

  const desig = await Designation.findById(emp.designation);
  if (!desig) throw new AppError('Employee designation not found.', 400);

  if (payload.basicPay < desig.minBasicPay || payload.basicPay > desig.maxBasicPay) {
    throw new AppError(
      `Basic pay must fall within ${desig.title} range (₹${desig.minBasicPay.toLocaleString('en-IN')} – ₹${desig.maxBasicPay.toLocaleString('en-IN')}).`,
      400
    );
  }

  // Mark previous salary records for this employee as historical revisions
  await Salary.updateMany({ employee: emp._id, isCurrent: true }, { $set: { isCurrent: false } });

  const salaryId = payload.salaryId ? payload.salaryId.toUpperCase() : await generateNextSalaryId();
  const totalSalary = Math.round((payload.basicPay + payload.hra + payload.specialAllowance) * 100) / 100;

  const salary = await Salary.create({
    salaryId,
    employee: emp._id,
    basicPay: payload.basicPay,
    hra: payload.hra,
    specialAllowance: payload.specialAllowance,
    totalSalary,
    effectiveFrom: new Date(payload.effectiveFrom),
    isCurrent: true,
    revisionNote: payload.revisionNote || 'Salary revision',
  });

  const populated = await Salary.findById(salary._id)
    .populate({
      path: 'employee',
      select: 'employeeId firstName lastName department designation',
      populate: [
        { path: 'department', select: 'name' },
        { path: 'designation', select: 'title grade minBasicPay maxBasicPay' },
      ],
    })
    .lean();

  res.status(201).json({ success: true, data: populated });
}

export async function updateSalary(req: AuthRequest, res: Response): Promise<void> {
  const { id } = req.params;
  if (!isValidObjectId(id)) throw new AppError('Invalid salary ID.', 400);

  const salary = await Salary.findById(id);
  if (!salary) throw new AppError('Salary record not found.', 404);

  const body = req.body as Record<string, unknown>;
  const basicPay = body.basicPay !== undefined ? Number(body.basicPay) : salary.basicPay;
  const hra = body.hra !== undefined ? Number(body.hra) : salary.hra;
  const specialAllowance = body.specialAllowance !== undefined ? Number(body.specialAllowance) : salary.specialAllowance;

  if (!Number.isFinite(basicPay) || basicPay <= 0) {
    throw new AppError('Basic pay must be positive.', 400);
  }
  if (!Number.isFinite(hra) || hra < 0 || !Number.isFinite(specialAllowance) || specialAllowance < 0) {
    throw new AppError('HRA and special allowance cannot be negative.', 400);
  }

  const emp = await Employee.findById(salary.employee);
  if (emp) {
    const desig = await Designation.findById(emp.designation);
    if (desig && (basicPay < desig.minBasicPay || basicPay > desig.maxBasicPay)) {
      throw new AppError(
        `Basic pay must fall within ${desig.title} range (₹${desig.minBasicPay.toLocaleString('en-IN')} – ₹${desig.maxBasicPay.toLocaleString('en-IN')}).`,
        400
      );
    }
  }

  salary.basicPay = basicPay;
  salary.hra = hra;
  salary.specialAllowance = specialAllowance;
  salary.totalSalary = Math.round((basicPay + hra + specialAllowance) * 100) / 100;
  if (typeof body.effectiveFrom === 'string' && body.effectiveFrom) {
    salary.effectiveFrom = new Date(body.effectiveFrom);
  }
  if (typeof body.revisionNote === 'string') {
    salary.revisionNote = body.revisionNote.trim();
  }

  await salary.save();

  const populated = await Salary.findById(salary._id)
    .populate({
      path: 'employee',
      select: 'employeeId firstName lastName department designation',
      populate: [
        { path: 'department', select: 'name' },
        { path: 'designation', select: 'title grade minBasicPay maxBasicPay' },
      ],
    })
    .lean();

  res.status(200).json({ success: true, data: populated });
}
