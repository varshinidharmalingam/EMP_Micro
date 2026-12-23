import { Router } from 'express';
import { createDesignation, deleteDesignation, getDesignations, updateDesignation } from '../controllers/designationController';
import { authenticate, authorize } from '../middleware/auth';
import { asyncHandler } from '../middleware/errorHandler';

const router = Router();

router.use(authenticate);
router.get('/', asyncHandler(getDesignations));
router.post('/', authorize('Admin'), asyncHandler(createDesignation));
router.put('/:id', authorize('Admin'), asyncHandler(updateDesignation));
router.delete('/:id', authorize('Admin'), asyncHandler(deleteDesignation));

export default router;
