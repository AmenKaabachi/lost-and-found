// « Mes notifications » : l'utilisateur connecté voit et lit SES notifications (binôme 4).
// Toutes les notifications créées par la plateforme (signalements, modération,
// annonces admin, matching du binôme 3...) arrivent ici.
import mongoose from "mongoose";

import Notification from "../models/Notification.js";

import { AppError } from "../errors/core/AppError.js";
import { ERROR_CODES } from "../errors/core/errorCodes.js";
import { sendSuccess } from "../errors/core/responseHelpers.js";
import { asyncHandler } from "../errors/middleware/asyncHandler.js";
import { userNotificationMessages } from "../errors/localization/userNotificationTranslations.js";

// Une notification archivée par un admin n'est plus montrée à l'utilisateur
const mesNotifications = (userId) => ({
  destinataireId: userId,
  archivedAt: null,
});

// ─── GET /api/notifications/me ───────────────────────────
// Query : lue (true | false), page, limit
export const getMyNotifications = asyncHandler(async (req, res) => {
  const m = userNotificationMessages(req);
  const { lue, page, limit } = req.query;

  const filter = mesNotifications(req.user._id);
  if (lue === "true") filter.lue = true;
  if (lue === "false") filter.lue = false;

  const [notifications, total, nonLues] = await Promise.all([
    Notification.find(filter)
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .select("type titre contenu referenceId referenceType lue createdAt"),
    Notification.countDocuments(filter),
    Notification.countDocuments({
      ...mesNotifications(req.user._id),
      lue: false,
    }),
  ]);

  sendSuccess(
    res,
    {
      notifications,
      nonLues,
      total,
      page,
      limit,
      pages: Math.ceil(total / limit),
    },
    m.myNotificationsFetched,
  );
});

// ─── PATCH /api/notifications/:id/read ───────────────────
export const markAsRead = asyncHandler(async (req, res) => {
  const m = userNotificationMessages(req);
  if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
    throw new AppError(400, ERROR_CODES.VALIDATION_ERROR, m.invalidId);
  }

  // On cherche la notification ET son destinataire : la notification de quelqu'un
  // d'autre répond 404 (on ne dit pas qu'elle existe)
  const notification = await Notification.findOneAndUpdate(
    { _id: req.params.id, ...mesNotifications(req.user._id) },
    { $set: { lue: true } },
    { new: true },
  ).select("type titre contenu referenceId referenceType lue createdAt");

  if (!notification) {
    throw new AppError(
      404,
      ERROR_CODES.RESOURCE_NOT_FOUND,
      m.notificationNotFound,
    );
  }

  sendSuccess(res, notification, m.markedRead);
});

// ─── PATCH /api/notifications/me/read-all ────────────────
export const markAllAsRead = asyncHandler(async (req, res) => {
  const m = userNotificationMessages(req);
  const { modifiedCount } = await Notification.updateMany(
    { ...mesNotifications(req.user._id), lue: false },
    { $set: { lue: true } },
  );
  sendSuccess(res, { marquees: modifiedCount }, m.allMarkedRead(modifiedCount));
});
