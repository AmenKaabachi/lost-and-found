import { Router } from "express";
import { z } from "zod";

import * as systemController from "../controllers/admin/systemController.js";
import * as reportController from "../controllers/admin/reportController.js";
import * as moderationController from "../controllers/admin/moderationController.js";
import * as statsController from "../controllers/admin/statsController.js";
import * as logController from "../controllers/admin/logController.js";
import * as adminNotificationController from "../controllers/admin/adminNotificationController.js";
import * as securityController from "../controllers/admin/securityController.js";
import * as statsAssistantController from "../controllers/admin/statsAssistantController.js";
import * as liveController from "../controllers/admin/liveController.js";
import rateLimit from "express-rate-limit";
import { demarrerSurveillance } from "../modules/admin/securityAlerts.js";

import { authMiddleware } from "../middlewares/auth.js";
import { roleMiddleware } from "../middlewares/role.js";
import { validateAdmin } from "../errors/validation/validateAdmin.js";

import { Role, StatutSignalement, TypeDeclaration } from "../models/enums.js";
import { MotifSignalement } from "../modules/admin/reportConstants.js";

const router = Router();

// Identifiant MongoDB (24 caractères hexadécimaux)
const objectId = z.string().regex(/^[0-9a-fA-F]{24}$/, "INVALID_ID");

// Toutes les routes /api/admin/* : il faut être connecté ET être ADMIN ou SUPER_ADMIN
router.use(authMiddleware);
router.use(roleMiddleware([Role.ADMIN, Role.SUPER_ADMIN]));

// Raccourci pour les routes réservées au SUPER_ADMIN
const superAdminOnly = roleMiddleware([Role.SUPER_ADMIN]);

// ─── Système (SUPER_ADMIN) ───────────────────────────────
router.get("/system/health", superAdminOnly, systemController.getSystemHealth);

// ─── Signalements (ADMIN / SUPER_ADMIN) ──────────────────
router.get(
  "/reports",
  validateAdmin(
    z.object({
      status: z.nativeEnum(StatutSignalement).optional(),
      type: z.nativeEnum(MotifSignalement).optional(),
      declarationId: objectId.optional(),
      page: z.coerce.number().int().min(1).default(1),
      limit: z.coerce.number().int().min(1).max(100).default(20),
    }),
    "query",
  ),
  reportController.listReports,
);

router.get("/reports/:id", reportController.getReportById);

router.patch(
  "/reports/:id",
  validateAdmin(
    z.object({
      // REJETE passe par /dismiss, donc ici seulement EN_EXAMEN ou TRAITE
      status: z.enum([StatutSignalement.EN_EXAMEN, StatutSignalement.TRAITE]),
      resolutionNotes: z.string().trim().max(2000).optional(),
    }),
  ),
  reportController.updateReport,
);

router.post(
  "/reports/:id/dismiss",
  validateAdmin(
    z.object({
      justification: z.string().trim().min(3).max(2000),
    }),
  ),
  reportController.dismissReport,
);

// ─── Modération des déclarations (ADMIN / SUPER_ADMIN) ───
router.get(
  "/declarations/flagged",
  validateAdmin(
    z.object({
      minReports: z.coerce.number().int().min(1).default(1),
      page: z.coerce.number().int().min(1).default(1),
      limit: z.coerce.number().int().min(1).max(100).default(20),
    }),
    "query",
  ),
  moderationController.getFlaggedDeclarations,
);

router.get(
  "/declarations/duplicates",
  validateAdmin(
    z.object({
      type: z.nativeEnum(TypeDeclaration).optional(),
      page: z.coerce.number().int().min(1).default(1),
      limit: z.coerce.number().int().min(1).max(100).default(20),
    }),
    "query",
  ),
  moderationController.getDuplicateDeclarations,
);

router.post(
  "/declarations/bulk-action",
  validateAdmin(
    z.object({
      action: z.enum(["delete", "hide"]),
      ids: z
        .array(objectId)
        .min(1)
        .max(100)
        .transform((ids) => [...new Set(ids)]),
      motif: z.string().trim().min(3).max(500).optional(),
    }),
  ),
  moderationController.bulkAction,
);

// ─── Statistiques et export (ADMIN / SUPER_ADMIN) ────────
const periodeSchema = {
  startDate: z.coerce.date().optional(),
  endDate: z.coerce.date().optional(),
};
const periodeValide = (q) =>
  !q.startDate || !q.endDate || q.startDate <= q.endDate;
const messagePeriode = { message: "INVALID_PERIOD", path: ["startDate"] };

router.get(
  "/stats/overview",
  validateAdmin(
    z.object(periodeSchema).refine(periodeValide, messagePeriode),
    "query",
  ),
  statsController.getOverview,
);

router.get(
  "/stats/categories",
  validateAdmin(
    z.object(periodeSchema).refine(periodeValide, messagePeriode),
    "query",
  ),
  statsController.getCategories,
);

