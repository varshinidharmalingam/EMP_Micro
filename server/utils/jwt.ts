import crypto from 'crypto';
import jwt from 'jsonwebtoken';

// Use process.env.JWT_SECRET when set; fall back to a strong runtime-generated key (never hardcoded)
const JWT_SECRET = process.env.JWT_SECRET?.trim() || crypto.randomBytes(32).toString('hex');
const JWT_EXPIRES_IN = '12h';

export interface JwtPayload {
  userId: string;
  role: 'Admin' | 'Manager' | 'Employee';
  employeeId: string | null;
}

export function signToken(payload: JwtPayload): string {
  return jwt.sign(payload, JWT_SECRET, { expiresIn: JWT_EXPIRES_IN });
}

export function verifyToken(token: string): JwtPayload {
  const decoded = jwt.verify(token, JWT_SECRET) as jwt.JwtPayload & JwtPayload;
  if (!decoded || typeof decoded.userId !== 'string' || typeof decoded.role !== 'string') {
    throw new Error('Invalid token payload');
  }
  return {
    userId: decoded.userId,
    role: decoded.role,
    employeeId: decoded.employeeId ?? null,
  };
}
