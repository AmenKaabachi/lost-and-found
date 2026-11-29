import mongoose from "mongoose";

import Signalement from "../../models/Signalement.js";
import Declaration from "../../models/Declaration.js";
import JournalAudit from "../../models/JournalAudit.js";
import Notification from "../../models/Notification.js";

import { AppError } from "../../errors/core/AppError.js";
import { ERROR_CODES } from "../../errors/core/errorCodes.js";
import { sendSuccess } from "../../errors/core/responseHelpers.js";
import { asyncHandler } from "../../errors/middleware/asyncHandler.js";
import {
  adminMessages,
  adminTranslations,
} from "../../errors/localization/adminTranslations.js";
import { StatutSignalement, StatutDeclaration } from "../../models/enums.js";
import { verifierEnArrierePlan } from "../../modules/admin/securityAlerts.js";
import { publier } from "../../modules/admin/liveEvents.js";

// Un signalement "fermé" ne peut plus être modifié
const STATUTS_FERMES = [StatutSignalement.TRAITE, StatutSignalement.REJETE];

// Champs affichés quand on "populate" un utilisateur (jamais le mot de passe)
const USER_FIELDS = "nom prenom email role";

// ─── Petites fonctions utilitaires ───────────────────────

const checkObjectId = (id, m) => {
  if (!mongoose.Types.ObjectId.isValid(id)) {
    throw new AppError(400, ERROR_CODES.VALIDATION_ERROR, m.invalidId);
  }
};

const logAudit = (acteurId, action, signalementId, details = {}) =>
  JournalAudit.create({
    acteurId,
    action,
    typeEntite: "Signalement",
    entiteId: signalementId,
    details,
  });

const notifyAuthor = (signalement, type, titre, contenu) =>
  Notification.create({
    destinataireId: signalement.auteurId,
    type,
    titre,
    contenu,
    referenceId: signalement._id,
    referenceType: "Signalement",
  });
// Notifications des utilisateurs toujours en français (comme le binôme 3)
const notifFr = adminTranslations.fr;

// Charge un signalement ou lance une erreur 404
const findReportOr404 = async (id, m) => {
  checkObjectId(id, m);
  const signalement = await Signalement.findById(id);
  if (!signalement) {
    throw new AppError(404, ERROR_CODES.RESOURCE_NOT_FOUND, m.reportNotFound);
  }
  return signalement;
};

// ─── Masquage automatique (notre « plus ») ───────────────
// Quand une déclaration reçoit SEUIL signalements ouverts (donc de SEUIL
// personnes différentes, car on ne peut avoir qu'un signalement ouvert par
// personne), elle est masquée tout de suite, sans attendre l'admin,
// et le déclarant est prévenu. L'admin vérifie ensuite.
// Par défaut SEUIL = 5. Pour tester avec moins de comptes, ajoute
// AUTO_HIDE_THRESHOLD=2 dans ton .env (et enlève-le après).
const SEUIL_MASQUAGE_AUTO = Number(process.env.AUTO_HIDE_THRESHOLD) || 5;

// On ne masque automatiquement que les déclarations publiques "normales".
// Pas RESOLUTION_IN_PROGRESS : l'objet est en train d'être rendu (comme l'étape 8).
const STATUTS_MASQUABLES_AUTO = [
  StatutDeclaration.ACTIVE,
  StatutDeclaration.MATCH_FOUND,
];

const masquerSiTropDeSignalements = async (declaration) => {
  if (!STATUTS_MASQUABLES_AUTO.includes(declaration.statut)) return false;

  const nbOuverts = await Signalement.countDocuments({
    declarationId: declaration._id,
    statut: { $nin: STATUTS_FERMES },
  });
  if (nbOuverts < SEUIL_MASQUAGE_AUTO) return false;

  // Le statut est dans le filtre : si deux signalements arrivent en même
  // temps, un seul des deux masque (et un seul envoie la notification).
  const masquee = await Declaration.findOneAndUpdate(
    { _id: declaration._id, statut: declaration.statut },
    {
      $set: {
        statut: StatutDeclaration.MASQUEE,
        motifRefus: `Masquée automatiquement après ${nbOuverts} signalements`,
      },
    },
  );
  if (!masquee) return false;

  // acteurId: null = action faite par le système, pas par un admin
  await JournalAudit.create({
    acteurId: null,
    action: "AUTO_HIDE",
    typeEntite: "Declaration",
    entiteId: declaration._id,
    details: {
      ancienStatut: declaration.statut,
      nouveauStatut: StatutDeclaration.MASQUEE,
      nbSignalements: nbOuverts,
      seuil: SEUIL_MASQUAGE_AUTO,
    },
  });

  await Notification.create({
    destinataireId: declaration.declarantId,
    type: "DECLARATION_MASQUEE",
    titre: `Votre déclaration « ${declaration.titre} » a été masquée`,
    contenu: `Votre déclaration a reçu ${nbOuverts} signalements. Elle est masquée le temps qu'un administrateur la vérifie.`,
    referenceId: declaration._id,
    referenceType: "Declaration",
  });

  return true;
};

