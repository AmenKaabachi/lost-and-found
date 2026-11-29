import { Router } from 'express';
import { z } from 'zod';
import * as declarationController from '../controllers/declarationController.js';
import { authMiddleware } from '../middlewares/auth.js';
import { roleMiddleware } from '../middlewares/role.js';
import { ownerOrAdmin } from '../middlewares/ownerOrAdmin.js';
import { checkStatusTransition } from '../middlewares/checkStatusTransition.js';
import { validateRequest } from '../errors/validation/validateRequest.js';
import { aiModeration } from '../middlewares/aiModeration.js';
import { Role, TypeDeclaration, StatutDeclaration } from '../models/enums.js';
import {
  objectIdParamsSchema,
  paginationQueryFields
} from '../errors/validation/requestSchemas.js';

const router = Router();

// Les déclarations sont envoyées en JSON ou en urlencoded (plus de multipart / photos) :
// contactVisible accepte donc aussi un booléen JSON en plus de la chaîne.
const booleen = z.union([z.enum(['true', 'false']), z.boolean()]);
const dateValue = z.string()
  .trim()
  .min(1)
  .refine((value) => Number.isFinite(Date.parse(value)), 'Date invalide')
  .transform((value) => new Date(value));
const decimalNumber = /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/;
const coordinate = (minimum, maximum) => z.string()
  .trim()
  .refine((value) => value === '' || (
    decimalNumber.test(value) &&
    Number.isFinite(Number(value)) &&
    Number(value) >= minimum &&
    Number(value) <= maximum
  ), 'Coordonnée invalide')
  .optional();
const declarationIdParamsSchema = objectIdParamsSchema('id');
const moderationQuerySchema = z.object({
  ...paginationQueryFields(),
  type: z.nativeEnum(TypeDeclaration).optional(),
  source: z.enum(['TEXTE', 'IMAGE']).optional(),
  dateDebut: z.string().refine((value) => Number.isFinite(Date.parse(value)), 'Date invalide').optional(),
  dateFin: z.string().refine((value) => Number.isFinite(Date.parse(value)), 'Date invalide').optional(),
  sort: z.enum(['asc', 'desc']).optional()
}).superRefine((query, context) => {
  if (
    query.dateDebut &&
    query.dateFin &&
    Date.parse(query.dateDebut) > Date.parse(query.dateFin)
  ) {
    context.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['dateFin'],
      message: 'dateFin doit être postérieure ou égale à dateDebut'
    });
  }
});
router.use(authMiddleware);

// ── Moderation : DOIT être avant /:id ────────
router.get(
  '/moderation',
  roleMiddleware([Role.ADMIN, Role.SUPER_ADMIN]),
  validateRequest(moderationQuerySchema, 'query'),
  declarationController.getModerationQueue
);

// ── Création ─────────────────────────────────
router.post('/', validateRequest(z.object({
  type: z.enum([TypeDeclaration.PERDU, TypeDeclaration.TROUVE]),
  titre: z.string().min(3),
  description: z.string().min(10),
  categorie: z.string().trim().min(1),
  dateEvenement: dateValue,
  zoneCampus: z.string().optional(),
  lieuNom: z.string().optional(),
  latitude: coordinate(-90, 90),
  longitude: coordinate(-180, 180),
  couleur: z.string().optional(),
  marque: z.string().optional(),
  contactVisible: booleen.optional()
})), aiModeration, declarationController.createDeclaration);

// ── Validation / Refus (Admin) ───────────────
router.patch(
  '/:id/validate',
  validateRequest(declarationIdParamsSchema, 'params'),
  roleMiddleware([Role.ADMIN, Role.SUPER_ADMIN]),
  ownerOrAdmin,
  declarationController.validateDeclaration
);
router.patch(
  '/:id/reject',
  validateRequest(declarationIdParamsSchema, 'params'),
  roleMiddleware([Role.ADMIN, Role.SUPER_ADMIN]),
  ownerOrAdmin,
  validateRequest(z.object({
    motif: z.string().trim().min(3)
  })),
  declarationController.rejectDeclaration
);

// ── Changement de statut ─────────────────────
router.patch(
  '/:id/status',
  validateRequest(declarationIdParamsSchema, 'params'),
  ownerOrAdmin,
  validateRequest(z.object({
    statut: z.enum([
      StatutDeclaration.ACTIVE,
      StatutDeclaration.ANNULEE,
      StatutDeclaration.RESTITUEE,
      StatutDeclaration.MASQUEE
    ]),
    motif: z.string().optional()
  }).refine(d => d.statut !== StatutDeclaration.MASQUEE || d.motif, {
    message: 'Motif obligatoire pour MASQUEE'
  })),
  checkStatusTransition,
  declarationController.updateDeclarationStatus
);

// ── Historique ───────────────────────────────
router.get(
  '/:id/history',
  validateRequest(declarationIdParamsSchema, 'params'),
  ownerOrAdmin,
  declarationController.getDeclarationHistory
);

// ── CRUD ─────────────────────────────────────
router.get(
  '/:id',
  validateRequest(declarationIdParamsSchema, 'params'),
  declarationController.getDeclarationById
);
router.put('/:id', validateRequest(declarationIdParamsSchema, 'params'), ownerOrAdmin, validateRequest(z.object({
  titre: z.string().min(3).optional(),
  description: z.string().min(10).optional(),
  categorie: z.string().trim().min(1).optional(),
  dateEvenement: dateValue.optional(),
  zoneCampus: z.string().optional(),
  lieuNom: z.string().optional(),
  latitude: coordinate(-90, 90),
  longitude: coordinate(-180, 180),
  couleur: z.string().optional(),
  marque: z.string().optional(),
  contactVisible: booleen.optional()
}).refine((body) => Object.keys(body).length > 0, {
  message: 'Au moins un champ est obligatoire'
})), aiModeration, declarationController.updateDeclaration);
router.delete(
  '/:id',
  validateRequest(declarationIdParamsSchema, 'params'),
  ownerOrAdmin,
  declarationController.deleteDeclaration
);

export default router;
