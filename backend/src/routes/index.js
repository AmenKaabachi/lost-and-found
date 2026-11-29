import { Router } from 'express';

import authRoutes from './authRoutes.js';
import userRoutes from './userRoutes.js';
import matchRouter from './matchRoutes.js';
import declarationMatchRouter from './declarationMatchRoutes.js';
import matchingConflictRouter from './matchingConflictRoutes.js';
import resolutionRoutes from './resolutionRoutes.js';
import matchingAdminRoutes from './matchingAdminRoutes.js';
import declarationRoutes from './declarationRoutes.js';
import searchRoutes from './search/searchRoutes.js';
import adminRoutes from './adminRoutes.js';
import reportRoutes from './reportRoutes.js';
import notificationRoutes from './notificationRoutes.js';

const router = Router();

router.use('/auth', authRoutes);
router.use('/matches', matchRouter);
router.use('/admin/matches', matchingAdminRoutes);
router.use('/matching/conflicts', matchingConflictRouter);
router.use('/resolutions', resolutionRoutes);
router.use('/declarations', declarationMatchRouter);
router.use('/users', userRoutes);
router.use('/declarations', declarationRoutes);
router.use('/search', searchRoutes);
router.use('/admin', adminRoutes);
router.use('/declarations', reportRoutes);
router.use('/notifications', notificationRoutes);

export default router;