router.get(
  "/stats/evolution",
  validateAdmin(
    z
      .object({
        ...periodeSchema,
        interval: z.enum(["daily", "monthly"]).default("daily"),
      })
      .refine(periodeValide, messagePeriode),
    "query",
  ),
  statsController.getEvolution,
);

router.get(
  "/export/stats",
  validateAdmin(
    z
      .object({
        ...periodeSchema,
        format: z.enum(["csv", "pdf"]).default("csv"),
        interval: z.enum(["daily", "monthly"]).default("monthly"),
      })
      .refine(periodeValide, messagePeriode),
    "query",
  ),
  statsController.exportStats,
);
// ─── Journal d'audit (SUPER_ADMIN) ───────────────────────
router.get(
  "/logs",
  superAdminOnly,
  validateAdmin(
    z.object({
      adminId: objectId.optional(),
      action: z.string().trim().optional(),
      typeEntite: z.string().trim().optional(),
      startDate: z.coerce.date().optional(),
      endDate: z.coerce.date().optional(),
      page: z.coerce.number().int().min(1).default(1),
      limit: z.coerce.number().int().min(1).max(100).default(20),
    }),
    "query",
  ),
  logController.getLogs,
);

router.delete(
  "/logs",
  superAdminOnly,
  validateAdmin(
    z.object({
      olderThanDays: z.coerce.number().int().min(30).max(3650),
    }),
    "query",
  ),
  logController.purgeLogs,
);

// ─── Notifications ───────────────────────────────────────
router.get(
  "/notifications",
  validateAdmin(
    z.object({
      targetAudience: z
        .enum(["users", "admins", "all", "user", "system"])
        .optional(),
      type: z.string().trim().optional(),
      archived: z.enum(["true", "false"]).optional(),
      page: z.coerce.number().int().min(1).default(1),
      limit: z.coerce.number().int().min(1).max(100).default(20),
    }),
    "query",
  ),
  adminNotificationController.listNotifications,
);

router.post(
  "/notifications/send",
  superAdminOnly,
  validateAdmin(
    z
      .object({
        targetAudience: z.enum(["users", "admins", "all", "user"]),
        recipientId: objectId.optional(),
        title: z.string().trim().min(3).max(150),
        message: z.string().trim().min(3).max(2000),
        type: z.string().trim().min(2).max(50).default("ANNONCE"),
      })
      .refine((b) => b.targetAudience !== "user" || b.recipientId, {
        message: "RECIPIENT_REQUIRED",
        path: ["recipientId"],
      }),
  ),
  adminNotificationController.sendNotification,
);

router.patch(
  "/notifications/:id/archive",
  superAdminOnly,
  adminNotificationController.archiveNotification,
);

// ─── Assistant statistiques en langage naturel (ADMIN / SUPER_ADMIN) ───
// Limite : 20 questions / 10 minutes par admin (appels IA coûteux, anti-abus)
const askLimiter = rateLimit({
  windowMs: 10 * 60 * 1000,
  max: 20,
  keyGenerator: (req) => String(req.user._id),
  standardHeaders: true,
  legacyHeaders: false,
  handler: (req, res) =>
    res.status(429).json({
      success: false,
      error: {
        code: "TOO_MANY_REQUESTS",
        message:
          req.locale === "fr" ? "Trop de questions, réessayez dans 10 minutes"
          : req.locale === "ar" ? "أسئلة كثيرة جداً، حاول بعد 10 دقائق"
          : "Too many questions, try again in 10 minutes",
        details: null,
      },
    }),
});

router.post(
  "/stats/ask",
  askLimiter,
  validateAdmin(z.object({ question: z.string().trim().min(3).max(300) })),
  statsAssistantController.ask,
);

// ─── Tableau de bord en temps réel (ADMIN / SUPER_ADMIN) ───
// Server-Sent Events : la connexion reste ouverte, les événements arrivent en direct
router.get("/live", liveController.live);

// ─── Sécurité : alertes automatiques (ADMIN / SUPER_ADMIN) ───
// Réglages optionnels de la détection (valeurs par défaut dans securityAlerts.js)
const reglagesSecurite = z.object({
  heures: z.coerce.number().int().min(1).max(168).optional(),
  fenetreMinutes: z.coerce.number().int().min(1).max(120).optional(),
  seuilRafale: z.coerce.number().int().min(2).max(50).optional(),
  seuilComptes: z.coerce.number().int().min(2).max(100).optional(),
  seuilSignaleur: z.coerce.number().int().min(2).max(100).optional(),
  seuilRejets: z.coerce.number().int().min(1).max(100).optional(),
});

router.get(
  "/security/alerts",
  validateAdmin(reglagesSecurite, "query"),
  securityController.getAlerts,
);

router.post(
  "/security/scan",
  validateAdmin(reglagesSecurite.default({})),
  securityController.scan,
);

// Analyse automatique toutes les 15 minutes, même si aucun admin n'est connecté
demarrerSurveillance();

export default router;
