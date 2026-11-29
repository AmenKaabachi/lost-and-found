import { Router } from 'express';
import { z } from 'zod';

import * as matchingAdminController from '../controllers/matchingAdminController.js';
import { validateRequest } from '../errors/validation/validateRequest.js';
import {
  objectIdParamsSchema,
  paginationQueryFields
} from '../errors/validation/requestSchemas.js';
import { authMiddleware } from '../middlewares/auth.js';
import { matchingWriteLimiter } from '../middlewares/matchingRateLimiter.js';
import { roleMiddleware } from '../middlewares/role.js';
import {
  Role,
  StatutConflitMatching,
  StatutCorrespondance
} from '../models/enums.js';

const router = Router();
const adminOnly = roleMiddleware([Role.ADMIN, Role.SUPER_ADMIN]);

router.use(authMiddleware, adminOnly);

router.post(
  '/run',
  matchingWriteLimiter,
  matchingAdminController.queueAllActiveMatching
);
router.post(
  '/run/:declarationId',
  validateRequest(objectIdParamsSchema('declarationId'), 'params'),
  matchingWriteLimiter,
  matchingAdminController.queueDeclarationMatchingById
);
router.get(
  '/conflicts',
  validateRequest(z.object({
    ...paginationQueryFields(),
    statut: z.nativeEnum(StatutConflitMatching).optional()
  }), 'query'),
  matchingAdminController.getAdminConflicts
);
router.get(
  '/',
  validateRequest(z.object({
    ...paginationQueryFields(),
    statut: z.nativeEnum(StatutCorrespondance).optional(),
    archived: z.enum(['true', 'false']).optional()
  }), 'query'),
  matchingAdminController.getAdminMatches
);

export default router;
