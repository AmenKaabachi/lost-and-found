// 1. Imports
import { Router } from 'express';
import { z } from 'zod';
import mongoose from 'mongoose';
import { authMiddleware } from '../../middlewares/auth.js';
import { validateSearch } from '../../errors/validation/validateSearch.js';
import {
  declarationsSearchLimiter,
  mapSearchLimiter,
  suggestionsLimiter,
  recentSearchLimiter,
  filtersSearchLimiter,
  savedSearchReadLimiter,
  savedSearchWriteLimiter,
  notificationsReadLimiter,
  notificationsWriteLimiter
} from '../../middlewares/rateLimiter.js';
import * as declarationSearchController from '../../controllers/search/declarationSearchController.js';
import { TypeDeclaration } from '../../models/enums.js';

// 2. Router Initialization
const router = Router();

// 3. Validation Schemas
const isoDateOnly = /^\d{4}-\d{2}-\d{2}$/;
const isValidDateValue = (value) => {
  const [year, month, day] = value.slice(0, 10).split('-').map(Number);
  const calendarDate = new Date(Date.UTC(year, month - 1, day));

  return calendarDate.getUTCFullYear() === year
    && calendarDate.getUTCMonth() === month - 1
    && calendarDate.getUTCDate() === day
    && !Number.isNaN(Date.parse(value));
};

const dateQuery = z.union([
  z.string().regex(isoDateOnly),
  z.string().datetime({ offset: true })
]).refine(isValidDateValue, {
  message: 'SEARCH_INVALID_ISO_DATE'
});

const latitudeQuery = z.string()
  .regex(/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/, 'SEARCH_INVALID_LATITUDE')
  .transform(Number)
  .pipe(z.number().finite().min(-90).max(90));

const longitudeQuery = z.string()
  .regex(/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/, 'SEARCH_INVALID_LONGITUDE')
  .transform(Number)
  .pipe(z.number().finite().min(-180).max(180));

const radiusQuery = z.string()
  .regex(/^(?:\d+(?:\.\d*)?|\.\d+)$/, 'SEARCH_INVALID_RADIUS')
  .transform(Number)
  .pipe(z.number().finite().positive().max(2000));

const declarationSearchQuerySchema = z.object({
  q: z.string().trim().min(1).max(100).optional(),
  type: z.enum(Object.values(TypeDeclaration)).optional(),
  categorie: z.string().refine((value) => mongoose.Types.ObjectId.isValid(value), {
    message: 'SEARCH_INVALID_CATEGORY_ID'
  }).optional(),
  couleur: z.string().trim().min(1).max(100).optional(),
  marque: z.string().trim().min(1).max(100).optional(),
  lieu: z.string().trim().min(1).max(100).optional(),
  zoneCampus: z.string().trim().min(1).max(100).optional(),
  dateDebut: dateQuery.optional(),
  dateFin: dateQuery.optional(),
  sort: z.enum(['date', 'pertinence', 'distance']).optional().default('date'),
  lat: latitudeQuery.optional(),
  lng: longitudeQuery.optional(),
  radius: radiusQuery.optional(),
  page: z.string().regex(/^\d+$/, 'SEARCH_PAGE_POSITIVE_INTEGER')
    .transform(Number)
    .pipe(z.number().int().positive().safe())
    .optional()
    .default('1')
    .transform((value) => typeof value === 'number' ? value : Number(value)),
  limit: z.string().regex(/^\d+$/, 'SEARCH_LIMIT_POSITIVE_INTEGER')
    .transform(Number)
    .pipe(z.number().int().positive().max(50).safe())
    .optional()
    .default('10')
    .transform((value) => typeof value === 'number' ? value : Number(value))
}).superRefine((query, context) => {
  if (query.dateDebut && query.dateFin && Date.parse(query.dateDebut) > Date.parse(query.dateFin)) {
    context.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['dateFin'],
      message: 'SEARCH_DATE_FIN_BEFORE_DATE_DEBUT'
    });
  }
  if (query.sort === 'distance') {
    if (query.lat === undefined) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['lat'],
        message: 'SEARCH_LAT_REQUIRED_FOR_DISTANCE'
      });
    }
    if (query.lng === undefined) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['lng'],
        message: 'SEARCH_LNG_REQUIRED_FOR_DISTANCE'
      });
    }
  }
  if (query.radius !== undefined) {
    if (query.lat === undefined) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['lat'],
        message: 'SEARCH_LAT_REQUIRED_FOR_RADIUS'
      });
    }
    if (query.lng === undefined) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['lng'],
        message: 'SEARCH_LNG_REQUIRED_FOR_RADIUS'
      });
    }
  }
});