// Quand l'admin rejette le DERNIER signalement ouvert d'une déclaration
// masquée automatiquement, on la remet comme avant (signalements abusifs).
const reactiverSiMasquageAuto = async (declarationId, adminId) => {
  const declaration = await Declaration.findOne({
    _id: declarationId,
    isDeleted: false,
  });
  if (!declaration || declaration.statut !== StatutDeclaration.MASQUEE)
    return false;

  // Masquée par le système ? (pas par un admin à la main)
  const dernierMasquage = await JournalAudit.findOne({
    typeEntite: "Declaration",
    entiteId: declarationId,
    action: { $in: ["AUTO_HIDE", "STATUS_CHANGE"] },
  }).sort({ createdAt: -1 });
  if (!dernierMasquage || dernierMasquage.action !== "AUTO_HIDE") return false;

  const encoreOuverts = await Signalement.exists({
    declarationId,
    statut: { $nin: STATUTS_FERMES },
  });
  if (encoreOuverts) return false;

  const ancienStatut =
    dernierMasquage.details?.ancienStatut || StatutDeclaration.ACTIVE;
  await Declaration.updateOne(
    { _id: declarationId, statut: StatutDeclaration.MASQUEE },
    { $set: { statut: ancienStatut, motifRefus: null } },
  );

  await JournalAudit.create({
    acteurId: adminId,
    action: "AUTO_UNHIDE",
    typeEntite: "Declaration",
    entiteId: declarationId,
    details: {
      ancienStatut: StatutDeclaration.MASQUEE,
      nouveauStatut: ancienStatut,
    },
  });

  await Notification.create({
    destinataireId: declaration.declarantId,
    type: "DECLARATION_REACTIVEE",
    titre: `Votre déclaration « ${declaration.titre} » est de nouveau visible`,
    contenu:
      "Un administrateur a vérifié les signalements : ils étaient injustifiés. Votre déclaration est de nouveau publique.",
    referenceId: declarationId,
    referenceType: "Declaration",
  });

  return true;
};

// ─── POST /api/declarations/:id/report (utilisateur connecté) ───
export const createReport = asyncHandler(async (req, res) => {
  const m = adminMessages(req);
  const declarationId = req.params.id;
  checkObjectId(declarationId, m);

  const declaration = await Declaration.findOne({
    _id: declarationId,
    isDeleted: false,
  });
  if (!declaration) {
    throw new AppError(
      404,
      ERROR_CODES.RESOURCE_NOT_FOUND,
      m.declarationNotFound,
    );
  }

  // On ne signale que les déclarations visibles par tout le monde
  // (pas celles en attente de modération, refusées ou déjà masquées)
  const STATUTS_NON_PUBLICS = [
    StatutDeclaration.EN_ATTENTE,
    StatutDeclaration.REFUSEE,
    StatutDeclaration.MASQUEE,
  ];
  if (STATUTS_NON_PUBLICS.includes(declaration.statut)) {
    throw new AppError(409, ERROR_CODES.CONFLICT, m.declarationNotPublic);
  }

  // On ne signale pas sa propre déclaration
  if (declaration.declarantId.equals(req.user._id)) {
    throw new AppError(
      403,
      ERROR_CODES.FORBIDDEN,
      m.cannotReportOwnDeclaration,
    );
  }

  // Un seul signalement "ouvert" par utilisateur et par déclaration
  const dejaSignale = await Signalement.exists({
    auteurId: req.user._id,
    declarationId,
    statut: { $nin: STATUTS_FERMES },
  });
  if (dejaSignale) {
    throw new AppError(409, ERROR_CODES.CONFLICT, m.alreadyReported);
  }

  const signalement = await Signalement.create({
    auteurId: req.user._id,
    declarationId,
    motif: req.body.reason,
    description: req.body.description || null,
  });

  await logAudit(req.user._id, "REPORT_CREATE", signalement._id, {
    declarationId,
    motif: signalement.motif,
  });

  // Plus : masquage automatique au bout de 5 signalements
  const declarationMasquee = await masquerSiTropDeSignalements(declaration);

  // Sécurité : cherche une rafale de signalements en arrière-plan
  // (n'attend pas le résultat, et une erreur ne bloque jamais le signalement)
  verifierEnArrierePlan();

  // Temps réel : prévient les admins connectés au tableau de bord
  publier("NOUVEAU_SIGNALEMENT", {
    signalementId: signalement._id,
    declarationId,
    motif: signalement.motif,
  });
  if (declarationMasquee) {
    publier("MASQUAGE_AUTO", { declarationId, titre: declaration.titre });
  }

  sendSuccess(
    res,
    { ...signalement.toObject(), declarationMasquee },
    m.reportCreated,
    201,
  );
});

