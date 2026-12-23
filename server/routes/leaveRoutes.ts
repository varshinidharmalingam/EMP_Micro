import { Router } from 'express';
import { applyLeave, deleteLeave, getLeaves, reviewLeave } from '../controllers/leaveController';
import { authenticate, authorize } from '../middleware/auth';
import { asyncHandler } from '../middleware/errorHandler';

const router = Router();

router.use(authenticate);
router.get('/', asyncHandler(getLeaves));
router.post('/', asyncHandler(applyLeave));
router.patch('/:id/review', authorize('Admin', 'Manager'), asyncHandler(reviewLeave));
router.delete('/:id', asyncHandler(deleteLeave));

export default router;
