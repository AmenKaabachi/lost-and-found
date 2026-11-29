
import { Router } from 'express';
import { z } from 'zod';

import * as matchController from '../controllers/matchController.js';
import { authMiddleware } from '../middlewares/auth.js';
import { validateRequest } from '../errors/validation/validateRequest.js';
import { objectIdParamsSchema } from '../errors/validation/requestSchemas.js';
import { StatutCorrespondance } from '../models/enums.js';

const declarationMatchRouter = Router();

declarationMatchRouter.use(authMiddleware);

// GET /api/declarations/:id/matches
declarationMatchRouter.get(
  '/:id/matches',
  validateRequest(objectIdParamsSchema('id'), 'params'),
  validateRequest(z.object({
    statut: z.nativeEnum(StatutCorrespondance).optional()
  }), 'query'),
  matchController.getDeclarationMatches
);

export default declarationMatchRouter;
