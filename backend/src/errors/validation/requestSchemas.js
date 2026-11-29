import { z } from 'zod';

export const objectIdSchema = z.string().regex(/^[a-f\d]{24}$/i, 'Identifiant invalide');

export const objectIdParamsSchema = (...names) => z.object(
  Object.fromEntries(names.map((name) => [name, objectIdSchema]))
);

export const positiveIntegerQuery = (
  defaultValue,
  maximum = Number.MAX_SAFE_INTEGER
) => z.string()
  .regex(/^\d+$/, 'La valeur doit être un entier positif')
  .transform(Number)
  .pipe(z.number().int().positive().max(maximum).safe())
  .optional()
  .default(String(defaultValue))
  .transform((value) => typeof value === 'number' ? value : Number(value));

export const paginationQueryFields = (maximumLimit = 100, defaultLimit = 20) => ({
  page: positiveIntegerQuery(1),
  limit: positiveIntegerQuery(defaultLimit, maximumLimit)
});

export const boundedNumberQuery = (minimum, maximum) => z.string()
  .trim()
  .min(1)
  .refine((value) => Number.isFinite(Number(value)), 'La valeur doit être numérique')
  .transform(Number)
  .pipe(z.number().finite().min(minimum).max(maximum))
  .optional();