const mapSearchQuerySchema = z.object({
  minLat: latitudeQuery,
  maxLat: latitudeQuery,
  minLng: longitudeQuery,
  maxLng: longitudeQuery,
  type: z.enum(Object.values(TypeDeclaration)).optional(),
  categorie: z.string().refine((value) => mongoose.Types.ObjectId.isValid(value), {
    message: 'SEARCH_INVALID_CATEGORY_ID'
  }).optional(),
  limit: z.string().regex(/^\d+$/, 'SEARCH_LIMIT_POSITIVE_INTEGER')
    .transform(Number)
    .pipe(z.number().int().positive().max(100).safe())
    .optional()
    .default('100')
}).superRefine((query, context) => {
  if (query.minLat >= query.maxLat) {
    context.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['maxLat'],
      message: 'SEARCH_MAX_LAT_GREATER'
    });
  }
  if (query.minLng >= query.maxLng) {
    context.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['maxLng'],
      message: 'SEARCH_MAX_LNG_GREATER'
    });
  }
});

const suggestionsQuerySchema = z.object({
  q: z.string().trim().min(2).max(100),
  limit: z.string().regex(/^\d+$/, 'SEARCH_LIMIT_POSITIVE_INTEGER')
    .transform(Number)
    .pipe(z.number().int().positive().max(10).safe())
    .optional()
    .default('10')
});

const recentQuerySchema = z.object({
  type: z.enum(Object.values(TypeDeclaration)).optional(),
  limit: z.string().regex(/^\d+$/, 'SEARCH_LIMIT_POSITIVE_INTEGER')
    .transform(Number)
    .pipe(z.number().int().positive().max(20).safe())
    .optional()
    .default('10')
});

const filtersQuerySchema = z.object({
  type: z.enum(Object.values(TypeDeclaration)).optional()
});

const savedSearchFiltersSchema = z.preprocess(
  (value) => (value && typeof value === 'object' && !Array.isArray(value)
    ? Object.fromEntries(
      Object.entries(value).map(([key, item]) => [key, typeof item === 'number' ? String(item) : item])
    )
    : value),
  declarationSearchQuerySchema
).transform(({ page, limit, ...filters }) => filters);

const createSavedSearchSchema = z.object({
  nom: z.string().trim().min(3).max(50),
  filtres: savedSearchFiltersSchema,
  alerteEmail: z.boolean().optional().default(false)
});

const savedSearchIdParamsSchema = z.object({
  id: z.string().regex(/^[0-9a-fA-F]{24}$/, 'SEARCH_INVALID_ID')
});

const notificationsQuerySchema = z.object({
  lue: z.enum(['true', 'false']).transform((value) => value === 'true').optional(),
  limit: z.string().regex(/^\d+$/, 'SEARCH_LIMIT_POSITIVE_INTEGER')
    .transform(Number)
    .pipe(z.number().int().positive().max(50).safe())
    .optional()
    .default('20')
});

const notificationIdParamsSchema = z.object({
  id: z.string().regex(/^[0-9a-fA-F]{24}$/, 'SEARCH_INVALID_ID')
});

// 4. Middleware
router.use(authMiddleware);

// 5. Route Definitions
router.get(
  '/declarations',
  declarationsSearchLimiter,
  validateSearch(declarationSearchQuerySchema, 'query'),
  declarationSearchController.searchDeclarations
);
router.get(
  '/map',
  mapSearchLimiter,
  validateSearch(mapSearchQuerySchema, 'query'),
  declarationSearchController.searchMap
);
router.get(
  '/suggestions',
  suggestionsLimiter,
  validateSearch(suggestionsQuerySchema, 'query'),
  declarationSearchController.getSuggestions
);
router.get(
  '/recent',
  recentSearchLimiter,
  validateSearch(recentQuerySchema, 'query'),
  declarationSearchController.getRecentDeclarations
);
router.get(
  '/filters',
  filtersSearchLimiter,
  validateSearch(filtersQuerySchema, 'query'),
  declarationSearchController.getSearchFilters
);
router.post(
  '/saved',
  savedSearchWriteLimiter,
  validateSearch(createSavedSearchSchema),
  declarationSearchController.createSavedSearch
);
router.get(
  '/saved',
  savedSearchReadLimiter,
  declarationSearchController.listSavedSearches
);
router.delete(
  '/saved/:id',
  savedSearchWriteLimiter,
  validateSearch(savedSearchIdParamsSchema, 'params'),
  declarationSearchController.deleteSavedSearch
);
router.get(
  '/notifications',
  notificationsReadLimiter,
  validateSearch(notificationsQuerySchema, 'query'),
  declarationSearchController.listNotifications
);
router.patch(
  '/notifications/read-all',
  notificationsWriteLimiter,
  declarationSearchController.markAllNotificationsRead
);
router.patch(
  '/notifications/:id/read',
  notificationsWriteLimiter,
  validateSearch(notificationIdParamsSchema, 'params'),
  declarationSearchController.markNotificationRead
);

// 6. Exports
export default router;
