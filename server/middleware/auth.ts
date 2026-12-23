import { Request, Response, NextFunction } from 'express';
import { verifyToken } from '../utils/jwt';
import { User, UserRole } from '../models/User';
import { AppError } from '../utils/helpers';

export interface AuthRequest extends Request {
  user?: {
    id: string;
    name: string;
    email: string;
    role: UserRole;
    employeeId: string | null;
  };
}

export const SESSION_COOKIE_NAME = 'ems_session';

function parseCookieHeader(cookieHeader?: string): Record<string, string> {
  const result: Record<string, string> = {};
  if (!cookieHeader) return result;
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx > -1) {
      const key = part.slice(0, idx).trim();
      const val = decodeURIComponent(part.slice(idx + 1).trim());
      result[key] = val;
    }
  }
  return result;
}

export async function authenticate(req: AuthRequest, _res: Response, next: NextFunction): Promise<void> {
  try {
    let token: string | undefined;
    const authHeader = req.headers.authorization;
    if (authHeader && authHeader.startsWith('Bearer ')) {
      token = authHeader.slice(7).trim();
    } else {
      const cookies = parseCookieHeader(req.headers.cookie);
      token = cookies[SESSION_COOKIE_NAME];
    }

    if (!token) {
      return next(new AppError('Authentication required. Please sign in.', 401));
    }

    const decoded = verifyToken(token);
    const user = await User.findById(decoded.userId).select('name email role employee isActive').lean();

    if (!user || !user.isActive) {
      return next(new AppError('Your account is inactive or no longer exists.', 401));
    }

    req.user = {
      id: user._id.toString(),
      name: user.name,
      email: user.email,
      role: user.role,
      employeeId: user.employee ? user.employee.toString() : null,
    };

    next();
  } catch {
    next(new AppError('Invalid or expired session token. Please sign in again.', 401));
  }
}

export function authorize(...allowedRoles: UserRole[]) {
  return (req: AuthRequest, _res: Response, next: NextFunction): void => {
    if (!req.user) {
      return next(new AppError('Authentication required.', 401));
    }
    if (!allowedRoles.includes(req.user.role)) {
      return next(new AppError('You do not have permission to perform this action.', 403));
    }
    next();
  };
}

/**
 * Simple sliding-window rate limiter for login attempts to mitigate brute-force attacks.
 */
const loginAttempts = new Map<string, { count: number; resetAt: number }>();

export function loginRateLimiter(req: Request, res: Response, next: NextFunction): void {
  const key = req.ip || 'unknown';
  const now = Date.now();
  const windowMs = 60 * 1000;
  const maxAttempts = 20;

  const entry = loginAttempts.get(key);
  if (!entry || entry.resetAt <= now) {
    loginAttempts.set(key, { count: 1, resetAt: now + windowMs });
    return next();
  }

  entry.count += 1;
  if (entry.count > maxAttempts) {
    res.status(429).json({
      success: false,
      message: 'Too many login attempts. Please wait a minute and try again.',
    });
    return;
  }
  next();
}
