import mongoose from "mongoose";

import Notification from "../../models/Notification.js";
import Utilisateur from "../../models/Utilisateur.js";
import JournalAudit from "../../models/JournalAudit.js";

import { AppError } from "../../errors/core/AppError.js";
import { ERROR_CODES } from "../../errors/core/errorCodes.js";
import { sendSuccess } from "../../errors/core/responseHelpers.js";
import { asyncHandler } from "../../errors/middleware/asyncHandler.js";
import { superAdminMessages } from "../../errors/localization/superAdminTranslations.js";

import { Role, StatutUtilisateur } from "../../models/enums.js";

// Valeur de referenceType pour les notifications envoyées par un admin
const ENVOI_ADMIN = "ENVOI_ADMIN";

// 'users' → 'USERS' (valeur enregistrée dans le champ audience)
const toAudience = (targetAudience) => targetAudience.toUpperCase();

// ─── GET /api/admin/notifications (ADMIN) ────────────────
// Historique de toutes les notifications de la plateforme.
// Query : targetAudience (users|admins|all|user|system), type, archived, page, limit
//   system = notifications automatiques (créées par le code, ex. matching)
export const listNotifications = asyncHandler(async (req, res) => {
  const m = superAdminMessages(req);
  const { targetAudience, type, archived, page, limit } = req.query;

  const filter = {};
  if (targetAudience === "system") filter.audience = null;
  else if (targetAudience) filter.audience = toAudience(targetAudience);
  if (type) filter.type = type;
  if (archived === "true") filter.archivedAt = { $ne: null };
  if (archived === "false") filter.archivedAt = null;

  // Un envoi admin à « all » crée une notification PAR utilisateur.
  // On les regroupe : une ligne par envoi (même referenceId + referenceType ENVOI_ADMIN),
  // avec le nombre de destinataires et combien l'ont lue.
  // Les notifications automatiques (matching, signalements...) restent une par ligne.
  const [result] = await Notification.aggregate([
    { $match: filter },
    {
      $addFields: {
        groupe: {
          $cond: [
            { $eq: ["$referenceType", ENVOI_ADMIN] },
            "$referenceId",
            "$_id",
          ],
        },
      },
    },
    {
      $group: {
        _id: "$groupe",
        notificationId: { $first: "$_id" },
        envoi: { $first: { $eq: ["$referenceType", ENVOI_ADMIN] } },
        type: { $first: "$type" },
        titre: { $first: "$titre" },
        contenu: { $first: "$contenu" },
        audience: { $first: "$audience" },
        emetteurId: { $first: "$emetteurId" },
        destinataireId: { $first: "$destinataireId" },
        referenceId: { $first: "$referenceId" },
        referenceType: { $first: "$referenceType" },
        archivedAt: { $max: "$archivedAt" },
        createdAt: { $min: "$createdAt" },
        nbDestinataires: { $sum: 1 },
        nbLues: { $sum: { $cond: ["$lue", 1, 0] } },
      },
    },
    { $sort: { createdAt: -1 } },
    {
      $facet: {
        items: [
          { $skip: (page - 1) * limit },
          { $limit: limit },
          {
            $lookup: {
              from: Utilisateur.collection.name,
              localField: "emetteurId",
              foreignField: "_id",
              as: "emetteur",
              pipeline: [{ $project: { nom: 1, prenom: 1, email: 1 } }],
            },
          },
          {
            $lookup: {
              from: Utilisateur.collection.name,
              localField: "destinataireId",
              foreignField: "_id",
              as: "destinataire",
              pipeline: [
                { $project: { nom: 1, prenom: 1, email: 1, role: 1 } },
              ],
            },
          },
          {
            $project: {
              _id: "$notificationId",
              envoiId: { $cond: ["$envoi", "$_id", null] },
              type: 1,
              titre: 1,
              contenu: 1,
              audience: 1,
              referenceId: { $cond: ["$envoi", null, "$referenceId"] },
              referenceType: { $cond: ["$envoi", null, "$referenceType"] },
              archivedAt: 1,
              createdAt: 1,
              nbDestinataires: 1,
              nbLues: 1,
              emetteur: { $arrayElemAt: ["$emetteur", 0] },
              // Pour un envoi à plusieurs personnes, on n'affiche pas un destinataire au hasard
              destinataire: {
                $cond: [
                  { $eq: ["$nbDestinataires", 1] },
                  { $arrayElemAt: ["$destinataire", 0] },
                  null,
                ],
              },
            },
          },
        ],
        total: [{ $count: "n" }],
      },
    },
  ]);

  const total = result.total[0]?.n || 0;
  sendSuccess(
    res,
    {
      notifications: result.items,
      total,
      page,
      limit,
      pages: Math.ceil(total / limit),
    },
    m.notificationsFetched,
  );
});

