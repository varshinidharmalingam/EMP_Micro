import { Request, Response, NextFunction } from 'express';
import { ZodError } from 'zod';
import { AppError } from '../utils/helpers';

export function errorHandler(err: unknown, _req: Request, res: Response, _next: NextFunction): void {
  if (err instanceof AppError) {
    res.status(err.statusCode).json({
      success: false,
      message: err.message,
    });
    return;
  }

  if (err instanceof ZodError) {
    const details = err.issues.map((issue) => `${issue.path.join('.') || 'field'}: ${issue.message}`);
    res.status(400).json({
      success: false,
      message: details[0] || 'Validation failed',
      errors: details,
    });
    return;
  }

  const anyErr = err as { code?: number; keyPattern?: Record<string, number>; name?: string; message?: string; errors?: Record<string, { message: string }> };

  // MongoDB duplicate key error
  if (anyErr?.code === 11000) {
    const field = Object.keys(anyErr.keyPattern || {})[0] || 'field';
    const friendly =
      field === 'attendanceDate' || field === 'employee'
        ? 'An attendance record already exists for this employee on this date.'
        : field === 'salary' || field === 'payMonth'
          ? 'Payroll has already been generated for this salary record and month.'
          : field === 'nameNormalized'
            ? 'A department with this name already exists.'
            : field === 'titleNormalized'
              ? 'A designation with this title already exists.'
              : `A record with this ${field} already exists.`;
    res.status(409).json({
      success: false,
      message: friendly,
    });
    return;
  }

  // Mongoose validation error
  if (anyErr?.name === 'ValidationError' && anyErr.errors) {
    const messages = Object.values(anyErr.errors).map((e) => e.message);
    res.status(400).json({
      success: false,
      message: messages[0] || 'Validation failed',
      errors: messages,
    });
    return;
  }

  if (anyErr?.name === 'CastError') {
    res.status(400).json({
      success: false,
      message: 'Invalid identifier format provided.',
    });
    return;
  }

  console.error('[Server Error]', err);
  res.status(500).json({
    success: false,
    message: 'An unexpected server error occurred.',
  });
}

export function asyncHandler(
  fn: (req: Request, res: Response, next: NextFunction) => Promise<void>
) {
  return (req: Request, res: Response, next: NextFunction): void => {
    Promise.resolve(fn(req, res, next)).catch(next);
  };
}
