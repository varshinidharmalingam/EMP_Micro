import { Response } from 'express';
import mongoose from 'mongoose';
import { z } from 'zod';
import { Payroll } from '../models/Payroll';
import { Salary } from '../models/Salary';
import { Employee } from '../models/Employee';
import { AuthRequest } from '../middleware/auth';
import { calculatePayroll } from '../utils/payrollCalc';
import { AppError, isValidObjectId, parsePagination } from '../utils/helpers';

const generatePayrollSchema = z.object({
  salaryId: z.string().optional(),
  employeeId: z.string().optional(),
  payMonth: z.coerce.number().int().min(1).max(12),
  payYear: z.coerce.number().int().min(2000).max(2100),
  workingDays: z.coerce.number().int().min(1).max(31).default(22),
  unpaidLeaveDays: z.coerce.number().min(0).max(31).default(0),
  paidDate: z.string().optional(),
});

export async function getPayrolls(req: AuthRequest, res: Response): Promise<void> {
  const user = req.user!;
  const employeeId = typeof req.query.employee === 'string' ? req.query.employee.trim() : '';
  const payMonth = req.query.payMonth ? Number(req.query.payMonth) : undefined;
  const payYear = req.query.payYear ? Number(req.query.payYear) : undefined;
  const { page, limit, skip } = parsePagination(req.query as Record<string, unknown>);

  const filter: Record<string, unknown> = {};

  if (user.role === 'Employee') {
    if (!user.employeeId) {
      res.status(200).json({
        success: true,
        data: [],
        summary: { totalGross: 0, totalNet: 0, totalPf: 0, totalTax: 0, count: 0 },
        pagination: { page: 1, limit, total: 0, totalPages: 1 },
      });
      return;
    }
    filter.employee = new mongoose.Types.ObjectId(user.employeeId);
  } else if (employeeId && isValidObjectId(employeeId)) {
    filter.employee = new mongoose.Types.ObjectId(employeeId);
  }

  if (payMonth && payMonth >= 1 && payMonth <= 12) filter.payMonth = payMonth;
  if (payYear && payYear >= 2000 && payYear <= 2100) filter.payYear = payYear;

  const [total, data, summaryAgg] = await Promise.all([
    Payroll.countDocuments(filter),
    Payroll.find(filter)
      .populate({
        path: 'employee',
        select: 'employeeId firstName lastName email dateOfJoining department designation',
        populate: [
          { path: 'department', select: 'departmentId name location' },
          { path: 'designation', select: 'designationId title grade' },
        ],
      })
      .populate('salary', 'salaryId basicPay hra specialAllowance totalSalary effectiveFrom')
      .sort({ payYear: -1, payMonth: -1, createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    Payroll.aggregate([
      { $match: filter },
      {
        $group: {
          _id: null,
          totalGross: { $sum: '$grossPay' },
          totalNet: { $sum: '$netPay' },
          totalPf: { $sum: '$pfDeduction' },
          totalTax: { $sum: '$taxDeduction' },
          count: { $sum: 1 },
        },
      },
    ]),
  ]);

  const s = summaryAgg[0] || { totalGross: 0, totalNet: 0, totalPf: 0, totalTax: 0, count: 0 };

  res.status(200).json({
    success: true,
    data,
    summary: {
      totalGross: Math.round(s.totalGross * 100) / 100,
      totalNet: Math.round(s.totalNet * 100) / 100,
      totalPf: Math.round(s.totalPf * 100) / 100,
      totalTax: Math.round(s.totalTax * 100) / 100,
      count: s.count,
    },
    pagination: { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) },
  });
}

export async function generatePayroll(req: AuthRequest, res: Response): Promise<void> {
  const payload = generatePayrollSchema.parse(req.body);

  let salary = null;
  if (payload.salaryId && isValidObjectId(payload.salaryId)) {
    salary = await Salary.findById(payload.salaryId);
  } else if (payload.employeeId && isValidObjectId(payload.employeeId)) {
    salary = await Salary.findOne({ employee: payload.employeeId, isCurrent: true });
    if (!salary) {
      salary = await Salary.findOne({ employee: payload.employeeId }).sort({ effectiveFrom: -1 });
    }
  } else {
    throw new AppError('Select an employee or salary record to generate payroll.', 400);
  }

  if (!salary) {
    throw new AppError('No salary structure found for this employee. Add a salary record first.', 404);
  }

  if (payload.unpaidLeaveDays > payload.workingDays) {
    throw new AppError('Unpaid leave days cannot exceed working days.', 400);
  }

  const duplicate = await Payroll.findOne({
    salary: salary._id,
    payMonth: payload.payMonth,
    payYear: payload.payYear,
  });
  if (duplicate) {
    throw new AppError(
      `Payroll for this salary record already exists for ${payload.payMonth}/${payload.payYear}.`,
      409
    );
  }

  const emp = await Employee.findById(salary.employee);
  if (!emp) throw new AppError('Employee associated with salary record was not found.', 404);

  const calc = calculatePayroll({
    basicPay: salary.basicPay,
    hra: salary.hra,
    specialAllowance: salary.specialAllowance,
    workingDays: payload.workingDays,
    unpaidLeaveDays: payload.unpaidLeaveDays,
  });

  const payrollId = `PAY-${payload.payYear}${String(payload.payMonth).padStart(2, '0')}-${emp.employeeId.slice(-4)}`;
  const paidDate = payload.paidDate ? new Date(payload.paidDate) : new Date();

  const record = await Payroll.create({
    payrollId,
    salary: salary._id,
    employee: emp._id,
    payMonth: payload.payMonth,
    payYear: payload.payYear,
    workingDays: payload.workingDays,
    daysPresent: calc.daysPresent,
    unpaidLeaveDays: payload.unpaidLeaveDays,
    basicPaySnapshot: salary.basicPay,
    hraSnapshot: salary.hra,
    specialAllowanceSnapshot: salary.specialAllowance,
    grossPay: calc.grossPay,
    pfDeduction: calc.pfDeduction,
    taxDeduction: calc.taxDeduction,
    netPay: calc.netPay,
    paidDate,
  });

  const populated = await Payroll.findById(record._id)
    .populate({
      path: 'employee',
      select: 'employeeId firstName lastName email dateOfJoining department designation',
      populate: [
        { path: 'department', select: 'departmentId name location' },
        { path: 'designation', select: 'designationId title grade' },
      ],
    })
    .populate('salary', 'salaryId basicPay hra specialAllowance totalSalary')
    .lean();

  res.status(201).json({ success: true, data: populated });
}

export async function deletePayroll(req: AuthRequest, res: Response): Promise<void> {
  const { id } = req.params;
  if (!isValidObjectId(id)) throw new AppError('Invalid payroll ID.', 400);

  const record = await Payroll.findById(id);
  if (!record) throw new AppError('Payroll record not found.', 404);

  await record.deleteOne();
  res.status(200).json({ success: true, message: 'Payroll record deleted.' });
}
