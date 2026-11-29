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

export default router;