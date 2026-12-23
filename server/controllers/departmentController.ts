import { Response } from 'express';
import { z } from 'zod';
import { Department } from '../models/Department';
import { Employee } from '../models/Employee';
import { AuthRequest } from '../middleware/auth';
import { AppError, escapeRegExp, isValidObjectId, parsePagination } from '../utils/helpers';

const departmentSchema = z.object({
  departmentId: z.string().trim().min(2).max(20).optional(),
  name: z.string().trim().min(2, 'Department name must be at least 2 characters').max(100),
  location: z.string().trim().min(2, 'Location is required').max(120),
  description: z.string().trim().max(300).optional().default(''),
  createdDate: z.string().optional(),
});

async function generateNextDeptId(): Promise<string> {
  const count = await Department.countDocuments();
  let candidate = count + 1;
  while (await Department.exists({ departmentId: `DEPT-${String(candidate).padStart(2, '0')}` })) {
    candidate++;
  }
  return `DEPT-${String(candidate).padStart(2, '0')}`;
}

export async function getDepartments(req: AuthRequest, res: Response): Promise<void> {
  const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';
  const sortBy = typeof req.query.sortBy === 'string' ? req.query.sortBy : 'departmentId';
  const sortOrder = req.query.sortOrder === 'desc' ? -1 : 1;
  const all = req.query.all === 'true';
  const { page, limit, skip } = parsePagination(req.query as Record<string, unknown>);

  const matchStage: Record<string, unknown> = {};
  if (search) {
    const regex = new RegExp(escapeRegExp(search), 'i');
    matchStage.$or = [{ departmentId: regex }, { name: regex }, { location: regex }];
  }

  const allowedSort: Record<string, string> = {
    departmentId: 'departmentId',
    name: 'name',
    location: 'location',
    createdDate: 'createdDate',
    employeeCount: 'employeeCount',
  };
  const sortField = allowedSort[sortBy] || 'departmentId';

  const basePipeline = [
    { $match: matchStage },
    {
      $lookup: {
        from: 'employees',
        localField: '_id',
        foreignField: 'department',
        as: 'employees',
      },
    },
    {
      $addFields: {
        employeeCount: { $size: '$employees' },
      },
    },
    { $project: { employees: 0 } },
    { $sort: { [sortField]: sortOrder } as Record<string, 1 | -1> },
  ];

  const [totalResult, data] = await Promise.all([
    Department.countDocuments(matchStage),
    all
      ? Department.aggregate(basePipeline)
      : Department.aggregate([...basePipeline, { $skip: skip }, { $limit: limit }]),
  ]);

  res.status(200).json({
    success: true,
    data,
    pagination: all
      ? { page: 1, limit: totalResult || 1, total: totalResult, totalPages: 1 }
      : { page, limit, total: totalResult, totalPages: Math.max(1, Math.ceil(totalResult / limit)) },
  });
}

export async function createDepartment(req: AuthRequest, res: Response): Promise<void> {
  const payload = departmentSchema.parse(req.body);
  const nameNormalized = payload.name.toLowerCase();

  const existing = await Department.findOne({ nameNormalized });
  if (existing) {
    throw new AppError(`Department "${payload.name}" already exists.`, 409);
  }

  const departmentId = payload.departmentId
    ? payload.departmentId.toUpperCase()
    : await generateNextDeptId();

  const dept = await Department.create({
    departmentId,
    name: payload.name,
    nameNormalized,
    location: payload.location,
    description: payload.description || '',
    createdDate: payload.createdDate ? new Date(payload.createdDate) : new Date(),
  });

  res.status(201).json({
    success: true,
    data: { ...dept.toObject(), employeeCount: 0 },
  });
}

export async function updateDepartment(req: AuthRequest, res: Response): Promise<void> {
  const { id } = req.params;
  if (!isValidObjectId(id)) throw new AppError('Invalid department ID.', 400);

  const payload = departmentSchema.partial().parse(req.body);
  const dept = await Department.findById(id);
  if (!dept) throw new AppError('Department not found.', 404);

  if (payload.name) {
    const nameNormalized = payload.name.toLowerCase();
    const duplicate = await Department.findOne({ nameNormalized, _id: { $ne: dept._id } });
    if (duplicate) {
      throw new AppError(`Department "${payload.name}" already exists.`, 409);
    }
    dept.name = payload.name;
    dept.nameNormalized = nameNormalized;
  }
  if (payload.departmentId) dept.departmentId = payload.departmentId.toUpperCase();
  if (payload.location !== undefined) dept.location = payload.location;
  if (payload.description !== undefined) dept.description = payload.description;
  if (payload.createdDate) dept.createdDate = new Date(payload.createdDate);

  await dept.save();
  const employeeCount = await Employee.countDocuments({ department: dept._id });

  res.status(200).json({
    success: true,
    data: { ...dept.toObject(), employeeCount },
  });
}

export async function deleteDepartment(req: AuthRequest, res: Response): Promise<void> {
  const { id } = req.params;
  if (!isValidObjectId(id)) throw new AppError('Invalid department ID.', 400);

  const dept = await Department.findById(id);
  if (!dept) throw new AppError('Department not found.', 404);

  const assignedEmployees = await Employee.countDocuments({ department: dept._id });
  if (assignedEmployees > 0) {
    throw new AppError(
      `Cannot delete "${dept.name}" because ${assignedEmployees} employee${assignedEmployees > 1 ? 's are' : ' is'} assigned to it. Reassign them first.`,
      409
    );
  }

  await dept.deleteOne();
  res.status(200).json({
    success: true,
    message: `Department "${dept.name}" deleted.`,
  });
}
