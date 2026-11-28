import { Router } from "express";
import rateLimit from "express-rate-limit";
import { z } from "zod";

import * as reportController from "../controllers/admin/reportController.js";

import { authMiddleware } from "../middlewares/auth.js";
import { validateRequest } from "../errors/validation/validateRequest.js";

import { MotifSignalement } from "../modules/admin/reportConstants.js";
import { adminMessages } from "../errors/localization/adminTranslations.js";

// Anti-spam : 10 signalements maximum par utilisateur et par heure
const reportLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  max: 10,
  keyGenerator: (req) => String(req.user._id),
  handler: (req, res) =>
    res.status(429).json({
      success: false,
      error: {
        code: "TOO_MANY_REQUESTS",
        message: adminMessages(req).tooManyReports,
        details: null,
      },
    }),
  standardHeaders: true,
  legacyHeaders: false,
});

const router = Router();

// POST /api/declarations/:id/report : n'importe quel utilisateur connecté
router.post(
  "/:id/report",
  authMiddleware,
  reportLimiter,
  validateRequest(
    z.object({
      reason: z.nativeEnum(MotifSignalement),
      description: z.string().trim().max(1000).optional(),
    }),
  ),
  reportController.createReport,
);

export default router;
