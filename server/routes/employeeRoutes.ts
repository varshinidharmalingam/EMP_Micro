import { Router } from 'express';
import {
  createEmployee,
  deleteEmployee,
  getEmployeeProfile,
  getEmployees,
  updateEmployee,
} from '../controllers/employeeController';
import { authenticate, authorize } from '../middleware/auth';
import { asyncHandler } from '../middleware/errorHandler';

const router = Router();

router.use(authenticate);
router.get('/', asyncHandler(getEmployees));
router.get('/:id/profile', asyncHandler(getEmployeeProfile));
router.post('/', authorize('Admin'), asyncHandler(createEmployee));
router.put('/:id', authorize('Admin'), asyncHandler(updateEmployee));
router.delete('/:id', authorize('Admin'), asyncHandler(deleteEmployee));

export default router;
