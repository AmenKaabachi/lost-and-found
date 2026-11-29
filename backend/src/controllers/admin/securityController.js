import { sendSuccess } from '../../errors/core/responseHelpers.js';
import { asyncHandler } from '../../errors/middleware/asyncHandler.js';
import { securityMessages } from '../../errors/localization/securityTranslations.js';
import { detecterAlertes, analyserEtNotifier } from '../../modules/admin/securityAlerts.js';

// Ajoute à chaque alerte une phrase lisible dans la langue demandée (x-language)
const traduire = (resultat, m) => ({
  ...resultat,
  alertes: resultat.alertes.map((a) => ({ ...a, message: m[a.code](a.details) }))
});

// ─── GET /api/admin/security/alerts ──────────────────────
// Analyse en lecture seule : ne notifie personne.
// Query (optionnelle) : heures, fenetreMinutes, seuilRafale, seuilComptes, seuilSignaleur, seuilRejets
export const getAlerts = asyncHandler(async (req, res) => {
  const m = securityMessages(req);
  const resultat = await detecterAlertes(req.query);
  sendSuccess(res, traduire(resultat, m), m.alertsFetched(resultat.resume.total));
});

// ─── POST /api/admin/security/scan ───────────────────────
// Analyse + notification des admins pour les alertes nouvelles (pas de doublon sur 24 h).
// Body (optionnel) : mêmes réglages que GET
export const scan = asyncHandler(async (req, res) => {
  const m = securityMessages(req);
  const resultat = await analyserEtNotifier(req.body);
  sendSuccess(res, traduire(resultat, m), m.scanDone(resultat.resume.total, resultat.notifiees));
});
