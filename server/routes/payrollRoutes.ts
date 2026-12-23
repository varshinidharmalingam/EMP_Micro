import { Router } from 'express';
import { deletePayroll, generatePayroll, getPayrolls } from '../controllers/payrollController';
import { authenticate, authorize } from '../middleware/auth';
import { asyncHandler } from '../middleware/errorHandler';

const router = Router();

router.use(authenticate);
router.get('/', asyncHandler(getPayrolls));
router.post('/generate', authorize('Admin'), asyncHandler(generatePayroll));
router.delete('/:id', authorize('Admin'), asyncHandler(deletePayroll));

export default router;
