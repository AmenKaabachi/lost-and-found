import { Router } from 'express';
import authRoutes from './authRoutes.js';
import userRoutes from './userRoutes.js';
import declarationRoutes from './declarationRoutes.js';
import searchRoutes from './search/searchRoutes.js';

const router = Router();

router.use('/auth', authRoutes);
router.use('/users', userRoutes);
router.use('/declarations', declarationRoutes);
router.use('/search', searchRoutes);

export default router;
