
import { Router } from 'express';

import { authMiddleware } from '../middlewares/auth.js';
import { matchingWriteLimiter } from '../middlewares/matchingRateLimiter.js';
import { validateRequest } from '../errors/validation/validateRequest.js';
import { z } from 'zod';
import {
  objectIdParamsSchema,
  objectIdSchema,
  paginationQueryFields
} from '../errors/validation/requestSchemas.js';
import { StatutConflitMatching, TypeConflitMatching } from '../models/enums.js';

import {
  getConflicts,
  requestAdditionalInformation,
  respondToInformationRequest,
  relaunchConflict,
  resolveConflict
} from '../controllers/matchingConflictController.js';

const matchingConflictRouter = Router();

matchingConflictRouter.use(authMiddleware);

matchingConflictRouter.get(
  '/',
  validateRequest(z.object({
    ...paginationQueryFields(),
    type: z.nativeEnum(TypeConflitMatching).optional(),
    statut: z.nativeEnum(StatutConflitMatching).optional()
  }), 'query'),
  getConflicts
);

matchingConflictRouter.post(
  '/:id/request-info',
  validateRequest(objectIdParamsSchema('id'), 'params'),
  matchingWriteLimiter,
  validateRequest(z.object({
    destinataireId: objectIdSchema,
    question: z.string().trim().min(1).max(1000)
  })),
  requestAdditionalInformation
);

matchingConflictRouter.patch(
  '/:id/informations/:informationId/respond',
  validateRequest(objectIdParamsSchema('id', 'informationId'), 'params'),
  matchingWriteLimiter,
  validateRequest(z.object({
    reponse: z.string().trim().min(1).max(2000)
  })),
  respondToInformationRequest
);

matchingConflictRouter.post(
  '/:id/relaunch',
  validateRequest(objectIdParamsSchema('id'), 'params'),
  matchingWriteLimiter,
  validateRequest(z.object({
    motif: z.string().trim().max(500).optional()
  }).optional().transform((body) => body || {})),
  relaunchConflict
);

matchingConflictRouter.patch(
  '/:id/resolve',
  validateRequest(objectIdParamsSchema('id'), 'params'),
  matchingWriteLimiter,
  validateRequest(z.object({
    commentaire: z.string().trim().min(1).max(2000)
  })),
  resolveConflict
);

export default matchingConflictRouter;