// ─── GET /api/admin/reports ──────────────────────────────
// Query : status, type, declarationId, page, limit
export const listReports = asyncHandler(async (req, res) => {
  const m = adminMessages(req);
  const { status, type, declarationId, page, limit } = req.query;

  const filter = {};
  if (status) filter.statut = status;
  if (type) filter.motif = type;
  if (declarationId) filter.declarationId = declarationId;

  const [reports, total] = await Promise.all([
    Signalement.find(filter)
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .populate("auteurId", USER_FIELDS)
      .populate("declarationId", "titre type statut")
      .populate("traiteParId", USER_FIELDS),
    Signalement.countDocuments(filter),
  ]);

  sendSuccess(
    res,
    { reports, total, page, limit, pages: Math.ceil(total / limit) },
    m.reportsFetched,
  );
});

// ─── GET /api/admin/reports/:id ──────────────────────────
export const getReportById = asyncHandler(async (req, res) => {
  const m = adminMessages(req);
  checkObjectId(req.params.id, m);

  const signalement = await Signalement.findById(req.params.id)
    .populate("auteurId", USER_FIELDS)
    .populate("declarationId")
    .populate("traiteParId", USER_FIELDS);

  if (!signalement) {
    throw new AppError(404, ERROR_CODES.RESOURCE_NOT_FOUND, m.reportNotFound);
  }

  // Bonus utile pour l'admin : combien de signalements a reçu cette déclaration ?
  const totalSignalementsDeclaration = await Signalement.countDocuments({
    declarationId: signalement.declarationId?._id,
  });

  sendSuccess(
    res,
    { report: signalement, totalSignalementsDeclaration },
    m.reportFetched,
  );
});

// ─── PATCH /api/admin/reports/:id ────────────────────────
// Body : { status: EN_EXAMEN | TRAITE, resolutionNotes? }
export const updateReport = asyncHandler(async (req, res) => {
  const m = adminMessages(req);
  const signalement = await findReportOr404(req.params.id, m);

  if (STATUTS_FERMES.includes(signalement.statut)) {
    throw new AppError(409, ERROR_CODES.CONFLICT, m.reportAlreadyClosed);
  }

  const ancienStatut = signalement.statut;
  signalement.statut = req.body.status;
  if (req.body.resolutionNotes !== undefined) {
    signalement.notesResolution = req.body.resolutionNotes;
  }
  if (req.body.status === StatutSignalement.TRAITE) {
    signalement.traiteParId = req.user._id;
    signalement.traiteAt = new Date();
  }
  await signalement.save();

  await logAudit(req.user._id, "REPORT_UPDATE", signalement._id, {
    ancienStatut,
    nouveauStatut: signalement.statut,
    notesResolution: signalement.notesResolution,
  });

  if (signalement.statut === StatutSignalement.TRAITE) {
    await notifyAuthor(
      signalement,
      "SIGNALEMENT_TRAITE",
      notifFr.notifReportTreatedTitle,
      notifFr.notifReportTreatedBody,
    );
  }

  publier(
    signalement.statut === StatutSignalement.TRAITE ? "SIGNALEMENT_TRAITE" : "SIGNALEMENT_MIS_A_JOUR",
    { signalementId: signalement._id, declarationId: signalement.declarationId, statut: signalement.statut },
  );

  sendSuccess(res, signalement, m.reportUpdated);
});

// ─── POST /api/admin/reports/:id/dismiss ─────────────────
// Body : { justification }
export const dismissReport = asyncHandler(async (req, res) => {
  const m = adminMessages(req);
  const signalement = await findReportOr404(req.params.id, m);

  if (STATUTS_FERMES.includes(signalement.statut)) {
    throw new AppError(409, ERROR_CODES.CONFLICT, m.reportAlreadyClosed);
  }

  const ancienStatut = signalement.statut;
  signalement.statut = StatutSignalement.REJETE;
  signalement.notesResolution = req.body.justification;
  signalement.traiteParId = req.user._id;
  signalement.traiteAt = new Date();
  await signalement.save();

  await logAudit(req.user._id, "REPORT_DISMISS", signalement._id, {
    ancienStatut,
    justification: req.body.justification,
  });

  await notifyAuthor(
    signalement,
    "SIGNALEMENT_REJETE",
    notifFr.notifReportDismissedTitle,
    notifFr.notifReportDismissedBody,
  );

  // Plus : si c'était le dernier signalement d'une déclaration masquée automatiquement,
  // elle redevient visible (la fiche : « conserver la déclaration active »)
  const declarationReactivee = await reactiverSiMasquageAuto(
    signalement.declarationId,
    req.user._id,
  );

  publier("SIGNALEMENT_REJETE", {
    signalementId: signalement._id,
    declarationId: signalement.declarationId,
    declarationReactivee,
  });

  sendSuccess(
    res,
    { ...signalement.toObject(), declarationReactivee },
    m.reportDismissed,
  );
});
