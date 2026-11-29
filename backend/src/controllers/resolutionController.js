
import Resolution from '../models/Resolution.js';
import Declaration from '../models/Declaration.js';

import { AppError } from '../errors/core/AppError.js';
import { ERROR_CODES } from '../errors/core/errorCodes.js';
import { translations } from '../errors/localization/translation.js';
import { sendSuccess } from '../errors/core/responseHelpers.js';
import { asyncHandler } from '../errors/middleware/asyncHandler.js';

import { Role } from '../models/enums.js';

const isAdmin = (user) => (
  [Role.ADMIN, Role.SUPER_ADMIN].includes(user.role)
);

const getResolutionOrFail = async (resolutionId, locale) => {
  const resolution = await Resolution.findById(resolutionId);

  if (!resolution) {
    throw new AppError(
      404,
      ERROR_CODES.RESOURCE_NOT_FOUND,
      translations[locale].notFound('Résolution')
    );
  }

  return resolution;
};

const ensureResolutionAccess = async (resolution, user, locale) => {
  if (isAdmin(user)) return;

  const declarations = await Declaration.find({
    _id: {
      $in: [
        resolution.declarationPerdueId,
        resolution.declarationTrouveeId
      ]
    },
    isDeleted: false
  }).select('declarantId');

  const isParticipant = declarations.some(
    declaration => declaration.declarantId.toString() === user._id.toString()
  );

  if (!isParticipant) {
    throw new AppError(
      403,
      ERROR_CODES.FORBIDDEN,
      translations[locale].forbidden
    );
  }
};

/**
 * GET /api/resolutions
 *
 * Retourne les résolutions accessibles à l'utilisateur.
 * Un administrateur peut consulter toutes les résolutions.
 */
export const getResolutions = asyncHandler(async (req, res) => {
  let query = {};

  if (!isAdmin(req.user)) {
    const declarations = await Declaration.find({
      declarantId: req.user._id,
      isDeleted: false
    }).select('_id');

    const declarationIds = declarations.map(declaration => declaration._id);

    query = {
      $or: [
        { declarationPerdueId: { $in: declarationIds } },
        { declarationTrouveeId: { $in: declarationIds } }
      ]
    };
  }

  const resolutions = await Resolution.find(query)
    .sort({ createdAt: -1 })
    .populate('declarationPerdueId')
    .populate('declarationTrouveeId')
    .populate('proprietaireId', 'nom prenom email');

  sendSuccess(res, resolutions);
});

/**
 * GET /api/resolutions/:id
 *
 * Retourne une résolution à ses deux déclarants ou à un administrateur.
 */
export const getResolutionById = asyncHandler(async (req, res) => {
  const resolution = await getResolutionOrFail(req.params.id, req.locale);

  await ensureResolutionAccess(resolution, req.user, req.locale);

  await resolution.populate([
    { path: 'declarationPerdueId' },
    { path: 'declarationTrouveeId' },
    { path: 'proprietaireId', select: 'nom prenom email' }
  ]);

  sendSuccess(res, resolution);
});
