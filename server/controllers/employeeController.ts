import { Response } from 'express';
import { z } from 'zod';
import { Employee } from '../models/Employee';
import { Department } from '../models/Department';
import { Designation } from '../models/Designation';
import { Salary } from '../models/Salary';
import { Attendance } from '../models/Attendance';
import { LeaveRecord } from '../models/LeaveRecord';
import { Payroll } from '../models/Payroll';
import { AuthRequest } from '../middleware/auth';
import { AppError, escapeRegExp, isValidObjectId, parsePagination } from '../utils/helpers';

const phoneSchema = z.object({
  label: z.enum(['Mobile', 'Work', 'Home', 'Emergency']).default('Mobile'),
  number: z.string().trim().regex(/^\d{10}$/, 'Each phone number must contain exactly 10 digits'),
  isPrimary: z.boolean().optional().default(false),
});

const employeeInputSchema = z.object({
  employeeId: z.string().trim().min(2).max(20).optional(),
  firstName: z.string().trim().min(1, 'First name is required').max(60),
  lastName: z.string().trim().min(1, 'Last name is required').max(60),
  gender: z.enum(['Male', 'Female', 'Other']),
  email: z.string().trim().email('Valid email is required'),
  dateOfBirth: z.string().min(1, 'Date of birth is required'),
  dateOfJoining: z.string().min(1, 'Date of joining is required'),
  status: z.enum(['Active', 'Inactive']).default('Active'),
  department: z.string().min(1, 'Department is required'),
  designation: z.string().min(1, 'Designation is required'),
  manager: z.string().optional().nullable(),
  phoneNumbers: z.array(phoneSchema).min(1, 'Add at least one 10-digit phone number'),
  address: z.string().trim().max(250).optional().default(''),
});

async function generateNextEmployeeId(): Promise<string> {
  const count = await Employee.countDocuments();
  let candidate = 1001 + count;
  while (await Employee.exists({ employeeId: `EMP-${candidate}` })) {
    candidate++;
  }
  return `EMP-${candidate}`;
}

export async function getEmployees(req: AuthRequest, res: Response): Promise<void> {
  const user = req.user!;
  const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';
  const department = typeof req.query.department === 'string' ? req.query.department.trim() : '';
  const designation = typeof req.query.designation === 'string' ? req.query.designation.trim() : '';
  const status = typeof req.query.status === 'string' ? req.query.status.trim() : '';
  const sortBy = typeof req.query.sortBy === 'string' ? req.query.sortBy : 'employeeId';
  const sortOrder = req.query.sortOrder === 'desc' ? -1 : 1;
  const all = req.query.all === 'true';
  const scope = req.query.scope;
  const { page, limit, skip } = parsePagination(req.query as Record<string, unknown>);

  const filter: Record<string, unknown> = {};

  if (user.role === 'Employee') {
    if (!user.employeeId) {
      res.status(200).json({ success: true, data: [], pagination: { page: 1, limit, total: 0, totalPages: 1 } });
      return;
    }
    filter._id = user.employeeId;
  } else if (user.role === 'Manager' && scope === 'team' && user.employeeId) {
    filter.$or = [{ manager: user.employeeId }, { _id: user.employeeId }];
  }

  if (search) {
    const regex = new RegExp(escapeRegExp(search), 'i');
    const searchCond = [{ employeeId: regex }, { firstName: regex }, { lastName: regex }, { email: regex }];
    if (filter.$or) {
      filter.$and = [{ $or: filter.$or as Record<string, unknown>[] }, { $or: searchCond }];
      delete filter.$or;
    } else {
      filter.$or = searchCond;
    }
  }

  if (department && isValidObjectId(department)) filter.department = department;
  if (designation && isValidObjectId(designation)) filter.designation = designation;
  if (status === 'Active' || status === 'Inactive') filter.status = status;

  const allowedSort: Record<string, string> = {
    employeeId: 'employeeId',
    firstName: 'firstName',
    dateOfJoining: 'dateOfJoining',
    status: 'status',
  };
  const sortField = allowedSort[sortBy] || 'employeeId';

  const baseQuery = Employee.find(filter)
    .populate('department', 'departmentId name location')
    .populate('designation', 'designationId title grade minBasicPay maxBasicPay')
    .populate('manager', 'employeeId firstName lastName email')
    .sort({ [sortField]: sortOrder });

  const [total, data] = await Promise.all([
    Employee.countDocuments(filter),
    all ? baseQuery.lean() : baseQuery.skip(skip).limit(limit).lean(),
  ]);

  res.status(200).json({
    success: true,
    data,
    pagination: all
      ? { page: 1, limit: total || 1, total, totalPages: 1 }
      : { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) },
  });
}

