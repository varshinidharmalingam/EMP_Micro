import { Router } from 'express';
import { createSalary, getSalaries, updateSalary } from '../controllers/salaryController';
import { authenticate, authorize } from '../middleware/auth';
import { asyncHandler } from '../middleware/errorHandler';

const router = Router();

router.use(authenticate);
router.get('/', asyncHandler(getSalaries));
router.post('/', authorize('Admin'), asyncHandler(createSalary));
router.put('/:id', authorize('Admin'), asyncHandler(updateSalary));

export default router;
