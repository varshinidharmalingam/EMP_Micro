import { Router } from 'express';
import { getAttendance, markAttendance, updateAttendance } from '../controllers/attendanceController';
import { authenticate, authorize } from '../middleware/auth';
import { asyncHandler } from '../middleware/errorHandler';

const router = Router();

router.use(authenticate);
router.get('/', asyncHandler(getAttendance));
router.post('/', authorize('Admin', 'Manager'), asyncHandler(markAttendance));
router.put('/:id', authorize('Admin', 'Manager'), asyncHandler(updateAttendance));

export default router;
