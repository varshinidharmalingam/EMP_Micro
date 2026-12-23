import { Router } from 'express';
import { createDepartment, deleteDepartment, getDepartments, updateDepartment } from '../controllers/departmentController';
import { authenticate, authorize } from '../middleware/auth';
import { asyncHandler } from '../middleware/errorHandler';

const router = Router();

router.use(authenticate);
router.get('/', asyncHandler(getDepartments));
router.post('/', authorize('Admin'), asyncHandler(createDepartment));
router.put('/:id', authorize('Admin'), asyncHandler(updateDepartment));
router.delete('/:id', authorize('Admin'), asyncHandler(deleteDepartment));

export default router;
