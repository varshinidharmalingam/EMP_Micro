import { Request, Response } from 'express';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { User } from '../models/User';
import { Employee } from '../models/Employee';
import { signToken } from '../utils/jwt';
import { AppError, isValidObjectId } from '../utils/helpers';
import { AuthRequest, SESSION_COOKIE_NAME } from '../middleware/auth';

const loginSchema = z.object({
  email: z.string().trim().email('Please enter a valid email address'),
  password: z.string().min(1, 'Password is required'),
});

const registerSchema = z.object({
  name: z.string().trim().min(2).max(100),
  email: z.string().trim().email(),
  password: z.string().min(6, 'Password must be at least 6 characters'),
  role: z.enum(['Admin', 'Manager', 'Employee']),
  employeeId: z.string().optional().nullable(),
});

const changePasswordSchema = z.object({
  currentPassword: z.string().min(1),
  newPassword: z.string().min(6, 'New password must be at least 6 characters'),
});

function setSessionCookie(res: Response, token: string): void {
  res.setHeader(
    'Set-Cookie',
    `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}; HttpOnly; Secure; SameSite=None; Partitioned; Path=/; Max-Age=43200`
  );
}

function clearSessionCookie(res: Response): void {
  res.setHeader(
    'Set-Cookie',
    `${SESSION_COOKIE_NAME}=; HttpOnly; Secure; SameSite=None; Partitioned; Path=/; Max-Age=0`
  );
}

async function formatUserResponse(userId: string) {
  const user = await User.findById(userId)
    .select('name email role employee isActive lastLoginAt createdAt')
    .populate({
      path: 'employee',
      select: 'employeeId firstName lastName email status department designation avatarUrl gender dateOfJoining phoneNumbers manager',
      populate: [
        { path: 'department', select: 'departmentId name location' },
        { path: 'designation', select: 'designationId title grade minBasicPay maxBasicPay' },
        { path: 'manager', select: 'employeeId firstName lastName email' },
      ],
    })
    .lean();

  if (!user) return null;
  return {
    id: user._id.toString(),
    name: user.name,
    email: user.email,
    role: user.role,
    isActive: user.isActive,
    lastLoginAt: user.lastLoginAt,
    employee: user.employee ?? null,
  };
}

export async function login(req: Request, res: Response): Promise<void> {
  const { email, password } = loginSchema.parse(req.body);
  const normalizedEmail = email.toLowerCase();

  const user = await User.findOne({ email: normalizedEmail })
    .select('+passwordHash name email role employee isActive');

  if (!user) {
    throw new AppError('Invalid email or password.', 401);
  }
  if (!user.isActive) {
    throw new AppError('This user account has been deactivated. Contact Admin / HR.', 403);
  }

  const isMatch = await bcrypt.compare(password, user.passwordHash);
  if (!isMatch) {
    throw new AppError('Invalid email or password.', 401);
  }

  user.lastLoginAt = new Date();
  await user.save();

  const token = signToken({
    userId: user._id.toString(),
    role: user.role,
    employeeId: user.employee ? user.employee.toString() : null,
  });

  setSessionCookie(res, token);
  const userData = await formatUserResponse(user._id.toString());

  res.status(200).json({
    success: true,
    token,
    user: userData,
  });
}

export async function logout(_req: Request, res: Response): Promise<void> {
  clearSessionCookie(res);
  res.status(200).json({
    success: true,
    message: 'Signed out successfully.',
  });
}

export async function getMe(req: AuthRequest, res: Response): Promise<void> {
  if (!req.user) {
    throw new AppError('Authentication required.', 401);
  }
  const userData = await formatUserResponse(req.user.id);
  if (!userData) {
    throw new AppError('User account not found.', 404);
  }
  res.status(200).json({
    success: true,
    user: userData,
  });
}

export async function registerUser(req: AuthRequest, res: Response): Promise<void> {
  const payload = registerSchema.parse(req.body);
  const existing = await User.findOne({ email: payload.email.toLowerCase() });
  if (existing) {
    throw new AppError('An account with this email already exists.', 409);
  }

  let empObjectId: string | null = null;
  if (payload.employeeId) {
    if (!isValidObjectId(payload.employeeId)) {
      throw new AppError('Invalid employee reference.', 400);
    }
    const emp = await Employee.findById(payload.employeeId);
    if (!emp) {
      throw new AppError('Referenced employee does not exist.', 404);
    }
    empObjectId = emp._id.toString();
  }

  const passwordHash = await bcrypt.hash(payload.password, 10);
  const user = await User.create({
    name: payload.name,
    email: payload.email.toLowerCase(),
    passwordHash,
    role: payload.role,
    employee: empObjectId,
    isActive: true,
  });

  const userData = await formatUserResponse(user._id.toString());
  res.status(201).json({
    success: true,
    user: userData,
  });
}

export async function changePassword(req: AuthRequest, res: Response): Promise<void> {
  if (!req.user) throw new AppError('Authentication required.', 401);
  const { currentPassword, newPassword } = changePasswordSchema.parse(req.body);

  const user = await User.findById(req.user.id).select('+passwordHash');
  if (!user) throw new AppError('User not found.', 404);

  const valid = await bcrypt.compare(currentPassword, user.passwordHash);
  if (!valid) throw new AppError('Current password is incorrect.', 400);

  user.passwordHash = await bcrypt.hash(newPassword, 10);
  await user.save();

  res.status(200).json({
    success: true,
    message: 'Password updated successfully.',
  });
}

export async function listUsers(_req: AuthRequest, res: Response): Promise<void> {
  const users = await User.find()
    .select('name email role employee isActive lastLoginAt createdAt')
    .populate('employee', 'employeeId firstName lastName status')
    .sort({ createdAt: -1 })
    .lean();

  res.status(200).json({
    success: true,
    data: users.map((u) => ({
      id: u._id.toString(),
      name: u.name,
      email: u.email,
      role: u.role,
      isActive: u.isActive,
      lastLoginAt: u.lastLoginAt,
      employee: u.employee ?? null,
    })),
  });
}
