// Messages de validation (zod) du module Recherche (binôme 2) en en / fr / ar.
// Dans searchRoutes.js, on écrit un CODE (ex. 'SEARCH_INVALID_LATITUDE') au lieu d'une phrase,
// et validateSearch.js le remplace par la phrase dans la langue de la requête (en par défaut).
// Les textes français sont exactement ceux qui étaient écrits avant dans searchRoutes.js.
export const searchValidationTranslations = {
  en: {
    SEARCH_INVALID_ISO_DATE: 'Invalid ISO date',
    SEARCH_INVALID_LATITUDE: 'Invalid latitude',
    SEARCH_INVALID_LONGITUDE: 'Invalid longitude',
    SEARCH_INVALID_RADIUS: 'Invalid radius',
    SEARCH_INVALID_CATEGORY_ID: 'Invalid category ID',
    SEARCH_INVALID_ID: 'Invalid ID',
    SEARCH_PAGE_POSITIVE_INTEGER: 'page must be a positive integer',
    SEARCH_LIMIT_POSITIVE_INTEGER: 'limit must be a positive integer',
    SEARCH_DATE_FIN_BEFORE_DATE_DEBUT: 'dateFin must be on or after dateDebut',
    SEARCH_LAT_REQUIRED_FOR_DISTANCE: 'lat is required for distance sorting',
    SEARCH_LNG_REQUIRED_FOR_DISTANCE: 'lng is required for distance sorting',
    SEARCH_LAT_REQUIRED_FOR_RADIUS: 'lat is required for the radius filter',
    SEARCH_LNG_REQUIRED_FOR_RADIUS: 'lng is required for the radius filter',
    SEARCH_MAX_LAT_GREATER: 'maxLat must be greater than minLat',
    SEARCH_MAX_LNG_GREATER: 'maxLng must be greater than minLng'
  },
  fr: {
    SEARCH_INVALID_ISO_DATE: 'Date ISO invalide',
    SEARCH_INVALID_LATITUDE: 'Latitude invalide',
    SEARCH_INVALID_LONGITUDE: 'Longitude invalide',
    SEARCH_INVALID_RADIUS: 'Radius invalide',
    SEARCH_INVALID_CATEGORY_ID: 'Identifiant de catégorie invalide',
    SEARCH_INVALID_ID: 'Identifiant invalide',
    SEARCH_PAGE_POSITIVE_INTEGER: 'page doit être un entier positif',
    SEARCH_LIMIT_POSITIVE_INTEGER: 'limit doit être un entier positif',
    SEARCH_DATE_FIN_BEFORE_DATE_DEBUT: 'dateFin doit être postérieure ou égale à dateDebut',
    SEARCH_LAT_REQUIRED_FOR_DISTANCE: 'lat est obligatoire pour le tri par distance',
    SEARCH_LNG_REQUIRED_FOR_DISTANCE: 'lng est obligatoire pour le tri par distance',
    SEARCH_LAT_REQUIRED_FOR_RADIUS: 'lat est obligatoire pour le filtre radius',
    SEARCH_LNG_REQUIRED_FOR_RADIUS: 'lng est obligatoire pour le filtre radius',
    SEARCH_MAX_LAT_GREATER: 'maxLat doit être supérieur à minLat',
    SEARCH_MAX_LNG_GREATER: 'maxLng doit être supérieur à minLng'
  },
  ar: {
    SEARCH_INVALID_ISO_DATE: 'تاريخ ISO غير صالح',
    SEARCH_INVALID_LATITUDE: 'خط العرض غير صالح',
    SEARCH_INVALID_LONGITUDE: 'خط الطول غير صالح',
    SEARCH_INVALID_RADIUS: 'نصف القطر غير صالح',
    SEARCH_INVALID_CATEGORY_ID: 'معرف الفئة غير صالح',
    SEARCH_INVALID_ID: 'المعرف غير صالح',
    SEARCH_PAGE_POSITIVE_INTEGER: 'يجب أن يكون page عددًا صحيحًا موجبًا',
    SEARCH_LIMIT_POSITIVE_INTEGER: 'يجب أن يكون limit عددًا صحيحًا موجبًا',
    SEARCH_DATE_FIN_BEFORE_DATE_DEBUT: 'يجب أن يكون dateFin مساويًا لـ dateDebut أو بعده',
    SEARCH_LAT_REQUIRED_FOR_DISTANCE: 'lat مطلوب للترتيب حسب المسافة',
    SEARCH_LNG_REQUIRED_FOR_DISTANCE: 'lng مطلوب للترتيب حسب المسافة',
    SEARCH_LAT_REQUIRED_FOR_RADIUS: 'lat مطلوب لفلتر نصف القطر',
    SEARCH_LNG_REQUIRED_FOR_RADIUS: 'lng مطلوب لفلتر نصف القطر',
    SEARCH_MAX_LAT_GREATER: 'يجب أن يكون maxLat أكبر من minLat',
    SEARCH_MAX_LNG_GREATER: 'يجب أن يكون maxLng أكبر من minLng'
  }
};

export const searchValidationMessages = (req) =>
  searchValidationTranslations[req.locale] || searchValidationTranslations.en;
