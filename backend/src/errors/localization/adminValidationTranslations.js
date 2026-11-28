// Messages de validation (zod) du module Administration (binôme 4) en en / fr / ar.
// Dans adminRoutes.js, on écrit un CODE (ex. 'INVALID_ID') au lieu d'une phrase,
// et validateAdmin.js le remplace par la phrase dans la langue de la requête.
export const adminValidationTranslations = {
  en: {
    INVALID_ID: "Invalid ID format",
    INVALID_PERIOD: "startDate must be before endDate",
    RECIPIENT_REQUIRED: "recipientId is required when targetAudience = user",
  },
  fr: {
    INVALID_ID: "Format d'identifiant invalide",
    INVALID_PERIOD: "startDate doit être avant endDate",
    RECIPIENT_REQUIRED:
      "recipientId est obligatoire quand targetAudience = user",
  },
  ar: {
    INVALID_ID: "صيغة المعرف غير صالحة",
    INVALID_PERIOD: "يجب أن يكون startDate قبل endDate",
    RECIPIENT_REQUIRED: "recipientId إلزامي عندما تكون targetAudience = user",
  },
};

export const adminValidationMessages = (req) =>
  adminValidationTranslations[req.locale] || adminValidationTranslations.en;