// ─── POST /api/admin/notifications/send (SUPER_ADMIN) ────
// Body : { targetAudience: users|admins|all|user, recipientId?, title, message, type? }
//   users  = tous les membres actifs
//   admins = tous les ADMIN et SUPER_ADMIN actifs
//   all    = tous les utilisateurs actifs
//   user   = un seul utilisateur (recipientId obligatoire)
export const sendNotification = asyncHandler(async (req, res) => {
  const m = superAdminMessages(req);
  const { targetAudience, recipientId, title, message, type } = req.body;

  // 1. Trouver les destinataires
  let destinataires;
  if (targetAudience === "user") {
    const user = await Utilisateur.findById(recipientId, { _id: 1 });
    if (!user)
      throw new AppError(
        404,
        ERROR_CODES.RESOURCE_NOT_FOUND,
        m.recipientNotFound,
      );
    destinataires = [user];
  } else {
    const filter = { statut: StatutUtilisateur.ACTIF };
    if (targetAudience === "users") filter.role = Role.MEMBRE;
    if (targetAudience === "admins")
      filter.role = { $in: [Role.ADMIN, Role.SUPER_ADMIN] };
    destinataires = await Utilisateur.find(filter, { _id: 1 });
  }

  if (destinataires.length === 0) {
    throw new AppError(404, ERROR_CODES.RESOURCE_NOT_FOUND, m.noRecipients);
  }

  // 2. Une notification par destinataire (c'est comme ça que le modèle fonctionne)
  // Même identifiant d'envoi pour toutes les notifications de cet envoi :
  // il permet de les regrouper dans la liste et de toutes les archiver d'un coup.
  // (on utilise les champs existants referenceId/referenceType : pas de changement de modèle)
  const envoiId = new mongoose.Types.ObjectId();
  const audience = toAudience(targetAudience);
  const notifications = await Notification.insertMany(
    destinataires.map((u) => ({
      destinataireId: u._id,
      type,
      titre: title,
      contenu: message,
      emetteurId: req.user._id,
      audience,
      referenceId: envoiId,
      referenceType: ENVOI_ADMIN,
    })),
  );

  // 3. Audit
  await JournalAudit.create({
    acteurId: req.user._id,
    action: "NOTIFICATION_SEND",
    typeEntite: "Notification",
    entiteId: envoiId,
    details: {
      audience,
      type,
      titre: title,
      nbDestinataires: notifications.length,
    },
  });

  sendSuccess(
    res,
    { envoiId, envoyees: notifications.length, audience, type },
    m.notificationsSent(notifications.length),
    201,
  );
});

// ─── PATCH /api/admin/notifications/:id/archive (SUPER_ADMIN) ─
export const archiveNotification = asyncHandler(async (req, res) => {
  const m = superAdminMessages(req);
  const { id } = req.params;

  if (!mongoose.Types.ObjectId.isValid(id)) {
    throw new AppError(400, ERROR_CODES.VALIDATION_ERROR, m.invalidId);
  }

  const notification = await Notification.findById(id);
  if (!notification) {
    throw new AppError(
      404,
      ERROR_CODES.RESOURCE_NOT_FOUND,
      m.notificationNotFound,
    );
  }
  if (notification.archivedAt) {
    throw new AppError(
      409,
      ERROR_CODES.CONFLICT,
      m.notificationAlreadyArchived,
    );
  }

  // Si la notification fait partie d'un envoi groupé, on archive tout l'envoi
  const maintenant = new Date();
  const filtreArchivage =
    notification.referenceType === ENVOI_ADMIN
      ? {
          referenceType: ENVOI_ADMIN,
          referenceId: notification.referenceId,
          archivedAt: null,
        }
      : { _id: notification._id };
  const { modifiedCount } = await Notification.updateMany(filtreArchivage, {
    $set: { archivedAt: maintenant },
  });

  await JournalAudit.create({
    acteurId: req.user._id,
    action: "NOTIFICATION_ARCHIVE",
    typeEntite: "Notification",
    entiteId:
      notification.referenceType === ENVOI_ADMIN
        ? notification.referenceId
        : notification._id,
    details: { titre: notification.titre, nbArchivees: modifiedCount },
  });

  sendSuccess(
    res,
    {
      notificationId: notification._id,
      envoiId:
        notification.referenceType === ENVOI_ADMIN
          ? notification.referenceId
          : null,
      archivees: modifiedCount,
      archivedAt: maintenant,
    },
    m.notificationArchived,
  );
});