export async function getEmployeeProfile(req: AuthRequest, res: Response): Promise<void> {
  const { id } = req.params;
  if (!isValidObjectId(id)) throw new AppError('Invalid employee ID.', 400);

  const user = req.user!;
  if (user.role === 'Employee' && user.employeeId !== id) {
    throw new AppError('You can only view your own employee profile.', 403);
  }

  const employee = await Employee.findById(id)
    .populate('department', 'departmentId name location description')
    .populate('designation', 'designationId title grade minBasicPay maxBasicPay')
    .populate('manager', 'employeeId firstName lastName email')
    .lean();

  if (!employee) throw new AppError('Employee not found.', 404);

  const [salaries, directReports, recentAttendance, leaveHistory, recentPayrolls] = await Promise.all([
    Salary.find({ employee: employee._id }).sort({ effectiveFrom: -1 }).lean(),
    Employee.find({ manager: employee._id })
      .select('employeeId firstName lastName status designation avatarUrl')
      .populate('designation', 'title')
      .lean(),
    Attendance.find({ employee: employee._id }).sort({ attendanceDate: -1 }).limit(15).lean(),
    LeaveRecord.find({ employee: employee._id }).sort({ appliedDate: -1 }).limit(10).lean(),
    Payroll.find({ employee: employee._id }).sort({ payYear: -1, payMonth: -1 }).limit(6).lean(),
  ]);

  res.status(200).json({
    success: true,
    data: {
      employee,
      currentSalary: salaries.find((s) => s.isCurrent) ?? salaries[0] ?? null,
      salaryHistory: salaries,
      directReports,
      recentAttendance,
      leaveHistory,
      recentPayrolls,
    },
  });
}

export async function createEmployee(req: AuthRequest, res: Response): Promise<void> {
  const payload = employeeInputSchema.parse(req.body);

  const dob = new Date(payload.dateOfBirth);
  const doj = new Date(payload.dateOfJoining);
  if (Number.isNaN(dob.getTime()) || Number.isNaN(doj.getTime())) {
    throw new AppError('Invalid date of birth or date of joining.', 400);
  }
  if (doj <= dob) {
    throw new AppError('Date of joining must be after date of birth.', 400);
  }

  if (!isValidObjectId(payload.department)) throw new AppError('Invalid department reference.', 400);
  if (!isValidObjectId(payload.designation)) throw new AppError('Invalid designation reference.', 400);

  const [dept, desig, existingEmail] = await Promise.all([
    Department.findById(payload.department),
    Designation.findById(payload.designation),
    Employee.findOne({ email: payload.email.toLowerCase() }),
  ]);

  if (!dept) throw new AppError('Selected department does not exist.', 400);
  if (!desig) throw new AppError('Selected designation does not exist.', 400);
  if (existingEmail) throw new AppError('An employee with this email already exists.', 409);

  let managerId: string | null = null;
  if (payload.manager) {
    if (!isValidObjectId(payload.manager)) throw new AppError('Invalid manager reference.', 400);
    const mgr = await Employee.findById(payload.manager);
    if (!mgr) throw new AppError('Referenced manager does not exist.', 400);
    managerId = mgr._id.toString();
  }

  const employeeId = payload.employeeId ? payload.employeeId.toUpperCase() : await generateNextEmployeeId();
  const phones = payload.phoneNumbers.map((p, idx) => ({
    label: p.label,
    number: p.number,
    isPrimary: idx === 0 ? true : Boolean(p.isPrimary),
  }));

  const employee = await Employee.create({
    employeeId,
    firstName: payload.firstName,
    lastName: payload.lastName,
    gender: payload.gender,
    email: payload.email.toLowerCase(),
    dateOfBirth: dob,
    dateOfJoining: doj,
    status: payload.status,
    department: dept._id,
    designation: desig._id,
    manager: managerId,
    phoneNumbers: phones,
    address: payload.address || '',
  });

  const populated = await Employee.findById(employee._id)
    .populate('department', 'departmentId name location')
    .populate('designation', 'designationId title grade minBasicPay maxBasicPay')
    .populate('manager', 'employeeId firstName lastName email')
    .lean();

  res.status(201).json({ success: true, data: populated });
}

