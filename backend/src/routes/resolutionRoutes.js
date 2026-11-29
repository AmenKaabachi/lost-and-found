import { Router } from 'express';

import * as resolutionController from '../controllers/resolutionController.js';

import { authMiddleware } from '../middlewares/auth.js';
import { validateRequest } from '../errors/validation/validateRequest.js';
import { objectIdParamsSchema } from '../errors/validation/requestSchemas.js';

const router = Router();

router.use(authMiddleware);

// Consultation des résolutions accessibles à l'utilisateur.
router.get('/', resolutionController.getResolutions);
router.get(
  '/:id',
  validateRequest(objectIdParamsSchema('id'), 'params'),
  resolutionController.getResolutionById
);

export default router;