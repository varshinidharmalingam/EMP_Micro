import { Response } from 'express';
import { z } from 'zod';
import { Designation } from '../models/Designation';
import { Employee } from '../models/Employee';
import { AuthRequest } from '../middleware/auth';
import { AppError, escapeRegExp, isValidObjectId, parsePagination } from '../utils/helpers';

const designationSchema = z.object({
  designationId: z.string().trim().min(2).max(20).optional(),
  title: z.string().trim().min(2, 'Designation title must be at least 2 characters').max(100),
  grade: z.string().trim().min(1, 'Grade is required').max(10),
  minBasicPay: z.coerce.number().min(0, 'Minimum basic pay cannot be negative'),
  maxBasicPay: z.coerce.number().min(0, 'Maximum basic pay cannot be negative'),
}).refine((d) => d.minBasicPay <= d.maxBasicPay, {
  message: 'Minimum basic pay cannot exceed maximum basic pay.',
  path: ['minBasicPay'],
});

async function generateNextDesigId(): Promise<string> {
  const count = await Designation.countDocuments();
  let candidate = count + 1;
  while (await Designation.exists({ designationId: `DESIG-${String(candidate).padStart(2, '0')}` })) {
    candidate++;
  }
  return `DESIG-${String(candidate).padStart(2, '0')}`;
}

export async function getDesignations(req: AuthRequest, res: Response): Promise<void> {
  const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';
  const grade = typeof req.query.grade === 'string' ? req.query.grade.trim().toUpperCase() : '';
  const sortBy = typeof req.query.sortBy === 'string' ? req.query.sortBy : 'designationId';
  const sortOrder = req.query.sortOrder === 'desc' ? -1 : 1;
  const all = req.query.all === 'true';
  const { page, limit, skip } = parsePagination(req.query as Record<string, unknown>);

  const matchStage: Record<string, unknown> = {};
  if (search) {
    const regex = new RegExp(escapeRegExp(search), 'i');
    matchStage.$or = [{ designationId: regex }, { title: regex }, { grade: regex }];
  }
  if (grade) {
    matchStage.grade = grade;
  }

  const allowedSort: Record<string, string> = {
    designationId: 'designationId',
    title: 'title',
    grade: 'grade',
    minBasicPay: 'minBasicPay',
    maxBasicPay: 'maxBasicPay',
    employeeCount: 'employeeCount',
  };
  const sortField = allowedSort[sortBy] || 'designationId';

  const pipeline = [
    { $match: matchStage },
    {
      $lookup: {
        from: 'employees',
        localField: '_id',
        foreignField: 'designation',
        as: 'employees',
      },
    },
    { $addFields: { employeeCount: { $size: '$employees' } } },
    { $project: { employees: 0 } },
    { $sort: { [sortField]: sortOrder } as Record<string, 1 | -1> },
  ];

  const [total, data, grades] = await Promise.all([
    Designation.countDocuments(matchStage),
    all ? Designation.aggregate(pipeline) : Designation.aggregate([...pipeline, { $skip: skip }, { $limit: limit }]),
    Designation.distinct('grade'),
  ]);

  res.status(200).json({
    success: true,
    data,
    grades: grades.sort(),
    pagination: all
      ? { page: 1, limit: total || 1, total, totalPages: 1 }
      : { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) },
  });
}

export async function createDesignation(req: AuthRequest, res: Response): Promise<void> {
  const payload = designationSchema.parse(req.body);
  const titleNormalized = payload.title.toLowerCase();

  const existing = await Designation.findOne({ titleNormalized });
  if (existing) {
    throw new AppError(`Designation "${payload.title}" already exists.`, 409);
  }

  const designationId = payload.designationId
    ? payload.designationId.toUpperCase()
    : await generateNextDesigId();

  const desig = await Designation.create({
    designationId,
    title: payload.title,
    titleNormalized,
    grade: payload.grade.toUpperCase(),
    minBasicPay: payload.minBasicPay,
    maxBasicPay: payload.maxBasicPay,
  });

  res.status(201).json({
    success: true,
    data: { ...desig.toObject(), employeeCount: 0 },
  });
}

export async function updateDesignation(req: AuthRequest, res: Response): Promise<void> {
  const { id } = req.params;
  if (!isValidObjectId(id)) throw new AppError('Invalid designation ID.', 400);

  const desig = await Designation.findById(id);
  if (!desig) throw new AppError('Designation not found.', 404);

  const body = req.body as Record<string, unknown>;
  const merged = {
    designationId: typeof body.designationId === 'string' ? body.designationId : desig.designationId,
    title: typeof body.title === 'string' ? body.title : desig.title,
    grade: typeof body.grade === 'string' ? body.grade : desig.grade,
    minBasicPay: body.minBasicPay !== undefined ? Number(body.minBasicPay) : desig.minBasicPay,
    maxBasicPay: body.maxBasicPay !== undefined ? Number(body.maxBasicPay) : desig.maxBasicPay,
  };

  const validated = designationSchema.parse(merged);
  const titleNormalized = validated.title.toLowerCase();
  const duplicate = await Designation.findOne({ titleNormalized, _id: { $ne: desig._id } });
  if (duplicate) {
    throw new AppError(`Designation "${validated.title}" already exists.`, 409);
  }

  desig.designationId = validated.designationId ? validated.designationId.toUpperCase() : desig.designationId;
  desig.title = validated.title;
  desig.titleNormalized = titleNormalized;
  desig.grade = validated.grade.toUpperCase();
  desig.minBasicPay = validated.minBasicPay;
  desig.maxBasicPay = validated.maxBasicPay;

  await desig.save();
  const employeeCount = await Employee.countDocuments({ designation: desig._id });

  res.status(200).json({
    success: true,
    data: { ...desig.toObject(), employeeCount },
  });
}

export async function deleteDesignation(req: AuthRequest, res: Response): Promise<void> {
  const { id } = req.params;
  if (!isValidObjectId(id)) throw new AppError('Invalid designation ID.', 400);

  const desig = await Designation.findById(id);
  if (!desig) throw new AppError('Designation not found.', 404);

  const assignedCount = await Employee.countDocuments({ designation: desig._id });
  if (assignedCount > 0) {
    throw new AppError(
      `Cannot delete "${desig.title}" because ${assignedCount} employee${assignedCount > 1 ? 's hold' : ' holds'} this designation.`,
      409
    );
  }

  await desig.deleteOne();
  res.status(200).json({
    success: true,
    message: `Designation "${desig.title}" deleted.`,
  });
}
