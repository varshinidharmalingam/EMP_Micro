import { Router } from 'express';
import { changePassword, getMe, listUsers, login, logout, registerUser } from '../controllers/authController';
import { authenticate, authorize, loginRateLimiter } from '../middleware/auth';
import { asyncHandler } from '../middleware/errorHandler';

const router = Router();

router.post('/login', loginRateLimiter, asyncHandler(login));
router.post('/logout', asyncHandler(logout));
router.get('/me', authenticate, asyncHandler(getMe));
router.post('/change-password', authenticate, asyncHandler(changePassword));
router.post('/register', authenticate, authorize('Admin'), asyncHandler(registerUser));
router.get('/users', authenticate, authorize('Admin'), asyncHandler(listUsers));

export default router;
