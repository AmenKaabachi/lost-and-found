import { Router } from "express";
import { z } from "zod";

import * as userNotificationController from "../controllers/userNotificationController.js";
import { authMiddleware } from "../middlewares/auth.js";
import { validateRequest } from "../errors/validation/validateRequest.js";

const router = Router();

// Toutes ces routes : utilisateur connecté (n'importe quel rôle), ses propres notifications
router.use(authMiddleware);

router.get(
  "/me",
  validateRequest(
    z.object({
      lue: z.enum(["true", "false"]).optional(),
      page: z.coerce.number().int().min(1).default(1),
      limit: z.coerce.number().int().min(1).max(100).default(20),
    }),
    "query",
  ),
  userNotificationController.getMyNotifications,
);

// Placée AVANT '/:id/read' pour que « me » ne soit pas pris pour un id
router.patch("/me/read-all", userNotificationController.markAllAsRead);

router.patch("/:id/read", userNotificationController.markAsRead);

export default router;
