// 1. Imports
import { sendSuccess } from '../../errors/core/responseHelpers.js';
import { asyncHandler } from '../../errors/middleware/asyncHandler.js';
import { translations } from '../../errors/localization/translation.js';
import { AppError } from '../../errors/core/AppError.js';
import { ERROR_CODES } from '../../errors/core/errorCodes.js';
import {
  searchDeclarations as searchDeclarationsService,
  searchDeclarationsOnMap as searchDeclarationsOnMapService,
  searchSuggestions as searchSuggestionsService,
  getRecentDeclarations as getRecentDeclarationsService,
  getSearchFilters as getSearchFiltersService,
  createSavedSearch as createSavedSearchService,
  listSavedSearches as listSavedSearchesService,
  deleteSavedSearch as deleteSavedSearchService,
  listSearchNotifications as listSearchNotificationsService,
  markNotificationAsRead as markNotificationAsReadService,
  markAllNotificationsAsRead as markAllNotificationsAsReadService,
  findDuplicateSavedSearch as findDuplicateSavedSearchService
} from '../../services/search/declarationSearchService.js';
// 2. Controller Functions
export const searchDeclarations = asyncHandler(async (req, res) => {
  const m = translations[req.locale] || translations.en;
  const { declarations, pagination } = await searchDeclarationsService(req.query);

  sendSuccess(res, declarations, m.operationCompleted, 200, { pagination });
});

export const searchMap = asyncHandler(async (req, res) => {
  const m = translations[req.locale] || translations.en;
  const declarations = await searchDeclarationsOnMapService(req.query);

  sendSuccess(res, declarations, m.operationCompleted);
});


export const getSuggestions = asyncHandler(async (req, res) => {
  const m = translations[req.locale] || translations.en;
  const suggestions = await searchSuggestionsService(req.query);

  sendSuccess(res, suggestions, m.operationCompleted);
});


export const getRecentDeclarations = asyncHandler(async (req, res) => {
  const m = translations[req.locale] || translations.en;
  const declarations = await getRecentDeclarationsService(req.query);

  sendSuccess(res, declarations, m.operationCompleted);
});

export const getSearchFilters = asyncHandler(async (req, res) => {
  const m = translations[req.locale] || translations.en;
  const filters = await getSearchFiltersService(req.query);

  sendSuccess(res, filters, m.operationCompleted);
});


export const createSavedSearch = asyncHandler(async (req, res) => {
  const m = translations[req.locale] || translations.en;
  const { nom, filtres, alerteEmail } = req.body;

  if (alerteEmail && req.user.notificationsEmail === false) {
    throw new AppError(400, ERROR_CODES.VALIDATION_ERROR, m.validationError, {
    alerteEmail: [m.alertEmailDisabled]
    });
  }

  const duplicate = await findDuplicateSavedSearchService({ userId: req.user._id, filtres });

  if (duplicate) {
    throw new AppError(409, ERROR_CODES.CONFLICT, m.savedSearchConflict);
  }
  
  const savedSearch = await createSavedSearchService({
    userId: req.user._id,
    nom,
    filtres,
    alerteEmail
  });

  sendSuccess(res, savedSearch, m.operationCompleted, 201);
});

export const listSavedSearches = asyncHandler(async (req, res) => {
  const m = translations[req.locale] || translations.en;
  const savedSearches = await listSavedSearchesService(req.user._id);

  sendSuccess(res, savedSearches, m.operationCompleted);
});

export const deleteSavedSearch = asyncHandler(async (req, res) => {
  const m = translations[req.locale] || translations.en;
  const deleted = await deleteSavedSearchService({
    userId: req.user._id,
    id: req.params.id
  });

  if (!deleted) {
    throw new AppError(404, ERROR_CODES.RESOURCE_NOT_FOUND, m.notFound(m.savedSearch));
  }

  sendSuccess(res, { _id: req.params.id }, m.operationCompleted);
});


export const listNotifications = asyncHandler(async (req, res) => {
  const m = translations[req.locale] || translations.en;
  const { lue, limit } = req.query;
  const { notifications, unreadCount } = await listSearchNotificationsService({
    userId: req.user._id,
    lue,
    limit,
    messages: m
  });

  sendSuccess(res, notifications, m.operationCompleted, 200, { unreadCount });
});

export const markNotificationRead = asyncHandler(async (req, res) => {
  const m = translations[req.locale] || translations.en;
  const notification = await markNotificationAsReadService({
    userId: req.user._id,
    id: req.params.id
  });

  if (!notification) {
    throw new AppError(404, ERROR_CODES.RESOURCE_NOT_FOUND, m.notFound(m.notification));
  }

  sendSuccess(res, notification, m.operationCompleted);
});

export const markAllNotificationsRead = asyncHandler(async (req, res) => {
  const m = translations[req.locale] || translations.en;
  const modifiedCount = await markAllNotificationsAsReadService(req.user._id);

  sendSuccess(res, { modifiedCount }, m.operationCompleted);
});