export async function updateEmployee(req: AuthRequest, res: Response): Promise<void> {
  const { id } = req.params;
  if (!isValidObjectId(id)) throw new AppError('Invalid employee ID.', 400);

  const emp = await Employee.findById(id);
  if (!emp) throw new AppError('Employee not found.', 404);

  const payload = employeeInputSchema.partial().parse(req.body);

  const dob = payload.dateOfBirth ? new Date(payload.dateOfBirth) : emp.dateOfBirth;
  const doj = payload.dateOfJoining ? new Date(payload.dateOfJoining) : emp.dateOfJoining;
  if (doj <= dob) {
    throw new AppError('Date of joining must be after date of birth.', 400);
  }

  if (payload.email && payload.email.toLowerCase() !== emp.email) {
    const dup = await Employee.findOne({ email: payload.email.toLowerCase(), _id: { $ne: emp._id } });
    if (dup) throw new AppError('An employee with this email already exists.', 409);
    emp.email = payload.email.toLowerCase();
  }

  if (payload.department) {
    if (!isValidObjectId(payload.department)) throw new AppError('Invalid department reference.', 400);
    const dept = await Department.findById(payload.department);
    if (!dept) throw new AppError('Selected department does not exist.', 400);
    emp.department = dept._id;
  }

  if (payload.designation) {
    if (!isValidObjectId(payload.designation)) throw new AppError('Invalid designation reference.', 400);
    const desig = await Designation.findById(payload.designation);
    if (!desig) throw new AppError('Selected designation does not exist.', 400);
    emp.designation = desig._id;
  }

  if (payload.manager !== undefined) {
    if (!payload.manager) {
      emp.manager = null;
    } else {
      if (!isValidObjectId(payload.manager)) throw new AppError('Invalid manager reference.', 400);
      if (payload.manager === id) {
        throw new AppError('An employee cannot be assigned as their own manager.', 400);
      }
      const mgr = await Employee.findById(payload.manager);
      if (!mgr) throw new AppError('Referenced manager does not exist.', 400);
      emp.manager = mgr._id;
    }
  }

  if (payload.employeeId) emp.employeeId = payload.employeeId.toUpperCase();
  if (payload.firstName) emp.firstName = payload.firstName;
  if (payload.lastName) emp.lastName = payload.lastName;
  if (payload.gender) emp.gender = payload.gender;
  if (payload.status) emp.status = payload.status;
  if (payload.dateOfBirth) emp.dateOfBirth = dob;
  if (payload.dateOfJoining) emp.dateOfJoining = doj;
  if (payload.address !== undefined) emp.address = payload.address;
  if (payload.phoneNumbers) {
    emp.phoneNumbers = payload.phoneNumbers.map((p, idx) => ({
      label: p.label,
      number: p.number,
      isPrimary: idx === 0 ? true : Boolean(p.isPrimary),
    }));
  }

  await emp.save();

  const populated = await Employee.findById(emp._id)
    .populate('department', 'departmentId name location')
    .populate('designation', 'designationId title grade minBasicPay maxBasicPay')
    .populate('manager', 'employeeId firstName lastName email')
    .lean();

  res.status(200).json({ success: true, data: populated });
}

export async function deleteEmployee(req: AuthRequest, res: Response): Promise<void> {
  const { id } = req.params;
  if (!isValidObjectId(id)) throw new AppError('Invalid employee ID.', 400);

  const emp = await Employee.findById(id);
  if (!emp) throw new AppError('Employee not found.', 404);

  // Clear manager reference on any direct reports so no dangling references exist
  await Employee.updateMany({ manager: emp._id }, { $set: { manager: null } });

  // Clean up dependent records belonging to the employee
  await Promise.all([
    Salary.deleteMany({ employee: emp._id }),
    Attendance.deleteMany({ employee: emp._id }),
    LeaveRecord.deleteMany({ employee: emp._id }),
    Payroll.deleteMany({ employee: emp._id }),
  ]);

  await emp.deleteOne();
  res.status(200).json({
    success: true,
    message: `Employee ${emp.firstName} ${emp.lastName} deleted.`,
  });
}
